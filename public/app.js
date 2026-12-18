{
const $ = id => document.getElementById(id);
applyI18n();
// İnternet durumu rozeti
const netBadge = () => { let b = document.getElementById('net'); if (!b) { b = document.createElement('span'); b.id = 'net'; b.className = 'offline'; document.querySelector('.top').after(b); } b.textContent = t('offline'); b.hidden = navigator.onLine; };
addEventListener('online', netBadge); addEventListener('offline', netBadge); netBadge();
for (const b of document.querySelectorAll('[data-lang]')) b.onclick = () => setLang(b.dataset.lang);
const regionNames = (() => { try { return new Intl.DisplayNames([LANG], { type: 'region' }); } catch { return null; } })();
const ccName = cc => { try { return (regionNames && regionNames.of(cc)) || cc; } catch { return cc; } };
const pName = p => (LANG === 'en' && p.name_en) || p.name;
const pCountry = p => p.major ? ((LANG === 'en' && p.country_en) || p.country) : ccName(p.cc);
const sName = s => (LANG === 'en' && s.name_en) || s.name;
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n, d = 0) => n.toLocaleString(LOCALE, { maximumFractionDigits: d });
const store = { get(k, d) { try { const v = localStorage.getItem('p2p-' + k); return v == null ? d : JSON.parse(v); } catch { return d; } }, set(k, v) { try { localStorage.setItem('p2p-' + k, JSON.stringify(v)); } catch {} } };
const fmtTime = ms => new Date(ms).toLocaleString(LOCALE, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const fmtDur = hours => { const d = Math.floor(hours / 24), h = Math.round(hours % 24); return (d ? t('days', { d }) : '') + t('hours', { h }); };

// ---------- Tema ----------
let dark = store.get('dark', false);
function applyTheme() {
  document.body.classList.toggle('dark', dark);
  $('theme').textContent = dark ? '☀' : '☾';
  if (landLayer) landLayer.setStyle(landStyle());
}
const landStyle = () => dark ? { color: '#5a6e84', weight: 0.6, fillColor: '#2e3d4f', fillOpacity: 1 } : { color: '#9fb0a0', weight: 0.6, fillColor: '#e8e4d8', fillOpacity: 1 };
$('theme').onclick = () => { dark = !dark; store.set('dark', dark); applyTheme(); };

// ---------- Harita ----------
const map = L.map('map', { worldCopyJump: true, zoomControl: true }).setView([39, 30], 5);
// İnternetsiz taban harita: gömülü dünya kara verisi (her zaman altta durur)
map.createPane('landPane'); map.getPane('landPane').style.zIndex = 150;
let landLayer = null, landGeo = null;
fetch('/api/land').then(r => r.json()).then(g => {
  landGeo = g;
  landLayer = L.geoJSON(g, { pane: 'landPane', renderer: L.canvas({ pane: 'landPane' }), interactive: false, style: landStyle() }).addTo(map);
}).catch(() => {});
applyTheme();
L.tileLayer(window.P2P_TILES?.osm || '/tiles/osm/{z}/{x}/{y}.png', {
  maxZoom: 18, className: 'osm-tiles', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);
const seamarks = L.tileLayer(window.P2P_TILES?.seamark || '/tiles/seamark/{z}/{x}/{y}.png', {
  maxZoom: 18, attribution: '© <a href="https://www.openseamap.org">OpenSeaMap</a>'
}).addTo(map);

const zoneLayer = L.layerGroup().addTo(map);
const portLayer = L.layerGroup().addTo(map);
const minorPortLayer = L.layerGroup();
const trackLayer = L.layerGroup().addTo(map);
const shipLayer = L.layerGroup().addTo(map);
let routeLine = null, routeCoords = [];

// ---------- Limanlar ----------
let ports = [], portById = {};
const portName = id => portById[id] ? pName(portById[id]) : id;
const portIcon = L.divIcon({ className: '', html: '<div class="port-dot"></div>', iconSize: [12, 12] });
const norm = s => String(s).toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ');
const portPopup = p => `<b>${esc(pName(p))}</b><br>${esc(pCountry(p))} · <small>${esc(p.id)}</small><br>
  <button class="pbtn" data-set="from" data-id="${esc(p.id)}">${esc(t('setFrom'))}</button><button class="pbtn" data-set="to" data-id="${esc(p.id)}">${esc(t('setTo'))}</button><button class="pbtn" data-set="via" data-id="${esc(p.id)}">${esc(t('setVia'))}</button>`;

// Liman arama kutusu (binlerce liman için açılır liste yerine)
let comboSeq = 0;
function search(q) {
  const n = norm(q).trim();
  if (!n) return ports.filter(p => p.major).slice(0, 60);
  const out = [];
  for (const p of ports) {
    const name = p._n, i = name.indexOf(n);
    let r = -1;
    if (i === 0) r = 0; else if (i > 0 && name[i - 1] === ' ') r = 1; else if (p.id.toLowerCase() === n.replace(/ /g, '')) r = 0; else if (i > 0) r = 3; else if (p._c.startsWith(n)) r = 4;
    if (r >= 0) out.push([r - (p.major ? 0.5 : 0), p]);
  }
  out.sort((a, b) => a[0] - b[0] || a[1]._n.localeCompare(b[1]._n));
  return out.slice(0, 60).map(x => x[1]);
}
function makeCombo(input, onPick) {
  const wrap = input.parentElement;
  const list = document.createElement('ul');
  list.className = 'cbl'; list.setAttribute('role', 'listbox'); list.id = 'cbl' + (++comboSeq); list.hidden = true;
  wrap.appendChild(list);
  input.setAttribute('aria-controls', list.id);
  input.placeholder = t('searchPh');
  let items = [], active = -1;
  const label = p => `${pName(p)} · ${pCountry(p)}`;
  const set = (id, fire) => {
    const p = portById[id]; if (!p) return;
    input.dataset.id = id; input.value = label(p);
    if (fire) onPick(id);
  };
  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  const render = () => {
    list.innerHTML = items.length
      ? items.map((p, i) => `<li role="option" id="${list.id}-${i}" data-i="${i}" aria-selected="${i === active}">${esc(pName(p))} <small>${esc(pCountry(p))} · ${esc(p.id)}</small></li>`).join('')
      : `<li class="none">${esc(t('noMatch'))}</li>`;
    list.hidden = false; input.setAttribute('aria-expanded', 'true');
    if (active >= 0) { input.setAttribute('aria-activedescendant', `${list.id}-${active}`); list.children[active]?.scrollIntoView({ block: 'nearest' }); }
  };
  const open = q => { items = search(q); active = items.length ? 0 : -1; render(); };
  input.addEventListener('focus', () => { input.select(); open(''); });
  input.addEventListener('input', () => open(input.value));
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault(); if (list.hidden) return open(input.value);
      active = Math.max(0, Math.min(items.length - 1, active + (e.key === 'ArrowDown' ? 1 : -1))); render();
    } else if (e.key === 'Enter') {
      if (!list.hidden && items[active]) { e.preventDefault(); set(items[active].id, true); close(); input.blur(); }
    } else if (e.key === 'Escape') { close(); set(input.dataset.id); input.blur(); }
  });
  list.addEventListener('mousedown', e => {
    const li = e.target.closest('li[data-i]'); if (!li) return;
    e.preventDefault(); set(items[+li.dataset.i].id, true); close(); input.blur();
  });
  input.addEventListener('blur', () => setTimeout(() => { close(); set(input.dataset.id); }, 120));
  return { get value() { return input.dataset.id; }, set value(id) { set(id); } };
}
const fromBox = makeCombo($('from'), () => calcRoute());
const toBox = makeCombo($('to'), () => calcRoute());

