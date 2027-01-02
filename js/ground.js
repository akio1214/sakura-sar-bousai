// 4 地面の動き：だいち2号の解析結果（13組）を、カレンダー・地図・数字・ARで見る
import { $, esc, getJSON, segment, makeMap, sheet, loadModelViewer, toast } from './util.js';
import { icon } from './icons.js';
const LAYERS = [['fault', '活断層'], ['port', '避難港'], ['herit', '文化財'], ['launch2', 'ロケット発射場'], ['ashsat', '灰のあと（2025年11月の爆発）']];
const PINS = {
  port: [['桜島港 野尻地区（避難港）', 31.5610258, 130.6180215]],
  herit: [['黒神埋没鳥居', 31.5845576, 130.706257]],
  launch2: [['内之浦宇宙空間観測所（肝付町）', 31.251, 131.082, '1970年に日本初の人工衛星「おおすみ」を打ち上げた発射場です。'], ['種子島宇宙センター（南種子町）', 30.4022, 130.975, 'だいち2号（2014年）、だいち4号（2024年）を打ち上げた発射場です。']]
};
const HOME = [[31.522, 130.572], [31.648, 130.728]];
let A = [], models = {}, i = 0, type = 'disp', map = null, ov = [], calPage = 0, months = [], paintType, want = null, before = 'disp';
const on = new Set(), layers = {};
const slash = (s) => s.replace(/-0?/g, '/'), mdd = (s) => slash(s).split('/').slice(1).join('/');
const num = (a, ic) => { const s = a.stats.find(x => x.icon === ic)?.value || ''; const m = s.match(/([+−-]?)([\d.]+)\s*cm/); return m ? Number(m[2]) : 0; };

async function layer(k) {
  if (layers[k]) return layers[k];
  if (k === 'fault') {
    const g = await getJSON('data/faults.json');
    layers[k] = L.geoJSON(g, { style: { color: '#d0281c', weight: 4, dashArray: '9 6' }, onEachFeature: (f, l) => l.bindPopup(`<b>${esc(f.properties.name)}</b><br>おおよその位置です（地震本部の評価・J-SHIS）`) });
  } else if (k === 'ashsat') {
    const a = await getJSON('data/ash.json');
    layers[k] = L.imageOverlay(a.viewUrl, a.imageBounds, { pane: 'ash', className: 'crisp' });
  } else {
    layers[k] = L.layerGroup(PINS[k].map(([n, la, lo, t]) => L.marker([la, lo], { title: n, icon: L.divIcon({ className: 'pin bg', html: icon(k), iconSize: [36, 36], iconAnchor: [18, 18] }) }).bindPopup(`<b>${n}</b>${t ? '<br>' + t : ''}`)));
  }
  return layers[k];
}
const VIEW = { fault: [[31.2, 130.2], [31.75, 130.85]], launch2: [[30.35, 130.4], [31.68, 131.15]], ashsat: [[31.5, 130.55], [31.66, 130.75]] };
async function toggle(k, v, move = true) {
  try { const l = await layer(k); v ? (on.add(k), l.addTo(map)) : (on.delete(k), l.remove()); } catch { return toast('読み込めませんでした'); }
  if (move) map.fitBounds(v && VIEW[k] ? VIEW[k] : HOME);
  // 灰のあとは、地面の動きの色と重なると見えないので、付けたときは色を外す
  if (k === 'ashsat') { if (v && type !== 'none') { before = type; type = 'none'; } else if (!v && type === 'none') type = before; paintType(type); images(); }
  layBtn();
}
function layBtn() {
  $('gLay').innerHTML = `${icon('layer')}地図に重ねる<span class="on-ic">${on.size ? [...on].map(k => icon(k)).join('') : LAYERS.slice(0, 4).map(l => icon(l[0])).join('')}</span>▼`;
}
function layPop() {
  const p = $('gLayPop'), open = p.hidden; p.hidden = !open; $('gLay').setAttribute('aria-expanded', String(open)); if (!open) return;
  p.innerHTML = LAYERS.map(([k, n]) => `<label>${icon(k)}${n}<input type="checkbox" value="${k}" ${on.has(k) ? 'checked' : ''}></label>`).join('') + '<p>避難港・文化財は代表の1か所だけです。活断層の線はおおよその位置で、線から離れた場所が安全という意味ではありません。</p>';
  p.querySelectorAll('input').forEach(c => { c.onchange = () => toggle(c.value, c.checked); });
}

