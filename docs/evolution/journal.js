// Offline first. Only opening an explicit reference or commit visits the network.
const finalViews = {
  score: [
    '哪两份材料，各自只听到三个人？',
    '逐条画出每位委员的参与关系，在同一行内对齐原始人数、计分样本数和分差。两方都缺 Tante，合并仍不完整。',
  ],
  add: [
    '补到哪一步，分差越过零线？',
    '原来的柱子只给终点。现在实线和虚线共用起点，先加回 Simone 的 45 条记录，两种口径已经给出相反的方向。',
  ],
  spec: [
    '十六种算法，哪一项最影响结果？',
    '每相邻的两列未必只差一项。固定其余三项重配八对，逐对看清是哪个开关令分差跨零。',
  ],
  person: [
    '行程多了 42 次，评分变了吗？',
    '在同一屏里比较 Teddy 的三份材料，沿每条线追到一条到访。他的记录多出 217 次到访，会议评分没有变化。',
  ],
  roster: [
    '只换一人，判断会翻转几次？',
    '起初只能在弹窗里手选三人。现在把九种替换放进全部二十份名单里，保留具名矩阵用于精确核对。',
  ],
  mobileC: [
    '在手机上能看见线的另一端吗？',
    '小屏合并同一委员与同一议题的多次参与，用线宽显示数量。逐条核查移到下面的场次点列。',
  ],
  start: [
    '同伴第一次打开，能从哪里开始？',
    '首页保留来源与委员之间的 174 条参与关系，新增八步调查导览。可以先跟随提示，再沿任何一条线自行探索。',
  ],
  rank: [
    '按条数还是按比例，谁漏得最多？',
    '固定 189 次行程，一条线连同一个人。Carol 的遗漏量最大，换成本人遗漏率时 Simone 排第一。',
  ],
  debate: [
    '均分为零，发言者就同意吗？',
    '两份原话摆在同一页。第 7 场住房辩论中，Ed 和 Simone 的评分正负抵消，两方材料却各只收录一人。',
  ],
  all: [
    '真实名单在所有可能中排第几？',
    '将六选三的二十份名单按分差定位。点开一份核对谁被计入，谁缺少配对评分。',
  ],
  overlay: [
    '换人能否和原始评分放在一起读？',
    '模拟单独占据共用零线下的一行。上下对照真实取样和模拟名单，四份材料的记录保持不变。',
  ],
  activeRoster: [
    '同伴能看清谁被替换了吗？',
    '应用一次模拟后，B 的活动比较同步标记保留、换入和换出的成员，原来的记录数量不会被模拟改写。',
  ],
  guide: [
    '八步导览，从哪里开始？',
    '每步恢复一组可操作的调查条件。可任意更改筛选、移动到其他章节，结束时可回到进入导览前的状态。',
  ],
  guidedRules: [
    '底栏挡住了哪个开关？',
    '第 3 步曾遮住最后一行配对。保留可操作空间，并把没有文字的圆点换成具名步骤。',
  ],
  guidedTrial: [
    '把实验交给第一次操作的人',
    '第 8 步载入一份真实可复算的模拟配置。换人后改用合并计权，检查九种结果是否仍然翻转。',
  ],
  directory: [
    '如何跳到自己要查的证据？',
    '目录按问题标注所有章节，可直接跳到对应的分差、活动、个人、模拟和原文位置。',
  ],
}
const $ = (id) => document.getElementById(id)
const repo = 'https://github.com/yiqingli-tju/TJU-Visualization-2026'
const localCopies = document.documentElement.hasAttribute('data-replay')
const stages = window.oceanusRounds
const views = {
  score: '来源',
  add: '补证',
  spec: '口径',
  person: '个人画像',
  network: '理由网络',
  roster: '换人',
  mobileC: '手机',
  start: '首页',
  networkN: '夜航 · 理由网络',
  addN: '夜航 · 补回证据',
  rosterN: '夜航 · 换人',
  rank: '两种遗漏排名',
  debate: '同场相反原话',
  swap: '应用换人',
  all: '全部 20 份名单',
  mobileA: '手机 · 来源对照',
  mobileQ5: '手机 · 换人',
  directory: '调查目录',
  guide: '导览 · 起点',
  guidedRules: '导览 · 口径',
  guidedTrial: '导览 · 换人',
  overlay: '模拟投影到零线',
  activeRoster: '活动表的名单标记',
}
const primary = Object.keys(views).slice(0, 7)
const linked = {
  add: 'score',
  spec: 'score',
  addN: 'score',
  networkN: 'network',
  rosterN: 'roster',
  rank: 'person',
  debate: 'network',
  swap: 'roster',
  all: 'roster',
  mobileQ5: 'mobileC',
  directory: 'start',
  guide: 'start',
  guidedRules: 'spec',
  guidedTrial: 'roster',
  overlay: 'score',
  activeRoster: 'person',
}
const pad = (n) => String(n).padStart(2, '0')
const src = (idx, k) => '演进/' + pad(idx) + '/' + k + '.jpg'
const label = (i) => pad(i) + '　' + stages[i].name
let version = 6,
  base = 0,
  view = 'network',
  wipe = false,
  preview = 'after'
