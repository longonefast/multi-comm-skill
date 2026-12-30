// 锂电池供电 555 呼吸灯板：原理图构建（源数据 API）
// 每次 EDA 操作后均校验返回值 / 元件 ID / 坐标，失败即 throw
const ID = {
  projectId: '8972e89c0501c0a76e537ed7290cb87630346582cc32a562ada00a781db32ce5',
  schematicName: 'Schematic1',
  pageName: 'P1',
};
const LIB = '0819f05c4eef4c71ace90d822a990e87';
const REGION = { minX: 0, minY: 0, maxX: 1170, maxY: 825 };
const REG = { ...ID, region: REGION };

function must(r, tag) {
  if (!r || r.ok !== true) throw new Error(tag + ' 失败: ' + JSON.stringify(r));
  return r.value;
}
function mustId(r, tag) {
  const v = must(r, tag);
  if (!v || !v.primitiveId || typeof v.primitiveId !== 'string') {
    throw new Error(tag + ' 未返回有效 primitiveId: ' + JSON.stringify(r));
  }
  return v;
}
async function consistent() {
  const c = await eda.sch_Document.waitForAllDocsConsistent({ timeoutMs: 90000 });
  if (!c || c.ok !== true) throw new Error('文档一致性屏障失败: ' + JSON.stringify(c));
  return c;
}
async function elements() {
  return must(await eda.sch_Document.getElementsInRegion(REG), '区域元素查询');
}

// ---------- 0. 清理图页，保证可重复执行 ----------
for (let pass = 0; pass < 5; pass++) {
  const els = await elements();
  if (els.length === 0) break;
  for (const t of ['NetLabel', 'Wire', 'NetFlag', 'Component']) {
    for (const e of els.filter(x => x.type === t)) {
      if (t === 'NetLabel') await eda.sch_SourcePrimitiveAttribute.removeNetLabel({ ...ID, primitiveId: e.primitiveId });
      else if (t === 'Wire') await eda.sch_SourcePrimitiveWire.remove({ ...ID, primitiveId: e.primitiveId });
      else if (t === 'NetFlag') await eda.sch_SourcePrimitiveComponent.removeNetFlag({ ...ID, primitiveId: e.primitiveId });
      else await eda.sch_SourcePrimitiveComponent.remove({ ...ID, primitiveId: e.primitiveId, withWires: false });
    }
  }
  await consistent();
}
if ((await elements()).length !== 0) throw new Error('清理后图页仍非空');

// ---------- 1. 器件清单 ----------
const COMP = [
  // Type-C 充电与 TP4056
  { d: 'J1',  n: 'Type-C-16P',                    x: 150, y: 560 },
  { d: 'U1',  n: 'TP4056',                        x: 350, y: 560 },
  { d: 'R1',  n: 'RMC06035.1K5%N',               x: 80,  y: 590 }, // CC1 下拉 5.1k
  { d: 'R2',  n: 'RMC06035.1K5%N',               x: 80,  y: 530 }, // CC2 下拉 5.1k
  { d: 'R3',  n: 'RMC06035.1K5%N',               x: 250, y: 560 }, // PROG 5.1k -> 235mA
  { d: 'C1',  n: '10uF_C15415',                  x: 250, y: 700 }, // VBUS 10uF
  { d: 'C3',  n: 'CGA3E2X5R1E104K080AA',         x: 330, y: 700 }, // VBUS 100nF
  { d: 'C2',  n: '10uF_C15415',                  x: 470, y: 480 }, // VBAT 10uF
  { d: 'R4',  n: 'RT0603CRD071KL',               x: 620, y: 660 }, // CHRG LED 限流 1k
  { d: 'D1',  n: '红色LED',                       x: 540, y: 660 }, // 充电指示(红)
  { d: 'R5',  n: 'RT0603CRD071KL',               x: 620, y: 590 }, // STDBY LED 限流 1k
  { d: 'D2',  n: '绿色LED0603',                   x: 540, y: 600 }, // 充满指示(绿)
  { d: 'BT1', n: 'PH2.0-2P',                     x: 470, y: 400 }, // 单节锂电池接口
  // 555 无稳态 + 呼吸灯驱动
  { d: 'U2',  n: 'NE555',                        x: 800, y: 480 },
  { d: 'R6',  n: 'RT0603WRA0710KL',              x: 930, y: 620 }, // RA 10k
  { d: 'R7',  n: 'RT0603LRC07100KL',             x: 900, y: 560 }, // RB 100k
  { d: 'C4',  n: '10uF_C15415',                  x: 1000, y: 420 },// 定时电容 10uF
  { d: 'C5',  n: 'C1608X8R2A103K080AA',          x: 930, y: 400 }, // CONT 旁路 10nF
  { d: 'R8',  n: 'AC0603DR-0722KL',              x: 740, y: 350 }, // 基极电阻 22k
  { d: 'Q1',  n: 'MMBT3904',                     x: 850, y: 330 }, // LED 驱动 NPN
  { d: 'R9',  n: 'CH0603-330RJFW',               x: 990, y: 250 }, // 呼吸灯限流 330R
  { d: 'D3',  n: '红色LED',                       x: 900, y: 250 }, // 呼吸灯
];

