// 画面が出る前に、保存した設定（文字の大きさ・書体・色・黒い画面）を当てる。ちらつき防止
(function () {
  var KEY = 'sakurajima-bousai-settings';
  var D = { size: 'm', font: 'gothic', main: '#2360b5', mainName: '青', mainHue: 215, sub: '#2b2b30', subName: '炭色', subHue: null, dark: false };
  var s = {};
  try { s = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { /* 保存が使えない環境では初期値 */ }
  var S = Object.assign({}, D, s);
  var FONTS = {
    gothic: ['"Hiragino Kaku Gothic ProN","Hiragino Sans","Noto Sans JP","Yu Gothic Medium","Yu Gothic",Meiryo,sans-serif', ''],
    maru: ['"Zen Maru Gothic","Hiragino Maru Gothic ProN",sans-serif', 'Zen+Maru+Gothic:wght@500;700;900'],
    mincho: ['"Noto Serif JP","Hiragino Mincho ProN","Yu Mincho",serif', 'Noto+Serif+JP:wght@500;700;900'],
    ud: ['"BIZ UDPGothic","BIZ UDGothic",sans-serif', 'BIZ+UDPGothic:wght@400;700']
  };
  var SCALE = { s: 0.88, m: 1, l: 1.16, xl: 1.34 };
  function rgb(h) { return [1, 3, 5].map(function (i) { return parseInt(h.slice(i, i + 2), 16); }); }
  function hex(a) { return '#' + a.map(function (v) { return ('0' + Math.round(Math.max(0, Math.min(255, v))).toString(16)).slice(-2); }).join(''); }
  function mix(h, k, w) { return hex(rgb(h).map(function (v, i) { return v * (1 - k) + w[i] * k; })); }
  function lum(h) { var a = rgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }
  function contrast(a, b) { var x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  // 文字が読める濃さになるまで、少しずつ濃く（薄く）する
  function readable(c, bg, to) { var o = c, i = 0; while (contrast(o, bg) < 4.5 && i++ < 20) o = mix(o, 0.12, to); return o; }
  function apply() {
    var r = document.documentElement, st = r.style;
    var dk = !!S.dark;
    st.setProperty('--acc', S.main);
    st.setProperty('--acc-f', contrast(S.main, '#ffffff') >= 3.4 ? '#ffffff' : '#2b2b30');
    st.setProperty('--acc-l', dk ? mix(S.main, 0.68, [28, 28, 33]) : mix(S.main, 0.87, [255, 255, 255]));
    st.setProperty('--acc-d', dk ? readable(S.main, '#26262b', [255, 255, 255]) : readable(S.main, '#ffffff', [0, 0, 0]));
    st.setProperty('--sub', S.sub);
    st.setProperty('--font', (FONTS[S.font] || FONTS.gothic)[0]);
    r.classList.toggle('dark', dk);
    r.classList.toggle('large', S.size === 'l' || S.size === 'xl');
    r.classList.toggle('xl', S.size === 'xl');
    var m = document.querySelector('meta[name=theme-color]'); if (m) m.content = S.sub;
    var q = (FONTS[S.font] || FONTS.gothic)[1];
    if (q && !document.getElementById('font-' + S.font)) {
      var l = document.createElement('link'); l.id = 'font-' + S.font; l.rel = 'stylesheet';
      l.href = 'https://fonts.googleapis.com/css2?family=' + q + '&display=swap'; document.head.appendChild(l);
    }
    if (S.size + S.font !== last) { last = S.size + S.font; fit(); }   // 色だけの変更では大きさを変えない（画面が揺れるため）
  }
  var last = '';
  // 画面の大きさに合わせて、全体の大きさ（1rem）を決める。スマホは幅、PCは幅と高さで決める
  // k は、文字の幅の違いなどで少しはみ出したときの縮め具合（app.js の tidy が決める）
  var k = 1;
  function fit(e) {
    if (e !== 'keep') k = 1;
    var w = window.innerWidth, h = window.innerHeight, pc = w >= 900, f;
    if (pc) f = Math.max(0.78, Math.min(1.5, Math.min(w / 1328, h / 800)));
    else f = Math.max(0.78, Math.min(1.35, Math.min(w / 448, h / 880)));
    document.documentElement.style.fontSize = (10 * f * k * (SCALE[S.size] || 1)).toFixed(3) + 'px';
    document.documentElement.style.setProperty('--base', (10 * f).toFixed(3) + 'px');
  }
  window.addEventListener('resize', fit);
  window.shrink = function () { if (k <= 0.9) return false; k -= 0.015; fit('keep'); return true; };
  window.Settings = {
    get: function () { return Object.assign({}, S); }, defaults: D, contrast: contrast,
    set: function (o) { Object.assign(S, o); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 保存できなくても画面には反映 */ } apply(); window.dispatchEvent(new CustomEvent('settings', { detail: o })); }
  };
  apply();
})();