function calendar() {
  const [y, m] = months[calPage].split('-').map(Number), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), a = A[i];
  const ends = Object.fromEntries(A.map((x, k) => [x.dateTo, k]));
  let g = [...'日月火水木金土'].map(w => `<em>${w}</em>`).join('') + '<i></i>'.repeat(first);
  for (let d = 1; d <= n; d++) { const k = `${months[calPage]}-${String(d).padStart(2, '0')}`; g += k in ends ? `<button data-i="${ends[k]}" class="${ends[k] === i ? 'on' : ''}" aria-label="${slash(A[ends[k]].date)}から${slash(k)}まで">${d}</button>` : `<span class="${k === a.date ? 'st' : ''}">${d}</span>`; }
  return `<div class="cal"><div class="cn"><button class="nb" data-m="-1" ${calPage ? '' : 'disabled'} aria-label="前のページ">◀</button><div><b>${y}年${m}月</b><small>${calPage + 1} / ${months.length}ページ</small></div><button class="nb" data-m="1" ${calPage < months.length - 1 ? '' : 'disabled'} aria-label="次のページ">▶</button></div><div class="cg">${g}</div></div><p class="nt" style="margin-top:.8rem">色の付いた日だけ選べます。<br>いま：${slash(a.date)} と ${slash(a.dateTo)} をくらべています</p>`;
}
function bindCal(el, title, close) {
  const draw = () => { el.innerHTML = title + calendar(); el.querySelectorAll('[data-m]').forEach(b => { b.onclick = () => { calPage += Number(b.dataset.m); draw(); }; }); el.querySelectorAll('[data-i]').forEach(b => { b.onclick = () => { select(Number(b.dataset.i)); close ? close() : 0; }; }); };
  draw();
}

function images() {
  ov.forEach(o => o.remove()); ov = [];
  const a = A[i], add = (u, op) => { const o = L.imageOverlay(u, a.imageBounds, { opacity: op }).addTo(map); ov.push(o); };
  if (type === 'disp') add(a.imageUrl, 0.95);
  if (type === 'fringe') add(a.wrappedImageUrl, 0.95);
  const ash = on.has('ashsat') ? '<span>2025年11月の灰の可能性</span><i style="background:#7a5c96"></i>中<i style="background:#3a185c"></i>高' : '';
  $('gLegend').hidden = type === 'none' && !ash;
  $('gLegend').innerHTML = (type === 'none' ? '' : type === 'fringe' ? '<i style="width:7rem;background:linear-gradient(90deg,red,#ff0,#0f0,#0ff,#00f,#f0f,red)"></i>色が1周＝約12cmの動き' : `<i style="background:#1f5fbf"></i>しずむ<i style="background:#e0531f"></i>もり上がる`) + ash;
}
function ruler(a) {
  const v = Math.max(num(a, 'up'), num(a, 'down')), er = num(a, 'expand'), M = 16, x = (c) => Math.min(100, c / M * 100);
  $('gRuler').innerHTML = `<div class="rl" role="img" aria-label="いちばん大きい動きは${v}cm。誤差の目安は${er}cm"><div class="rl-b"><i style="width:${x(er)}%"></i><i></i></div><div class="rl-m" style="left:${x(v)}%"></div></div><div class="rl-t"><span>${er}cm以内<br><b>誤差の範囲</b></span><span>約16cm<br><b>2015年8月の急なふくらみ</b></span></div>`;
}
function select(k) {
  i = Math.max(0, Math.min(k, A.length - 1)); const a = A[i];
  calPage = months.indexOf(a.dateTo.slice(0, 7));
  $('gPair').textContent = `${slash(a.date)} → ${a.date.slice(0, 4) === a.dateTo.slice(0, 4) ? mdd(a.dateTo) : slash(a.dateTo)}`;
  $('gPrev').disabled = i === 0; $('gNext').disabled = i === A.length - 1;
  const f = (n, s) => n ? `${s}${n.toFixed(1)}<i>cm</i>` : 'ほぼなし';
  $('gUp').innerHTML = f(num(a, 'up'), '+'); $('gDn').innerHTML = f(num(a, 'down'), '−');
  $('gConf').textContent = `信頼度：${{ high: '高', medium: '中', low: '低' }[a.coherenceLevel]}（${Math.round(a.measuredRatio * 100)}%）`;
  ruler(a); images(); bindCal($('gCalCard'), `<h2 style="display:flex;gap:.9rem;align-items:center;margin-bottom:.8rem">${icon('cal')}くらべる日をえらぶ</h2>`);
}
function help() {
  const a = A[i];
  sheet('この結果の見方', `<h3>${slash(a.date)} → ${slash(a.dateTo)}</h3><p>${esc(a.summary)}</p><h3>どのくらい動くと大きい？</h3><ul><li><b>${num(a, 'expand')}cm以内</b>：動いていない場所でも出る、誤差の範囲です。</li><li><b>数cm</b>：地面が動いた可能性があります。空気中の湿気の影響のこともあります。</li><li><b>約16cm</b>：2015年8月、山の下にマグマが入り込んだとき（噴火警戒レベル4）の最大の動きです。</li></ul><p>この数字だけで危険かどうかは決められません。<a href="https://www.jma.go.jp/bosai/map.html#contents=volcano" target="_blank" rel="noopener">気象庁の噴火警戒レベル</a>で確かめてください。</p><h3>数字と色の意味</h3><ul><li>地図の色は、±${a.colorRangeCm}cmで一番濃くなります。</li><li>もり上がり・しずみ込みは、火口から半径2.5kmの中で一番大きい所の値です。地面が衛星に近づいた・遠ざかった量です。</li><li>信頼度は、島の${Math.round(a.measuredRatio * 100)}%の場所で動きを測れた、という意味です。</li></ul><p class="src">${esc(a.satellite)}、解析ソフト ISCE2。${esc(a.gsiCheck)}</p>`);
}
async function ar() {
  const a = A[i], m = models[a.date]; if (!m) return toast('この日の模型はありません');
  let t = type === 'fringe' ? 'fringe' : 'disp';
  const bd = sheet('机に置いて見る（AR）', `<p><b>${slash(a.date)} → ${slash(a.dateTo)}</b></p><div class="sg" id="arT"><button data-v="disp">動いた量</button><button data-v="fringe">しま模様</button></div><div class="mv">読み込み中</div><button class="btn" id="arGo">${icon('ar')}カメラで机に置く</button><p class="src">指で回したり、広げて大きくしたりできます。ARはスマホで使えます。模型の幅は約50cmです。<br>AR模型：大重拓海／地形：国土地理院 標高タイルを加工して作成</p>`);
  try { await loadModelViewer(); } catch { bd.querySelector('.mv').textContent = '読み込めませんでした。通信を確かめてください。'; return; }
  if (!bd.isConnected) return;
  const mv = document.createElement('model-viewer');
  const put = () => { mv.src = 'ar/' + m[t].glb; mv.setAttribute('ios-src', 'ar/' + m[t].usdz); };
  Object.entries({ alt: '桜島の立体模型に解析結果を重ねたもの', ar: '', 'ar-modes': 'webxr scene-viewer quick-look', 'camera-controls': '', 'camera-orbit': '-20deg 55deg auto', 'shadow-intensity': '1', 'interaction-prompt': 'none' }).forEach(([k, v]) => mv.setAttribute(k, v));
  const hb = document.createElement('button'); hb.slot = 'ar-button'; hb.hidden = true; mv.append(hb);
  models.labels.forEach((l, k) => { const b = document.createElement('div'); b.slot = 'hotspot-' + k; b.dataset.position = l.position; b.dataset.normal = '0 1 0'; b.className = 'lab'; b.textContent = l.name; mv.append(b); });
  put(); const box = bd.querySelector('.mv'); box.textContent = ''; box.append(mv);
  segment(bd.querySelector('#arT'), t, v => { t = v; put(); });
  bd.querySelector('#arGo').onclick = () => { if (mv.canActivateAR) mv.activateAR(); else toast('ARは、スマホで開くと使えます'); };
}

