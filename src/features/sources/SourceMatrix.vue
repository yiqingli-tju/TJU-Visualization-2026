<script setup lang="ts">
import {computed} from 'vue'
import {useInvestigation} from '../../shared/store'
import {sourceName,shortName,signed,comparisonNotice} from '../../shared/labels'
import {comparisonIssue} from '../../shared/analytics'
import type {Source} from '../../shared/types'
import {coverage,type Party} from './model'
const emit=defineEmits<{trace:[]}>()
const s=useInvestigation()
const view=computed(()=>coverage(s.query,s.options))
const parties=['TROUT','FILAH'] as const
const claims=computed(()=>parties.map(p=>{
 const data=view.value.sources.find(d=>d.source===p)!
 const gap=data.result.gap
 const issue=comparisonIssue(data.result)
 const sign=p==='TROUT'?-1:1
 const verdict=issue?comparisonNotice[issue]:Math.abs(gap!)<1e-9?'两行业均分相同。':sign*gap!>0?'评分支持该指控的方向。':'评分与指控方向相反。'
 return {p,gap,verdict,visible:view.value.people.filter(r=>r.cells[p==='TROUT'?0:1].rows.length).map(r=>shortName(r.name))}
}))
function choose(name:string,source:Source){
 s.change('对照 '+sourceName[source]+' · '+name,{source,focus:name,tab:'stance',recordId:null,search:'',missing:false})
}
function open(p:Party){
 const ids=view.value.sources.find(r=>r.source===p)!.result.ids
 if(!ids.length)return
 s.change('查阅'+sourceName[p]+'计分记录',{source:p,tab:'stance',focus:null,recordId:ids[0],missing:false,search:'',highlight:ids.map(id=>({kind:'stance',id}))})
 emit('trace')
}
</script>
<template>
 <div class="cover-layout story-columns">
  <div>
   <h3>两方各自记录了谁？</h3>
   <div class="matrix-row header"><span>委员</span><button v-for="d in view.sources" :key="d.source" @click="s.chooseSource(d.source)" :aria-label="'查看'+sourceName[d.source]+'覆盖'">{{sourceName[d.source]}}</button></div>
   <div v-for="r in view.people" :key="r.name" class="matrix-row" :class="{lit:r.name===s.state.focus||s.marked('member',r.name)||s.isHovered('member',r.name)}" @mouseenter="s.hover({kind:'member',id:r.name})" @mouseleave="s.hover(null)">
     <button @click="s.focus(s.state.focus===r.name?null:r.name)" :title="r.name">{{shortName(r.name)}}</button>
     <button v-for="c in r.cells" :key="c.source" :data-cover="c.source+'|'+r.name" :aria-pressed="s.state.focus===r.name&&s.state.source===c.source" @click="choose(r.name,c.source)" :class="{on:c.rows.length}" :title="r.name+' · '+sourceName[c.source]+' · 分差 '+signed(c.result.gap)">
       <b>{{c.rows.length}}</b><span>{{c.share===null?'—':Math.round(100*c.share)+'%'}}</span></button>
   </div>
   <p class="story-note">每格为委员参与条数及其占本人记者版的比例。点格子联动人物与来源，横线表示分母为零。</p>
  </div>
  <div class="story-items">
   <div class="story-line"><h3>两份指控</h3><button v-if="s.state.focus" class="story-action" @click="emit('trace')">核对 {{shortName(s.state.focus)}} 的记录 ↘</button></div>
   <div v-for="c of claims" :key="c.p">
    <button class="story-action" :disabled="c.gap===null" @click="open(c.p)">{{sourceName[c.p]}}指控偏{{c.p==='TROUT'?'渔业':'旅游业'}}　{{signed(c.gap)}} ↗</button>
    <p class="story-read">{{c.verdict}}</p>
    <p class="story-note">收录参与记录的委员　{{c.visible.join('、')||'无'}}</p>
   </div>
   <p class="story-note">正值为旅游评分较高，负值为渔业较高。缺少整位委员的记录会改变样本，无法从评分直接判定政策偏袒。</p>
  </div>
 </div>
</template>
<style scoped>
.cover-layout{flex:1 0 100%;width:100%;min-width:0}
.cover-layout h3{font:600 20px var(--book-title);margin:0 0 10px}
.matrix-row{display:grid;grid-template-columns:1fr repeat(4,1.3fr);gap:3px;margin-bottom:3px}
.matrix-row button{justify-content:center;min-height:34px;gap:10px;font-size:13px}
.matrix-row button:first-child{justify-content:start;font-weight:580}
.matrix-row.header{font-size:12px;color:var(--book-muted);align-items:center}
.matrix-row button span{font-size:11px;opacity:.86}
.matrix-row .on{background:var(--ghost);color:var(--book-tide)}
.matrix-row button[aria-pressed=true],.matrix-row button:hover{box-shadow:inset 0 0 0 1px var(--book-action);color:var(--book-action)}
.matrix-row.lit{color:var(--book-action);background:var(--ghost)}
@media(max-width:650px){.matrix-row button{font-size:11px;gap:1px;flex-direction:column}.matrix-row button:first-child{justify-content:center;align-items:start}.matrix-row button span{font-size:10px}}
</style>
