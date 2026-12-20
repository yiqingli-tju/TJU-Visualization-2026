"""VAST Challenge 2025 MC2 数据清洗。

读取官方数据包中的三份知识图谱（记者版 journalist、TROUT、FILAH）和地图，
以记者版为主表输出若干张平表，每条记录标明是否出现在 TROUT / FILAH 中。
保留原始时间和行业标签，分别标记日期推断、行程重叠与同刻到访。

用法（在仓库根目录）：
    python scripts/clean_mc2.py
    python scripts/clean_mc2.py --zip data/MC2_release.zip --out data/clean

只用 Python 标准库，Python 3.8 及以上。
"""
import argparse
import csv
import json
import math
import zipfile
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from itertools import groupby
from pathlib import Path
from statistics import mean

ROOT = Path(__file__).resolve().parents[1]
SOURCES = ("TROUT", "FILAH")
FISHING = {"large vessel", "small vessel"}

# 只有 id、没有任何属性的节点，按它们在图中的用法逐个判定类型。
# 数据若有变化，未列出的节点会让脚本报错，而不是被悄悄归类。
STUB_TYPES = {
    "Bay Harvest Corporation": ("entity.organization", "作为参与者出现 2 次，名称为公司"),
    "Harbor Odyssey Tours": ("entity.organization", "作为参与者出现 1 次，名称为公司"),
    "Sean": ("entity.person", "作为参与者出现 1 次，不在 6 名委员之列，无情感值；疑似 Seal 的笔误，但不并入"),
    "name_harbor_area_Meeting_11_Harbor_Odyssey_Tours": ("plan", "仅作为讨论的 about 目标出现，按命名规则是计划"),
    "concert_Travel_Harborfront_Market": ("plan", "仅作为讨论的 about 目标出现，按命名规则是出行计划"),
    "10803677425": ("place", "作为 travel / refers_to 的目标出现，数字 id 与地点一致，但没有坐标"),
}


# ---------------------------------------------------------------- 工具函数

class Report:
    """收集每一步的规则和影响条数，最后写成 Markdown。"""

    def __init__(self):
        self.steps = []

    def step(self, title, problem, rule, rows):
        self.steps.append((title, problem, rule, rows))


def sid(x):
    return None if x is None else str(x)


def edge_key(e):
    return (sid(e["source"]), sid(e["target"]), sid(e.get("key")))


def fmt_bool(v):
    return 1 if v else 0


def write_csv(path, rows, columns):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=columns, extrasaction="ignore")
        w.writeheader()
        for r in rows:
            w.writerow({k: (fmt_bool(v) if isinstance(v, bool) else ("" if v is None else v)) for k, v in r.items()})


def point_in_polygon(x, y, ring):
    inside = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
            inside = not inside
        j = i
    return inside


def ring_area(ring):
    return abs(sum(ring[i][0] * ring[i - 1][1] - ring[i - 1][0] * ring[i][1] for i in range(len(ring)))) / 2


def km(lon1, lat1, lon2, lat2):
    # 等距圆柱近似，岛内尺度误差可忽略
    x = math.radians(lon2 - lon1) * math.cos(math.radians((lat1 + lat2) / 2))
    y = math.radians(lat2 - lat1)
    return 6371.0 * math.hypot(x, y)


# ---------------------------------------------------------------- 读取

def load(zip_path):
    with zipfile.ZipFile(zip_path) as z:
        graphs = {}
        for name, member in (("journalist", "journalist.json"), ("TROUT", "TROUT.json"), ("FILAH", "FILAH.json")):
            graphs[name] = json.loads(z.read("MC2_release/" + member))
        geo = json.loads(z.read("MC2_release/oceanus_map.geojson"))
        roads = json.loads(z.read("MC2_release/road_map.json"))
    return graphs, geo, roads


def build_roads(graph, places):
    """无向路网只画端点连接。原 ID 供核对，数组下标用于紧凑存储。"""
    if graph["directed"]:
        raise ValueError("路网方向已变更，不能按无向端点合并")
    nodes, index = [], {}
    for n in graph["nodes"]:
        key = sid(n["id"])
        x, y = n["longitude"], n["latitude"]
        if not key or key in index or not (-180 <= x <= 180 and -90 <= y <= 90):
            raise ValueError(f"路网节点或坐标无效 {key}")
        index[key] = len(nodes)
        nodes.append([key, round(x, 7), round(y, 7)])
    matched = 0
    for p in places:
        if p["coords_missing"]:
            continue
        _, x, y = nodes[index[p["place_id"]]]
        if abs(x - p["lon"]) > 1e-6 or abs(y - p["lat"]) > 1e-6:
            raise ValueError(f"地点与路网坐标不一致 {p['place_id']}")
        matched += 1
    pairs = {tuple(sorted((index[sid(edge["source"])], index[sid(edge["target"])])))
             for edge in graph["links"]}
    return {"nodes": nodes, "links": sorted(pairs)}, matched


def signed_area(ring):
    """经纬度平面上的有向面积：正数为逆时针，负数为顺时针（北在上、东在右）。"""
    return sum(ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1] for i in range(len(ring) - 1)) / 2


