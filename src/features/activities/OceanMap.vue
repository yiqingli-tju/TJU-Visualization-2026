<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { geoMercator, geoPath, geoGraticule } from 'd3'
import { ArrowLeftRight, Compass, Minus, Plus, Scan, RotateCcw } from '@lucide/vue'
import { basemap, db, getEvidence } from '../../shared/data'
import { sourceName, zoneName } from '../../shared/labels'
import { fmt, useAtlas, zoneColor } from './atlas'
import { geography, placeSymbols, type GeoPoint, type Geography, type CityPair } from './model'

const a = useAtlas()
const root = ref<HTMLDivElement>()
const w = ref(820),
  h = ref(425)
let observer: ResizeObserver
onMounted(() => {
  observer = new ResizeObserver(([e]) => {
    if (e.contentRect.width) {
      w.value = e.contentRect.width
      h.value = e.contentRect.height
    }
  })
  observer.observe(root.value!)
})
onUnmounted(() => observer?.disconnect())
const detailed = ref(false),
  world = ref(false),
  swipe = ref(47)
const zoom = ref(1),
  panX = ref(0),
  panY = ref(0)
const small = computed(() => w.value < 555)
const projection = computed(() => {
  const width = w.value,
    height = h.value
  if (world.value)
    return geoMercator().fitExtent(
      [
        [36, 36],
        [width - 36, height - 36],
      ],
      basemap,
    )
  const pad = Math.min(90, width * 0.135)
  return geoMercator().fitExtent(
    [
      [pad, small.value ? 65 : 79],
      [width - pad, height - (small.value ? 57 : 62)],
    ],
    {
      type: 'MultiPoint',
      coordinates: db.places.filter((p) => p.lon !== null && p.lat !== null).map((p) => [p.lon!, p.lat!]),
    },
  )
})
const islands = computed(() => {
  const draw = geoPath(projection.value)
  return basemap.features
    .filter((f) => f.properties.kind === 'Island')
    .map((f) => ({ name: f.properties.name, path: draw(f) ?? '', center: draw.centroid(f) }))
})
const marineAreas = computed(() => {
  const draw = geoPath(projection.value)
  return basemap.features
    .filter((f) => f.geometry.type === 'Polygon' && f.properties.kind !== 'Island')
    .map((f) => ({
      name: f.properties.name,
      fish: f.properties.kind === 'Fishing Ground',
      path: draw(f) ?? '',
    }))
})
const graticule = computed(
  () =>
    geoPath(projection.value)(
      geoGraticule()
        .extent([
          [-170, 36],
          [-161, 43],
        ])
        .step([0.25, 0.25])(),
    ) ?? '',
)
const position = (lon: number, lat: number): [number, number] => {
  const [x, y] = projection.value([lon, lat])!
  return [x * zoom.value + panX.value, y * zoom.value + panY.value]
}
const scaleKm = computed(() => {
  const perKm = (projection.value.scale() * zoom.value) / (6371 * Math.cos((39.4 * Math.PI) / 180))
  const km =
    [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100]
      .filter((i) => i * perKm < Math.min(91, w.value * 0.16))
      .at(-1) ?? 0.02
  return { px: perKm * km, label: km < 1 ? Math.round(km * 1000) + ' m' : km + ' km' }
})
function home() {
  world.value = false
  zoom.value = 1
  panX.value = 0
  panY.value = 0
}
function resize(z: number, x = w.value / 2, y = h.value / 2) {
  const next = Math.min(180, Math.max(1, z))
  panX.value = next === 1 ? 0 : x - ((x - panX.value) * next) / zoom.value
  panY.value = next === 1 ? 0 : y - ((y - panY.value) * next) / zoom.value
  zoom.value = next
}
function fitPoints(points: GeoPoint[]) {
  if (!points.length) return
  home()
  const xy = points.map((p) => projection.value([p.lon, p.lat])!)
  const xs = xy.map((p) => p[0]),
    ys = xy.map((p) => p[1])
  const left = Math.min(...xs),
    right = Math.max(...xs),
    top = Math.min(...ys),
    bottom = Math.max(...ys)
  const k = Math.max(
    1,
    Math.min(120, (w.value - 115) / Math.max(1, right - left), (h.value - 132) / Math.max(1, bottom - top)),
  )
  zoom.value = k
  panX.value = w.value / 2 - ((left + right) * k) / 2
  panY.value = h.value / 2 - ((top + bottom) * k) / 2
}
function showArchipelago() {
  setDetail(false)
  world.value = true
}
function showLink(pair: CityPair) {
  leave()
  a.list(pair.a + ' · ' + pair.b, pair.ids, true)
}
function setDetail(on: boolean) {
  detailed.value = on
  home()
}
const activeCity = computed(() => (a.pane.kind === 'places' ? a.pane.city : undefined))
const activePlace = computed(() => (a.pane.kind === 'place' ? a.pane.id : undefined))
function locate() {
  if (!w.value) return
  const city = activeCity.value
  if (city) {
    detailed.value = true
    fitPoints(a.geo.places.filter((p) => getEvidence('place', p.id)?.nearest_city === city))
  } else if (activePlace.value) {
    detailed.value = true
    const target = activePlace.value
    const near = getEvidence('place', target)?.nearest_city
    fitPoints(a.geo.places.filter((p) => getEvidence('place', p.id)?.nearest_city === near))
  } else if (a.pane.kind === 'overview' || a.pane.kind === 'trip') {
    setDetail(false)
  }
}
watch([activeCity, activePlace, () => a.pane.kind, w, h], locate, { immediate: true })
watch(
  () => a.compare !== null,
  () => {
    swipe.value = 47
  },
)
type Drag = { x: number; y: number; px: number; py: number; id: number; type: 'swipe' | 'pan' }
const drag = ref<Drag | null>(null)
function start(e: PointerEvent, type: Drag['type']) {
  if (e.button !== 0 || !e.isPrimary) return
  if (type === 'pan' && zoom.value === 1) return
  const target = e.currentTarget as HTMLElement
  drag.value = { x: e.clientX, y: e.clientY, px: panX.value, py: panY.value, id: e.pointerId, type }
  target.setPointerCapture(e.pointerId)
  e.preventDefault()
}
function move(e: PointerEvent) {
  const d = drag.value
  if (!d || d.id !== e.pointerId) return
  if (d.type === 'swipe') {
    const rect = root.value!.getBoundingClientRect()
    swipe.value = Math.max(0, Math.min(100, (100 * (e.clientX - rect.left)) / rect.width))
    return
  }
  panX.value = Math.min(w.value * 0.28, Math.max(w.value * (0.72 - zoom.value), d.px + e.clientX - d.x))
  panY.value = Math.min(h.value * 0.28, Math.max(h.value * (0.72 - zoom.value), d.py + e.clientY - d.y))
}
function wheel(e: WheelEvent) {
  if (!e.ctrlKey && !e.metaKey) return
  e.preventDefault()
  const rect = root.value!.getBoundingClientRect()
  resize(zoom.value * Math.exp(-e.deltaY * 0.008), e.clientX - rect.left, e.clientY - rect.top)
}
const hint = ref<{ x: number; y: number; title: string; detail: string } | null>(null)
function hover(p: GeoPoint, x: number, y: number) {
  if (drag.value) return
  if (detailed.value) a.hover('place', p.id)
  else a.cityHover = p.id
  const info = detailed.value
    ? (zoneName[getEvidence('place', p.id)?.zone ?? ''] || '未知区域') + ' · '
    : p.placeIds.length + ' 个地点 · '
  hint.value = {
    x,
    y,
    title: p.name,
    detail: info + p.visits.length + ' 条到访 · ' + new Set(p.visits.map((v) => v.person_id)).size + ' 人',
  }
}
function leave() {
  a.clearHover()
  hint.value = null
}
function pick(p: GeoPoint) {
  leave()
  if (detailed.value) a.selectPlace(p.id)
  else a.selectGroup({ city: p.id })
}
const activeTrip = computed(() => (a.pane.kind === 'trip' ? a.travel.byId.get(a.pane.id) : undefined))
const activeVisits = computed(() => new Set(activeTrip.value?.visits.map((v) => v.visit_id)))
const activeLinkIds = computed(() => {
  if (activeTrip.value) return new Set([activeTrip.value.trip.trip_id])
  if (!a.focus && !a.highlighted && !a.previewDay && !a.store.hovered) return null
  return new Set(
    a.travel.journeys
      .filter(
        (j) =>
          a.marked('trip', j.trip.trip_id) ||
          a.hovered('trip', j.trip.trip_id) ||
          (!a.highlighted && j.trip.person_id === a.focus) ||
          a.previewDay?.journeys.includes(j),
      )
      .map((j) => j.trip.trip_id),
  )
})
function engaged(p: GeoPoint) {
  return (
    p.visits.some(
      (v) =>
        a.lit(v) ||
        a.hovered('visit', v.visit_id) ||
        a.previewDay?.visits.includes(v) ||
        (!a.highlighted && v.person_id === a.focus) ||
        activeVisits.value.has(v.visit_id),
    ) || p.placeIds.some((id) => a.marked('place', id) || a.hovered('place', id))
  )
}
const sizeFactor = computed(() => Math.min(1.22, w.value / 750, h.value / 420))
const nodeSize = (n: number) =>
  world.value
    ? Math.max(2, Math.sqrt(n) * Math.min(0.45, sizeFactor.value * 0.52))
    : detailed.value
      ? Math.max(3, Math.sqrt(n) * 1.44)
      : Math.max(5, Math.sqrt(n) * 1.64 * Math.max(0.68, sizeFactor.value))
