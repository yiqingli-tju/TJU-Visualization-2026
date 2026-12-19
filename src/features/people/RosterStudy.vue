<script setup lang="ts">
import { computed, ref } from 'vue'
import { baseRoster, useInvestigation, members } from '../../shared/store'
import { comparisonNotice, shortName, signed, sourceName } from '../../shared/labels'
import { rosterId, trialRoster, combinationsReport, type RosterTrial } from './rosters'
import TrialOrbit from './TrialOrbit.vue'
const emit = defineEmits<{ picker: [] }>()
const s = useInvestigation()
const all = ref(false)
const report = computed(() => combinationsReport(s.query, s.options))
const choice = computed(() => report.value.byId.get(rosterId(s.state.roster ?? baseRoster))!)
const swaps = computed(() =>
  baseRoster.map((out) => ({
    out,
    items: members
      .filter((n) => !baseRoster.includes(n))
      .map((n) => report.value.single.find((r) => r.add[0] === n && r.drop[0] === out)!),
  })),
)
const extras = members.filter((n) => !baseRoster.includes(n))
const sign = (r: RosterTrial) =>
  r.gap == null ? 'na' : Math.abs(r.gap) < 1e-9 ? 'tie' : r.gap > 0 ? 'tourism' : 'fishing'
const list = (r: RosterTrial) => r.names.map(shortName).join(' · ')
const hover = ref('')
const demoId = rosterId(trialRoster)
const demonstrating = computed(() => !hover.value && !s.state.roster)
const preview = computed(
  () =>
    report.value.byId.get(hover.value) ??
    (demonstrating.value ? report.value.byId.get(demoId)! : choice.value),
)
const comparableCount = computed(() => report.value.rosters.filter((r) => r.gap !== null).length)
const commonChoice = computed(() => {
  const names = new Set(report.value.flips.map((r) => r.add[0]))
  return names.size === 1 && report.value.flips.length > 1 ? [...names][0] : null
})
function recover() {
  s.change('恢复所有议题、场次与默认计权', {
    filters: { ...s.state.filters, meeting: 0, topic: '' },
    memberEqual: false,
    seafood: 'exclude',
    excludeHousing: false,
    weighting: 'record',
  })
}
const samples = computed(() => [report.value.base, preview.value])
const swapLabel = (r: RosterTrial) =>
  r.drop.length === 1 ? shortName(r.drop[0]) + ' → ' + shortName(r.add[0]) : list(r)
