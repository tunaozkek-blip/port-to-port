{
const $ = id => document.getElementById(id);
applyI18n();
// İnternet durumu rozeti
const netBadge = () => { let b = document.getElementById('net'); if (!b) { b = document.createElement('span'); b.id = 'net'; b.className = 'offline'; document.querySelector('h1').appendChild(b); } b.textContent = t('offline'); b.hidden = navigator.onLine; };
addEventListener('online', netBadge); addEventListener('offline', netBadge); netBadge();
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => setLang(b.dataset.lang);
const pName = p => (LANG === 'en' && p.name_en) || p.name, pCountry = p => (LANG === 'en' && p.country_en) || p.country;
const sName = s => (LANG === 'en' && s.name_en) || s.name;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- Harita ----------
const map = L.map('map', { worldCopyJump: true, zoomControl: true }).setView([39, 30], 5);
// İnternetsiz taban harita: gömülü dünya kara verisi (her zaman altta durur)
map.createPane('landPane'); map.getPane('landPane').style.zIndex = 150;
fetch('/api/land').then(r => r.json()).then(g => {
  L.geoJSON(g, { pane: 'landPane', renderer: L.canvas({ pane: 'landPane' }), interactive: false, style: { color: '#9fb0a0', weight: 0.6, fillColor: '#e8e4d8', fillOpacity: 1 } }).addTo(map);
}).catch(() => {});
L.tileLayer('/tiles/osm/{z}/{x}/{y}.png', {
  maxZoom: 18, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);
const seamarks = L.tileLayer('/tiles/seamark/{z}/{x}/{y}.png', {
  maxZoom: 18, attribution: '© <a href="https://www.openseamap.org">OpenSeaMap</a>'
}).addTo(map);

const portLayer = L.layerGroup().addTo(map);
const shipLayer = L.layerGroup().addTo(map);
let routeLine = null, routeCoords = [];

// ---------- Limanlar ----------
let ports = [];
const portName = id => { const p = ports.find(p => p.id === id); return p ? pName(p) : id; };
const portIcon = L.divIcon({ className: '', html: '<div class="port-dot"></div>', iconSize: [12, 12] });

fetch('/api/ports').then(r => r.json()).then(list => {
  ports = list.sort((a, b) => pName(a).localeCompare(pName(b), LOCALE));
  const opts = ports.map(p => `<option value="${esc(p.id)}">${esc(pName(p))} · ${esc(pCountry(p))}</option>`).join('');
  $('from').innerHTML = opts; $('to').innerHTML = opts;
  $('from').value = localStorage.getItem('p2p-from') || 'TRIST'; $('to').value = localStorage.getItem('p2p-to') || 'NLRTM';
  if (localStorage.getItem('p2p-speed')) $('speed').value = localStorage.getItem('p2p-speed');
  if (!$('from').value) $('from').value = 'TRIST'; if (!$('to').value) $('to').value = 'NLRTM';
  for (const p of ports) {
    L.marker([p.lat, p.lon], { icon: portIcon, title: pName(p) })
      .bindPopup(`<b>${esc(pName(p))}</b><br>${esc(pCountry(p))}<br>
        <button class="pbtn" data-set="from" data-id="${esc(p.id)}">${esc(t('setFrom'))}</button><button class="pbtn" data-set="to" data-id="${esc(p.id)}">${esc(t('setTo'))}</button><button class="pbtn" data-set="via" data-id="${esc(p.id)}">${esc(t('setVia'))}</button>`)
      .addTo(portLayer);
  }
  renderVias();
  calcRoute();
});

map.on('popupopen', e => {
  e.popup.getElement().querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
    if (b.dataset.set === 'via') { vias.push(b.dataset.id); renderVias(); } else $(b.dataset.set).value = b.dataset.id;
    map.closePopup(); calcRoute();
  });
});

$('swap').onclick = () => { const f = $('from').value; $('from').value = $('to').value; $('to').value = f; calcRoute(); };
$('routeForm').onsubmit = e => { e.preventDefault(); calcRoute(); };
$('speed').oninput = () => { if (routeData) { clearTimeout(window._spd); window._spd = setTimeout(showResult, 300); } };