const symbols = computed(() =>
  placeSymbols(
    a.geo.places.map((p) => {
      const [x, y] = position(p.lon, p.lat)
      return { x, y, id: p.id, r: nodeSize(p.visits.length) }
    }),
    w.value,
    h.value,
  ),
)
const selectedPoint = computed(() =>
  detailed.value && activePlace.value ? symbols.value.get(activePlace.value) : undefined,
)
const magnifier = computed(() => {
  const proj = geoMercator().fitExtent(
    [
      [6, 5],
      [104, 64],
    ],
    {
      type: 'MultiPoint',
      coordinates: db.places.filter((p) => p.lon !== null && p.lat !== null).map((p) => [p.lon!, p.lat!]),
    },
  )
  const center = projection.value.invert!([
    (w.value / 2 - panX.value) / zoom.value,
    (h.value / 2 - panY.value) / zoom.value,
  ])!
  const [x, y] = proj(center)!
  return {
    islands: basemap.features.filter((f) => f.properties.kind === 'Island').map((f) => geoPath(proj)(f)),
    x,
    y,
  }
})
const cityAnchor: Record<string, string> = {
  Himark: 'east',
  Lomark: 'west',
  Haacklee: 'east',
  'Port Grove': 'north',
  Centralia: 'west',
  Paackland: 'north',
  'South Paackland': 'south',
}
function layout(p: GeoPoint) {
  const [x, y] = position(p.lon, p.lat)
  const r = nodeSize(p.visits.length)
  const side = cityAnchor[p.id]
  let dy = side === 'north' ? -r - 12 : side === 'south' ? r + 13 : 0
  let dx = side === 'west' ? -r - 8 : side === 'east' ? r + 8 : 0
  if (small.value && p.id === 'Lomark') {
    dy = r + 12
    dx = 0
  }
  const lim = (small.value ? 2.65 : 3.65) * p.name.length
  if (!dx) dx = Math.min(w.value - lim - 8 - x, Math.max(lim + 8 - x, 0))
  const where = detailed.value ? symbols.value.get(p.id) : undefined
  return {
    x: where?.x ?? x,
    y: where?.y ?? y,
    x0: x,
    y0: y,
    r,
    dx,
    dy,
    anchor: dy ? 'middle' : dx < 0 ? 'end' : 'start',
  }
}
function path(l: CityPair, ps: Map<string, { x: number; y: number }>) {
  const { x, y } = ps.get(l.a)!,
    to = ps.get(l.b)!
  const flip = to.x > x ? 1 : -1
  const bend = (Math.abs(to.x - x) > w.value * 0.45 ? 0.25 : 0.34) * flip
  const cx = (x + to.x) / 2 + (to.y - y) * bend,
    cy = (y + to.y) / 2 - (to.x - x) * bend
  return 'M' + x + ' ' + y + ' Q' + cx + ' ' + cy + ' ' + to.x + ' ' + to.y
}
// 刷中一条跨夜行程的一次到访，不等于这趟行程的每对城市都在选中时段内出现过。
const brushedPairs = computed(() => {
  const range = a.state.timeBrush
  if (!range) return null
  const pairs = (geo: Geography) => {
    const visits = geo.places.flatMap((p) => p.visits.filter((v) => v.time >= range[0] && v.time <= range[1]))
    return new Map(geography(visits).links.map((l) => [l.a + '|' + l.b, l.ids]))
  }
  return { old: a.beforeGeo && pairs(a.beforeGeo), current: pairs(a.geo) }
})
function layer(geo: Geography, old: boolean) {
  const pairs = old ? brushedPairs.value?.old : brushedPairs.value?.current
  const dots = (detailed.value ? geo.places : geo.cities)
    .map((p) => ({
      ...layout(p),
      p,
      lit: engaged(p),
      direct: p.placeIds.some((id) => a.marked('place', id) === 'direct'),
      brushed: a.state.timeBrush
        ? p.visits.filter((v) => v.time >= a.state.timeBrush![0] && v.time <= a.state.timeBrush![1]).length
        : 0,
      extra: !old && a.compare ? p.visits.filter((v) => a.extraIds.has(v.visit_id)).length : 0,
      color: detailed.value ? zoneColor(p.visits[0].zone) : '#0a6766',
    }))
    .sort((a, b) => Number(a.lit) - Number(b.lit) || b.r - a.r)
  const centers = new Map(dots.map((p) => [p.p.id, p]))
  const links =
    detailed.value || world.value
      ? []
      : geo.links.map((l) => {
          const inside = pairs?.get(l.a + '|' + l.b) ?? []
          const hot =
            a.cityHover !== null
              ? l.a === a.cityHover || l.b === a.cityHover
              : pairs && !a.selected.length && !activeTrip.value && !a.previewDay && !a.store.hovered
                ? inside.length > 0
                : l.ids.some((id) => activeLinkIds.value?.has(id))
          return {
            ...l,
            inside,
            hot,
            d: path(l, centers),
            width: (0.4 + l.ids.length * 0.041) * Math.max(0.7, sizeFactor.value),
          }
        })
  return { old, links, dots }
}
const layers = computed(() => [...(a.beforeGeo ? [layer(a.beforeGeo, true)] : []), layer(a.geo, false)])
function linkEnter(l: CityPair & { inside: string[] }, e: PointerEvent) {
  const rect = root.value!.getBoundingClientRect()
  hint.value = {
    x: e.clientX - rect.left,
    y: e.clientY - rect.top,
    title: l.a + ' · ' + l.b,
    detail:
      l.ids.length +
      ' 次同程' +
      (a.state.timeBrush ? ' · 时段内 ' + l.inside.length + ' 次' : '') +
      ' · 点击查看全部',
  }
}
const widthRatio = computed(() => (swipe.value * w.value) / 100)
const brushed = computed(() => a.state.timeBrush && !a.selected.length && !a.store.selection.brushed)
</script>

