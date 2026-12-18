(() => {
 const launch=document.createElement('button'), panel=document.createElement('section');
 launch.type='button';launch.id='karin-launch';launch.innerHTML='<img alt=""><b data-fresh aria-hidden="true" hidden>!</b><span class="karin-caption"><strong>夏凜・軍帳</strong><span class="karin-affection" hidden>好感 <meter min="0" max="100" value="50" aria-label="夏凜好感度"></meter></span></span>';launch.setAttribute('aria-label','開啟夏凜 AVG');launch.hidden=true;launch.setAttribute('aria-expanded','false');launch.setAttribute('aria-controls','karin-avg');
 panel.id='karin-avg';panel.hidden=true;panel.tabIndex=0;panel.setAttribute('aria-keyshortcuts','Enter Space Escape');panel.setAttribute('aria-label','與夏凜交談');
 panel.innerHTML='<div class="karin-cast"></div><header><span data-status></span><span class="karin-affection" hidden>好感 <meter min="0" max="100" value="50" aria-label="夏凜好感度"></meter></span><button type="button" data-close>收起</button></header><div class="karin-choices" role="group" aria-label="對話選項" hidden></div><div class="karin-script"><strong class="karin-name"></strong><p aria-hidden="true"></p><span class="karin-reader" role="status"></span><span class="karin-cue" aria-hidden="true"></span><button type="button" data-reread hidden>從頭重讀</button><button id="karin-handoff" type="button" hidden>回戰場</button></div>';
 document.body.append(launch,panel);
 const msg=panel.querySelector('p'), choices=panel.querySelector('.karin-choices'), close=panel.querySelector('[data-close]');
 const status=panel.querySelector('[data-status]'), handoff=panel.querySelector('#karin-handoff');
 const previewPortrait=launch.querySelector('img'), reader=panel.querySelector('.karin-reader'), cue=panel.querySelector('.karin-cue'), reread=panel.querySelector('[data-reread]');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const badge=launch.querySelector('[data-fresh]'), meters=[...document.querySelectorAll('.karin-affection')];
 let scene=null,node=null,interrupt=null,anim=null,typing=null,finishLine=null;
 let affinity=50, applied=new Set(), seen=false, elapsed=0, lastTick=performance.now(), wasRunning=false;
 const ready=()=>elapsed>=(scene?.unlockAfter??0)*1000;
 function syncPreview(){
   const available=ready();
   badge.hidden=!scene?.unlockAfter||!available||seen||launch.hidden;
   launch.setAttribute('aria-disabled',String(!available));
   launch.setAttribute('aria-label',available?(badge.hidden?'開啟夏凜 AVG':'開啟夏凜 AVG，有未讀劇情'):'夏凜 AVG：戰役開始後開放');
   for(const group of meters){
     group.hidden=!scene?.affection;
     const meter=group.querySelector('meter');
     meter.value=affinity;
     meter.setAttribute('aria-valuetext',affinity+' / 100');
   }
 }
 function tick(now){
   const running=!launch.hidden&&!game.paused&&!document.hidden;
   if(running&&wasRunning&&!ready())elapsed+=Math.min(now-lastTick,250);
   lastTick=now;wasRunning=running;
   if(ready()&&launch.getAttribute('aria-disabled')==='true')syncPreview();
   syncClock();
 }
 function reveal(line,then,pace=66){
   clearTimeout(typing); const chars=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter('zh-Hant',{granularity:'grapheme'}).segment(line),x=>x.segment):Array.from(line);
   reader.textContent=line; msg.textContent=''; cue.textContent='點一下顯示整句';
   let cursor=0;
   finishLine=()=>{clearTimeout(typing);typing=null;finishLine=null;msg.textContent=line;then?.();};
   const next=()=>{msg.textContent+=chars[cursor++];if(cursor>=chars.length){finishLine();return;}typing=setTimeout(next,/[。，！？、]/.test(chars[cursor-1])?110:pace);};
   if(!chars.length)finishLine();else next();
 }
 function tap(){
   if(panel.hidden||anim)return;
   if(finishLine){finishLine();return;}
   if(panel.dataset.handoff){shrink();return;}
   const n=scene.nodes[node];
   if(n.choices)return;
   if(n.next)go(n.next);else hide(true);
 }
 panel.addEventListener('click',e=>{
   if(!e.target.closest('header,.karin-choices,button')&&!getSelection()?.toString())tap();
 });
 reread.onclick=()=>go(scene.start);
 function syncClock(){if(panel.hidden)return;panel.dataset.paused=String(game.paused);const label=(game.paused?'Ⅱ 戰役已暫停':'▶ 戰役仍在進行')+' · '+clock(game.time);if(status.textContent!==label)status.textContent=label;}
 setInterval(()=>tick(performance.now()),100);
 const cast=panel.querySelector('.karin-cast'), name=panel.querySelector('.karin-name');
 const backdrop=(element,url)=>element.style.setProperty('--interlude-image','url('+JSON.stringify(url)+')');
 function hide(restore=false){const open=!panel.hidden;clearTimeout(interrupt);interrupt=null;clearTimeout(typing);typing=null;finishLine=null;if(anim){anim.cancel();anim=null;}panel.hidden=true;delete panel.dataset.handoff;handoff.hidden=true;choices.hidden=false;launch.setAttribute('aria-expanded','false');if(restore&&open&&!launch.hidden)launch.focus({preventScroll:true});}
 function option(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=e=>{e.stopPropagation();action();};choices.append(b);}
 function go(id){node=id;render();panel.focus({preventScroll:true});}
 function render(){
   const n=scene.nodes[node], speaker=n.speaker===undefined?scene.lead:n.speaker;
   backdrop(panel,n.background??scene.background);
   name.textContent=scene.characters[speaker].name;
   cast.replaceChildren(...(n.cast??[speaker]).map(id=>{
     const img=document.createElement('img');img.alt=scene.characters[id].name;img.src=scene.characters[id].image;return img;
   }));
   choices.replaceChildren();choices.hidden=true;reread.hidden=true;
   if(n.choices)for(const c of n.choices)option(c.label,()=>{
     if(scene.affection&&c.affectionDelta&&!applied.has(node)){
       applied.add(node);affinity=Math.max(0,Math.min(100,affinity+10*c.affectionDelta));syncPreview();
     } else if(scene.affection&&c.affectionDelta===0)applied.add(node);
     go(c.to);
   });
   reveal(n.text,()=>{
     choices.hidden=!n.choices;reread.hidden=!!(n.choices||n.next);
     cue.textContent=n.choices?'請選擇':n.next?'▼ 點一下繼續':'▼ 點一下收起';
     if(n.choices&&document.activeElement===panel)choices.firstElementChild?.focus({preventScroll:true});
   });
 }
 launch.onclick=()=>{if(!scene||!ready())return;seen=true;syncPreview();if(!panel.hidden){hide(true);return;}render();panel.hidden=false;syncClock();launch.setAttribute('aria-expanded','true');panel.focus({preventScroll:true});};
 close.onclick=()=>{if(panel.dataset.handoff)shrink();else hide(true);};
 panel.addEventListener('keydown',e=>{
   e.stopPropagation();
   if(e.key==='Escape'){e.preventDefault();hide(true);}
   else if(e.target===panel&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!e.repeat)tap();}
 });launch.addEventListener('keydown',e=>e.stopPropagation());
 function shrink(){
   if(anim||panel.hidden)return;
   clearTimeout(interrupt);interrupt=null;
   const done=()=>{hide();document.querySelector('#advance').focus({preventScroll:true});};
   if(reduced.matches){done();return;}
   const a=panel.getBoundingClientRect(),b=launch.getBoundingClientRect(), dx=b.x+b.width/2-a.x-a.width/2,dy=b.y+b.height/2-a.y-a.height/2;
   anim=panel.animate([{transform:'translate(-50%, -50%)',opacity:1},{transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) scale(.1)',opacity:0}],{duration:280,easing:'ease-in',fill:'forwards'});
   anim.onfinish=done;
 }
 handoff.onclick=shrink;
 addEventListener('battle-interlude-pause',()=>{
   if(panel.hidden||panel.dataset.handoff||!scene)return;
   panel.dataset.handoff='true';syncClock();
   name.textContent=scene.characters[scene.lead].name;
   const img=document.createElement('img');img.alt=name.textContent;img.src=scene.characters[scene.lead].image;cast.replaceChildren(img);
   reread.hidden=true;
   reveal(scene.interrupt??'戰役那邊有變化。先回去看看吧，我在這裡等你。',()=>{cue.textContent='';interrupt=setTimeout(shrink,1350);},44);
   choices.hidden=true;handoff.hidden=false;handoff.focus({preventScroll:true});
 });
 addEventListener('dispatch-battle-finished',()=>{hide();launch.hidden=true;});
 const sync=()=>{
   if(scene!==campaignFieldOptions.interlude){
     hide();scene=campaignFieldOptions.interlude;node=scene?.start;
     affinity=50;applied.clear();seen=false;elapsed=0;wasRunning=false;
     document.body.toggleAttribute('data-interlude-affection',!!scene?.affection);
     document.body.toggleAttribute('data-interlude',!!scene);
     if(scene){previewPortrait.src=scene.characters[scene.lead].image;launch.querySelector('.karin-caption strong').textContent=scene.title;backdrop(launch,scene.background);}
   }
   launch.hidden=!activeScenario||!scene||game.over||game.reveal||!document.querySelector('#start-card').hidden||!document.querySelector('#sheet').hidden;
   if(launch.hidden)hide();
   syncPreview();
 };
 const observer=new MutationObserver(sync);
 for(const selector of ['#start-card','#sheet'])observer.observe(document.querySelector(selector),{attributes:true,attributeFilter:['hidden']});
 addEventListener('battle-interlude-ready',()=>{scene=null;sync();});
 sync();
})();
