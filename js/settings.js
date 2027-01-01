// 設定（左から出る画面）：文字の大きさ・書体・2つの色・黒い画面、案内のページ
import { $, segment, sheet, toast } from './util.js';
import { icon } from './icons.js';
const MAIN = [['赤', '#d92d2d', 0], ['オレンジ', '#ee7420', 24], ['黄', '#f7bd2e', 43], ['緑', '#2f9455', 143], ['空色', '#127b9e', 195], ['青', '#2360b5', 215], ['紺', '#2a3f73', 223], ['紫', '#6547a8', 259], ['ワイン', '#9c2349', 341], ['桜色', '#f7c6d0', 348], ['砂色', '#e3cfae', 37], ['灰色', '#59636f', null]];
const SUB = [['炭色', '#2b2b30', null], ['黒', '#0f0f12', null], ['灰色', '#59636f', null], ['こげ茶', '#4a3228', 18], ['ワイン', '#5e1a30', 341], ['赤', '#8c1f1a', 3], ['深緑', '#0f4d3a', 162], ['青緑', '#0c4a55', 189], ['紺', '#1d2b4f', 223], ['青', '#1d4684', 216], ['紫', '#3b2f7d', 249], ['桜色', '#8a3d5b', 337]];
const NAMES = [[12, '赤'], [38, 'オレンジ'], [65, '黄'], [90, '黄緑'], [155, '緑'], [185, '青緑'], [205, '空色'], [245, '青'], [285, '紫'], [325, 'ピンク'], [348, '赤紫'], [361, '赤']];
const hsl = (h, s, l) => { s /= 100; l /= 100; const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0'); return '#' + f(0) + f(8) + f(4); };
// 色の値から色合い（0〜359）を求める。炭色や灰色も、わずかな色みから位置が決まる
const hueOf = (c) => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), x = Math.max(r, g, b), d = x - Math.min(r, g, b); return d ? ((x === r ? (g - b) / d : x === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60 + 360) % 360 : 0; };
const S = window.Settings;
let deferred = null;   // Androidの「アプリをインストール」
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferred = e; });
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;

