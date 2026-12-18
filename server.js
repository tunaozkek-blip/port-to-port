// Port to Port — küçük sunucu
// - public/ klasörünü servis eder
// - /api/ports ve /api/route ile limanlar ve deniz rotası verir (MARNET ağı + kara maskesi, çevrimdışı)
// - /ais WebSocket'i ile aisstream.io canlı gemi konumlarını tarayıcıya aktarır
//   (aisstream.io tarayıcıdan doğrudan bağlantıya izin vermez, anahtar sunucuda kalır)
// - Anahtar yoksa demo gemiler gerçek deniz rotaları üzerinde yüzer

const http = require('http');
const os = require('os');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { WebSocketServer, WebSocket } = require('ws');
const { seaRoute, landSegments, STRAITS, ZONES } = require('./route');
const VERSION = require('./package.json').version;

// Ayarlar: .env dosyası. Masaüstü uygulamasında kullanıcı klasörüne (P2P_DATA_DIR) yazılır.
const DATA_DIR = process.env.P2P_DATA_DIR || __dirname;
const ENV_FILE = path.join(DATA_DIR, '.env');
function readEnv() {
  const out = {};
  try {
    for (const line of fs.readFileSync(ENV_FILE, 'utf8').split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  } catch {}
  return out;
}
const fileEnv = readEnv();
let API_KEY = (process.env.AISSTREAM_API_KEY || fileEnv.AISSTREAM_API_KEY || '').trim();
const PORT = Number(process.env.PORT || fileEnv.PORT) || 8080;
const HOST = process.env.HOST || '127.0.0.1'; // yalnızca bu bilgisayardan erişilir

function setEnv(vals) {
  const env = { ...readEnv(), ...vals };
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ENV_FILE, Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n') + '\n');
}
function saveKey(key) {
  setEnv({ AISSTREAM_API_KEY: key });
  API_KEY = key;
  for (const c of wss.clients) c.close(); // tarayıcı yeniden bağlanır ve yeni moda geçer
}
const AIS_URL = 'wss://stream.aisstream.io/v0/stream';
// Limanlar: elle seçilmiş ana limanlar (Türkçe/İngilizce adlı) + UN/LOCODE'dan üretilmiş dünya limanları
const PORTS = [
  ...JSON.parse(fs.readFileSync(path.join(__dirname, 'ports.json'), 'utf8')).map(p => ({ ...p, cc: p.id.slice(0, 2), major: true })),
  ...JSON.parse(fs.readFileSync(path.join(__dirname, 'ports-world.json'), 'utf8')).map(([id, name, lat, lon]) => ({ id, name, cc: id.slice(0, 2), lat, lon }))
];
const portById = Object.fromEntries(PORTS.map(p => [p.id, p]));

const routeCache = new Map();
function cachedRoute(fromId, toId, closed = []) {
  const key = fromId + '>' + toId + '|' + [...closed].sort().join(',');
  if (!routeCache.has(key)) {
    if (routeCache.size > 2000) routeCache.clear();
    routeCache.set(key, seaRoute(portById[fromId], portById[toId], closed));
  }
  return routeCache.get(key);
}

const PORTS_JSON = JSON.stringify(PORTS);
const VALID_CLOSED = new Set([...STRAITS.map(s => s.id), ...ZONES.map(z => z.id)]);
const parseClosed = url => (url.searchParams.get('closed') || '').split(',').filter(id => VALID_CLOSED.has(id));

// ---------- HTTP ----------
const MIME = { '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.png': 'image/png', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml' };

function json(res, code, data) {
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function readBody(req, max = 10000) {
  return new Promise((resolve, reject) => {
    let b = ''; req.on('data', d => { b += d; if (b.length > max) req.destroy(); });
    req.on('end', () => resolve(b)); req.on('error', reject);
  });
}

// Rota üzerindeki noktalar için anlık dalga ve rüzgâr (Open-Meteo, ücretsiz, anahtarsız)
const weatherCache = new Map();
async function weather(points) {
  const key = points.map(p => p.map(v => v.toFixed(2)).join(',')).join('|');
  const hit = weatherCache.get(key);
  if (hit && Date.now() - hit.t < 30 * 60e3) return hit.data;
  const lat = points.map(p => p[0].toFixed(3)).join(','), lon = points.map(p => p[1].toFixed(3)).join(',');
  const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error('Open-Meteo ' + r.status); const j = await r.json(); return Array.isArray(j) ? j : [j]; };
  const [marine, wind] = await Promise.all([
    get(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&current=wave_height,wave_direction,wave_period`),
    get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=wind_speed_10m,wind_direction_10m&wind_speed_unit=kn`)
  ]);
  const data = points.map((p, i) => ({
    lat: p[0], lon: p[1],
    wave: marine[i]?.current?.wave_height ?? null, waveDir: marine[i]?.current?.wave_direction ?? null, period: marine[i]?.current?.wave_period ?? null,
    wind: wind[i]?.current?.wind_speed_10m ?? null, windDir: wind[i]?.current?.wind_direction_10m ?? null,
    time: marine[i]?.current?.time || wind[i]?.current?.time || null
  }));
  if (weatherCache.size > 200) weatherCache.clear();
  weatherCache.set(key, { t: Date.now(), data });
  return data;
}

// Rota boyunca saatlik tahmin (7 gün): dalga ve rüzgâr. Varış saatine göre koşulları hesaplamak için.
const forecastCache = new Map();
async function forecast(points) {
  const key = points.map(p => p.map(v => v.toFixed(2)).join(',')).join('|');
  const hit = forecastCache.get(key);
  if (hit && Date.now() - hit.t < 60 * 60e3) return hit.data;
  const lat = points.map(p => p[0].toFixed(3)).join(','), lon = points.map(p => p[1].toFixed(3)).join(',');
  const get = async u => { const r = await fetch(u, { signal: AbortSignal.timeout(20000) }); if (!r.ok) throw new Error('Open-Meteo ' + r.status); const j = await r.json(); return Array.isArray(j) ? j : [j]; };
  const [marine, wind] = await Promise.all([
    get(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,wave_direction&forecast_days=7&timeformat=unixtime`),
    get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=kn&forecast_days=7&timeformat=unixtime`)
  ]);
  const data = points.map((p, i) => ({
    lat: p[0], lon: p[1],
    t: marine[i]?.hourly?.time || wind[i]?.hourly?.time || [],
    tw: wind[i]?.hourly?.time || [],
    wave: marine[i]?.hourly?.wave_height || [], waveDir: marine[i]?.hourly?.wave_direction || [],
    wind: wind[i]?.hourly?.wind_speed_10m || [], windDir: wind[i]?.hourly?.wind_direction_10m || []
  }));
  if (forecastCache.size > 100) forecastCache.clear();
  forecastCache.set(key, { t: Date.now(), data });
  return data;
}

const TILE_SRC = { osm: 'https://tile.openstreetmap.org', seamark: 'https://tiles.openseamap.org/seamark' };
const TILE_DIR = path.join(DATA_DIR, 'tiles');
const TILE_MAX_AGE = 30 * 24 * 3600e3;
const inflight = new Map();
async function serveTile(res, layer, z, x, y) {
  const file = path.join(TILE_DIR, layer, String(z), String(x), y + '.png');
  let cached = null, fresh = false;
  try { const st = fs.statSync(file); cached = file; fresh = Date.now() - st.mtimeMs < TILE_MAX_AGE; } catch {}
  const send = f => { res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=3600' }); fs.createReadStream(f).pipe(res); };
  if (cached && fresh) return send(cached);
  const key = file;
  try {
    if (!inflight.has(key)) inflight.set(key, (async () => {
      const r = await fetch(`${TILE_SRC[layer]}/${z}/${x}/${y}.png`, { headers: { 'User-Agent': 'PortToPort/0.1 (desktop app; personal use)' }, signal: AbortSignal.timeout(8000) });
      if (r.status === 404) return 'empty';
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = Buffer.from(await r.arrayBuffer());
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, buf);
      return 'ok';
    })().finally(() => inflight.delete(key)));
    const result = await inflight.get(key);
    if (result === 'ok') return send(file);
    res.writeHead(404); return res.end();
  } catch {
    if (cached) return send(cached);     // internet yok: eski kayıt da olsa göster
    res.writeHead(404); return res.end(); // hiç kayıt yok: altta gömülü dünya haritası görünür
  }
}

// ---------- Telefondan kullanım (aynı Wi-Fi) ----------
// Açıkken ikinci bir sunucu tüm ağ arayüzlerinde dinler. Erişim için QR koddaki gizli anahtar (token) gerekir;
// anahtar bir kez girilince çerezde saklanır. Telefondan AIS anahtarı değiştirilemez ve bu ayar açılıp kapatılamaz.
const LAN_PORT = Number(process.env.LAN_PORT || fileEnv.LAN_PORT) || 47900;
let LAN_TOKEN = fileEnv.LAN_TOKEN || '';
let lanServer = null;
const cookieOf = (req, k) => (req.headers.cookie || '').split(/;\s*/).map(c => c.split('=')).find(([n]) => n === k)?.[1] || '';
const sameToken = t => { const a = Buffer.from(String(t)), b = Buffer.from(LAN_TOKEN); return !!LAN_TOKEN && a.length === b.length && crypto.timingSafeEqual(a, b); };
function lanUrls() {
  if (!lanServer) return [];
  const port = lanServer.address()?.port, out = [];
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(`http://${a.address}:${port}/?t=${LAN_TOKEN}`);
  const rank = u => /\/\/(192\.168|10\.)/.test(u) ? 0 : /\/\/172\.(1[6-9]|2\d|3[01])\./.test(u) ? 1 : 2;
  return out.sort((a, b) => rank(a) - rank(b));
}
function startLan() {
  if (lanServer) return Promise.resolve();
  if (!LAN_TOKEN) { LAN_TOKEN = crypto.randomBytes(18).toString('base64url'); setEnv({ LAN_TOKEN }); }
  const srv = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    const qt = url.searchParams.get('t');
    if (qt && sameToken(qt)) {
      url.searchParams.delete('t');
      res.writeHead(302, { 'Set-Cookie': `p2p_t=${LAN_TOKEN}; HttpOnly; SameSite=Lax; Path=/; Max-Age=31536000`, Location: url.pathname + url.search });
      return res.end();
    }
    if (!sameToken(cookieOf(req, 'p2p_t'))) {
      res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!DOCTYPE html><meta name="viewport" content="width=device-width"><body style="font:17px system-ui;padding:24px;background:#0b2545;color:#fff"><h2>Port to Port</h2><p>Bağlanmak için bilgisayardaki uygulamada "Telefondan kullan" bölümündeki QR kodu okutun.</p><p>Scan the QR code shown under "Use on phone" in the desktop app.</p>');
    }
    if (url.pathname === '/api/lan' || (url.pathname === '/api/settings' && req.method !== 'GET')) return json(res, 403, { error: 'Bu ayar yalnızca bilgisayardan değiştirilebilir' });
    req.lan = true;
    return handler(req, res);
  });
  srv.on('upgrade', (req, sock, head) => { if (sameToken(cookieOf(req, 'p2p_t'))) upgrade(req, sock, head); else sock.destroy(); });
  return new Promise((resolve, reject) => {
    srv.once('error', e => { if (e.code === 'EADDRINUSE') srv.listen(0, '0.0.0.0'); else reject(e); });
    srv.once('listening', () => { lanServer = srv; resolve(); });
    srv.listen(LAN_PORT, '0.0.0.0');
  });
}
function stopLan() {
  if (!lanServer) return;
  const srv = lanServer; lanServer = null;
  srv.close(); srv.closeAllConnections?.();
  for (const c of wss.clients) if (c._lan) c.terminate();
}

