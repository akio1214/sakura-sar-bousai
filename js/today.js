// 1 きょうの桜島：天気・上空の風・噴火の回数・灰（自分の推定／気象庁の降灰予報）
import { $, esc, getJSON, segment, makeMap, loadModelViewer, jst, toast, sheet } from './util.js';
import { icon } from './icons.js';
import * as Ash from './ash.js';

const JMA = 'https://www.jma.go.jp/bosai/';
const TERRAIN = [[31.52, 130.57], [31.65, 130.73]];   // 立体模型の範囲（ARの模型と同じ）
const WIDE = [[31.198, 130.298], [31.95, 131.102]];
const ASH_DAYS = 30;
// 地域の代表点（市役所・支所などのおおよその位置）
const AREAS = [
  ['鹿児島市（市街地）', 31.5966, 130.5571], ['鹿児島市（谷山）', 31.5205, 130.5175], ['桜島の西側（赤水・小池）', 31.586, 130.602], ['桜島の北側（白浜・二俣）', 31.6255, 130.6555],
  ['桜島の東側（黒神）', 31.588, 130.706], ['桜島の南側（有村）', 31.556, 130.672], ['垂水市', 31.4928, 130.7011], ['鹿屋市', 31.3783, 130.8522], ['霧島市', 31.7411, 130.7631], ['姶良市', 31.7283, 130.6278], ['日置市', 31.6336, 130.4024], ['曽於市', 31.6535, 131.0192], ['志布志市', 31.4958, 131.0454]
];
// 画面に出す短い名前（端末に保存する名前は上のまま変えない）
const SHORT = { '鹿児島市（市街地）': '鹿児島市街地', '鹿児島市（谷山）': '鹿児島市谷山', '桜島の西側（赤水・小池）': '桜島の西側', '桜島の北側（白浜・二俣）': '桜島の北側', '桜島の東側（黒神）': '桜島の東側', '桜島の南側（有村）': '桜島の南側' };
const store = { get: () => { try { return localStorage.getItem('sakurajima-bousai-area'); } catch { return null; } }, set: (v) => { try { localStorage.setItem('sakurajima-bousai-area', v); } catch { /* 保存できなくても動く */ } } };

let erup = null, ashNext = null, ashErr = false, slot = 0, mode = 'past', dim = 'map', areaI = 0;
let map = null, overlay = null, polys = null, me = null, mv = null, painted = '';
const day = (s) => new Date(s + 'T00:00:00Z').getTime() / 864e5;
// 12/22（火）の形。月が同じなら、2つ目は日だけにする
const sd = (s, from) => { const [, m, d] = s.split('-').map(Number), w = '日月火水木金土'[new Date(s + 'T00:00:00Z').getUTCDay()]; return `${from && from.slice(0, 7) === s.slice(0, 7) ? '' : m + '/'}${d}（${w}）`; };
const info = {};   // 「?」の説明に出す、くわしい情報
const minus = (s, n) => new Date((day(s) - n) * 864e5).toISOString().slice(0, 10);
const within = (n) => erup.rows.filter(r => { const x = day(erup.asOf) - day(r[0].slice(0, 10)); return x >= 0 && x < n; });