const dialog = document.querySelector('dialog')
function button(caption, el, cb) {
  const b = document.createElement('button')
  b.textContent = caption
  b.onclick = cb
  el.append(b)
  return b
}
function reset(n) {
  if (n < 0 || n >= stages.length) return
  version = n
  base = n === 6 ? 0 : n === 0 ? 6 : n - 1
  view = stages[n].primary
  render()
}
function choose(key) {
  view = key
  if (!stages[version].keys.includes(key)) {
    base = version
    version = stages.findIndex((s) => s.keys.includes(key))
  }
  render()
}
stages.forEach(({ name }, i) => {
  const b = button('', $('phases'), () => reset(i))
  b.setAttribute('aria-label', label(i))
  const n = document.createElement('b'),
    t = document.createElement('span')
  n.textContent = pad(i)
  t.textContent = name
  b.append(n, t)
})
for (const key of primary) {
  const b = button(views[key], $('themes'), () => choose(key))
  b.dataset.view = key
}
function setMode(value) {
  wipe = value
  $('pair').setAttribute('aria-pressed', String(!wipe))
  $('wipe').setAttribute('aria-pressed', String(wipe))
  $('stage').classList.toggle('wipe', wipe)
  $('left').tabIndex = $('right').tabIndex = wipe ? -1 : 0
  $('about').textContent =
    (wipe ? '拖动分隔线，或聚焦后按左右键。' : '点截图放大，再切换前后画面。') +
    ' ' +
    (view.startsWith('mobile') ? '手机宽度，可在原尺寸查看细节。' : '所选画面取自当轮离线版本。')
}
function render() {
  const current = stages[version],
    earlier = stages[base]
  let other = view
  while (!earlier.keys.includes(other)) other = linked[other] || 'start'
  Array.from($('phases').children).forEach((b, i) =>
    b.setAttribute('aria-current', i === version ? 'step' : 'false'),
  )
  document.querySelectorAll('[data-view]').forEach((b) => {
    b.setAttribute('aria-pressed', String(view === b.dataset.view))
    b.title = current.keys.includes(b.dataset.view) ? '查看本版本' : '跳转到首次有该画面的版本'
  })
  $('other').replaceChildren(new Option('更多画面', ''))
  Object.keys(views)
    .filter((k) => !primary.includes(k) && current.keys.includes(k))
    .forEach((k) => $('other').add(new Option(views[k], k)))
  $('other').value = primary.includes(view) ? '' : view
  $('other').classList.toggle('active', !primary.includes(view))
  $('ref').replaceChildren()
  stages.forEach((_, i) => {
    if (i !== version) $('ref').add(new Option(label(i), String(i)))
  })
  $('ref').value = String(base)
  const similar = {
    networkN: 'network',
    addN: 'add',
    rosterN: 'roster',
    mobileA: 'score',
    mobileQ5: 'roster',
    swap: 'roster',
  }
  const intro = version === 6 && finalViews[similar[view] || view]
  $('question').textContent = intro ? intro[0] : current.headline
  $('summary').textContent = intro ? intro[1] : current.novel
  const nameAt = (i, k) =>
    (i === 0 &&
      {
        network: '原文列表',
        roster: '模拟弹窗',
        person: '活动统计',
        score: '分差读数',
        mobileC: '手机 · 原文列表',
      }[k]) ||
    views[k]
  const oldLabel = label(base) + ' / ' + nameAt(base, other)
  const newLabel = label(version) + ' / ' + nameAt(version, view)
  $('beforeName').textContent = ' / ' + nameAt(base, other) + (other !== view ? '（对应入口）' : '')
  $('currentName').textContent = newLabel
  for (const [id, img, key, n, description] of [
    ['left', 'before', other, base, oldLabel],
    ['right', 'after', view, version, newLabel],
  ]) {
    $(img).src = src(n, key)
    $(img).alt = description
    $(id).dataset.tag = description
    $(id).setAttribute('aria-label', '放大 ' + description)
  }
  $('stage').classList.toggle('mobile', view.startsWith('mobile'))
  $('stage').classList.toggle('stack', !view.startsWith('mobile'))
  $('critique').textContent = current.critique
  $('resolve').textContent = current.resolve
  $('nextTitle').textContent = version === 6 ? '队友如何复核？' : '下一轮怎么改？'
  $('credits').replaceChildren()
  if (!current.references.length)
    $('credits').textContent = '以已合并的 B 版工作台为基准。没有对应功能时，显示同类任务在旧版中的操作入口。'
  for (const [name, url, why] of current.references) {
    const entry = document.createElement('div'),
      a = document.createElement('a'),
      s = document.createElement('small')
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    a.textContent = name + ' ↗'
    s.textContent = why
    entry.append(a, s)
    $('credits').append(entry)
  }
  $('notesFile').href = '演进/' + pad(version) + '/复盘.md'
  $('sourceFile').href = repo + '/commit/' + current.sha
  $('sourceFile').textContent = 'GitHub  /  ' + current.sha.slice(0, 7) + ' ↗'
  $('live').href = localCopies ? '演进/' + pad(version) + '/index.html' : repo + '/tree/' + current.sha
  $('live').textContent = localCopies ? '体验这一版 ↗' : '这一版源码 ↗'
  setMode(wipe)
  const hash = '#' + [version, base, view].join('/')
  if (location.hash !== hash) history.replaceState(null, '', hash)
}
function large(id) {
  preview = id
  $('focus').src = $(id).src
  $('focus').alt = $(id).alt
  $('caption').textContent = $(id).alt
  $('original').href = $(id).src
  if (!dialog.open) dialog.showModal()
}
$('other').onchange = () => {
  if ($('other').value) choose($('other').value)
  else choose(stages[version].primary)
}
$('ref').onchange = () => {
  base = Number($('ref').value)
  render()
}
$('pair').onclick = () => setMode(false)
$('wipe').onclick = () => setMode(true)
$('slider').oninput = () => $('stage').style.setProperty('--split', $('slider').value + '%')
$('left').onclick = () => large('before')
$('right').onclick = $('zoom').onclick = () => large('after')
$('flip').onclick = () => large(preview === 'before' ? 'after' : 'before')
$('close').onclick = () => dialog.close()
document.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
  if (dialog.open) {
    $('flip').click()
    return
  }
  if (['INPUT', 'SELECT'].includes(e.target.tagName)) return
  const next = version + (e.key === 'ArrowRight' ? 1 : -1)
  if (!stages[next]) return
  const k = view
  version = next
  base = next ? next - 1 : 6
  view = stages[next].keys.includes(k) ? k : stages[next].primary
  render()
})
function loadHash() {
  const [cur, ref, k] = location.hash.slice(1).split('/')
  if (/^[0-6]$/.test(cur) && /^[0-6]$/.test(ref) && cur !== ref && stages[cur]?.keys.includes(k)) {
    version = Number(cur)
    base = Number(ref)
    view = k
  }
  render()
}
window.addEventListener('hashchange', loadHash)
if (localCopies) {
  $('launch').href = '工作台.html'
  $('launch').textContent = '打开工作台 ↗'
}
loadHash()