// ---------- Rota ----------
let routeData = null;
// ---------- Ara limanlar ----------
let vias = (() => { try { return JSON.parse(localStorage.getItem('p2p-vias') || '[]'); } catch { return []; } })();
function renderVias() {
  const opts = id => ports.map(p => `<option value="${esc(p.id)}" ${p.id === id ? 'selected' : ''}>${esc(pName(p))} · ${esc(pCountry(p))}</option>`).join('');
  $('vias').innerHTML = vias.map((id, i) => `<div class="via"><label for="via${i}">${esc(t('viaN', { n: i + 1 }))}</label><select id="via${i}" data-via="${i}">${opts(id)}</select><button type="button" class="x" data-del="${i}" aria-label="${esc(t('removeVia', { n: i + 1 }))}">×</button></div>`).join('');
  try { localStorage.setItem('p2p-vias', JSON.stringify(vias)); } catch {}
}
$('addVia').onclick = () => { vias.push(ports.find(p => p.id !== $('from').value && p.id !== $('to').value)?.id || ports[0].id); renderVias(); calcRoute(); };
$('vias').onchange = e => { const i = e.target.dataset.via; if (i !== undefined) { vias[i] = e.target.value; renderVias(); calcRoute(); } };
$('vias').onclick = e => { const i = e.target.dataset.del; if (i !== undefined) { vias.splice(Number(i), 1); renderVias(); calcRoute(); } };

async function calcRoute() {
  const stops = [$('from').value, ...vias, $('to').value].filter((id, i, a) => i === 0 || id !== a[i - 1]);
  if (stops.length < 2) return;
  $('go').disabled = true; $('go').textContent = t('calculating');
  try { localStorage.setItem('p2p-from', $('from').value); localStorage.setItem('p2p-to', $('to').value); localStorage.setItem('p2p-speed', $('speed').value); } catch {}
  try {
    const cl = encodeURIComponent([...closed].join(','));
    const legs = await Promise.all(stops.slice(1).map(async (to, i) => {
      const r = await fetch(`/api/route?from=${encodeURIComponent(stops[i])}&to=${encodeURIComponent(to)}&closed=${cl}`);
      const d = await r.json();
      const msg = d.code ? t('err_' + d.code) : (d.error || 'Error');
      if (!r.ok) throw new Error(stops.length > 2 ? `${portName(stops[i])} → ${portName(to)}: ${msg}` : msg);
      return d;
    }));
    const d = {
      from: legs[0].from, to: legs[legs.length - 1].to, stops: [legs[0].from, ...legs.map(l => l.to)],
      nm: legs.reduce((s, l) => s + l.nm, 0), km: legs.reduce((s, l) => s + l.km, 0),
      straits: [...new Set(legs.flatMap(l => l.straits || []))],
      geometry: { type: 'LineString', coordinates: legs.flatMap((l, i) => i ? l.geometry.coordinates.slice(1) : l.geometry.coordinates) }
    };
    routeData = d;
    // Tarih çizgisini geçen rotalar için boylamları sürekli yap
    let prev = null;
    routeCoords = d.geometry.coordinates.map(([lon, lat]) => {
      if (prev !== null) while (lon - prev > 180) lon -= 360; while (prev !== null && prev - lon > 180) lon += 360;
      prev = lon; return [lat, lon];
    });
    if (routeLine) routeLine.remove();
    routeLine = L.layerGroup([
      L.polyline(routeCoords, { color: '#0b2545', weight: 7, opacity: .35 }),
      L.polyline(routeCoords, { color: '#ff6f59', weight: 3.5, dashArray: '8 6' })
    ]).addTo(map);
    map.fitBounds(L.latLngBounds(routeCoords), { padding: [40, 40] });
    showResult();
    loadWeather();
  } catch (err) {
    routeData = null; routeCoords = [];
    if (routeLine) { routeLine.remove(); routeLine = null; }
    $('result').hidden = false; $('rNm').textContent = '—';
    for (const id of ['rKm', 'rTime', 'rEta', 'rNear', 'rStraits']) $(id).textContent = '—';
    $('rErr').textContent = err.message; $('rErr').hidden = false;
    $('fuelBox').hidden = true; $('wxBox').hidden = true; wxLayer.clearLayers();
  } finally {
    $('go').disabled = false; $('go').textContent = t('go');
  }
}

