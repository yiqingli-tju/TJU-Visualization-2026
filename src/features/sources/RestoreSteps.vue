<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {useInvestigation} from '../../shared/store'
import {sourceName,shortName,signed,topicName} from '../../shared/labels'
import {restoreEvidence,compareClaim,classify,type BaseSource} from './model'
const emit=defineEmits<{trace:[]}>()
const s=useInvestigation()
const source=ref<BaseSource>('TROUT')
const order=ref<string[]>([])
const view=computed(()=>restoreEvidence(s.query,s.options,source.value,order.value))
const first=computed(()=>view.value.steps[0])
const selected=computed(()=>view.value.order.find(g=>g.name===s.state.focus)??view.value.order[0])
const record=computed(()=>selected.value?.rows.find(r=>r.stance_id===s.state.recordId)??selected.value?.rows[0])
const baseline=computed(()=>s.comparison.find(r=>r.source==='union')!)
const origins=['TROUT','FILAH','union'] as const
watch(()=>s.state.source,x=>{if(x!=='journalist')source.value=x})
watch([source,()=>JSON.stringify(s.state.filters)],()=>{order.value=[]})
s.$onAction(({name,after})=>{if(name==='reset'||name==='restore'||name==='rewind')after(()=>{source.value=s.state.source==='journalist'?'TROUT':s.state.source;order.value=[]})})
function setStart(x:BaseSource){source.value=x;s.chooseSource(x)}
function prioritize(name:string){order.value=[name,...view.value.order.map(g=>g.name).filter(n=>n!==name)]}
function reveal(name:string,id?:string){
 if(name===source.value){s.chooseSource(source.value);return}
 const group=view.value.order.find(g=>g.name===name)
 if(!group)return
 s.change('核查遗漏 · '+name,{source:source.value,missing:true,tab:'stance',focus:name,recordId:id??group.rows[0].stance_id,search:'',highlight:group.rows.map(r=>({kind:'stance',id:r.stance_id}))})
}
function inspect(){if(record.value&&selected.value){reveal(selected.value.name,record.value.stance_id);emit('trace')}}
</script>
<template>
 <section class="study" id="restore-room" aria-labelledby="addtitle">
 <header class="story-head">
  <div><div class="chapter-tag">Q3　/　补回证据</div><h2 id="addtitle">谁改变了判断？</h2></div>
  <p>从{{sourceName[source]}}的 <b>{{view.original.length}}</b> 条到记者版的 <b>{{view.all.length}}</b> 条。{{source==='union'?'核查并集以外的参与记录。':compareClaim(source,first.result.gap,view.full.gap)+'。'}}</p>
 </header>
 <div class="story-columns">
  <div class="story-items">
   <div class="story-line"><div class="story-switch"><button v-for="k of origins" :key="k" :aria-pressed="source===k" :data-restore="k" @click="setStart(k)">从{{sourceName[k]}}开始</button></div><button class="story-action" @click="order=[]">默认顺序</button></div>
   <div class="story-line story-note"><span>渔业较高　←</span><span>分差 0</span><span>→　旅游较高</span></div>
   <button v-for="(x,i) in view.steps" :key="x.name" class="step" :data-addition="i?x.name:undefined" :aria-pressed="!!i&&selected?.name===x.name" @click="reveal(x.name)">
    <span>{{i?'＋ '+shortName(x.name):sourceName[source]}} <small>{{x.added.length}} 条</small></span>
    <span class="line" :class="classify(x.result.gap)"><i v-if="x.result.gap!==null" :style="{left:50+Math.min(0,x.result.gap)*25+'%',width:Math.abs(x.result.gap)*25+'%'}"/></span>
    <b class="story-mono">{{signed(x.result.gap)}}</b><small>{{x.isUnion?'并集':i===view.steps.length-1?'记者':x.rows.length+' 条'}}</small>
   </button>
   <p class="story-note">每一步加入一人的缺失参与记录后重新计算。默认先补另一方，再补两方都缺的记录。换序影响中间结果。点击人名核查证据。</p>
   <div class="story-links" v-if="view.order.length>1"><span>优先补回</span>
    <button v-for="p of view.order" :key="p.name" :data-priority="p.name" @click="prioritize(p.name)" :aria-pressed="p===view.order[0]">{{shortName(p.name)}}</button>
   </div>
   <div class="story-note">去重并集 {{baseline.rows.length}} 条 · {{signed(baseline.gap)}}　记者版 {{view.all.length}} 条 · {{signed(view.full.gap)}}</div>
  </div>
  <div v-if="selected&&record" class="story-items">
   <h3>{{selected.name}}　{{selected.rows.length}} 条</h3>
   <p class="story-read">只补回这位委员，分差为 <b>{{signed(selected.alone.gap)}}</b>。在记者版里只去掉这组记录，分差为 <b>{{signed(selected.without.gap)}}</b>。</p>
   <div class="story-list"><button v-for="r of selected.rows" :key="r.stance_id" :aria-pressed="record.stance_id===r.stance_id" @click="reveal(selected.name,r.stance_id)"><span>第 {{r.meeting_no}} 场 · {{topicName[r.topic_id]}} · {{r.item_kind==='plan'?'计划':'讨论'}}</span><b>{{r.sentiment==null?'未评分':signed(r.sentiment,2)}}</b></button></div>
   <p class="story-quote" lang="en">{{record.reason||'这条记录没有理由。'}}</p>
   <button class="story-action" @click="inspect()">去原始证据核对 ↘</button>
  </div>
  <p v-else class="story-empty">当前范围内没有需要补回的参与记录。</p>
 </div>
 </section>
</template>
<style scoped>
.step{width:100%;display:grid;grid-template-columns:140px minmax(0,1fr) 74px 50px;text-align:left;gap:8px;align-items:center;padding:12px 0}
.step:hover,.step[aria-pressed=true]{color:var(--book-action)}
.line{height:4px;position:relative;background:var(--muteline)}
.line:before{content:'';position:absolute;left:50%;top:-14px;height:32px;border-left:1px solid var(--book-muted)}
.line i{position:absolute;top:-3px;height:10px;background:currentColor;min-width:2px}
.step small{font-size:12px}
@media(max-width:600px){.step{grid-template-columns:84px 1fr 51px 34px;gap:4px;font-size:12px}.step small{font-size:10px}.step b{font-size:12px}.step span small{display:block}}
</style>
