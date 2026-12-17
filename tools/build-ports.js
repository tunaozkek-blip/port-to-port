// Dünya liman listesini üretir: UN/LOCODE (https://github.com/datasets/un-locode) içinden
// "liman" işlevi olan, koordinatı bulunan, denize yakın ve deniz yolu ağına bağlanabilen yerler.
// Kullanım: node tools/build-ports.js code-list.csv  ->  ports-world.json
const fs = require('fs');
const path = require('path');
const { connectable } = require('../route');

const file = process.argv[2];
if (!file) { console.error('Kullanım: node tools/build-ports.js code-list.csv'); process.exit(1); }

function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
const coord = s => {
  const m = /^(\d{2})(\d{2})([NS])\s+(\d{3})(\d{2})([EW])$/.exec(s.trim());
  if (!m) return null;
  const lat = (+m[1] + +m[2] / 60) * (m[3] === 'S' ? -1 : 1), lon = (+m[4] + +m[5] / 60) * (m[6] === 'W' ? -1 : 1);
  return Math.abs(lat) <= 90 && Math.abs(lon) <= 180 ? [lat, lon] : null;
};

const [head, ...rows] = parseCsv(fs.readFileSync(file, 'utf8'));
const col = Object.fromEntries(head.map((h, i) => [h, i]));
const curated = new Set(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'ports.json'), 'utf8')).map(p => p.id));
// Durum kodları: onaylı/kabul edilmiş kayıtları öne al
const rank = { AI: 0, AF: 0, AA: 1, AC: 1, AS: 1, AQ: 2, RL: 2, RN: 3, RQ: 3, RR: 3, UR: 4, QQ: 4 };
const cand = [];
for (const r of rows) {
  if (!r[col.Location] || r[col.Change] === 'X' || r[col.Status] === 'XX') continue;
  if ((r[col.Function] || '')[0] !== '1') continue;
  const c = coord(r[col.Coordinates] || ''); if (!c) continue;
  const id = r[col.Country] + r[col.Location];
  if (curated.has(id)) continue;
  cand.push({ id, name: r[col.Name], country: r[col.Country], lat: +c[0].toFixed(4), lon: +c[1].toFixed(4), rank: rank[r[col.Status]] ?? 5 });
}
// UN/LOCODE'da koordinatı eksik ya da hatalı olan büyük limanlar (elle girilmiş yaklaşık konumlar) en önde
const extra = JSON.parse(fs.readFileSync(path.join(__dirname, 'extra-ports.json'), 'utf8'));
const extraIds = new Set(extra.map(e => e[0]));
for (let i = cand.length - 1; i >= 0; i--) if (extraIds.has(cand[i].id)) cand.splice(i, 1);
for (const [id, name, lat, lon] of extra) cand.push({ id, name, country: id.slice(0, 2), lat, lon, rank: -1 });
cand.sort((a, b) => a.rank - b.rank);
console.log('Aday:', cand.length);
const seen = new Set(), out = [];
// Ana limanların yerine ikinci bir kayıt ekleme
for (const p of JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'ports.json'), 'utf8'))) seen.add(Math.round(p.lat / 0.04) + ':' + Math.round(p.lon / 0.04));
let n = 0;
for (const p of cand) {
  if (++n % 1000 === 0) console.log(n, '/', cand.length, '→', out.length);
  const cell = Math.round(p.lat / 0.04) + ':' + Math.round(p.lon / 0.04); // aynı yerdeki kopyaları ele
  if (seen.has(cell)) continue;
  if (!connectable(p.lat, p.lon, 0.08)) { if (p.rank < 0) console.log('Bağlanamadı:', p.id); continue; }
  seen.add(cell);
  out.push([p.id, p.name, p.lat, p.lon]);
}
out.sort((a, b) => a[0] < b[0] ? -1 : 1);
fs.writeFileSync(path.join(__dirname, '..', 'ports-world.json'), JSON.stringify(out));
console.log('Yazıldı:', out.length, 'liman');
