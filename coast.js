// Kıyı çizgisi ve kara kontrolü (OpenStreetMap kökenli ~1 km kara poligonları, @geo-maps/earth-lands-1km).
// Dünya 0.1° hücrelere bölünür: her hücre "deniz", "kara" ya da "kıyı" (içinden kıyı çizgisi geçen) olur.
// Kıyı hücrelerinde gerçek kıyı çizgisi kenarlarıyla kesin hesap yapılır; böylece
// dar geçitler (İstanbul Boğazı) ve küçük adalar (Ege adaları) doğru görülür.
// Kara verisi: OpenStreetMap kıyı çizgisinden üretilmiş ~1 km çözünürlüklü kara poligonları
// (@geo-maps/earth-lands-1km). Natural Earth'te olmayan küçük adaları da (ör. Ege adaları) içerir.
// Telefon (web) sürümünde dizin önceden hazırlanmış ikili dosyadan gelir (globalThis.__LANDIDX, tools/build-web.js)
const PRE = typeof globalThis !== 'undefined' && globalThis.__LANDIDX;

const RES = 0.1, W = 3600, H = 1800;
const SEA = 0, LAND = 1, MIXED = 2;
const state = new Uint8Array(W * H);      // hücre durumu
const centerLand = new Uint8Array(W * H); // hücre merkezi karada mı
const cellEdges = new Map();              // kıyı hücresi -> kenar indeksleri
let edges, NE;
const col = x => Math.min(W - 1, Math.max(0, Math.floor((x + 180) / RES)));
const row = y => Math.min(H - 1, Math.max(0, Math.floor((90 - y) / RES)));

// Bir doğru parçasının geçtiği hücreler (Amanatides-Woo ızgara yürüyüşü)
function cellsOnSegment(x1, y1, x2, y2, visit) {
  let c = col(x1), r = row(y1);
  const c2 = col(x2), r2 = row(y2);
  const dx = x2 - x1, dy = y2 - y1;
  const stepC = dx > 0 ? 1 : -1, stepR = dy > 0 ? -1 : 1;
  const tDC = dx !== 0 ? Math.abs(RES / dx) : Infinity, tDR = dy !== 0 ? Math.abs(RES / dy) : Infinity;
  const cellX = -180 + c * RES, cellYTop = 90 - r * RES;
  let tMC = dx > 0 ? (cellX + RES - x1) / dx : dx < 0 ? (cellX - x1) / dx : Infinity;
  let tMR = dy > 0 ? (cellYTop - y1) / dy : dy < 0 ? (cellYTop - RES - y1) / dy : Infinity;
  for (let guard = 0; guard < 200000; guard++) {
    if (visit(r * W + c) === false) return false;
    if (c === c2 && r === r2) break;
    if (tMC < tMR) { if (tMC > 1) break; c += stepC; tMC += tDC; if (c < 0 || c >= W) break; }
    else { if (tMR > 1) break; r += stepR; tMR += tDR; if (r < 0 || r >= H) break; }
  }
  return true;
}

buildIndex();

function buildIndex() {
if (PRE) { edges = PRE.edges; NE = edges.length / 4; } else {
const LANDDATA = require('@geo-maps/earth-lands-1km/map.geo.json');
const E = []; // düz dizi: x1,y1,x2,y2
// Tarih çizgisini geçen halkalar (Fiji, Çukotka) boylamları sürekli olacak şekilde açılır ve
// taşan kısım için ±360° kaydırılmış bir kopya eklenir; böylece sahte "dünya genişliğinde" kenar oluşmaz.
for (const g of LANDDATA.geometries) {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  for (const poly of polys) for (const ring of poly) {
    const u = [ring[0].slice()];
    for (let i = 1; i < ring.length; i++) {
      let x = ring[i][0]; const px = u[i - 1][0];
      while (x - px > 180) x -= 360; while (px - x > 180) x += 360;
      u.push([x, ring[i][1]]);
    }
    const closes = Math.abs(u[u.length - 1][0] - u[0][0]) < 180;
    const pts = closes ? u : ring;
    let minX = Infinity, maxX = -Infinity;
    for (const p of pts) { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); }
    const shifts = [0];
    if (closes && maxX > 180) shifts.push(-360);
    if (closes && minX < -180) shifts.push(360);
    for (const sh of shifts) for (let i = 0, n = pts.length; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      if (a[0] === b[0] && a[1] === b[1]) continue;
      if (Math.abs(a[0] - b[0]) > 180) continue; // açılamayan halkada (Antarktika) dikiş kenarı
      E.push(a[0] + sh, a[1], b[0] + sh, b[1]);
    }
  }
}
edges = Float64Array.from(E);
NE = edges.length / 4;
}