function colorBlock(kind) {
  const main = kind === 'main', box = document.createElement('div');
  box.innerHTML = `<h3>${main ? 'テーマカラー' : 'サブテーマカラー'}<small>${main ? 'ボタン・えらんだ所' : '見出し・下のタブ'}</small></h3><div class="cw"><div class="ring ${main ? 'm' : 's'}" role="slider" tabindex="0" aria-label="${main ? 'テーマカラー' : 'サブテーマカラー'}の色合い" aria-valuemin="0" aria-valuemax="359"><div class="dot"></div><div class="kn"></div></div><div class="cr"><div class="nw">今の色<b></b><button>${main ? '青' : '炭色'}にもどす</button></div><div class="ds">${(main ? MAIN : SUB).map(([n, c]) => `<button style="background:${c}" aria-label="${n}" title="${n}"></button>`).join('')}</div></div></div>`;
  const ring = box.querySelector('.ring'), kn = box.querySelector('.kn');
  const put = (name, color, hue) => S.set(main ? { main: color, mainName: name, mainHue: hue } : { sub: color, subName: name, subHue: hue });
  const paint = () => {
    const s = S.get(), c = main ? s.main : s.sub, h = (main ? s.mainHue : s.subHue) ?? hueOf(c);
    box.querySelector('.dot').style.background = c; box.querySelector('.nw b').textContent = main ? s.mainName : s.subName;
    { const a = (h - 90) * Math.PI / 180; kn.style.left = `calc(50% + ${Math.cos(a).toFixed(4)} * 5.1rem)`; kn.style.top = `calc(50% + ${Math.sin(a).toFixed(4)} * 5.1rem)`; kn.style.background = c; ring.setAttribute('aria-valuenow', Math.round(h)); }
    ring.setAttribute('aria-valuetext', main ? s.mainName : s.subName);
    box.querySelectorAll('.ds button').forEach((b, i) => { const on = (main ? MAIN : SUB)[i][1] === c; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  };
  const byHue = (h) => { h = (h + 360) % 360; let l = main ? 44 : 23, c = hsl(h, main ? 68 : 48, l); while (S.contrast(c, '#ffffff') < (main ? 4.5 : 7) && l > 10) c = hsl(h, main ? 68 : 48, --l); put(NAMES.find(n => h < n[0])[1], c, h); };   // 上に白い文字が読める濃さにする
  const move = (e) => { const r = ring.getBoundingClientRect(); byHue(Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI + 90); };
  ring.onpointerdown = (e) => { ring.setPointerCapture(e.pointerId); move(e); ring.onpointermove = move; };
  ring.onpointerup = ring.onpointercancel = () => { ring.onpointermove = null; };
  ring.onkeydown = (e) => { const d = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5 }[e.key]; if (d) { e.preventDefault(); byHue(((main ? S.get().mainHue : S.get().subHue) ?? hueOf(main ? S.get().main : S.get().sub)) + d); } };
  box.querySelectorAll('.ds button').forEach((b, i) => { b.onclick = () => put(...(main ? MAIN : SUB)[i]); });
  box.querySelector('.nw button').onclick = () => put(...(main ? MAIN[5] : SUB[0]));
  addEventListener('settings', paint); paint(); return box;
}

const PAGES = {
  use: ['使い方', () => `<p>下のボタン（パソコンでは上）で、4つの画面を切り替えます。</p><ul><li><b>きょうの桜島</b>：天気、上空の風、1週間の噴火の回数、灰の地図です。家の印の所で地域を選ぶと、そこの灰の多さや、気象庁の予想範囲に入っているかが分かります。</li><li><b>まなぶ</b>：衛星データのやさしい解説です。はじめての方は1番からどうぞ。</li><li><b>桜島の鼓動</b>：約30年間の山のふくらみを、つまみを動かして見られます。</li><li><b>地面の動き</b>：衛星で測った地面の動きです。カレンダーで日を選びます。</li></ul><p>「机に置いて見る（AR）」は、スマホのカメラで机の上に桜島の模型を置く機能です。</p><p><b>これは試作のサイトです。</b>避難などの判断は、必ず<a href="https://www.jma.go.jp/bosai/map.html#contents=volcano" target="_blank" rel="noopener">気象庁</a>や<a href="https://www.city.kagoshima.lg.jp/" target="_blank" rel="noopener">鹿児島市</a>の発表を確認してください。</p>`],
  about: ['データの出典・このサイトについて', () => `<h3>Sakura-SAR 桜島防災</h3><p>衛星データで桜島の地面の動きを見える化する、試作のサイトです。鹿児島県の ISHIN2026（鹿児島版AKATSUKIプロジェクト）で制作しています。</p><p>個人の試作で、気象庁や鹿児島県の公式サイトではありません。</p><h3>データの出典</h3><ul><li>天気・上空の風・噴火警戒レベル・降灰予報：<a href="https://www.jma.go.jp/" target="_blank" rel="noopener">気象庁ホームページ</a>（風は、市来の観測値の高さ約1,500mの値を8方位に直して表示。降灰予報は、予想範囲をそのまま地図と立体に重ねて表示）</li><li>噴火の回数：<a href="https://www.jma-net.go.jp/kagoshima/vol/kazan_top.html" target="_blank" rel="noopener">鹿児島地方気象台「桜島噴火観測表」</a>を集計して作成。爆発、または噴煙量が中量以上の噴火の回数です。「ふだん」は、この1年の1週間あたりの平均です。</li><li>これまでの灰：上の噴火の記録と、鹿児島県「桜島降灰量観測結果」をもとに Sakura-SAR が作った試作の式による推定。月ごとの合計で確かめた式で、2021〜2025年の試験では、観測とのずれは平均で約2.8倍でした。</li><li>地面の動き：だいち2号（ALOS-2）PALSAR-2 のデータを、Tellus の環境で Sakura-SAR が解析。原データの権利は JAXA にあります。</li><li>桜島の鼓動：国土地理院 GEONET 電子基準点日々の座標値を加工して作成</li><li>地形：国土地理院 標高タイルを加工して作成</li><li>活断層：防災科学技術研究所 J-SHIS</li><li>地図：© OpenStreetMap contributors</li></ul><h3>協力</h3><p>AR表示機能・立体模型：大重拓海</p><h3>この端末に残すもの</h3><p>設定と、選んだ地域だけを、この端末の中に保存します。外には送りません。</p>`],
  install: ['ホーム画面に追加する', () => `<p>ホーム画面に置くと、普通のアプリのように開けます。</p>${deferred ? '<button class="btn" id="doInstall">ホーム画面に追加する</button>' : ''}<h3>iPhone（Safari）</h3><ol><li>共有ボタン（四角から上向きの矢印）を押します。見当たらないときは「…」の中にあります。</li><li>「ホーム画面に追加」を選びます。</li><li>右上の「追加」を押します。</li></ol><h3>Android（Chrome）</h3><ol><li>右上の「⋮」を押します。</li><li>「ホーム画面に追加」または「アプリをインストール」を選びます。</li></ol>`]
};
export function openPage(k) {
  sheet(PAGES[k][0], PAGES[k][1]());
  const b = $('doInstall'); if (b) b.onclick = async () => { deferred.prompt(); await deferred.userChoice; deferred = null; $('sheet').close(); };
}
async function share() {
  const url = location.origin + location.pathname;
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) return await navigator.share({ title: '桜島防災ダッシュボード', url }); await navigator.clipboard.writeText(url); toast('URLをコピーしました'); } catch (e) { if (e.name !== 'AbortError') toast(url); }
}