// ---- 天気（気象庁の府県天気予報・薩摩地方をそのまま表示） ----
async function weather() {
  try {
    const f = await getJSON(JMA + 'forecast/data/forecast/460100.json', { cache: 'no-cache' });
    const ts = f[0].timeSeries[0], a = ts.areas.find(x => x.area.code === '460010');
    let i = ts.timeDefines.findIndex(t => t.slice(0, 10) === jst().key); if (i < 0) i = 0;
    const text = a.weathers[i].replace(/[\s　]+/g, ' ').trim(), code = a.weatherCodes[i];
    const kind = code === '100' ? 'clear' : ({ 1: 'sun', 2: 'cloud', 3: 'rain', 4: 'snow' }[code[0]] || 'cloud');
    const short = text.split(' ')[0];
    $('tdWx').innerHTML = `${icon(kind)}<span title="${esc(text)}">${esc(short)}</span>`;
    $('tdWx').dataset.full = text;
    const rt = jst(new Date(f[0].reportDatetime)); info.wx = text; info.wxT = `${rt.m}/${rt.d} ${rt.h}時発表`;
  } catch { $('tdWx').textContent = '天気 −'; }
}
// ---- 上空の風（気象庁ウィンドプロファイラ・市来、高さ約1,500m） ----
async function wind() {
  try {
    const w = await getJSON(JMA + 'windprofiler/data/47848.json', { cache: 'no-cache' });
    const list = Array.isArray(w) ? w : Object.entries(w);
    for (let i = list.length - 1; i >= Math.max(0, list.length - 18); i--) {
      const p = (list[i][1] || []).filter(q => q.u != null && q.v != null && Math.abs(q.height - 1500) < 450).sort((a, b) => Math.abs(a.height - 1500) - Math.abs(b.height - 1500))[0];
      if (!p) continue;
      const to = (Math.atan2(p.u, p.v) * 180 / Math.PI + 360) % 360, sp = Math.hypot(p.u, p.v);   // u=東向き、v=北向きの成分
      const nm = ['北', '北東', '東', '南東', '南', '南西', '西', '北西'][Math.round(to / 45) % 8];
      $('tdWind').innerHTML = `${icon('wind')}<span title="風速 ${sp.toFixed(0)}m/s・高さ約${p.height}m（市来の観測）">${sp < 1 ? '弱い風' : nm + 'へ'}</span>`;
      info.wind = `${nm}へ 風速${sp.toFixed(0)}m/s（高さ約${p.height}m）`;
      return;
    }
    throw 0;
  } catch { $('tdWind').textContent = '風 −'; }
}
async function level() {
  try {
    const w = await getJSON(JMA + 'volcano/data/warning.json', { cache: 'no-cache' });
    const it = w.find(x => x.eventId === '506')?.volcanoInfos.find(v => v.type.includes('対象火山'))?.items[0];
    if (it) { info.level = `噴火警戒${it.name}`; $('tdLevel').textContent = '警戒' + it.name.replace(/（.*/, '').replace(/[０-９]/g, c => '０１２３４５６７８９'.indexOf(c)); $('tdLevel').hidden = false; }
  } catch { $('tdLevel').hidden = true; }
}
// ---- 噴火の回数 ----
function eruptions() {
  const cnt = (d) => within(d).filter(r => r[4] !== 0).length, n = cnt(7), avg = cnt(364) / 52, r = avg ? n / avg : 1;
  $('tdCount').textContent = n;
  const many = r > 1.3, few = r < 0.7, from = minus(erup.asOf, 6);
  $('tdRange').textContent = `${sd(from)}〜${sd(erup.asOf, from)}`;
  $('tdCompare').textContent = many ? '↑ ふだんより多め' : few ? '↓ ふだんより少なめ' : 'ふだんと同じくらい';
  $('tdCompare').classList.toggle('many', many);
  info.avg = avg.toFixed(1);
}

// ---- 灰 ----
const parsePoly = (s) => s.split('/').filter(Boolean).map(q => { const m = q.match(/([+-][\d.]+)([+-][\d.]+)/); return [Number(m[1]), Number(m[2])]; });
const slotLabel = (a) => { const s = jst(new Date(a.startTime)), e = jst(new Date(a.endTime)); return `${s.m}/${s.d} ${s.h}〜${e.h || 24}時`; };
const FC = { 70: ['降灰', '#6b6f7a', 0.5], 71: ['少量の降灰', '#c9b45c', 0.5], 72: ['やや多量の降灰', '#e08a2e', 0.55], 73: ['多量の降灰', '#a8328f', 0.55], 75: ['小さな噴石', '#d8322a', 0.5] };
const fc = (c) => FC[c] || FC[70];

function ensureMap() {
  if (map) return;
  map = makeMap('ashMap', { scrollWheelZoom: false });
  map.fitBounds([[31.45, 130.5], [31.71, 130.82]]);
  map.createPane('ash').style.zIndex = 350;
  me = L.marker([0, 0], { icon: L.divIcon({ className: 'pin', html: icon('area'), iconSize: [30, 34], iconAnchor: [15, 32] }), interactive: false }).addTo(map);
}
// 点が多角形の中にあるか
const inside = ([la, lo], P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][0] > la) !== (P[j][0] > la) && lo < (P[j][1] - P[i][1]) * (la - P[i][0]) / (P[j][0] - P[i][0]) + P[i][1]) c = !c; return c; };
const result = (text, cls = '') => { $('ashRes').textContent = text; $('ashRes').className = cls; };
const legend = (items) => { $('ashLegend').innerHTML = items.map(([c, t]) => `<i style="background:${c}"></i>${t}`).join(''); };
const rgba = (c) => `rgba(${c.join(',')})`;

