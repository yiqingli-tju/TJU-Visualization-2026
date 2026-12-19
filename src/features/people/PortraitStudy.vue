<script setup lang="ts">
import {computed,ref,watch} from 'vue'
import {useInvestigation} from '../../shared/store'
import {getEvidence} from '../../shared/data'
import {signed,sourceName,shortName,zoneName} from '../../shared/labels'
import {omissions,portrait,reporterMembers,type Party} from './model'
import type { Source,Visit } from '../../shared/types'
import VisitFlow from './VisitFlow.vue'
const emit=defineEmits<{trace:[],atlas:[]}>()
const s=useInvestigation()
const party=ref<Party>('TROUT')
const names=computed(()=>reporterMembers.filter(n=>!s.query.members||s.query.members.includes(n)))
const candidate='Teddy Goldstein'
const selected=computed(()=>s.state.focus??(names.value.includes(candidate)?candidate:names.value[0]))
const person=computed(()=>portrait(s.query,selected.value,s.options,party.value))
const loss=computed(()=>omissions(s.query))
const mode=ref<'count'|'rate'>('count')
const ranking=computed(()=>mode.value==='count'?loss.value.byCount:loss.value.byRate)
const metrics=[['stances','参与'],['trips','行程'],['visits','到访']] as const
const pc=(rate:number|null)=>rate===null?'—':(rate*100).toFixed(1)+'%'
const visitSample=computed(()=>person.value.additions.visits.find(v=>v.trip_id===s.state.recordId)??person.value.additions.visits[0])
watch(()=>s.state.source,q=>{if(q==='TROUT'||q==='FILAH')party.value=q})
s.$onAction(({name,after})=>{if(name==='reset'||name==='restore'||name==='rewind')after(()=>{party.value=s.state.source==='FILAH'?'FILAH':'TROUT';mode.value='count'})})
function choose(name:string,source:Source=s.state.source){
 s.change('核查 '+name+' · '+sourceName[source],{focus:name,source,missing:false,search:'',recordId:null})
}
function showMissing(rows:Visit[],name=selected.value){
 if(!rows.length)return
 s.change('记者版 · '+shortName(name)+' 的新增到访',{source:'journalist',focus:name,tab:'trip',recordId:rows[0].trip_id,missing:false,search:'',highlight:rows.map(v=>({kind:'visit' as const,id:v.visit_id}))})
}
function seeMap(){
 if(visitSample.value&&!person.value.additions.visits.some(v=>s.marked('visit',v.visit_id)))showMissing([visitSample.value])
 emit('atlas')
}
function seeTrip(){
 if(visitSample.value){showMissing([visitSample.value]);emit('trace')}
}
function seeMeeting(){
 const r=person.value.additions.stances[0];if(!r)return
 s.change('查阅未收录的参与记录',{source:party.value,focus:selected.value,missing:true,tab:'stance',search:'',recordId:r.stance_id,highlight:person.value.additions.stances.map(x=>({kind:'stance' as const,id:x.stance_id}))})
 emit('trace')
}
</script>
<template>
 <section id="people-room" class="study" aria-label="Q4 个人画像">
 <header class="story-head">
  <div><div class="chapter-tag">Q4　/　个人画像</div><h2>{{selected}}</h2></div>
  <p>从{{sourceName[party]}}对照记者版，多出 <b>{{person.additions.stances.length}}</b> 条参与、<b>{{person.additions.trips.length}}</b> 次行程与 <b>{{person.additions.visits.length}}</b> 条到访。{{person.additions.stances.length?'可继续回查未收录的表态。':'可见的会议参与记录没有增加。'}}</p>
 </header>
 <div class="story-line">
  <div class="story-switch"><button v-for="n of names" :key="n" @click="choose(n)" :data-profile="n" :aria-pressed="n===selected">{{shortName(n)}}</button></div>
  <div class="story-switch"><button v-for="k of (['TROUT','FILAH'] as const)" :key="k" @click="party=k" :aria-pressed="party===k">与{{sourceName[k]}}比</button></div>
 </div>
 <div class="story-columns profile">
 <div class="story-items">
  <div class="portrait legends"><span>来源</span><span v-for="[,label] of metrics" :key="label">{{label}}</span><span>个人分差</span></div>
  <button v-for="r of person.sources" :key="r.source" class="portrait stats" :data-portrait="r.source" :aria-pressed="r.source===s.state.source" @click="choose(selected,r.source)">
   <span>{{sourceName[r.source]}}</span>
   <div v-for="[key] of metrics" :key="key">{{r[key]}}<i :style="{width:r[key]/Math.max(1,person.complete[key])*100+'%'}"/></div>
   <b>{{signed(r.score.gap)}}</b>
  </button>
  <p class="story-note">每列以本人记者版为满长。0 表示此来源无可见记录。「不可比」表示评分条件不足。点一行同步全局来源与委员。</p>
  <p v-if="selected===candidate" class="story-note">选人依据　官方题面未指名。全量逐条计权下，Teddy 在旅游方收录的三人中个人分差最低，选为核查候选。</p>
  <button v-if="person.additions.stances.length" class="story-action" @click="seeMeeting">查阅 {{person.additions.stances.length}} 条新增参与 ↘</button>
 </div>
 <div class="story-items">
  <VisitFlow :person="person" @pick="showMissing($event)"/>
  <template v-if="visitSample"><p class="story-note">{{visitSample.time}}　{{getEvidence('place',visitSample.place_id)?.name}}<br/><code>{{visitSample.visit_id}}</code></p>
   <div class="story-links"><button class="story-action" @click="seeTrip">查行程原文 ↘</button><button class="story-action" @click="seeMap">去地图看高亮 ↗</button></div>
  </template>
  <p v-else class="story-empty">本次对照没有新增到访。</p>
  </div>
 </div>
 <div class="story-columns omissions">
  <div class="story-items">
   <div class="story-line"><h3>渔业方遗漏最多的是谁？</h3>
    <div class="story-switch"><button data-rank-mode="count" @click="mode='count'" :aria-pressed="mode==='count'">按条数</button><button data-rank-mode="rate" @click="mode='rate'" :aria-pressed="mode==='rate'">按比例</button></div>
   </div>
   <button class="loss" v-for="r in ranking" :key="r.name" :data-omission="r.name" :disabled="!r.lost" @click="showMissing(r.missing,r.name)">
    <span>{{shortName(r.name)}}</span><span class="bar"><i :style="{width:100*(mode==='count'?r.lost/Math.max(1,loss.byCount[0].lost):r.rate??0)+'%'}"/></span><b>{{r.lost}} / {{r.after}}</b><b>{{pc(r.rate)}}</b>
   </button>
   <p class="story-note">遗漏比例 = 本人遗漏条数 ÷ 本人在同批行程里的记者版到访条数。点委员可在记者版高亮缺少的到访。</p>
  </div>
  <p v-if="loss.trips" class="story-read">固定渔业方的 <b>{{loss.trips}}</b> 次行程，可见到访从 <b>{{loss.before}}</b> 增至 <b>{{loss.after}}</b>，相差 <b>{{loss.lost}}</b> 条。当前范围还有 {{loss.elsewhere}} 条到访处于这批行程之外。两类缺失要分开看。</p>
  <p v-else class="story-empty">当前范围内没有可用于固定对照的渔业方行程。</p>
 </div>
 </section>
