// Telefon (web) sürümü: uygulamanın /api/... isteklerini sunucu yerine telefonda karşılar.
(() => {
  window.P2P_WEB = true;
  window.P2P_TILES = { osm: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', seamark: 'https://tiles.openseamap.org/seamark/{z}/{x}/{y}.png' };
  const VERSION = '__VERSION__';
  const worker = new Worker('worker.js');
  let seq = 0; const pend = new Map(), shipListeners = new Set();
  worker.onmessage = ({ data }) => {
    if (data.type === 'ships') { for (const f of shipListeners) f(data.ships); return; }
    const p = pend.get(data.id); if (p) { pend.delete(data.id); p(data.result); }
  };
  const call = msg => new Promise(res => { const id = ++seq; pend.set(id, res); worker.postMessage({ ...msg, id }); });
  const base = location.href.replace(/[^/]*([?#].*)?$/, '');
  call({ type: 'init', base });
  const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const closedOf = u => (u.searchParams.get('closed') || '').split(',').filter(Boolean);
  const origFetch = window.fetch.bind(window);

  const fcache = new Map();
  async function forecast(pts) {
    const key = pts.map(p => p.join(',')).join('|');
    const hit = fcache.get(key); if (hit && Date.now() - hit.t < 3600e3) return hit.data;
    const lat = pts.map(p => p[0].toFixed(3)).join(','), lon = pts.map(p => p[1].toFixed(3)).join(',');
    const get = async u => { const r = await origFetch(u); if (!r.ok) throw new Error('Open-Meteo ' + r.status); const j = await r.json(); return Array.isArray(j) ? j : [j]; };
    const [marine, wind] = await Promise.all([
      get(`https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&hourly=wave_height,wave_direction&forecast_days=7&timeformat=unixtime`),
      get(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=kn&forecast_days=7&timeformat=unixtime`)
    ]);
    const data = pts.map((p, i) => ({ lat: p[0], lon: p[1], t: marine[i]?.hourly?.time || wind[i]?.hourly?.time || [], tw: wind[i]?.hourly?.time || [],
      wave: marine[i]?.hourly?.wave_height || [], waveDir: marine[i]?.hourly?.wave_direction || [], wind: wind[i]?.hourly?.wind_speed_10m || [], windDir: wind[i]?.hourly?.wind_direction_10m || [] }));
    fcache.set(key, { t: Date.now(), data });
    return data;
  }

  window.fetch = async (input, opts = {}) => {
    const s = typeof input === 'string' ? input : input.url;
    if (!s.startsWith('/api/')) return origFetch(input, opts);
    const u = new URL(s, location.origin), p = u.pathname;
    const r = async msg => { const x = await call(msg); return json(x.status, x.body); };
    switch (p) {
      case '/api/ports': return origFetch(base + 'data/ports.json');
      case '/api/land': return origFetch(base + 'data/land10km.json');
      case '/api/status': return json(200, { mode: 'demo', version: VERSION, web: true });
      case '/api/settings': return json(200, { hasKey: false, mode: 'demo' });
      case '/api/straits': return call({ type: 'meta' }).then(x => json(200, x.body.straits));
      case '/api/zones': return call({ type: 'meta' }).then(x => json(200, x.body.zones));
      case '/api/route': return r({ type: 'route', from: u.searchParams.get('from'), to: u.searchParams.get('to'), closed: closedOf(u) });
      case '/api/route-point': return r({ type: 'routePoint', lat: +u.searchParams.get('lat'), lon: +u.searchParams.get('lon'), to: u.searchParams.get('to'), closed: closedOf(u) });
      case '/api/land-check': return r({ type: 'landCheck', coords: JSON.parse(opts.body).coords });
      case '/api/forecast': {
        const pts = (u.searchParams.get('pts') || '').split('|').map(x => x.split(',').map(Number)).filter(q => q.length === 2 && q.every(Number.isFinite)).slice(0, 40);
        try { return json(200, await forecast(pts)); } catch (e) { return json(502, { error: e.message }); }
      }
      default: return json(404, { error: 'not available' });
    }
  };

  // AIS: telefonda canlı bağlantı yok (aisstream.io tarayıcıya izin vermez); demo gemiler işçide yüzer
  const OrigWS = window.WebSocket;
  window.WebSocket = function (url, proto) {
    if (!/\/ais$/.test(url)) return new OrigWS(url, proto);
    const fake = { readyState: 1, send() {}, close() {}, onmessage: null, onclose: null };
    const emit = obj => fake.onmessage && fake.onmessage({ data: JSON.stringify(obj) });
    setTimeout(() => { emit({ type: 'status', mode: 'demo' }); call({ type: 'demo' }); }, 0);
    shipListeners.add(ships => emit({ type: 'ships', ships }));
    return fake;
  };

  // İnternetsiz çalışma ve güncelleme: service worker
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