fetch('/api/ports').then(r => r.json()).then(list => {
  ports = list;
  for (const p of ports) { p._n = norm(pName(p)); p._c = norm(pCountry(p)); portById[p.id] = p; }
  ports.sort((a, b) => a._n.localeCompare(b._n));
  fromBox.value = portById[localStorage.getItem('p2p-from')] ? localStorage.getItem('p2p-from') : 'TRIST';
  toBox.value = portById[localStorage.getItem('p2p-to')] ? localStorage.getItem('p2p-to') : 'NLRTM';
  if (localStorage.getItem('p2p-speed')) $('speed').value = localStorage.getItem('p2p-speed');
  const minorRenderer = L.canvas({ padding: 0.3 });
  for (const p of ports) {
    if (p.major) L.marker([p.lat, p.lon], { icon: portIcon, title: pName(p) }).bindPopup(() => portPopup(p)).addTo(portLayer);
    else L.circleMarker([p.lat, p.lon], { renderer: minorRenderer, radius: 4, weight: 1.5, color: '#fff', fillColor: '#ff6f59', fillOpacity: 0.9 }).bindPopup(() => portPopup(p)).addTo(minorPortLayer);
  }
  minorZoom();
  vias = vias.filter(id => portById[id]);
  renderVias();
  calcRoute();
});
// Küçük limanlar yalnızca yakınlaşınca görünür
const minorZoom = () => map.getZoom() >= 6 ? minorPortLayer.addTo(map) : minorPortLayer.remove();
map.on('zoomend', minorZoom);

map.on('popupopen', e => {
  const el = e.popup.getElement();
  el.querySelectorAll('[data-set]').forEach(b => b.onclick = () => {
    if (b.dataset.set === 'via') { vias.push(b.dataset.id); renderVias(); } else (b.dataset.set === 'from' ? fromBox : toBox).value = b.dataset.id;
    map.closePopup(); calcRoute();
  });
  el.querySelectorAll('[data-track]').forEach(b => b.onclick = () => { toggleTrack(Number(b.dataset.track)); map.closePopup(); });
});

$('swap').onclick = () => { const f = fromBox.value; fromBox.value = toBox.value; toBox.value = f; calcRoute(); };
$('routeForm').onsubmit = e => { e.preventDefault(); calcRoute(); };
$('speed').oninput = () => { if (routeData) { clearTimeout(window._spd); window._spd = setTimeout(() => { showResult(); simulateWx(); }, 300); } };
$('depart').onchange = () => { if (routeData) { showResult(); simulateWx(); } };
const departMs = () => { const v = $('depart').value; const ms = v ? new Date(v).getTime() : NaN; return Number.isFinite(ms) ? ms : Date.now(); };

// ---------- Rota ----------
let routeData = null;
// ---------- Ara limanlar ----------
let vias = store.get('vias', []);
let viaBoxes = [];
function renderVias() {
  $('vias').innerHTML = vias.map((id, i) => `<div class="via"><label for="via${i}">${esc(t('viaN', { n: i + 1 }))}</label><div class="combo"><input id="via${i}" class="cbx" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false" aria-autocomplete="list"></div><button type="button" class="x" data-del="${i}" aria-label="${esc(t('removeVia', { n: i + 1 }))}">×</button></div>`).join('');
  viaBoxes = vias.map((id, i) => { const b = makeCombo($('via' + i), v => { vias[i] = v; store.set('vias', vias); calcRoute(); }); b.value = id; return b; });
  store.set('vias', vias);
}
$('addVia').onclick = () => { vias.push(ports.find(p => p.major && p.id !== fromBox.value && p.id !== toBox.value)?.id || ports[0].id); renderVias(); calcRoute(); };
$('vias').onclick = e => { const i = e.target.dataset.del; if (i !== undefined) { vias.splice(Number(i), 1); renderVias(); calcRoute(); } };

const zoneLabel = ids => ids.map(id => zoneById[id] ? sName(zoneById[id]) : id).join(', ');
async function calcRoute() {
  if (!ports.length) return;
  const stops = [fromBox.value, ...vias, toBox.value].filter((id, i, a) => id && (i === 0 || id !== a[i - 1]));
  if (stops.length < 2) return;
  $('go').disabled = true; $('go').textContent = t('calculating');
  try { localStorage.setItem('p2p-from', fromBox.value); localStorage.setItem('p2p-to', toBox.value); localStorage.setItem('p2p-speed', $('speed').value); } catch {}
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
      zones: [...new Set(legs.flatMap(l => l.zones || []))],
      ignoredZones: [...new Set(legs.flatMap(l => l.ignoredZones || []))],
      geometry: { type: 'LineString', coordinates: legs.flatMap((l, i) => i ? l.geometry.coordinates.slice(1) : l.geometry.coordinates) }
    };
    routeData = d;
    // Tarih çizgisini geçen rotalar için boylamları sürekli yap
    let prev = null;
    routeCoords = d.geometry.coordinates.map(([lon, lat]) => {
      if (prev !== null) while (lon - prev > 180) lon -= 360; while (prev !== null && prev - lon > 180) lon += 360;
      prev = lon; return [lat, lon];
    });
    stopEdit(true);
    drawRoute();
    map.fitBounds(L.latLngBounds(routeCoords), { padding: [40, 40] });
    showResult();
    loadWeather();
  } catch (err) {
    routeData = null; routeCoords = []; wx = null;
    stopEdit(true);
    if (routeLine) { routeLine.remove(); routeLine = null; }
    $('result').hidden = false; $('rNm').textContent = '—';
    for (const id of ['rKm', 'rTime', 'rEta', 'rEtaWx', 'rNear', 'rStraits', 'rZones']) $(id).textContent = '—';
    $('rErr').textContent = err.message; $('rErr').hidden = false; $('rZoneNote').hidden = true;
    $('fuelBox').hidden = true; $('wxBox').hidden = true; wxLayer.clearLayers();
  } finally {
    $('go').disabled = false; $('go').textContent = t('go');
  }
}

let routeHalo = null, routeDash = null;
function drawRoute() {
  if (routeLine) routeLine.remove();
  routeHalo = L.polyline(routeCoords, { color: '#0b2545', weight: 7, opacity: .35 });
  routeDash = L.polyline(routeCoords, { color: '#ff6f59', weight: 3.5, dashArray: '8 6' });
  routeLine = L.layerGroup([routeHalo, routeDash]).addTo(map);
}

