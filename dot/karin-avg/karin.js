(() => {
 const launch=document.createElement('button'), panel=document.createElement('section');
 launch.type='button';launch.id='karin-launch';launch.innerHTML='<img alt=""><span>夏凜・軍帳</span>';launch.setAttribute('aria-label','開啟夏凜 AVG');launch.hidden=true;launch.setAttribute('aria-expanded','false');launch.setAttribute('aria-controls','karin-avg');
 panel.id='karin-avg';panel.hidden=true;panel.setAttribute('aria-label','與夏凜交談');
 panel.innerHTML='<div class="karin-cast"><img alt="夏凜"></div><header><span data-status></span><button type="button" data-close>收起</button></header><div class="karin-script"><strong class="karin-name">夏凜</strong><p aria-hidden="true"></p><span class="karin-reader" role="status"></span><button type="button" data-line-skip>顯示整句</button><div class="karin-choices"></div><button id="karin-handoff" type="button" hidden>回戰場</button></div>';
 document.body.append(launch,panel);
 const msg=panel.querySelector('p'), choices=panel.querySelector('.karin-choices'), close=panel.querySelector('[data-close]');
 const status=panel.querySelector('[data-status]'), handoff=panel.querySelector('#karin-handoff');
 const previewPortrait=launch.querySelector('img'), reader=panel.querySelector('.karin-reader'), skipLine=panel.querySelector('[data-line-skip]');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let turn=0, answer=null, interrupt=null, anim=null, typing=null, finishLine=null;
 function reveal(line,then){
   clearTimeout(typing); const chars=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter('zh-Hant',{granularity:'grapheme'}).segment(line),x=>x.segment):Array.from(line);
   reader.textContent=line; msg.textContent=''; skipLine.hidden=false;
   let cursor=0;
   finishLine=()=>{clearTimeout(typing);typing=null;finishLine=null;msg.textContent=line;skipLine.hidden=true;then?.();};
   const next=()=>{msg.textContent+=chars[cursor++];if(cursor>=chars.length){finishLine();return;}typing=setTimeout(next,/[。，！？、]/.test(chars[cursor-1])?90:32);};
   if(reduced.matches||!chars.length)finishLine();else next();
 }
 skipLine.onclick=()=>{const activate=!panel.dataset.handoff;finishLine?.();if(activate)choices.firstElementChild?.focus({preventScroll:true});else handoff.focus({preventScroll:true});};
 function syncClock(){if(panel.hidden)return;panel.dataset.paused=String(game.paused);const label=(game.paused?'Ⅱ 戰役已暫停':'▶ 戰役仍在進行')+' · '+clock(game.time);if(status.textContent!==label)status.textContent=label;}
 setInterval(syncClock,150);
 const lines=()=>campaignFieldOptions.talk?.asides??[];
 function hide(restore=false){const open=!panel.hidden;clearTimeout(interrupt);interrupt=null;clearTimeout(typing);typing=null;finishLine=null;if(anim){anim.cancel();anim=null;}panel.hidden=true;delete panel.dataset.handoff;handoff.hidden=true;choices.hidden=false;launch.setAttribute('aria-expanded','false');if(restore&&open&&!launch.hidden)launch.focus({preventScroll:true});}
 function option(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{action();render();choices.firstElementChild?.focus({preventScroll:true});};choices.append(b);}
 function render(){const asides=lines(), tea=turn===asides.length-1;choices.replaceChildren();choices.hidden=true;reveal(answer??asides[turn]??'茶還是熱的。',()=>{choices.hidden=false;});
  if(tea&&answer===null){option('一人一半？',()=>{answer='那你先喝。你每次都把茶放到涼。';});option('等你有空，再一起喝。',()=>{answer='好。這回我把杯子留在這裡。';});}
  else{option(tea?'回到第一句':'繼續聊',()=>{turn=(turn+1)%Math.max(1,asides.length);answer=null;});if(!tea&&asides.length>1)option('聊聊這杯茶',()=>{turn=asides.length-1;answer=null;});}}
 launch.onclick=()=>{if(!panel.hidden){hide(true);return;}panel.querySelector('img').src=previewPortrait.src;render();panel.hidden=false;syncClock();launch.setAttribute('aria-expanded','true');close.focus({preventScroll:true});};close.onclick=()=>{if(panel.dataset.handoff)shrink();else hide(true);};
 panel.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();hide(true);}});launch.addEventListener('keydown',e=>e.stopPropagation());
 function shrink(){
   if(anim||panel.hidden)return;
   clearTimeout(interrupt);interrupt=null;
   const done=()=>{hide();document.querySelector('#advance').focus({preventScroll:true});};
   if(matchMedia('(prefers-reduced-motion: reduce)').matches){done();return;}
   const a=panel.getBoundingClientRect(),b=launch.getBoundingClientRect(), dx=b.x+b.width/2-a.x-a.width/2,dy=b.y+b.height/2-a.y-a.height/2;
   anim=panel.animate([{transform:'translate(-50%, -50%)',opacity:1},{transform:'translate(calc(-50% + '+dx+'px),calc(-50% + '+dy+'px)) scale(.1)',opacity:0}],{duration:280,easing:'ease-in',fill:'forwards'});
   anim.onfinish=done;
 }
 handoff.onclick=shrink;
 addEventListener('karin-decision-pause',()=>{
   if(panel.hidden||panel.dataset.handoff)return;
   panel.dataset.handoff='true';syncClock();
   reveal('戰役那邊有變化。先回去看看吧，我在這裡等你。',()=>{interrupt=setTimeout(shrink,1350);});
   choices.hidden=true;handoff.hidden=false;handoff.focus({preventScroll:true});
 });
 addEventListener('dispatch-battle-finished',()=>{hide();launch.hidden=true;});
 const sync=()=>{launch.hidden=!activeScenario||!lines().length||game.over||game.reveal||!document.querySelector('#start-card').hidden||!document.querySelector('#sheet').hidden;if(launch.hidden){hide();return;}const src=campaignFieldOptions.portrait||'../shared/assets/sengoku-adjutant.webp';if(previewPortrait.getAttribute('src')!==src)previewPortrait.src=src;};
 const observer=new MutationObserver(sync);
 for(const selector of ['#start-card','#sheet'])observer.observe(document.querySelector(selector),{attributes:true,attributeFilter:['hidden']});
 addEventListener('karin-field-ready',sync);
 sync();
})();