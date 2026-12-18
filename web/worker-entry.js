// Telefon (web) sürümü: rota motoru arka plan işçisinde (Web Worker) çalışır.
// Kara verisi data/land.bin.gz dosyasından açılır, sonra route.js aynen kullanılır.
const { decode } = require('../tools/land-codec');
let R = null, portById = null, ready = null;
const DEMO_NAMES = ['MAVİ YUNUS', 'KAPTAN ALİ', 'AEGEAN STAR', 'BOSPHORUS', 'NORDIC WIND', 'SEA PEARL', 'ANATOLIA', 'MARMARA I', 'ORIENT EXPRESS', 'BLUE HORIZON',
  'KARADENİZ', 'LEVANT TRADER', 'NORTH CAPE', 'PACIFIC DAWN', 'IZMIR BAY', 'GOLDEN HORN', 'ATLAS', 'POSEIDON', 'MERIDIAN', 'SILK ROAD'];
const DEMO_PAIRS = [['TRIST', 'NLRTM'], ['TRMER', 'SGSIN'], ['TRIZM', 'GRPIR'], ['TRSAM', 'ROCND'], ['TRIST', 'GEPTI'], ['ITGOA', 'EGPSD'], ['ESALG', 'USNYC'],
  ['CNSHA', 'USLAX'], ['AEJEA', 'INNSA'], ['DEHAM', 'GBFXT'], ['SGSIN', 'AUSYD'], ['BRSSZ', 'ZACPT'], ['TRMER', 'EGALY'], ['TRIST', 'UAODS'],
  ['GRPIR', 'ITTRS'], ['KRPUS', 'JPTYO'], ['HKHKG', 'SGSIN'], ['USHOU', 'PAPTY'], ['TRISK', 'SAJED'], ['TRTZX', 'BGVAR']];
const TIME_SCALE = 600;
let demo = null;

async function load(base) {
  const [land, ports] = await Promise.all([
    fetch(base + 'data/land.bin.gz').then(async r => new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())),
    fetch(base + 'data/ports.json').then(r => r.json())
  ]);
  globalThis.__LANDIDX = { edges: decode(land) };
  R = require('../route.js');
  portById = Object.fromEntries(ports.map(p => [p.id, p]));
}
const cache = new Map();
function route(from, to, closed) {
  const key = from + '>' + to + '|' + [...closed].sort().join(',');
  if (!cache.has(key)) { if (cache.size > 500) cache.clear(); cache.set(key, R.seaRoute(portById[from], portById[to], closed)); }
  return cache.get(key);
}
function along(cs, d) {
  for (let i = 1; i < cs.length; i++) {
    const [x1, y1] = cs[i - 1]; let [x2, y2] = cs[i];
    if (x2 - x1 > 180) x2 -= 360; else if (x1 - x2 > 180) x2 += 360;
    const segKm = Math.hypot((x2 - x1) * Math.cos((y1 + y2) * Math.PI / 360), y2 - y1) * 111.2;
    if (d <= segKm || i === cs.length - 1) { const t = segKm ? Math.min(1, d / segKm) : 0; return [((x1 + (x2 - x1) * t + 540) % 360) - 180, y1 + (y2 - y1) * t]; }
    d -= segKm;
  }
  return cs[cs.length - 1];
}
function demoStart() {
  if (demo) return;
  demo = DEMO_PAIRS.map(([a, b], i) => { const r = route(a, b, []); return r && { mmsi: 271000100 + i, name: DEMO_NAMES[i % DEMO_NAMES.length], from: a, to: b, destId: b, dest: portById[b].name, route: r, sog: 11 + (i * 7) % 10, pos: Math.random() * r.km, dir: 1 }; }).filter(Boolean);
  let last = Date.now();
  setInterval(() => {
    const dt = (Date.now() - last) / 1000; last = Date.now();
    for (const s of demo) {
      s.pos += s.dir * s.sog * 1.852 * (dt * TIME_SCALE) / 3600;
      if (s.pos >= s.route.km || s.pos <= 0) { s.dir *= -1; s.pos = Math.max(0, Math.min(s.route.km, s.pos)); s.destId = s.dir > 0 ? s.to : s.from; s.dest = portById[s.destId].name; }
    }
    postMessage({ type: 'ships', ships: demo.map(s => {
      const a = along(s.route.coordinates, s.pos), b = along(s.route.coordinates, Math.max(0, Math.min(s.route.km, s.pos + s.dir * 2)));
      let dx = b[0] - a[0]; if (dx > 180) dx -= 360; else if (dx < -180) dx += 360;
      const cog = Math.round((Math.atan2(dx * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]) * 180 / Math.PI + 360) % 360);
      return { mmsi: s.mmsi, name: s.name, dest: s.dest, destId: s.destId, lat: a[1], lon: a[0], sog: s.sog, cog, hdg: cog, demo: true };
    }) });
  }, 1000);
}

onmessage = async ({ data: m }) => {
  if (m.type === 'init') { ready = ready || load(m.base); }
  try {
    await ready;
    let result;
    if (m.type === 'init') result = true;
    else if (m.type === 'route') {
      if (!portById[m.from] || !portById[m.to]) result = { status: 400, body: { code: 'unknown' } };
      else if (m.from === m.to) result = { status: 400, body: { code: 'same' } };
      else {
        const r = route(m.from, m.to, m.closed);
        result = !r ? { status: 404, body: { code: m.closed.length ? 'closed' : 'noroute' } }
          : { status: 200, body: { from: portById[m.from], to: portById[m.to], km: r.km, nm: r.nm, straits: r.straits, zones: r.zones, ignoredZones: r.ignoredZones, geometry: { type: 'LineString', coordinates: r.coordinates } } };
      }
    } else if (m.type === 'routePoint') {
      const r = portById[m.to] && R.seaRoute({ lat: m.lat, lon: m.lon }, portById[m.to], m.closed);
      result = r ? { status: 200, body: { km: r.km, nm: r.nm, geometry: { type: 'LineString', coordinates: r.coordinates } } } : { status: 404, body: { code: 'noroute' } };
    } else if (m.type === 'landCheck') {
      const bad = []; for (let i = 1; i < m.coords.length; i++) if (R.landSegments([m.coords[i - 1], m.coords[i]]).length) bad.push(i - 1);
      result = { status: 200, body: { bad } };
    } else if (m.type === 'meta') result = { status: 200, body: { straits: R.STRAITS, zones: R.ZONES } };
    else if (m.type === 'demo') { demoStart(); result = true; }
    if (m.id) postMessage({ id: m.id, result });
  } catch (e) { if (m.id) postMessage({ id: m.id, result: { status: 500, body: { error: String(e && e.message || e) } } }); }
};