// ---------- Rotayı elle düzenleme ----------
let editing = false, edited = false, original = null, baseBad = new Set();
const editLayer = L.layerGroup().addTo(map), badLayer = L.layerGroup().addTo(map);
const vtxIcon = L.divIcon({ className: '', html: '<div class="vtx"></div>', iconSize: [14, 14] });
const midIcon = L.divIcon({ className: '', html: '<div class="mid"></div>', iconSize: [10, 10] });
const toLonLat = () => routeCoords.map(([lat, lon]) => [((lon + 540) % 360) - 180, lat]);
async function landCheck(coords) {
  const r = await fetch('/api/land-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ coords }) });
  return r.ok ? (await r.json()).bad : [];
}
function renderHandles() {
  editLayer.clearLayers();
  if (!editing) return;
  const n = routeCoords.length;
  for (let i = 0; i < n - 1; i++) {
    // Ara nokta ekleme tutamacı (parçanın ortası)
    const a = routeCoords[i], b = routeCoords[i + 1];
    const mid = L.marker([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], { icon: midIcon, draggable: true, keyboard: false, zIndexOffset: 1500 }).addTo(editLayer);
    mid.on('dragstart', () => { routeCoords.splice(i + 1, 0, [mid.getLatLng().lat, mid.getLatLng().lng]); });
    mid.on('drag', () => { const ll = mid.getLatLng(); routeCoords[i + 1] = [ll.lat, ll.lng]; routeHalo.setLatLngs(routeCoords); routeDash.setLatLngs(routeCoords); });
    mid.on('dragend', () => applyEdit());
    mid.on('click', () => { routeCoords.splice(i + 1, 0, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); applyEdit(); });
    if (i === 0) continue; // kalkış limanı sabit
    const v = L.marker(a, { icon: vtxIcon, draggable: true, keyboard: false, zIndexOffset: 2000 }).addTo(editLayer);
    v.on('drag', () => { const ll = v.getLatLng(); routeCoords[i] = [ll.lat, ll.lng]; routeHalo.setLatLngs(routeCoords); routeDash.setLatLngs(routeCoords); });
    v.on('dragend', () => applyEdit());
    const del = e => { L.DomEvent.stop(e); if (routeCoords.length > 2) { routeCoords.splice(i, 1); applyEdit(); } };
    v.on('contextmenu', del); v.on('dblclick', del);
  }
}
let wxTimer = null, chkSeq = 0;
function applyEdit() {
  edited = true;
  let km = 0; for (let i = 1; i < routeCoords.length; i++) km += hav(routeCoords[i - 1], routeCoords[i]);
  routeData.km = km; routeData.nm = km / 1.852;
  routeData.geometry = { type: 'LineString', coordinates: toLonLat() };
  drawRoute(); renderHandles(); showResult();
  $('resetRoute').hidden = false;
  clearTimeout(wxTimer); wxTimer = setTimeout(loadWeather, 900);
  const my = ++chkSeq;
  landCheck(routeData.geometry.coordinates).then(bad => {
    if (my !== chkSeq || !routeData) return;
    bad = bad.filter(i => !(baseBad.has('s' + i) && i === 0) && !(baseBad.has('e') && i === routeCoords.length - 2)); // liman uçlarındaki kısa parçalar
    badLayer.clearLayers();
    for (const i of bad) L.polyline([routeCoords[i], routeCoords[i + 1]], { color: '#d63b25', weight: 5 }).addTo(badLayer);
    $('editWarn').textContent = t('editLand', { n: bad.length }); $('editWarn').hidden = !bad.length;
  }).catch(() => {});
}
function startEdit() {
  if (!routeData) return;
  editing = true;
  if (!original) {
    original = { coords: routeCoords.map(c => c.slice()), nm: routeData.nm, km: routeData.km, geometry: routeData.geometry };
    // Hesaplanan rotada liman uçları zaten karaya değiyorsa bunları uyarı dışı bırak
    landCheck(routeData.geometry.coordinates).then(bad => { baseBad = new Set(); if (bad.includes(0)) baseBad.add('s0'); if (bad.includes(routeCoords.length - 2)) baseBad.add('e'); }).catch(() => {});
  }
  $('editRoute').textContent = t('editDone'); $('editRoute').classList.add('on'); $('editHint').hidden = false;
  map.doubleClickZoom.disable();
  renderHandles();
}
function stopEdit(discard) {
  editing = false;
  editLayer.clearLayers();
  $('editRoute').textContent = t('editRoute'); $('editRoute').classList.remove('on'); $('editHint').hidden = true;
  map.doubleClickZoom.enable();
  if (discard) { edited = false; original = null; badLayer.clearLayers(); $('resetRoute').hidden = true; $('editWarn').hidden = true; }
}
$('editRoute').onclick = () => editing ? stopEdit(false) : startEdit();
$('resetRoute').onclick = () => {
  if (!original) return;
  routeCoords = original.coords.map(c => c.slice()); routeData.nm = original.nm; routeData.km = original.km; routeData.geometry = original.geometry;
  const wasEditing = editing;
  stopEdit(true); drawRoute(); showResult(); loadWeather();
  if (wasEditing) startEdit();
};

function showResult() {
  const kn = Math.max(1, Number($('speed').value) || 14);
  const hours = routeData.nm / kn;
  const eta = new Date(departMs() + hours * 3600e3);
  $('result').hidden = false; $('rErr').hidden = true;
  $('rStraits').textContent = routeData.straits?.length ? routeData.straits.map(id => straitById[id] ? sName(straitById[id]) : id).join(', ') : t('none');
  $('rZones').textContent = routeData.zones?.length ? zoneLabel(routeData.zones) : t('none');
  $('rZones').classList.toggle('bad', !!routeData.zones?.length);
  const notes = [];
  if (routeData.zones?.length) notes.push(t('zonePass', { z: zoneLabel(routeData.zones) }));
  if (routeData.ignoredZones?.length) notes.push(t('zoneIgnored', { z: zoneLabel(routeData.ignoredZones) }));
  $('rZoneNote').textContent = notes.join(' '); $('rZoneNote').hidden = !notes.length;
  $('rNm').textContent = Math.round(routeData.nm).toLocaleString(LOCALE) + (edited ? ' ✎' : '');
  $('rNm').title = edited ? t('editedTag') : '';
  $('rKm').textContent = Math.round(routeData.km).toLocaleString(LOCALE) + ' km';
  $('rTime').textContent = fmtDur(hours);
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
    const tt = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy || 1)));
    best = Math.min(best, Math.hypot(px - tt * dx, py - tt * dy) * 60);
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
const shipSvg = (moving, tr) => `<svg width="18" height="18" viewBox="0 0 18 18"><path d="M9 1 L14 15 L9 12 L4 15 Z" fill="${tr ? '#ffd166' : moving ? '#13a3ff' : '#9aa9b9'}" stroke="#0b2545" stroke-width="1.2"/></svg>`;
function shipIcon(s) {
  const moving = (s.sog ?? 0) > 0.5, tr = tracked.has(s.mmsi);
  const rot = s.hdg ?? s.cog ?? 0;
  return L.divIcon({ className: 'ship' + (tr ? ' tracked' : ''), iconSize: [18, 18], html: `<div style="transform:rotate(${rot}deg)">${shipSvg(moving, tr)}</div>` });
}
function shipPopup(s) {
  const dest = destOf(s);
  return `<b>${esc(s.name || t('unnamed'))}</b><br>MMSI: ${esc(s.mmsi)}<br>
    ${esc(t('sog'))}: ${s.sog != null ? esc(Number(s.sog).toFixed(1)) + ' kn' : '—'} · ${esc(t('cog'))}: ${s.cog != null ? esc(Math.round(s.cog)) + '°' : '—'}
    ${s.dest ? '<br>' + esc(t('dest')) + ': ' + esc(dest ? portName(dest) : s.dest) : ''}${s.demo ? '<br><i>' + esc(t('demoShip')) + '</i>' : ''}
    <br><button class="pbtn" data-track="${esc(s.mmsi)}">${esc(tracked.has(s.mmsi) ? t('untrack') : t('track'))}</button>`;
}

