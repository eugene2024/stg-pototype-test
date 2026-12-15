(() => {
 const launch=document.createElement('button'), panel=document.createElement('section');
 launch.type='button';launch.id='karin-launch';launch.textContent='❀ 夏凜';launch.hidden=true;launch.setAttribute('aria-expanded','false');launch.setAttribute('aria-controls','karin-avg');
 panel.id='karin-avg';panel.hidden=true;panel.setAttribute('aria-label','與夏凜交談');
 panel.innerHTML='<img alt="夏凜"><div><header><strong>夏凜</strong><span>軍帳一隅</span><button type="button" data-close>收起</button></header><p aria-live="polite"></p><div class="karin-choices"></div></div>';
 document.body.append(launch,panel);
 const msg=panel.querySelector('p'), choices=panel.querySelector('.karin-choices'), close=panel.querySelector('[data-close]');
 let turn=0, answer=null;
 const lines=()=>campaignFieldOptions.talk?.asides??[];
 function hide(restore=false){const open=!panel.hidden;panel.hidden=true;launch.setAttribute('aria-expanded','false');if(restore&&open&&!launch.hidden)launch.focus({preventScroll:true});}
 function option(label,action){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{action();render();choices.firstElementChild?.focus({preventScroll:true});};choices.append(b);}
 function render(){const asides=lines(), tea=turn===asides.length-1;choices.replaceChildren();msg.textContent=answer??asides[turn]??'茶還是熱的。';
  if(tea&&answer===null){option('一人一半？',()=>{answer='那你先喝。你每次都把茶放到涼。';});option('等你有空，再一起喝。',()=>{answer='好。這回我把杯子留在這裡。';});}
  else{option(tea?'回到第一句':'繼續聊',()=>{turn=(turn+1)%Math.max(1,asides.length);answer=null;});if(!tea&&asides.length>1)option('聊聊這杯茶',()=>{turn=asides.length-1;answer=null;});}}
 launch.onclick=()=>{if(!panel.hidden){hide(true);return;}panel.querySelector('img').src=campaignFieldOptions.portrait||'../shared/assets/sengoku-adjutant.webp';render();panel.hidden=false;launch.setAttribute('aria-expanded','true');close.focus({preventScroll:true});};close.onclick=()=>hide(true);
 panel.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();hide(true);}});launch.addEventListener('keydown',e=>e.stopPropagation());
 addEventListener('karin-decision-pause',()=>{if(!panel.hidden){hide();document.querySelector('#advance').focus({preventScroll:true});}});
 addEventListener('dispatch-battle-finished',()=>{hide();launch.hidden=true;});
 const sync=()=>{launch.hidden=!activeScenario||!lines().length||game.over||game.reveal||!document.querySelector('#start-card').hidden||!document.querySelector('#sheet').hidden;if(launch.hidden)hide();};
 const observer=new MutationObserver(sync);
 for(const selector of ['#start-card','#sheet'])observer.observe(document.querySelector(selector),{attributes:true,attributeFilter:['hidden']});
 addEventListener('karin-field-ready',sync);
 sync();
})();