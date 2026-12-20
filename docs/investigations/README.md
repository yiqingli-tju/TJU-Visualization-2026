# 谁被漏掉了？　调查与复核

**新增调查**　[从 45 条到一句话](图表调查.md)收录第 12–21 份快照、操作路径和相应的原始证据。试用七步专题可以从首页进入，也可在工作台地址后加 `#simone`。要看三份材料的周内分布，可直接走 `#weekly/night`。下面保留第 01–11 份复核案例。旧版截图中的双口径曲线可在「补回证据」里切换。

**第一次试用**　按[运行说明](../../README.md#运行公共工作台)打开网页，点首页「8 步调查导览」。可以改计权、选人、查原文。切换到新步骤会载入该步的参考条件。点当前步骤只回到相应画面。结束时可以保留当前调查或返回进入前的状态。需要单独查某一题，可点「目录」。

**复现**　先自己完成一遍，再用下表的 JSON 核对。点工作台右上方「保存快照」图标，选「导入快照」，从本目录的 [snapshots](snapshots/) 选文件。导入会替换当前历史，有需要请先保存。快照还原分析条件与证据，导入后用「目录」去相应章节。主题、滚动位置、地图缩放和悬停预览不属于快照，和图中位置可以不同。「只列高亮」也可手动切换。GitHub 网页查看 JSON 时应下载原文件，不能把 GitHub 预览页面另存为 JSON。

[逐题手册 A](../../src/features/sources/README.md)　[逐题手册 B](../../src/features/activities/README.md)　[逐题手册 C](../../src/features/people/README.md)　[设计演进](../evolution/README.md)　[队友复核与答辩](../交付物/README.md)

## 一次演示能看出哪些变化

| 问题与入口 | 操作与判读 | 对照证据 |
| --- | --- | --- |
| Q1 行业分差 | 点击旅游方的 Teddy 圆环。全组分差仍然是 −0.579，个人有 22 条参与。渔业方和旅游方只有主席的 12 条重合。 | [来源图](evidence/a1-sources.jpg) · [01](snapshots/01-coverage.json) |
| Q3 补回证据 | 从旅游方先补 Simone 的 45 条，逐条分差为 +0.139，人场合并为 −0.118。只补这一人已经能让两种算法判断相反。 | [路径](evidence/a3-order.jpg) · [02](snapshots/02-restore.json) |
| Q3 优先补回 | 改成先补 Carol。第一步逐条为 −0.366，补齐后仍为 +0.142。 | [换序](evidence/a3-carol.jpg) · [03](snapshots/03-reorder.json) |
| Q3 口径检验 | 在记者版选择按人场合并，分差为 −0.029。比较仅改变一个开关的八对结果。 | [16 种口径](evidence/a3-spec.jpg) · [04](snapshots/04-meeting.json) |
| Q2 委员足迹 | 打开「会议与时间」读 Tante 排名，参与第一，观测跨度和推断覆盖均最短。点第 8 场或查 trip_9。[按时刻核查](../../src/features/activities/evidence/04-trip9.png) | [六人排名](../../src/features/activities/evidence/02-gaps.png) · [B 的复现步骤](../../src/features/activities/README.md) |
| Q4 个人画像 | 选 Teddy，比较旅游方与记者版，点旅游区。多 21 条该区域到访，参与和分差不变。 | [到访](evidence/c4-teddy.jpg) · [05](snapshots/05-teddy.json) |
| Q4 取样偏差 | 比较两种排行，点 Simone，突出 204 条遗漏到访。回到地图锁定同一批 189 次行程。 | [双排名](evidence/c4-rank.jpg) · [06](snapshots/06-simone.json) |
| Q4 理由网络 | 选第一句原文。34 条参与跨 8 场，只涉及 1 人。按场次点开，回到证据只列高亮。 | [连线与原话](evidence/c4-phrase.jpg) · [07](snapshots/07-phrase.json) |
| Q4 同场辩论 | 点第 7 场住房辩论，看同一讨论中 Ed 的 +1 与 Simone 的 −1。 | [两方原文](evidence/c4-debate.jpg) · [08](snapshots/08-debate.json) |
| 自拟 Q5 换人实验 | 选旅游方，点 Teddy 行与 Simone 列。模拟为 +0.490，真实样本不变，9 种换法中 3 种由负转正。 | [矩阵](evidence/c5-swap.jpg) · [09](snapshots/09-swap.json) |
| Q5 固定名单切计权 | 按人场合并后同一模拟为 +0.360，只有这一种转正。单独对照真实样本和模拟。 | [合并后](evidence/c5-merged.jpg) · [10](snapshots/10-merged.json) |
| Q5 名单与实际计入 | 重置，仅开委员等权，选 Carol、Tante、Teddy。缺渔业评分的两位无法纳入，−1.350 来自 1 人。 | [样本提示](evidence/c5-paired.jpg) · [11](snapshots/11-paired.json) |

**再交叉验证一次。** 从旅游方切到「行业分差」渔业方 × Carol，再去「个人画像」。渔业方应为 99 条到访，记者版 362 条，新增 263 条。手选「与旅游方比」才会变为 345。只换人会保留手动基准。见[切源补测](../evolution/README.md)。

## 交互与课程要求

| 类别 | 视图与读法 | 联动复查 |
| --- | --- | --- |
| 多维与时序 | 来源刻度环和共用分差轴、人场计权与口径配对、逐步补回 | 点口径后核对四个来源和 20 份名单同步重算。补回横轴为顺序，日历才表示真实时间。 |
| 地理时空 | [地图](../../src/features/activities/evidence/01-map.png)、[夜航日历](../../src/features/activities/evidence/11-night.png)与同程对照 | 在时间轴选日期，切换日历，核对同一个到访集合。去掉行程锁定可观察样本变化。 |
| 树与网络 | 委员、讨论或计划、议题的分层连线 | 点议题或委员，查关系与参与 ID。窄屏先汇总同人同题连线，再沿场次点查明细。 |
| 文本 | 原话去重、关键词检索、跨场次出现次数与同项对读 | 点重复理由，高亮对应事项与场次，点击证据回到同一条英文原文。 |

[题库第 8 题](../../课程选题/题库.md)按所选赛题确定课程内容，单独条目没有另列图表名称。工作台覆盖四类，回答[官方 Q1–Q4](https://vast-challenge.github.io/2025/MC2.html)并做 Q5。口径、遗漏和取样的结论须结合实际操作与截图一起解释。与获奖作品的比较见三份逐题手册和[报告](../交付物/README.md)。

## 数据和复算

所有记录来自[官方发布包](https://github.com/vast-challenge/2025-data/blob/main/MC2_release.zip)，本项目不补造外部事件。[清洗报告](../../data/clean/清洗报告.md)说明数据来源、图到表的变换、年份及重叠行程处理。参与 ID 使用事项、委员和关系键，到访 ID 使用行程、地点和关系键。同行重复计权、空值、未标注和双行业处理见[公共框架](../公共框架.md)。

```sh
npm ci
npm run verify
python3 -B -m unittest discover -s tests -v
python3 -B proposals/2025-mc2/verify.py
npx playwright install chromium
npm run test:ui
node scripts/capture_investigation.mjs
```

本机装有 Chrome 时，macOS / Linux 可跳过浏览器下载，后两条命令分别加前缀 `PW_CHANNEL=chrome`。Windows 可用 `python` 代替 `python3`。最后一条重新从离线成品取图和导出快照，写入 `test-results/investigations/`。截图和快照是当前案例的记录，后续操作步骤会受功能变更影响，时间戳与本机字体也可能不同。

- [独立复算](../../scripts/verify_ac.py)直接从三份原图读取数据，以分数做均值运算，输出 JSON，不读取前端清洗表。[Python 测试](../../tests/test_sources_people.py)把结果与[基准](../../tests/ac_reference.json)比较，[前端测试](../../tests/reference.test.ts)再用来源和名单 ID 对齐，逐一核对 16 ×（4 个来源 + 1 个单独补回实验 + 20 份名单）= 400 个分差。比较精确到小数点后十位，缺失单独保留。
- [浏览器用例](../../e2e/investigation.spec.ts)覆盖真实点选、筛选、切换和恢复。[快照用例](../../e2e/replay.spec.ts)逐个打开新的离线页面，导入 21 个文件核对状态、分差或证据 ID。自动验证针对上述例子，组内人工复现另行记录。