const server = http.createServer((req, res) => handler(req, res));
server.on('upgrade', (req, sock, head) => upgrade(req, sock, head));

async function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/lan') {
    if (req.method === 'GET') return json(res, 200, { enabled: !!lanServer, urls: lanUrls() });
    const origin = req.headers.origin || '';
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '') || (origin && new URL(origin).host !== req.headers.host)) return json(res, 403, { error: 'İzin yok' });
    try {
      const { enabled, renew } = JSON.parse(await readBody(req));
      if (renew) { stopLan(); LAN_TOKEN = crypto.randomBytes(18).toString('base64url'); setEnv({ LAN_TOKEN }); }
      if (enabled) await startLan(); else stopLan();
      setEnv({ LAN_ENABLED: enabled ? '1' : '0' });
      return json(res, 200, { enabled: !!lanServer, urls: lanUrls() });
    } catch (e) { return json(res, 500, { error: e.message }); }
  }
  // Ana ekrana eklenen uygulama (iPhone) Safari'nin çerezlerini paylaşmaz: başlangıç adresine anahtarı koy
  if (url.pathname === '/manifest.webmanifest') {
    res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify({
      name: 'Port to Port', short_name: 'Port to Port', start_url: req.lan ? `/?t=${LAN_TOKEN}` : '/', scope: '/', display: 'standalone',
      background_color: '#0b2545', theme_color: '#0b2545',
      icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }, { src: '/icon-512.png', sizes: '512x512', type: 'image/png' }]
    }));
  }
  if (url.pathname === '/api/settings') {
    if (req.method === 'GET') return json(res, 200, { hasKey: !!API_KEY, mode: API_KEY ? 'live' : 'demo' });
    // Yalnızca bu uygulamanın kendi sayfasından gelen JSON isteklerini kabul et
    const origin = req.headers.origin || '';
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '') || (origin && new URL(origin).host !== req.headers.host)) return json(res, 403, { error: 'İzin yok' });
    try {
      const { aisKey } = JSON.parse(await readBody(req));
      const k = String(aisKey ?? '').trim();
      if (k && !/^[A-Za-z0-9_-]{10,200}$/.test(k)) return json(res, 400, { error: 'Anahtar biçimi geçersiz görünüyor.' });
      saveKey(k);
      return json(res, 200, { hasKey: !!k, mode: k ? 'live' : 'demo' });
    } catch (e) { return json(res, 400, { error: 'Geçersiz istek' }); }
  }
  if (url.pathname === '/api/weather') {
    const pts = (url.searchParams.get('pts') || '').split('|').map(s => s.split(',').map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90).slice(0, 30);
    if (!pts.length) return json(res, 400, { error: 'Nokta yok' });
    try { return json(res, 200, await weather(pts)); }
    catch (e) { return json(res, 502, { error: 'Hava durumu alınamadı: ' + e.message }); }
  }
  if (url.pathname === '/api/forecast') {
    const pts = (url.searchParams.get('pts') || '').split('|').map(s => s.split(',').map(Number)).filter(p => p.length === 2 && p.every(Number.isFinite) && Math.abs(p[0]) <= 90).slice(0, 40);
    if (!pts.length) return json(res, 400, { error: 'Nokta yok' });
    try { return json(res, 200, await forecast(pts)); }
    catch (e) { return json(res, 502, { error: 'Hava tahmini alınamadı: ' + e.message }); }
  }
  if (url.pathname === '/api/ports') {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'max-age=3600' });
    return res.end(PORTS_JSON);
  }
  if (url.pathname === '/api/zones') return json(res, 200, ZONES);
  // Elle düzenlenen rota: karadan geçen parçaların sırasını döndür
  if (url.pathname === '/api/land-check') {
    const origin = req.headers.origin || '';
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '') || (origin && new URL(origin).host !== req.headers.host)) return json(res, 403, { error: 'İzin yok' });
    try {
      const { coords } = JSON.parse(await readBody(req, 300000));
      if (!Array.isArray(coords) || coords.length < 2 || coords.length > 5000 || !coords.every(c => Array.isArray(c) && c.length === 2 && c.every(Number.isFinite) && Math.abs(c[1]) <= 90)) return json(res, 400, { error: 'Geçersiz rota' });
      const bad = [];
      for (let i = 1; i < coords.length; i++) if (landSegments([coords[i - 1], coords[i]]).length) bad.push(i - 1);
      return json(res, 200, { bad });
    } catch { return json(res, 400, { error: 'Geçersiz istek' }); }
  }
  // Bir noktadan (ör. izlenen geminin konumu) limana kalan rota
  if (url.pathname === '/api/route-point') {
    const lat = Number(url.searchParams.get('lat')), lon = Number(url.searchParams.get('lon')), to = url.searchParams.get('to');
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || !portById[to]) return json(res, 400, { error: 'Geçersiz istek' });
    const r = seaRoute({ lat, lon }, portById[to], parseClosed(url));
    if (!r) return json(res, 404, { code: 'noroute' });
    return json(res, 200, { km: r.km, nm: r.nm, geometry: { type: 'LineString', coordinates: r.coordinates } });
  }
  // İnternetsiz harita: 10 km çözünürlüklü dünya kara verisi (uygulamaya gömülü)
  if (url.pathname === '/api/land') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'max-age=86400' });
    return fs.createReadStream(require.resolve('@geo-maps/earth-lands-10km/map.geo.json')).pipe(res);
  }
  // Harita parçaları: internetten alınıp diske kaydedilir; internet yokken kayıtlı olanlar gösterilir
  const tm = url.pathname.match(/^\/tiles\/(osm|seamark)\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})\.png$/);
  if (tm) return serveTile(res, tm[1], +tm[2], +tm[3], +tm[4]);
  if (url.pathname === '/api/straits') return json(res, 200, STRAITS);
  if (url.pathname === '/api/status') return json(res, 200, { mode: API_KEY ? 'live' : 'demo', version: VERSION });
  if (url.pathname === '/api/route') {
    const from = url.searchParams.get('from'), to = url.searchParams.get('to');
    if (!portById[from] || !portById[to]) return json(res, 400, { code: 'unknown', error: 'Bilinmeyen liman' });
    if (from === to) return json(res, 400, { code: 'same', error: 'Kalkış ve varış aynı' });
    const closed = parseClosed(url);
    const r = cachedRoute(from, to, closed);
    if (!r) return json(res, 404, { code: closed.length ? 'closed' : 'noroute', error: closed.length ? 'Kapalı boğazlar yüzünden bu iki liman arasında deniz yolu yok.' : 'Rota bulunamadı' });
    return json(res, 200, { from: portById[from], to: portById[to], km: r.km, nm: r.nm, straits: r.straits, zones: r.zones, ignoredZones: r.ignoredZones, geometry: { type: 'LineString', coordinates: r.coordinates } });
  }
  // Statik dosyalar
  const file = path.normalize(path.join(__dirname, 'public', url.pathname === '/' ? 'index.html' : url.pathname));
  if (!file.startsWith(path.join(__dirname, 'public'))) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Bulunamadı'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

