# 可视语言与信息可视化 · 第 4 组

**组员第一次打开，请先看[复核任务与后续探索](docs/交付物/README.md)。** [运行工作台](#运行公共工作台)后点「从 45 条追到一句话」看完整个案，或从「8 步调查导览」进入，或用[调查快照](docs/investigations/README.md)直接复查一条证据。

天津大学课程综合项目选择 **第 8 题「VAST Challenge 可视分析」**。当前工作台使用 [2025 MC2](https://vast-challenge.github.io/2025/MC2.html) 的本地合成数据。按[三人分工](MC2三人分工与验收方案.md)完成 Q1–Q4 和自拟换人实验 Q5。Q6 只列为可选研究问题。

## Oceanus　两份相反的指控，遗漏了谁？

**五个问题已接入同一工作台。** 直接拖动日期、记录和补证刻度。拖动图名可在旁边打开细查区域，收放时保留当前调查。用导览走一遍后，试着改回初始条件，或找出让结论改变的另一组证据。工作台可离线运行，无需后端、网络模型或密钥。

| 研究任务 | 在图上试一次 | 查记录与证据 |
| --- | --- | --- |
| A / Q1 谁被材料漏掉 | 点[来源图](docs/investigations/evidence/a1-sources.jpg)一枚刻度环，核对个人和总体样本。并集有 120 条，仍缺 Tante 的 54 条。 | [来源覆盖](src/features/sources/README.md) |
| A / Q3 补齐后指控还成立吗 | [先补 Simone 再换序](docs/investigations/evidence/a3-order.jpg)。用 16 种计权组合比较，指出究竟哪项改动足以让分差跨过零线。 | [补回路径与计权](src/features/sources/README.md) |
| B / Q2 参与多、出行时间也多吗 | 打开「委员足迹」看六人排名，锁定同批行程核查具体到访。 | [活动与时间](src/features/activities/README.md) |
| C / Q4 哪些遗漏改变了个人判断 | 沿到访流线查行程，选[重复原话](docs/investigations/evidence/c4-network-dark.jpg)，再读同场相反意见。 | [画像与理由](src/features/people/README.md) |
| C / 自拟 Q5 只换一人会怎样 | 比较[九种单人替换](docs/investigations/evidence/c5-swap.jpg)和全部二十份名单，再看模拟标记怎样传到来源与活动。 | [换人实验](src/features/people/README.md) |

[起步与交接](docs/交接说明.md)　[早期六轮](docs/evolution/README.md)　[第 7–14 轮设计对照与 27 种图表选型](docs/evolution/charts/README.md)　[报告复核稿](docs/交付物/第4组-综合项目报告-复核稿.docx)　[答辩 PPT](docs/交付物/第4组-Oceanus答辩.pptx)　[逐页讲稿](docs/交付物/答辩讲稿.md)

## 这一版先试两条线索

- **从 45 条追到一句话**　点首页同名入口，或在网址后加 `#simone`。沿一个人比较来源和评分，改一次补证顺序，再按议题拆开，沿同一条讨论回查委员和组织的原话。[查看七步调查与原始 ID](docs/investigations/图表调查.md)
- **到访周螺旋**　点首页入口，或用 `#weekly/night`。按周对齐三份材料。排除年份修正记录后，周二在记者版中的占比从 40.5% 变为 13.9%。点日期回到三行对齐或地图。图中能检验记录构成，不能断定开会日期。

![按来源对齐周内到访分布](docs/investigations/evidence/19-week.jpg)

[21 份快照](docs/investigations/snapshots/)可从工作台右上角「保存快照」中的「导入快照」载入。第 01–11 份对应先前的报告复核稿，第 12–21 份对应本轮图表。新版可切回原来的双口径曲线，旧快照保持兼容。项目报告和 PPT 暂保留上一版，强度与口径由全组独立复核。

## 首页与委员足迹

首页把海图、到访时间、三份材料、表态原话、分差、六人日历和名单模拟保留在同一个视口。下方是日历和换人试算，不再以滚动选择任务。从图名横向拖出细节，拖边缘调节宽度，按 Esc 收起。旧版图册中的长页面属于早期设计记录。

1. 在左下移入 Simone 预览，点击名字固定。横拖她的日历柱定位有到访的日期，松手只把最后的选择写进历史，横拖时间轴切换时刻。点地点名核对原始到访边。海图灰线来自赛题路网，彩色引线只表达对应关系。
2. 向上拖「上提来源」，松手保留展开比例。拖动可对齐左侧到访和右侧表态，按住来源查看该份材料。行程按日期时间定位，表态只按会议序号，两者仅共享委员与来源。
3. 选中 Simone 后拖动右上刻度，按会议序号和场内记录 ID 依次补回，也可以播放、暂停、反向撤回。以 TROUT 为起点，补回 Simone 的 45 条后有 35 条计分。默认分差由 −0.579 变为 +0.139。原值保持可见，撤回不改动原始材料。补证预览是临时状态，需要保存分析路径时使用「补证顺序」与快照。逐条试补的临时位置不写入旧版快照。
4. 右下将 Teddy 换为 Simone，同轴菱形显示 +0.490。名单模拟和补证分开计算。退出模拟恢复原名单。

路网由 `scripts/clean_mc2.py` 从 `road_map.json` 生成，保留 2,664 个节点。3,420 条连接合并为 3,397 对无向端点，未推算行驶路线。

- **从来源追到原始证据。** [材料来源](docs/investigations/evidence/home.jpg)用 174 条曲线连接材料和委员。点「两方均缺」可回查两方都没有收录的 54 条参与记录。细查区与主视图共享选择。
- **在同一批行程上联动查地点和时间。** 从「委员足迹」打开[纸上海图](src/features/activities/evidence/01-map.png)或[夜航日历](src/features/activities/evidence/11-night.png)。直线和圆环共用日期刷选，切换后保留选区。点城市、地点或行程可继续追查记录。
- **把参与次数和出行时间放在一起比较。** [会议与时间](src/features/activities/evidence/02-gaps.png)将 16 场会议的参与点阵、六人排名和两种时间区间对齐，点到具体场次可查原文。
- **查清同一批行程缺了什么。** [遗漏对照](src/features/activities/evidence/05-contrast.png)固定渔业方的 189 次行程，用分隔线和行程色带对比两份材料。记者版多出 606 条到访，可逐趟核对。

A、B、C 继续共用来源、筛选、高亮和快照，各专题可以独立决定布局。清洗表和查询接口不变。v2 快照新增可选的补回顺序和个人对照方，兼容旧版。详见[工作台构图与联动](docs/工作台构图与联动.md)和 [Q2 调查路径与证据](src/features/activities/README.md)。

## 运行公共工作台

使用 Node.js 22.12+ 和 npm。首次安装需要下载依赖。以下命令在仓库根目录运行。

```sh
npm ci
npm run dev
```

打开终端列出的本地地址。运行 `npm run verify` 可执行单元测试、TypeScript 检查并构建 **dist/index.html**，双击这一份文件即可离线演示。应用直接内嵌 `data/clean/mc2_clean.json`，更换数据后请重新构建。构建产物不纳入 Git。

**试一次来源切换。** 重置，选「渔业方」，点击「锁定行程」，然后切到「记者版」。同一批 189 次行程的可见到访应从 165 条变为 771 条。点击 `trip_0` 核对同刻到访，保存快照，再重置并恢复。

**试一次名单模拟。** 点击「模拟换人」，选 Teddy 换为 Simone，应用后切换计权。真实来源保持不变，模拟使用记者版。默认保留住房，逐条分差从 −0.579 变为 +0.490。

### 开发入口

- [公共接口、联动规范与验收步骤](docs/公共框架.md)
- [A　来源比较与补回证据](docs/TASK_A.md)
- [B　委员活动与时间分配](docs/TASK_B.md)
- [C　个人证据与换人实验](docs/TASK_C.md)

**运行检查。** 执行 `npm run verify` 后，首次安装测试浏览器用 `npx playwright install chromium`，再运行 `npm run test:ui`。有 Chrome 的 macOS / Linux 机器可直接用 `PW_CHANNEL=chrome npm run test:ui`。另运行 `python3 -B -m unittest discover -s tests -v`，从发布包复算。详见[检查、取证与恢复步骤](docs/investigations/README.md)。

**提交前。** 三位成员请在最终版本独立重走调查，记录反例与人工判断，检查报告、演示视频和小组信息。PPT 和报告是 AI 辅助的组内复核稿，当前没有向教师提交。

## 早期选题小样

| 赛题与方案 | 自拟问题 | 可查看的证据 | 讨论时要核实的限制 |
| --- | --- | --- | --- |
| [2025 MC2 · 谁被漏掉了？](proposals/2025-mc2/) | 只换一位委员，判断会反过来吗？ | [离线小样](proposals/2025-mc2/index.html) · [数据复算](proposals/2025-mc2/verify.py) | 名单覆盖与计数方式都会影响结论，无法据此认定动机。 |

其他方案可以在 `proposals/` 下各建一个目录，写明官方问题、自拟问题、联动设计、已验证的线索和局限，再在表中补一行，便于组内比较。

## 数据清洗（2025 MC2）

在仓库根目录运行以下命令。脚本从[官方数据包](data/MC2_release.zip)直接读取数据，只用 Python 3.8 及以上的标准库，无需解压或联网。

```sh
python3 scripts/clean_mc2.py
python3 -m unittest discover -s tests -v
```

第一条命令生成 11 张 CSV、前端可读的 [mc2_clean.json](data/clean/mc2_clean.json)、地图底图 [basemap.json](data/clean/basemap.json) 和[清洗报告](data/clean/清洗报告.md)。第二条命令在临时目录重新生成数据，用原包独立复核。

- **来源**　以记者版为主表。`in_TROUT`、`in_FILAH` 仅说明当前这条节点或关系是否被收录。分析委员表态时按 `stances` 的来源和 `participant_type=member` 筛选，再按议题汇总。`topics.stances_*` 是记者版所有参与者的计数。住房和海鲜节保留原始行业标签与单独标记。
- **日期**　`date_raw` 保留原文。行程年份 0040 按 2040 暂作统一，标记为 `year_fixed`。只有第 13、15 场会议可解析日期，其余会议的 `date` 留空。
- **行程**　`end_inferred`（兼容列 `end`）取记者版末次到访日期和原结束钟点。`duration_min` 表示从记录起点到推断终点的时长，`observed_span_min` 表示首末观测跨度。按人统计覆盖时间时合并重叠区间，不把推断区间当作全程公务时间。
- **到访**　`n_visits` 来自记者版。`n_visits_TROUT`、`n_visits_FILAH` 中，空值表示该方未收录行程，0 表示已收录但无可见地点。记者版同一行程的同刻到访共享 `time_group_id`，仅组首填写距下一时间点的 `minutes_to_next`，其中可能含路程。切换来源后须先筛选到访，再重算顺序、同刻组和间隔。

## 课程资料

- [课程题库与评分标准](课程选题/题库.md) 包含各题通用要求、第 8 题说明和评分细则。
- [历年 VAST Challenge 赛题汇总（Excel）](课程选题/VAST_Challenge赛题汇总（全）.xlsx) 收录赛题背景、问题、数据类型与来源。
- [综合项目报告模板（Word）](综合项目报告模板.docx) 用于撰写最终报告。
- [课程资料目录](课程选题/) 包含教师提供的参考论文、视频和数据表。

## 第 8 题 · 官方赛题索引

按课程题库要求，从 **2019 年及以后** 的 VAST Challenge 中任选一个 Mini-Challenge。下表按年份排列，点击题目可查看主办方的任务说明和数据入口。2022 年的三个子题共用一个页面。

| 年份 | 官方题目 |
| --- | --- |
| 2019 | [MC1 地震灾情众包](https://vast-challenge.github.io/2019/MC1.html) · [MC2 辐射监测](https://vast-challenge.github.io/2019/MC2.html) · [MC3 灾后社交媒体](https://vast-challenge.github.io/2019/MC3.html) |
| 2020 | [MC1 图结构匹配](https://vast-challenge.github.io/2020/MC1.html) · [MC2 图像目标识别](https://vast-challenge.github.io/2020/MC2.html) · [MC3 应急团队组建设计](https://vast-challenge.github.io/2020/MC3.html) |
| 2021 | [MC1 人物与组织关系](https://vast-challenge.github.io/2021/MC1.html) · [MC2 车辆轨迹与消费记录](https://vast-challenge.github.io/2021/MC2.html) · [MC3 社交媒体与紧急呼叫](https://vast-challenge.github.io/2021/MC3.html) |
| 2022 | [第 1 题 人口与社会关系 · 第 2 题 日常活动 · 第 3 题 经济状况](https://vast-challenge.github.io/2022/description.html) |
| 2023 | [MC1 新闻与实体关系](https://vast-challenge.github.io/2023/MC1.html) · [MC2 海运贸易记录](https://vast-challenge.github.io/2023/MC2.html) · [MC3 企业结构异常](https://vast-challenge.github.io/2023/MC3.html) |
| 2024 | [MC1 新闻与知识图谱偏差](https://vast-challenge.github.io/2024/MC1.html) · [MC2 船舶活动与货运记录](https://vast-challenge.github.io/2024/MC2.html) · [MC3 企业网络演变](https://vast-challenge.github.io/2024/MC3.html) |
| 2025 | [MC1 音乐影响力](https://vast-challenge.github.io/2025/MC1.html) · [MC2 委员会活动与行业争议](https://vast-challenge.github.io/2025/MC2.html) · [MC3 船舶无线电通信](https://vast-challenge.github.io/2025/MC3.html) |
| 2026 | [MC1 租户数据与企业并购事件](https://vast-challenge.github.io/2026/MC1.html) · [MC2 多智能体系统异常发帖](https://vast-challenge.github.io/2026/MC2.html) |

## 课程要求

- **问题与数据**　逐条回答所选子题的至少 3 个官方问题，另提至少 1 个自拟问题。完成至少一步实质性数据处理，在报告中说明方法和来源。
- **可视化与交互**　覆盖树与网络、文本、地理时空、多维与时序中的至少两类。至少 3 个视图通过共享数据状态联动，说明图形、视觉编码与分析任务的关系。
- **发现与证据**　给出至少 3 条通过交互得到的非显而易见的发现，逐条附操作路径、推理过程和证据截图。如有官方答案或获奖作品，说明发现的异同。
- **评分**　多视图联动是及格门槛。分析目标 20 分、设计依据 20 分、分析过程 25 分、分析发现 30 分、AI 使用说明 5 分。

## 提交与答辩

提交截止日期为 **2027 年 1 月 10 日**。由组长提交 `组号_题号_组长姓名.zip`。压缩包总计不超过 200 MB。

- 使用课程模板撰写报告，正文 8–12 页，附小组分工及 AI 使用说明。
- 提交答辩 PPT、源码和运行说明。较大的数据集提供下载链接，复用代码注明出处。
- 演示视频不超过 3 分钟、100 MB，包含组员本人讲解和字幕。

每组答辩 10 分钟，其中展示 5 分钟，问答 5 分钟。
