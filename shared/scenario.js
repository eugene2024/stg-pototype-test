// Versioned scenario rules and grid routing, shared by map editor and index6. No DOM.
(function(root){'use strict';
const TYPES={eliminate_all:'殲滅全部部隊',eliminate_unit:'殲滅指定部隊',capture:'奪取據點',protect:'保護據點',delay:'拖住敵軍／存活至時限',strength_at_most:'剩餘兵力降至上限'};
const speeds={'.':1,'=':1.3,f:.6,'^':.7,'~':0,v:.9};
const copy=x=>JSON.parse(JSON.stringify(x));
function defaults(m){const b=s=>m.objects.find(o=>o.type==='base'+s)||{x:s?m.cols-2:1,y:Math.floor(m.rows/2)};
return {version:1,timeLimit:2700,timeout:'draw',victoryMode:'any',defeatMode:'any',units:[0,1].flatMap(side=>[0,1].map(i=>({id:(side?'e':'p')+(i+1),side,n:500,x:b(side).x,y:Math.max(0,Math.min(m.rows-1,b(side).y+i))}))),victory:[{type:'capture',side:0,target:b(1).id||'base1',seconds:35}],defeat:[{type:'capture',side:1,target:b(0).id||'base0',seconds:35},{type:'eliminate_all',side:0}]};}
function validate(m){const a=[],s=m.scenario;if(!s)return a;const err=msg=>a.push({level:'error',msg:'戰場設定：'+msg});
if(s.version!==1)err('不支援的版本');
for(const object of m.objects){
  const radius=object.captureRadius;
  if(radius!==undefined&&(!Number.isFinite(radius)||radius<=0||radius>900))err(object.id+' 的據點判定半徑須大於 0 且不超過 900');
}
if(!Number.isFinite(s.timeLimit)||s.timeLimit<1||s.timeLimit>86400)err('時限須為 1–86400 秒');
if(!['win','lose','draw'].includes(s.timeout))err('超時結果不正確');
if(!Array.isArray(s.units)||s.units.length<2||s.units.length>40){err('雙方合計須有 2–40 隊');return a;}
const ids=new Set();for(const u of s.units){if(!u||typeof u!=='object'){err('部隊項目不正確');continue;}if(![0,1].includes(u.side)||typeof u.id!=='string'||!new RegExp('^'+(u.side?'e':'p')+'[1-9][0-9]*$').test(u.id)||ids.has(u.id))err('部隊編號重複或格式不符');ids.add(u.id);
if(u.name!==undefined&&(typeof u.name!=='string'||!u.name.trim()||u.name.length>40))err(u.id+' 名稱須為 1–40 字元');
if(!Number.isInteger(u.n)||u.n<1||u.n>100000)err(u.id+' 兵力須為 1–100000 整數');
if(!Number.isInteger(u.x)||!Number.isInteger(u.y)||u.x<0||u.y<0||u.x>=m.cols||u.y>=m.rows)err(u.id+' 部署超出地圖');else if(!speeds[m.terrain[u.y]?.[u.x]])err(u.id+' 部署在水域或未知地形');}
for(const side of [0,1])if(!s.units.some(u=>u&&u.side===side))err('雙方至少各一隊');
for(const group of ['victory','defeat']){if(!['any','all'].includes(s[group+'Mode']))err('條件組合須為 any 或 all');const rules=s[group];if(!Array.isArray(rules)||!rules.length){err('勝敗條件不可為空');continue;}
for(const r of rules){if(!r||typeof r!=='object'){err('任務項目不正確');continue;}if(!Object.hasOwn(TYPES,r.type)||![0,1].includes(r.side)){err('未知任務或陣營');continue;}
if(r.type==='strength_at_most'&&(!Number.isFinite(r.ratio)||r.ratio<=0||r.ratio>=1))err('剩餘兵力比例須大於 0 且小於 1');
if(r.type==='eliminate_unit'&&!s.units.some(u=>u&&u.id===r.target&&u.side===r.side))err('指定部隊不存在或陣營不符：'+r.target);
if(['capture','protect'].includes(r.type)){const obj=m.objects.find(o=>o.id===r.target);if(!obj)err('指定據點不存在：'+r.target);else if(!speeds[m.terrain[obj.y]?.[obj.x]])err('指定據點位於不可通行地形：'+r.target);}
if(['capture','protect','delay'].includes(r.type)&&(!Number.isFinite(r.seconds)||r.seconds<=0||r.seconds>s.timeLimit))err('任務秒數須大於零且不超過時限');}}
return a;}
function captureRadius(object){return object.captureRadius??55;}
function world(m,p){return{x:(p.x+.5)*900/m.cols,y:(p.y+.5)*620/m.rows};}
function cell(m,p){return{x:Math.max(0,Math.min(m.cols-1,Math.floor(p.x*m.cols/900))),y:Math.max(0,Math.min(m.rows-1,Math.floor(p.y*m.rows/620)))};}
function speed(m,p){if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.x<0||p.y<0||p.x>=900||p.y>=620)return 0;const q=cell(m,p);return speeds[m.terrain[q.y]?.[q.x]]||0;}
// Check each cell intersected by a straight segment, including the sides of corner crossings.
function directPassable(m, start, end) {
  if (!speed(m, start) || !speed(m, end)) return false;
  const from = cell(m, start), to = cell(m, end);
  const w = 900 / m.cols, h = 620 / m.rows;
  const dx = end.x - start.x, dy = end.y - start.y;
  const sx = Math.sign(dx), sy = Math.sign(dy);
  let {x, y} = from;
  const passable = (col,row) => !!speeds[m.terrain[row]?.[col]];
  while (x !== to.x || y !== to.y) {
    const tx = x === to.x ? Infinity : ((x + (sx > 0 ? 1 : 0)) * w - start.x) / dx;
    const ty = y === to.y ? Infinity : ((y + (sy > 0 ? 1 : 0)) * h - start.y) / dy;
    if (Math.abs(tx - ty) < 1e-9) {
      if (!passable(x + sx,y) || !passable(x,y + sy)) return false;
      x += sx; y += sy;
    } else if (tx < ty) x += sx;
    else y += sy;
    if (!passable(x,y)) return false;
  }
  return true;
}
function route(m,start,end){const a=cell(m,start),b=cell(m,end),key=p=>p.y*m.cols+p.x,first=key(a),last=key(b),count=m.cols*m.rows;
if(!speed(m,start)||!speed(m,end))return null;
if(first===last)return[{...end}];
// Dijkstra with a binary heap; roads cost less, water is never entered.
const costs=new Float64Array(count).fill(Infinity),prev=new Int32Array(count).fill(-1),heap=[];
function push(k,d){let i=heap.length;heap.push([k,d]);while(i){let p=(i-1)>>1;if(heap[p][1]<=d)break;heap[i]=heap[p];i=p;}heap[i]=[k,d];}
function pop(){const top=heap[0],v=heap.pop();if(heap.length){let i=0;while(i*2+1<heap.length){let j=i*2+1;if(j+1<heap.length&&heap[j+1][1]<heap[j][1])j++;if(heap[j][1]>=v[1])break;heap[i]=heap[j];i=j;}heap[i]=v;}return top;}
costs[first]=0;push(first,0);
while(heap.length){const [k,d]=pop();if(d!==costs[k])continue;if(k===last)break;const x=k%m.cols,y=Math.floor(k/m.cols);
for(const [dx,dy] of [[-1,0],[1,0],[0,-1],[0,1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=m.cols||ny>=m.rows)continue;const sp=speeds[m.terrain[ny][nx]]||0;if(!sp)continue;const n=ny*m.cols+nx,nd=d+(dx?900/m.cols:620/m.rows)/sp;if(nd<costs[n]){costs[n]=nd;prev[n]=k;push(n,nd);}}}
if(!Number.isFinite(costs[last]))return null;const path=[];for(let k=last;k!==first;k=prev[k])path.push(world(m,{x:k%m.cols,y:Math.floor(k/m.cols)}));path.reverse();path.push({...end});return path;}
function evaluate(m,game,dt,state={}){const s=m.scenario,units=game.units.filter(u=>!u.scout),live=units.filter(u=>u.n>0&&!u.routing&&!u.escaped);
state.points??=Object.create(null);const needed=new Set([...s.victory,...s.defeat].filter(r=>['capture','protect'].includes(r.type)).map(r=>r.target));
for(const id of needed){const obj=m.objects.find(o=>o.id===id),p=world(m,obj),q=state.points[id]??={owner:obj.type==='base0'?0:obj.type==='base1'?1:null,progress:[0,0],captured:[0,0],lost:[false,false]};
const radius=captureRadius(obj);
const strength=[0,1].map(side=>live.filter(u=>u.side===side&&Math.hypot(u.x-p.x,u.y-p.y)<radius).reduce((t,u)=>t+u.n,0));
for(const side of [0,1]){q.progress[side]=strength[side]>0&&strength[side]>strength[1-side]?q.progress[side]+dt:0;
const limits=[...s.victory,...s.defeat].filter(r=>r.type==='capture'&&r.target===id&&r.side===side).map(r=>r.seconds);const threshold=limits.length?Math.min(...limits):35;
if(q.progress[side]>=threshold){q.owner=side;q.lost[1-side]=true;q.captured[side]=Math.max(q.captured[side],q.progress[side]);q.captured[1-side]=0;}}}
function done(r){if(r.type==='eliminate_all')return units.filter(u=>u.side===r.side).every(u=>u.n<=0);if(r.type==='eliminate_unit')return units.find(u=>u.id===r.target)?.n<=0;
if(r.type==='strength_at_most'){
  const initial=s.units.filter(u=>u.side===r.side).reduce((sum,u)=>sum+u.n,0);
  const remaining=units.filter(u=>u.side===r.side).reduce((sum,u)=>sum+Math.max(0,u.n),0);
  return initial>0&&remaining<=initial*r.ratio;
}
if(r.type==='capture')return state.points[r.target].owner===r.side&&state.points[r.target].captured[r.side]>=r.seconds;
if(r.type==='protect')return !state.points[r.target].lost[r.side]&&game.time>=r.seconds;
return game.time>=r.seconds&&units.some(u=>u.side===r.side&&u.n>0);}
// A protection mission fails as soon as the point is lost; simultaneous win/lose is a draw.
const protectedLost=s.victory.some(r=>r.type==='protect'&&state.points[r.target].lost[r.side]);
const combine=(rules,mode)=>mode==='all'?rules.every(done):rules.some(done);
const win=combine(s.victory,s.victoryMode),lose=protectedLost||combine(s.defeat,s.defeatMode);
if(win&&lose)return'draw';if(lose)return'lose';if(win)return'win';if(game.time>=s.timeLimit)return s.timeout;return null;}
function describe(m,r){if(r.type==='strength_at_most')return (r.side?'敵軍':'我軍')+'剩餘兵力 ≤ 開局 '+Number((r.ratio*100).toFixed(2))+'%';const target=m.objects.find(o=>o.id===r.target)?.name||r.target||'',side=r.side===0?'我軍':'敵軍';return TYPES[r.type]+'：'+side+(target?'／'+target:'')+(['capture','protect','delay'].includes(r.type)?'／'+r.seconds+' 秒':'');}
const api={TYPES,defaults,validate,world,cell,speed,directPassable,route,evaluate,copy,describe,captureRadius};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.SCENARIO=api;
})(typeof self!=='undefined'?self:this);
