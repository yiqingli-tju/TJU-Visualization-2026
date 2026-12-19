<script setup lang="ts">
import {computed,ref} from 'vue'
import {baseRoster,useInvestigation,members} from '../../shared/store'
import {comparisonNotice,shortName,signed,sourceName} from '../../shared/labels'
import {rosterId,combinationsReport,type RosterTrial} from './rosters'
import TrialOrbit from './TrialOrbit.vue'
const emit=defineEmits<{picker:[]}>()
const s=useInvestigation()
const all=ref(false)
const report=computed(()=>combinationsReport(s.query,s.options))
const choice=computed(()=>report.value.byId.get(rosterId(s.state.roster??baseRoster))!)
const swaps=computed(()=>baseRoster.map(out=>({out,items:members.filter(n=>!baseRoster.includes(n)).map(n=>report.value.single.find(r=>r.add[0]===n&&r.drop[0]===out)!)})))
const extras=members.filter(n=>!baseRoster.includes(n))
const sign=(r:RosterTrial)=>r.gap==null?'na':Math.abs(r.gap)<1e-9?'tie':r.gap>0?'tourism':'fishing'
const list=(r:RosterTrial)=>r.names.map(shortName).join(' · ')
const hover=ref('')
const preview=computed(()=>report.value.byId.get(hover.value)??choice.value)
const sortedView=computed(()=>all.value?report.value.rosters:report.value.single)
const samples=computed(()=>[report.value.base,preview.value])
const swapLabel=(r:RosterTrial)=>r.drop.length===1?shortName(r.drop[0])+' → '+shortName(r.add[0]):list(r)
function apply(r:RosterTrial){hover.value='';s.setRoster([...r.names])}
s.$onAction(({name})=>{if(name==='reset'){all.value=false;hover.value=''}})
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
   <div class="story-items field">
    <div class="story-line story-note"><span class="fishing">← 渔业评分高</span><span>一枚圆代表一份三人名单</span><span class="tourism">旅游评分高 →</span></div>
    <TrialOrbit :rows="report.rosters" :original="report.base.id" :show-all="all" :active="choice.id" :hover-id="hover" @hover="hover=$event" @apply="apply"/>
    <p class="story-note">虚线为旅游方原名单，实心为所选名单。六个点位从正上方顺时针为 {{members.map(shortName).join('、')}}。纵向仅避让。</p>
    <div class="story-line read-item">
     <strong>{{hover?'预览':s.state.roster?'模拟':'原名单'}}　{{list(preview)}}</strong>
     <span :class="sign(preview)">{{signed(preview.gap)}}</span>
     <b>{{preview.rank?'从低到高第 '+preview.rank+' 位':'不可比'}}</b>
    </div>
    <div v-for="(r,i) of samples" :key="i" class="story-note">
     {{i?hover?'预览':s.state.roster?'模拟名单':'当前名单':'原名单'}} {{signed(r.gap)}} · 实际计入 {{r.summary.count}} / 3 人　{{r.summary.excluded.map(p=>shortName(p.name)+' '+p.note).join('、')}}
     <span v-if="r.summary.issue">{{comparisonNotice[r.summary.issue]}}</span>
    </div>
    <p class="story-note">模拟仅用记者版，继承议题、场次和计权设置。真实材料、委员筛选与选区保持独立。差值恰好为零不计翻转。</p>
   </div>
   <div class="story-items">
    <div class="story-line"><h3>真实{{sourceName[s.state.source]}}　{{signed(s.current.gap)}}</h3><button @click="emit('picker')" class="story-action">自选三人</button></div>
    <template v-if="!all">
     <div class="swap-row"><span>换出 ↓　换入 →</span><b v-for="n in extras" :key="n">{{shortName(n)}}</b></div>
     <div class="swap-row" v-for="row of swaps" :key="row.out"><b>{{shortName(row.out)}}</b>
      <button v-for="r of row.items" :key="r.id" :aria-label="'模拟将 '+row.out+' 换成 '+r.add[0]+' '+signed(r.gap)" :data-swap="row.out+'|'+r.add[0]" :class="[sign(r),{flip:r.flipped}]" :aria-pressed="choice.id===r.id" @mouseenter="hover=r.id" @mouseleave="hover=''" @click="apply(r)">
       {{signed(r.gap)}}<small v-if="r.flipped">翻转</small>
      </button>
     </div>
    </template>
    <div v-else class="trios"><button v-for="r of report.rosters" :key="r.id" :data-trio="r.id" :aria-pressed="choice.id===r.id" @mouseenter="hover=r.id" @mouseleave="hover=''" @click="apply(r)" :class="sign(r)">
     <span>{{swapLabel(r)}}</span><span class="mini"><i v-if="r.gap!=null" :style="{left:50+25*r.gap+'%'}"/></span><b>{{signed(r.gap)}}</b>
    </button></div>
    <p class="story-note">{{all?'箭头表示单人替换。同分同名次。':'点选一格应用模拟。行表示换出的人，列表示换入的人。'}}</p>
    <button v-if="s.state.roster" class="story-action" data-clear-trial @click="s.setRoster(null)">结束本次换人</button>
    <p v-if="report.pairs.distance!=null" class="story-note">两方原名单的绝对分差为 {{report.pairs.distance.toFixed(3)}}，在 {{report.pairs.count}} 对可比名单中按差距从大到小排第 {{report.pairs.rank}}。仅共享主席 Seal 时排第 {{report.pairs.chairRank}} / {{report.pairs.chairCount}}，不代表显著性。</p>
   </div>
  </div>
 </section>
</template>
<style scoped>
.roster{margin-top:32px}
.read-item{padding:9px 0;border-block:1px solid var(--muteline);font-size:14px}
.read-item span{font:italic 480 31px Georgia,serif}
.read-item b{font-size:12px;color:var(--book-muted)}
.roster .field{gap:9px}
.swap-row{display:grid;grid-template-columns:1fr repeat(3,1.2fr);gap:5px;text-align:center;align-items:center}
.swap-row button{padding:12px 0;background:var(--ghost);font:550 clamp(12px,1.2vw,19px) var(--book-mono);justify-content:center;gap:4px;flex-direction:column;min-height:61px}
.swap-row button.flip{background:color-mix(in srgb,var(--tour) 12%,transparent)}
.swap-row button small{color:inherit}
.roster button[aria-pressed=true],.roster .swap-row button:hover,.trios button:hover{box-shadow:inset 0 0 0 2px var(--book-action)}
.sample strong{font:550 22px var(--book-mono)}
.trios{display:flex;flex-direction:column;max-height:360px;overflow:auto;scrollbar-width:thin;padding-right:5px}
.trios button{display:grid;grid-template-columns:200px 1fr 62px;gap:8px;padding:3px;width:100%;text-align:left;font-size:12px}
.mini{position:relative;height:1px;background:var(--muteline)}
.mini i{width:8px;height:8px;background:currentColor;border-radius:100%;position:absolute;transform:translate(-50%,-50%)}
.mini:after{content:'';position:absolute;height:18px;bottom:-9px;left:50%;width:1px;background:var(--thread)}
.trios b{text-align:right}
@media(max-width:1120px){.roster{grid-template-columns:minmax(0,1.34fr) minmax(0,1fr)}.trios button{grid-template-columns:158px 1fr 53px;font-size:11px}.swap-row{font-size:12px}}
@media(max-width:890px){.roster{grid-template-columns:minmax(0,1fr)}}
@media(max-width:650px){.swap-row{font-size:11px}.trios button{grid-template-columns:147px 1fr 43px;font-size:10px}}
</style>