// ---------- 2. 网络名规范：四大电源轨 + 功能信号 ----------
const NETS = {
  'J1:A5':'CC1', 'J1:B5':'CC2',
  'J1:B4A9':'VBUS', 'J1:A4B9':'VBUS',
  'J1:B1A12':'GND', 'J1:A1B12':'GND', 'J1:1':'GND', 'J1:2':'GND', 'J1:3':'GND', 'J1:4':'GND',
  'U1:4':'VBUS', 'U1:8':'VBUS', 'U1:3':'GND', 'U1:9':'GND', 'U1:1':'GND',
  'U1:2':'PROG', 'U1:5':'VBAT', 'U1:7':'CHRG_N', 'U1:6':'STDBY_N',
  'R1:2':'CC1', 'R1:1':'GND', 'R2:2':'CC2', 'R2:1':'GND', 'R3:2':'PROG', 'R3:1':'GND',
  'C1:2':'VBUS', 'C1:1':'GND', 'C3:1':'VBUS', 'C3:2':'GND', 'C2:2':'VBAT', 'C2:1':'GND',
  'R4:2':'VBUS', 'R4:1':'CHRG_A', 'D1:2':'CHRG_A', 'D1:1':'CHRG_N',
  'R5:2':'VBUS', 'R5:1':'STDBY_A', 'D2:2':'STDBY_A', 'D2:1':'STDBY_N',
  'BT1:1':'VBAT', 'BT1:2':'GND',
  'U2:8':'VBAT', 'U2:4':'VBAT', 'U2:1':'GND', 'U2:7':'DISCH',
  'U2:6':'TIMING', 'U2:2':'TIMING', 'U2:5':'CTRL',
  'R6:1':'VBAT', 'R6:2':'DISCH', 'R7:1':'DISCH', 'R7:2':'TIMING',
  'C4:2':'TIMING', 'C4:1':'GND', 'C5:1':'CTRL', 'C5:2':'GND',
  'R8:1':'TIMING', 'R8:2':'BASE',
  'Q1:1':'BASE', 'Q1:3':'LED_K', 'Q1:2':'GND',
  'R9:1':'LED_A', 'R9:2':'VBAT', 'D3:2':'LED_A', 'D3:1':'LED_K',
};

