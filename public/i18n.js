// Dil desteği: Türkçe (tr) ve İngilizce (en)
const I18N = {
  tr: {
    sub: 'İki liman seçin, deniz rotasını ve süresini görün. Haritada canlı gemiler akar.',
    from: 'Kalkış limanı', to: 'Varış limanı', speed: 'Hız (knot)', go: 'Rotayı hesapla', calculating: 'Hesaplanıyor…',
    swap: 'Kalkış ve varışı değiştir', addVia: '+ Ara liman ekle', viaN: '{n}. ara liman', removeVia: '{n}. ara limanı kaldır',
    nm: 'deniz mili', km: 'Kilometre', time: 'Seyir süresi', eta: 'Şimdi çıkarsa varış', straitsUsed: 'Geçilen boğazlar', near: 'Rotaya yakın gemi',
    nearVal: '{n} (25 nm içinde)', none: 'Yok', days: '{d} gün ', hours: '{h} saat',
    gpx: 'GPX olarak kaydet', copy: 'Özeti kopyala', copied: 'Kopyalandı', copyFail: 'Kopyalanamadı',
    disclaimer: 'Rota görselleştirme amaçlı basitleştirilmiştir; seyir için kullanılmaz.',
    fuelTitle: 'Yakıt, CO₂ ve maliyet', shipType: 'Gemi tipi', cons: 'Tüketim (ton/gün, servis hızında)', vref: 'Servis hızı (knot)', price: 'Yakıt fiyatı (USD/ton)',
    fuel: 'Tahmini yakıt', co2: 'CO₂ salımı', cost: 'Yakıt maliyeti', ton: 'ton', tpd: 't/gün',
    fuelNote: 'Kaba tahmin: tüketim hızın küpüyle değişir (seçtiğiniz hız ÷ servis hızı)³. CO₂ = yakıt × 3,114.',
    ship_feeder: 'Feeder konteyner gemisi (~1.000 TEU)', ship_container: 'Konteyner gemisi (~8.000 TEU)', ship_bulk: 'Dökme yük gemisi (Panamax)',
    ship_tanker: 'Tanker (Aframax)', ship_roro: 'Ro-Ro / feribot', ship_coaster: 'Küçük kuru yük (coaster)', ship_custom: 'Özel (değerleri kendiniz girin)',
    wxTitle: 'Rotada hava ve deniz', wxLoading: 'Hava durumu alınıyor…', wxShow: 'Haritada dalga noktalarını göster',
    wxNote: 'Open-Meteo anlık tahmini. Renk: yeşil < 1 m, sarı 1–2,5 m, turuncu 2,5–4 m, kırmızı > 4 m dalga.',
    wxSum: 'En yüksek dalga {w}, en kuvvetli rüzgâr {k}. Noktalara tıklayarak ayrıntıyı görün.', wxNone: 'Bu rota için hava verisi bulunamadı.',
    wxFail: 'Hava durumu alınamadı. İnternet bağlantısını kontrol edin.', wave: 'Dalga', period: 'periyot', sec: 'sn', waveDir: 'Dalga yönü', wind: 'Rüzgâr', noData: 'veri yok',
    compass: ['K', 'KD', 'D', 'GD', 'G', 'GB', 'B', 'KB'],
    straitsTitle: 'Boğazlar ve kanallar', straitsHint: 'Kapatmak için haritadaki etikete ya da buradaki kutuya tıklayın. Rota kapalı geçitlerin etrafından yeniden hesaplanır.',
    openAll: 'Tümünü aç', open: 'Açık', closed: 'Kapalı', clickClose: 'açık, kapatmak için tıklayın', clickOpen: 'kapalı, açmak için tıklayın',
    aisConnecting: 'AIS bağlanıyor…', aisDemo: 'AIS: Demo modu', aisLive: 'AIS: Canlı (aisstream.io)', aisWaiting: 'AIS: Bağlantı bekleniyor', aisLost: 'AIS: Sunucu bağlantısı koptu, yeniden deneniyor…',
    zoomIn: 'Canlı gemiler için haritayı biraz yakınlaştırın.', demoInfo: '{n} demo gemi gerçek deniz rotalarında hızlandırılmış zamanla yüzüyor. Canlı veri için aşağıdan API anahtarı girin.',
    shipsOnMap: '{n} gemi haritada.', showShips: 'Gemileri göster', seamarks: 'OpenSeaMap deniz işaretleri',
    keyTitle: 'Canlı gemi verisi (aisstream.io API anahtarı)', keyHint: 'Ücretsiz anahtarı aisstream.io sitesinden alıp buraya yapıştırın. Anahtar yalnızca bu bilgisayarda saklanır. Boş bırakıp kaydederseniz demo moduna dönülür.',
    keyPh: 'API anahtarı', save: 'Kaydet', saving: 'Kaydediliyor…', keyHas: 'Kayıtlı bir anahtar var, canlı mod açık.', keyNo: 'Anahtar yok, demo modunda.',
    keySaved: 'Kaydedildi. Canlı gemiler birkaç saniye içinde gelir (haritayı biraz yakınlaştırın).', keyRemoved: 'Anahtar silindi, demo moduna dönüldü.', keyFail: 'Kaydedilemedi: ',
    unnamed: 'İsimsiz gemi', sog: 'Hız', cog: 'Rota', dest: 'Varış', demoShip: 'Demo gemi',
    setFrom: 'Kalkış yap', setTo: 'Varış yap', setVia: 'Ara liman ekle',
    err_closed: 'Kapalı boğazlar yüzünden bu limanlar arasında deniz yolu yok.', err_noroute: 'Rota bulunamadı.', err_same: 'Kalkış ve varış aynı.', err_unknown: 'Bilinmeyen liman.',
    footer: 'Veri: © OpenStreetMap katkıcıları, OpenSeaMap, aisstream.io, Open-Meteo, Eurostat searoute.',
    offline: 'Çevrimdışı', wxOffline: 'İnternet yok: hava durumu ve canlı gemiler internet gelince görünür. Rota, harita ve hesaplar çalışmaya devam eder.',
    themeToggle: 'Gece/gündüz harita teması', depart: 'Kalkış zamanı (boşsa şimdi)', etaWx: 'Havaya göre varış', zonesUsed: 'Riskli bölgeler',
    plan: 'Sefer planı (PDF)', searchPh: 'Liman ara…', noMatch: 'Eşleşen liman yok', worldPort: 'Liman',
    zonesTitle: 'Riskli bölgeler', zonesHint: 'Kaçınmak istediğiniz bölgeyi işaretleyin ya da haritadaki etikete tıklayın. Rota bölgenin dışından yeniden hesaplanır.',
    avoid: 'Kaçın', avoiding: 'Kaçınılıyor', zoneClickAvoid: 'kaçınmak için tıklayın', zoneClickAllow: 'kaçınmayı bırakmak için tıklayın',
    risk_houthi: 'Husi saldırıları', risk_piracy: 'Korsanlık', risk_war: 'Savaş riski',
    zonePass: 'Rota şu riskli bölgelerden geçiyor: {z}.', zoneIgnored: 'Liman bölgenin içinde ya da çok yakınında olduğu için şu bölgeden kaçınılamadı: {z}.',
    wxCalm: '{d} gecikme', wxNoDelay: 'gecikme yok', wxWarnItem: '{time} · kalkıştan {nm} nm: {cond}', wxBeyond: 'Yolculuğun son {nm} nm\'si 7 günlük tahminin dışında; orada sakin deniz varsayıldı.',
    wxSumEta: 'Tahmine göre en kötü koşullar: {w} dalga, {k} rüzgâr. Koşullar hızı düşürdüğü için varış {d} gecikebilir.',
    wxSumOk: 'Rota boyunca beklenen en yüksek dalga {w}, en kuvvetli rüzgâr {k}. Ciddi bir gecikme beklenmiyor.',
    wxNote2: 'Open-Meteo 7 günlük saatlik tahmini, geminin her noktaya varacağı saate göre okunur. Renk: yeşil < 1 m, sarı 1–2,5 m, turuncu 2,5–4 m, kırmızı > 4 m dalga. Hız kaybı kaba bir tahmindir.',
    expected: 'Beklenen varış', speedLoss: 'Hız kaybı', gale: 'fırtına',
    track: 'İzle', untrack: 'İzlemeyi bırak', trackTitle: 'İzlenen gemiler', show: 'Göster', lastSeen: 'Son sinyal', agoMin: '{n} dk önce', agoNow: 'az önce',
    remaining: 'Kalan', trackDest: 'Hedef', trackNoDest: 'Hedef liman bilinmiyor', trackHint: 'Gemi izlenirken izi haritada çizilir. Canlı modda gemi ekran dışında olsa da konumu güncellenir.',
    appTitle: 'Uygulama', version: 'Sürüm', checkUpd: 'Güncellemeleri denetle', updChecking: 'Denetleniyor…', updLatest: 'En güncel sürümü kullanıyorsunuz.',
    updFail: 'Güncelleme bilgisi alınamadı (internet yok ya da sürüm sayfası erişilemiyor).', updNew: 'Yeni sürüm {v} hazır.', updGet: 'İndir',
    planTitle: 'Sefer planı', planMade: 'Hazırlanma', planRoute: 'Rota', planDepart: 'Kalkış', planCalm: 'Sakin denizde varış', planWx: 'Havaya göre varış',
    planWpts: 'Ara noktalar', planNo: 'No', planLat: 'Enlem', planLon: 'Boylam', planCourse: 'Rota (°)', planLeg: 'Bacak (nm)', planCum: 'Toplam (nm)', planEta: 'Tahmini zaman',
    planWarn: 'Hava uyarıları', planNoWarn: 'Belirgin bir hava uyarısı yok.', planFuel: 'Yakıt ve maliyet', planSaved: 'Kaydedildi: {f}', planFailed: 'PDF oluşturulamadı: ',
    planNote: 'Bu plan görselleştirme amaçlı basitleştirilmiş bir rotaya dayanır; seyir için kullanılmaz.',
    editRoute: 'Rotayı düzenle', editDone: 'Düzenlemeyi bitir', resetRoute: 'Hesaplanan rotaya dön', editedTag: 'elle düzenlendi',
    editHint: 'Noktaları sürükleyerek taşıyın. İki nokta arasındaki soluk noktayı sürükleyin ya da tıklayın: yeni nokta eklenir. Silmek için noktaya sağ tıklayın ya da çift tıklayın. Mesafe, süre, yakıt ve hava hemen güncellenir. Liman, boğaz ya da bölge değiştirirseniz rota yeniden hesaplanır ve düzenleme silinir.',
    editLand: 'Uyarı: düzenlenen rota {n} yerde karadan geçiyor (kırmızı parçalar).',
    lanTitle: 'Telefondan kullan', lanOn: 'Aynı Wi-Fi\'deki telefonlara aç',
    lanHint: 'Açınca aşağıda bir QR kod çıkar. Telefonun kamerasıyla okutun; uygulama telefonda açılır. iPhone\'da Paylaş → "Ana Ekrana Ekle" ile simge olarak ekleyebilirsiniz. Telefon ve bilgisayar aynı Wi-Fi\'de olmalı, bilgisayardaki uygulama açık kalmalı. Windows güvenlik duvarı sorarsa "Özel ağlar" için izin verin.',
    lanUrl: 'Ya da telefonun tarayıcısına bu adresi yazın:', lanNoIp: 'Bilgisayar bir ağa bağlı görünmüyor.', lanRenew: 'Bağlantı anahtarını yenile', lanRenewHint: 'Yenilerseniz eski QR kod ve daha önce bağlanan telefonlar çalışmaz; yeni kodu okutmak gerekir.',
    lanFail: 'Açılamadı: ', lanPhone: 'Telefondan bağlısınız. AIS anahtarı ve telefon ayarları yalnızca bilgisayardan değiştirilebilir.',
    webAis: 'Telefon sürümünde canlı gemi verisi yok (aisstream.io telefondan doğrudan bağlantıya izin vermez); haritada demo gemiler yüzer. Canlı gemiler için bilgisayar uygulamasını kullanın.',
    sumDist: 'Mesafe', sumSpeed: 'Hız', sumDur: 'süre', sumStraits: 'Boğazlar', sumFuel: 'Yakıt', sumCost: 'maliyet'
  },
  en: {
    sub: 'Pick two ports to see the sea route and passage time. Live ships move on the map.',
    from: 'Departure port', to: 'Destination port', speed: 'Speed (knots)', go: 'Calculate route', calculating: 'Calculating…',
    swap: 'Swap departure and destination', addVia: '+ Add stopover', viaN: 'Stopover {n}', removeVia: 'Remove stopover {n}',
    nm: 'nautical miles', km: 'Kilometres', time: 'Passage time', eta: 'Arrival if leaving now', straitsUsed: 'Straits passed', near: 'Ships near route',
    nearVal: '{n} (within 25 nm)', none: 'None', days: '{d} d ', hours: '{h} h',
    gpx: 'Save as GPX', copy: 'Copy summary', copied: 'Copied', copyFail: 'Could not copy',
    disclaimer: 'The route is simplified for visualisation; not for navigation.',
    fuelTitle: 'Fuel, CO₂ and cost', shipType: 'Vessel type', cons: 'Consumption (t/day at service speed)', vref: 'Service speed (knots)', price: 'Fuel price (USD/t)',
    fuel: 'Estimated fuel', co2: 'CO₂ emissions', cost: 'Fuel cost', ton: 't', tpd: 't/day',
    fuelNote: 'Rough estimate: consumption scales with the cube of speed (your speed ÷ service speed)³. CO₂ = fuel × 3.114.',
    ship_feeder: 'Feeder container ship (~1,000 TEU)', ship_container: 'Container ship (~8,000 TEU)', ship_bulk: 'Bulk carrier (Panamax)',
    ship_tanker: 'Tanker (Aframax)', ship_roro: 'Ro-Ro / ferry', ship_coaster: 'Small general cargo (coaster)', ship_custom: 'Custom (enter your own values)',
    wxTitle: 'Weather and sea along the route', wxLoading: 'Loading weather…', wxShow: 'Show wave points on the map',
    wxNote: 'Open-Meteo current forecast. Colour: green < 1 m, yellow 1–2.5 m, orange 2.5–4 m, red > 4 m waves.',
    wxSum: 'Highest waves {w}, strongest wind {k}. Click the points for details.', wxNone: 'No weather data for this route.',
    wxFail: 'Could not load weather. Check your internet connection.', wave: 'Waves', period: 'period', sec: 's', waveDir: 'Wave direction', wind: 'Wind', noData: 'no data',
    compass: ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'],
    straitsTitle: 'Straits and canals', straitsHint: 'Click a label on the map or a box here to close it. The route is recalculated around closed passages.',
    openAll: 'Open all', open: 'Open', closed: 'Closed', clickClose: 'open, click to close', clickOpen: 'closed, click to open',
    aisConnecting: 'AIS connecting…', aisDemo: 'AIS: Demo mode', aisLive: 'AIS: Live (aisstream.io)', aisWaiting: 'AIS: Waiting for connection', aisLost: 'AIS: Server connection lost, retrying…',
    zoomIn: 'Zoom in a little to see live ships.', demoInfo: '{n} demo ships sail real sea routes in fast-forward. Enter an API key below for live data.',
    shipsOnMap: '{n} ships on the map.', showShips: 'Show ships', seamarks: 'OpenSeaMap sea marks',
    keyTitle: 'Live ship data (aisstream.io API key)', keyHint: 'Get a free key at aisstream.io and paste it here. The key is stored only on this computer. Save an empty field to return to demo mode.',
    keyPh: 'API key', save: 'Save', saving: 'Saving…', keyHas: 'A key is saved; live mode is on.', keyNo: 'No key; demo mode.',
    keySaved: 'Saved. Live ships arrive within seconds (zoom in a little).', keyRemoved: 'Key removed; back to demo mode.', keyFail: 'Could not save: ',
    unnamed: 'Unnamed vessel', sog: 'Speed', cog: 'Course', dest: 'Destination', demoShip: 'Demo vessel',
    setFrom: 'Set as departure', setTo: 'Set as destination', setVia: 'Add as stopover',
    err_closed: 'No sea route between these ports because of closed straits.', err_noroute: 'No route found.', err_same: 'Departure and destination are the same.', err_unknown: 'Unknown port.',
    footer: 'Data: © OpenStreetMap contributors, OpenSeaMap, aisstream.io, Open-Meteo, Eurostat searoute.',
    offline: 'Offline', wxOffline: 'No internet: weather and live ships appear when you are back online. Routes, map and calculations keep working.',
    themeToggle: 'Night/day map theme', depart: 'Departure time (empty = now)', etaWx: 'Arrival with weather', zonesUsed: 'Risk areas',
    plan: 'Voyage plan (PDF)', searchPh: 'Search port…', noMatch: 'No matching port', worldPort: 'Port',
    zonesTitle: 'Risk areas', zonesHint: 'Tick an area to avoid, or click its label on the map. The route is recalculated around it.',
    avoid: 'Avoid', avoiding: 'Avoided', zoneClickAvoid: 'click to avoid', zoneClickAllow: 'click to stop avoiding',
    risk_houthi: 'Houthi attacks', risk_piracy: 'Piracy', risk_war: 'War risk',
    zonePass: 'The route passes through these risk areas: {z}.', zoneIgnored: 'Could not avoid this area because the port is inside or right next to it: {z}.',
    wxCalm: '{d} delay', wxNoDelay: 'no delay', wxWarnItem: '{time} · {nm} nm after departure: {cond}', wxBeyond: 'The last {nm} nm of the voyage are beyond the 7-day forecast; calm sea is assumed there.',
    wxSumEta: 'Worst forecast conditions: {w} waves, {k} wind. Weather slows the ship, so arrival may be {d} later.',
    wxSumOk: 'Highest expected waves along the route {w}, strongest wind {k}. No significant delay expected.',
    wxNote2: 'Open-Meteo 7-day hourly forecast, read at the time the ship reaches each point. Colour: green < 1 m, yellow 1–2.5 m, orange 2.5–4 m, red > 4 m waves. Speed loss is a rough estimate.',
    expected: 'Expected arrival', speedLoss: 'Speed loss', gale: 'gale',
    track: 'Track', untrack: 'Stop tracking', trackTitle: 'Tracked ships', show: 'Show', lastSeen: 'Last signal', agoMin: '{n} min ago', agoNow: 'just now',
    remaining: 'Remaining', trackDest: 'Destination', trackNoDest: 'Destination port unknown', trackHint: 'The track is drawn while a ship is followed. In live mode its position updates even when it is off screen.',
    appTitle: 'Application', version: 'Version', checkUpd: 'Check for updates', updChecking: 'Checking…', updLatest: 'You are on the latest version.',
    updFail: 'Could not get update info (no internet or the release page is not reachable).', updNew: 'New version {v} is available.', updGet: 'Download',
    planTitle: 'Voyage plan', planMade: 'Prepared', planRoute: 'Route', planDepart: 'Departure', planCalm: 'Arrival in calm sea', planWx: 'Arrival with weather',
    planWpts: 'Waypoints', planNo: 'No', planLat: 'Latitude', planLon: 'Longitude', planCourse: 'Course (°)', planLeg: 'Leg (nm)', planCum: 'Total (nm)', planEta: 'Estimated time',
    planWarn: 'Weather warnings', planNoWarn: 'No significant weather warnings.', planFuel: 'Fuel and cost', planSaved: 'Saved: {f}', planFailed: 'Could not create PDF: ',
    planNote: 'This plan is based on a route simplified for visualisation; not for navigation.',
    editRoute: 'Edit route', editDone: 'Finish editing', resetRoute: 'Back to calculated route', editedTag: 'edited by hand',
    editHint: 'Drag points to move them. Drag or click the faint point between two points to add one. Right-click or double-click a point to delete it. Distance, time, fuel and weather update at once. Changing ports, straits or areas recalculates the route and discards the edit.',
    editLand: 'Warning: the edited route crosses land in {n} places (red segments).',
    lanTitle: 'Use on phone', lanOn: 'Open to phones on the same Wi-Fi',
    lanHint: 'A QR code appears below when this is on. Scan it with your phone camera and the app opens on the phone. On iPhone use Share → "Add to Home Screen" to add it as an icon. The phone and computer must be on the same Wi-Fi and the desktop app must stay open. If Windows Firewall asks, allow "Private networks".',
    lanUrl: 'Or type this address in the phone browser:', lanNoIp: 'The computer does not seem to be on a network.', lanRenew: 'Renew connection key', lanRenewHint: 'After renewing, the old QR code and phones that connected before stop working until they scan the new code.',
    lanFail: 'Could not open: ', lanPhone: 'Connected from a phone. The AIS key and phone settings can only be changed on the computer.',
    webAis: 'The phone version has no live ship data (aisstream.io does not allow direct connections from a phone); demo ships sail on the map. Use the desktop app for live ships.',
    sumDist: 'Distance', sumSpeed: 'Speed', sumDur: 'time', sumStraits: 'Straits', sumFuel: 'Fuel', sumCost: 'cost'
  }
};
let LANG = (() => { try { return localStorage.getItem('p2p-lang') || 'tr'; } catch { return 'tr'; } })();
if (!I18N[LANG]) LANG = 'tr';
const LOCALE = LANG === 'en' ? 'en-GB' : 'tr-TR';
function t(key, vars) {
  let s = I18N[LANG][key] ?? I18N.tr[key] ?? key;
  if (vars && typeof s === 'string') for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
function applyI18n() {
  document.documentElement.lang = LANG;
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-aria]')) { el.setAttribute('aria-label', t(el.dataset.i18nAria)); el.title = t(el.dataset.i18nAria); }
  for (const el of document.querySelectorAll('[data-i18n-ph]')) el.placeholder = t(el.dataset.i18nPh);
  for (const b of document.querySelectorAll('[data-lang]')) b.setAttribute('aria-pressed', b.dataset.lang === LANG);
}
function setLang(l) {
  if (l === LANG) return;
  try { localStorage.setItem('p2p-lang', l); } catch {}
  location.reload(); // tüm metinler seçilen dille yeniden çizilir; seçimler kayıtlı olduğu için korunur
}
