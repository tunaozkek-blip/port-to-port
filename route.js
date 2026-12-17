// Basit deniz rotası
// - Ağ: Eurostat MARNET deniz yolu ağı (searoute-js paketindeki veri)
// - Ağın +360° kaydırılmış bir kopyası eklenir; rotalar 180° boylamını (Pasifik) geçebilir
// - Limanlar, yakınlarındaki ve arada kara olmayan ağ noktalarına bağlanır
// - Dijkstra ile en kısa yol bulunur; kara girmeyen düz kısaltmalarla sadeleştirilir
// - Hâlâ karadan geçen parçalar (ör. İstanbul Boğazı'ndaki kaba ağ çizgileri) ince bir ızgarada
//   yeniden aranarak suyun içinden geçecek şekilde düzeltilir
// - Boğazlar/kanallar "kapı" çizgileriyle tanımlıdır; kapatılan kapıdan rota geçmez
// Görselleştirme içindir; seyir planlaması için kullanılmaz.
const marnet = require('searoute-js/data/marnet_densified.json');
const { isLand, crossesLand, cross } = require('./coast');

const R = 6371.0088;
function km([lon1, lat1], [lon2, lat2]) {
  const r = Math.PI / 180, dLat = (lat2 - lat1) * r, dLon = (lon2 - lon1) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

// ---------- Boğazlar ve kanallar ----------
// gate: boğazın en dar yerinden geçen, iki ucu karada olan çizgi [[lon,lat],[lon,lat]]
// at: haritadaki düğmenin yeri [lat, lon]
const STRAITS = [
  { id: 'bosphorus', name: 'İstanbul Boğazı', name_en: 'Bosphorus', at: [41.12, 29.07], gate: [[29.0, 41.10], [29.12, 41.06]] },
  { id: 'dardanelles', name: 'Çanakkale Boğazı', name_en: 'Dardanelles', at: [40.15, 26.40], gate: [[26.33, 40.19], [26.47, 40.10]] },
  { id: 'gibraltar', name: 'Cebelitarık Boğazı', name_en: 'Strait of Gibraltar', at: [35.95, -5.60], gate: [[-5.6, 36.2], [-5.6, 35.7]] },
  { id: 'suez', name: 'Süveyş Kanalı', name_en: 'Suez Canal', at: [30.60, 32.33], gate: [[32.0, 30.6], [32.6, 30.6]] },
  { id: 'babelmandeb', name: 'Babülmendep Boğazı', name_en: 'Bab-el-Mandeb', at: [12.60, 43.40], gate: [[43.2, 12.4], [43.6, 12.8]] },
  { id: 'hormuz', name: 'Hürmüz Boğazı', name_en: 'Strait of Hormuz', at: [26.55, 56.45], gate: [[56.35, 26.2], [56.35, 27.5]] },
  { id: 'malacca', name: 'Malakka Boğazı', name_en: 'Strait of Malacca', at: [2.20, 101.45], gate: [[101.9, 2.7], [101.2, 1.6]] },
  { id: 'panama', name: 'Panama Kanalı', name_en: 'Panama Canal', at: [9.15, -79.73], gate: [[-79.85, 9.05], [-79.6, 9.25]] },
  { id: 'dover', name: 'Manş (Dover) Boğazı', name_en: 'Strait of Dover', at: [51.0, 1.45], gate: [[1.2, 51.2], [1.95, 50.85]] }
];
const gateIndex = Object.fromEntries(STRAITS.map((s, i) => [s.id, i]));

// ---------- Riskli bölgeler ----------
// Kapatılınca rota bölgenin içine girmez. Kalkış/varış limanı bölgenin içindeyse o bölge o bacak için yok sayılır.
// poly: [[lon, lat], ...] (kabaca çizilmiş; kara kısımları önemsiz). at: haritadaki düğme [lat, lon]
const ZONES = [
  { id: 'redsea', name: 'Güney Kızıldeniz ve Aden Körfezi', name_en: 'Southern Red Sea & Gulf of Aden', risk: 'houthi', at: [16.6, 40.3],
    poly: [[36.8, 20.2], [41.2, 20.2], [44.2, 15.4], [46.5, 14.2], [51.6, 14.6], [51.6, 11.4], [44.0, 10.3], [42.6, 11.0], [38.4, 16.0], [36.8, 18.0]] },
  { id: 'somalia', name: 'Somali açıkları (korsanlık)', name_en: 'Off Somalia (piracy)', risk: 'piracy', at: [7.0, 55.0],
    poly: [[51.6, 14.6], [56.5, 14.6], [62.5, 10.0], [62.5, 0.0], [52.0, -4.5], [41.5, -2.0], [51.6, 11.4]] },
  { id: 'guinea', name: 'Gine Körfezi (korsanlık)', name_en: 'Gulf of Guinea (piracy)', risk: 'piracy', at: [2.2, 4.0],
    poly: [[-3.5, 5.0], [1.5, 6.1], [4.5, 6.2], [8.8, 4.3], [9.8, 3.6], [9.8, -1.5], [-3.5, -1.5]] },
  { id: 'blacksea_n', name: 'Kuzey Karadeniz (savaş riski)', name_en: 'Northern Black Sea (war risk)', risk: 'war', at: [45.6, 32.5],
    poly: [[29.6, 46.9], [33.0, 47.4], [36.5, 47.4], [39.6, 47.4], [39.6, 45.0], [36.8, 44.5], [33.4, 44.1], [31.0, 44.7], [29.6, 45.3]] }
];
const zoneIndex = Object.fromEntries(ZONES.map((z, i) => [z.id, i]));
for (const z of ZONES) {
  const xs = z.poly.map(p => p[0]), ys = z.poly.map(p => p[1]);
  z.bb = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}
function inPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
// Nokta bölgede mi (kaydırılmış +360 kopyalar için de)
function inZone(i, x, y) {
  const z = ZONES[i];
  for (const s of [0, 360]) {
    const px = x - s;
    if (px >= z.bb[0] && px <= z.bb[2] && y >= z.bb[1] && y <= z.bb[3] && inPoly(px, y, z.poly)) return true;
  }
  return false;
}
// Nokta bölgenin içinde ya da ~100 km yakınında mı (bölge kıyısındaki limanlar)
function nearZone(i, x, y) {
  if (inZone(i, x, y)) return true;
  const k = Math.cos(y * Math.PI / 180) || 1;
  for (let a = 0; a < 16; a++) { const t = a * Math.PI / 8; if (inZone(i, x + Math.cos(t) * 0.9 / k, y + Math.sin(t) * 0.9)) return true; }
  return false;
}
// Doğru parçası bölgeye giriyor mu
function segInZone(i, p, q) {
  if (inZone(i, p[0], p[1]) || inZone(i, q[0], q[1])) return true;
  const z = ZONES[i];
  for (const s of [0, 360]) {
    const x0 = Math.min(p[0], q[0]) - s, x1 = Math.max(p[0], q[0]) - s;
    if (x1 < z.bb[0] || x0 > z.bb[2] || Math.max(p[1], q[1]) < z.bb[1] || Math.min(p[1], q[1]) > z.bb[3]) continue;
    for (let k = 0, j = z.poly.length - 1; k < z.poly.length; j = k++) {
      const [ax, ay] = z.poly[j], [bx, by] = z.poly[k];
      if (cross(p[0] - s, p[1], q[0] - s, q[1], ax, ay, bx, by)) return true;
    }
  }
  return false;
}
function zoneMask(p, q) { let m = 0; for (let i = 0; i < ZONES.length; i++) if (segInZone(i, p, q)) m |= 1 << i; return m; }

// Doğru parçası hangi kapıyı kesiyor (-1: hiçbiri). Kaydırılmış (+360) kopyalar için de bakar.
function gateOf(p, q) {
  for (let i = 0; i < STRAITS.length; i++) {
    const [[ax, ay], [bx, by]] = STRAITS[i].gate;
    for (const s of [0, 360]) if (cross(p[0], p[1], q[0], q[1], ax + s, ay, bx + s, by)) return i;
  }
  return -1;
}
function crossesClosed(p, q, closed) {
  if (closed.zones) for (let i = 0; i < ZONES.length; i++) if ((closed.zones >> i) & 1 && segInZone(i, p, q)) return true;
  if (!closed.size) return false;
  for (const i of closed) {
    const [[ax, ay], [bx, by]] = STRAITS[i].gate;
    for (const s of [0, 360]) if (cross(p[0], p[1], q[0], q[1], ax + s, ay, bx + s, by)) return true;
  }
  return false;
}

// MARNET'te bazı kıyı limanları yalnızca uzak bir merkeze bağlı; birkaç kısa kıyı bağlantısı ekle
const EXTRA_EDGES = [
  [[36.39, 41.41], [38.43, 41.41]], // Samsun açığı -> Karadeniz kıyı hattı
  [[39.71, 41.12], [38.43, 41.41]], // Trabzon açığı -> kıyı hattı (batı)
  [[39.71, 41.12], [40.54, 41.44]]  // Trabzon açığı -> kıyı hattı (doğu)
];

// ---------- Grafı kur ----------
const key = (x, y) => Math.round(x * 1e4) + ',' + Math.round(y * 1e4);
const coords = [], idOf = new Map(), adj = []; // adj: düğüm -> [[komşu, km, kapı], ...]
function node(c) {
  const k = key(c[0], c[1]);
  let id = idOf.get(k);
  if (id === undefined) { id = coords.length; idOf.set(k, id); coords.push(c); adj.push([]); }
  return id;
}
function edge(a, b) {
  if (a === b) return;
  const d = km(coords[a], coords[b]), g = gateOf(coords[a], coords[b]), z = zoneMask(coords[a], coords[b]);
  adj[a].push([b, d, g, z]); adj[b].push([a, d, g, z]);
}
const lines = marnet.features.map(f => f.geometry.coordinates);
const nearestRaw = c => { let best = c, bd = Infinity; for (const l of lines) for (const p of l) { const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2; if (d < bd) { bd = d; best = p; } } return best; };
for (const [a, b] of EXTRA_EDGES) lines.push([nearestRaw(a), nearestRaw(b)]);
for (const shift of [0, 360]) for (const l of lines) {
  for (let i = 1; i < l.length; i++) edge(node([l[i - 1][0] + shift, l[i - 1][1]]), node([l[i][0] + shift, l[i][1]]));
}

// Ana (en büyük) bağlı ağ
const comp = new Int32Array(coords.length).fill(-1);
let mainComp = 0, bestSize = 0;
for (let s = 0, c = 0; s < coords.length; s++) {
  if (comp[s] !== -1) continue;
  let size = 0; const st = [s]; comp[s] = c;
  while (st.length) { const u = st.pop(); size++; for (const [v] of adj[u]) if (comp[v] === -1) { comp[v] = c; st.push(v); } }
  if (size > bestSize) { bestSize = size; mainComp = c; }
  c++;
}
const candidates = [];
for (let i = 0; i < coords.length; i++) if (comp[i] === mainComp) candidates.push(i);

// ---------- Yardımcılar ----------
const clear = (p, q, closed) => km(p, q) <= 2500 && !crossesLand(p, q) && !crossesClosed(p, q, closed);

// Karada kalan liman noktasını en yakın deniz noktasına taşı
function seaPoint(p) {
  if (!isLand(p[0], p[1])) return p;
  const k = Math.cos(p[1] * Math.PI / 180);
  for (let r = 1; r <= 60; r++) {
    const d = r * 0.003;
    for (let i = 0; i < 16 * r; i++) {
      const t = (i / (16 * r)) * 2 * Math.PI, q = [p[0] + d * Math.cos(t) / k, p[1] + d * Math.sin(t)];
      if (!isLand(q[0], q[1])) return q;
    }
  }
  return p;
}

// Limanı ağa bağla: yakın (300 km), arası açık deniz olan en yakın 12 düğüm
function attach(p, closed) {
  const near = [];
  for (const i of candidates) {
    const c = coords[i];
    if (Math.abs(c[0] - p[0]) > 6 || Math.abs(c[1] - p[1]) > 4) continue;
    const d = km(p, c); if (d < 300) near.push([i, d]);
  }
  near.sort((a, b) => a[1] - b[1]);
  const ok = [];
  for (const n of near) { if (clear(p, coords[n[0]], closed)) ok.push(n); if (ok.length >= 12) break; }
  if (ok.length) return ok;
  // Açık bağlantı yoksa (ör. uzun koy içindeki liman) en yakın 3 düğüme izin ver; çizgi sonra düzeltilir
  return near.filter(([i]) => !crossesClosed(p, coords[i], closed)).slice(0, 3);
}

// ---------- Dijkstra ----------
function dijkstra(sources, targets, closed) {
  const dist = new Float64Array(coords.length).fill(Infinity), prev = new Int32Array(coords.length).fill(-1);
  const tgt = new Map();
  for (const [i, d, tag] of targets) if (!tgt.has(i) || tgt.get(i)[0] > d) tgt.set(i, [d, tag]);
  const heap = [];
  const push = (d, i) => { heap.push([d, i]); let k = heap.length - 1; while (k) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top; };
  const srcTag = new Map();
  for (const [i, d, tag] of sources) if (d < dist[i]) { dist[i] = d; srcTag.set(i, tag); push(d, i); }
  let best = Infinity, bestEnd = -1, bestTag = null;
  while (heap.length) {
    const [d, u] = pop();
    if (d > dist[u]) continue;
    if (d >= best) break;
    const t = tgt.get(u);
    if (t && d + t[0] < best) { best = d + t[0]; bestEnd = u; bestTag = t[1]; }
    for (const [v, w, g, z] of adj[u]) {
      if (g >= 0 && closed.has(g)) continue;
      if (z & closed.zones) continue;
      if (d + w < dist[v]) { dist[v] = d + w; prev[v] = u; push(d + w, v); }
    }
  }
  if (bestEnd < 0) return null;
  const path = []; for (let u = bestEnd; u !== -1; u = prev[u]) path.push(u);
  path.reverse();
  return { path, endTag: bestTag, startTag: srcTag.get(path[0]) ?? 0 };
}

// "İp germe": araya kara girmiyorsa dolambaçları düz çizgiyle kısalt
function pull(cs, closed) {
  const out = [cs[0]];
  for (let i = 0; i < cs.length - 1;) {
    let j = Math.min(cs.length - 1, i + 80);
    while (j > i + 1 && !clear(cs[i], cs[j], closed)) j--;
    out.push(cs[j]); i = j;
  }
  return out;
}

// ---------- Karadan geçen parçayı ince ızgarada yeniden çiz (A*) ----------
function repair(p, q, closed) {
  const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
  if (km(p, q) > 1500) return null;
  const m = Math.max(0.08, len * 0.4);
  const x0 = Math.min(p[0], q[0]) - m, y0 = Math.min(p[1], q[1]) - m;
  const x1 = Math.max(p[0], q[0]) + m, y1 = Math.max(p[1], q[1]) + m;
  const s = Math.min(0.06, Math.max(0.002, Math.max(x1 - x0, y1 - y0) / 300));
  const nx = Math.ceil((x1 - x0) / s), ny = Math.ceil((y1 - y0) / s);
  if (nx * ny > 400000) return null;
  const sea = new Int8Array(nx * ny).fill(-1); // -1 bilinmiyor, 0 kara, 1 deniz
  const cx = i => x0 + (i % nx + 0.5) * s, cy = i => y0 + (Math.floor(i / nx) + 0.5) * s;
  const zoneHit = (x, y) => { if (closed.zones) for (let k = 0; k < ZONES.length; k++) if ((closed.zones >> k) & 1 && inZone(k, x, y)) return true; return false; };
  const isSea = i => { if (sea[i] < 0) sea[i] = isLand(cx(i), cy(i)) || zoneHit(cx(i), cy(i)) ? 0 : 1; return sea[i] === 1; };
  const cellOf = ([x, y]) => Math.min(ny - 1, Math.floor((y - y0) / s)) * nx + Math.min(nx - 1, Math.floor((x - x0) / s));
  const nearestSea = c => {
    if (isSea(c)) return c;
    const ix = c % nx, iy = Math.floor(c / nx);
    for (let r = 1; r < 15; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const x = ix + dx, y = iy + dy; if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      if (isSea(y * nx + x)) return y * nx + x;
    }
    return -1;
  };
  const a = nearestSea(cellOf(p)), b = nearestSea(cellOf(q));
  if (a < 0 || b < 0) return null;
  const g = new Float64Array(nx * ny).fill(Infinity), from = new Int32Array(nx * ny).fill(-1);
  const bx = b % nx, by = Math.floor(b / nx);
  const h = i => Math.hypot(i % nx - bx, Math.floor(i / nx) - by);
  const heap = [];
  const push = (f, i) => { heap.push([f, i]); let k = heap.length - 1; while (k) { const pp = (k - 1) >> 1; if (heap[pp][0] <= heap[k][0]) break; [heap[pp], heap[k]] = [heap[k], heap[pp]]; k = pp; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let mm = k; if (l < heap.length && heap[l][0] < heap[mm][0]) mm = l; if (r < heap.length && heap[r][0] < heap[mm][0]) mm = r; if (mm === k) break; [heap[mm], heap[k]] = [heap[k], heap[mm]]; k = mm; } } return top; };
  g[a] = 0; push(h(a), a);
  const D = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  let found = false;
  while (heap.length) {
    const [, u] = pop();
    if (u === b) { found = true; break; }
    const ux = u % nx, uy = Math.floor(u / nx);
    for (const [dx, dy, w] of D) {
      const x = ux + dx, y = uy + dy; if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
      const v = y * nx + x;
      if (!isSea(v)) continue;
      if (dx && dy && (!isSea(uy * nx + x) || !isSea(y * nx + ux))) continue;
      if (g[u] + w < g[v] && crossesLand([cx(u), cy(u)], [cx(v), cy(v)])) continue; // ince adacık/burun
      if (g[u] + w < g[v]) { g[v] = g[u] + w; from[v] = u; push(g[v] + h(v), v); }
    }
  }
  if (!found) return null;
  const cells = []; for (let u = b; u !== -1; u = from[u]) cells.push([cx(u), cy(u)]);
  cells.reverse();
  for (let i = 1; i < cells.length; i++) if (crossesClosed(cells[i - 1], cells[i], closed)) return null;
  // Izgara adımlarını sadeleştir
  const out = [cells[0]];
  for (let i = 0; i < cells.length - 1;) {
    let j = cells.length - 1;
    while (j > i + 1 && (crossesLand(cells[i], cells[j]) || crossesClosed(cells[i], cells[j], closed))) j--;
    out.push(cells[j]); i = j;
  }
  return [p, ...out, q];
}

