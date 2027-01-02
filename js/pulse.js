// 3 桜島の鼓動：電子基準点の基線の伸び縮み（1997年〜）に合わせて、山がふくらむ様子を見せる。予測ではない
import { $, esc, getJSON, sheet } from './util.js';
import { icon } from './icons.js';
const DAY = 864e5, RATE = 30;
const shape = (r) => (1 + (r / 3) ** 2) ** -1.5;   // 茂木モデル（深さ3km）の隆起の形。見た目の形を借りただけ
let D, pts, t0, t1, rmax, evs, xs, parts, cur, slider, raf = 0, pos = 0, last = 0, lastDraw = 0;

function valueAt(t) {
  if (t <= pts[0].t) return pts[0].v;
  let a = 0, b = pts.length - 1; if (t >= pts[b].t) return pts[b].v;
  while (b - a > 1) { const m = (a + b) >> 1; pts[m].t <= t ? a = m : b = m; }
  if (pts[b].t - pts[a].t > (D.maxGapDays || 60) * DAY) return null;   // 観測のすき間が大きい所
  return pts[a].v + (pts[b].v - pts[a].v) * (t - pts[a].t) / (pts[b].t - pts[a].t);
}
const rateAt = (t) => { if (t - RATE * DAY < pts[0].t) return null; const a = valueAt(t), b = valueAt(t - RATE * DAY); return a == null || b == null ? null : a - b; };