function showResult() {
  const kn = Math.max(1, Number($('speed').value) || 14);
  const hours = routeData.nm / kn;
  const d = Math.floor(hours / 24), h = Math.round(hours % 24);
  const eta = new Date(Date.now() + hours * 3600e3);
  $('result').hidden = false; $('rErr').hidden = true;
  $('rStraits').textContent = routeData.straits?.length ? routeData.straits.map(id => straitById[id] ? sName(straitById[id]) : id).join(', ') : t('none');
  $('rNm').textContent = Math.round(routeData.nm).toLocaleString(LOCALE);
  $('rKm').textContent = Math.round(routeData.km).toLocaleString(LOCALE) + ' km';
  $('rTime').textContent = (d ? t('days', { d }) : '') + t('hours', { h });
  $('rEta').textContent = eta.toLocaleString(LOCALE, { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  countNear();
  showFuel();
}

// Bir geminin rotaya uzaklığı (yaklaşık, deniz mili)
function nmToRoute(lat, lon) {
  let best = Infinity;
  for (let i = 1; i < routeCoords.length; i++) {
    const [aLat, aLon] = routeCoords[i - 1], [bLat, bLon] = routeCoords[i];
    const k = Math.cos(lat * Math.PI / 180);
    let x = lon, ax = aLon, bx = bLon;
    while (x - ax > 180) x -= 360; while (ax - x > 180) x += 360;
    const dx = (bx - ax) * k, dy = bLat - aLat, px = (x - ax) * k, py = lat - aLat;
    const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(px - t * dx, py - t * dy) * 60);
  }
  return best;
}
function countNear() {
  if (!routeCoords.length) return;
  let n = 0;
  for (const s of ships.values()) if (nmToRoute(s.lat, s.lon) < 25) n++;
  $('rNear').textContent = t('nearVal', { n });
}

// ---------- Gemiler (AIS) ----------
const ships = new Map(); // mmsi -> {data, marker, seen}
const shipSvg = (moving) => `<svg width="18" height="18" viewBox="0 0 18 18"><path d="M9 1 L14 15 L9 12 L4 15 Z" fill="${moving ? '#13a3ff' : '#9aa9b9'}" stroke="#0b2545" stroke-width="1.2"/></svg>`;
function shipIcon(s) {
  const moving = (s.sog ?? 0) > 0.5;
  const rot = s.hdg ?? s.cog ?? 0;
  return L.divIcon({ className: 'ship', iconSize: [18, 18], html: `<div style="transform:rotate(${rot}deg)">${shipSvg(moving)}</div>` });
}
function shipPopup(s) {
  return `<b>${esc(s.name || t('unnamed'))}</b><br>MMSI: ${esc(s.mmsi)}<br>
    ${esc(t('sog'))}: ${s.sog != null ? esc(Number(s.sog).toFixed(1)) + ' kn' : '—'} · ${esc(t('cog'))}: ${s.cog != null ? esc(Math.round(s.cog)) + '°' : '—'}
    ${s.dest ? '<br>' + esc(t('dest')) + ': ' + esc(s.destId ? portName(s.destId) : s.dest) : ''}${s.demo ? '<br><i>' + esc(t('demoShip')) + '</i>' : ''}`;
}

const MAX_SHIPS = 4000;
function upsertShips(list) {
  const now = Date.now();
  for (const s of list) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon) || Math.abs(s.lat) > 90) continue;
    let e = ships.get(s.mmsi);
    if (!e) {
      if (ships.size >= MAX_SHIPS) continue;
      e = { marker: L.marker([s.lat, s.lon], { icon: shipIcon(s) }).addTo(shipLayer) };
      e.marker.bindPopup(() => shipPopup(e));
      ships.set(s.mmsi, e);
    } else {
      e.marker.setLatLng([s.lat, s.lon]);
      if ((e.hdg ?? e.cog) !== (s.hdg ?? s.cog) || ((e.sog ?? 0) > .5) !== ((s.sog ?? 0) > .5)) e.marker.setIcon(shipIcon(s));
    }
    Object.assign(e, s, { seen: now, lat: s.lat, lon: s.lon });
  }
}
// 15 dakikadır sinyal vermeyen gemileri sil
setInterval(() => {
  const cut = Date.now() - 15 * 60e3;
  for (const [k, e] of ships) if (e.seen < cut) { e.marker.remove(); ships.delete(k); }
  $('aisInfo').textContent = infoText();
  countNear();
}, 5000);

