# C 组员任务书　个人证据与换人实验

请在现有 Vue 3 工作台内完成 [Q4](https://vast-challenge.github.io/2025/MC2.html) 和自拟 Q5。解释哪些遗漏改变了对委员的判断，再检验只替换一人能否翻转整体分差。

## 开发范围

- 先读[分工方案](../MC2三人分工与验收方案.md)、[换人小样](../proposals/2025-mc2/README.md)及 `src/shared/` 下的 `types.ts`、`data.ts`、`analytics.ts`、`store.ts`。只改 `src/features/people/` 和独立测试 `tests/people.test.ts`，从 `RecordsView.vue` 与现有模拟入口扩展。
- 复用 `useInvestigation()`、公共证据栏和历史。通过 `activity`、`diffIds`、`getNeighbors`、`reasons`、`simulate` 独立工作，无须调用 A、B 的图表。公共接口变动先协调。Q6 暂缓。

## 先实现，再迭代

1. **Q4 个案**　比较三方材料。题面未点名时说明选人依据。以 Teddy Goldstein 为候选，从 TROUT 切到记者版，会议参与均为 22 条，行程 1→43，到访 6→223。查新增证据并解释哪些判断改变、哪些保留。
2. **Q4 群体**　固定 FILAH 收录的 189 个行程 ID，按三名相关委员分别排遗漏条数和比例。Carol 少 263/362 条，Simone 少 204/238 条。分别解释两个分母和排名，再说明整体偏差。
3. **关系与文本**　用 `getNeighbors` 查看一跳关系，跨视图高亮用 `select` / `marked`。需要展开相关对象时传 `relatedRefs(ref, store.highlightScope)`，遵守筛选、锁定和补证范围。显示理由频次与去重数，点击理由联动原文。记者版 165 条非空委员理由仅 32 种原文。第 7 场住房辩论中 Ed +1、Simone −1，均值为零也可能是分歧抵消。
4. **Q5**　从记者版生成六选三的 20 份名单与 TROUT 的 9 种单人替换。明确标为模拟，保留真实来源作对照。选中名单突出新旧成员，切换口径保留 ID。用相同口径、议题和场次分别调用 `simulate`，用 `rosterSummary` 对照原名单和新名单的实际计入人数及排除原因。退出模拟恢复原条件。基础版通过后可扩展 190 对名单的距离排名。

## 交付验收

- 保留 Seal、Ed Helpsford，把 Teddy 换成 Simone Kat。保留住房时，逐条等权应从 −0.579 变为 +0.490，合并计权从 −0.661 变为 +0.360。九种方案转正数分别为 3、1。再排除住房复查。
- 仅开启“每位委员等权”，模拟 Carol、Tante、Teddy 三人。前两人缺渔业有效评分，分差 −1.350 只代表 Teddy。
- 用 Vitest 覆盖上述案例，运行 `npm run verify` 并离线核对联动。分别写 Q4、Q5 的编码依据、推理和局限。至少一条发现附操作路径、截图、ID 和获奖作品对照，交 A 复现。记录 AI 用途与本人判断，收尾负责答辩 PPT 和讲解顺序。
