'use strict';
const $=s=>document.querySelector(s);
let campaign,avgPlayer=null,gameFrame=null,lastResult=null,epoch=0,readyTimer=null;
function validateBundle(config){
 const errors=CampaignModel.validate(config);
 if(errors.length)return errors;
 for(const [id,story] of Object.entries(config.stories)){
  try{for(const e of AVG.validate(story).filter(e=>e.level==='error'))errors.push(id+'：'+e.msg);
   for(const scene of Object.values(story.scenes||{}))for(const step of scene.steps||[])if(step.t==='battle')errors.push(id+'：請以流程 battle 章節銜接遊戲，不在故事中放 battle 步驟');
  }catch(e){errors.push(id+'：'+e.message);}
 }
 return errors;
}
function showError(message){$('#error').textContent=message;$('#error').hidden=false;$('#dismiss-error').hidden=false;}
function cleanup(){clearTimeout(readyTimer);if(avgPlayer){avgPlayer.destroy();avgPlayer=null;}if(gameFrame){gameFrame.remove();gameFrame=null;}$('#content').replaceChildren();$('#skip').hidden=true;$('#replay-dialog').close();}
function openCampaign(config){const errors=validateBundle(config);if(errors.length){showError(errors.join('\n'));return false;}cleanup();epoch++;campaign=new CampaignModel.Campaign(config);if(config.theme)document.body.dataset.campaignTheme=config.theme;else delete document.body.dataset.campaignTheme;$('#error').hidden=true;$('#dismiss-error').hidden=true;$('#title').textContent=campaign.config.title;document.title=campaign.config.title;$('#export').hidden=false;$('#restart').hidden=false;$('#scenarios').hidden=false;lastResult=null;renderStage();return true;}
function renderStage(){
 cleanup();const stage=campaign.stage,currentEpoch=++epoch;$('#stage-name').textContent=stage.id;
 $('#skip').hidden=true;$('#replay-dialog').close();
 if(stage.type==='story'){
  $('#phase').textContent='劇情';document.body.dataset.phase='story';
  avgPlayer=AVG.mount($('#content'),campaign.config.stories[stage.story],{integrated:true,flags:campaign.flags,saveKey:'campaign-story-'+stage.id,
   onEnd:(event,core)=>queueMicrotask(()=>{if(currentEpoch!==epoch)return;campaign.completeStory(core.flags);renderStage();})});
 }else if(stage.type==='battle'){
  document.body.dataset.phase='battle';$('#phase').textContent='戰場準備中';
  const map=campaign.battlefield();
  lastResult=null;
  const frame=document.createElement('iframe');
  gameFrame=frame;
  frame.id='battle-frame';
  frame.title='戰場：'+map.name;
  frame.style.visibility='hidden';
  frame.src='../claude-duet/battle/index.html';
  readyTimer=setTimeout(()=>{if(currentEpoch===epoch)showError('戰場載入逾時，請重新開始。');},15000);
  frame.addEventListener('load',()=>{
   if(currentEpoch!==epoch)return;
   clearTimeout(readyTimer);
   try {
    const battle=frame.contentWindow;
    battle.addEventListener('dispatch-battle-finished',({detail})=>{
     if(currentEpoch!==epoch||lastResult)return;
     lastResult=detail;
     $('#phase').textContent='戰鬥結束';
     document.body.dataset.phase='battle-ended';
     $('#replay-result').textContent=detail.message;
     $('#replay-dialog').showModal();
    });
    battle.addEventListener('dispatch-battle-replay-complete',()=>{if(currentEpoch===epoch)continueStory();});
    const fieldOptions={...stage.fieldOptions};
    const scene=campaign.config.interludes?.scenes[stage.id];
    if(scene){
     const url=p=>new URL(p,document.baseURI).href;
     fieldOptions.interlude={...scene,background:url(scene.background),
      characters:Object.fromEntries(Object.entries(scene.characters).map(([id,c])=>[id,{...c,image:url(c.image)}])),
      nodes:Object.fromEntries(Object.entries(scene.nodes).map(([id,n])=>[id,n.background?{...n,background:url(n.background)}:n]))};
    }
    for(const key of ['portrait','mapArt','mapSprites','moveHand'])if(fieldOptions[key])fieldOptions[key]=new URL(fieldOptions[key],document.baseURI).href;
    battle.DispatchBattle.start(map,fieldOptions);
    frame.style.visibility='';
    $('#phase').textContent='戰鬥';
   }catch(error){showError('戰場載入失敗：'+error.message);}
  },{once:true});
  $('#content').append(frame);

 }else{
  campaign.finished=true;document.body.dataset.phase='end';$('#phase').textContent='流程完成';
  const box=document.createElement('section');box.className='finish';const heading=document.createElement('h1');heading.textContent=stage.text||'故事告一段落';
  const text=document.createElement('p');text.textContent='你已完成這段故事、會戰與戰場重現。可重新開始，或載入另一份流程設定。';
  const button=document.createElement('button');button.textContent='重新體驗';button.onclick=()=>openCampaign(campaign.config);box.append(heading,text,button);$('#content').append(box);
 }
}
$('#replay-dialog').addEventListener('cancel',e=>e.preventDefault());
$('#start-replay').onclick=()=>{
 if(!gameFrame||!lastResult)return;
 gameFrame.contentWindow.DispatchBattle.startReplay();
 $('#replay-dialog').close();
 $('#phase').textContent='戰場重現';
 document.body.dataset.phase='replay';
 $('#skip').hidden=false;
};
function continueStory(){
 if(!lastResult||document.body.dataset.phase!=='replay')return;
 campaign.completeBattle(lastResult);
 renderStage();
}
$('#skip').onclick=continueStory;
$('#restart').onclick=()=>{if(campaign&&confirm('重新開始目前的整段流程？戰鬥進度將清除。'))openCampaign(campaign.config);};
$('#load').onchange=async event=>{const file=event.target.files[0];event.target.value='';if(!file)return;try{openCampaign(JSON.parse(await file.text()));}catch(e){showError('設定檔載入失敗：'+e.message);}};
$('#export').onclick=()=>{if(!campaign)return;const url=URL.createObjectURL(new Blob([JSON.stringify(campaign.config,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='campaign.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
$('#dismiss-error').onclick=()=>{$('#error').hidden=true;$('#dismiss-error').hidden=true;};
$('.file-button').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('#load').click();}});
window.CampaignApp={openCampaign,validateBundle,get state(){return campaign;},get player(){return avgPlayer;}};
async function readJSON(url) {
 const response=await fetch(url);
 if(!response.ok)throw Error(url+'：HTTP '+response.status);
 return response.json();
}

let catalog;
async function showScenarios() {
 cleanup();
 campaign=null;
 delete document.body.dataset.campaignTheme;
 const menuEpoch=++epoch;
 document.body.dataset.phase='select';
 document.title='戰役試玩';
 $('#title').textContent='戰役試玩';
 $('#phase').textContent='選擇劇本';
 $('#stage-name').textContent='';
 $('#error').hidden=true;
 $('#dismiss-error').hidden=true;
 for(const selector of ['#export','#restart','#scenarios'])$(selector).hidden=true;

 const menu=document.createElement('section');
 menu.className='scenario-menu';
 const heading=document.createElement('h1');
 heading.tabIndex=-1;
 heading.textContent='選擇戰役劇本';
 const previewLabel=document.createElement('span');
 previewLabel.className='scenario-preview-label';
 previewLabel.textContent='（功能開發測試用）';
 heading.append(' ',previewLabel);
 const list=document.createElement('div');
 list.className='scenario-list';
 menu.append(heading,list);
 $('#content').append(menu);
 heading.focus();
 try {
  catalog??=await readJSON(new URL('catalog.json', location.href));
  if(menuEpoch!==epoch)return;
  for(const item of catalog){
   const card=document.createElement('button');
   card.className='scenario-card';
   card.type='button';
   for(const [tag,value] of [['strong',item.title],['small',item.subtitle],['span',item.summary]]){
    const text=document.createElement(tag);
    text.textContent=value;
    card.append(text);
   }
   card.onclick=()=>loadScenario(item,list,menuEpoch,card);
   list.append(card);
  }
 }catch(error){if(menuEpoch===epoch)showError('劇本目錄載入失敗：'+error.message);}
}

async function loadScenario(item,list,menuEpoch,selected) {
 const cards=list.querySelectorAll('button');
 cards.forEach(card=>{card.disabled=true;});
 $('#phase').textContent='讀取劇本';
 try {
  const [config,maps,interludes]=await Promise.all([
   readJSON(item.config),
   Promise.all(Object.entries(item.battlefields).map(async ([id,url])=>[id,await readJSON(url)])),
   item.interludes ? readJSON(item.interludes) : undefined
  ]);
  if(menuEpoch!==epoch)return;
  config.battlefields={...config.battlefields,...Object.fromEntries(maps)};
  if(interludes!==undefined)config.interludes=interludes;
  openCampaign(config);
 }catch(error){if(menuEpoch===epoch)showError('劇本載入失敗：'+error.message);}
 finally{
  if(menuEpoch===epoch){
   $('#phase').textContent='選擇劇本';
   cards.forEach(card=>{card.disabled=false;});
   selected.focus();
  }
 }
}

$('#scenarios').onclick=()=>{
 if(confirm('回到劇本選單？目前進度將清除。'))showScenarios();
};
showScenarios();
