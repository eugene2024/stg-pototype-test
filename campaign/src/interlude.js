/* Optional battle-side AVG v1, independent from campaign story and map data. */
(function(root){
'use strict';
const obj=v=>!!v&&typeof v==='object'&&!Array.isArray(v);
const id=v=>typeof v==='string'&&/^[a-z][a-z0-9-]{0,47}$/.test(v);
const line=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max;
const art=v=>typeof v==='string'&&/^(?:scenarios\/(?:[a-z0-9-]+\/)+|\.\.\/shared\/assets\/)[a-z0-9-]+\.webp$/i.test(v);
function validate(pack,stages){
 if(pack===undefined)return [];
 if(!obj(pack)||pack.version!==1||!obj(pack.scenes))return ['需要 AVG 套件 v1 與 scenes'];
 const errors=[];
 for(const [stage,scene] of Object.entries(pack.scenes)){
  if(!stages.some(s=>s?.id===stage&&s.type==='battle')){errors.push(stage+' 不是戰鬥章節');continue;}
  if(!obj(scene)||!line(scene.title,36)||!obj(scene.characters)||!obj(scene.nodes)||
     !id(scene.start)||!Object.hasOwn(scene.nodes,scene.start)||!id(scene.lead)||!Object.hasOwn(scene.characters,scene.lead)||
     !art(scene.background)|| (scene.affection!==undefined&&typeof scene.affection!=='boolean')||
     (scene.unlockAfter!==undefined&&(!Number.isInteger(scene.unlockAfter)||scene.unlockAfter<0||scene.unlockAfter>60))||
     (scene.interrupt!==undefined&&!line(scene.interrupt,120))){
   errors.push(stage+' 的 AVG 場景設定無效');continue;
  }
  for(const [key,c] of Object.entries(scene.characters))
   if(!id(key)||!obj(c)||!line(c.name,48)||!art(c.image))errors.push(stage+' 人物無效：'+key);
  const target=k=>id(k)&&Object.hasOwn(scene.nodes,k);
  if(scene.chapters!==undefined){
   const ch=scene.chapters;
   if(!Array.isArray(ch)||!ch.length||ch.length>12||
      ch.some(c=>!obj(c)||!line(c.title,36)||!target(c.start)||!Number.isInteger(c.delay)||c.delay<0||c.delay>60)||
      ch[0].start!==scene.start||new Set(ch.map(c=>c.start)).size!==ch.length)
     errors.push(stage+' 的 AVG 分段設定無效');
  }
  for(const [key,n] of Object.entries(scene.nodes)){
   if(!id(key)||!obj(n)||!line(n.text,180)||
      (n.speaker!==undefined&&(!id(n.speaker)||!Object.hasOwn(scene.characters,n.speaker)))||
      (n.cast!==undefined&&(!Array.isArray(n.cast)||n.cast.length>3||new Set(n.cast).size!==n.cast.length||
       n.cast.some(k=>!id(k)||!Object.hasOwn(scene.characters,k))))||
      (n.background!==undefined&&!art(n.background))||
      (n.next!==undefined&&!target(n.next))||
      (n.choices!==undefined&&(n.next!==undefined||!Array.isArray(n.choices)||!n.choices.length||n.choices.length>4||
       n.choices.some(c=>!obj(c)||!line(c.label,48)||!target(c.to)||(c.affectionDelta!==undefined&&
        (!scene.affection||!Number.isInteger(c.affectionDelta)||Math.abs(c.affectionDelta)>2))))))errors.push(stage+' 對話節點無效：'+key);
  }
 }
 return errors;
}
const api={validate};
if(typeof module==='object'&&module.exports)module.exports=api;else root.BattleInterlude=api;
})(typeof self!=='undefined'?self:globalThis);