def build_basemap(geo):
    """把原包地图整理成前端可直接导入的 GeoJSON：保留名称、类型和用途，坐标统一保留 6 位小数。

    D3 按球面几何处理多边形，约定外环顺时针、内环逆时针，与 RFC 7946 相反。
    方向不对时 D3 会把多边形理解为“除这块以外的整个地球”，fitExtent 会把所有地点压成一个点。
    这里统一改成 D3 的约定。
    """
    features, open_rings, rewound = [], 0, 0
    for f in geo["features"]:
        g, props = f["geometry"], f["properties"]
        if g["type"] == "Polygon":
            rings = []
            for ring in g["coordinates"]:
                ring = [[round(x, 6), round(y, 6)] for x, y in ring]
                if ring[0] != ring[-1]:
                    ring.append(ring[0])
                    open_rings += 1
                exterior = not rings
                if (signed_area(ring) > 0) == exterior:
                    ring.reverse()
                    rewound += 1
                rings.append(ring)
            coords = rings
        elif g["type"] == "Point":
            coords = [round(g["coordinates"][0], 6), round(g["coordinates"][1], 6)]
        else:
            raise ValueError(f"未处理的几何类型：{g['type']}")
        features.append({
            "type": "Feature",
            "properties": {"name": props["Name"], "kind": props.get("Kind"),
                           "activities": list(props.get("Activities") or []),
                           "description": props.get("Description")},
            "geometry": {"type": g["type"], "coordinates": coords},
        })
    pts = [c for f in features for c in (f["geometry"]["coordinates"][0] if f["geometry"]["type"] == "Polygon"
                                         else [f["geometry"]["coordinates"]])]
    bbox = [min(x for x, _ in pts), min(y for _, y in pts), max(x for x, _ in pts), max(y for _, y in pts)]
    return {"type": "FeatureCollection", "bbox": bbox, "features": features}, open_rings, rewound


def mark_overlaps(trips):
    """按人汇总半开区间 [start, end)，标记有正时长交集的两侧行程。"""
    grouped = defaultdict(list)
    for trip in trips:
        trip["overlaps"] = False
        grouped[trip["person_id"]].append(trip)

    coverage = {}
    pairs = 0
    for person, rows in grouped.items():
        active = []
        covered_until = None
        elapsed = timedelta()
        for trip in sorted(rows, key=lambda r: r["start"]):
            start = datetime.fromisoformat(trip["start"])
            end = datetime.fromisoformat(trip["end"])
            if end == start:
                continue
            active = [(stop, other) for stop, other in active if stop > start]
            pairs += len(active)
            for _, other in active:
                trip["overlaps"] = other["overlaps"] = True
            active.append((end, trip))

            # 与已覆盖部分相交时只增加尾部。完全包含的区间贡献 0。
            uncovered = max(start, covered_until) if covered_until else start
            if end > uncovered:
                elapsed += end - uncovered
                covered_until = end
        coverage[person] = elapsed // timedelta(minutes=1)
    return pairs, coverage


def order_visits(rows):
    """输入单次行程的可见到访。稳定排序，同刻只在组首记录一次间隔。"""
    rows.sort(key=lambda r: r["time"])
    prev_first = None
    seq = 0
    for time, group in groupby(rows, key=lambda r: r["time"]):
        same_time = list(group)
        if prev_first is not None:
            delta = datetime.fromisoformat(time) - datetime.fromisoformat(prev_first["time"])
            prev_first["minutes_to_next"] = delta // timedelta(minutes=1)
        for offset, r in enumerate(same_time):
            seq += 1
            r.update(seq=seq, time_group_id=f"{r['trip_id']}|{time}",
                     time_group_first=offset == 0, tied_time=len(same_time) > 1,
                     minutes_to_next=None)
        prev_first = same_time[0]


# ---------------------------------------------------------------- 主流程

