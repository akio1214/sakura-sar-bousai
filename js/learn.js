// 2 まなぶ：教材の文章は data/learn.json。最初の3つを大きく出し、開いた先は左右のページ送りで読む
import { $, esc, getJSON } from './util.js';
import { icon } from './icons.js';
const FIRST = [['L1', 'what', '衛星データってなに？', '宇宙から地球を観測したデータ'], ['L3', 'measure', '地面の動きの測り方', '2回撮って、ずれを比べる'], ['L10', 'limit', 'このサイトで分からないこと', '噴火の予報ではありません']];
const MORE = [['L11', 'launch', '鹿児島の発射場'], ['L7', 'sats', '衛星図鑑'], ['L2', 'sar', 'SARのしくみ'], ['L4', 'conf', '信頼度とは'], ['L5', 'ps', 'PS-InSARとは'], ['L6', 'ashsat', '火山灰を宇宙から見る'], ['L8', 'photo', '桜島の衛星画像を見る'], ['L9', 'data', 'データの入手先']];
const ORDER = [...FIRST, ...MORE];
let data = null, root, go, openGround, cur = null, page = 0;

function list() {
  cur = null;
  root.innerHTML = `<h2 class="h1a">まずはこの3つ</h2><div class="steps3">${FIRST.map(([id, ic, t, s], i) => `<button class="step" data-id="${id}"><span>${i + 1}</span><div><b>${t}</b><small>${s}</small></div>${icon(ic)}</button>`).join('')}</div>
    <h2 class="h1b">もっと知る</h2><div class="more">${MORE.map(([id, ic, t]) => `<button class="les" data-id="${id}">${icon(ic)}<b>${t}</b></button>`).join('')}</div>`;
  root.querySelectorAll('[data-id]').forEach(b => { b.onclick = () => go('learn', b.dataset.id); });
}

// 文の中の用語を、押すと説明が出る言葉にする（1つの教材で最初の1回だけ）
function terms(text, used) {
  let html = esc(text);
  (data.glossary || []).forEach((g, i) => {
    if (used.has(g.term)) return;
    const t = esc(g.term), word = /^[A-Za-z]/.test(g.term); let k = -1, from = 0;
    while ((k = html.indexOf(t, from)) >= 0) { const a = html[k - 1] || '', b = html[k + t.length] || ''; if (!word || (!/[A-Za-z0-9-]/.test(a) && !/[A-Za-z0-9]/.test(b))) break; from = k + t.length; }
    if (k < 0 || html.lastIndexOf('<', k) > html.lastIndexOf('>', k) || html.lastIndexOf('<button', k) > html.lastIndexOf('</button>', k)) return;
    html = html.slice(0, k) + `<button class="term" data-g="${i}">${t}</button>` + html.slice(k + t.length); used.add(g.term);
  });
  return html;
}
const src = (o) => `${esc(o.credit || '')}${o.sourceUrl ? `（<a href="${esc(o.sourceUrl)}" target="_blank" rel="noopener">出典</a>）` : ''}`;
const photo = (p, cap) => `<figure><img src="${esc(p.src)}" style="--w:${p.w || 640}px;--r:${(p.w || 4) / (p.h || 3)}" alt="${esc(p.alt || '')}">${cap ? esc(cap) + '<br>' : ''}<small>${src(p)}</small></figure>`;

// 1つの教材を「かたまり」に分ける。keep=true は、必ず新しいページから始める
function blocks(l) {
  const u = new Set(), b = [];
  b.push([`<p class="lead">${esc(l.oneLine)}</p>`]);
  if (l.figure) b.push([`<div class="fig">${l.figure}</div>`]);
  (l.photos || []).forEach(p => b.push([photo(p, p.caption)]));
  (l.body || []).forEach(p => b.push([`<p>${terms(p, u)}</p>`]));
  if (l.timeline?.length) { b.push(['<h3>鹿児島と衛星の年表</h3>', true]); l.timeline.forEach(t => b.push([`<p><b>${esc(t.date)}</b>【${esc(t.place)}】${esc(t.text)}</p>`])); }
  (l.cards || []).forEach(c => b.push([`<h3>${esc(c.name)}</h3>${c.photo ? photo(c.photo).replace('<figure>', '<figure class="cardp">') : ''}<dl><dt>運用</dt><dd>${esc(c.agency)}</dd><dt>センサー</dt><dd>${esc(c.sensor)}</dd><dt>性能など</dt><dd>${esc(c.spec)}</dd></dl><p>${esc(c.note)}</p>`, true]));
  (l.steps || []).forEach((s, i) => b.push([`<p><b>${i + 1}.</b> ${esc(s)}</p>`]));
  if (l.tip) b.push([`<p class="termpop">${esc(l.tip)}</p>`]);
  if (l.sakurajima) b.push([`<button class="btn" data-try>${esc(l.sakurajima.text)}</button>`]);
  if (l.links?.length) b.push([`<h3>もっと知りたい人へ</h3><ul>${l.links.map(k => `<li><a href="${esc(k.url)}" target="_blank" rel="noopener">${esc(k.label)}</a></li>`).join('')}</ul>`]);
  if (l.sources?.length) b.push([`<p class="src">出典：${l.sources.map(esc).join('／')}</p>`]);
  return b;
}

