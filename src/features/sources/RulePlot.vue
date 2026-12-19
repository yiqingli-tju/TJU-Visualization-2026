<script setup lang="ts">
import {computed} from 'vue'
import { useInvestigation } from '../../shared/store'
import {sourceName,signed,comparisonNotice,shortName} from '../../shared/labels'
import {comparisonIssue,type FullScoreOptions} from '../../shared/analytics'
import {classify,specKey,specLabel} from './model'
const emit=defineEmits<{trace:[]}>()
const s=useInvestigation()
const data=computed(()=>s.robustness)
const runs=computed(()=>[...data.value.runs].sort((a,b)=>(a.score.gap??3)-(b.score.gap??3)||specKey(a.options).localeCompare(specKey(b.options))))
const issue=computed(()=>comparisonIssue(s.current))
const flags=['按人场合并','排除住房','海鲜节跨业','委员等权']
function choose(o:FullScoreOptions){s.change('切换统计口径 · '+specLabel(o),o)}
function open(){
 const ids=s.current.ids
 if(!ids.length)return
 s.change('追查计分记录 · '+sourceName[s.state.source],{search:'',focus:null,recordId:ids[0],tab:'stance',missing:false,highlight:ids.map(id=>({kind:'stance',id}))})
 emit('trace')
}
</script>
<template>
<section class="study" id="rules-room" aria-label="多元宇宙分析">
 <header class="story-head">
  <div><div class="chapter-tag">Q3　/　多元宇宙分析</div><h2>换种算法，还成立吗？</h2></div>
  <p>{{sourceName[s.state.source]}}的 16 种统计口径中，<b>{{data.positive}}</b> 种旅游较高，<b>{{data.negative}}</b> 种渔业较高。相等 {{data.zero}} 种，不可比 {{data.total-data.comparable}} 种。</p>
 </header>
 <div class="story-columns">
  <div>
   <div class="spec-head spec"><span>分差从低到高</span><span v-for="t of flags" :key="t">{{t}}</span><span>分差</span></div>
   <button class="spec" v-for="r of runs" :key="specKey(r.options)" :data-spec="specKey(r.options)" :aria-pressed="specKey(s.options)===specKey(r.options)" :aria-label="specLabel(r.options)+' '+signed(r.score.gap)" @click="choose(r.options)">
    <span class="score-range" :class="classify(r.score.gap)"><i v-if="r.score.gap!==null" :style="{left:50+25*r.score.gap+'%'}"/></span>
    <span v-for="(f,i) of specKey(r.options)" :key="i">{{f==='1'?'●':'○'}}</span>
    <b>{{signed(r.score.gap)}}</b>
   </button>
  </div>
  <div class="story-items">
   <h3>{{sourceName[s.state.source]}}　{{signed(s.current.gap)}}</h3>
   <p class="story-read">{{specLabel(s.options)}}。</p>
   <p v-if="issue" class="story-read">{{comparisonNotice[issue]}}</p>
   <p v-if="s.state.memberEqual" class="story-read">可配对 {{s.current.comparable.length}} 人　{{s.current.comparable.map(shortName).join('、')}}</p>
   <button class="story-action" :disabled="!s.current.ids.length" @click="open">核查去重后的 {{s.current.ids.length}} 条计分记录 ↘</button>
   <p class="story-note">实心点表示启用。点一行将四项规则同时应用到真实材料、补证与名单实验。不可比不画点。组合计数反映口径敏感性，不能当作偏向概率。</p>
  </div>
 </div>
</section>
</template>
<style scoped>
.spec{width:100%;display:grid;grid-template-columns:1fr repeat(4,13%) 76px;align-items:center;text-align:center;padding:3px 0;font-size:12px;color:var(--book-muted)}
.spec-head{padding:6px 0;line-height:1.25}
.spec[aria-pressed=true],.spec:hover:not(.spec-head){background:var(--ghost);color:var(--book-action)}
.spec b{font-family:var(--book-mono)}
.score-range{position:relative;height:1px;background:var(--muteline)}
.score-range:after{content:'';position:absolute;left:50%;top:-12px;bottom:-12px;border-right:1px solid var(--book-hair)}
.score-range i{position:absolute;width:9px;height:9px;transform:translate(-50%,-45%);border-radius:50%;background:currentColor;z-index:1}
@media(max-width:780px){.spec{font-size:10px;grid-template-columns:1fr repeat(4,13%) 53px}}
</style>
