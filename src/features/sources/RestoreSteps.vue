<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {useInvestigation} from '../../shared/store'
import {sourceName,shortName,signed,topicName} from '../../shared/labels'
import {restoreEvidence,compareClaim,type BaseSource} from './model'
import RestorePath from './RestorePath.vue'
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
const impact=computed(()=>view.value.order.filter(p=>p.alone.gap!==null&&first.value.result.gap!==null&&p.alone.gap*first.value.result.gap<0))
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
   <RestorePath :series="view" :options="s.options" :selected="selected?.name" @pick="reveal"/>
   <p class="story-note">横轴为累计补入顺序，虚线只改变计权。点名字或圆点查新增记录。优先加入同一人会改变中间值，记者版终点固定。</p>
   <div class="story-links" v-if="view.order.length>1"><span>优先补回</span>
    <button v-for="p of view.order" :key="p.name" :data-priority="p.name" @click="prioritize(p.name)" :aria-pressed="p===view.order[0]">{{shortName(p.name)}}</button>
   </div>
   <div class="story-note">去重并集 {{baseline.rows.length}} 条 · {{signed(baseline.gap)}}　记者版 {{view.all.length}} 条 · {{signed(view.full.gap)}}</div>
  </div>
  <div v-if="selected&&record" class="story-items">
   <div class="story-note" v-if="impact.length">逐人单独补回能翻转的有 {{impact.map(p=>shortName(p.name)).join('、')}}</div>
   <h3>{{selected.name}}　{{selected.rows.length}} 条</h3>
   <p class="story-read">只补回这位委员，分差为 <b>{{signed(selected.alone.gap)}}</b>。在记者版里只去掉这组记录，分差为 <b>{{signed(selected.without.gap)}}</b>。</p>
   <div class="beads">
     <button v-for="r of selected.rows" :key="r.stance_id" :class="r.sector" :title="'第 '+r.meeting_no+' 场 · '+topicName[r.topic_id]+' · '+(r.sentiment===null?'未评分':signed(r.sentiment))" :aria-label="'定位表态 '+r.stance_id" :aria-pressed="r.stance_id===record.stance_id" @click="reveal(selected.name,r.stance_id)"><i/></button>
   </div>
   <div>
    <p class="story-note">每点一条参与记录　<span class="tourism">旅游</span> / <span class="fishing">渔业</span> / 灰色为其他</p>
    <p class="fact">第 {{record.meeting_no}} 场　{{topicName[record.topic_id]}} · {{record.item_kind==='plan'?'计划':'讨论'}}　<b>{{record.sentiment===null?'未评分':signed(record.sentiment,2)}}</b></p>
   </div>
   <p class="story-quote" lang="en">{{record.reason||'这条记录没有理由。'}}</p>
   <button class="story-action" @click="inspect()">去原始证据核对 ↘</button>
  </div>
  <p v-else class="story-empty">当前范围内没有需要补回的参与记录。</p>
 </div>
 </section>
</template>
<style scoped>
.beads{display:flex;flex-wrap:wrap;gap:1px}
.beads button{width:22px;height:22px;color:var(--book-muted)}
.beads button.tourism{color:var(--tour)}.beads button.fishing{color:var(--fish)}
.beads i{width:12px;height:12px;background:currentColor;border-radius:50%}
.beads button[aria-pressed=true] i,.beads button:hover i{outline:1px solid currentColor;outline-offset:3px}
.fact{font-size:14px;margin-top:17px}
</style>