function lesson(id) {
  const l = data.lessons.find(x => x.id === id), o = ORDER.find(x => x[0] === id);
  if (!l || !o) return list();
  if (cur !== id) page = 0; cur = id;
  root.innerHTML = `<div class="lesson"><div class="lesson-h"><button class="back">← 一覧</button><h2>${esc(o[2])}</h2>${icon(o[1])}</div><div class="card page" tabindex="0"></div><div class="pager"><button class="btn sub" data-p="-1">◀ まえ</button><span></span><button class="btn" data-p="1">つぎ ▶</button></div></div>`;
  root.querySelector('.back').onclick = () => go('learn');
  const box = root.querySelector('.page'), pages = [[]];
  // 見えない写しに並べて高さを測り、あふれる手前でページを分ける。写真の縦横は教材データに
  // 書いてあるので、読み込みを待たずに測れる（途中の様子は画面に出ない）
  const m = box.cloneNode(false); m.style.cssText = `position:absolute;visibility:hidden;pointer-events:none;left:0;top:0;width:${box.offsetWidth}px;height:${box.offsetHeight}px;flex:none`; m.setAttribute('aria-hidden', 'true');
  box.parentElement.append(m);
  const put = (a) => { m.innerHTML = a.join('').replaceAll('<img src=', '<img data-src='); };
  for (const [html, fresh] of blocks(l)) {
    if (fresh && pages.at(-1).length) pages.push([]);
    pages.at(-1).push(html); put(pages.at(-1));
    if (m.scrollHeight > m.clientHeight + 2 && pages.at(-1).length > 1) { pages.at(-1).pop(); pages.push([html]); }
  }
  m.remove();
  // 次のページの写真を、先に読み込んでおく
  (l.photos || []).concat((l.cards || []).map(c => c.photo).filter(Boolean)).forEach(p => { new Image().src = p.src; });
  const n = ORDER.findIndex(x => x[0] === id), nx = ORDER[n + 1];
  const draw = () => {
    page = Math.max(0, Math.min(page, pages.length - 1));
    box.innerHTML = pages[page].join(''); box.scrollTop = 0;
    root.querySelector('.pager span').textContent = `${page + 1} / ${pages.length}`;
    const [a, b] = root.querySelectorAll('.pager .btn'); a.disabled = page === 0;
    const last = page === pages.length - 1; b.textContent = last ? (nx ? '次の教材 ▶' : '一覧へ') : 'つぎ ▶';
    a.onclick = () => { page--; draw(); }; b.onclick = () => { if (last) nx ? go('learn', nx[0]) : go('learn'); else { page++; draw(); } };
    box.querySelectorAll('.term').forEach(t => { t.onclick = () => { box.querySelector('.termpop.g')?.remove(); const g = data.glossary[t.dataset.g], d = document.createElement('div'); d.className = 'termpop g'; d.innerHTML = `<b>${esc(g.term)}</b>：${esc(g.text)}`; t.closest('p').after(d); d.scrollIntoView({ block: 'nearest' }); }; });
    const t = box.querySelector('[data-try]'); if (t) t.onclick = () => { const s = l.sakurajima; s.openLesson ? go('learn', s.openLesson) : openGround(s); };
  };
  draw();
}
let want = null;
export function show(id) { want = id || ''; if (data) want ? lesson(want) : list(); }
export function init(o) {
  ({ go, openGround } = o); root = $('v-learn'); list();
  getJSON('data/learn.json').then(d => { data = d; if (want) lesson(want); }).catch(() => { root.innerHTML = '<p>教材を読み込めませんでした。</p>'; });
  document.fonts?.addEventListener('loadingdone', () => { if (cur && !root.hidden) lesson(cur); });   // 書体が届いたら、ページの分け方を測り直す
  let t, w = innerWidth, h = innerHeight; const re = () => { clearTimeout(t); t = setTimeout(() => { if (cur && !root.hidden) lesson(cur); }, 200); };
  addEventListener('resize', () => { if (Math.abs(innerWidth - w) > 20 || Math.abs(innerHeight - h) > 90) { w = innerWidth; h = innerHeight; re(); } }); addEventListener('settings', e => { if (e.detail.size || e.detail.font) re(); });
}
