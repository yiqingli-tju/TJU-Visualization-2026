// A self-contained viewer. Only the links to reference material require connectivity.
const $ = (id) => document.getElementById(id)
const editions = window.editions
const local = document.documentElement.hasAttribute('data-bundled')
const dialog = document.querySelector('dialog')
let edition,
  key,
  mode = 'after',
  baseKey,
  left,
  right,
  side
const directory = (k) => 'rounds/' + k
const names = {
  home: '首页',
  overview: '来源比较',
  restore: '补回曲线',
  network: '理由列表',
  phone: '手机曲线',
}
function label(id) {
  const [n, slug] = id.split('/')
  const m = editions.find((e) => e.n === n)
  return (n === '00' ? '原工作台' : '第 ' + n + ' 轮') + '　' + (m?.views[slug] ?? names[slug] ?? slug)
}
function choose(n, photo) {
  edition = editions.find((d) => d.n === n) ?? editions[0]
  key = Object.hasOwn(edition.views, photo) ? photo : edition.hero
  for (const btn of $('timeline').children)
    btn.setAttribute('aria-current', btn.dataset.round === edition.n ? 'step' : 'false')
  $('num').textContent = 'Nº ' + edition.n + '　' + edition.name
  $('total').textContent = Object.keys(edition.views).length + ' 张实拍'
  $('title').textContent = edition.title
  $('lead').textContent = edition.claim
  $('design').textContent = edition.method
  $('observation').textContent = edition.issue
  $('review').href = directory(edition.n) + '/复盘.md'
  const link = 'https://github.com/yiqingli-tju/TJU-Visualization-2026/commit/' + edition.sha
  $('play').href = local ? directory(edition.n) + '/index.html' : link
  $('play').textContent = local ? '体验当时的工作台 ↗' : '查看代码 ' + edition.sha.slice(0, 7) + ' ↗'
  $('refs').replaceChildren()
  for (const [name, url] of edition.refs) {
    const a = document.createElement('a')
    a.textContent = name + ' ↗'
    a.href = url
    a.target = '_blank'
    a.rel = 'noopener noreferrer'
    $('refs').appendChild(a)
  }
  $('views').replaceChildren(
    ...Object.entries(edition.views).map(([slug, caption]) => new Option(caption, slug)),
  )
  $('views').value = key
  $('formats').replaceChildren()
  for (const v of [edition.hero, ...edition.extra]) {
    const b = document.createElement('button')
    b.textContent = edition.views[v]
    b.dataset.variant = v
    b.setAttribute('aria-pressed', String(v === key))
    b.onclick = () => choose(edition.n, v)
    $('formats').append(b)
  }
  $('prev').disabled = edition === editions[0]
  $('next').disabled = edition === editions.at(-1)
  const isMobile = /mobile|phone|small|390/i.test(key)
  const old = editions
    .slice(0, editions.indexOf(edition))
    .reverse()
    .find((d) => Object.hasOwn(d.views, key))
  baseKey =
    key === edition.hero ? edition.prior : old ? old.n + '/' + key : isMobile ? '00/phone' : edition.prior
  // If a small-screen screenshot never had an exact predecessor, use the original mobile view.
  if (isMobile && !/mobile|phone|small|390/i.test(baseKey)) baseKey = '00/phone'
  left = baseKey
  right = edition.n + '/' + key
  $('old').src = directory(left) + '.jpg'
  $('now').src = directory(right) + '.jpg'
  $('old').alt = label(left)
  $('now').alt = label(right)
  setMode('after')
  Promise.all([$('old').decode(), $('now').decode()])
    .then(() => {
      const compatible =
        Math.abs(
          $('old').naturalWidth / $('old').naturalHeight - $('now').naturalWidth / $('now').naturalHeight,
        ) < 0.003
      $('wipe').disabled = !compatible
      $('wipe').title = compatible ? '移动分隔线观察两幅图' : '尺寸不同，使用改前与本轮单独查看'
      if (!compatible && mode === 'wipe') setMode('after')
    })
    .catch(() => {
      $('wipe').disabled = true
    })
  const hash = '#' + right
  if (location.hash !== hash) history.replaceState(null, '', hash)
}
function setMode(m) {
  mode = m
  for (const k of ['before', 'wipe', 'after']) $(k).setAttribute('aria-pressed', String(m === k))
  const board = $('board')
  board.classList.toggle('old', m === 'before')
  board.classList.toggle('dual', m === 'wipe')
  board.classList.toggle('phone', /mobile|phone|small|390/i.test(m === 'before' ? left : right))
  const name =
    m === 'wipe'
      ? '左侧 ' + label(left) + '　/　右侧 ' + label(right)
      : m === 'before'
        ? '参照画面　' + label(left)
        : label(right)
  $('caption').textContent = name
}
function show(full) {
  side = full
  const image = side === 'before' ? $('old') : $('now')
  $('large').src = image.src
  $('large').alt = image.alt
  $('dialogTitle').textContent = image.alt
  $('full').href = image.src
  if (!dialog.open) dialog.showModal()
}
function advance(d) {
  const next = editions[editions.indexOf(edition) + d]
  if (next) choose(next.n)
}
function fromLink() {
  const [n, v] = location.hash.slice(1).split('/')
  choose(n || '12', v)
}
if (local) {
  $('launch').href = '../工作台.html#simone'
  $('launch').textContent = '七步调查 ↗'
  $('previous').href = '../前六轮/进化记录.html'
}
for (const e of editions) {
  const btn = document.createElement('button'),
    num = document.createElement('em'),
    name = document.createElement('span')
  num.textContent = e.n
  name.textContent = e.name
  btn.append(num, name)
  btn.dataset.round = e.n
  btn.onclick = () => choose(e.n)
  $('timeline').appendChild(btn)
}
for (const m of ['before', 'after', 'wipe']) $(m).onclick = () => setMode(m)
$('views').onchange = () => choose(edition.n, $('views').value)
$('seam').oninput = () => $('board').style.setProperty('--position', $('seam').value + '%')
$('zoom').onclick = () => show(mode === 'before' ? 'before' : 'after')
$('board').onclick = () => {
  if (mode !== 'wipe') $('zoom').click()
}
$('other').onclick = () => show(side === 'before' ? 'after' : 'before')
$('close').onclick = () => dialog.close()
$('prev').onclick = () => advance(-1)
$('next').onclick = () => advance(1)
document.addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
  if (dialog.open) {
    $('other').click()
    return
  }
  if (['INPUT', 'SELECT'].includes(e.target.tagName)) return
  advance(e.key === 'ArrowRight' ? 1 : -1)
})
window.addEventListener('hashchange', fromLink)
fromLink()