function fixLandSegments(cs, closed) {
  // Uzun parçaları böl (çok uzun parça ızgarada onarılamaz)
  const split = [cs[0]];
  for (let i = 1; i < cs.length; i++) {
    const p = cs[i - 1], q = cs[i], n = Math.ceil(km(p, q) / 500);
    for (let k = 1; k < n; k++) split.push([p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n]);
    split.push(q);
  }
  // Karada kalan ara noktaları (ağın küçük adalara düşen düğümleri) çıkar
  const pts = [split[0]];
  for (let i = 1; i < split.length - 1; i++) {
    const v = split[i];
    if (isLand(v[0], v[1])) {
      const r = repair(pts[pts.length - 1], split[i + 1], closed);
      if (r && r.every((c, k) => !k || !crossesLand(r[k - 1], c))) { pts.push(...r.slice(1, -1)); continue; }
    }
    pts.push(v);
  }
  pts.push(split[split.length - 1]);
  const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const p = out[out.length - 1], q = pts[i];
    if (crossesLand(p, q)) {
      const r = repair(p, q, closed);
      if (r) { out.push(...r.slice(1)); continue; }
    }
    out.push(q);
  }
  return out;
}

// Dolambaçlı köşeleri (ör. limana girerken açık denizdeki bir ağ noktasına gidip dönme) ince ızgarayla düzelt
function smoothDetours(cs, closed) {
  let out = cs.slice();
  for (let pass = 0; pass < 2; pass++) {
    const res = [out[0]];
    for (let i = 1; i < out.length - 1; i++) {
      const u = res[res.length - 1], v = out[i], w = out[i + 1];
      const direct = km(u, w), via = km(u, v) + km(v, w);
      if (direct < 300 && via > direct * 1.25) {
        const r = repair(u, w, closed);
        if (r && lineKm(r) < via * 0.97 && r.every((c, k) => !k || !crossesLand(r[k - 1], c))) { res.push(...r.slice(1, -1)); continue; }
      }
      res.push(v);
    }
    res.push(out[out.length - 1]);
    out = res;
  }
  return out;
}

