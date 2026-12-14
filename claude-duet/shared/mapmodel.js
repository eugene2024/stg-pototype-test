// ===========================================================================
// Battlefield map model: a grid of terrain cells plus a few named objects. Pure data + functions
// (no DOM), so the editor, the tests and later the game can all use it.
//
// File format (JSON, "dispatch-map" v1):
//   { format:'dispatch-map', version:1, name, cols, rows, cell:20, style:'basic',
//     terrain:[ 'row string per row, one char per cell' ],     // see TERRAINS[].ch
//     objects:[ {id, type:'base0'|'base1'|'place', x, y, name} ] }   // x,y = cell column/row
// World units: one cell is `cell` units wide (default 20), so a 45x31 map is the 900x620 field of the game.
// ===========================================================================
(function (root) {
'use strict';

// speed = movement multiplier (0 = impassable), sight = false if it blocks line of sight. Values are
// placeholders for the game to tune; they travel with the map data so styles never change gameplay.
const TERRAINS = [
  { id: 'plain',   ch: '.', label: '平原', speed: 1.0, sight: true },
  { id: 'road',    ch: '=', label: '道路', speed: 1.3, sight: true },
  { id: 'forest',  ch: 'f', label: '森林', speed: 0.6, sight: false },
  { id: 'hill',    ch: '^', label: '山地', speed: 0.7, sight: true },
  { id: 'water',   ch: '~', label: '水域', speed: 0,   sight: true },
  { id: 'village', ch: 'v', label: '村落', speed: 0.9, sight: false }
];
const BY_CH = Object.fromEntries(TERRAINS.map(t => [t.ch, t]));
const BY_ID = Object.fromEntries(TERRAINS.map(t => [t.id, t]));
const OBJECT_TYPES = [
  { id: 'base0', label: '我軍本陣', unique: true },
  { id: 'base1', label: '敵軍本陣', unique: true },
  { id: 'place', label: '地標' }
];
const LIMITS = { min: 8, max: 120 };
const SIZE_PRESETS = [
  { id: 'small', label: '小（30×20）', cols: 30, rows: 20 },
  { id: 'medium', label: '中（45×31，原版戰場）', cols: 45, rows: 31 },
  { id: 'large', label: '大（70×48）', cols: 70, rows: 48 },
  { id: 'huge', label: '特大（100×70）', cols: 100, rows: 70 }
];

const clone = o => JSON.parse(JSON.stringify(o));
const clampN = (v, a, b) => Math.max(a, Math.min(b, v));

function newMap(cols = 45, rows = 31, name = '新地圖') {
  cols = clampN(Math.round(cols), LIMITS.min, LIMITS.max); rows = clampN(Math.round(rows), LIMITS.min, LIMITS.max);
  return { format: 'dispatch-map', version: 1, name, cols, rows, cell: 20, style: 'basic',
    terrain: Array.from({ length: rows }, () => '.'.repeat(cols)), objects: [] };
}
const inside = (m, x, y) => x >= 0 && y >= 0 && x < m.cols && y < m.rows;
const terrainAt = (m, x, y) => inside(m, x, y) ? (BY_CH[m.terrain[y][x]] || TERRAINS[0]) : null;
function setCell(m, x, y, id) {
  if (!inside(m, x, y)) return false;
  const ch = BY_ID[id].ch;
  if (m.terrain[y][x] === ch) return false;
  m.terrain[y] = m.terrain[y].slice(0, x) + ch + m.terrain[y].slice(x + 1);
  return true;
}
// a square brush of `size` cells centred on (cx,cy); returns the number of cells changed
function paint(m, cx, cy, size, id) {
  const r0 = Math.floor((size - 1) / 2), r1 = Math.floor(size / 2); let n = 0;
  for (let y = cy - r0; y <= cy + r1; y++) for (let x = cx - r0; x <= cx + r1; x++) if (setCell(m, x, y, id)) n++;
  return n;
}
function fillRect(m, x0, y0, x1, y1, id) {
  let n = 0;
  for (let y = Math.max(0, Math.min(y0, y1)); y <= Math.min(m.rows - 1, Math.max(y0, y1)); y++)
    for (let x = Math.max(0, Math.min(x0, x1)); x <= Math.min(m.cols - 1, Math.max(x0, x1)); x++) if (setCell(m, x, y, id)) n++;
  return n;
}
function floodFill(m, x, y, id) {
  if (!inside(m, x, y)) return 0;
  const from = m.terrain[y][x], to = BY_ID[id].ch;
  if (from === to) return 0;
  const stack = [[x, y]]; let n = 0;
  while (stack.length) {
    const [cx, cy] = stack.pop();
    if (!inside(m, cx, cy) || m.terrain[cy][cx] !== from) continue;
    setCell(m, cx, cy, id); n++;
    stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
  }
  return n;
}
// A straight line of cells (Bresenham), for roads and rivers.
function line(m, x0, y0, x1, y1, size, id) {
  let n = 0, dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
  for (;;) {
    n += paint(m, x0, y0, size, id);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
  return n;
}
// Change the size; anchor is where the old map stays: 'nw' | 'n' | 'ne' | 'w' | 'c' | 'e' | 'sw' | 's' | 'se'.
function resize(m, cols, rows, anchor = 'nw') {
  cols = clampN(Math.round(cols), LIMITS.min, LIMITS.max); rows = clampN(Math.round(rows), LIMITS.min, LIMITS.max);
  const ax = /w/.test(anchor) ? 0 : /e/.test(anchor) ? 1 : .5, ay = /n/.test(anchor) ? 0 : /s/.test(anchor) ? 1 : .5;
  const dx = Math.round((cols - m.cols) * ax), dy = Math.round((rows - m.rows) * ay), out = newMap(cols, rows, m.name);
  Object.assign(out, { style: m.style, cell: m.cell });
  for (let y = 0; y < rows; y++) { const sy = y - dy; if (sy < 0 || sy >= m.rows) continue;
    let row = ''; for (let x = 0; x < cols; x++) { const sx = x - dx; row += sx >= 0 && sx < m.cols ? m.terrain[sy][sx] : '.'; } out.terrain[y] = row; }
  if(m.scenario){out.scenario=clone(m.scenario);out.scenario.units=out.scenario.units.map(u=>({...u,x:u.x+dx,y:u.y+dy}));}
  out.objects = m.objects.map(o => ({ ...o, x: o.x + dx, y: o.y + dy })).filter(o => inside(out, o.x, o.y));
  return out;
}
function uniqueId(m, base) { const ids = new Set(m.objects.map(o => o.id)); let id = base, n = 2; while (ids.has(id)) id = base + n++; return id; }
// Place an object. Bases are unique per side: placing again moves the existing one.
function placeObject(m, type, x, y, name) {
  if (!inside(m, x, y)) return null;
  const def = OBJECT_TYPES.find(t => t.id === type); if (!def) return null;
  let o = def.unique ? m.objects.find(o => o.type === type) : null;
  if (o) { o.x = x; o.y = y; return o; }
  o = { id: uniqueId(m, type === 'place' ? 'place' : type), type, x, y, name: name || (type === 'place' ? '地標' : def.label) };
  m.objects.push(o); return o;
}
const objectAt = (m, x, y) => m.objects.find(o => o.x === x && o.y === y) || null;
const toWorld = (m, o) => ({ x: (o.x + .5) * m.cell, y: (o.y + .5) * m.cell });

// 4-neighbour reachability over passable cells
function connected(m, a, b) {
  if (!a || !b) return false;
  const ok = (x, y) => inside(m, x, y) && terrainAt(m, x, y).speed > 0;
  if (!ok(a.x, a.y) || !ok(b.x, b.y)) return false;
  const seen = new Set([a.y * m.cols + a.x]), q = [[a.x, a.y]];
  while (q.length) {
    const [x, y] = q.pop();
    if (x === b.x && y === b.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = ny * m.cols + nx;
      if (ok(nx, ny) && !seen.has(k)) { seen.add(k); q.push([nx, ny]); }
    }
  }
  return false;
}
function validate(m) {
  const out = [], add = (level, msg, obj) => out.push({ level, msg, obj });
  if (!m || m.format !== 'dispatch-map') { add('error', '不是 dispatch-map 格式'); return out; }
  if (m.terrain.length !== m.rows || m.terrain.some(r => r.length !== m.cols)) add('error', '地形資料與 cols×rows 不符');
  if (m.terrain.some(r => /[^.=f^~v]/.test(r))) add('error', '地形含有未知字元');
  const b0 = m.objects.find(o => o.type === 'base0'), b1 = m.objects.find(o => o.type === 'base1');
  if(b0&&b1&&b0.x===b1.x&&b0.y===b1.y)add('error','兩個本陣不可在同一格');
  for(const type of ['base0','base1'])if(m.objects.filter(o=>o.type===type).length>1)add('error','每方只能有一個本陣');
  if (!b0) add('error', '缺少「我軍本陣」'); if (!b1) add('error', '缺少「敵軍本陣」');
  for (const o of m.objects) {
    if (!inside(m, o.x, o.y)) { add('error', '「' + o.name + '」超出地圖', o.id); continue; }
    if (terrainAt(m, o.x, o.y).speed === 0) add('warn', '「' + o.name + '」放在無法通行的地形上', o.id);
    if (o.type === 'place' && !String(o.name || '').trim()) add('warn', '有地標沒有名字', o.id);
  }
  const names = Object.create(null); for (const o of m.objects) if (o.type === 'place' && o.name) (names[o.name] = names[o.name] || []).push(o);
  for (const [n, list] of Object.entries(names)) if (list.length > 1) add('warn', '地標名稱重複：「' + n + '」', list[1].id);
  if (b0 && b1 && !connected(m, b0, b1)) add('error', '兩個本陣之間沒有可通行的路徑（被水域擋住）');
  const scenario = typeof module !== 'undefined' && module.exports ? require('./scenario.js') : root.SCENARIO;
  if (scenario) out.push(...scenario.validate(m));
  return out;
}
function fromJSON(data) {
  const m = typeof data === 'string' ? JSON.parse(data) : data;
  if (!m || m.format !== 'dispatch-map' || !Array.isArray(m.terrain)) throw new Error('不是 dispatch-map 檔案');
  if(!m.terrain.length||m.terrain.some(r=>typeof r!=='string'))throw new Error('地形列須為字串');
  if(m.version!==undefined&&m.version!==1)throw new Error('不支援的地圖版本');
  const out = clone(m);
  out.cols = out.cols || out.terrain[0].length; out.rows = out.rows || out.terrain.length; out.cell = out.cell || 20; out.style = out.style || 'basic';
  if(!Number.isInteger(out.cols)||!Number.isInteger(out.rows)||out.cols<LIMITS.min||out.cols>LIMITS.max||out.rows<LIMITS.min||out.rows>LIMITS.max||out.terrain.length!==out.rows||out.terrain.some(r=>r.length!==out.cols||/[^.=f^~v]/.test(r)))throw new Error('地形尺寸或字元不正確');
  if(!Number.isFinite(out.cell)||out.cell<=0||out.cell>200)throw new Error('cell 必須介於 1–200');
  if(out.objects&&!Array.isArray(out.objects))throw new Error('objects 須為陣列');
  out.objects = out.objects || [];
  const ids=new Set();for(const o of out.objects){if(!o||typeof o.id!=='string'||!o.id||['__proto__','constructor','prototype'].includes(o.id)||ids.has(o.id)||!OBJECT_TYPES.some(t=>t.id===o.type)||!Number.isInteger(o.x)||!Number.isInteger(o.y))throw new Error('物件格式或編號不正確');ids.add(o.id);}
  out.name = out.name || '未命名';
  return out;
}
const toJSON = m => JSON.stringify(m, null, 1).replace(/\n\s+("[^"\n]*",?)(?=\n)/g, '\n  $1');   // terrain rows stay one per line

// The game's original 900x620 battlefield, recreated on a 45x31 grid: two road arcs between the
// bases, a forest in the north, a village in the middle.
function sampleMap() {
  const m = newMap(45, 31, '範例戰場');
  const rd = (pts) => { for (let i = 0; i < pts.length - 1; i++) line(m, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], 1, 'road'); };
  rd([[4, 15], [15, 8], [30, 8], [41, 15]]); rd([[4, 15], [15, 23], [30, 23], [41, 15]]);
  for (let y = 0; y < 31; y++) for (let x = 0; x < 45; x++) {
    const fx = (x - 22.5) / 5.5, fy = (y - 8) / 4.2;
    if (fx * fx + fy * fy <= 1 && terrainAt(m, x, y).id === 'plain') setCell(m, x, y, 'forest');
  }
  fillRect(m, 20, 17, 24, 20, 'village');
  placeObject(m, 'base0', 4, 15, '我軍本陣'); placeObject(m, 'base1', 41, 15, '敵軍本陣');
  placeObject(m, 'place', 22, 18, '村莊'); placeObject(m, 'place', 22, 8, '北側樹林');
  placeObject(m, 'place', 15, 8, '北側道路西交界點'); placeObject(m, 'place', 15, 23, '南側道路西交界點');
  return m;
}

const api = { TERRAINS, BY_CH, BY_ID, OBJECT_TYPES, LIMITS, SIZE_PRESETS, newMap, clone, inside, terrainAt, setCell, paint, fillRect, floodFill, line, resize, placeObject, objectAt, toWorld, connected, validate, fromJSON, toJSON, sampleMap, uniqueId };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.MAP = Object.assign(root.MAP || {}, api);
})(typeof self !== 'undefined' ? self : this);