def clean(zip_path, out_dir):
    rep = Report()
    graphs, geo, road_graph = load(zip_path)
    J = graphs["journalist"]

    raw_counts = {k: (len(g["nodes"]), len(g["links"])) for k, g in graphs.items()}
    rep.step("读取原始数据",
             "三份知识图谱均为 node-link JSON（有向多重图）。",
             "以记者版为主表；TROUT、FILAH 只用来给记录打来源标记。",
             [f"{k}：{n} 个节点，{m} 条连线" for k, (n, m) in raw_counts.items()])

    # 1. ID 统一为字符串 -------------------------------------------------
    id_types = Counter(type(n["id"]).__name__ for n in J["nodes"])
    nodes = {}
    for n in J["nodes"]:
        k = sid(n["id"])
        if k in nodes:
            raise ValueError(f"ID 转成字符串后重复：{k}")
        nodes[k] = dict(n, id=k)
    links = []
    for e in J["links"]:
        links.append(dict(e, source=sid(e["source"]), target=sid(e["target"]), key=sid(e.get("key"))))
    rep.step("统一 ID 类型",
             f"节点 ID 混用两种类型：{dict(id_types)}（数字 ID 全部是地点）。前端用 JavaScript 拼接时数字和文本不相等。",
             "所有节点 ID、连线两端和连线 key 一律转为文本；检查转换后没有重复。",
             [f"转换 {id_types.get('int', 0)} 个数字 ID，转换后仍为 {len(nodes)} 个不重复节点"])

    # 2. 来源标记：确认 TROUT / FILAH 是记者版的子集 -----------------------
    member_nodes, member_edges = {}, {}
    jedges = {edge_key(e): e for e in links}
    if len(jedges) != len(links):
        raise ValueError("记者版存在重复连线")
    subset_rows = []
    for s in SOURCES:
        g = graphs[s]
        ids = {sid(n["id"]) for n in g["nodes"]}
        missing_nodes = ids - set(nodes)
        attr_conflicts, attr_missing = 0, 0
        for n in g["nodes"]:
            ref = nodes[sid(n["id"])]
            for a, v in n.items():
                if a == "id" or ref.get(a) == v:
                    continue
                if v is None:
                    attr_missing += 1  # 子集把这个属性置空，记者版有值：视为省略，不算改动
                else:
                    attr_conflicts += 1
            attr_missing += sum(1 for a in ref if a not in n)
        ekeys = set()
        edge_conflicts = 0
        for e in g["links"]:
            k = edge_key(e)
            ekeys.add(k)
            ref = jedges.get(k)
            if ref is None:
                raise ValueError(f"{s} 的连线不在记者版中：{k}")
            for a, v in e.items():
                if a in ("source", "target", "key"):
                    continue
                if ref.get(a) != v:
                    edge_conflicts += 1
        if missing_nodes or attr_conflicts or edge_conflicts:
            raise ValueError(f"{s} 不是记者版的子集：缺节点 {len(missing_nodes)}，节点属性冲突 {attr_conflicts}，连线属性冲突 {edge_conflicts}")
        member_nodes[s], member_edges[s] = ids, ekeys
        subset_rows.append(f"{s}：{len(ids)} 个节点、{len(ekeys)} 条连线全部在记者版中，属性无冲突；"
                           f"有 {attr_missing} 处节点属性在 {s} 中缺失或置空（如地点名称、细类），以记者版为准")
    rep.step("核对来源",
             "需要确认 TROUT、FILAH 是只删记录，还是也改过记录。",
             "逐个节点、逐条连线（按 source、target、key）对照记者版，比较全部属性。",
             subset_rows + ["结论：两方只删不改，因此可以给记者版的每条记录加 in_TROUT、in_FILAH 两个标记"])

    def node_in(i):
        return {s: i in member_nodes[s] for s in SOURCES}

    def edge_in(e):
        k = edge_key(e)
        return {s: k in member_edges[s] for s in SOURCES}

    # 3. 补节点类型 ------------------------------------------------------
    inferred = []
    for i, n in nodes.items():
        if n.get("type"):
            n["type_inferred"] = False
            continue
        if "zone" in n:
            n["type"], why = "place", "有 zone 和坐标"
        elif i in STUB_TYPES:
            n["type"], why = STUB_TYPES[i]
        else:
            raise ValueError(f"无法判定类型的节点：{i}")
        n["type_inferred"] = True
        n["stub"] = set(n) <= {"id", "type", "type_inferred"}
        inferred.append(f"`{i}` → {n['type']}（{why}）")
    rep.step("补全节点类型",
             f"{len(inferred)} 个节点缺少 type。其中有坐标的是地点；另外 {len(STUB_TYPES)} 个节点只有 id。",
             "有 zone 的判为地点；只有 id 的按它在图中的用法逐个判定，并标记 type_inferred=1。",
             inferred)

    def ntype(i):
        return nodes.get(i, {}).get("type")

    # 4. 补连线角色 ------------------------------------------------------
    role_fixed = Counter()
    for e in links:
        if e.get("role"):
            continue
        if ntype(e["source"]) != "trip":
            raise ValueError(f"非行程连线缺少 role：{edge_key(e)}")
        e["role"] = "traveler" if ntype(e["target"]) == "entity.person" else "visit"
        role_fixed[e["role"]] += 1
    rep.step("补全连线角色",
             f"{sum(role_fixed.values())} 条连线没有 role 字段，全部从行程出发。",
             "行程 → 委员记为 traveler，行程 → 地点记为 visit。",
             [f"{k}：{v} 条" for k, v in role_fixed.items()])

    # 5. 地点：坐标、名称、所在区域 -------------------------------------
    polygons = [(f["properties"]["Name"], f["properties"].get("Kind"), f["geometry"]["coordinates"][0])
                for f in geo["features"] if f["geometry"]["type"] == "Polygon"]
    cities = [(f["properties"]["Name"], f["geometry"]["coordinates"])
              for f in geo["features"] if f["geometry"]["type"] == "Point" and f["properties"].get("Kind") == "city"]
    xs = [p[0] for f in geo["features"] for p in ([f["geometry"]["coordinates"]] if f["geometry"]["type"] == "Point"
                                                  else f["geometry"]["coordinates"][0])]
    ys = [p[1] for f in geo["features"] for p in ([f["geometry"]["coordinates"]] if f["geometry"]["type"] == "Point"
                                                  else f["geometry"]["coordinates"][0])]
    bbox = (min(xs), max(xs), min(ys), max(ys))

    places = []
    name_src = Counter()
    swapped = 0
    out_of_map = []
    for i, n in nodes.items():
        if n["type"] != "place":
            continue
        lat_raw, lon_raw = n.get("lat"), n.get("lon")
        lon = lat = None
        if lat_raw is not None and lon_raw is not None:
            lat_raw, lon_raw = float(lat_raw), float(lon_raw)
            if abs(lat_raw) > 90 and abs(lon_raw) <= 90:
                lon, lat = lat_raw, lon_raw
                swapped += 1
            else:
                lon, lat = lon_raw, lat_raw
            if not (bbox[0] <= lon <= bbox[1] and bbox[2] <= lat <= bbox[3]):
                out_of_map.append(i)
        island = None
        if lon is not None:
            hits = [(ring_area(r), name, kind) for name, kind, r in polygons if point_in_polygon(lon, lat, r)]
            if hits:
                island = min(hits)[1]
            city, dist = min(((c, km(lon, lat, p[0], p[1])) for c, p in cities), key=lambda t: t[1])
        else:
            city, dist = None, None
        label = n.get("label") or n.get("name")
        if n.get("label"):
            src = "label"
        elif n.get("name"):
            src = "name"
        else:
            # 生成的名称与原数据一样用英文，CSV 保持纯 ASCII，Windows 下用 Excel 打开也不会乱码
            detail = n.get("zone_detail") if n.get("zone_detail") not in (None, "", "None") else (n.get("zone") or "place")
            near = f"near {city}" if city else "no coordinates"
            label = f"{detail} #{i[-4:]} ({near})"
            src = "generated"
        name_src[src] += 1
        zd = n.get("zone_detail")
        places.append(dict(
            place_id=i, name=label, name_source=src,
            zone=n.get("zone"), zone_detail=(zd if zd not in (None, "", "None") else None),
            lon=None if lon is None else round(lon, 7), lat=None if lat is None else round(lat, 7),
            lat_raw=n.get("lat"), lon_raw=n.get("lon"),
            island=island, nearest_city=city, nearest_city_km=None if dist is None else round(dist, 2),
            type_inferred=n["type_inferred"], coords_missing=lon is None,
            **{f"in_{s}": v for s, v in node_in(i).items()},
        ))
    zd_shapes = Counter("空值" if n.get("zone_detail") is None else ("空字符串" if n.get("zone_detail") == "" else
                        ("文本 \"None\"" if n.get("zone_detail") == "None" else "有值"))
                        for n in nodes.values() if n["type"] == "place")
    if out_of_map:
        raise ValueError(f"对调后仍在地图范围外的地点：{out_of_map}")
    rep.step("地点坐标对调",
             "地点的 lat 字段约为 −165，lon 字段约为 39。纬度不可能小于 −90，两列写反了；地图文件的经度为 −167～−163，纬度为 38～41。",
             "lat 绝对值大于 90 时对调两列；对调后检查全部落在地图范围内。原始值保留在 lat_raw、lon_raw。",
             [f"对调 {swapped} 个地点，全部落在地图范围内",
              f"没有坐标的地点 {sum(p['coords_missing'] for p in places)} 个"])
    rep.step("地点名称与所在区域",
             f"{len(places)} 个地点中，{name_src['label']} 个有 label，{name_src['name']} 个只有 name，"
             f"{name_src['generated']} 个两者都没有。",
             "依次取 label、name；都没有时用“细类或功能区 + id 末四位 + 最近城市”生成英文显示名"
             "（格式为 `细类 #id末四位 (near 最近城市)`），并在 name_source 注明。"
             "用地图多边形判断所在岛屿或海域，再算到最近城市的距离。zone_detail 的空值、空字符串和文本 \"None\" 统一视为缺失。",
             [f"生成显示名 {name_src['generated']} 个",
              f"落在某个多边形内 {sum(1 for p in places if p['island'])} 个，其余在多边形外，只记录最近城市",
              "zone_detail 的写法：" + "、".join(f"{k} {v}" for k, v in zd_shapes.most_common())])
    basemap, open_rings, rewound = build_basemap(geo)
    roads, matched = build_roads(road_graph, places)
    kinds = Counter(f["properties"]["kind"] for f in basemap["features"])
    bx = basemap["bbox"]
    outside = [p["place_id"] for p in places if not p["coords_missing"]
               and not (bx[0] <= p["lon"] <= bx[2] and bx[1] <= p["lat"] <= bx[3])]
    if outside:
        raise ValueError(f"地点落在底图范围外：{outside}")
    rep.step("地图底图",
             "原包的 oceanus_map.geojson 只能由清洗脚本读取，前端无法直接打开压缩包。",
             "抽出全部要素，保留名称、类型（Kind）、用途（Activities）和说明，坐标保留 6 位小数，"
             "写成 basemap.json（GeoJSON FeatureCollection，含 bbox）。用途中的拼写原样保留。"
             "多边形环方向统一为 D3 的约定（外环顺时针），否则 D3 会把方向相反的多边形当作覆盖整个地球。",
             [f"要素 {len(basemap['features'])} 个：" + "、".join(f"{k} {v}" for k, v in kinds.most_common()),
              f"多边形 {sum(f['geometry']['type'] == 'Polygon' for f in basemap['features'])} 个，"
              f"点 {sum(f['geometry']['type'] == 'Point' for f in basemap['features'])} 个；"
              f"补闭合的多边形环 {open_rings} 个，调整方向的环 {rewound} 个",
              f"范围：经度 {bx[0]:.3f} ~ {bx[2]:.3f}，纬度 {bx[1]:.3f} ~ {bx[3]:.3f}；有坐标的地点全部落在范围内",
              f"用 road_map.json 的节点 ID 逐一核对 {matched} 个有坐标地点。保留路网全部 {len(roads['nodes'])} 个节点，"
              f"把 {len(road_graph['links'])} 条无向边按端点去重为 {len(roads['links'])} 对，作为地图和局部放大的底图。"
              "相连只表示路网邻接，无法据此确定委员走过的路线。"])
    place_ids = {p["place_id"] for p in places}

    # 6. 会议、议题、讨论与计划 -----------------------------------------
    meetings = []
    for i, n in nodes.items():
        if n["type"] == "meeting":
            number = int(i.split("_")[1])
            raw_date = n.get("date")
            meeting_date = None
            if raw_date and raw_date != f"Meeting {number}":
                # 07-17-40 明确了月日在前后的顺序。世纪按同一数据包的 2040 年推定。
                meeting_date = datetime.strptime(raw_date, "%m-%d-%y").date().isoformat()
            meetings.append(dict(meeting_id=i, meeting_no=number, label=n.get("label"),
                                 date_raw=raw_date, date=meeting_date,
                                 **{f"in_{s}": v for s, v in node_in(i).items()}))
    meetings.sort(key=lambda r: r["meeting_no"])
    meeting_no = {m["meeting_id"]: m["meeting_no"] for m in meetings}

    item_meeting, item_topic = defaultdict(set), defaultdict(set)
    item_links = []
    status_fixed = 0
    for e in links:
        s, t, r = e["source"], e["target"], e["role"]
        if r == "part_of" and ntype(s) == "meeting":
            item_meeting[t].add(s)
        if ntype(t) == "topic" and r in ("about", "plan"):
            item_topic[s].add(t)
        if r == "about" and ntype(s) == "discussion" and ntype(t) == "plan":
            st = e.get("status")
            if st and st != st.lower():
                status_fixed += 1
            item_links.append(dict(discussion_id=s, plan_id=t, status=st.lower() if st else None,
                                   status_raw=st, plan_is_stub=nodes[t].get("stub", False),
                                   **{f"in_{x}": v for x, v in edge_in(e).items()}))

    items = []
    plan_type_fixed = 0
    for i, n in nodes.items():
        if n["type"] not in ("discussion", "plan"):
            continue
        ms, ts = item_meeting.get(i, set()), item_topic.get(i, set())
        if not n.get("stub") and (len(ms) != 1 or len(ts) != 1):
            raise ValueError(f"{i} 对应 {len(ms)} 个会议、{len(ts)} 个议题")
        pt = n.get("plan_type")
        if pt and pt != pt.lower():
            plan_type_fixed += 1
        m = next(iter(ms)) if ms else None
        items.append(dict(item_id=i, kind=n["type"], meeting_no=meeting_no.get(m), topic_id=next(iter(ts)) if ts else None,
                          plan_type=pt.lower() if pt else None, plan_type_raw=pt,
                          title=n.get("long_title") or n.get("label") or i, stub=n.get("stub", False),
                          **{f"in_{s}": v for s, v in node_in(i).items()}))
    item_of = {r["item_id"]: r for r in items}
    rep.step("统一状态与计划类型的写法",
             "讨论对计划的状态有 `Completed` 和 `completed` 两种写法；计划类型有 `Report`/`report`、`Feedback`/`feedback`、`Take Action`/`take action` 等大小写变体。",
             "全部转为小写，原值保留在 status_raw、plan_type_raw。",
             [f"状态改写 {status_fixed} 处", f"计划类型改写 {plan_type_fixed} 处",
              f"每个讨论和计划都恰好属于 1 次会议、1 个议题（{len(items) - sum(r['stub'] for r in items)} 个已核对；"
              f"{sum(r['stub'] for r in items)} 个只有 id 的计划无法核对）"])
    dated = [m for m in meetings if m["date"]]
    rep.step("会议日期",
             f"{len(meetings)} 场会议中，{len(meetings) - len(dated)} 场的日期字段只写了会议序号。",
             "date_raw 保留原文。月-日-年格式中的 40 按 2040 年解释，只有序号时 date 留空。"
             "同日到访不能证明出席，不据此推算其他会议日期。",
             [f"第 {m['meeting_no']} 场：`{m['date_raw']}` → `{m['date']}`，"
              f"关联讨论或计划 {sum(it['meeting_no'] == m['meeting_no'] for it in items)} 项"
              for m in dated])

    # 7. 议题与表态 -------------------------------------------------------
    members = {i for i, n in nodes.items() if n["type"] == "entity.person" and n.get("role")}
    orgs = {i for i, n in nodes.items() if n["type"] == "entity.organization"}
    topic_sector = defaultdict(Counter)

    def sector(labels):
        labels = set(labels)
        if not labels:
            return "unlabelled"
        if labels == {"tourism"}:
            return "tourism"
        if labels <= FISHING:
            return "fishing"
        return "mixed"

    stances = []
    sent_types = Counter()
    ind_shape = Counter()
    for e in links:
        if e["role"] != "participant":
            continue
        s, t = e["source"], e["target"]
        it = item_of[s]
        raw_ind = e.get("industry")
        ind_shape["null" if raw_ind is None else ("empty" if raw_ind == [] else "list")] += 1
        labels = sorted(raw_ind or [])
        sv = e.get("sentiment")
        sent_types[type(sv).__name__] += 1
        if t in members:
            ptype = "member"
        elif t in orgs:
            ptype = "organization"
        else:
            ptype = "other_person"
        sec = sector(labels)
        topic_sector[it["topic_id"]][sec] += 1
        stances.append(dict(
            stance_id=f"{s}|{t}|{e['key']}", item_id=s, item_kind=it["kind"], meeting_no=it["meeting_no"],
            topic_id=it["topic_id"], participant=t, participant_type=ptype,
            sentiment=None if sv is None else float(sv), reason=e.get("reason"),
            industry="|".join(labels), industry_raw_null=raw_ind is None, sector=sec,
            topic_affordable_housing=it["topic_id"] == "affordable_housing",
            topic_seafood_festival=it["topic_id"] == "seafood_festival",
            **{f"in_{x}": v for x, v in edge_in(e).items()},
        ))
    ms = [r for r in stances if r["participant_type"] == "member"]
    rep.step("表态记录：情感值与行业标签",
             f"情感值类型混用：{dict(sent_types)}。行业字段有三种形态：{dict(ind_shape)}。"
             "参与者里既有委员，也有组织和一个不在委员名单上的人。",
             "情感值统一为小数，空值保持为空（不当 0）；行业标签统一为以 | 分隔的文本，原始为 null 的另记 industry_raw_null=1；"
             "按标签归为 tourism / fishing / mixed / unlabelled 四类（与 proposals/2025-mc2/verify.py 相同）；"
             "参与者分为 member / organization / other_person。",
             [f"委员表态 {len(ms)} 条，组织表态 {sum(r['participant_type'] == 'organization' for r in stances)} 条，"
              f"其他人 {sum(r['participant_type'] == 'other_person' for r in stances)} 条",
              "委员表态按行业：" + "、".join(f"{k} {v}" for k, v in Counter(r['sector'] for r in ms).most_common()),
              f"委员表态没有情感值 {sum(r['sentiment'] is None for r in ms)} 条"])
    hous = [r for r in ms if r["topic_affordable_housing"]]
    sea = [r for r in ms if r["topic_seafood_festival"]]
    rep.step("为统计口径保留的标记（不在清洗中做取舍）",
             "两个议题的行业标签有争议：住房议题（affordable_housing）被标为大、小渔船，理由却多与住房和旅游短租有关；"
             "海鲜节（seafood_festival）同时标了旅游和小渔船。",
             "原始标签不动，另加 topic_affordable_housing、topic_seafood_festival 两列，由系统的口径开关决定是否计入渔业。",
             [f"住房议题的委员表态 {len(hous)} 条，当前归类：{dict(Counter(r['sector'] for r in hous))}",
              f"海鲜节的委员表态 {len(sea)} 条，当前归类：{dict(Counter(r['sector'] for r in sea))}"])

    topics = []
    for i, n in nodes.items():
        if n["type"] == "topic":
            c = topic_sector.get(i, Counter())
            topics.append(dict(topic_id=i, title=n.get("long_topic") or n.get("label"),
                               stances_tourism=c["tourism"], stances_fishing=c["fishing"],
                               stances_mixed=c["mixed"], stances_unlabelled=c["unlabelled"],
                               **{f"in_{s}": v for s, v in node_in(i).items()}))

    item_places = []
    for e in links:
        if e["role"] in ("travel", "refers_to"):
            item_places.append(dict(item_id=e["source"], place_id=e["target"], relation=e["role"],
                                    place_known=e["target"] in place_ids,
                                    **{f"in_{s}": v for s, v in edge_in(e).items()}))

    people_rows = []
    for i in sorted(members):
        n = nodes[i]
        people_rows.append(dict(person_id=i, role=n.get("role"), **{f"in_{s}": v for s, v in node_in(i).items()}))
    org_rows = [dict(org_id=i, type_inferred=nodes[i]["type_inferred"], **{f"in_{s}": v for s, v in node_in(i).items()})
                for i in sorted(orgs)]

    # 8. 行程与到访 -------------------------------------------------------
    trip_person = defaultdict(list)
    trip_visits = defaultdict(list)
    for e in links:
        if e["role"] == "traveler":
            trip_person[e["source"]].append(e["target"])
        elif e["role"] == "visit":
            trip_visits[e["source"]].append(e)

    def fix_year(s):
        return ("2040" + s[4:], True) if s.startswith("0040") else (s, False)

    trips, visits = [], []
    raw_dates = defaultdict(list)
    matching_clocks = matching_starts = 0
    minute = timedelta(minutes=1)
    for i, n in nodes.items():
        if n["type"] != "trip":
            continue
        ps = trip_person.get(i, [])
        if len(ps) != 1:
            raise ValueError(f"{i} 对应 {len(ps)} 名出行人")
        raw_dates[n["date"][:4]].append(n["date"])
        date, yfix = fix_year(n["date"])
        if not date.startswith("2040"):
            raise ValueError(f"{i} 的年份无法识别：{n['date']}")
        start = datetime.fromisoformat(f"{date} {n['start']}")
        end_clock = datetime.strptime(n["end"], "%H:%M:%S").time()
        vs = []
        for e in trip_visits[i]:
            t, vfix = fix_year(e["time"])
            vs.append(dict(
                visit_id=f"{i}|{e['target']}|{e['key']}", trip_id=i, person_id=ps[0],
                place_id=e["target"], time=t, time_raw=e["time"], year_fixed=vfix,
                **{f"in_{s}": v for s, v in edge_in(e).items()},
            ))
        if not vs:
            raise ValueError(f"{i} 在记者版无到访记录，无法推断结束日期")
        order_visits(vs)
        first = datetime.fromisoformat(vs[0]["time"])
        last = datetime.fromisoformat(vs[-1]["time"])
        # 节点只给结束钟点。保留该钟点独立核对，不能直接把末次到访当作结束时间。
        matching_clocks += last.time() == end_clock
        matching_starts += start == first
        end = datetime.combine(last.date(), end_clock)
        if end < start:
            raise ValueError(f"{i} 推断的结束时间早于开始时间")
        for v in vs:
            v["outside_trip"] = not (start <= datetime.fromisoformat(v["time"]) <= end)
        visits.extend(vs)
        sources = node_in(i)
        visible_counts = {
            f"n_visits_{s}": sum(v[f"in_{s}"] for v in vs) if present else None
            for s, present in sources.items()
        }
        trips.append(dict(
            trip_id=i, person_id=ps[0], date=date, date_raw=n["date"], weekday=start.strftime("%a"),
            start=str(start), end=str(end), start_raw=n["start"], end_raw=n["end"],
            end_inferred=str(end), end_rule="last_visit_date+end_raw",
            duration_min=(end - start) // minute, observed_span_min=(last - first) // minute,
            n_visits=len(vs), year_fixed=yfix, overnight=end.date() > start.date(), zero_length=end == start,
            **visible_counts, **{f"in_{s}": v for s, v in sources.items()},
        ))
    place_of = {p["place_id"]: p for p in places}
    for v in visits:
        p = place_of.get(v["place_id"])
        if p is None:
            raise ValueError(f"到访的地点不存在：{v['place_id']}")
        v["zone"] = p["zone"]
    trips.sort(key=lambda r: int(r["trip_id"].split("_")[1]))
    visits.sort(key=lambda r: (int(r["trip_id"].split("_")[1]), r["seq"]))
    overlap_pairs, coverage = mark_overlaps(trips)

    fixed_trips = [t for t in trips if t["year_fixed"]]
    rep.step("行程年份",
             "行程年份有两种写法，月日范围重叠。统一年份属于分析假设。",
             "为便于比较，将 0040 按 2040 年处理，并标记 year_fixed=1。原值保留在 date_raw、time_raw。",
             [f"原始年份 {year} 共 {len(ds)} 次，日期从 {min(ds)} 到 {max(ds)}"
              for year, ds in sorted(raw_dates.items())] +
             [f"改写行程 {len(fixed_trips)} 次、到访 {sum(v['year_fixed'] for v in visits)} 次",
              "改写后这批行程的星期分布：" + "、".join(f"{k} {c}" for k, c in Counter(t['weekday'] for t in fixed_trips).most_common()),
              "提示：集中在周二，可能与会议日有关，留待分析验证"])
    out_after = sum(v["outside_trip"] for v in visits)
    overnight = sum(t["overnight"] for t in trips)
    zero_len = sum(t["zero_length"] for t in trips)
    extra = [t for t in trips if t["overnight"] and t["end_raw"] >= t["start_raw"]]
    extra_lengths = Counter(t["duration_min"] for t in extra)
    rep.step("跨夜与零时长行程",
             "行程节点只提供开始日期及起止钟点。只比较钟点会漏掉跨日后结束钟点仍然较晚或相同的行程。",
             "保留 start_raw、end_raw。用记者版末次到访日期和原结束钟点构造 end_inferred，"
             "end_rule 记录该规则，end 同步使用推断结果。duration_min 从开始到推断结束，"
             "observed_span_min 从首次到末次到访。分钟数均向下取整。",
             [f"原始结束钟点与末次到访钟点相符 {matching_clocks}/{len(trips)}，区间外到访 {out_after} 条",
              f"跨夜 {overnight} 次，零时长 {zero_len} 次。只比较钟点会漏掉 {len(extra)} 次跨夜行程"
              f"（{'、'.join(sorted({t['person_id'] for t in extra}))}），"
              + "、".join(f"推断 {mins / 60:g} 小时 {count} 次" for mins, count in sorted(extra_lengths.items())),
              f"首次到访时间与记录开始时间一致 {matching_starts} 次，晚于开始时间 {len(trips) - matching_starts} 次",
              "原包 `MC2 Data Description.docx` 说明出行记录仅部分可见。即便推断区间为 29 小时，"
              "也不能据此认定全程都在执行公务。"])
    total_gap = sum(v["minutes_to_next"] or 0 for v in visits)
    rep.step("同刻到访与间隔",
             "同一行程内可能有多条时间相同的地点记录，逐行填入间隔会重复计时。",
             "按时间排序，时间相同保留文件顺序。按 trip_id 和 time 生成 time_group_id，"
             "同刻多条标记 tied_time。仅组首 time_group_first 填写到下一不同时间点的 minutes_to_next，"
             "其余行和末组留空。间隔可能含路程，不能作为某一地点的停留时长。",
             [f"{len(visits)} 条到访，{sum(v['tied_time'] for v in visits)} 条与其他记录同刻，"
              f"共有 {sum(v['time_group_first'] for v in visits)} 个时间组",
              f"按组计入的间隔合计 {total_gap} 整分钟"])
    rep.step("同一委员的行程重叠",
             "不同的行程可能同时覆盖同一个人的同一段时间，直接相加会重复计时。",
             "在统一年份后，按人对推断区间取并集。交集时长大于零才标记双方 overlaps=1，"
             "排除零时长和仅端点相接的情况。以下为记者版按人去重的区间覆盖分钟数。",
             [f"重叠 {overlap_pairs} 对，涉及 {sum(t['overlaps'] for t in trips)} 次行程",
              f"逐行程时长相加为 {sum(t['duration_min'] for t in trips)} 分钟，按人合并后共 {sum(coverage.values())} 分钟"] +
             [f"{p}　{mins} 分钟" for p, mins in sorted(coverage.items())])
    rep.step("按来源比较",
             "节点收录情况和参与记录、到访记录的收录情况可能不同。",
             "n_visits、到访顺序及时间分组基于记者版。n_visits_TROUT、n_visits_FILAH 分别统计各方可见到访，"
             "行程未收录时留空，已收录但无可见地点时为 0。单方分析须先筛 visits，再重排并计算间隔。"
             "topics.stances_* 包含记者版全部参与者。分析委员时，先筛 stances 中的 member 和对应来源，再按议题汇总。",
             [f"{s} 收录 {sum(t['in_'+s] for t in trips)} 次行程，对应 {sum(v['in_'+s] for v in visits)} 条到访，"
              f"{sum(t['n_visits_'+s] == 0 for t in trips)} 次行程无可见地点" for s in SOURCES])

    # 9. 一致性检查：用清洗后的表复算已知数字 ------------------------------
    def gap(rows):
        t = [r["sentiment"] for r in rows if r["sector"] == "tourism" and r["sentiment"] is not None]
        f = [r["sentiment"] for r in rows if r["sector"] == "fishing" and r["sentiment"] is not None]
        return mean(t) - mean(f)

    checks = [
        ("记者版委员表态条数", len(ms), 174),
        ("旅游 / 渔业 / 混合 / 无标签", tuple(Counter(r["sector"] for r in ms)[k] for k in ("tourism", "fishing", "mixed", "unlabelled")), (64, 41, 13, 56)),
        ("TROUT 收录的委员表态", sum(r["in_TROUT"] for r in ms), 54),
        ("FILAH 收录的委员表态", sum(r["in_FILAH"] for r in ms), 78),
        ("TROUT 分差（逐条记录）", round(gap([r for r in ms if r["in_TROUT"]]), 3), -0.579),
        ("FILAH 分差（逐条记录）", round(gap([r for r in ms if r["in_FILAH"]]), 3), 0.776),
        ("记者版六人分差（逐条记录）", round(gap(ms), 3), 0.142),
        ("行程总数", len(trips), 342),
        ("FILAH 行程数", sum(t["in_FILAH"] for t in trips), 189),
        ("FILAH 中的到访", sum(v["in_FILAH"] for v in visits), 165),
        ("FILAH 收录但无可见到访的行程", sum(t["n_visits_FILAH"] == 0 for t in trips), 60),
        ("结束钟点与末次到访钟点相符", matching_clocks, len(trips)),
        ("超出行程起止的到访", out_after, 0),
        ("有日期的会议", len(dated), 2),
        ("跨夜行程", overnight, 27),
        ("零时长行程", zero_len, 18),
        ("同一委员的行程重叠对数", overlap_pairs, 36),
        ("按人合并后区间覆盖合计（分钟）", sum(coverage.values()), 143558),
        ("分组后间隔合计（整分钟）", total_gap, 110134),
    ]
    bad = [c for c in checks if c[1] != c[2]]
    if bad:
        raise ValueError(f"一致性检查未通过：{bad}")
    check_rows = [f"{name}　{got}" for name, got, _ in checks]

    # 10. 写出 -------------------------------------------------------------
    out_dir.mkdir(parents=True, exist_ok=True)
    src_cols = [f"in_{s}" for s in SOURCES]
    tables = {
        "members": (people_rows, ["person_id", "role"] + src_cols),
        "organizations": (org_rows, ["org_id", "type_inferred"] + src_cols),
        "meetings": (meetings, ["meeting_id", "meeting_no", "label", "date_raw", "date"] + src_cols),
        "topics": (topics, ["topic_id", "title", "stances_tourism", "stances_fishing", "stances_mixed", "stances_unlabelled"] + src_cols),
        "items": (items, ["item_id", "kind", "meeting_no", "topic_id", "plan_type", "plan_type_raw", "title", "stub"] + src_cols),
        "item_links": (item_links, ["discussion_id", "plan_id", "status", "status_raw", "plan_is_stub"] + src_cols),
        "item_places": (item_places, ["item_id", "place_id", "relation", "place_known"] + src_cols),
        "stances": (stances, ["stance_id", "item_id", "item_kind", "meeting_no", "topic_id", "participant", "participant_type",
                              "sentiment", "reason", "industry", "industry_raw_null", "sector",
                              "topic_affordable_housing", "topic_seafood_festival"] + src_cols),
        "places": (places, ["place_id", "name", "name_source", "zone", "zone_detail", "lon", "lat", "lat_raw", "lon_raw",
                            "island", "nearest_city", "nearest_city_km", "type_inferred", "coords_missing"] + src_cols),
        "trips": (trips, ["trip_id", "person_id", "date", "date_raw", "weekday", "start", "end", "start_raw", "end_raw",
                          "end_inferred", "end_rule", "duration_min", "observed_span_min", "n_visits",
                          "n_visits_TROUT", "n_visits_FILAH", "year_fixed", "overnight", "zero_length", "overlaps"] + src_cols),
        "visits": (visits, ["visit_id", "trip_id", "person_id", "seq", "place_id", "zone", "time", "time_raw",
                            "time_group_id", "time_group_first", "minutes_to_next", "tied_time", "outside_trip", "year_fixed"] + src_cols),
    }
    bundle = {}
    for name, (rows, cols) in tables.items():
        write_csv(out_dir / f"{name}.csv", rows, cols)
        bundle[name] = [{k: r.get(k) for k in cols} for r in rows]
    with open(out_dir / "mc2_clean.json", "w", encoding="utf-8") as f:
        json.dump(bundle, f, ensure_ascii=False, separators=(",", ":"))
    with open(out_dir / "basemap.json", "w", encoding="utf-8") as f:
        json.dump(basemap, f, ensure_ascii=False, separators=(",", ":"))
    with open(out_dir / "roads.json", "w", encoding="utf-8") as f:
        json.dump(roads, f, ensure_ascii=False, separators=(",", ":"))

    write_report(out_dir / "清洗报告.md", rep, tables, check_rows, zip_path)
    return tables