const lineKm = cs => cs.reduce((s, c, i) => (i ? s + km(cs[i - 1], c) : 0), 0);

// a, b: {lat, lon}; closedIds: kapalı boğaz kimlikleri
// Döner: {coordinates: [[lon, lat], ...] (-180..180), km, nm, straits: [geçilen boğaz kimlikleri]} ya da null
function seaRoute(a, b, closedIds = []) {
  const closed = new Set(closedIds.map(id => gateIndex[id]).filter(i => i !== undefined));
  const A = seaPoint([a.lon, a.lat]), B = seaPoint([b.lon, b.lat]);
  closed.zones = 0;
  const ignoredZones = [];
  for (const id of closedIds) {
    const i = zoneIndex[id]; if (i === undefined) continue;
    // Liman bölgenin içindeyse o bölgeden kaçınmak mümkün değil
    if (nearZone(i, A[0], A[1]) || nearZone(i, B[0], B[1])) ignoredZones.push(id);
    else closed.zones |= 1 << i;
  }
  const src = [], dst = [];
  for (const shift of [0, 360]) {
    for (const [i, d] of attach([A[0] + shift, A[1]], closed)) src.push([i, d, shift]);
    for (const [i, d] of attach([B[0] + shift, B[1]], closed)) dst.push([i, d, shift]);
  }
  const r = dijkstra(src, dst, closed);
  if (!r) return null;
  const raw = [[A[0] + r.startTag, A[1]], ...r.path.map(i => coords[i]), [B[0] + r.endTag, B[1]]];
  let line = fixLandSegments(pull(raw, closed), closed);
  line = pull(smoothDetours(pull(line, closed), closed), closed);
  // Liman noktası denize taşındıysa gerçek liman noktasını uca ekle
  if (A[0] !== a.lon || A[1] !== a.lat) line.unshift([a.lon + r.startTag, a.lat]);
  if (B[0] !== b.lon || B[1] !== b.lat) line.push([b.lon + r.endTag, b.lat]);
  const straits = new Set();
  for (let i = 1; i < line.length; i++) { const g = gateOf(line[i - 1], line[i]); if (g >= 0) straits.add(STRAITS[g].id); }
  const zones = [];
  for (let k = 0; k < ZONES.length; k++) for (let i = 1; i < line.length; i++) if (segInZone(k, line[i - 1], line[i])) { zones.push(ZONES[k].id); break; }
  const total = lineKm(line);
  return { coordinates: line.map(([x, y]) => [((x + 540) % 360) - 180, y]), km: total, nm: total / 1.852, straits: [...straits], zones, ignoredZones };
}