// ---------- 3. 放置器件，校验 ID / 位号 / 坐标 / 引脚几何 ----------
const pins = {};      // key: "位号:引脚号"
const allPins = [];   // 用于走线避让
const placed = [];
for (const c of COMP) {
  const r = await eda.sch_SourcePrimitiveComponent.add({
    ...ID, libraryUuid: LIB, name: c.n, x: c.x, y: c.y, designator: c.d, rotation: 0, mirror: false,
  });
  const v = mustId(r, '放置 ' + c.d);
  if (v.designator !== c.d) throw new Error('位号校验失败 ' + c.d + ': ' + JSON.stringify(v));
  const detail = must(await eda.sch_SourcePrimitiveComponent.get({ ...ID, primitiveId: v.primitiveId }), '回读 ' + c.d);
  if (detail.x !== c.x || detail.y !== c.y || detail.designator !== c.d) {
    throw new Error('坐标/位号回读不符 ' + c.d + ': ' + JSON.stringify({ x: detail.x, y: detail.y, designator: detail.designator }));
  }
  const geo = must(await eda.sch_SourcePin.getGeometry({ ...ID, primitiveId: v.primitiveId }), '引脚几何 ' + c.d);
  if (!Array.isArray(geo) || geo.length < 2) throw new Error('引脚几何数量异常 ' + c.d + ': ' + JSON.stringify(geo));
  for (const p of geo) {
    if (typeof p.x !== 'number' || typeof p.y !== 'number') throw new Error('引脚坐标无效 ' + c.d + ':' + p.pinNumber);
    const k = c.d + ':' + p.pinNumber;
    if (pins[k]) throw new Error('引脚键重复 ' + k);
    pins[k] = { ...p, designator: c.d, net: NETS[k] || null };
    allPins.push(pins[k]);
  }
  placed.push({ designator: c.d, primitiveId: v.primitiveId, x: detail.x, y: detail.y, pinCount: geo.length });
}
if (placed.length !== COMP.length) throw new Error('放置数量不符');

// 引脚坐标唯一性（防止不同网络被坐标重合短接）
const seen = {};
for (const p of allPins) {
  const k = p.x + ',' + p.y;
  if (seen[k]) throw new Error('不同引脚坐标重合: ' + seen[k] + ' / ' + p.designator + ':' + p.pinNumber + ' @' + k);
  seen[k] = p.designator + ':' + p.pinNumber;
}
// 网络表键必须都能找到引脚
for (const k of Object.keys(NETS)) if (!pins[k]) throw new Error('网络表引用了不存在的引脚: ' + k);

// ---------- 4. 显式标记未使用引脚 No-Connect ----------
const noConnect = [];
for (const p of allPins) {
  if (p.net) continue;
  const r = await eda.sch_SourcePin.setNoConnect({ ...ID, primitiveId: p.primitiveId || p.pinId.split('-')[0], pinId: p.pinId, noConnect: true });
  // pinId 形如 <primitiveId>-<n>，用位号查回 primitiveId 更可靠
  const v = must(r, 'No-Connect ' + p.designator + ':' + p.pinNumber);
  noConnect.push({ pin: p.designator + ':' + p.pinNumber, result: v });
}

// ---------- 5. 按网络生成真实导线（端点严格落在引脚连接点） ----------
const byNet = {};
for (const p of allPins) if (p.net) (byNet[p.net] = byNet[p.net] || []).push(p);
for (const [name, list] of Object.entries(byNet)) {
  if (list.length < 2) throw new Error('网络 ' + name + ' 只有 1 个引脚，属于悬空网络');
}