function drawAsh() {
  if (!erup) return;
  ensureMap();
  const A = AREAS[areaI], past = mode === 'past', rows = within(ASH_DAYS);
  me.setLatLng([A[1], A[2]]);
  overlay?.remove(); overlay = null; polys?.remove(); polys = null;
  document.querySelector('.slot')?.remove();
  if (past) {
    overlay = L.imageOverlay(Ash.paint(rows, WIDE, 640).toDataURL(), WIDE, { pane: 'ash', className: 'smooth' }).addTo(map);
    const lv = rows.length ? Ash.levelOf(Ash.amount(Ash.weights(rows), A[1], A[2])) : null;
    result(lv ? lv.label : 'ほとんどなし');
    legend([...Ash.LEVELS].reverse().map(l => [rgba(l.col), l.label]));
    $('ashNote').textContent = '過去30日の推定（予報ではありません）';
  } else if (ashNext) {
    const list = ashNext.ashinfos, a = list[slot = Math.max(0, Math.min(slot, list.length - 1))];
    polys = L.layerGroup(a.items.flatMap(it => it.polygons.map(p => L.polygon(parsePoly(p), { pane: 'ash', color: fc(it.code)[1], weight: 1.5, fillOpacity: fc(it.code)[2] })))).addTo(map);
    const hit = (code) => a.items.some(it => (it.code === '75') === code && it.polygons.some(p => inside([A[1], A[2]], parsePoly(p))));
    // 気象庁の予想範囲の中か外かだけを言う（「降る・降らない」という独自の予報はしない）
    if (hit(true)) result('噴石の範囲内', 'hot'); else if (hit(false)) result('灰の範囲内', 'in'); else result('範囲の外');
    legend([...new Set(a.items.map(i => i.code))].map(c => [fc(c)[1], fc(c)[0]]));
    $('ashNote').textContent = 'もし噴火したら、の予想';
    const s = document.createElement('div'); s.className = 'slot';
    s.innerHTML = `<button aria-label="前の時間" ${slot ? '' : 'disabled'}>◀</button><span>${slotLabel(a)}</span><button aria-label="次の時間" ${slot < list.length - 1 ? '' : 'disabled'}>▶</button>`;
    const [b1, b2] = s.querySelectorAll('button'); b1.onclick = () => { slot--; drawAsh(); }; b2.onclick = () => { slot++; drawAsh(); };
    document.querySelector('#v-today .stage').append(s);
  } else {
    result(ashErr ? '取得できません' : '…');
    $('ashNote').innerHTML = '<a href="https://www.jma.go.jp/bosai/map.html#contents=ashfall" target="_blank" rel="noopener">気象庁の降灰予報 ↗</a>'; legend([]);
  }
  if (dim === '3d') draw3d();
}

// 立体：桜島の地形の画像に灰の色を重ね、3D模型の表面に貼る
let baseImg = null;
const loadBase = () => baseImg ??= new Promise((ok, ng) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ng; i.src = 'data/images/terrain_base.jpg'; });
async function texture() {
  const img = await loadBase(), S = 1024, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const c = cv.getContext('2d'); c.drawImage(img, 0, 0, S, S);
  if (mode === 'past') { c.imageSmoothingEnabled = true; c.drawImage(Ash.paint(within(ASH_DAYS), TERRAIN, 512), 0, 0, S, S); }
  else if (ashNext) {
    const my = (la) => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)), [[s, w], [n, e]] = TERRAIN;
    ashNext.ashinfos[slot].items.forEach(it => it.polygons.forEach(p => {
      c.beginPath(); parsePoly(p).forEach(([la, lo], i) => c[i ? 'lineTo' : 'moveTo']((lo - w) / (e - w) * S, (my(n) - my(la)) / (my(n) - my(s)) * S)); c.closePath();
      c.globalAlpha = fc(it.code)[2] + 0.1; c.fillStyle = fc(it.code)[1]; c.fill(); c.globalAlpha = 1; c.strokeStyle = fc(it.code)[1]; c.lineWidth = 3; c.stroke();
    }));
  }
  return cv;
}
async function draw3d() {
  const key = mode + slot + erup.asOf + !!ashNext;
  try {
    if (!mv) {
      await loadModelViewer();
      if (!mv) {
        mv = document.createElement('model-viewer');
        Object.entries({ src: 'ar/models/terrain.glb', alt: '桜島の立体模型に灰の範囲を重ねたもの', ar: '', 'ar-modes': 'webxr quick-look scene-viewer', 'camera-controls': '', 'touch-action': 'pan-y', 'camera-orbit': '-20deg 50deg 62%', 'min-camera-orbit': 'auto auto 30%', 'interaction-prompt': 'none', 'shadow-intensity': '0.6', exposure: '1.05' }).forEach(([k, v]) => mv.setAttribute(k, v));
        const b = document.createElement('button'); b.slot = 'ar-button'; b.hidden = true; mv.append(b);   // 標準のARボタンは使わず、下の大きいボタンから開く
        $('ash3d').append(mv);
        await new Promise((ok, ng) => { mv.addEventListener('load', ok, { once: true }); mv.addEventListener('error', ng, { once: true }); });
      }
    }
    if (!mv.model || painted === key) return;
    painted = key;
    const tex = await mv.createTexture((await texture()).toDataURL('image/jpeg', 0.9));
    mv.model.materials[0].pbrMetallicRoughness.baseColorTexture.setTexture(tex);
  } catch { painted = ''; $('ashNote').textContent = '立体を表示できません'; }
}

