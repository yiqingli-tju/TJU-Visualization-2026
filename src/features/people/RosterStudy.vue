<script setup lang="ts">
import {computed,ref} from 'vue'
import {baseRoster,useInvestigation,members} from '../../shared/store'
import {comparisonNotice,shortName,signed,sourceName} from '../../shared/labels'
import {rosterId,combinationsReport,type RosterTrial} from './rosters'
const emit=defineEmits<{picker:[]}>()
const s=useInvestigation()
const all=ref(false)
const report=computed(()=>combinationsReport(s.query,s.options))
const choice=computed(()=>report.value.byId.get(rosterId(s.state.roster??baseRoster))!)
const swaps=computed(()=>baseRoster.map(out=>({out,items:members.filter(n=>!baseRoster.includes(n)).map(n=>report.value.single.find(r=>r.add[0]===n&&r.drop[0]===out)!)})))
const extras=members.filter(n=>!baseRoster.includes(n))
const sign=(r:RosterTrial)=>r.gap==null?'na':Math.abs(r.gap)<1e-9?'tie':r.gap>0?'tourism':'fishing'
const list=(r:RosterTrial)=>r.names.map(shortName).join(' · ')
const samples=computed(()=>[report.value.base,choice.value])
function apply(r:RosterTrial){s.setRoster([...r.names])}
s.$onAction(({name})=>{if(name==='reset')all.value=false})
</script>
<template>
 <section id="rosters-room" class="study" aria-label="自拟 Q5 换人实验">
  <header class="story-head">
   <div><div class="chapter-tag">Q5　/　名单模拟 · 记者版</div><h2>只换一人，会翻转吗？</h2></div>
   <p v-if="report.base.gap!==null">从旅游方收录表态的三位委员出发，9 种换法中有 <b>{{report.flips.length}} 种</b>让分差反向。{{9-report.comparable}} 种缺少可比评分。{{sign(report.base)==='tie'?'原名单分差为零，没有可翻转的方向。':''}}</p>
   <p v-else>原名单不可比，无法判断翻转。{{comparisonNotice[report.base.summary.issue!]}}</p>
  </header>
  <div class="story-line">
   <div class="story-switch"><button @click="all=false" :aria-pressed="!all">单人替换 · 9</button><button data-all-trials @click="all=true" :aria-pressed="all">全部名单 · 20</button></div>
   <div class="story-switch"><button v-for="k of (['record','meeting'] as const)" :key="k" :data-trial-weight="k" :aria-label="'实验使用'+(k==='record'?'逐条等权':'按人场合并')" :aria-pressed="s.state.weighting===k" @click="s.change('实验与全局同步计权',{weighting:k})">{{k==='record'?'逐条等权':'按人场合并'}}</button>
   <button data-trial-housing :aria-pressed="s.state.excludeHousing" @click="s.change('实验与全局同步住房议题',{excludeHousing:!s.state.excludeHousing})">{{s.state.excludeHousing?'已排除住房':'保留住房'}}</button>
   </div>
  </div>
  <div class="story-columns roster">
   <div class="story-items">
    <template v-if="!all">
     <div class="swap-row"><span>换出 ↓　换入 →</span><b v-for="n in extras" :key="n">{{shortName(n)}}</b></div>
     <div class="swap-row" v-for="row of swaps" :key="row.out"><b>{{shortName(row.out)}}</b>
      <button v-for="r of row.items" :key="r.id" :aria-label="'模拟将 '+row.out+' 换成 '+r.add[0]+' '+signed(r.gap)" :data-swap="row.out+'|'+r.add[0]" :class="[sign(r),{flip:r.flipped}]" :aria-pressed="choice.id===r.id" @click="apply(r)">
       {{signed(r.gap)}}<small v-if="r.flipped">翻转</small>
      </button>
     </div>
    </template>
    <div v-else class="trios"><button v-for="r of report.rosters" :key="r.id" :data-trio="r.id" :aria-pressed="choice.id===r.id" @click="apply(r)" :class="sign(r)">
     <span>{{list(r)}} {{r.drop.length===1?'＊':''}}</span><span class="mini"><i v-if="r.gap!=null" :style="{left:50+25*r.gap+'%'}"/></span><b>{{signed(r.gap)}}</b>
    </button></div>
    <p class="story-note">{{all?'＊ 单人替换。按分差从小到大排序，同分同名次。':'行是换出的人，列是换入的人。点击任一结果应用模拟。'}} 模拟只用记者版，继承议题、场次和统计口径，独立于当前来源和人物筛选。</p>
   </div>
   <div class="story-items">
    <div class="story-line"><h3>真实{{sourceName[s.state.source]}}　{{signed(s.current.gap)}}</h3><button @click="emit('picker')" class="story-action">自选三人</button></div>
    <div v-for="(r,i) of samples" :key="i" class="sample">
     <div class="story-line"><b>{{i?s.state.roster?'模拟名单':'尚未换人':'旅游方原名单'}} · {{list(r)}}</b><strong :class="sign(r)">{{signed(r.gap)}}</strong></div>
     <p class="story-note">实际计入 {{r.summary.count}} / 3 人　{{r.summary.excluded.map(p=>shortName(p.name)+' '+p.note).join('、')}}</p>
     <p v-if="r.summary.issue" class="story-note">{{comparisonNotice[r.summary.issue]}}</p>
    </div>
    <button v-if="s.state.roster" class="story-action" data-clear-trial @click="s.setRoster(null)">结束本次换人</button>
    <p v-if="report.pairs.distance!=null" class="story-note">两方原名单的绝对分差为 {{report.pairs.distance.toFixed(3)}}，在 {{report.pairs.count}} 对可比名单中按差距从大到小排第 {{report.pairs.rank}}。仅共享主席 Seal 时排第 {{report.pairs.chairRank}} / {{report.pairs.chairCount}}，不代表显著性。</p>
   </div>
  </div>
 </section>
</template>
<style scoped>
.roster{margin-top:32px}
.swap-row{display:grid;grid-template-columns:1fr repeat(3,1.2fr);gap:5px;text-align:center;align-items:center}
.swap-row button{padding:21px 0;background:var(--ghost);font:550 clamp(14px,1.45vw,22px) var(--book-mono);justify-content:center;gap:4px;flex-direction:column;min-height:85px}
.swap-row button.flip{background:color-mix(in srgb,var(--tour) 12%,transparent)}
.swap-row button small{color:inherit}
.roster button[aria-pressed=true],.roster .swap-row button:hover,.trios button:hover{box-shadow:inset 0 0 0 2px var(--book-action)}
.sample strong{font:550 22px var(--book-mono)}
.trios{display:flex;flex-direction:column;min-height:0}
.trios button{display:grid;grid-template-columns:200px 1fr 62px;gap:8px;padding:3px;width:100%;text-align:left;font-size:12px}
.mini{position:relative;height:1px;background:var(--muteline)}
.mini i{width:8px;height:8px;background:currentColor;border-radius:100%;position:absolute;transform:translate(-50%,-50%)}
.mini:after{content:'';position:absolute;height:18px;bottom:-9px;left:50%;width:1px;background:var(--thread)}
.trios b{text-align:right}
@media(max-width:650px){.swap-row{font-size:11px}.trios button{grid-template-columns:147px 1fr 43px;font-size:10px}}
</style>