const DIR = { left: [-1, 0], right: [1, 0], top: [0, 1], bottom: [0, -1] };
function stub(p, d) {
  const v = DIR[p.side] || [1, 0];
  return { x: p.x + v[0] * d, y: p.y + v[1] * d };
}
function route(a, b, variant, d) {
  const A = stub(a, d), B = stub(b, d);
  const pts = [[a.x, a.y], [A.x, A.y]];
  if (variant === 0) { if (A.x !== B.x && A.y !== B.y) pts.push([B.x, A.y]); }
  else { if (A.x !== B.x && A.y !== B.y) pts.push([A.x, B.y]); }
  pts.push([B.x, B.y], [b.x, b.y]);
  const out = [];
  for (const p of pts) if (!out.length || out[out.length - 1][0] !== p[0] || out[out.length - 1][1] !== p[1]) out.push(p);
  return out;
}
function segsOf(pts) {
  const s = [];
  for (let i = 0; i + 1 < pts.length; i++) s.push([pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]]);
  return s;
}
function segValid(s) {
  const [x1, y1, x2, y2] = s;
  if (x1 !== x2 && y1 !== y2) return false;   // 禁止斜线
  if (x1 === x2 && y1 === y2) return false;   // 禁止零长
  return true;
}
function pinOnSeg(s, p, allow, net) {
  if (p.net === net) return false;            // 同网络引脚被导线经过，属于正常连接
  const [x1, y1, x2, y2] = s;
  if (x1 === x2) {
    if (p.x !== x1) return false;
    if (p.y < Math.min(y1, y2) || p.y > Math.max(y1, y2)) return false;
  } else {
    if (p.y !== y1) return false;
    if (p.x < Math.min(x1, x2) || p.x > Math.max(x1, x2)) return false;
  }
  const key = p.designator + ':' + p.pinNumber;
  if (allow.has(key)) return false;           // 本段允许触碰的引脚（两端）
  return true;
}
function overlap(s1, s2) {
  const [a1, b1, a2, b2] = s1, [c1, d1, c2, d2] = s2;
  if (a1 === a2 && c1 === c2 && a1 === c1) {  // 同为竖线
    const lo = Math.max(Math.min(b1, b2), Math.min(d1, d2)), hi = Math.min(Math.max(b1, b2), Math.max(d1, d2));
    return hi > lo;
  }
  if (b1 === b2 && d1 === d2 && b1 === d1) {  // 同为横线
    const lo = Math.max(Math.min(a1, a2), Math.min(c1, c2)), hi = Math.min(Math.max(a1, a2), Math.max(c1, c2));
    return hi > lo;
  }
  return false;
}
const created = [];  // {net, segs}
const pinYs = new Set(allPins.map(p => p.y));
const pinXs = new Set(allPins.map(p => p.x));
const channelYs = [], channelXs = [];
for (let y = 90; y <= 790; y += 10) if (!pinYs.has(y)) channelYs.push(y);
for (let x = 60; x <= 1110; x += 10) if (!pinXs.has(x)) channelXs.push(x);
const dedupe = arr => arr.filter((p, i) => i === 0 || arr[i - 1][0] !== p[0] || arr[i - 1][1] !== p[1]);
const pathLen = pts => pts.slice(1).reduce((s, p, i) => s + Math.abs(p[0] - pts[i][0]) + Math.abs(p[1] - pts[i][1]), 0);
function candidates(a, b) {
  const res = [];
  for (const d of [20, 30, 40, 60]) {
    const A = stub(a, d), B = stub(b, d);
    const head = [[a.x, a.y], [A.x, A.y]], tail = [[B.x, B.y], [b.x, b.y]];
    for (const v of [0, 1]) {
      const mid = (A.x !== B.x && A.y !== B.y) ? (v === 0 ? [[B.x, A.y]] : [[A.x, B.y]]) : [];
      res.push(dedupe([...head, ...mid, ...tail]));
    }
    for (const cy of channelYs) {
      if (cy === A.y || cy === B.y) continue;
      res.push(dedupe([...head, [A.x, cy], [B.x, cy], ...tail]));
    }
    for (const cx of channelXs) {
      if (cx === A.x || cx === B.x) continue;
      res.push(dedupe([...head, [cx, A.y], [cx, B.y], ...tail]));
    }
  }
  res.sort((p, q) => pathLen(p) - pathLen(q));
  return res;
}
function variantClean(pts, net, allow) {
  const segs = segsOf(pts);
  for (const s of segs) {
    if (!segValid(s)) return false;
    for (const p of allPins) if (pinOnSeg(s, p, allow, net)) return false;
    for (const c of created) if (c.net !== net) for (const t of c.segs) if (overlap(s, t)) return false;
  }
  return true;
}