const MAX_SHIPS = 4000;
function upsertShips(list) {
  const now = Date.now();
  for (const s of list) {
    if (!Number.isFinite(s.lat) || !Number.isFinite(s.lon) || Math.abs(s.lat) > 90) continue;
    let e = ships.get(s.mmsi);
    if (!e) {
      if (ships.size >= MAX_SHIPS && !tracked.has(s.mmsi)) continue;
      e = { mmsi: s.mmsi, marker: L.marker([s.lat, s.lon], { icon: shipIcon(s), zIndexOffset: tracked.has(s.mmsi) ? 500 : 0 }).addTo(shipLayer) };
      e.marker.bindPopup(() => shipPopup(e));
      ships.set(s.mmsi, e);
    } else {
      e.marker.setLatLng([s.lat, s.lon]);
      if ((e.hdg ?? e.cog) !== (s.hdg ?? s.cog) || ((e.sog ?? 0) > .5) !== ((s.sog ?? 0) > .5)) e.marker.setIcon(shipIcon(s));
    }
    Object.assign(e, s, { seen: now, lat: s.lat, lon: s.lon });
    if (tracked.has(s.mmsi)) trackPoint(e);
  }
}
// 15 dakikadır sinyal vermeyen gemileri sil (izlenenler hariç)
setInterval(() => {
  const cut = Date.now() - 15 * 60e3;
  for (const [k, e] of ships) if (e.seen < cut && !tracked.has(k)) { e.marker.remove(); ships.delete(k); }
  $('aisInfo').textContent = infoText();
  countNear();
  renderTracked();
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
const sendTrack = () => { if (ws && ws.readyState === 1 && mode === 'live') ws.send(JSON.stringify({ type: 'track', mmsi: [...tracked.keys()] })); };
let bboxTimer;
map.on('moveend', () => { clearTimeout(bboxTimer); bboxTimer = setTimeout(sendBbox, 600); $('aisInfo').textContent = infoText(); });

function connectAis() {
  ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ais');
  ws.onmessage = ev => {
    const m = JSON.parse(ev.data);
    if (m.type === 'status') { setMode(m.mode, m.mode === 'demo' || !!m.connected); if (m.mode === 'live') { sendBbox(); sendTrack(); } }
    else if (m.type === 'ships') upsertShips(m.ships);
    else if (m.type === 'error') $('aisInfo').textContent = m.message;
  };
  ws.onclose = () => { setMode(mode, false); $('aisMode').textContent = t('aisLost'); setTimeout(connectAis, 4000); };
}

// ---------- Gemi takibi ----------
// tracked: mmsi -> {mmsi, name, trail: [[lat, lon, ms]], line, rem, remAt, remNm, remDest}
const tracked = new Map();
for (const s of store.get('tracked', [])) tracked.set(s.mmsi, { mmsi: s.mmsi, name: s.name, trail: s.trail || [] });
const saveTracked = () => store.set('tracked', [...tracked.values()].map(({ mmsi, name, trail }) => ({ mmsi, name, trail: trail.slice(-1500) })));
const portNorm = s => norm(s).replace(/ /g, '').toUpperCase();
let portNameIndex = null;
// AIS "hedef" metnini bilinen bir limana eşle (ör. "TRIST", "TR IST", "ISTANBUL")
function destOf(s) {
  if (s.destId && portById[s.destId]) return s.destId;
  if (!s.dest || !ports.length) return null;
  const up = s.dest.toUpperCase().replace(/[^A-Z]/g, '');
  if (up.length === 5 && portById[up]) return up;
  if (!portNameIndex) {
    portNameIndex = new Map();
    for (const p of ports) for (const n of [p.name, p.name_en]) if (n) { const k = portNorm(n.split(/[ (]/)[0]); if (k.length > 3 && (!portNameIndex.has(k) || p.major)) portNameIndex.set(k, p.id); }
  }
  return portNameIndex.get(portNorm(s.dest.split(/[ ,/>(]/)[0])) || null;
}
function drawTrail(tr) {
  if (tr.line) tr.line.remove();
  if (tr.trail.length < 2) return;
  let prev = null;
  const pts = tr.trail.map(([lat, lon]) => { if (prev !== null) { while (lon - prev > 180) lon -= 360; while (prev - lon > 180) lon += 360; } prev = lon; return [lat, lon]; });
  tr.line = L.polyline(pts, { color: '#ffd166', weight: 3, opacity: 0.9 }).addTo(trackLayer);
}
function trackPoint(e) {
  const tr = tracked.get(e.mmsi);
  tr.name = e.name || tr.name;
  const last = tr.trail[tr.trail.length - 1], now = Date.now();
  if (!last || Math.hypot(last[0] - e.lat, last[1] - e.lon) > 0.01 || now - last[2] > 10 * 60e3) {
    tr.trail.push([e.lat, e.lon, now]);
    if (tr.trail.length > 1500) tr.trail.shift();
    drawTrail(tr);
    clearTimeout(trackPoint._t); trackPoint._t = setTimeout(saveTracked, 3000);
  }
  // Hedef limana kalan rota (2 dakikada bir yenilenir)
  const dest = destOf(e);
  if (dest && (!tr.remAt || now - tr.remAt > 120e3 || tr.remDest !== dest)) {
    tr.remAt = now; tr.remDest = dest;
    fetch(`/api/route-point?lat=${e.lat.toFixed(4)}&lon=${e.lon.toFixed(4)}&to=${encodeURIComponent(dest)}&closed=${encodeURIComponent([...closed].join(','))}`)
      .then(r => r.ok ? r.json() : null).then(d => {
        if (!d || !tracked.has(e.mmsi)) return;
        tr.remNm = d.nm;
        if (tr.rem) tr.rem.remove();
        let prev = null;
        const pts = d.geometry.coordinates.map(([lon, lat]) => { if (prev !== null) { while (lon - prev > 180) lon -= 360; while (prev - lon > 180) lon += 360; } prev = lon; return [lat, lon]; });
        tr.rem = L.polyline(pts, { color: '#ffd166', weight: 2, dashArray: '4 6', opacity: 0.9 }).addTo(trackLayer);
        renderTracked();
      }).catch(() => {});
  }
}
function toggleTrack(mmsi) {
  if (tracked.has(mmsi)) {
    const tr = tracked.get(mmsi); if (tr.line) tr.line.remove(); if (tr.rem) tr.rem.remove();
    tracked.delete(mmsi);
  } else {
    const e = ships.get(mmsi);
    tracked.set(mmsi, { mmsi, name: e?.name || '', trail: [] });
    if (e) trackPoint(e);
  }
  const e = ships.get(mmsi); if (e) { e.marker.setIcon(shipIcon(e)); e.marker.setZIndexOffset(tracked.has(mmsi) ? 500 : 0); }
  saveTracked(); sendTrack(); renderTracked();
}
function renderTracked() {
  $('trackBox').hidden = !tracked.size;
  if (!tracked.size) return;
  const now = Date.now();
  $('trackList').innerHTML = `<p class="hint">${esc(t('trackHint'))}</p>` + [...tracked.values()].map(tr => {
    const e = ships.get(tr.mmsi), dest = e && destOf(e), kn = e?.sog;
    const ago = e?.seen ? Math.round((now - e.seen) / 60e3) : null;
    const rem = tr.remNm != null && dest ? `${fmt(tr.remNm)} nm${kn > 0.5 ? ' · ' + fmtTime(now + tr.remNm / kn * 3600e3) : ''}` : null;
    return `<div class="trk">
      <div class="trkH"><b>${esc(tr.name || e?.name || t('unnamed'))}</b> <small>MMSI ${esc(tr.mmsi)}</small></div>
      <div class="row"><span>${esc(t('sog'))} / ${esc(t('cog'))}</span><b>${kn != null ? esc(fmt(kn, 1)) + ' kn' : '—'} · ${e?.cog != null ? esc(Math.round(e.cog)) + '°' : '—'}</b></div>
      <div class="row"><span>${esc(t('trackDest'))}</span><b>${dest ? esc(portName(dest)) : e?.dest ? esc(e.dest) : esc(t('trackNoDest'))}</b></div>
      ${rem ? `<div class="row"><span>${esc(t('remaining'))}</span><b>${esc(rem)}</b></div>` : ''}
      <div class="row"><span>${esc(t('lastSeen'))}</span><b>${ago == null ? '—' : ago < 1 ? esc(t('agoNow')) : esc(t('agoMin', { n: ago }))}</b></div>
      <div class="acts"><button type="button" class="ghost" data-show="${esc(tr.mmsi)}">${esc(t('show'))}</button><button type="button" class="ghost" data-untrack="${esc(tr.mmsi)}">${esc(t('untrack'))}</button></div>
    </div>`;
  }).join('');
}
$('trackList').onclick = e => {
  const sh = e.target.dataset.show, un = e.target.dataset.untrack;
  if (un) toggleTrack(Number(un));
  if (sh) {
    const s = ships.get(Number(sh)), tr = tracked.get(Number(sh)), last = tr?.trail[tr.trail.length - 1];
    const ll = s ? [s.lat, s.lon] : last ? [last[0], last[1]] : null;
    if (ll) { map.setView(ll, Math.max(map.getZoom(), 7)); if (s) s.marker.openPopup(); }
  }
};
for (const tr of tracked.values()) drawTrail(tr);
renderTracked();
connectAis();

// ---------- Boğazlar ve riskli bölgeler ----------
let straits = [], straitById = {}, zones = [], zoneById = {};
const closed = new Set(store.get('closed', []));
const straitMarkers = {}, zoneMarkers = {}, zonePolys = {};
function straitIcon(s) {
  const c = closed.has(s.id);
  return L.divIcon({ className: '', iconSize: null, iconAnchor: [0, 0],
    html: `<button class="strait ${c ? 'closed' : ''}" title="${esc(sName(s))}: ${esc(c ? t('clickOpen') : t('clickClose'))}"><i></i><span>${esc(sName(s))}</span><b>${esc(c ? t('closed') : t('open'))}</b></button>` });
}
function zoneIcon(z) {
  const c = closed.has(z.id);
  return L.divIcon({ className: '', iconSize: null, iconAnchor: [0, 0],
    html: `<button class="strait zone ${c ? 'closed' : ''}" title="${esc(sName(z))} (${esc(t('risk_' + z.risk))}): ${esc(c ? t('zoneClickAllow') : t('zoneClickAvoid'))}"><i>!</i><span>${esc(t('risk_' + z.risk))}</span><b>${esc(c ? t('avoiding') : t('avoid') + '?')}</b></button>` });
}
const zoneStyle = z => closed.has(z.id) ? { color: '#d63b25', weight: 2, dashArray: '6 4', fillColor: '#d63b25', fillOpacity: 0.22 } : { color: '#f08a24', weight: 1.5, dashArray: '6 4', fillColor: '#f08a24', fillOpacity: 0.08 };
function renderClosed() {
  for (const s of straits) straitMarkers[s.id].setIcon(straitIcon(s));
  for (const z of zones) { zoneMarkers[z.id].setIcon(zoneIcon(z)); zonePolys[z.id].setStyle(zoneStyle(z)); }
  $('straitList').innerHTML = straits.map(s => `<label class="chk"><input type="checkbox" data-strait="${esc(s.id)}" ${closed.has(s.id) ? '' : 'checked'}> ${esc(sName(s))}</label>`).join('');
  $('zoneList').innerHTML = zones.map(z => `<label class="chk"><input type="checkbox" data-zone="${esc(z.id)}" ${closed.has(z.id) ? 'checked' : ''}> ${esc(sName(z))} <small>· ${esc(t('risk_' + z.risk))}</small></label>`).join('');
  store.set('closed', [...closed]);
}
function toggleClosed(id, isClosed) {
  if (isClosed === undefined) isClosed = !closed.has(id);
  isClosed ? closed.add(id) : closed.delete(id);
  renderClosed(); calcRoute();
}
Promise.all([fetch('/api/straits').then(r => r.json()), fetch('/api/zones').then(r => r.json())]).then(([sl, zl]) => {
  straits = sl; straitById = Object.fromEntries(sl.map(s => [s.id, s]));
  zones = zl; zoneById = Object.fromEntries(zl.map(z => [z.id, z]));
  for (const s of sl) {
    const m = L.marker(s.at, { icon: straitIcon(s), zIndexOffset: 1000, keyboard: false }).addTo(map);
    m.on('click', () => toggleClosed(s.id)); straitMarkers[s.id] = m;
  }
  for (const z of zl) {
    zonePolys[z.id] = L.polygon(z.poly.map(([lon, lat]) => [lat, lon]), { ...zoneStyle(z), interactive: false }).addTo(zoneLayer);
    const m = L.marker(z.at, { icon: zoneIcon(z), zIndexOffset: 900, keyboard: false }).addTo(map);
    m.on('click', () => toggleClosed(z.id)); zoneMarkers[z.id] = m;
  }
  renderClosed();
  if (routeData) showResult();
});
const zoomCls = () => map.getContainer().classList.toggle('zlow', map.getZoom() < 5);
map.on('zoomend', zoomCls); zoomCls();
$('straitList').onchange = e => { const id = e.target.dataset.strait; if (id) toggleClosed(id, !e.target.checked); };
$('zoneList').onchange = e => { const id = e.target.dataset.zone; if (id) toggleClosed(id, e.target.checked); };
$('openAll').onclick = () => { for (const s of straits) closed.delete(s.id); renderClosed(); calcRoute(); };

// ---------- Yakıt, CO₂, maliyet ----------
// Yaklaşık değerler: servis hızı ve o hızdaki günlük yakıt tüketimi
const SHIPS = [
  { id: 'feeder', v: 17, c: 25 }, { id: 'container', v: 21, c: 130 }, { id: 'bulk', v: 14, c: 32 },
  { id: 'tanker', v: 14.5, c: 45 }, { id: 'roro', v: 20, c: 60 }, { id: 'coaster', v: 11, c: 7 }, { id: 'custom', v: null, c: null }
];
$('shipType').innerHTML = SHIPS.map(s => `<option value="${s.id}">${esc(t('ship_' + s.id))}</option>`).join('');
{
  const saved = store.get('ship', { type: 'bulk', cons: 32, vref: 14, price: 600 });
  $('shipType').value = saved.type; $('cons').value = saved.cons; $('vref').value = saved.vref; $('price').value = saved.price;
}
$('shipType').onchange = () => {
  const s = SHIPS.find(x => x.id === $('shipType').value);
  if (s.v) { $('cons').value = s.c; $('vref').value = s.v; $('speed').value = s.v; }
  if (routeData) { showResult(); simulateWx(); } else showFuel();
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

// ---------- Rotada hava: varış saatine göre tahmin (Open-Meteo, 7 gün) ----------
const wxLayer = L.layerGroup().addTo(map);
const hav = (a, b) => { const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
// Rota üzerinde eşit aralıklı noktalar; her nokta bir parçanın ortası
function samplePoints(cs, n) {
  const d = [0]; for (let i = 1; i < cs.length; i++) d.push(d[i - 1] + hav(cs[i - 1], cs[i]));
  const total = d[d.length - 1], out = [];
  for (let k = 0; k < n; k++) {
    const tt = total * (k + 0.5) / n; let i = 1; while (i < d.length - 1 && d[i] < tt) i++;
    const f = (tt - d[i - 1]) / ((d[i] - d[i - 1]) || 1), a = cs[i - 1], b = cs[i];
    out.push([a[0] + (b[0] - a[0]) * f, ((a[1] + (b[1] - a[1]) * f + 540) % 360) - 180]);
  }
  return out;
}
const waveColor = h => h == null ? '#9aa9b9' : h < 1 ? '#1f9d55' : h < 2.5 ? '#f2c230' : h < 4 ? '#f08a24' : '#d63b25';
const compass = deg => deg == null ? '' : t('compass')[Math.round(deg / 45) % 8];
// Kaba hız kaybı: dalga yüksekliği ve rüzgâra göre hız çarpanı
const speedFactor = (wave, wind) => {
  let f = wave == null ? 1 : wave < 1.5 ? 1 : wave < 2.5 ? 0.96 : wave < 3.5 ? 0.9 : wave < 4.5 ? 0.8 : wave < 6 ? 0.68 : 0.55;
  if (wind != null && wind >= 34) f *= 0.92;
  return f;
};
const at = (times, vals, sec) => {
  if (!times.length) return null;
  const i = Math.round((sec - times[0]) / 3600);
  return i < 0 || i >= times.length ? undefined : vals[i] ?? null;
};
let wx = null, wxReq = 0;
async function loadWeather() {
  const my = ++wxReq;
  wx = null; wxLayer.clearLayers();
  $('wxBox').hidden = false; $('wxSum').textContent = t('wxLoading'); $('wxWarn').innerHTML = ''; $('rEtaWx').textContent = '…';
  const n = Math.max(6, Math.min(40, Math.round(routeData.nm / 120)));
  const pts = samplePoints(routeCoords, n);
  try {
    const r = await fetch('/api/forecast?pts=' + pts.map(p => p[0].toFixed(3) + ',' + p[1].toFixed(3)).join('|'));
    const d = await r.json();
    if (my !== wxReq) return;
    if (!r.ok) throw new Error(t('wxFail'));
    wx = { pts: d };
    simulateWx();
  } catch (e) {
    if (my !== wxReq) return;
    $('wxSum').textContent = navigator.onLine ? t('wxFail') : t('wxOffline');
    $('rEtaWx').textContent = '—';
  }
}
// Gemiyi parça parça ilerlet: her noktada o saatteki dalga/rüzgâra göre hız düşer
function simulateWx() {
  if (!wx || !routeData) return;
  wxLayer.clearLayers();
  const kn = Math.max(1, Number($('speed').value) || 14), seg = routeData.nm / wx.pts.length;
  let tms = departMs(), maxW = null, maxWind = null, beyond = 0;
  const warns = [];
  wx.steps = [];
  wx.pts.forEach((p, k) => {
    const mid = tms + (seg / 2) / kn * 3600e3, sec = mid / 1000;
    let wave = at(p.t, p.wave, sec), wind = at(p.tw, p.wind, sec);
    const waveDir = at(p.t, p.waveDir, sec), windDir = at(p.tw, p.windDir, sec);
    if (wave === undefined && wind === undefined) beyond += seg;
    if (wave === undefined) wave = null; if (wind === undefined) wind = null;
    const f = speedFactor(wave, wind);
    const step = { lat: p.lat, lon: p.lon, time: mid, wave, wind, waveDir, windDir, f, nm: seg * (k + 0.5) };
    wx.steps.push(step);
    tms += seg / (kn * f) * 3600e3;
    if (wave != null && (!maxW || wave > maxW.wave)) maxW = step;
    if (wind != null && (!maxWind || wind > maxWind.wind)) maxWind = step;
    if ((wave != null && wave >= 4) || (wind != null && wind >= 34)) warns.push(step);
    L.circleMarker([p.lat, p.lon], { radius: 7, color: '#0b2545', weight: 2, fillColor: waveColor(wave), fillOpacity: 1 })
      .bindPopup(`<b>${esc(t('expected'))}: ${esc(fmtTime(mid))}</b><br>${esc(t('wave'))}: ${wave != null ? esc(fmt(wave, 1)) + ' m' : esc(t('noData'))}${waveDir != null ? ' ' + esc(compass(waveDir)) : ''}<br>${esc(t('wind'))}: ${wind != null ? esc(fmt(wind, 0)) + ' kn ' + esc(compass(windDir)) : esc(t('noData'))}${f < 1 ? '<br>' + esc(t('speedLoss')) + ': %' + esc(Math.round((1 - f) * 100)) : ''}`)
      .addTo(wxLayer);
  });
  wx.eta = tms;
  const calm = departMs() + routeData.nm / kn * 3600e3, delayH = (tms - calm) / 3600e3;
  wx.delayH = delayH; wx.warns = warns; wx.beyond = beyond;
  $('rEtaWx').textContent = fmtTime(tms) + (delayH >= 1 ? ' (+' + fmtDur(delayH).trim() + ')' : '');
  const w = maxW ? fmt(maxW.wave, 1) + ' m' : '—', kk = maxWind ? fmt(maxWind.wind, 0) + ' kn' : '—';
  $('wxSum').textContent = !maxW && !maxWind ? t('wxNone') : delayH >= 1 ? t('wxSumEta', { w, k: kk, d: fmtDur(delayH).trim() }) : t('wxSumOk', { w, k: kk });
  wx.warnText = warns.map(s => t('wxWarnItem', { time: fmtTime(s.time), nm: fmt(s.nm), cond: [s.wave != null ? fmt(s.wave, 1) + ' m ' + t('wave').toLowerCase() : '', s.wind != null ? fmt(s.wind, 0) + ' kn ' + t('wind').toLowerCase() + (s.wind >= 34 ? ' (' + t('gale') + ')' : '') : ''].filter(Boolean).join(', ') }));
  $('wxWarn').innerHTML = warns.slice(0, 8).map((s, i) => `<li><button type="button" class="linkish" data-wi="${i}">⚠ ${esc(wx.warnText[i])}</button></li>`).join('')
    + (beyond > 1 ? `<li class="muted">${esc(t('wxBeyond', { nm: fmt(beyond) }))}</li>` : '');
}
$('wxWarn').onclick = e => { const i = e.target.closest('[data-wi]')?.dataset.wi; if (i != null && wx?.warns[i]) map.setView([wx.warns[i].lat, wx.warns[i].lon], Math.max(map.getZoom(), 6)); };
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
  const text = [routeData.stops.map(pName).join(' → '), `${t('sumDist')}: ${$('rNm').textContent} nm (${$('rKm').textContent})`, `${t('sumSpeed')}: ${$('speed').value} kn, ${t('sumDur')}: ${$('rTime').textContent}`, `${t('etaWx')}: ${$('rEtaWx').textContent}`, `${t('sumStraits')}: ${$('rStraits').textContent}`, `${t('zonesUsed')}: ${$('rZones').textContent}`, `${t('sumFuel')}: ${$('fFuel').textContent}, CO₂: ${$('fCo2').textContent}, ${t('sumCost')}: ${$('fCost').textContent}`, $('wxSum').textContent].join('\n');
  try { await navigator.clipboard.writeText(text); $('copyRoute').textContent = t('copied'); } catch { $('copyRoute').textContent = t('copyFail'); }
  setTimeout(() => $('copyRoute').textContent = t('copy'), 1500);
};

// ---------- Sefer planı (PDF) ----------
const dm = (v, pos, neg) => { const a = Math.abs(v), d = Math.floor(a), m = (a - d) * 60; return `${d}°${m.toFixed(1).padStart(4, '0')}′ ${v >= 0 ? pos : neg}`; };
const bearing = (a, b) => { const r = Math.PI / 180, y = Math.sin((b[1] - a[1]) * r) * Math.cos(b[0] * r), x = Math.cos(a[0] * r) * Math.sin(b[0] * r) - Math.sin(a[0] * r) * Math.cos(b[0] * r) * Math.cos((b[1] - a[1]) * r); return (Math.atan2(y, x) / r + 360) % 360; };
// Rota ve kara verisinden basit SVG harita (internetsiz de çalışır)
function planSvg(W = 720) {
  const lats = routeCoords.map(c => c[0]), lons = routeCoords.map(c => c[1]);
  let s = Math.min(...lats), n = Math.max(...lats), w = Math.min(...lons), e = Math.max(...lons);
  const k = Math.cos(((s + n) / 2) * Math.PI / 180);
  let dx = (e - w) * k, dy = n - s;
  const padX = Math.max(dx * 0.08, 0.6), padY = Math.max(dy * 0.08, 0.6);
  w -= padX / k; e += padX / k; s -= padY; n += padY; dx = (e - w) * k; dy = n - s;
  let H = Math.round(W * dy / dx);
  if (H > 460) { const extra = (dy * W / 460 - dx) / 2 / k; w -= extra; e += extra; dx = (e - w) * k; H = 460; }
  if (H < 260) { const extra = (dx * 260 / W - dy) / 2; s -= extra; n += extra; dy = n - s; H = 260; }
  const X = lon => ((lon - w) * k / dx * W), Y = lat => ((n - lat) / dy * H);
  const minPx = 0.8;
  let land = '';
  const geoms = !landGeo ? [] : landGeo.features ? landGeo.features.map(f => f.geometry) : landGeo.geometries || [landGeo];
  for (const g of geoms) {
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
    for (const poly of polys) for (const shift of [-360, 0, 360]) {
      const ring = poly[0]; let bx0 = Infinity, bx1 = -Infinity, by0 = Infinity, by1 = -Infinity;
      for (const [x, y] of ring) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
      if (bx1 + shift < w || bx0 + shift > e || by1 < s || by0 > n) continue;
      for (const r of poly) {
        let d = '', lx = null, ly = null;
        for (const [x, y] of r) { const px = X(x + shift), py = Y(y); if (lx !== null && Math.abs(px - lx) < minPx && Math.abs(py - ly) < minPx) continue; d += (d ? 'L' : 'M') + px.toFixed(1) + ' ' + py.toFixed(1); lx = px; ly = py; }
        if (d) land += `<path d="${d}Z"/>`;
      }
    }
  }
  const route = routeCoords.map(([la, lo], i) => (i ? 'L' : 'M') + X(lo).toFixed(1) + ' ' + Y(la).toFixed(1)).join('');
  const stops = routeData.stops.map(p => { let lo = p.lon; const ref = routeCoords[0][1]; while (lo - ref > 180) lo -= 360; while (ref - lo > 180) lo += 360; return `<circle cx="${X(lo).toFixed(1)}" cy="${Y(p.lat).toFixed(1)}" r="5" fill="#ff6f59" stroke="#fff" stroke-width="2"/><text x="${(X(lo) + 8).toFixed(1)}" y="${(Y(p.lat) - 8).toFixed(1)}">${esc(pName(p))}</text>`; }).join('');
  const warns = (wx?.warns || []).map(st => { let lo = st.lon; const ref = routeCoords[0][1]; while (lo - ref > 180) lo -= 360; while (ref - lo > 180) lo += 360; return `<circle cx="${X(lo).toFixed(1)}" cy="${Y(st.lat).toFixed(1)}" r="5" fill="#d63b25" stroke="#fff" stroke-width="1.5"/>`; }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="100%"><rect width="${W}" height="${H}" fill="#cfe4ec"/><g fill="#efe9dc" stroke="#9fb0a0" stroke-width=".6">${land}</g><path d="${route}" fill="none" stroke="#0b2545" stroke-width="5" stroke-opacity=".3"/><path d="${route}" fill="none" stroke="#ff6f59" stroke-width="2.5"/>${warns}<g font-family="Inter,sans-serif" font-size="12" font-weight="600" fill="#0b2545" paint-order="stroke" stroke="#fff" stroke-width="3">${stops}</g></svg>`;
}
function planHtml() {
  const kn = Math.max(1, Number($('speed').value) || 14), dep = departMs();
  // Ara noktalar: rota köşeleri (çok fazlaysa seyreltilmiş), her biri için bacak, rota ve tahmini zaman
  const cs = routeData.geometry.coordinates.map(([lon, lat]) => [lat, lon]);
  let idx = cs.map((_, i) => i);
  if (idx.length > 60) { const step = (cs.length - 1) / 59; idx = [...new Set(Array.from({ length: 60 }, (_, i) => Math.round(i * step)))]; }
  let cum = 0;
  const timeAt = nmDone => {
    if (!wx?.steps?.length) return dep + nmDone / kn * 3600e3;
    const seg = routeData.nm / wx.steps.length; let tt = dep, left = nmDone;
    for (const st of wx.steps) { const d = Math.min(seg, left); tt += d / (kn * st.f) * 3600e3; left -= d; if (left <= 0) break; }
    return tt;
  };
  const rows = idx.map((ci, j) => {
    const p = cs[ci];
    let leg = 0, crs = '';
    if (j) { for (let q = idx[j - 1] + 1; q <= ci; q++) leg += hav(cs[q - 1], cs[q]) / 1.852; crs = Math.round(bearing(cs[idx[j - 1]], p)).toString().padStart(3, '0'); }
    cum += leg;
    const name = j === 0 ? pName(routeData.from) : j === idx.length - 1 ? pName(routeData.to) : '';
    return `<tr><td>${j + 1}</td><td>${esc(name)}</td><td>${dm(p[0], 'N', 'S')}</td><td>${dm(p[1], 'E', 'W')}</td><td>${crs}</td><td>${j ? fmt(leg, 1) : ''}</td><td>${fmt(cum, 0)}</td><td>${esc(fmtTime(timeAt(cum)))}</td></tr>`;
  }).join('');
  const warn = wx?.warnText?.length ? '<ul>' + wx.warnText.map(w => `<li>${esc(w)}</li>`).join('') + '</ul>' : `<p>${esc(wx ? t('planNoWarn') : t('wxFail'))}</p>`;
  const zonesTxt = routeData.zones?.length ? zoneLabel(routeData.zones) : t('none');
  return `<!DOCTYPE html><html lang="${LANG}"><head><meta charset="utf-8"><title>${esc(t('planTitle'))}</title><style>
    @page{size:A4;margin:14mm}body{font:11px/1.45 Inter,Segoe UI,Arial,sans-serif;color:#0b1b2e;margin:0}
    h1{font:700 22px/1.1 Inter,Segoe UI,sans-serif;margin:0 0 2px;color:#0b2545}h2{font:600 14px Inter,Segoe UI,sans-serif;margin:16px 0 6px;color:#0b2545;border-bottom:2px solid #ff6f59;padding-bottom:3px}
    .sub{color:#567;margin:0 0 10px}.grid{display:grid;grid-template-columns:1fr 1fr;gap:2px 24px}.kv{display:flex;justify-content:space-between;border-bottom:1px solid #e3e8ee;padding:3px 0}.kv b{text-align:right}
    table{width:100%;border-collapse:collapse;font-size:10px}th,td{padding:3px 5px;border-bottom:1px solid #e3e8ee;text-align:left;white-space:nowrap}th{background:#eef3f8}tr{page-break-inside:avoid}
    .map{border:1px solid #cdd6df;border-radius:6px;overflow:hidden;margin-top:6px}.note{color:#567;font-size:9.5px;margin-top:14px}ul{margin:0;padding-left:18px}
  </style></head><body>
    <h1>${esc(t('planTitle'))}: ${esc(routeData.stops.map(pName).join(' → '))}</h1>
    <p class="sub">${esc(t('planMade'))}: ${esc(new Date().toLocaleString(LOCALE))} · Port to Port</p>
    <div class="grid">
      <div class="kv"><span>${esc(t('sumDist'))}</span><b>${fmt(routeData.nm)} nm (${fmt(routeData.km)} km)</b></div>
      <div class="kv"><span>${esc(t('sumSpeed'))}</span><b>${esc($('speed').value)} kn</b></div>
      <div class="kv"><span>${esc(t('planDepart'))}</span><b>${esc(fmtTime(dep))}</b></div>
      <div class="kv"><span>${esc(t('time'))}</span><b>${esc($('rTime').textContent)}</b></div>
      <div class="kv"><span>${esc(t('planCalm'))}</span><b>${esc(fmtTime(dep + routeData.nm / kn * 3600e3))}</b></div>
      <div class="kv"><span>${esc(t('planWx'))}</span><b>${esc($('rEtaWx').textContent)}</b></div>
      <div class="kv"><span>${esc(t('straitsUsed'))}</span><b>${esc($('rStraits').textContent)}</b></div>
      <div class="kv"><span>${esc(t('zonesUsed'))}</span><b>${esc(zonesTxt)}</b></div>
    </div>
    <div class="map">${planSvg()}</div>
    <h2>${esc(t('planWarn'))}</h2>${warn}
    <h2>${esc(t('planFuel'))}</h2>
    <div class="grid">
      <div class="kv"><span>${esc(t('shipType'))}</span><b>${esc($('shipType').selectedOptions[0]?.textContent || '')}</b></div>
      <div class="kv"><span>${esc(t('fuel'))}</span><b>${esc($('fFuel').textContent)}</b></div>
      <div class="kv"><span>${esc(t('co2'))}</span><b>${esc($('fCo2').textContent)}</b></div>
      <div class="kv"><span>${esc(t('cost'))}</span><b>${esc($('fCost').textContent)}</b></div>
    </div>
    <h2>${esc(t('planWpts'))}</h2>
    <table><thead><tr><th>${esc(t('planNo'))}</th><th></th><th>${esc(t('planLat'))}</th><th>${esc(t('planLon'))}</th><th>${esc(t('planCourse'))}</th><th>${esc(t('planLeg'))}</th><th>${esc(t('planCum'))}</th><th>${esc(t('planEta'))}</th></tr></thead><tbody>${rows}</tbody></table>
    <p class="note">${esc(t('planNote'))} ${esc(t('footer'))}</p>
  </body></html>`;
}
$('plan').onclick = async () => {
  if (!routeData) return;
  const html = planHtml(), file = `sefer-plani-${routeData.from.id}-${routeData.to.id}.pdf`;
  const btn = $('plan'), old = btn.textContent;
  if (window.p2p?.savePdf) {
    // Masaüstü uygulaması: doğrudan PDF olarak kaydet
    btn.disabled = true;
    try { const r = await window.p2p.savePdf(html, file); if (r?.saved) btn.textContent = '✓ PDF'; }
    catch (e) { alert(t('planFailed') + e.message); }
    finally { btn.disabled = false; setTimeout(() => btn.textContent = old, 2500); }
    return;
  }
  if (window.P2P_WEB) {
    // Telefon: planı yeni sekmede aç ve yazdır (iPhone: Paylaş → Yazdır → PDF olarak kaydet)
    const w = window.open(URL.createObjectURL(new Blob([html.replace('</body>', '<script>setTimeout(()=>print(),500)<\/script></body>')], { type: 'text/html' })), '_blank');
    if (w) return;
  }
  // Tarayıcı: yazdırma penceresi ("PDF olarak kaydet" seçilebilir)
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 300);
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

// ---------- Sürüm ve güncelleme kontrolü (GitHub Releases) ----------
const REPO = 'tunaozkek-blip/port-to-port';
let VERSION = null;
const newer = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); } return false; };
async function checkUpdate(manual) {
  if (!VERSION) return;
  if (manual) $('updMsg').textContent = t('updChecking');
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: 'application/vnd.github+json' } });
    if (!r.ok) throw new Error(r.status);
    const rel = await r.json(), v = String(rel.tag_name || '').replace(/^v/i, '');
    store.set('updChecked', Date.now());
    if (v && newer(v, VERSION)) {
      const url = /^https:\/\/github\.com\//.test(rel.html_url) ? rel.html_url : `https://github.com/${REPO}/releases/latest`;
      $('updBar').innerHTML = `${esc(t('updNew', { v }))} <a href="${esc(url)}" target="_blank" rel="noopener">${esc(t('updGet'))}</a>`;
      $('updBar').hidden = false;
      if (manual) $('updMsg').textContent = t('updNew', { v });
    } else if (manual) $('updMsg').textContent = t('updLatest');
  } catch { if (manual) $('updMsg').textContent = t('updFail'); }
}
fetch('/api/status').then(r => r.json()).then(s => {
  VERSION = s.version; $('ver').textContent = s.version || '—';
  if (navigator.onLine && Date.now() - store.get('updChecked', 0) > 12 * 3600e3) checkUpdate(false);
}).catch(() => {});
$('checkUpd').onclick = () => checkUpdate(true);

// ---------- Telefondan kullanım ----------
const isLocal = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(location.hostname);
if (window.P2P_WEB) {
  // Telefon (web) sürümü: canlı AIS ve bilgisayar ayarları yok
  $('settings').hidden = true; $('checkUpd').hidden = true;
  const n = document.createElement('p'); n.className = 'hint'; n.textContent = t('webAis'); $('ais').appendChild(n);
} else if (!isLocal) {
  // Telefondan bağlı: anahtar ayarını gizle
  $('settings').hidden = true;
  const n = document.createElement('p'); n.className = 'hint'; n.textContent = t('lanPhone'); $('ais').appendChild(n);
} else {
  $('lanBox').hidden = false;
  const renderLan = d => {
    $('lanOn').checked = !!d.enabled;
    if (!d.enabled) { $('lanInfo').innerHTML = ''; return; }
    if (!d.urls?.length) { $('lanInfo').innerHTML = `<p class="hint">${esc(t('lanNoIp'))}</p>`; return; }
    let svg = '';
    try { const q = qrcode(0, 'M'); q.addData(d.urls[0]); q.make(); svg = q.createSvgTag({ cellSize: 5, margin: 3, scalable: true }); } catch {}
    $('lanInfo').innerHTML = `<div class="qr">${svg}</div><p class="hint">${esc(t('lanUrl'))}</p><p class="lanurl">${d.urls.map(u => esc(u)).join('<br>')}</p>
      <button type="button" id="lanRenew" class="ghost">${esc(t('lanRenew'))}</button><p class="note">${esc(t('lanRenewHint'))}</p>`;
    $('lanRenew').onclick = () => setLan(true, true);
  };
  const setLan = async (enabled, renew) => {
    try {
      const r = await fetch('/api/lan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled, renew: !!renew }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || r.status);
      renderLan(d);
    } catch (e) { $('lanInfo').innerHTML = `<p class="err">${esc(t('lanFail') + e.message)}</p>`; $('lanOn').checked = false; }
  };
  $('lanOn').onchange = e => setLan(e.target.checked);
  fetch('/api/lan').then(r => r.json()).then(d => { renderLan(d); if (d.enabled) $('lanBox').open = true; }).catch(() => {});
}
}
