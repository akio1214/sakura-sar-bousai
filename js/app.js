// 桜島防災ダッシュボード（バージョン2）の入り口。タブの切り替えとURL（#today #learn/L1 #pulse #ground）
import { $ } from './util.js';
import { icon } from './icons.js';
import * as today from './today.js';
import * as learn from './learn.js';
import * as pulse from './pulse.js';
import * as ground from './ground.js';
import * as settings from './settings.js';
const TABS = [['today', 'きょうの桜島'], ['learn', 'まなぶ'], ['pulse', '桜島の鼓動'], ['ground', '地面の動き']];
const go = (tab, id) => { const h = '#' + tab + (id ? '/' + id : ''); location.hash === h ? route() : location.hash = h; };

$('tabs').innerHTML = TABS.map(([k, n]) => `<button role="tab" id="t-${k}" aria-controls="v-${k}" data-k="${k}">${icon(k)}<span>${n}</span></button>`).join('');
$('tabs').onclick = (e) => { const b = e.target.closest('button'); if (b) go(b.dataset.k); };
$('tabs').onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; const i = TABS.findIndex(t => t[0] === document.activeElement.dataset.k); const n = TABS[(i + d + 4) % 4][0]; go(n); $('t-' + n).focus(); };

// 文字「小」「標準」のとき、少しだけ縦にはみ出すなら、全体をわずかに縮めて1画面に収める（最大1割）
function tidy() {
  if (document.documentElement.classList.contains('large')) return;
  const v = document.querySelector('.view:not([hidden])'); if (!v) return;
  if (v.scrollHeight - v.clientHeight > v.clientHeight * 0.13) return;   // もともと収まらない画面では縮めない
  while (v.scrollHeight > v.clientHeight + 1 && window.shrink());
}
let tm; const later = () => { clearTimeout(tm); tm = setTimeout(tidy, 60); };
addEventListener('resize', later); addEventListener('settings', e => { if (e.detail.size || e.detail.font) later(); }); document.fonts?.ready.then(later);
new MutationObserver(later).observe(document.querySelector('main'), { subtree: true, childList: true, attributes: true, attributeFilter: ['hidden'] });

function route() {
  const [k0, id] = location.hash.slice(1).split('/'), k = TABS.some(t => t[0] === k0) ? k0 : 'today';
  TABS.forEach(([t]) => { const on = t === k; $('v-' + t).hidden = !on; $('t-' + t).setAttribute('aria-selected', String(on)); $('t-' + t).tabIndex = on ? 0 : -1; });
  if (k !== 'pulse') pulse.stop();
  if (k === 'today') today.show(); if (k === 'learn') learn.show(id); if (k === 'ground') ground.show();
}
settings.init();
today.init({ go });
learn.init({ go, openGround: (s) => { go('ground'); setTimeout(() => ground.open(s), 80); } });
pulse.init(); ground.init();
addEventListener('hashchange', route); route();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { /* 使えなくても表示はできる */ });