const wireLog = [];
const netOrder = ['GND', 'VBUS', 'VBAT', 'TIMING', 'DISCH', 'CC1', 'CC2', 'PROG',
  'CHRG_N', 'CHRG_A', 'STDBY_N', 'STDBY_A', 'CTRL', 'BASE', 'LED_K', 'LED_A'];
if (netOrder.length !== Object.keys(byNet).length) throw new Error('网络数量与预期不符: ' + JSON.stringify(Object.keys(byNet)));
for (const name of netOrder) {
  const list = byNet[name].slice();
  // 最近邻链式排序，减少长线
  const chain = [list.shift()];
  while (list.length) {
    const cur = chain[chain.length - 1];
    let bi = 0, bd = Infinity;
    for (let i = 0; i < list.length; i++) {
      const dd = Math.abs(list[i].x - cur.x) + Math.abs(list[i].y - cur.y);
      if (dd < bd) { bd = dd; bi = i; }
    }
    chain.push(list.splice(bi, 1)[0]);
  }
  for (let i = 0; i + 1 < chain.length; i++) {
    const a = chain[i], b = chain[i + 1];
    const allow = new Set([a.designator + ':' + a.pinNumber, b.designator + ':' + b.pinNumber]);
    let chosen = null;
    for (const pts of candidates(a, b)) {
      if (variantClean(pts, name, allow)) { chosen = pts; break; }
    }
    if (!chosen) throw new Error('无法为 ' + name + ' 找到无冲突走线: ' + a.designator + ':' + a.pinNumber + ' -> ' + b.designator + ':' + b.pinNumber);
    const segs = segsOf(chosen);
    const line = chosen.flat();
    const r = await eda.sch_SourcePrimitiveWire.add({ ...ID, line, net: name });
    const v = mustId(r, '导线 ' + name);
    if (v.net !== name) throw new Error('导线网络名校验失败: ' + JSON.stringify(v));
    created.push({ net: name, segs });
    wireLog.push({ net: name, from: a.designator + ':' + a.pinNumber, to: b.designator + ':' + b.pinNumber, primitiveId: v.primitiveId, points: chosen });
  }
}

// ---------- 6. 落稳 + 网表/图元复核 ----------
await consistent();
const els = await elements();
const compCount = els.filter(e => e.type === 'Component').length;
const wireCount = els.filter(e => e.type === 'Wire').length;
const labelCount = els.filter(e => e.type === 'NetLabel').length;
if (compCount !== COMP.length) throw new Error('图页器件数不符: ' + compCount + ' != ' + COMP.length);
if (wireCount !== wireLog.length) throw new Error('图页导线数不符: ' + wireCount + ' != ' + wireLog.length);
for (const e of els.filter(e => e.type === 'Component')) {
  if (typeof e.x !== 'number' || typeof e.y !== 'number') throw new Error('元件坐标异常: ' + JSON.stringify(e));
}
const netlistText = await eda.sch_Netlist.getNetlist('Protel2');
if (typeof netlistText !== 'string' || netlistText.length < 100) throw new Error('网表获取失败');
const netBlocks = [...netlistText.matchAll(/^\(\r?\n([^\s]+)\s/gm)].map(m => m[1]);
for (const n of netOrder) if (!netBlocks.includes(n)) throw new Error('网表缺少网络 ' + n + '，实际: ' + netBlocks.join(','));
const unnamed = netBlocks.filter(n => n.startsWith('$'));
if (unnamed.length) throw new Error('存在未命名网络: ' + unnamed.join(','));

return {
  project: ID,
  components: placed,
  componentCount: compCount,
  wireCount,
  netLabelCount: labelCount,
  netPinCounts: Object.fromEntries(netOrder.map(n => [n, byNet[n].length])),
  noConnect: noConnect.map(x => x.pin),
  netsInNetlist: netBlocks,
  wireSample: wireLog.slice(0, 3),
  totalWireGroups: wireLog.length,
};
