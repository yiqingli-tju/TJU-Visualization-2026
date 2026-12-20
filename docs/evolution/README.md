# Oceanus 设计复盘　第一册

[查看第二册的第 7–14 轮](charts/README.md)　[打开图表实验对照页](charts/index.html)　[查新增的十条证据路径](../investigations/图表调查.md)

先选一个问题，看**同一批数据如何换一种读法**。本地双击 [index.html](index.html) 可左右对照、拖动分隔线、切换任意两轮或放大原图。点击轮次自动切到该轮最值得看的画面。用键盘左右键逐轮追同一画面。GitHub 网页直接看下表和原图即可。

这组记录从 B 已合入的工作台开始，覆盖 A 的来源调查和 C 的人物、名单实验。每轮用当时运行的页面截图，记录一次未解决的问题，再针对这个问题看设计案例、修改、复查。**这是开发中的自评与功能实测，未做用户盲测。** 最后一轮尚未解决的使用门槛也保留下来。

| 版本与代码 | 当轮画面 | 判断与下一步 | 原始笔记 |
| --- | --- | --- | --- |
| [00 原工作台](https://github.com/yiqingli-tju/TJU-Visualization-2026/commit/6edbe300d461e8d0461f685d0daa5c72a6e6676b) | [原文列表](演进/00/network.jpg) | 看得见一条参与，读不出同一句理由被谁重复使用。手选一次名单也回答不了这种翻转有多常见。 先把换来源、补证、查人、读原话和换人接到同一份调查状态。 | [复盘 0](演进/00/复盘.md) |
| [01 接通查询](https://github.com/yiqingli-tju/TJU-Visualization-2026/commit/814caed28da145b00b43824e79817450a6951ae1) | [替换矩阵](演进/01/roster.jpg) | 图和表各占一块。来源分差与委员覆盖跨了两屏，补回前后的柱长几乎一样，想找一条反例要反复滚动。 保留计数和原始记录，改用共用零线、补回路径与按记录展开的关系图。 | [复盘 1](演进/01/复盘.md) |
| [02 重排画面](https://github.com/yiqingli-tju/TJU-Visualization-2026/commit/dbf5b14bf406d89a7559c2c81e598c5c342b1bcc) | [来源对齐](演进/02/score.jpg) | 十六种结果的正负容易扫读，却难以看出哪项规则改变了判断。理由图下重复列出 34 次同一个人。 把其余开关相同的两列配成一对。用场次点列代替重复的人名。 | [复盘 2](演进/02/复盘.md) |
| [03 对齐分歧](https://github.com/yiqingli-tju/TJU-Visualization-2026/commit/b48d429851823afa59b4eed3f64441e084c2a8d6) | [配对比较](演进/03/spec.jpg) | 同分名单会挤住标注。零分和样本不足仍容易混淆，390 像素宽的关系图还要横向拖动。 用同分、空数据和手机宽度重测，单独解释缺少哪类样本。 | [复盘 3](演进/03/复盘.md) |
| [04 适配边界](https://github.com/yiqingli-tju/TJU-Visualization-2026/commit/2cf4f982b6a150976cedd93534a608b8a774c3ce) | [手机网络](演进/04/mobileC.jpg) | 手机读得到两端，逐项细节要往下找。第一次打开的人依然很难记住全套操作顺序。 让每一步都能继续探索，退出时可以回到原来的调查。 | [复盘 4](演进/04/复盘.md) |
| [05 加入导览](https://github.com/yiqingli-tju/TJU-Visualization-2026/commit/8313a075ffe6f821a3cf9623e85a71384d014590) | [导览](演进/05/guide.jpg) | 第 3 步最下面一行会被固定导览栏挡住。未标明的圆点让同伴难以直接跳到换人实验。 给每步取名，压缩多余留白，检查键盘焦点，并在总览中标出模拟结果。 | [复盘 5](演进/05/复盘.md) |
| [06 复核版](https://github.com/yiqingli-tju/TJU-Visualization-2026/commit/98c430b734bbb9639d80739ef8f40a200443192f) | [完整网络](演进/06/network.jpg) | 桌面保留所有参与关系，手机改用汇总连线。三人名单的小圆仍有学习成本，首次演示可以先看右边的具名矩阵。 请换一位同学先独立操作，再对照 11 份快照。记录最容易走错的步骤和引用的关系 ID。 | [复盘 6](演进/06/复盘.md) |

## 直接比较

| 任务 | 原版 | 中间版 | 复核版 |
| --- | --- | --- | --- |
| 谁说过相同的话 | [逐页翻记录](演进/00/network.jpg) | [连线下重复了 34 次同一姓名](演进/02/network.jpg) | [按委员、事项、议题和场次检查](演进/06/network.jpg) |
| 补回谁会改判 | [只有总体分差](演进/00/score.jpg) | [横向补回柱](演进/01/add.jpg) | [比较两条计权路径](演进/06/add.jpg) |
| 缺的是什么 | [单来源活动表](演进/00/person.jpg) | [三份来源个人计数](演进/01/person.jpg) | [每次新增到访对应一条线](演进/06/person.jpg) |
| 只替换一人 | [手选弹窗](演进/00/roster.jpg) | [全部名单试排](演进/02/roster.jpg) | [换人前后与所有名单的相对位置](演进/06/swap.jpg) |
| 窄屏能否读完 | [原始明细](演进/00/mobileC.jpg) | [关系图末端出屏](演进/03/mobileC.jpg) | [保留两端姓名与议题](演进/06/mobileC.jpg) |
| 导览里的操作 | [早期首页](演进/00/start.jpg) | [原导览底栏](演进/05/guidedRules.jpg) | [保留开关空间，补充步骤名称](演进/06/guidedRules.jpg) |

![理由网络第六轮实拍](演进/06/network.jpg)

## 参考如何落地

- [Federica Fragapane 的排名图](https://www.behance.net/gallery/170675501/Global-Social-Mobility-Index)和 [Pinterest 的连线案例](https://www.pinterest.com/pin/418482990397940679/)启发了重复小图和细线分组。这里以真实参与和到访关系作单位，不为构图补虚拟点。
- [Visual Cinnamon 的展开弦图](https://www.visualcinnamon.com/2015/08/stretched-chord/)启发了按人归类的连线。小屏上合并同人同题的参与，用场次点列回到逐条原文。
- [Datawrapper 的斜率图](https://www.datawrapper.de/docs/how-to-create-a-slope-chart)启发了遗漏数与个人遗漏率的双排名。线表示同一人，不承载时间变化。更多注释与交互案例在各轮笔记里。

## 复现与范围

七个目录共 113 张 JPG。文件名指向相同任务，旧版尚无某图时对照页显示对应的旧入口。切换主题、导览、模拟后的画面具有独立文件名。截图之间的选中对象不一定一致，不能直接用来比较效应大小。数字复核请用[调查记录与快照](../investigations/README.md)。

仓库保留各轮代码提交、截图和笔记。对照页本身离线可用，外部案例及 GitHub 链接需要联网。如需实际操作某个历史版本，可以在仓库根目录另建一个工作目录，避免动到现有分支。以下以第 2 轮为例。

```sh
git worktree add --detach ../oceanus-round-02 dbf5b14bf406
cd ../oceanus-round-02
npm ci
npm run build
```

打开新目录下的 `dist/index.html`。若使用单独的本地验收包，解压后打开「进化记录.html」，点「体验这一版」即可试用七份当时构建的网页。工作台上的演示按[队友交接](../交接说明.md)执行。

## 补测记录　先选旅游方，再点渔业方的 Carol

单独从重置开始测两个专题都能通过，连续换源却暴露出错误。A 的圆环修改了总体来源，C 的画像沿用了另一个比较基准。两处都显示清晰的数字，却回答着不同的问题。

| [原来的对照](cross-before.jpg) | [修正后的对照](cross-after.jpg) |
| --- | --- |
| 旅游方 17 条，记者版 362 条，相差 345 条 | 渔业方 99 条，记者版 362 条，相差 263 条 |

参考 [Tableau 参数动作](https://help.tableau.com/current/pro/desktop/en-us/actions_parameters.htm)梳理每个入口的触发条件、目标参数和计算范围。参考 [Nielsen Norman Group 的系统状态可见性](https://www.nngroup.com/articles/visibility-system-status/)核对全局来源和局部基准的反馈。由来源圆环、补证入口或顶部材料选中一方时同步画像。只切换委员保留手选参照方。用同一条浏览器用例复现失败，修复后重跑通过。[修订与测试](https://github.com/yiqingli-tju/TJU-Visualization-2026/commit/60b0d899fc71dff7898814af0d1b4bd13664d736)

六轮原始截图和七份历史版本维持当时状态。另附上述两张对照。请用最新版工作台及调查快照做正式数据复核。
