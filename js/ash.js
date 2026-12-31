// 降ったかもしれない灰の推定（Sakura-SAR の試作の式）
// 噴火1回ごとに「噴煙が高いほど多く、火口から遠いほど少なく、流れた向きほど多い」として足し合わせる。
// 係数（data/ash_model.json）は 2012〜2020年の県の降灰量（月ごと）に合わせて決めたもの。
// 月ごとの合計で確かめた式なので、画面でも「30日間の合計」で使う。予報ではない。
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
let M = null;
export const setModel = (m) => { M = m; };

export function weights(rows) {
  const p = M.params[4], w = new Array(9).fill(0); let unknown = 0;
  const hs = rows.map(r => r[2]).filter(Boolean).sort((a, b) => a - b), n = hs.length;
  const med = n ? (n % 2 ? hs[(n - 1) / 2] : (hs[n / 2 - 1] + hs[n / 2]) / 2) : 1000;
  for (const [, , h, d] of rows) {
    const x = Math.min(Math.max((h || med) / 1000, 0.2), 6) ** p, i = DIRS.indexOf(d);
    if (i >= 0) w[i] += x; else if (d === 'T') w[8] += x; else unknown += x;
  }
  const s = w.reduce((a, b) => a + b, 0);
  return w.map(v => v + (s > 0 ? v / s : 1 / 9) * unknown);
}
const polar = (lat, lng) => {
  const dy = (lat - M.vent[0]) * 111, dx = (lng - M.vent[1]) * 111 * Math.cos(M.vent[0] * Math.PI / 180);
  return [Math.hypot(dx, dy), (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360];
};
export function amount(w, lat, lng) {   // その地点の合計（g/m²の目安）
  const [c, k, sig, iso] = M.params; let [r, th] = polar(lat, lng); r = Math.max(r, 1);
  let K = 0, sum = 0;
  for (let j = 0; j < 8; j++) { let a = Math.abs(th - j * 45); a = Math.min(a, 360 - a); K += w[j] * Math.exp(-0.5 * (a / sig) ** 2); sum += w[j]; }
  return Math.exp(c) * r ** -k * (K + w[8] + Math.abs(iso) * sum);
}
export const LEVELS = [
  { min: 300, label: '多い', col: [160, 72, 30, 0.76] },
  { min: 30, label: '少しある', col: [226, 146, 80, 0.66] },
  { min: 10, label: '少ない', col: [245, 215, 170, 0.55] }
];
export const levelOf = (g) => LEVELS.find(l => g >= l.min) || null;
export const CRATER_KM = 2;   // 火口のまわりは式の対象外（立入禁止の範囲）

// 塗った画像を作る（bounds = [[南,西],[北,東]]）。縦はメルカトル図法に合わせる
export function paint(rows, bounds, W = 420, linear = false) {
  const w = weights(rows), [[s, we], [n, e]] = bounds;
  const my = (la) => Math.log(Math.tan(Math.PI / 4 + la * Math.PI / 360)), inv = (y) => (2 * Math.atan(Math.exp(y)) - Math.PI / 2) * 180 / Math.PI;
  const H = Math.round(W * (my(n) - my(s)) / ((e - we) * Math.PI / 180)), cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d'), im = cx.createImageData(W, H), any = rows.length > 0;
  for (let y = 0, i = 0; y < H; y++) {
    const f = (y + 0.5) / H, la = linear ? n - f * (n - s) : inv(my(n) - f * (my(n) - my(s)));
    for (let x = 0; x < W; x++, i += 4) {
      const lo = we + (x + 0.5) / W * (e - we);
      let c = null;
      if (polar(la, lo)[0] < CRATER_KM) c = [120, 120, 124, 0.62];
      else if (any) { const l = levelOf(amount(w, la, lo)); if (l) c = l.col; }
      if (c) { im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = c[3] * 255; }
    }
  }
  cx.putImageData(im, 0, 0);
  return cv;
}