<template>
  <div
    class="ocean-map"
    :class="{ comparing: a.compare, detail: detailed, narrow: small }"
    ref="root"
    @pointermove="move"
    @pointerup="drag = null"
    @pointercancel="drag = null"
    @wheel="wheel"
  >
    <svg
      class="chart"
      role="group"
      :viewBox="'0 0 ' + w + ' ' + h"
      aria-label="Oceanus 到访地图"
      :class="{ zoomed: zoom > 1 }"
      @pointerdown.self="start($event, 'pan')"
    >
      <defs>
        <pattern
          id="oa-sand"
          width="5"
          height="5"
          patternUnits="userSpaceOnUse"
          :patternTransform="'scale(' + 1 / zoom + ')'"
        >
          <circle cx="2" cy="2" r=".6" fill="#b1bba2" opacity=".42" />
        </pattern>
        <clipPath id="oa-left"><rect :width="widthRatio" :height="h" /></clipPath>
        <clipPath id="oa-right"><rect :x="widthRatio" :width="w - widthRatio" :height="h" /></clipPath>
      </defs>
      <g pointer-events="none">
        <g :transform="'translate(' + panX + ' ' + panY + ') scale(' + zoom + ')'">
          <path
            :d="graticule"
            fill="none"
            stroke="#91bcc0"
            vector-effect="non-scaling-stroke"
            opacity=".45"
            stroke-width=".7"
            stroke-dasharray="3 4"
          />
          <g v-if="world">
            <path
              v-for="z in marineAreas"
              :key="z.name"
              :d="z.path"
              vector-effect="non-scaling-stroke"
              :fill="z.fish ? '#e0a565' : '#4a9f92'"
              fill-opacity=".14"
              :stroke="z.fish ? '#bd8957' : '#408a7c'"
              stroke-dasharray="4 4"
              stroke-width="1"
            />
          </g>
          <g v-for="i in islands" :key="i.name" stroke-linejoin="round" fill="none">
            <path
              v-for="b in [38, 24, 12]"
              :key="b"
              :d="i.path"
              vector-effect="non-scaling-stroke"
              stroke="#fff"
              stroke-opacity=".29"
              :stroke-width="b"
            />
            <path
              :d="i.path"
              fill="#f6f6eb"
              vector-effect="non-scaling-stroke"
              stroke="#93b7aa"
              stroke-width="1.1"
            />
            <path :d="i.path" fill="url(#oa-sand)" />
          </g>
        </g>
        <g v-if="world && zoom === 1" font-size="11" fill="#456972" text-anchor="middle" font-style="italic">
          <text
            v-for="i in islands"
            :key="i.name"
            :x="i.center[0]"
            :y="i.center[1] + (i.name === 'Silent Sanctuary' ? 31 : i.name === 'Suna Island' ? -60 : -36)"
          >
            {{ i.name }}
          </text>
        </g>
        <g v-if="zoom === 1 && !world && !small && !a.compare" class="map-type">
          <text :x="w * 0.535" :y="h * 0.087" text-anchor="middle">O C E A N U S</text>
        </g>
      </g>
      <g
        v-for="layer in layers"
        :key="String(layer.old)"
        :clip-path="a.compare ? 'url(#oa-' + (layer.old ? 'left' : 'right') + ')' : undefined"
      >
        <g
          v-for="l in layer.links"
          :key="l.a + l.b"
          class="flow"
          @pointerenter="linkEnter(l, $event)"
          @pointerleave="leave"
          @click="showLink(l)"
        >
          <path :d="l.d" stroke="transparent" fill="none" stroke-width="9" />
          <path
            class="arc"
            :d="l.d"
            :stroke="l.hot ? '#275a9c' : '#187c82'"
            :stroke-width="l.width"
            :opacity="l.hot ? 0.88 : activeLinkIds || a.cityHover || a.state.timeBrush ? 0.12 : 0.44"
            fill="none"
          />
        </g>
        <g v-if="detailed" pointer-events="none">
          <template v-for="p in layer.dots" :key="p.p.id">
            <line
              v-if="p.x !== p.x0 || p.y !== p.y0"
              :x1="p.x"
              :y1="p.y"
              :x2="p.x0"
              :y2="p.y0"
              stroke="#496c76"
              stroke-width=".75"
              opacity=".56"
            />
          </template>
        </g>
        <g
          v-for="dot in layer.dots"
          :key="dot.p.id"
          :transform="'translate(' + dot.x + ' ' + dot.y + ')'"
          role="button"
          class="pin"
          :tabindex="detailed ? -1 : 0"
          :data-city="detailed ? undefined : dot.p.id"
          :data-map-place="detailed ? dot.p.id : undefined"
          :aria-label="dot.p.name + '，' + dot.p.visits.length + ' 条到访'"
          :aria-pressed="dot.direct"
          @pointerenter="hover(dot.p, dot.x, dot.y)"
          @focus="hover(dot.p, dot.x, dot.y)"
          @blur="leave"
          @pointerleave="leave"
          @click="pick(dot.p)"
          @keydown.enter.prevent="pick(dot.p)"
          @keydown.space.prevent="pick(dot.p)"
        >
          <g
            :opacity="
              !dot.lit && (a.highlighted || a.focus || a.previewDay || brushed || activeTrip) ? 0.47 : 1
            "
          >
            <circle
              v-if="dot.lit"
              :r="dot.r + (detailed ? 2 : 5)"
              fill="none"
              stroke="#345fa5"
              :stroke-width="detailed ? 1.5 : 2.7"
            />
            <circle v-if="!detailed" :r="dot.r + 4" fill="#0c635d" opacity=".13" />
            <circle
              :r="dot.r"
              class="marker"
              :fill="dot.extra ? '#ce652d' : dot.lit && !detailed && !a.compare ? '#315e9c' : dot.color"
              stroke="white"
              :stroke-width="detailed ? 1.2 : 2"
            />
            <circle
              v-if="dot.extra && dot.extra < dot.p.visits.length"
              :r="nodeSize(dot.p.visits.length - dot.extra)"
              fill="#0a6766"
            />
            <text
              v-if="!detailed && dot.r >= 10"
              class="node-label"
              y=".34em"
              text-anchor="middle"
              :font-size="Math.min(14, Math.floor(dot.r * 0.84))"
            >
              {{ dot.p.visits.length }}
            </text>
          </g>
          <text
            v-if="!detailed && !world"
            class="city-name"
            :font-size="small ? 10.2 : 12.8"
            :x="dot.dx"
            :y="dot.dy"
            dy=".35em"
            :text-anchor="dot.anchor"
          >
            {{ dot.p.name }}{{ dot.r < 10 ? ' · ' + dot.p.visits.length : '' }}
          </text>
          <g
            v-if="dot.brushed && !detailed && !world"
            :transform="'translate(' + dot.r * 0.86 + ',' + -dot.r * 0.84 + ')'"
            pointer-events="none"
          >
            <rect x="-14" y="-9" width="28" height="17" fill="#284a8b" stroke="white" rx="5" />
            <text text-anchor="middle" font-size="10.5" fill="white" y="3">{{ dot.brushed }}</text>
          </g>
        </g>
      </g>
    </svg>
    <div
      v-if="selectedPoint && !hint"
      class="map-name"
      :style="{
        left: 'clamp(95px,' + selectedPoint.x + 'px,100% - 95px)',
        top: (selectedPoint.y > 110 ? selectedPoint.y - 57 : selectedPoint.y + 26) + 'px',
      }"
    >
      {{ getEvidence('place', selectedPoint.id)?.name }}
    </div>
    <button class="inset" v-if="zoom > 2 && !small && !world" title="回到城市总览" @click="setDetail(false)">
      <svg viewBox="0 0 110 69" aria-hidden="true">
        <path
          v-for="(d, i) in magnifier.islands"
          :key="i"
          :d="d ?? ''"
          fill="#f7f8f1"
          stroke="#89b5b5"
          stroke-width=".6"
        />
        <circle :cx="magnifier.x" :cy="magnifier.y" fill="#265ba2" stroke="white" stroke-width="2" r="5" />
      </svg>
    </button>
    <div v-if="!a.compare" class="map-toggle">
      <button :aria-pressed="!detailed" @click="setDetail(false)">按城市</button>
      <button :aria-pressed="detailed" @click="setDetail(true)">按地点</button>
    </div>
    <template v-else>
      <div class="split-title old" v-if="swipe > 16">
        {{ sourceName[a.reference] }} {{ fmt(a.compare.before.visits.length) }}
      </div>
      <div class="split-title new" v-if="swipe < 84">记者版 {{ fmt(a.compare.after.visits.length) }}</div>
      <div
        class="curtain"
        :style="{ left: swipe + '%' }"
        role="slider"
        aria-label="拖动对照分隔线"
        tabindex="0"
        :aria-valuenow="Math.round(swipe)"
        aria-valuemin="0"
        aria-valuemax="100"
        @pointerdown="start($event, 'swipe')"
        @keydown.left.prevent="swipe = Math.max(0, swipe - 5)"
        @keydown.right.prevent="swipe = Math.min(100, swipe + 5)"
        @keydown.home.prevent="swipe = 0"
        @keydown.end.prevent="swipe = 100"
        @dblclick="swipe = 50"
      >
        <i><ArrowLeftRight :size="17" /></i>
      </div>
    </template>
    <div class="zoom">
      <button title="放大" aria-label="放大地图" :disabled="zoom >= 180" @click="resize(zoom * 1.65)">
        <Plus />
      </button>
      <button title="缩小" aria-label="缩小地图" :disabled="zoom <= 1" @click="resize(zoom / 1.65)">
        <Minus />
      </button>
      <button title="回到出行范围" aria-label="回到出行范围" @click="setDetail(false)"><RotateCcw /></button>
      <button title="全岛范围" aria-label="全岛范围" :aria-pressed="world" @click="showArchipelago">
        <Scan />
      </button>
    </div>
    <div v-if="!small" class="north" aria-hidden="true"><span>N</span><Compass /></div>
    <div class="map-foot">
      <span class="legend" v-if="world"><i />到访数 <i class="fish" />渔场 <i class="reserve" />保护区</span>
      <span class="legend" v-else-if="a.compare"><i />基准到访 <i class="added" />新增到访</span>
      <span class="legend" v-else-if="detailed">面积为到访数 · 引线指向原坐标</span>
      <span class="legend" v-else-if="a.state.timeBrush"><i />总到访 <b>蓝色角标 · 刷中到访</b></span>
      <span class="legend" v-else
        ><i />到访数 <em />同程次数<span v-if="!small"> · 按最近城市汇总</span></span
      >
      <span class="scale" :style="{ width: scaleKm.px + 'px' }">{{ scaleKm.label }}</span>
    </div>
    <div v-if="!a.travel.visits.length" class="blank-map">当前范围没有可见到访</div>
    <div
      v-if="hint && !drag"
      class="map-tip"
      :style="{
        left: Math.max(6, Math.min(w - 204, hint.x - 98)) + 'px',
        top: (hint.y > 106 ? hint.y - 97 : hint.y + 36) + 'px',
      }"
    >
      <b>{{ hint.title }}</b
      ><br />{{ hint.detail }}
    </div>
  </div>