// ---------- AIS köprüsü ----------
const wss = new WebSocketServer({ noServer: true });
wss.on('error', () => {});
function upgrade(req, sock, head) {
  if (new URL(req.url, 'http://x').pathname !== '/ais') return sock.destroy();
  wss.handleUpgrade(req, sock, head, ws => { ws._lan = req.socket.server !== server; wss.emit('connection', ws, req); });
}

function send(ws, obj) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(obj)); }

wss.on('connection', client => {
  send(client, { type: 'status', mode: API_KEY ? 'live' : 'demo' });
  if (!API_KEY) return demoClient(client);
  liveClient(client);
});

function liveClient(client) {
  let upstream = null, bbox = null, lastSub = 0, subTimer = null, reconnectTimer = null, closed = false;
  const ships = new Map(); // mmsi -> son durum (gönderilecekler)
  const names = new Map(); // mmsi -> {name, dest, type}

  function subscribe() {
    if (!upstream || upstream.readyState !== WebSocket.OPEN || !bbox) return;
    const wait = 1500 - (Date.now() - lastSub); // aisstream: saniyede birden sık güncelleme bağlantıyı kapatır
    clearTimeout(subTimer);
    if (wait > 0) { subTimer = setTimeout(subscribe, wait); return; }
    lastSub = Date.now();
    upstream.send(JSON.stringify({
      APIKey: API_KEY,
      BoundingBoxes: [[[bbox.s, bbox.w], [bbox.n, bbox.e]]],
      FilterMessageTypes: ['PositionReport', 'ShipStaticData', 'StandardClassBPositionReport']
    }));
  }

  function onAis(buf) {
      let m; try { m = JSON.parse(buf.toString()); } catch { return; }
      if (m.error) return send(client, { type: 'error', message: 'aisstream.io: ' + m.error });
      const meta = m.MetaData || {}, mmsi = meta.MMSI;
      if (!mmsi) return;
      if (m.MessageType === 'ShipStaticData') {
        const s = m.Message.ShipStaticData || {};
        names.set(mmsi, { name: (s.Name || '').trim(), dest: (s.Destination || '').trim(), type: s.Type });
        return;
      }
      const p = m.Message[m.MessageType] || {};
      const info = names.get(mmsi) || {};
      ships.set(mmsi, {
        mmsi, lat: meta.latitude, lon: meta.longitude,
        name: info.name || (meta.ShipName || '').trim(), dest: info.dest || '', type: info.type,
        sog: p.Sog, cog: p.Cog, hdg: p.TrueHeading === 511 ? null : p.TrueHeading, t: meta.time_utc
      });
  }

  // İzlenen gemiler: harita görünümünden bağımsız, dünya genelinde yalnızca bu MMSI'ler için ikinci bağlantı
  let tracked = [], trackUp = null, trackTimer = null;
  function connectTrack() {
    if (trackUp) { trackUp.removeAllListeners('close'); trackUp.terminate(); trackUp = null; }
    clearTimeout(trackTimer);
    if (closed || !tracked.length) return;
    trackUp = new WebSocket(AIS_URL);
    trackUp.on('open', () => trackUp.send(JSON.stringify({
      APIKey: API_KEY, BoundingBoxes: [[[-90, -180], [90, 180]]], FiltersShipMMSI: tracked.map(String),
      FilterMessageTypes: ['PositionReport', 'ShipStaticData', 'StandardClassBPositionReport']
    })));
    trackUp.on('message', onAis);
    trackUp.on('error', () => {});
    trackUp.on('close', () => { if (!closed) trackTimer = setTimeout(connectTrack, 10000); });
  }

  function connect() {
    if (closed) return;
    upstream = new WebSocket(AIS_URL);
    upstream.on('open', () => { lastSub = 0; subscribe(); send(client, { type: 'status', mode: 'live', connected: true }); });
    upstream.on('message', onAis);
    upstream.on('close', () => {
      send(client, { type: 'status', mode: 'live', connected: false });
      if (!closed) reconnectTimer = setTimeout(connect, 5000);
    });
    upstream.on('error', err => send(client, { type: 'error', message: 'aisstream.io bağlantı hatası: ' + err.message }));
  }

  // Tarayıcıya saniyede bir toplu gönder
  const flush = setInterval(() => {
    if (!ships.size) return;
    send(client, { type: 'ships', ships: [...ships.values()] });
    ships.clear();
  }, 1000);

  client.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (m.type === 'bbox' && [m.s, m.w, m.n, m.e].every(Number.isFinite)) {
      bbox = m;
      if (!upstream) connect(); else subscribe();
    }
    if (m.type === 'track' && Array.isArray(m.mmsi)) {
      const next = [...new Set(m.mmsi.map(Number).filter(n => Number.isInteger(n) && n > 0 && n < 1e9))].slice(0, 20).sort();
      if (next.join() !== tracked.join()) { tracked = next; connectTrack(); }
    }
  });
  client.on('close', () => {
    closed = true; clearInterval(flush); clearTimeout(subTimer); clearTimeout(reconnectTimer);
    if (upstream) upstream.terminate();
    clearTimeout(trackTimer); if (trackUp) { trackUp.removeAllListeners('close'); trackUp.terminate(); }
  });
}