function help() {
  const n = ashNext, rt = n && jst(new Date(n.reportDatetime)), L = (u, s) => `<a href="${u}" target="_blank" rel="noopener">${s}</a>`;
  sheet('この画面の見方と出典', `<h3>きょう</h3><p>天気（薩摩地方）：${esc(info.wx || '取得できません')}${info.wxT ? `（${info.wxT}）` : ''}<br>上空の風：${esc(info.wind || '観測なし')}<br>${esc(info.level || '')}</p>
    <h3>1週間の噴火</h3><p>鹿児島地方気象台の最新の集計（${erup ? sd(erup.asOf) : ''}まで）を数えたものです。ふだんは、この1年の平均で1週間に${info.avg || '−'}回です。</p>
    <h3>これまでの灰</h3><p>${erup ? `${sd(minus(erup.asOf, ASH_DAYS - 1))}〜${sd(erup.asOf)}の30日間の噴火${within(ASH_DAYS).length}回から、` : ''}降ったかもしれない量を推定した試作です。量は目安で、予報ではありません。灰色の火口付近は計算していません。</p>
    <h3>これからの灰</h3><p>気象庁の降灰予報${rt ? `（${rt.m}/${rt.d} ${rt.h}時発表）` : ''}の範囲を、そのまま重ねています。もし噴火したら、という予想です。「範囲の外」は、選んだ地域の代表の1か所が範囲に入っていないという意味で、灰が降らないという意味ではありません。</p>
    ${n ? `<p class="termpop" style="white-space:pre-line">${esc((n.volcanoActivity || '').split('期間中に')[1] ? '期間中に' + n.volcanoActivity.split('期間中に')[1].replace(/[ \u3000]+/g, '').trim() : n.volcanoHeadline.trim())}</p>` : ''}
    <p class="src">出典：${L('https://www.jma.go.jp/bosai/map.html#contents=ashfall', '気象庁 降灰予報')}、${L('https://www.jma.go.jp/bosai/forecast/#area_type=offices&area_code=460100', '天気予報')}、ウィンドプロファイラ（市来）、${L('https://www.jma-net.go.jp/kagoshima/vol/kazan_top.html', '鹿児島地方気象台 桜島噴火観測表')}を加工して作成</p>`);
}

export function init() {
  $('tdHelp').onclick = help;
  document.querySelector('.area-l').innerHTML = `${icon('area')}`;
  $('ashAr').innerHTML = `${icon('ar')}AR`;
  const d = jst(); $('tdDate').textContent = `${d.m}/${d.d}（${d.w}）`;
  $('areaSel').innerHTML = AREAS.map((a, i) => `<option value="${i}">${SHORT[a[0]] || a[0]}</option>`).join('');
  areaI = Math.max(0, AREAS.findIndex(a => a[0] === store.get())); $('areaSel').value = areaI;
  $('areaSel').onchange = (e) => { areaI = Number(e.target.value); store.set(AREAS[areaI][0]); drawAsh(); };
  segment($('ashMode'), mode, v => { mode = v; drawAsh(); });
  segment($('ashDim'), dim, v => { dim = v; $('ashMap').hidden = v !== 'map'; $('ash3d').hidden = v !== '3d'; $('ashAr').hidden = v !== '3d'; $('v-today').classList.toggle('is3d', v === '3d'); drawAsh(); });
  $('ashAr').onclick = () => { if (mv?.canActivateAR) mv.activateAR(); else toast('ARは、スマホで開くと使えます'); };
  weather(); wind(); level();
  getJSON(JMA + 'volcano/data/ashfall/506.json', { cache: 'no-cache' }).then(a => { ashNext = a.scheduled; const now = Date.now(); slot = Math.max(0, ashNext.ashinfos.findIndex(x => new Date(x.endTime).getTime() > now)); }).catch(() => { ashErr = true; }).finally(() => { if (mode === 'next') drawAsh(); });
  Promise.all([getJSON('data/eruptions.json', { cache: 'no-cache' }), getJSON('data/ash_model.json')]).then(([e, m]) => { erup = e; Ash.setModel(m); eruptions(); drawAsh(); })
    .catch(() => { result('取得できません'); $('tdCompare').textContent = '取得できません'; });
}
export const show = () => { map?.invalidateSize(); };