function buildCross() {
  const W = 700, H = 250, b = 196, A = xs.angles, a0 = xs.azStart, st = xs.azStep, a1 = a0 + st * (A.length - 1), pp = W / (a1 - a0);
  const X = (a) => (a - a0) * pp, Y = (g) => b - g * pp * 1.5, f = (L) => L.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const P = A.map((g, i) => [a0 + st * i, g, xs.distKm[i]]), I = P.filter(p => p[2] != null && p[2] <= xs.islandMaxKm), km = xs.craterKm * Math.PI / 180, x0 = X(I[0][0]), x1 = X(I.at(-1)[0]);
  const top = (k) => f(I.map(([a, g]) => [X(a), Y(g + 0.9 * k * shape(Math.abs(a - xs.craterAz) * km))]));
  $('puCross').innerHTML = `<svg viewBox="88 30 534 ${H - 30}" preserveAspectRatio="xMidYMax meet" role="img" aria-label="鹿児島市の城山展望台から見た桜島">
    <rect x="-700" y="${b}" width="2100" height="${H}" fill="#a9cbe0"/><polygon points="0,${b} ${f(P.map(p => [X(p[0]), Y(p[1])]))} ${W},${b}" fill="#b9c7cf"/>
    <polygon id="pcFill" fill="#f6a08f"/><polygon points="${x0},${b} ${top(0)} ${x1},${b}" fill="#55565e" id="pcBase"/><polyline points="${top(0)}" fill="none" stroke="#fff" stroke-width="1.5" stroke-dasharray="5,4" opacity=".7"/>
    <polyline id="pcTop" fill="none" stroke-width="4.5" stroke-linejoin="round"/>
    <ellipse id="pcMag" cx="${X(xs.craterAz)}" cy="${b + 24}" opacity=".8"/><text x="${X(xs.craterAz) + 46}" y="${b + 30}" font-size="18">マグマ（イメージ）</text><text x="96" y="${b + 30}" font-size="18">北</text><text x="598" y="${b + 30}" font-size="18">南</text></svg>`;
  parts = { top, x0, x1, b, q: null, base: $('pcBase'), fill: $('pcFill'), line: $('pcTop'), mag: $('pcMag') };
}
function drawCross(k) {
  const q = Math.round(k * 50) / 50; if (q === parts.q) return; parts.q = q;
  const t = parts.top(q), poly = `${parts.x0},${parts.b} ${t} ${parts.x1},${parts.b}`, c = q >= 0 ? '#e0361e' : '#1f5fbf';
  parts.fill.setAttribute('points', poly); parts.fill.style.display = q >= 0 ? '' : 'none';
  parts.line.setAttribute('points', t); parts.line.setAttribute('stroke', c);
  parts.mag.setAttribute('rx', 26 + 16 * Math.abs(q)); parts.mag.setAttribute('ry', 9 + 6 * Math.abs(q)); parts.mag.setAttribute('fill', c);
}
// グラフは実際の画面の大きさで描く（下のつまみと、左右の端をぴったりそろえるため）
function buildChart() {
  const box = $('puChart'), W = box.clientWidth, H = box.clientHeight; if (!W || !H) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), fs = 1.55 * rem, l = 3.4 * rem, R = 1.9 * rem, B = fs * 1.5, T = 0.6 * rem;
  box.parentElement.style.setProperty('--cl', l + 'px'); box.parentElement.style.setProperty('--cr', R + 'px');
  const X = (t) => l + (t - t0) / (t1 - t0) * (W - l - R), hi = Math.max(...pts.map(p => p.v)) + 1, lo = -2, Y = (v) => T + (hi - v) / (hi - lo) * (H - B - T);
  let s = [0, 10, 20].map(v => `<line x1="${l}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" opacity=".18"/><text x="${l - 0.7 * rem}" y="${Y(v) + fs * 0.35}" text-anchor="end" font-size="${fs}" fill="currentColor">${v}</text>`).join('');
  for (let y = 2000; y <= new Date(t1).getFullYear(); y += 10) s += `<text x="${X(Date.UTC(y, 0, 1))}" y="${H - fs * 0.25}" text-anchor="middle" font-size="${fs}" fill="currentColor">${y}</text>`;
  s += evs.map(e => `<line x1="${X(e.t)}" x2="${X(e.t)}" y1="${T}" y2="${H - B}" stroke="${e.q ? '#2b6cd9' : '#e0361e'}" stroke-dasharray="3,3" opacity=".55"/>`).join('');
  let d = '', pen = false; pts.forEach((p, i) => { const gap = i && p.t - pts[i - 1].t > (D.maxGapDays || 60) * DAY; if (i % 3 && !gap) return; d += `${pen && !gap ? 'L' : 'M'}${X(p.t).toFixed(1)},${Y(p.v).toFixed(1)}`; pen = true; });
  box.innerHTML = `<svg width="${W}" height="${H}" role="img" aria-label="1997年からのふくらみの移り変わり">${s}<path d="${d}" fill="none" stroke="currentColor" stroke-width="2.4"/><line id="puCur" y1="0" y2="${H - B}" stroke="#e0361e" stroke-width="3"/><circle id="puDot" r="${0.75 * rem}" fill="#e0361e" stroke="#fff" stroke-width="2"/></svg>`;
  cur = { X, Y, el: $('puCur'), dot: $('puDot'), toDay: (px) => Math.round(Math.max(0, Math.min(1, (px - l) / (W - l - R))) * Number(slider.max)) };
}
// 1行に収まる短い言い方（くわしい説明は「?」の一覧に出す）
const short = (e) => e.q ? (e.label.includes('熊本地震') ? '熊本地震 M7.0' : e.label.replace(/^地震：/, '地震 ').replace(/（.*?）/g, '').trim()) : ({ '2015-08-15': '山が急にふくらむ（警戒レベル4）' }[e.date] || e.label.replace('噴火警戒レベル', '警戒レベル').replace(/（噴煙.*?）/, '（噴煙4,400m）'));
const set = (el, h) => { if (el._h !== h) { el.innerHTML = h; el._h = h; } };
function draw(t) {
  const d = new Date(t), r = rateAt(t), v = valueAt(t), k = r == null ? 0 : Math.max(-1, Math.min(1, r / rmax));
  set($('puDate'), `${d.getUTCFullYear()}年${d.getUTCMonth() + 1}月${d.getUTCDate()}日`);
  const st = k > 0.25 ? 'ふくらむ' : k < -0.25 ? 'ちぢむ' : '変化なし';
  set($('puRate'), `<i>30日で</i><em class="${r < 0 ? 'down' : ''}">${v == null || r == null ? '−' : `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(1)}cm`}</em><i>${v == null || r == null ? 'データなし' : st}</i>`);
  drawCross(k);
  if (!cur) return;
  const x = cur.X(t).toFixed(1); cur.el.setAttribute('x1', x); cur.el.setAttribute('x2', x);
  cur.dot.setAttribute('cx', x); cur.dot.setAttribute('cy', v == null ? -99 : cur.Y(v));
  slider.style.setProperty('--p', (slider.value / slider.max * 100).toFixed(2) + '%');
  let b = null; for (const e of evs) { const g = Math.abs(e.t - t); if (g <= 20 * DAY && (!b || g < b.g)) b = { e, g }; }
  set($('puEvent'), b ? `<b style="color:${b.e.q ? 'var(--acc-d)' : 'var(--red)'}">${esc(short(b.e))}</b>` : '大きな出来事なし');
  set($('puEvDate'), b ? b.e.date.replace(/-0?/g, '/') : '');
}
const now = () => t0 + Number(slider.value) * DAY;
function button() { $('puPlay').innerHTML = raf ? `${icon('stop')}止める` : `${icon('play')}再生`; }
export function stop() { if (raf) { cancelAnimationFrame(raf); raf = 0; button(); } }
function tick(ts) {
  if (!raf) return;
  if (last) pos += Math.min(100, ts - last) * Number(slider.max) / (1000 * ({ l: 90, xl: 130 }[window.Settings.get().size] || 70));   // 全体を約70秒で。文字が「大」は90秒、「特大」は130秒
  last = ts;
  if (pos >= Number(slider.max)) { slider.value = slider.max; draw(now()); return stop(); }
  if (ts - lastDraw > 33) { slider.value = Math.round(pos); draw(now()); lastDraw = ts; }
  raf = requestAnimationFrame(tick);
}
function play() { if (raf) return stop(); if (Number(slider.value) >= Number(slider.max)) slider.value = 0; pos = Number(slider.value); last = lastDraw = 0; raf = requestAnimationFrame(tick); button(); }
function next() {
  const i = evs.map(e => Math.round((e.t - t0) / DAY)).filter(x => x >= 0 && x <= Number(slider.max)).sort((a, b) => a - b), n = i.find(x => x > Number(slider.value)) ?? i[0];
  slider.value = n; pos = n; draw(now());
}
export function init() {
  slider = $('puSlider'); $('puNext').innerHTML = `${icon('next')}次の出来事`; button();
  Promise.all([getJSON('data/pulse.json'), getJSON('data/events.json'), getJSON('data/earthquakes.json'), getJSON('data/cross_section.json')]).then(([d, ev, eq, x]) => {
    D = d; xs = x; pts = d.series.map(p => ({ t: Date.parse(p.date), v: p.value })).sort((a, b) => a.t - b.t);
    t0 = pts[0].t; t1 = pts.at(-1).t;
    evs = [...ev.events.map(e => ({ ...e, t: Date.parse(e.date) })), ...eq.events.map(e => ({ ...e, q: 1, t: Date.parse(e.date) }))].filter(e => e.t >= t0 && e.t <= t1);
    const rs = pts.map(p => rateAt(p.t)).filter(v => v != null).map(Math.abs).sort((a, b) => a - b); rmax = Math.max(0.2, rs[Math.floor(rs.length * 0.98)]);
    slider.max = Math.round((t1 - t0) / DAY); $('puY0').textContent = new Date(t0).getFullYear() + '年'; $('puY1').textContent = new Date(t1).getFullYear() + '年';
    buildCross(); buildChart(); slider.value = Math.round((Date.UTC(2015, 7, 18) - t0) / DAY); draw(now());
    // グラフの上を指でなぞっても、時間を動かせる
    const box = $('puChart'), drag = (e) => { stop(); slider.value = cur.toDay(e.clientX - box.getBoundingClientRect().left); pos = Number(slider.value); draw(now()); };
    box.onpointerdown = (e) => { box.setPointerCapture(e.pointerId); drag(e); box.onpointermove = drag; }; box.onpointerup = box.onpointercancel = () => { box.onpointermove = null; };
    new ResizeObserver(() => { if (box.clientWidth) { buildChart(); draw(now()); } }).observe(box);
    slider.oninput = () => { pos = Number(slider.value); draw(now()); }; $('puPlay').onclick = play; $('puNext').onclick = next;
    $('puHelp').onclick = () => sheet('桜島の鼓動について', `<p>${esc(d.note)}</p><p>山の動きは、見えるように数千倍に強調したイメージです。白い点線がふだんの稜線です。</p><p>2015年8月15〜16日の急な伸びは大きな地震ではなく、南岳の真下にマグマが板のように入り込んだためです（気象庁・火山噴火予知連絡会）。</p><p>グラフの赤い点線は火山の出来事、青い点線は大きな地震（桜島から150km以内のM6以上、30km以内のM5以上）です。</p><h3>出来事の一覧</h3><ul>${[...evs].sort((a, b) => a.t - b.t).map(e => `<li>${e.date.replace(/-0?/g, '/')} ${esc(e.label)}</li>`).join('')}</ul><p class="src">出典：${esc(d.source)}<br>地形：${esc(x.source)}<br>地震：${esc(eq.source)}<br>出来事：${esc(ev.source)}</p>`);
  }).catch(() => { $('puEvent').textContent = 'データを読み込めませんでした。'; });
}
