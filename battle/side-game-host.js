/* Shared side-game shell. A registered adapter owns only its mounted content and state. */
(function(root){
'use strict';
function sequence(entries){
 let index=0, elapsed=0, seen=false;
 return {
   get current(){return entries[index]??null;},
   get ready(){return index<entries.length&&elapsed>=(entries[index].delay??0)*1000;},
   get unread(){return this.ready&&!seen&&!!this.current.notify;},
   tick(ms){if(!this.ready&&this.current)elapsed+=Math.max(0,ms);},
   opened(){seen=true;},
   finish(){index++;elapsed=0;seen=false;}
 };
}
function create({isAvailable,isRunning,statusText,returnFocus}){
 const launch=document.createElement('button'),panel=document.createElement('section');
 launch.type='button';launch.id='karin-launch';launch.hidden=true;
 launch.setAttribute('aria-expanded','false');launch.setAttribute('aria-controls','karin-avg');
 launch.innerHTML='<img alt=""><b data-fresh aria-hidden="true" hidden>!</b><span class="karin-caption"><strong></strong><span data-side-caption></span></span>';
 panel.id='karin-avg';panel.hidden=true;panel.tabIndex=0;
 panel.setAttribute('aria-keyshortcuts','Escape');
 panel.innerHTML='<header><span data-status></span><span data-side-header></span><button type="button" data-close>收起</button></header><div data-side-surface></div>';
 document.body.append(launch,panel);
 const title=launch.querySelector('strong'),badge=launch.querySelector('[data-fresh]'),portrait=launch.querySelector('img'),status=panel.querySelector('[data-status]');
 const surface=panel.querySelector('[data-side-surface]'),caption=launch.querySelector('[data-side-caption]'),header=panel.querySelector('[data-side-header]');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let plan=sequence([]),meta=null,mounted=null,anim=null,last=performance.now(),running=false;
 const backdrop=(el,url)=>el.style.setProperty('--interlude-image',url?'url('+JSON.stringify(url)+')':'none');
 function refresh(){
   launch.hidden=!meta||!isAvailable();
   if(launch.hidden)hide('unavailable');
   const item=plan.current, ready=plan.ready;
   badge.hidden=launch.hidden||!plan.unread;
   launch.setAttribute('aria-disabled',String(!ready));
   launch.setAttribute('aria-label',!item?'已完成 '+(meta?.title??'') : !ready ? item.waitLabel : (badge.hidden?'開啟 ':'有新內容：')+item.title);
   title.textContent=item?.title??meta?.title??'';
   panel.setAttribute('aria-label',item?.title??meta?.title??'戰中子遊戲');
   if(!panel.hidden){
     const {paused,label}=statusText();
     panel.dataset.paused=String(paused);
     if(status.textContent!==label)status.textContent=label;
   }
 }
 function hide(reason='close',focus=false){
   const open=!panel.hidden;panel.hidden=true;
   if(anim){anim.cancel();anim=null;}
   if(open)mounted?.suspend?.(reason);
   launch.setAttribute('aria-expanded','false');
   if(open&&focus&&!launch.hidden)launch.focus({preventScroll:true});
 }
 function shrink(){
   if(anim||panel.hidden)return;
   const done=()=>{hide('battle');returnFocus();};
   if(reduced.matches){done();return;}
   const a=panel.getBoundingClientRect(),b=launch.getBoundingClientRect();
   const dx=b.x+b.width/2-a.x-a.width/2,dy=b.y+b.height/2-a.y-a.height/2;
   anim=panel.animate([{transform:'translate(-50%, -50%)',opacity:1},{transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) scale(.1)',opacity:0}],{duration:280,easing:'ease-in',fill:'forwards'});
   anim.onfinish=done;
 }
 const dispose=()=>{mounted?.destroy?.();mounted=null;surface.replaceChildren();};
 launch.onclick=()=>{
   if(!plan.ready||launch.hidden)return;
   if(!panel.hidden){hide('close',true);return;}
   const item=plan.current;
   if(!mounted)mounted=item.mount(surface,{panel,hide:()=>hide('close',true),complete:()=>{
     hide('complete',true);dispose();plan.finish();running=false;refresh();
   },backdrop:url=>backdrop(panel,url)});
   plan.opened();panel.hidden=false;launch.setAttribute('aria-expanded','true');
   mounted?.resume?.();refresh();panel.focus({preventScroll:true});
 };
 panel.querySelector('[data-close]').onclick=()=>hide('close',true);
 panel.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();hide('close',true);}});
 launch.addEventListener('keydown',e=>e.stopPropagation());
 setInterval(()=>{
   const now=performance.now(), next=!launch.hidden&&!document.hidden&&isRunning();
   if(next&&running)plan.tick(Math.min(250,now-last));
   running=next;last=now;refresh();
 },100);
 return {
   configure(config,entries=[]){
     hide('reset');dispose();meta=config;plan=sequence(entries);running=false;
     if(meta?.portrait)portrait.src=meta.portrait;else portrait.removeAttribute('src');
     backdrop(launch,meta?.background);
     caption.replaceChildren();header.replaceChildren();backdrop(panel,meta?.background);
     refresh();
   },caption,header,refresh,
   interrupt(){
     if(panel.hidden||anim)return;
     if(mounted?.interrupt)mounted.interrupt(shrink);else shrink();
   },
   end(){hide('end');dispose();refresh();}
 };
}
const api={create,sequence};
if(typeof module==='object'&&module.exports)module.exports=api;
else root.SideGameHost=api;
})(typeof self!=='undefined'?self:globalThis);
