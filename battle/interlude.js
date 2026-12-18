/* AVG adapter for the shared optional side-game shell. */
(() => {
 const host=SideGameHost.create({
   isAvailable:()=>!!activeScenario&&!!campaignFieldOptions.interlude&&!game.over&&!game.reveal&&
      document.querySelector('#start-card').hidden&&document.querySelector('#sheet').hidden,
   isRunning:()=>!game.paused,
   statusText:()=>({paused:game.paused,label:(game.paused?'Ⅱ 戰役已暫停':'▶ 戰役仍在進行')+' · '+clock(game.time)}),
   returnFocus:()=>document.querySelector('#advance').focus({preventScroll:true})
 });
 let scene=null;
 function mountAvg(scene,chapter,nextStart,shared,surface,api){
   surface.innerHTML='<div class="karin-cast"></div><div class="karin-choices" role="group" aria-label="對話選項" hidden></div><div class="karin-script"><strong class="karin-name"></strong><p aria-hidden="true"></p><span class="karin-reader" role="status"></span><span class="karin-cue" aria-hidden="true"></span><button type="button" data-reread hidden>從頭重讀</button><button id="karin-handoff" type="button" hidden>回戰場</button></div>';
   const q=s=>surface.querySelector(s), cast=q('.karin-cast'),choices=q('.karin-choices'),name=q('.karin-name'),msg=q('p'),reader=q('.karin-reader'),cue=q('.karin-cue'),reread=q('[data-reread]'),handoff=q('#karin-handoff');
   let node=chapter.start,typing=null,finishLine=null,interruptTimer=null,dismiss=null;
   function suspend(){
     clearTimeout(typing);clearTimeout(interruptTimer);finishLine=null;dismiss=null;
     delete api.panel.dataset.handoff;handoff.hidden=true;
   }
   function reveal(line,then,pace=66){
     clearTimeout(typing);
     const chars=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter('zh-Hant',{granularity:'grapheme'}).segment(line),x=>x.segment):Array.from(line);
     reader.textContent=line;msg.textContent='';cue.textContent='點一下顯示整句';
     let cursor=0;
     finishLine=()=>{clearTimeout(typing);finishLine=null;msg.textContent=line;then();};
     const step=()=>{msg.textContent+=chars[cursor++];if(cursor>=chars.length)finishLine();else typing=setTimeout(step,/[。，！？、]/.test(chars[cursor-1])?110:pace);};
     if(chars.length)step();else finishLine();
   }
   const portrait=id=>{const img=document.createElement('img');img.alt=scene.characters[id].name;img.src=scene.characters[id].image;return img;};
   function go(id){
     if(id===nextStart){api.complete();return;}
     node=id;render();api.panel.focus({preventScroll:true});
   }
   function tap(){
     if(finishLine){finishLine();return;}
     if(dismiss){dismiss();return;}
     const n=scene.nodes[node];
     if(n.choices)return;
     if(n.next)go(n.next);else if(scene.chapters)api.complete();else api.hide();
   }
   function render(){
     const n=scene.nodes[node],speaker=n.speaker??scene.lead;
     api.backdrop(n.background??scene.background);name.textContent=scene.characters[speaker].name;
     cast.replaceChildren(...(n.cast??[speaker]).map(portrait));
     choices.replaceChildren();choices.hidden=true;reread.hidden=true;
     for(const c of n.choices??[]){
       const b=document.createElement('button');b.type='button';b.textContent=c.label;
       b.onclick=e=>{
         e.stopPropagation();
         if(scene.affection&&c.affectionDelta!==undefined&&!shared.applied.has(node)){
           shared.applied.add(node);shared.affinity=Math.max(0,Math.min(100,shared.affinity+10*c.affectionDelta));shared.update();
         }
         go(c.to);
       };
       choices.append(b);
     }
     reveal(n.text,()=>{
       choices.hidden=!n.choices;reread.hidden=!!(scene.chapters||n.choices||n.next);
       cue.textContent=n.choices?'請選擇':n.next&&n.next!==nextStart?'▼ 點一下繼續':nextStart?'▼ 本段結束，點一下返回':'▼ 點一下收起';
       if(n.choices&&document.activeElement===api.panel)choices.firstElementChild?.focus({preventScroll:true});
     });
   }
   const listeners=new AbortController();
   api.panel.addEventListener('click',e=>{
     if(!e.target.closest('header,.karin-choices,button')&&!getSelection()?.toString())tap();
   },{signal:listeners.signal});
   api.panel.addEventListener('keydown',e=>{
     if(e.target===api.panel&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(!e.repeat)tap();}
   },{signal:listeners.signal});
   reread.onclick=()=>go(chapter.start);handoff.onclick=()=>dismiss?.();
   return {
     resume:render,suspend,destroy(){suspend();listeners.abort();},
     interrupt(done){
       if(dismiss)return;
       dismiss=done;api.panel.dataset.handoff='true';
       name.textContent=scene.characters[scene.lead].name;cast.replaceChildren(portrait(scene.lead));
       reread.hidden=true;choices.hidden=true;handoff.hidden=false;
       reveal(scene.interrupt??'戰役那邊有變化。先回去看看吧，我在這裡等你。',()=>{cue.textContent='';interruptTimer=setTimeout(done,1350);},44);
       handoff.focus({preventScroll:true});
     }
   };
 }
 function sync(){
   if(scene!==campaignFieldOptions.interlude){
     scene=campaignFieldOptions.interlude;
     document.body.toggleAttribute('data-interlude',!!scene);
     document.body.toggleAttribute('data-interlude-affection',!!scene?.affection);
     if(!scene){host.configure(null);return;}
     const current=scene, chapters=scene.chapters??[{title:scene.title,start:scene.start,delay:scene.unlockAfter??0}];
     const shared={affinity:50,applied:new Set(),update:()=>{}};
     const lead=scene.characters[scene.lead], meta={title:scene.title,background:scene.background,portrait:lead.image};
     host.configure(meta,chapters.map((c,i)=>({
       title:c.title,delay:c.delay,notify:!!current.chapters||!!c.delay,
       waitLabel:i?'等待下一段：'+c.title:'戰役開始後開放：'+c.title,
       mount:(surface,api)=>mountAvg(current,c,chapters[i+1]?.start,shared,surface,api)
     })));
     if(scene.affection){
       const meters=[host.caption,host.header].map(el=>{
         el.innerHTML='<span class="karin-affection">好感 <meter min="0" max="100" value="50" aria-label="夏凜好感度"></meter></span>';
         return el.querySelector('meter');
       });
       shared.update=()=>{for(const m of meters){m.value=shared.affinity;m.setAttribute('aria-valuetext',shared.affinity+' / 100');}};
       shared.update();
     }
   }
   host.refresh();
 }
 const observer=new MutationObserver(sync);
 for(const selector of ['#start-card','#sheet'])observer.observe(document.querySelector(selector),{attributes:true,attributeFilter:['hidden']});
 addEventListener('battle-interlude-ready',()=>{scene=null;sync();});
 addEventListener('battle-interlude-pause',()=>host.interrupt());
 addEventListener('dispatch-battle-finished',()=>host.end());
 sync();
})();