function apply(r: RosterTrial) {
  hover.value = ''
  s.setRoster([...r.names])
}
s.$onAction(({ name }) => {
  if (name === 'reset') {
    all.value = false
    hover.value = ''
  }
})
</script>
<template>
  <section id="rosters-room" class="study" aria-label="自拟 Q5 换人实验">
    <header class="story-head">
      <div>
        <div class="chapter-tag">Q5　/　名单模拟 · 记者版</div>
        <h2>只换一人，会翻转吗？</h2>
      </div>
      <p v-if="report.base.gap !== null">
        从旅游方收录表态的三位委员出发，9 种换法中有
        <b data-flips>{{ report.flips.length }} 种</b>让分差反向。<template v-if="commonChoice"
          >这些换法都换入了 <b>{{ shortName(commonChoice) }}</b
          >。</template
        ><template v-if="report.comparable !== 9">{{ 9 - report.comparable }} 种缺少可比评分。</template
        >{{ sign(report.base) === 'tie' ? '原名单分差为零，没有可翻转的方向。' : '' }}
      </p>
      <p v-else>原名单不可比，无法判断翻转。{{ comparisonNotice[report.base.summary.issue!] }}</p>
    </header>
    <div class="story-line">
      <div class="story-switch">
        <button @click="all = false" :aria-pressed="!all">单人替换 · 9</button
        ><button data-all-trials @click="all = true" :aria-pressed="all">全部名单 · 20</button>
      </div>
      <div class="story-switch">
        <button
          v-for="k of ['record', 'meeting'] as const"
          :key="k"
          :data-trial-weight="k"
          :aria-label="'实验使用' + (k === 'record' ? '逐条等权' : '按人场合并')"
          :aria-pressed="s.state.weighting === k"
          @click="s.change('实验与全局同步计权', { weighting: k })"
        >
          {{ k === 'record' ? '逐条等权' : '按人场合并' }}
        </button>
        <button
          :aria-pressed="s.state.memberEqual"
          data-trial-equality
          @click="s.change('实验与全局同步委员等权', { memberEqual: !s.state.memberEqual })"
        >
          委员等权
        </button>
        <button
          data-trial-sea
          :aria-pressed="s.state.seafood === 'both'"
          @click="
            s.change('实验同步海鲜节处理', { seafood: s.state.seafood === 'both' ? 'exclude' : 'both' })
          "
        >
          海鲜节跨业
        </button>
        <button
          data-trial-housing
          :aria-pressed="s.state.excludeHousing"
          @click="s.change('实验与全局同步住房议题', { excludeHousing: !s.state.excludeHousing })"
        >
          排除住房
        </button>
      </div>
    </div>
    <div class="story-columns roster">
      <div class="story-items field">
        <template v-if="comparableCount">
          <div class="story-line story-note polarity">
            <span class="fishing">← 渔业评分高</span><span>一枚圆代表一份三人名单</span
            ><span class="tourism">旅游评分高 →</span>
          </div>
          <TrialOrbit
            :rows="report.rosters"
            :original="report.base.id"
            :show-all="all"
            :active="choice.id"
            :hover-id="preview.id"
            @hover="hover = $event"
            @apply="apply"
          />
        </template>
        <div v-else class="no-trials" data-testid="no-trials">
          <h3>20 份名单都缺少可比评分</h3>
          <p class="story-read">当前议题、场次和计权条件下，没有一份名单能同时估计两侧均分。这里不画零分。</p>
          <button class="story-action" data-recover-trials @click="recover">
            恢复全部议题、场次和默认计权
          </button>
        </div>
        <div class="edge-caption">
          <div v-for="(r, i) of samples" :key="i" class="read-pair">
            <span class="story-note"
              >{{
                i ? (hover ? '悬停预览' : demonstrating ? '示例 · 未应用' : '已应用模拟') : '旅游方原名单'
              }}　{{ r.rank ? '第 ' + r.rank + ' 位' : '不可比' }}</span
            >
            <strong :class="sign(r)">{{ signed(r.gap) }}</strong>
            <span class="names"
              ><b
                v-for="person of r.names"
                :key="person"
                :class="{ changed: i ? r.add.includes(person) : preview.drop.includes(person) }"
                >{{ shortName(person) }}</b
              ></span
            >
            <span class="story-note"
              >计入 {{ r.summary.count }} / 3 人　{{
                r.summary.excluded.map((p) => shortName(p.name) + ' ' + p.note).join('、')
              }}
              <span v-if="r.summary.issue">{{ comparisonNotice[r.summary.issue] }}</span>
            </span>
          </div>
          <button
            class="link-difference"
            :disabled="(!!s.state.roster && !hover) || !comparableCount"
            @click="apply(preview)"
            :aria-label="'应用 ' + list(preview)"
          >
            {{
              !comparableCount
                ? '缺评分'
                : demonstrating
                  ? '应用示例'
                  : preview.id === report.base.id
                    ? '原名单'
                    : '对照'
            }}　→
          </button>
        </div>
        <p class="story-note">
          分差从低到高排名，纵向只避让。六个点位从正上顺时针为 {{ members.map(shortName).join('、') }}。
        </p>
        <p class="story-note">
          模拟沿用议题、场次和计权设置，始终取记者版全部委员。真实材料和人物筛选保持独立。相等不计翻转。
        </p>
      </div>
      <div class="story-items">
        <div class="story-line">
          <h3>真实{{ sourceName[s.state.source] }}　{{ signed(s.current.gap) }}</h3>
          <button @click="emit('picker')" class="story-action">自选三人</button>
        </div>
        <template v-if="!all">
          <div class="swap-row">
            <span>换出 ↓　换入 →</span><b v-for="n in extras" :key="n">{{ shortName(n) }}</b>
          </div>
          <div class="swap-row" v-for="row of swaps" :key="row.out">
            <b>{{ shortName(row.out) }}</b>
            <button
              v-for="r of row.items"
              :key="r.id"
              :aria-label="'模拟将 ' + row.out + ' 换成 ' + r.add[0] + ' ' + signed(r.gap)"
              :data-swap="row.out + '|' + r.add[0]"
              :class="[sign(r), { flip: r.flipped, peek: preview.id === r.id }]"
              :aria-pressed="choice.id === r.id"
              @mouseenter="hover = r.id"
              @mouseleave="hover = ''"
              @click="apply(r)"
            >
              {{ signed(r.gap) }}<small v-if="r.flipped">翻转</small>
            </button>
          </div>
        </template>
        <div v-else class="trios">
          <button
            v-for="r of report.rosters"
            :key="r.id"
            :data-trio="r.id"
            :aria-pressed="choice.id === r.id"
            @mouseenter="hover = r.id"
            @mouseleave="hover = ''"
            @click="apply(r)"
            :class="sign(r)"
          >
            <span>{{ swapLabel(r) }}</span
            ><span class="mini"><i v-if="r.gap != null" :style="{ left: 50 + 25 * r.gap + '%' }" /></span
            ><b>{{ signed(r.gap) }}</b>
          </button>
        </div>
        <p class="story-note">
          {{ all ? '箭头表示单人替换。同分同名次。' : '点选一格应用模拟。行表示换出的人，列表示换入的人。' }}
        </p>
        <button v-if="s.state.roster" class="story-action" data-clear-trial @click="s.setRoster(null)">
          结束本次换人
        </button>
        <p v-if="report.pairs.distance != null" class="story-note">
          两方原名单的绝对分差为 {{ report.pairs.distance.toFixed(3) }}，在
          {{ report.pairs.count }} 对可比名单中按差距从大到小排第 {{ report.pairs.rank }}。仅共享主席 Seal
          时排第 {{ report.pairs.chairRank }} / {{ report.pairs.chairCount }}，不代表显著性。
        </p>
      </div>
    </div>
  </section>
