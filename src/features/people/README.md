# C　个案、原话与换人实验

[官方第 4 问](https://vast-challenge.github.io/2025/MC2.html)要核对遗漏证据怎样改变对委员的判断。题面没有点名具体受指控者。我们选旅游方三人中默认个人分差最低的 Teddy Goldstein 作候选，随后用渔业方样本和同场原话交叉检查。第 5 问由本组自拟，模拟的是**从已有记录中选取哪些人**。以下每条从重置开始。见[快照与操作入口](../../../docs/investigations/README.md)。

## Q4　多了 217 次到访，为什么还保留原来的评分判断？

1. 「个人画像」选择 Teddy，再选「与旅游方比」。[三份材料](../../../docs/investigations/evidence/c4-profile.jpg)按同一人对照。旅游方、渔业方、记者版分别能看见 22 / 0 / 22 条参与、1 / 0 / 43 趟行程、6 / 0 / 223 条到访。点击材料所在行，活动比较和下方明细同步。零条表示当前材料没有记录。
2. 读右边的到访流图。每条线对应一次到访，从原有或新增记录连到区域类别。点[旅游区](../../../docs/investigations/evidence/c4-teddy.jpg)，选择 21 条记者新增到访，用左右键按钮逐条核对。可导入[快照 05](../../../docs/investigations/snapshots/05-teddy.json)。点「查行程原文」能打开[到访时间和证据 ID](../../../docs/investigations/evidence/c4-trip.jpg)。例为 `trip_3|2519420987|0`，2040 年 6 月 6 日 07:59，The Bait & Stich。
3. 旅游方唯一的 `trip_116` 里已有 1 条旅游区到访。记者版将旅游区到访增至 22 条。对该委员的出行频率和接触范围应当修正。两份材料的 22 条参与完全相同，默认个人分差都是 −1.350。渔业方无他的参与，分差不可比。到访餐馆不能单独证明政策立场，区域分类也不能说明访问目的。

## Q4　缺失的量和比例把不同委员排到了第一

在「取样偏差」切换[遗漏条数和个人遗漏率](../../../docs/investigations/evidence/c4-rank.jpg)。**固定 FILAH 的 189 个行程 ID**，在两份材料中分别数这些行程的可见到访。左右独立排序，曲线连接同一人。点姓名可定位其缺失记录。选择 Simone 得到[快照 06](../../../docs/investigations/snapshots/06-simone.json)，包含 `trip_0|582184557|0`。按「锁定这 189 次行程，去地图核查」可到 B 的[同程地图](../activities/evidence/05-contrast.png)。

| 委员 | 渔业方可见 | 记者版同批可见 | 少了几条 | 缺失 / 个人分母 |
| --- | ---: | ---: | ---: | ---: |
| Carol | 99 | 362 | 263 | 72.7% |
| Simone | 34 | 238 | 204 | 85.7% |
| Seal | 32 | 171 | 139 | 81.3% |

若希望补齐最多地点记录，先查 Carol。若比较谁的出行细节缺失程度最高，先查 Simone。三人共缺 606 / 771 条，其中 542 条在政府区域。记者版另有 592 条到访不属于这批行程，不能把它们分摊到这三人的遗漏数。切换地点或日期会进一步改变比较范围。

## Q4　同一句话出现 34 次，是否意味着多人认同？

- 在「理由网络」点「相同原文」的第一句。记者版有 174 条委员参与关系、160 个有委员参与的事项、15 个议题。165 条非空理由按首尾去空格后的原文分为 32 种，另外 9 条无理由。每条线从委员经事项到议题，场次点列保留每条参与。手机汇总同一人同一议题的连线。选中 [Loves ceremonial gestures…](../../../docs/investigations/evidence/c4-phrase.jpg) 后，34 条全部来自 Tante，跨 8 场会议。点[原始记录，选择只列高亮](../../../docs/investigations/evidence/c4-verbatim.jpg)，可查 `renaming_park_himark_Meeting_4_Name_Ideas_Discussion|Tante Titan|0`。见[快照 07](../../../docs/investigations/snapshots/07-phrase.json)和[夜航主题](../../../docs/investigations/evidence/c4-network-dark.jpg)。
- 「关键词」便于找到包含同一词的多句原话，只用于找证据。频次不能替代独立人数，文本相同也不足以证明抄袭或串通。
- 点击「看第 7 场住房辩论」，对照[同一事项的两段原文](../../../docs/investigations/evidence/c4-debate.jpg)及[快照 08](../../../docs/investigations/snapshots/08-debate.json)。旅游方只见 Ed 的 +1，渔业方只见 Simone 的 −1。Ed 谈到工薪家庭找房困难，Simone 提到可负担住房与旅游短租的冲突。两条平均为零，恰好掩盖了相反意见。这个零是单项平均，不能据此计算两行业分差。两条 ID 分别是 `affordable_housing_Meeting_7_Debate_Discussion|Ed Helpsford|0` 和 `affordable_housing_Meeting_7_Debate_Discussion|Simone Kat|0`。

## Q5　旅游方只换一人，判断会反过来吗？

1. 选择旅游方，打开「换人实验」。旅游方原样本为 Seal、Ed、Teddy。先看矩阵，行是换出者，列是换入者。悬停仅预览，点选 Teddy 行、Simone 列才应用。名单 ID 为 `Ed Helpsford|Seal|Simone Kat`，对照 `Ed Helpsford|Seal|Teddy Goldstein`。见[换人截图](../../../docs/investigations/evidence/c5-swap.jpg)、[快照 09](../../../docs/investigations/snapshots/09-swap.json)。
2. 核对[来源图里的模拟标记](../../../docs/investigations/evidence/c5-linked.jpg)。四份材料各保留原始分差，模拟单独占一行。B 的活动比较也标明换出、保留、换入。实验只带入议题、场次与计权条件，用记者版抽取三人，独立于当前真实来源、人员筛选和锁定行程。
3. 打开[全部名单](../../../docs/investigations/evidence/c5-all.jpg)。六选三共 20 份，每份名单一个圆，六个固定小点的位置对应六位委员，三个实点表示谁入选。横向定位分差，纵向移开重叠，纵坐标无数值意义。逐条时原名单由低到高第 2，换后第 16。
4. 保持名单，切到[按人场合并](../../../docs/investigations/evidence/c5-merged.jpg)，核对[快照 10](../../../docs/investigations/snapshots/10-merged.json)。再[排除住房](../../../docs/investigations/evidence/c5-housing.jpg)，切换两种计权。四种结果如下。均保持海鲜节单列，关闭委员等权。

| 人场处理 | 住房 | 原名单 | 换后 | 单人替换中由负转正 |
| --- | --- | ---: | ---: | ---: |
| 逐条 | 保留 | −0.579 | +0.490 | 3 / 9 |
| 合并 | 保留 | −0.661 | +0.360 | 1 / 9 |
| 逐条 | 排除 | −0.392 | +0.495 | 5 / 9 |
| 合并 | 排除 | −0.478 | +0.454 | 3 / 9 |

保留住房逐条计权时，三种翻转都换入 Simone。合并人场后只有换出 Teddy 仍然翻转。一次成功不代表任意换人都会翻转。20 份名单组成的 190 对中，双方实际取样名单的绝对分差为 1.355，按距离从大到小第 4，合并人场后第 7。只看共同成员恰为主席 Seal 的 15 对，两次均第 1。名单对彼此相关，排序只说明相对位置，不能当作显著性检验。

**名单人数也会误导。** 重置，仅打开委员等权，在全部名单选 Carol、Tante、Teddy。前两人缺少渔业有效评分，显示的 −1.350 只来自 Teddy。见[实际纳入一人](../../../docs/investigations/evidence/c5-paired.jpg)和[快照 11](../../../docs/investigations/snapshots/11-paired.json)。退出模拟后保留真实调查。模拟不预测换届后的个人行为或政策结果。

## 对照与复查

[获奖团队](https://vast-challenge.github.io/2025/)的 [BAIT](https://scibib.dbvis.de/publications/view/1107) 也沿着个人活动与网络回查偏差。这里把个人参加会议和行程资料的完整性拆开，另做名单敏感性实验。[ClearWater](https://files.visualdslab.com/files/papers/2025-ClearWater-VAST-Challenge.pdf) 同样关注双方的委员取样，并进一步看计划进展。我们的模拟只比较已出现的表态，不把差异解释为政策结果。

入口为[个人画像](PortraitStudy.vue)、[遗漏排名](MissingRanks.vue)、[理由网络](VoiceStudy.vue)和[换人实验](RosterStudy.vue)。数据逻辑见[个人与关系](model.ts)和[名单计算](rosters.ts)。[独立样例测试](../../../tests/people.test.ts)与[交互测试](../../../e2e/investigation.spec.ts)覆盖上述关键值。请 A 先独立操作，再用 05–11 核查。AI 帮助实现交互、复算、取证及起草分析，人工解释和实测结果由同伴在[复核表](../../../docs/交付物/README.md)记录。