// Denetim için: rotadaki karadan geçen parçaları say
function landSegments(coordinates) {
  const bad = [];
  for (let i = 1; i < coordinates.length; i++) {
    const p = coordinates[i - 1], q = coordinates[i].slice();
    while (q[0] - p[0] > 180) q[0] -= 360; while (p[0] - q[0] > 180) q[0] += 360;
    if (crossesLand(p, q)) bad.push([p, coordinates[i]]);
  }
  return bad;
}

// Liman ağa bağlanabilir mi (liman listesi üretirken kullanılır): denize yakın ve açık bağlantısı olan
function connectable(lat, lon, maxSnapDeg = 0.06) {
  const P = [lon, lat];
  let A = P;
  if (isLand(lon, lat)) {
    A = null;
    const k = Math.cos(lat * Math.PI / 180);
    for (let r = 1; r * 0.003 <= maxSnapDeg && !A; r++) {
      const d = r * 0.003;
      for (let i = 0; i < 16 * r; i++) {
        const t = (i / (16 * r)) * 2 * Math.PI, q = [lon + d * Math.cos(t) / k, lat + d * Math.sin(t)];
        if (!isLand(q[0], q[1])) { A = q; break; }
      }
    }
    if (!A) return false;
  }
  const none = new Set(); none.zones = 0;
  const near = attach(A, none);
  if (near.some(([i]) => clear(A, coords[i], none))) return true;
  // Koy/liman içindeki noktalar: ince ızgarada denizden bir yol var mı
  return near.slice(0, 2).some(([i]) => { const r = km(A, coords[i]) < 150 && repair(A, coords[i], none); return r && r.every((c, k) => !k || !crossesLand(r[k - 1], c)); });
}

module.exports = {
  seaRoute, landSegments, connectable,
  STRAITS: STRAITS.map(({ id, name, name_en, at }) => ({ id, name, name_en, at })),
  ZONES: ZONES.map(({ id, name, name_en, risk, at, poly }) => ({ id, name, name_en, risk, at, poly }))
};