// 「まなぶ」の「地図で確かめる」から開く
export function open(s) {
  if (!A.length || !map) { want = s; return; } want = null;
  if (s.openPair) { const k = A.findIndex(a => a.date === s.openPair); if (k >= 0) select(k); }
  if (s.layer === 'phase' || s.layer === 'displacement') { type = s.layer === 'phase' ? 'fringe' : 'disp'; paintType(type); images(); }
  if (s.layer === 'space') toggle('launch2', true); if (s.layer === 'ash') { toggle('ashsat', true); }
}
export function show() {
  if (!A.length) return;
  if (!map) {
    map = makeMap('gMap', { scrollWheelZoom: false }); map.createPane('ash').style.zIndex = 450; map.fitBounds(HOME);
    select(A.findIndex(a => a.date === '2015-08-10')); setTimeout(() => { map.invalidateSize(); map.fitBounds(HOME); }, 60);
  } else map.invalidateSize();
  if (want) open(want);
}
export function init() {
  $('gCalBtn').innerHTML = icon('cal'); layBtn(); $('gAr').innerHTML = `<img src="icons/ar-preview.png" alt=""><span>${icon('ar')}机に置いて見る（AR）</span>`;
  $('gLay').onclick = layPop; document.addEventListener('click', e => { if (!e.target.closest('#gLay,#gLayPop')) $('gLayPop').hidden = true; });
  paintType = segment($('gType'), type, v => { type = v; images(); });
  $('gPrev').onclick = () => select(i - 1); $('gNext').onclick = () => select(i + 1); $('gHelp').onclick = help; $('gAr').onclick = ar;
  $('gCalBtn').onclick = () => bindCal(sheet('くらべる日をえらぶ', ''), '', () => $('sheet').close());
  Promise.all([getJSON('data/analyses.json'), getJSON('ar/models.json').catch(() => null)]).then(([a, m]) => {
    A = a.filter(x => x.status === 'done').sort((x, y) => x.dateTo < y.dateTo ? -1 : 1); months = [...new Set(A.map(x => x.dateTo.slice(0, 7)))];
    models = Object.fromEntries((m?.analyses || []).map(x => [x.date, x.models])); models.labels = m?.labels || [];
    if (!$('v-ground').hidden) show();
  }).catch(() => { $('gPair').textContent = '読み込めませんでした'; });
}