</template>
<style scoped>
.profile{margin-top:20px;grid-template-columns:minmax(0,1fr) minmax(0,1.45fr);align-items:center;gap:4vw}.omissions{margin-top:45px}
.portrait{display:grid;width:100%;grid-template-columns:61px repeat(3,1fr) 83px;gap:12px;text-align:right;align-items:center;color:var(--book-muted)}
.legends{font-size:12px}.stats{height:48px;padding:4px 0}
.stats[aria-pressed=true],.stats:hover{color:var(--book-action)}
.stats div{position:relative;padding-bottom:5px;font:520 18px var(--book-mono)}
.stats i{position:absolute;left:0;bottom:0;background:currentColor;height:4px}
.loss{width:100%;display:grid;grid-template-columns:85px 1fr 95px 62px;text-align:right;gap:12px;font-size:13px}
.loss:hover{color:var(--book-action)}
.loss span:first-child,.portrait span:first-child{text-align:left}
.bar{flex:1;height:6px;background:var(--muteline);position:relative;align-self:center}
.bar i{position:absolute;left:0;height:100%;background:var(--book-tide)}
.loss .bar i{background:var(--book-action)}
@media(max-width:970px){.profile{grid-template-columns:minmax(0,1fr)}}
@media(max-width:720px){.portrait{grid-template-columns:52px repeat(3,1fr) 64px;gap:8px;font-size:12px}.loss{grid-template-columns:55px 1fr 72px 48px;gap:6px;font-size:11px}.stats div{font-size:14px}}
</style>