export function init() {
  const side = $('side'), dim = $('dim'), btn = $('menuBtn');
  side.innerHTML = `<div class="sh"><h2>設定</h2><button class="x" aria-label="閉じる">×</button></div>
    <div><h3>文字の大きさ</h3><div class="sg" id="stSize"><button data-v="s" style="font-size:1.5rem">小</button><button data-v="m">標準</button><button data-v="l" style="font-size:2.1rem">大</button><button data-v="xl" style="font-size:2.3rem">特大</button></div></div>
    <div><h3>文字の種類</h3><div class="fo" id="stFont">${[['gothic', 'ゴシック', 'var(--font-x,sans-serif)'], ['maru', '丸ゴシック', '"Zen Maru Gothic","Hiragino Maru Gothic ProN",sans-serif'], ['mincho', '明朝', '"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif'], ['ud', 'UD（読みやすい）', '"BIZ UDPGothic",sans-serif']].map(([v, n, f]) => `<button data-v="${v}" style='font-family:${f}'><big>あ</big>${n}</button>`).join('')}</div></div>
    <div id="stColors" style="display:contents"></div>
    <div><h3>画面の色（ダークモード）</h3><div class="sg" id="stDark"><button data-v="0">白い画面</button><button data-v="1">黒い画面</button></div></div>
    <div class="ln"><button data-p="use">使い方<span>›</span></button>${standalone() ? '' : '<button data-p="install">ホーム画面に追加する<span>›</span></button>'}<button data-p="about">データの出典・このサイトについて<span>›</span></button><button data-p="share">友だちに教える<span>›</span></button><a href="https://sakura-sar.pages.dev/" target="_blank" rel="noopener">前のバージョンを見る<span>↗</span></a></div>`;
  $('stColors').append(colorBlock('main'), colorBlock('sub'));
  segment($('stSize'), S.get().size, v => S.set({ size: v })); segment($('stFont'), S.get().font, v => S.set({ font: v })); segment($('stDark'), S.get().dark ? '1' : '0', v => S.set({ dark: v === '1' }));
  // 設定が1ページに収まるまで、少しずつ縮める（小さくしすぎない）
  const fitSide = () => { if (side.hidden) return; let z = 1; side.style.zoom = 1; side.style.setProperty('--z', 1); while (z > 0.76 && (side.scrollHeight > side.clientHeight + 1 || side.scrollWidth > side.clientWidth + 1)) { z = +(z - 0.03).toFixed(2); side.style.zoom = z; side.style.setProperty('--z', z); } };   // --z は、縮めても幅を保つため
  addEventListener('resize', fitSide); addEventListener('settings', e => { if (e.detail.size || e.detail.font) setTimeout(fitSide, 30); });
  const open = (v) => { side.hidden = dim.hidden = !v; fitSide(); btn.setAttribute('aria-expanded', String(v)); v ? side.querySelector('.x').focus({ preventScroll: true }) : btn.focus({ preventScroll: true }); if (v && !$('fontsAll')) { const l = document.createElement('link'); l.id = 'fontsAll'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Zen+Maru+Gothic:wght@500&family=Noto+Serif+JP:wght@500&family=BIZ+UDPGothic&display=swap'; document.head.append(l); } };
  btn.onclick = () => open(true); dim.onclick = side.querySelector('.x').onclick = () => open(false);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !side.hidden && !$('sheet').open) open(false); });
  side.querySelectorAll('[data-p]').forEach(b => { b.onclick = () => b.dataset.p === 'share' ? share() : openPage(b.dataset.p); });
}