// ---------- Demo modu ----------
const DEMO_NAMES = ['MAVİ YUNUS', 'KAPTAN ALİ', 'AEGEAN STAR', 'BOSPHORUS', 'NORDIC WIND', 'SEA PEARL', 'ANATOLIA', 'MARMARA I', 'ORIENT EXPRESS', 'BLUE HORIZON',
  'KARADENİZ', 'LEVANT TRADER', 'NORTH CAPE', 'PACIFIC DAWN', 'IZMIR BAY', 'GOLDEN HORN', 'ATLAS', 'POSEIDON', 'MERIDIAN', 'SILK ROAD',
  'CORAL SEA', 'TAURUS', 'HALİÇ', 'DELTA QUEEN', 'MISTRAL', 'TRITON', 'ADRIATIC', 'BALTIC SUN', 'CAPE HOPE', 'ORCA'];
const DEMO_PAIRS = [['TRIST', 'NLRTM'], ['TRMER', 'SGSIN'], ['TRIZM', 'GRPIR'], ['TRSAM', 'ROCND'], ['TRIST', 'GEPTI'], ['ITGOA', 'EGPSD'], ['ESALG', 'USNYC'],
  ['CNSHA', 'USLAX'], ['AEJEA', 'INNSA'], ['DEHAM', 'GBFXT'], ['SGSIN', 'AUSYD'], ['BRSSZ', 'ZACPT'], ['TRMER', 'EGALY'], ['TRIST', 'UAODS'],
  ['GRPIR', 'ITTRS'], ['KRPUS', 'JPTYO'], ['HKHKG', 'SGSIN'], ['USHOU', 'PAPTY'], ['NOOSL', 'PLGDN'], ['TRISK', 'SAJED'], ['MAPTM', 'NGLOS'],
  ['TRAYT', 'MTMAR'], ['FRMRS', 'ESVLC'], ['LKCMB', 'OMSLL'], ['CAVAN', 'KRPUS'], ['BEANR', 'TRIST'], ['TRTZX', 'BGVAR'], ['ZADUR', 'AEJEA'], ['CNSZX', 'TRMER'], ['USNYC', 'NLRTM']];