def write_report(path, rep, tables, check_rows, zip_path):
    lines = ["# VAST 2025 MC2 数据清洗报告", "",
             "本文件由 `scripts/clean_mc2.py` 自动生成，数字均为运行时计算，请勿手改。",
             f"输入文件为 `{zip_path.name}`（主办方原始数据包）。在仓库根目录运行 `python3 scripts/clean_mc2.py` 可重新生成。", "",
             "以记者版为主表，在 `*_raw` 列保留原始时间。年份统一和结束日期补全属于推断，"
             "有争议的行业归类另加标记，供分析时切换。", ""]
    for n, (title, problem, rule, rows) in enumerate(rep.steps, 1):
        lines += [f"## {n}. {title}", "", f"**问题**　{problem}", "", f"**处理**　{rule}", ""]
        lines += [f"- {r}" for r in rows] + [""]
    lines += ["## 一致性检查", "", "用清洗后的表复算前期核对过的数字，全部一致才写出文件。", ""]
    lines += [f"- {r}" for r in check_rows] + [""]
    lines += ["## 输出文件", "",
              "每张表都有 `in_TROUT`、`in_FILAH` 两列（1 表示该记录也出现在对应一方的材料中）。"
              "`mc2_clean.json` 把下列各表打包在一起，供前端直接读取。", "",
              "| 文件 | 行数 | 内容 |", "|---|---:|---|"]
    desc = {
        "members": "6 名委员及职务",
        "organizations": "参与表态的组织",
        "meetings": "会议序号、原始日期字段及可解析的日期",
        "topics": "议题及记者版全部参与者的分行业表态条数",
        "items": "讨论与计划，各属哪次会议、哪个议题",
        "item_links": "讨论 → 计划，附计划状态",
        "item_places": "计划或讨论涉及的地点（travel / refers_to）",
        "stances": "表态：参与者、情感值、理由、行业标签、口径标记",
        "places": "地点：修正后坐标、显示名、功能区、所在区域",
        "trips": "出行人、推断起止区间、首末观测跨度、重叠标记及各来源到访数",
        "visits": "到访顺序、时间、功能区、同刻组和到下一时间点的间隔",
    }
    for name, (rows, _) in tables.items():
        lines.append(f"| `{name}.csv` | {len(rows)} | {desc[name]} |")
    lines += ["", "另有 `basemap.json`：Oceanus 地图底图（岛屿、渔场、保护区多边形，城市与浮标点），"
              "由原包 `oceanus_map.geojson` 整理而来，不属于记者版记录，没有来源标记。", "",
              "`roads.json` 保存赛题路网。nodes 依次为原始节点 ID、经度、纬度，保留 7 位小数。"
              "links 的两项为端点在 nodes 中从 0 起算的下标。", ""]
    path.write_text("\n".join(lines), encoding="utf-8")


def main():
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--zip", type=Path, default=ROOT / "data" / "MC2_release.zip")
    ap.add_argument("--out", type=Path, default=ROOT / "data" / "clean")
    a = ap.parse_args()
    tables = clean(a.zip, a.out)
    for name, (rows, _) in tables.items():
        print(f"{name:14s} {len(rows):5d} 行")
    print(f"已写出到 {a.out}")


if __name__ == "__main__":
    main()
