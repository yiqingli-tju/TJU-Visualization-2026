<script setup lang="ts">
import { computed, ref } from 'vue'
import { getStances } from '../../shared/data'
import { signed,sourceName,topicName,shortName } from '../../shared/labels'
import type {Stance} from '../../shared/types'
import { useInvestigation } from '../../shared/store'
import { debateId,neighborhood,originalOrder,reasonIndex,textComparison } from './model'
const emit=defineEmits<{trace:[]}>()
const s=useInvestigation()
const rows=computed(()=>originalOrder(getStances(s.detailQuery)))
const current=computed(()=>rows.value.find(r=>r.stance_id===s.state.recordId)??rows.value[0])
const stats=computed(()=>reasonIndex(s.detailQuery))
const network=computed(()=>neighborhood(s.highlightScope,current.value?.item_id??''))
const summary=computed(()=>textComparison(s.detailQuery))
const wordMode=ref(false)
const entries=computed(()=>wordMode.value?stats.value.words:stats.value.phrases)
const activeRows=computed(()=>{
 const hits=rows.value.filter(r=>s.marked('stance',r.stance_id)==='direct')
 return hits.length?hits:current.value?[current.value]:[]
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
  <div class="story-line">
   <div class="story-switch"><button :aria-pressed="!wordMode" @click="wordMode=false">相同原文</button><button :aria-pressed="wordMode" @click="wordMode=true">关键词</button></div>
   <button class="story-action" data-debate title="切到记者版，改为第 7 场住房议题，显示全部委员" @click="debate">看第 7 场住房辩论 · 切到记者版全员 ↗</button>
  </div>
  <div class="story-columns words">
   <div class="story-items">
    <div class="story-line story-note"><span v-for="r of summary" :key="r.source">{{sourceName[r.source]}}　{{r.count}} 条 / {{r.distinct}} 种</span></div>
    <div class="story-list phrases" v-if="entries.length">
     <button v-for="(p,i) of entries" :key="p.text" :data-phrase="i" :aria-pressed="current&&p.ids.includes(current.stance_id)" @click="phrase(p.ids)">
      <span lang="en">{{p.text}}</span><b>{{p.count}}</b>
      <i :style="{width:100*p.count/entries[0].count+'%'}"/>
     </button>
    </div><div v-else class="story-empty">没有可见的非空理由。</div>
    <p class="story-note">每条参与记录计一次，重复理由可能来自同一人。原文取自数据集的 reason 字段。点击后按场次展开。</p>
    <div class="tokens"><button v-for="r of activeRows" :key="r.stance_id" @click="spotlight(r)" :aria-pressed="r.stance_id===current?.stance_id">{{shortName(r.participant)}} · {{r.meeting_no}}</button></div>
   </div>
   <div class="story-items" v-if="current">
    <h3>第 {{current.meeting_no}} 场 · {{topicName[current.topic_id]}}</h3>
    <div class="e-network">
     <div class="speakers"><button v-for="r of network.people" :key="r.stance_id" :data-speaker="r.participant" :aria-pressed="r.stance_id===current.stance_id" @click="show([r],'核对 '+r.participant,r.participant)" @mouseenter="s.hover({kind:'stance',id:r.stance_id})" @mouseleave="s.hover(null)">{{shortName(r.participant)}}　{{r.sentiment===null?'未评分':signed(r.sentiment,2)}}</button></div>
     <svg viewBox="0 0 60 80" preserveAspectRatio="none" aria-hidden="true"><path v-for="(r,i) in network.people" :key="r.stance_id" :d="'M0 '+(i+.5)*80/network.people.length+' L60 40'"/></svg>
     <button @click="s.select([{kind:'item',id:current.item_id}])">{{current.item_kind==='plan'?'计划':'讨论'}}</button>
     <svg viewBox="0 0 50 80" preserveAspectRatio="none"><path d="M0 40H50"/></svg>
     <button @click="s.select([{kind:'topic',id:current.topic_id}])">{{topicName[current.topic_id]}}</button>
    </div>
    <p class="story-note">网络保留这个事项在当前材料中的其他委员。点人查原话，点事项或议题高亮关联。</p>
    <p class="story-quote" lang="en">{{current.reason||'此项未提供理由。'}}</p>
    <code>{{current.stance_id}}</code>
    <button class="story-action" @click="trace">回查 {{shortName(current.participant)}} 的原始记录 ↘</button>
   </div>
   <p v-else class="story-empty">当前范围没有委员参与记录，可调整来源、补证或筛选条件。</p>
  </div>
 </section>
</template>
<style scoped>
.words{grid-template-columns:minmax(0,1fr) minmax(0,1.05fr);margin-top:20px}
.phrases{max-height:301px}
.phrases button{position:relative}
.phrases i{height:2px;position:absolute;left:0;bottom:0;background:var(--book-tide)}
.tokens{display:flex;flex-wrap:wrap;gap:5px 11px;max-height:85px;overflow:auto}
.tokens button{font:11px var(--book-mono);padding:4px 0}
.tokens button[aria-pressed=true],.tokens button:hover{color:var(--book-action)}
.e-network{display:grid;grid-template-columns:1.5fr 1fr .7fr .5fr 1.1fr;align-items:center}
.e-network svg,.speakers{height:115px;width:100%;fill:none;stroke:var(--book-tide)}
.e-network button{font-size:13px;justify-content:center;border:1px solid var(--book-hair);border-radius:44px;padding:7px}
.speakers{display:flex;flex-direction:column;justify-content:space-around}
.e-network button:hover,.e-network button[aria-pressed=true]{color:var(--book-action);border-color:currentColor}
@media(max-width:790px){.words{grid-template-columns:1fr}.e-network button{font-size:12px}.e-network{grid-template-columns:1.6fr .55fr .7fr .45fr 1.1fr}}
</style>