const TIME_SCALE = 600; // demo zamanı gerçeğin 600 katı hızlı akar
let demoShips = null;

function initDemo() {
  demoShips = DEMO_PAIRS.map(([a, b], i) => {
    const r = cachedRoute(a, b);
    return r && { mmsi: 271000100 + i, name: DEMO_NAMES[i % DEMO_NAMES.length], from: a, to: b, dest: portById[b].name, destId: b, route: r, sog: 11 + (i * 7) % 10, pos: Math.random() * r.km, dir: 1 };
  }).filter(Boolean);
}

function demoTick(dtSec) {
  for (const s of demoShips) {
    s.pos += s.dir * s.sog * 1.852 * (dtSec * TIME_SCALE) / 3600;
    if (s.pos >= s.route.km || s.pos <= 0) { // limana vardı: geri dön
      s.dir *= -1; s.pos = Math.max(0, Math.min(s.route.km, s.pos));
      s.dest = portById[s.dir > 0 ? s.to : s.from].name; s.destId = s.dir > 0 ? s.to : s.from;
    }
  }
}

// Rota üzerinde baştan d km ilerideki nokta (basit doğrusal ara değer, tarih çizgisine dikkat ederek)
function along(cs, d) {
  for (let i = 1; i < cs.length; i++) {
    const [x1, y1] = cs[i - 1]; let [x2, y2] = cs[i];
    if (x2 - x1 > 180) x2 -= 360; else if (x1 - x2 > 180) x2 += 360;
    const segKm = Math.hypot((x2 - x1) * Math.cos((y1 + y2) * Math.PI / 360), y2 - y1) * 111.2;
    if (d <= segKm || i === cs.length - 1) {
      const t = segKm ? Math.min(1, d / segKm) : 0;
      return [((x1 + (x2 - x1) * t + 540) % 360) - 180, y1 + (y2 - y1) * t];
    }
    d -= segKm;
  }
  return cs[cs.length - 1];
}