</template>

<style scoped>
.ocean-map {
  position: relative;
  isolation: isolate;
  overflow: hidden;
  background:
    radial-gradient(ellipse at 30% 0%, #dbeef1, transparent 63%),
    linear-gradient(116deg, #c7e5e7, #c4dfe4 46%, #cce6e4);
  user-select: none;
}
.inset {
  position: absolute;
  left: 14px;
  bottom: 53px;
  border: 2px solid white;
  border-radius: 8px;
  box-shadow: 0 2px 6px #24474922;
  overflow: hidden;
}
.inset svg {
  width: 102px;
  height: 64px;
  background: #d0e9ec;
}
.map-name {
  position: absolute;
  pointer-events: none;
  transform: translateX(-50%);
  border-radius: 6px;
  padding: 5px 9px;
  max-width: 185px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  background: #fff;
  box-shadow: 0 2px 5px #173c4126;
  color: #234d83;
  font-size: 12px;
  font-weight: 640;
}
.legend b {
  color: #284a8b;
  font-weight: 550;
}
.chart {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  display: block;
  touch-action: pan-y;
}
.chart.zoomed {
  cursor: grab;
  touch-action: none;
}
.chart.zoomed:active {
  cursor: grabbing;
}
.map-type {
  font:
    italic 16px Georgia,
    serif;
  fill: #4e858e;
  letter-spacing: 3px;
}
.flow,
.pin {
  cursor: pointer;
  outline: none;
}
.flow:hover .arc {
  stroke: #193d72;
  opacity: 0.92;
}
.pin:is(:hover, :focus-visible) .marker {
  stroke: #294f84;
  stroke-width: 3;
}
.node-label {
  font-weight: 710;
  fill: white;
  letter-spacing: -0.04em;
  paint-order: stroke;
  stroke: #193c4144;
  stroke-width: 2px;
}
.city-name {
  font-weight: 650;
  fill: #18383e;
  letter-spacing: -0.01em;
  paint-order: stroke;
  stroke: #fcfcf7;
  stroke-width: 3.5px;
  stroke-linejoin: round;
}
.map-toggle,
.zoom,
.split-title {
  position: absolute;
  display: flex;
  gap: 2px;
  padding: 3px;
  background: #fffffff2;
  box-shadow: 0 1px 5px #1d575619;
  border: 1px solid #4372701c;
  border-radius: 9px;
}
.map-toggle,
.split-title.old {
  left: 15px;
  top: 14px;
}
.map-toggle button,
.zoom button {
  border-radius: 6px;
  color: #486464;
  font-size: 12px;
  font-weight: 570;
  line-height: 1;
  padding: 7px 11px;
}
.map-toggle button:hover,
.zoom button:hover {
  background: #e5f0ef;
  color: var(--oa-pine);
}
.map-toggle button[aria-pressed='true'] {
  background: #dff0ed;
  color: var(--oa-pine);
}
.zoom {
  right: 14px;
  top: 46%;
  transform: translateY(-50%);
  flex-direction: column;
  gap: 1px;
}
.zoom button {
  padding: 7px;
}
.zoom button:disabled {
  opacity: 0.4;
}
.north {
  position: absolute;
  right: 21px;
  top: 16px;
  display: grid;
  justify-items: center;
  gap: 3px;
  font:
    bold 10px/1 ui-monospace,
    monospace;
  color: #45656d;
  pointer-events: none;
}
.north svg {
  width: 23px;
  height: 23px;
  transform: rotate(-45deg);
  stroke-width: 1.6;
}
.map-foot {
  position: absolute;
  bottom: 14px;
  left: 16px;
  right: 17px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: #35575a;
  pointer-events: none;
}
.legend {
  display: inline-flex;
  align-items: center;
  padding: 5px 9px;
  gap: 6px;
  border-radius: 6px;
  background: #fcfffeeb;
  box-shadow: 0 1px 5px #1d575610;
}
.legend i {
  height: 9px;
  width: 9px;
  border-radius: 50%;
  background: #09635e;
}
.legend em {
  height: 3px;
  width: 18px;
  background: #60a6a9;
  border-radius: 4px;
  margin-left: 5px;
}
.legend i.added {
  background: #ce652d;
  margin-left: 6px;
}
.legend i.fish,
.legend i.reserve {
  background: #eed6b9;
  border-radius: 2px;
  border: 1px dashed #bd8957;
}
.legend i.reserve {
  background: #a7d2c7;
  border-color: #408a7c;
}
.scale {
  height: 19px;
  line-height: 9px;
  border-bottom: 2px solid #42656c;
  text-align: center;
  position: relative;
  white-space: nowrap;
  font-size: 10px;
  text-shadow: 0 0 3px white;
}
.scale:before,
.scale:after {
  content: '';
  height: 5px;
  width: 2px;
  background: #42656c;
  position: absolute;
  bottom: 0;
  left: 0;
}
.scale:after {
  left: auto;
  right: 0;
}
.blank-map,
.map-tip {
  position: absolute;
  padding: 10px 13px;
  border-radius: 8px;
  color: white;
  background: #122f36ee;
  pointer-events: none;
  font-size: 12px;
  line-height: 1.55;
}
.blank-map {
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  white-space: nowrap;
}
.map-tip {
  width: 198px;
  z-index: 4;
  box-shadow: 0 4px 18px #10383733;
  overflow-wrap: anywhere;
}
.split-title {
  font-weight: 650;
  color: var(--oa-pine);
  padding: 5px 10px;
  font-size: 12px;
}
.split-title.new {
  top: 14px;
  right: 60px;
  color: var(--oa-added);
}
.curtain {
  position: absolute;
  top: 0;
  bottom: 0;
  transform: translateX(-50%);
  cursor: ew-resize;
  width: 19px;
  touch-action: none;
  display: grid;
  place-items: center;
}
.curtain:before {
  position: absolute;
  content: '';
  width: 3px;
  top: 0;
  bottom: 0;
  left: 8px;
  background: white;
  box-shadow: 0 0 5px #19323a55;
}
.curtain i {
  position: absolute;
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  background: white;
  box-shadow: 0 2px 10px #20394133;
  color: #134d53;
}
.ocean-map.narrow .zoom {
  flex-direction: row;
  transform: none;
  top: 8px;
  right: 9px;
}
.ocean-map.narrow.comparing .zoom {
  top: auto;
  bottom: 43px;
}
.ocean-map.narrow .north {
  display: none;
}
.ocean-map.narrow .split-title.new {
  right: 9px;
}
.ocean-map.narrow .map-foot {
  font-size: 10px;
}
@media (max-width: 1050px) {
  .map-toggle,
  .split-title.old {
    left: 9px;
    top: 9px;
  }
  .map-toggle button {
    padding: 6px 9px;
  }
  .zoom {
    right: 7px;
    top: 34%;
  }
  .zoom button {
    padding: 5px;
  }
  .map-foot {
    bottom: 10px;
    left: 10px;
    right: 10px;
  }
  .north {
    right: 12px;
    top: 10px;
  }
  .split-title.new {
    top: 9px;
    right: 44px;
  }
}
</style>