for (let e = 0; e < NE; e++) {
  const o = e * 4;
  let x1 = edges[o], y1 = edges[o + 1], x2 = edges[o + 2], y2 = edges[o + 3];
  // Kenarı -180..180 aralığına kırp
  if ((x1 < -180 && x2 < -180) || (x1 > 180 && x2 > 180)) continue;
  for (const lim of [-180, 180]) {
    const out1 = lim < 0 ? x1 < lim : x1 > lim, out2 = lim < 0 ? x2 < lim : x2 > lim;
    if (out1 && !out2) { y1 = y1 + (y2 - y1) * (lim - x1) / (x2 - x1); x1 = lim; }
    else if (out2 && !out1) { y2 = y1 + (y2 - y1) * (lim - x1) / (x2 - x1); x2 = lim; }
  }
  cellsOnSegment(x1, y1, x2, y2, id => {
    let l = cellEdges.get(id); if (!l) cellEdges.set(id, l = []);
    l.push(e);
  });
}

// Hücre merkezlerini tek-çift kuralıyla doldur (satır satır)
{
  const rowEdges = Array.from({ length: H }, () => []);
  for (let e = 0; e < NE; e++) {
    const o = e * 4, y1 = edges[o + 1], y2 = edges[o + 3];
    if (y1 === y2) continue;
    const r1 = Math.ceil((90 - Math.max(y1, y2)) / RES - 0.5), r2 = Math.floor((90 - Math.min(y1, y2)) / RES - 0.5);
    for (let r = Math.max(0, r1 - 1); r <= Math.min(H - 1, r2 + 1); r++) rowEdges[r].push(e); // ±1 satır pay: kayan nokta sınır hataları
  }
  for (let r = 0; r < H; r++) {
    const y = 90 - (r + 0.5) * RES, xs = [];
    for (const e of rowEdges[r]) {
      const o = e * 4, x1 = edges[o], y1 = edges[o + 1], x2 = edges[o + 2], y2 = edges[o + 3];
      if ((y1 > y) !== (y2 > y)) xs.push(x1 + (y - y1) * (x2 - x1) / (y2 - y1));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const c1 = Math.max(0, Math.ceil((xs[k] + 180) / RES - 0.5)), c2 = Math.min(W - 1, Math.floor((xs[k + 1] + 180) / RES - 0.5));
      for (let c = c1; c <= c2; c++) centerLand[r * W + c] = 1;
    }
  }
}
for (let i = 0; i < W * H; i++) state[i] = cellEdges.has(i) ? MIXED : centerLand[i] ? LAND : SEA;
}

// İki doğru parçası kesişiyor mu
function cross(ax, ay, bx, by, cx, cy, dx, dy) {
  const d1 = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const d2 = (bx - ax) * (dy - ay) - (by - ay) * (dx - ax);
  const d3 = (dx - cx) * (ay - cy) - (dy - cy) * (ax - cx);
  const d4 = (dx - cx) * (by - cy) - (dy - cy) * (bx - cx);
  return ((d1 > 0) !== (d2 > 0)) && ((d3 > 0) !== (d4 > 0));
}

const norm = x => ((x + 540) % 360) - 180;

function isLand(x, y) {
  x = norm(x);
  const id = row(y) * W + col(x), s = state[id];
  if (s !== MIXED) return s === LAND;
  const cx = -180 + (col(x) + 0.5) * RES, cy = 90 - (row(y) + 0.5) * RES;
  let inside = centerLand[id] === 1;
  for (const e of cellEdges.get(id)) {
    const o = e * 4;
    if (cross(cx, cy, x, y, edges[o], edges[o + 1], edges[o + 2], edges[o + 3])) inside = !inside;
  }
  return inside;
}

// p-q doğru parçası kıyı çizgisini kesiyor ya da karadan geçiyor mu?
function crossesLand(p, q) {
  let [x1, y1] = p, [x2, y2] = q;
  while (x1 > 180 && x2 > 180) { x1 -= 360; x2 -= 360; }
  while (x1 < -180 && x2 < -180) { x1 += 360; x2 += 360; }
  for (const edge of [180, -180]) { // tarih çizgisini geçen parça: ikiye böl
    if ((x1 > edge) !== (x2 > edge) && Math.max(x1, x2) > 180 === (edge === 180) && (Math.max(x1, x2) > 180 || Math.min(x1, x2) < -180)) {
      const t = (edge - x1) / (x2 - x1), ym = y1 + (y2 - y1) * t, sh = edge === 180 ? -360 : 360;
      const outside1 = edge === 180 ? x1 > 180 : x1 < -180;
      return outside1
        ? crossesLand([x1 + sh, y1], [edge + sh, ym]) || crossesLand([edge, ym], [x2, y2])
        : crossesLand([x1, y1], [edge, ym]) || crossesLand([edge + sh, ym], [x2 + sh, y2]);
    }
  }
  const seen = new Set();
  const ok = cellsOnSegment(x1, y1, x2, y2, id => {
    const s = state[id];
    if (s === LAND) return false;
    if (s === SEA) return true;
    for (const e of cellEdges.get(id)) {
      if (seen.has(e)) continue; seen.add(e);
      const o = e * 4;
      if (cross(x1, y1, x2, y2, edges[o], edges[o + 1], edges[o + 2], edges[o + 3])) return false;
    }
    return true;
  });
  return !ok;
}

module.exports = { isLand, crossesLand, cross, _index: () => ({ edges, state, centerLand, cellEdges, NE }) };