let mode = null, connected = false, ws = null;
const MIN_ZOOM_LIVE = 5;
function infoText() {
  if (mode === 'live' && map.getZoom() < MIN_ZOOM_LIVE) return t('zoomIn');
  if (mode === 'demo') return t('demoInfo', { n: ships.size });
  return t('shipsOnMap', { n: ships.size });
}
function setMode(m, c) {
  mode = m; connected = c;
  $('dot').className = m === 'demo' ? 'demo' : c ? 'live' : 'off';
  $('aisMode').textContent = m === 'demo' ? t('aisDemo') : c ? t('aisLive') : t('aisWaiting');
  $('aisInfo').textContent = infoText();
}

function sendBbox() {
  if (!ws || ws.readyState !== 1 || mode !== 'live' || map.getZoom() < MIN_ZOOM_LIVE) return;
  const b = map.getBounds();
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  ws.send(JSON.stringify({ type: 'bbox', s: clamp(b.getSouth(), -90, 90), n: clamp(b.getNorth(), -90, 90), w: clamp(b.getWest(), -180, 180), e: clamp(b.getEast(), -180, 180) }));
}
let bboxTimer;
map.on('moveend', () => { clearTimeout(bboxTimer); bboxTimer = setTimeout(sendBbox, 600); $('aisInfo').textContent = infoText(); });

function connectAis() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ais');
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.type === 'status') { setMode(m.mode, m.mode === 'demo' || !!m.connected); if (m.mode === 'live') sendBbox(); }
    else if (m.type === 'ships') upsertShips(m.ships);
    else if (m.type === 'error') $('aisInfo').textContent = m.message;
  };
  ws.onclose = () => { setMode(mode, false); $('aisMode').textContent = t('aisLost'); setTimeout(connectAis, 4000); };
}
connectAis();

// ---------- Boğazlar ----------
let straits = [], straitById = {};
const closed = new Set((() => { try { return JSON.parse(localStorage.getItem('p2p-closed') || '[]'); } catch { return []; } })());
const straitMarkers = {};
function straitIcon(s) {
  const c = closed.has(s.id);
  return L.divIcon({ className: '', iconSize: null, iconAnchor: [0, 0],
    html: `<button class="strait ${c ? 'closed' : ''}" title="${esc(sName(s))}: ${esc(c ? t('clickOpen') : t('clickClose'))}"><i></i><span>${esc(sName(s))}</span><b>${esc(c ? t('closed') : t('open'))}</b></button>` });
}
function renderStraits() {
  for (const s of straits) straitMarkers[s.id].setIcon(straitIcon(s));
  $('straitList').innerHTML = straits.map(s => `<label class="chk"><input type="checkbox" data-strait="${esc(s.id)}" ${closed.has(s.id) ? '' : 'checked'}> ${esc(sName(s))}</label>`).join('');
  try { localStorage.setItem('p2p-closed', JSON.stringify([...closed])); } catch {}
}
function toggleStrait(id, open) {
  if (open === undefined) open = closed.has(id);
  open ? closed.delete(id) : closed.add(id);
  renderStraits(); calcRoute();
}
fetch('/api/straits').then(r => r.json()).then(list => {
  straits = list; straitById = Object.fromEntries(list.map(s => [s.id, s]));
  for (const s of list) {
    const m = L.marker(s.at, { icon: straitIcon(s), zIndexOffset: 1000, keyboard: false }).addTo(map);
    m.on('click', () => toggleStrait(s.id));
    straitMarkers[s.id] = m;
  }
  renderStraits();
});
const zoomCls = () => map.getContainer().classList.toggle('zlow', map.getZoom() < 5);
map.on('zoomend', zoomCls); zoomCls();
$('straitList').onchange = e => { const id = e.target.dataset.strait; if (id) toggleStrait(id, e.target.checked); };
$('openAll').onclick = () => { closed.clear(); renderStraits(); calcRoute(); };

