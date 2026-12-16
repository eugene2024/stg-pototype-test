(function(root){
'use strict';
const MAP = typeof module === 'object' && module.exports ? require('../../shared/mapmodel.js') : root.MAP;
const INTERLUDE = typeof module === 'object' && module.exports ? require('./interlude.js') : root.BattleInterlude;
function validate(c){
 const errors=[],add=s=>errors.push(s),plain=o=>o&&typeof o==='object'&&!Array.isArray(o);
 if(!plain(c)||c.format!=='dispatch-campaign'||c.version!==2)return ['需要 dispatch-campaign v2 設定'];
 if(c.theme!==undefined&&!['bohemian'].includes(c.theme))add('未知的戰役主題');
 for(const k of ['stories','battlefields'])if(!plain(c[k]))add('缺少 '+k);
 if(errors.length)return errors;
 if(!Array.isArray(c.stages)||!c.stages.length)return ['缺少 stages'];
 errors.push(...INTERLUDE.validate(c.interludes,c.stages));
 const stages=new Map();for(const s of c.stages){if(!plain(s)||typeof s.id!=='string'||!s.id){add('章節缺少 id');continue;}if(stages.has(s.id))add('重複章節 '+s.id);stages.set(s.id,s);}
 const link=(id,from)=>{if(typeof id!=='string'||!stages.has(id))add(from+' 指向不存在的章節 '+id);};link(c.start,'start');
 for(const [id,s] of stages){
  if(s.type==='story'){if(!Object.hasOwn(c.stories,s.story))add(id+' 找不到故事');link(s.next,id);}
  else if(s.type==='battle'){
   if(!Object.hasOwn(c.battlefields,s.battlefield))add(id+' 找不到戰場');
   for(const r of ['win','lose','draw'])link(s.onResult?.[r],id+'.'+r);
   const field=s.fieldOptions;
   const assetPath=value=>typeof value==='string'&&/^scenarios\/[a-z0-9/-]+\.webp$/i.test(value);
   const lines=value=>Array.isArray(value)&&value.length>0&&value.every(line=>typeof line==='string'&&line.trim());
   if(field!==undefined&&(!plain(field)||
      (field.uiStyle!==undefined&&!['ancient-japan','ukiyo-e','bohemian'].includes(field.uiStyle))||
      (field.speed!==undefined&&![1,3,6,12,24].includes(field.speed))||
      (field.initialEnemyIntel!==undefined&&typeof field.initialEnemyIntel!=='boolean')||
      (field.showObjective!==undefined&&typeof field.showObjective!=='boolean')||
      (field.talk!==undefined&&(!plain(field.talk)||!lines(field.talk.briefing)||(field.talk.asides!==undefined&&!lines(field.talk.asides))||
        (field.talk.knowledge!==undefined&&!lines(field.talk.knowledge))||
        (field.talk.personality!==undefined&&(typeof field.talk.personality!=='string'||!field.talk.personality.trim()))))||
      (field.adjutantName!==undefined&&(typeof field.adjutantName!=='string'||field.adjutantName.length>48||!field.adjutantName.endsWith(' (夏凜)')))||
      (field.mapArt!==undefined&&(typeof field.mapArt!=='string'||!/^scenarios\/[a-z0-9/-]+\.webp$/i.test(field.mapArt)))||
      (['mapSprites','moveHand'].some(key=>field[key]!==undefined&&!assetPath(field[key])))||
      (field.moveHandAnchor!==undefined&&(!Array.isArray(field.moveHandAnchor)||field.moveHandAnchor.length!==2||field.moveHandAnchor.some(x=>!Number.isFinite(x)||x<0||x>1)))||
      (field.adjutant!==undefined&&!['female','male','nagakute'].includes(field.adjutant))||
      (field.portrait!==undefined&&(typeof field.portrait!=='string'||!(/^scenarios\/[a-z0-9/-]+\.webp$/i.test(field.portrait)||field.portrait==='../shared/assets/sengoku-adjutant.webp')))))
     add(id+' 的戰場顯示設定無效');
  }else if(s.type!=='end')add(id+' 未知章節類型');
 }
 for(const [id,data] of Object.entries(c.battlefields)){
  try {
   const map=MAP.fromJSON(data);
   if(!map.scenario)add(id+' 缺少 scenario 部署與任務');
   for(const issue of MAP.validate(map))if(issue.level==='error')add(id+'：'+issue.msg);
  } catch(error) { add(id+'：'+error.message); }
 }
 const visiting=new Set(),done=new Set();
 function visit(id){
  if(!stages.has(id)||done.has(id))return;
  if(visiting.has(id)){add('章節循環：'+id+'，請以不同 id 串接有限流程');return;}
  visiting.add(id);const s=stages.get(id);
  for(const next of s.type==='story'?[s.next]:s.type==='battle'?Object.values(s.onResult||{}):[])visit(next);
  visiting.delete(id);done.add(id);
 }
 visit(c.start);
 if(!c.stages.some(s=>s&&s.type==='end'))add('缺少 end 章節');
 return errors;
}
class Campaign{
 constructor(config){const errors=validate(config);if(errors.length)throw Error(errors.join('\n'));this.config=JSON.parse(JSON.stringify(config));this.reset();}
 reset(){this.stageId=this.config.start;this.flags={};this.results={};this.finished=false;}
 get stage(){return this.config.stages.find(s=>s.id===this.stageId);}
 completeStory(flags){if(this.stage.type!=='story')throw Error('非劇情階段');this.flags={...this.flags,...flags};this.stageId=this.stage.next;}
 battlefield(){if(this.stage.type!=='battle')throw Error('非戰鬥階段');return this.config.battlefields[this.stage.battlefield];}
 completeBattle(result){if(this.stage.type!=='battle'||!['win','lose','draw'].includes(result.outcome))throw Error('無效戰鬥結果');this.results[this.stage.id]=result;this.flags.result=result.outcome;this.stageId=this.stage.onResult[result.outcome];}
}
const api={validate,Campaign};if(typeof module==='object'&&module.exports)module.exports=api;else root.CampaignModel=api;
})(typeof self!=='undefined'?self:globalThis);
