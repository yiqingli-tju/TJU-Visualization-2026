<script setup lang="ts">
import { computed, ref } from 'vue'
import { getStances } from '../../shared/data'
import { signed,sourceName,topicName,shortName } from '../../shared/labels'
import type {Stance} from '../../shared/types'
import { useInvestigation } from '../../shared/store'
import { debateId,neighborhood,originalOrder,reasonIndex,textComparison } from './model'
import RelationFan from './RelationFan.vue'
const emit=defineEmits<{trace:[]}>()
const s=useInvestigation()
const rows=computed(()=>originalOrder(getStances(s.detailQuery)))
const stats=computed(()=>reasonIndex(s.detailQuery))
const summary=computed(()=>textComparison(s.detailQuery))
const wordMode=ref(false)
const entries=computed(()=>wordMode.value?stats.value.words:stats.value.phrases)
const current=computed(()=>rows.value.find(r=>r.stance_id===s.state.recordId)??rows.value.find(r=>s.marked('stance',r.stance_id)==='direct')??rows.value.find(r=>entries.value[0]?.ids.includes(r.stance_id))??rows.value[0])
const network=computed(()=>neighborhood(s.highlightScope,current.value?.item_id??''))
const activeRows=computed(()=>{
 const hits=rows.value.filter(r=>s.marked('stance',r.stance_id)==='direct')
 if(hits.length)return hits
 if(!s.state.recordId&&entries.value.length)return rows.value.filter(r=>entries.value[0].ids.includes(r.stance_id))
 return current.value?[current.value]:[]
})
function show(rs:Stance[],name:string,focus=s.state.focus){
 if(!rs.length)return
 s.change(name,{focus,search:'',tab:'stance',recordId:rs[0].stance_id,highlight:rs.map(r=>({kind:'stance' as const,id:r.stance_id}))})
}
function phrase(ids:string[]){
 show(rows.value.filter(r=>ids.includes(r.stance_id)),'追查理由 · '+ids.length+' 条')
}
function spotlight(r:Stance){
 s.change('选择委员原话 · '+r.participant,{recordId:r.stance_id,tab:'stance',search:'',focus:s.state.focus&&s.state.focus!==r.participant?r.participant:s.state.focus})
}
function debate(){
 const rs=getStances({source:'journalist'}).filter(r=>r.item_id===debateId)
 s.change('记者版 · 第 7 场住房辩论',{source:'journalist',tab:'stance',missing:false,search:'',focus:null,recordId:rs[0].stance_id,filters:{...s.state.filters,members:[],topic:'affordable_housing',meeting:7},highlight:rs.map(r=>({kind:'stance' as const,id:r.stance_id}))})
}
function selectFromNet(rs:Stance[],kind:'person'|'item'|'topic'){
 const first=rs[0]
 if(!first)return
 show(rs,kind==='person'?'委员 · '+first.participant:topicName[first.topic_id],kind==='person'?first.participant:null)
}
const meetings=computed(()=>new Set(activeRows.value.map(r=>r.meeting_no)).size)
const users=computed(()=>new Set(activeRows.value.map(r=>r.participant)).size)
function trace(){
 if(current.value){spotlight(current.value);emit('trace')}
}
</script>
<template>
 <section id="voices-room" class="study" aria-label="Q4 理由与关系网络">
  <header class="story-head">
   <div><div class="chapter-tag">Q4　/　理由网络</div><h2>谁说了同一句话？</h2></div>
   <p data-testid="reason-summary">{{s.state.missing?'记者新增':sourceName[s.state.source]}} · {{s.state.focus||'当前范围'}}共 <b>{{stats.count}}</b> 条非空理由，逐字合并后有 <b>{{stats.distinct}}</b> 种，另有 {{stats.missing}} 条没有理由。</p>
  </header>
  <div class="story-line commands">
   <div class="story-switch"><button :aria-pressed="!wordMode" @click="wordMode=false">相同原文</button><button :aria-pressed="wordMode" @click="wordMode=true">关键词</button></div>
   <button class="story-action" data-debate title="切到记者版，改为第 7 场住房议题，显示全部委员" @click="debate">看第 7 场住房辩论 · 切到记者版全员 ↗</button>
  </div>
  <div class="sound">
   <RelationFan :ids="activeRows.map(r=>r.stance_id)" :current="current?.stance_id" @pick="selectFromNet"/>
   <div class="story-items">
    <div class="phrases story-list" v-if="entries.length">
      <button v-for="(p,i) of entries" :key="p.text" :data-phrase="i" :aria-pressed="!!current&&p.ids.includes(current.stance_id)" @click="phrase(p.ids)">
       <span lang="en">{{p.text}}</span><b>{{p.count}}</b>
       <i :style="{width:100*p.count/entries[0].count+'%'}"/>
      </button>
    </div>
    <div v-else class="story-empty">没有可见的非空理由。</div>
    <div v-if="current" class="story-items readout">
     <h3>{{users}} 人 · {{meetings}} 场 · {{activeRows.length}} 条</h3>
     <p class="story-quote" lang="en">{{current.reason||'此项未提供理由。'}}</p>
     <div class="story-line"><p class="story-note">第 {{current.meeting_no}} 场 · {{topicName[current.topic_id]}} · {{current.item_kind==='plan'?'计划':'讨论'}}</p>
      <div class="speakers"><button v-for="r of network.people" :key="r.stance_id" :data-speaker="r.participant" :aria-pressed="r.stance_id===current.stance_id" @click="show([r],'核对 '+r.participant,r.participant)" @mouseenter="s.hover({kind:'stance',id:r.stance_id})" @mouseleave="s.hover(null)">{{shortName(r.participant)}}　{{r.sentiment===null?'未评分':signed(r.sentiment,2)}}</button></div>
     </div>
     <code>{{current.stance_id}}</code>
     <button class="story-action" @click="trace">回查 {{shortName(current.participant)}} 的原始记录 ↘</button>
    </div>
    <p v-else class="story-empty">当前没有可见参与记录。</p>
   </div>
  </div>
  <div class="tokens"><button v-for="r of activeRows" :key="r.stance_id" :title="r.stance_id" @click="spotlight(r)" :aria-pressed="r.stance_id===current?.stance_id">{{shortName(r.participant)}} · {{r.meeting_no}}</button></div>
  <div class="story-line story-note stats"><span>各来源原话 · 非空条数 / 不同原文种数</span><span v-for="r of summary" :key="r.source">{{sourceName[r.source]}}　{{r.count}} / {{r.distinct}}</span></div>
 </section>
</template>
<style scoped>
.sound{display:grid;grid-template-columns:minmax(0,1.65fr) minmax(0,1fr);gap:4vw;align-items:start}
.commands{margin-bottom:22px;flex-direction:row-reverse}
.phrases{max-height:187px}
.phrases button{position:relative}
.phrases i{height:2px;position:absolute;left:0;bottom:0;background:var(--book-tide)}
.tokens{display:flex;flex-wrap:wrap;gap:5px 11px;max-height:72px;overflow:auto;margin:14px 0 20px;scrollbar-width:thin}
.tokens button{font:11px var(--book-mono);padding:4px 0}
.tokens button[aria-pressed=true],.tokens button:hover{color:var(--book-action)}
.speakers{display:flex;gap:12px;flex-wrap:wrap}
.speakers button{font-size:13px;font-weight:620;padding:4px 0}
.speakers button[aria-pressed=true],.speakers button:hover{color:var(--book-action);text-decoration:underline;text-underline-offset:4px}
.readout{margin-top:12px;gap:11px}
@media(max-width:950px){.sound{grid-template-columns:1fr}.commands{flex-direction:row}}
</style>