// ---------- Yakıt, CO₂, maliyet ----------
// Yaklaşık değerler: servis hızı ve o hızdaki günlük yakıt tüketimi
const SHIPS = [
  { id: 'feeder', name: 'Feeder konteyner gemisi (~1.000 TEU)', v: 17, c: 25 },
  { id: 'container', name: 'Konteyner gemisi (~8.000 TEU)', v: 21, c: 130 },
  { id: 'bulk', name: 'Dökme yük gemisi (Panamax)', v: 14, c: 32 },
  { id: 'tanker', name: 'Tanker (Aframax)', v: 14.5, c: 45 },
  { id: 'roro', name: 'Ro-Ro / feribot', v: 20, c: 60 },
  { id: 'coaster', name: 'Küçük kuru yük (coaster)', v: 11, c: 7 },
  { id: 'custom', name: 'Özel (değerleri kendiniz girin)', v: null, c: null }
];
const fmt = (n, d = 0) => n.toLocaleString(LOCALE, { maximumFractionDigits: d });
const store = { get(k, d) { try { const v = localStorage.getItem('p2p-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('p2p-' + k, JSON.stringify(v)); } catch {} } };
$('shipType').innerHTML = SHIPS.map(s => `<option value="${s.id}">${esc(t('ship_' + s.id))}</option>`).join('');
{
  const saved = store.get('ship', { type: 'bulk', cons: 32, vref: 14, price: 600 });
  $('shipType').value = saved.type; $('cons').value = saved.cons; $('vref').value = saved.vref; $('price').value = saved.price;
}
$('shipType').onchange = () => {
  const s = SHIPS.find(x => x.id === $('shipType').value);
  if (s.v) { $('cons').value = s.c; $('vref').value = s.v; $('speed').value = s.v; }
  routeData ? showResult() : showFuel();
};
for (const id of ['cons', 'vref', 'price']) $(id).oninput = () => showFuel();
function showFuel() {
  store.set('ship', { type: $('shipType').value, cons: $('cons').value, vref: $('vref').value, price: $('price').value });
  if (!routeData) return;
  $('fuelBox').hidden = false;
  const v = Math.max(1, Number($('speed').value) || 14), vr = Math.max(1, Number($('vref').value) || v);
  const cons = Math.max(0, Number($('cons').value) || 0), price = Math.max(0, Number($('price').value) || 0);
  const days = routeData.nm / v / 24;
  const fuel = cons * (v / vr) ** 3 * days;
  $('fFuel').textContent = fmt(fuel, 1) + ' ' + t('ton') + ' (' + fmt(cons * (v / vr) ** 3, 1) + ' ' + t('tpd') + ')';
  $('fCo2').textContent = fmt(fuel * 3.114, 0) + ' ' + t('ton');
  $('fCost').textContent = fmt(fuel * price, 0) + ' USD';
}

// ---------- Rotada hava ve deniz (Open-Meteo) ----------
const wxLayer = L.layerGroup().addTo(map);
const hav = (a, b) => { const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
function samplePoints(cs, n) {
  const d = [0]; for (let i = 1; i < cs.length; i++) d.push(d[i - 1] + hav(cs[i - 1], cs[i]));
  const total = d[d.length - 1], out = [];
  for (let k = 0; k < n; k++) {
    const t = total * (k + 0.5) / n; let i = 1; while (i < d.length - 1 && d[i] < t) i++;
    const f = (t - d[i - 1]) / ((d[i] - d[i - 1]) || 1), a = cs[i - 1], b = cs[i];
    out.push([a[0] + (b[0] - a[0]) * f, ((a[1] + (b[1] - a[1]) * f + 540) % 360) - 180]);
  }
  return out;
}
const waveColor = h => h == null ? '#9aa9b9' : h < 1 ? '#1f9d55' : h < 2.5 ? '#f2c230' : h < 4 ? '#f08a24' : '#d63b25';
const compass = deg => deg == null ? '' : t('compass')[Math.round(deg / 45) % 8];
let wxReq = 0;
async function loadWeather() {
  const my = ++wxReq;
  wxLayer.clearLayers();
  $('wxBox').hidden = false; $('wxSum').textContent = t('wxLoading');
  const n = Math.max(4, Math.min(20, Math.round(routeData.nm / 150)));
  const pts = samplePoints(routeCoords, n);
  try {
    const r = await fetch('/api/weather?pts=' + pts.map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join('|'));
    const d = await r.json();
    if (my !== wxReq) return;
    if (!r.ok) throw new Error(t('wxFail'));
    let maxW = null, maxWind = null;
    for (const p of d) {
      if (p.wave != null && (!maxW || p.wave > maxW.wave)) maxW = p;
      if (p.wind != null && (!maxWind || p.wind > maxWind.wind)) maxWind = p;
      L.circleMarker([p.lat, p.lon], { radius: 7, color: '#0b2545', weight: 2, fillColor: waveColor(p.wave), fillOpacity: 1 })
        .bindPopup(`<b>${esc(t('wave'))}: ${p.wave != null ? esc(fmt(p.wave, 1)) + ' m' : esc(t('noData'))}</b>${p.period != null ? ' · ' + esc(t('period')) + ' ' + esc(fmt(p.period, 0)) + ' ' + esc(t('sec')) : ''}${p.waveDir != null ? '<br>' + esc(t('waveDir')) + ': ' + esc(compass(p.waveDir)) + ' (' + esc(Math.round(p.waveDir)) + '°)' : ''}<br>${esc(t('wind'))}: ${p.wind != null ? esc(fmt(p.wind, 0)) + ' kn ' + esc(compass(p.windDir)) : esc(t('noData'))}${p.time ? '<br><small>' + esc(p.time.replace('T', ' ')) + ' UTC</small>' : ''}`)
        .addTo(wxLayer);
    }
    $('wxSum').textContent = maxW || maxWind
      ? t('wxSum', { w: maxW ? fmt(maxW.wave, 1) + ' m' : '—', k: maxWind ? fmt(maxWind.wind, 0) + ' kn' : '—' })
      : t('wxNone');
  } catch (e) {
    if (my === wxReq) $('wxSum').textContent = navigator.onLine ? t('wxFail') : t('wxOffline');
  }
}
$('showWx').onchange = e => e.target.checked ? wxLayer.addTo(map) : wxLayer.remove();

// ---------- GPX ve özet ----------
$('gpx').onclick = () => {
  if (!routeData) return;
  const x = s => String(s).replace(/[<>&'"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', "'": '&apos;', '"': '&quot;' }[c]));
  const name = routeData.stops.map(pName).join(' - ');
  const pts = routeData.geometry.coordinates.map(([lon, lat], i, a) => `    <rtept lat="${lat.toFixed(5)}" lon="${lon.toFixed(5)}"><name>${i === 0 ? x(pName(routeData.from)) : i === a.length - 1 ? x(pName(routeData.to)) : 'WP' + String(i).padStart(3, '0')}</name></rtept>`).join('\n');
  const gpx = `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Port to Port" xmlns="http://www.topografix.com/GPX/1/1">\n  <rte>\n    <name>${x(name)}</name>\n${pts}\n  </rte>\n</gpx>\n`;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([gpx], { type: 'application/gpx+xml' }));
  a.download = `${routeData.from.id}-${routeData.to.id}.gpx`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
$('copyRoute').onclick = async () => {
  if (!routeData) return;
  const text = [routeData.stops.map(pName).join(' → '), `${t('sumDist')}: ${$('rNm').textContent} nm (${$('rKm').textContent})`, `${t('sumSpeed')}: ${$('speed').value} kn, ${t('sumDur')}: ${$('rTime').textContent}`, `${t('sumStraits')}: ${$('rStraits').textContent}`, `${t('sumFuel')}: ${$('fFuel').textContent}, CO₂: ${$('fCo2').textContent}, ${t('sumCost')}: ${$('fCost').textContent}`, $('wxSum').textContent].join('\n');
  try { await navigator.clipboard.writeText(text); $('copyRoute').textContent = t('copied'); } catch { $('copyRoute').textContent = t('copyFail'); }
  setTimeout(() => $('copyRoute').textContent = t('copy'), 1500);
};

// ---------- Ayarlar: AIS anahtarı ----------
fetch('/api/settings').then(r => r.json()).then(s => { $('keyMsg').textContent = s.hasKey ? t('keyHas') : t('keyNo'); }).catch(() => {});
$('saveKey').onclick = async () => {
  $('keyMsg').textContent = t('saving');
  try {
    const r = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aisKey: $('aisKey').value }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error || 'Hata');
    $('aisKey').value = '';
    for (const e of ships.values()) e.marker.remove(); ships.clear();
    $('keyMsg').textContent = d.hasKey ? t('keySaved') : t('keyRemoved');
  } catch (e) { $('keyMsg').textContent = t('keyFail') + e.message; }
};

$('showShips').onchange = e => e.target.checked ? shipLayer.addTo(map) : shipLayer.remove();
$('showSeamarks').onchange = e => e.target.checked ? seamarks.addTo(map) : seamarks.remove();
}