</template>
<style scoped>
.roster {
  margin-top: 23px;
}
.no-trials {
  padding: 25px 0;
  display: grid;
  gap: 16px;
  justify-items: start;
}
.no-trials p {
  font-size: 14px;
}
.polarity {
  font-size: 12px;
  gap: 5px;
}
@media (max-width: 450px) {
  .polarity {
    font-size: 10px;
  }
  .read-pair strong {
    font-size: 23px;
  }
}

.edge-caption {
  display: grid;
  grid-template-columns: 1fr auto 1fr;
  align-items: start;
  gap: 10px;
}
.read-pair {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.read-pair:nth-child(2) {
  text-align: right;
  grid-column: 3;
}
.read-pair strong {
  font: italic 570 clamp(26px, 3vw, 46px) / 1.1 Georgia;
}
.names {
  display: flex;
  gap: 13px;
  flex-wrap: wrap;
}
.read-pair:nth-child(2) .names {
  justify-content: flex-end;
}
.changed {
  color: var(--book-action);
  text-decoration: underline;
  text-underline-offset: 4px;
}
.link-difference {
  align-self: center;
  grid-column: 2;
  grid-row: 1;
  color: var(--book-action);
  border-bottom: 1px solid currentColor;
  padding: 5px 0;
  font-size: 13px;
}
.link-difference:disabled {
  opacity: 1;
  border: none;
}
.roster .swap-row .peek:not([aria-pressed='true']) {
  outline: 1px dashed var(--book-action);
  outline-offset: -1px;
}
@media (max-width: 650px) {
  .names {
    gap: 8px;
    font-size: 11px;
  }
  .read-pair .story-note {
    font-size: 10px;
  }
  .link-difference {
    font-size: 11px;
  }
  .edge-caption {
    gap: 3px;
  }
}
.read-item {
  padding: 9px 0;
  border-block: 1px solid var(--muteline);
  font-size: 14px;
}
.read-item span {
  font:
    italic 480 31px Georgia,
    serif;
}
.read-item b {
  font-size: 12px;
  color: var(--book-muted);
}
.roster .field {
  gap: 9px;
}
.swap-row {
  display: grid;
  grid-template-columns: 1fr repeat(3, 1.2fr);
  gap: 5px;
  text-align: center;
  align-items: center;
}
.swap-row button {
  padding: 12px 0;
  background: linear-gradient(0deg, var(--muteline) 0 1px, transparent 1px);
  font: 550 clamp(12px, 1.2vw, 19px) var(--book-mono);
  justify-content: center;
  gap: 4px;
  flex-direction: column;
  min-height: 61px;
}
.swap-row button.flip {
  background: color-mix(in srgb, currentColor 9%, transparent);
}
.swap-row button small {
  color: inherit;
}
.roster button[aria-pressed='true'],
.roster .swap-row button:hover,
.trios button:hover {
  box-shadow: inset 0 0 0 2px var(--book-action);
}
.sample strong {
  font: 550 22px var(--book-mono);
}
.trios {
  display: flex;
  flex-direction: column;
  max-height: 360px;
  overflow: auto;
  scrollbar-width: thin;
  padding-right: 5px;
}
.trios button {
  display: grid;
  grid-template-columns: 200px 1fr 62px;
  gap: 8px;
  padding: 3px;
  width: 100%;
  text-align: left;
  font-size: 12px;
}
.mini {
  position: relative;
  height: 1px;
  background: var(--muteline);
}
.mini i {
  width: 8px;
  height: 8px;
  background: currentColor;
  border-radius: 100%;
  position: absolute;
  transform: translate(-50%, -50%);
}
.mini:after {
  content: '';
  position: absolute;
  height: 18px;
  bottom: -9px;
  left: 50%;
  width: 1px;
  background: var(--thread);
}
.trios b {
  text-align: right;
}
@media (max-width: 1120px) {
  .roster {
    grid-template-columns: minmax(0, 1.34fr) minmax(0, 1fr);
  }
  .trios button {
    grid-template-columns: 158px 1fr 53px;
    font-size: 11px;
  }
  .swap-row {
    font-size: 12px;
  }
}
@media (max-width: 890px) {
  .roster {
    grid-template-columns: minmax(0, 1fr);
  }
}
@media (max-width: 650px) {
  .swap-row {
    font-size: 11px;
  }
  .trios button {
    grid-template-columns: 147px 1fr 43px;
    font-size: 10px;
  }
}
</style>
