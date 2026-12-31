// どの画面でも使う小さな道具
export const $ = (id) => document.getElementById(id);
export const esc = (t) => String(t ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const getJSON = async (url, opt) => { const r = await fetch(url, opt); if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); };

// 切り替えボタン（どれか1つを選ぶ）
export function segment(el, value, onChange) {
  const paint = (v) => el.querySelectorAll('button').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  el.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; paint(b.dataset.v); onChange(b.dataset.v); });
  paint(value);
  return paint;
}

export function toast(msg) {
  document.querySelector('.toast')?.remove();
  const d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = msg; document.body.append(d);
  setTimeout(() => d.remove(), 2600);
}

// 説明の窓
export function sheet(title, html) {
  const s = $('sheet');
  s.innerHTML = `<div class="sh"><h2>${esc(title)}</h2><button class="x" aria-label="閉じる">×</button></div><div class="bd">${html}</div>`;
  s.querySelector('.x').onclick = () => s.close();
  s.onclick = (e) => { if (e.target === s) s.close(); };
  s.onclose = () => { s.innerHTML = ''; };
  if (!s.open) s.showModal();
  return s.querySelector('.bd');
}

// 3D・ARの部品は大きいので、必要になったときだけ読み込む
let mvReady = null;
export const loadModelViewer = () => (mvReady ??= import('../vendor/model-viewer.min.js').catch(e => { mvReady = null; throw e; }));

const p2 = (n) => String(n).padStart(2, '0');
// 日本時間の日付（見ている人の端末の時差に左右されないように）
export const jst = (d = new Date()) => { const t = new Date(d.getTime() + 9 * 36e5); return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), h: t.getUTCHours(), w: '日月火水木金土'[t.getUTCDay()], key: `${t.getUTCFullYear()}-${p2(t.getUTCMonth() + 1)}-${p2(t.getUTCDate())}` }; };

export function makeMap(id, opt = {}) {
  const map = L.map(id, { zoomControl: false, zoomSnap: 0.25, ...opt });
  map.attributionControl.setPrefix(false);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>', maxZoom: 18 }).addTo(map);
  new ResizeObserver(() => { if (map.getContainer().offsetWidth) map.invalidateSize(); }).observe(map.getContainer());
  return map;
}
