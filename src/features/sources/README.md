# A　两方为何得出相反结论？

分析 [MC2 第 1、3 问](https://vast-challenge.github.io/2025/MC2.html)。先核对每一方的证据能否支持本方指控，再固定计权方式补回遗漏，最后固定证据改变计权。操作入口在工作台「目录」。以下每条从重置开始，快照的导入方法见[复查说明](../../../docs/investigations/README.md)。

## Q1　同一位主席出现在两边，两份材料各漏掉半数委员的参与记录

1. 在「行业分差」保持逐条等权，比较旅游方 TROUT、渔业方 FILAH、双方并集和记者版。[来源图](../../../docs/investigations/evidence/a1-sources.jpg)的圆心给出参与条数，刻线表示相对于本人在记者版的收录情况。只在该人有记者版记录时计算覆盖率。行末所有点使用同一条零线。
2. 点旅游方与 Teddy 交叉的圆环，往下查活动比较和原始证据。焦点落到 Teddy 的 22 条参与，旅游方总体仍为 54 条。见[快照 01](../../../docs/investigations/snapshots/01-coverage.json)。点某方的指控可突出计入该方分差的关系，再点「只列高亮」核对。
3. 回到[首页的来源连线](../../../docs/investigations/evidence/home.jpg)。两方共有的 12 条都属于 Seal，例如 `expanding_tourist_wharf_Meeting_7_Initial_Views_Discussion|Seal|0`。点「两方均缺」，回查 Tante 的 54 条，例如 `statue_john_smoth_Meeting_8_Proposal_Discussion|Tante Titan|0`。

| 材料 | 有参与记录的人 | 总参与 | 旅游有效条数 / 均分 | 渔业有效条数 / 均分 | 分差 |
| --- | --- | ---: | ---: | ---: | ---: |
| 旅游方 | Seal、Ed、Teddy | 54 | 17 / +0.141 | 25 / +0.720 | −0.579 |
| 渔业方 | Seal、Carol、Simone | 78 | 34 / +0.740 | 22 / −0.036 | +0.776 |
| 双方并集 | 上述五人 | 120 | 47 / +0.578 | 41 / +0.407 | +0.170 |
| 记者版 | 再加 Tante | 174 | 64 / +0.549 | 41 / +0.407 | +0.142 |

分差用未取整的旅游均分减渔业均分。默认不将混合、未标注及缺失评分纳入两侧。仅计 `participant_type=member`，人数按参与关系的终点去重。[委员表](../../../data/clean/members.csv)里旅游方有六个人员节点，却只有三个人有参与关系。把节点当成意见会高估覆盖。

**判断**　两份单方样本都支持各自的指控方向。两方只收录了部分委员，但各自选中的三人在[参与关系](../../../data/clean/stances.csv)上都能与记者版逐条对齐。按关系 ID 去重得到 54 + 78 − 12 = 120 条，不能把主席的表态加两次。单方图的取样足以解释它们在这项指标上为何方向相反。不能据此断定材料的制作动机，也不能把这个完整性结论套用到到访关系。

## Q3　漏掉的人数相同，补回效果不同

1. 「补回证据」选择「从旅游方开始」，保持默认顺序。实际点选 Simone 的 45 条，查看[补证路径](../../../docs/investigations/evidence/a3-order.jpg)或导入[快照 02](../../../docs/investigations/snapshots/02-restore.json)。例证为 `expanding_tourist_wharf_Travel_Harbor_Route_Solutions_Discussion_Tourist|Simone Kat|0`。第 8 场讨论评分 +0.50，其对应计划也给了相同评分。两条参与分别计数会提高该场的权重。
2. 实线每步重算当前分差，虚线仅改变人场计权。只补 Simone 时逐条从 −0.579 到 +0.139，合并从 −0.661 到 −0.118。右边显示「只补这组」和「记者版只去掉这组」两个不同实验。后一个逐条结果为 −0.322。
3. 在「优先补回」改点 Carol，再点她的记录。逐条第一步仍为 −0.366。见[换序截图](../../../docs/investigations/evidence/a3-carol.jpg)及[快照 03](../../../docs/investigations/snapshots/03-reorder.json)，例如 `renaming_park_himark_Travel_Himark_City_Hall_Discussion|Carol Limpet|0`。只补 Tante 的 54 条为 −0.414。记录更多的一组未必让符号改变。
4. 换序后补齐所有人，仍到同一终点。两方去重合并为 +0.170，[再补 Tante](../../../docs/investigations/evidence/a3-union.jpg) 后为 +0.142。也可[改由渔业方出发](../../../docs/investigations/evidence/a3-filah.jpg)，从 +0.776 降至 +0.142。

**判断**　默认口径下，补齐记录会削弱旅游方的指控并使评分反向。渔业方指控仍与均分方向相同，支持程度减弱。按人场合并时，补齐后的 −0.029 与旅游方方向一致，但强度明显降低。均值的分母随补回而变化，每一步的变化量依赖顺序。补证轨迹显示计算步骤，横轴不表示事件时间。

## 哪个口径最值得检查？

重置后进「口径检验」。图上方为记者版的 16 种分差，下方四行开关标出每种组合的条件。点一列可复核实际评分和去重后的关系 ID。点底部配对点，固定其他三项，再看两个菱形的差异。对照[逐条](../../../docs/investigations/evidence/a3-spec.jpg)、[人场合并](../../../docs/investigations/evidence/a3-meeting.jpg)和[快照 04](../../../docs/investigations/snapshots/04-meeting.json)。

- 记者版 5 种旅游较高、11 种渔业较高。在 8 对其他设置相同的比较中，单改委员等权翻转 5 对，单改人场合并翻转 3 对。排除住房、海鲜节跨业各翻转 1 对。只计正负互换，没有把变为零或不可比纳入。
- 委员等权还会改变实际计入的人。默认逐条改为委员等权后，旅游和渔业均有有效评分的仅 Ed、Seal、Simone、Teddy，分差 −0.157。开关间可能有交互，翻转次数不能相加解释成独立效应，更不能解释为行业偏见的概率。
- 非常规样本也可复核。只选海鲜节，有 8 种相等和 8 种不可比。第 10 场只选 Carol、Ed，逐条 −0.500，委员等权没有配对者。此时不能画成零分。海鲜节计入两侧时，同一关系在原文回查中仍只出现一次。

## 设计、复算与对照

[覆盖与补证模型](model.ts)从查询层取得真实行，按 ID 做交集或差集。[覆盖图](SourceMatrix.vue)、[补回路径](RestorePath.vue)、[口径图](RulePlot.vue)共享全局条件。预览不会把补回记录写进原始材料。点证据才更新焦点和明细。完整检查包括[样本与边界](../../../tests/sources.test.ts)和[独立对算](../../../tests/reference.test.ts)。

[官方获奖名单](https://vast-challenge.github.io/2025/)列出康斯坦茨大学团队的 MC2 视觉隐喻奖。该团队的 [BAIT](https://scibib.dbvis.de/publications/view/1107) 用天平等视图呈现倾向，合并后略偏旅游。我们逐条等权时的方向也如此，另行观察换序和人场计权后是否改变。计分定义不同，不能直接比绝对数值。口径图借鉴[规格曲线分析](https://doi.org/10.1038/s41562-020-0912-z)的规格展开方法，仅做描述性比较。

**交 B 复查。** 请先独立找出能让旅游方分差转正的一组，再导入 02 和 03 检验。此处记录来自实测与 AI 辅助分析，AI 协助写代码、复算、截图和起草判断。个人认同哪些解释、有何修改，请在[复核表](../../../docs/交付物/README.md)记录。