function demoSnapshot() {
  return demoShips.map(s => {
    const a = along(s.route.coordinates, s.pos);
    const b = along(s.route.coordinates, Math.max(0, Math.min(s.route.km, s.pos + s.dir * 2)));
    let dx = b[0] - a[0]; if (dx > 180) dx -= 360; else if (dx < -180) dx += 360;
    const cog = (Math.atan2(dx * Math.cos(a[1] * Math.PI / 180), b[1] - a[1]) * 180 / Math.PI + 360) % 360;
    return { mmsi: s.mmsi, name: s.name, dest: s.dest, destId: s.destId, lat: a[1], lon: a[0], sog: s.sog, cog: Math.round(cog), hdg: Math.round(cog), demo: true };
  });
}

function demoClient(client) {
  if (!demoShips) initDemo();
  const timer = setInterval(() => send(client, { type: 'ships', ships: demoSnapshot() }), 1000);
  send(client, { type: 'ships', ships: demoSnapshot() });
  client.on('close', () => clearInterval(timer));
}
setInterval(() => demoShips && demoTick(1), 1000);

function start(port = PORT, host = HOST) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => {
      const p = server.address().port;
      console.log(`Port to Port çalışıyor: http://localhost:${p}`);
      if (readEnv().LAN_ENABLED === '1') startLan().catch(e => console.error('Telefon bağlantısı açılamadı:', e.message));
      console.log(API_KEY ? 'AIS modu: CANLI (aisstream.io)' : 'AIS modu: DEMO (canlı veri için uygulamadaki Ayarlar bölümüne API anahtarı girin)');
      resolve(p);
    });
  });
}

if (require.main === module) start().catch(e => { console.error(e.message); process.exit(1); });
module.exports = { start };
