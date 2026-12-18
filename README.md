# Port to Port

Basitleştirilmiş bir deniz uygulaması. İki liman seçersiniz; uygulama deniz rotasını çizer, mesafeyi (deniz mili / km), seçtiğiniz hızla seyir süresini ve tahmini varış zamanını hesaplar. Haritada OpenSeaMap deniz işaretleri ve aisstream.io'dan canlı gemi konumları görünür.

## İndir (Windows)

**[Releases sayfasından son sürümü indirin](https://github.com/tunaozkek-blip/port-to-port/releases/latest)**: "Assets" altındaki `.exe` kurulum dosyasını (yaklaşık 125 MB) indirip çalıştırın. Node.js veya başka bir şey gerekmez.

Kurulum imzasız olduğu için Windows "bilgisayarınız korundu" uyarısı gösterebilir: "Ek bilgi" ve ardından "Yine de çalıştır" deyin.

## Telefon uygulaması (iPhone / Android, bilgisayar gerekmez)

**https://tunaozkek-blip.github.io/port-to-port/** adresini telefonda Safari'de (Android'de Chrome) açın. iPhone'da Paylaş → **Ana Ekrana Ekle** deyin; uygulama simgesiyle açılır. Rota hesabı, harita, boğazlar, riskli bölgeler, hava durumu, yakıt, rota düzenleme, GPX ve sefer planı telefonun içinde çalışır. İlk açılıştan sonra internetsiz de açılır (gezilen harita bölgeleri saklanır). Canlı AIS gemileri telefonda yoktur (aisstream.io tarayıcıdan bağlantıya izin vermez), demo gemiler görünür.

Telefon sürümü `docs/` klasöründedir ve `npm run build:web` ile üretilir (GitHub Pages bu klasörü yayınlar).

Masaüstü uygulamasında ayrıca **Telefondan kullan** bölümü vardır: açınca çıkan QR kodu aynı Wi-Fi'deki telefonla okutup bilgisayardaki uygulamayı (canlı gemilerle) telefondan kullanabilirsiniz.

## Çalıştırma (geliştiriciler için)

Gerekli: [Node.js](https://nodejs.org) 18 veya üstü.

```bash
cd port-to-port
npm install
npm start
```

Sonra tarayıcıda http://localhost:8080 adresini açın.

API anahtarı yoksa uygulama **demo modunda** açılır: 30 hayali gemi gerçek deniz rotalarında hızlandırılmış zamanla hareket eder.

## Canlı AIS verisi (aisstream.io)

1. https://aisstream.io adresinde ücretsiz hesap açın ve bir API anahtarı oluşturun.
2. `.env.example` dosyasını `.env` adıyla kopyalayın.
3. `AISSTREAM_API_KEY=` satırına anahtarınızı yazın ve `npm start` ile yeniden başlatın.

Anahtar yalnızca sunucuda kalır; tarayıcıya gönderilmez (aisstream.io tarayıcıdan doğrudan bağlantıya izin vermiyor). `.env` dosyası `.gitignore` içindedir, bir depoya yüklemeyin.
Canlı modda gemiler, haritanın görünen alanına göre gelir; harita çok uzaktaysa (yakınlaştırma 5'ten küçük) yakınlaştırmanız istenir.

> Not: aisstream.io kendi belgelerinde hizmetin 31 Aralık 2026'da kapanacağını duyuruyor. Sonrasında AIS kaynağı değiştirilmeli (sunucudaki `liveClient` fonksiyonu tek değişecek yer).

## Neler var

- **Harita:** OpenStreetMap altlık + OpenSeaMap deniz işaretleri katmanı (açılıp kapatılabilir).
- **Limanlar:** Yaklaşık 5.250 liman. `ports.json` içindeki 48 ana liman (Türkçe/İngilizce adlı) ve UN/LOCODE listesinden üretilmiş `ports-world.json` (denize yakın ve deniz yolu ağına bağlanabilen limanlar). Kalkış/varış kutusuna yazarak aranır (ad, ülke ya da LOCODE). Küçük limanlar haritada yakınlaşınca görünür. Listeyi yeniden üretmek için: `node tools/build-ports.js code-list.csv` (dosya: github.com/datasets/un-locode).
- **Rota:** Eurostat MARNET deniz yolu ağı üzerinde en kısa yol. OpenStreetMap kökenli ~1 km çözünürlüklü kara verisiyle (küçük adalar dahil) kontrol edilir; karadan geçen parçalar ince bir ızgarada suyun içinden yeniden çizilir (İstanbul Boğazı gibi dar geçitler dahil). Süveyş, Panama ve Pasifik geçişlerini bilir. Görselleştirme içindir, seyir planlaması için kullanılmaz.
- **Boğazlar ve kanallar:** İstanbul, Çanakkale, Cebelitarık, Süveyş, Babülmendep, Hürmüz, Malakka, Panama ve Manş. Haritadaki etikete ya da yan paneldeki kutuya tıklayarak kapatılır; rota kapalı geçitlerin etrafından yeniden hesaplanır, yol kalmazsa uyarı verir. Seçim tarayıcıda hatırlanır. Yeni boğaz eklemek için `route.js` içindeki `STRAITS` listesine bir "kapı" çizgisi ekleyin.
- **Gemiler:** Mavi ok hareket eden, gri ok duran gemi. Gemiye tıklayınca adı, MMSI, hız, rota ve varış yeri görünür. Rota çizilince 25 deniz mili içindeki gemi sayısı gösterilir.

## Ek özellikler

- **Yakıt, CO₂ ve maliyet:** Gemi tipi seçin (ya da kendi tüketim değerlerinizi girin), yakıt fiyatını yazın. Tüketim, seçtiğiniz hızın servis hızına oranının küpüyle ölçeklenir. Değerler kaba tahmindir.
- **Havaya göre varış:** Open-Meteo'nun 7 günlük saatlik dalga ve rüzgâr tahmini, geminin rota üzerindeki her noktaya varacağı saate göre okunur. Yüksek dalga ve fırtına hızı düşürür; "Havaya göre varış" ve gecikme gösterilir. 4 m üstü dalga ya da 34 knot üstü rüzgâr beklenen yerler saatiyle birlikte uyarı olarak listelenir (tıklayınca harita oraya gider). Kalkış zamanı seçilebilir.
- **Riskli bölgeler:** Güney Kızıldeniz/Aden Körfezi (Husi saldırıları), Somali açıkları ve Gine Körfezi (korsanlık), Kuzey Karadeniz (savaş riski). "Kaçın" işaretlenince rota bölgenin dışından hesaplanır; rota bir riskli bölgeden geçiyorsa uyarı verilir. Bölgeler kabaca çizilmiştir.
- **Gemi takibi:** Gemiye tıklayıp "İzle" deyin. İzi haritada sarı çizgiyle çizilir, panelde hız, rota, hedef liman, hedefe kalan mesafe ve tahmini varış görünür. Canlı modda izlenen gemi ekran dışında olsa da güncellenir. İzlenen gemiler hatırlanır.
- **Sefer planı (PDF):** Rota haritası, özet, hava uyarıları, yakıt/maliyet ve ara noktalar tablosu (enlem, boylam, rota açısı, bacak mesafesi, tahmini zaman) tek bir PDF olarak kaydedilir.
- **Rotayı elle düzenleme:** "Rotayı düzenle" ile rota noktaları sürüklenir; iki nokta arasındaki soluk noktadan yeni nokta eklenir, sağ tık ya da çift tıkla nokta silinir. Mesafe, süre, yakıt, hava ve PDF/GPX düzenlenmiş rotaya göre güncellenir. Karadan geçen parçalar kırmızıyla uyarılır; "Hesaplanan rotaya dön" ile geri alınır.
- **Gece teması:** Sağ üstteki ☾ düğmesiyle harita koyulaşır.
- **Güncelleme kontrolü:** Uygulama GitHub'daki son sürümü kontrol eder; yeni sürüm varsa panelin üstünde indirme bağlantısı çıkar (depo herkese açıksa çalışır). "Uygulama" bölümünden elle de denetlenebilir.
- **GPX olarak kaydet:** Rotayı navigasyon programlarına (OpenCPN vb.) yüklenebilecek GPX dosyası olarak indirir.
- **Ara limanlar:** "+ Ara liman ekle" ile rotaya duraklar eklenir (ör. Varna → Pire → İskenderun); haritadaki liman balonundan da eklenebilir.
- **Özeti kopyala:** Mesafe, süre, boğazlar, yakıt ve hava özetini panoya kopyalar.
- **Dil:** Sağ üstteki TR / EN düğmeleriyle Türkçe ve İngilizce arasında geçilir; seçim hatırlanır.
- **AIS anahtarı ayarı:** Canlı gemi verisi için aisstream.io anahtarı uygulamanın içinden (AIS bölümü) girilir; `.env` dosyasına kaydedilir.

## Çevrimdışı kullanım

İnternet olmadan da çalışır: rota hesabı, boğaz aç/kapa, ara limanlar, yakıt hesabı, GPX dışa aktarma ve gömülü dünya haritası (kıyı çizgileri) tamamen yereldir.
Detaylı harita (OpenStreetMap / OpenSeaMap) parçaları internet varken gezdiğiniz bölgeler için `tiles/` klasörüne kaydedilir ve sonra çevrimdışı da gösterilir.
Hava durumu ve canlı gemi (AIS) verisi internet gerektirir. Bağlantı yokken ekranda "Çevrimdışı" etiketi görünür.

## Dosyalar

- `server.js` — web sunucusu, rota API'si (`/api/route?from=&to=&closed=`), boğaz listesi (`/api/straits`), AIS köprüsü (`/ais` WebSocket), demo modu
- `route.js` — deniz rotası hesabı
- `coast.js` — kıyı çizgisi ve kara kontrolü
- `ports.json` — ana limanlar
- `ports-world.json` — dünya limanları (UN/LOCODE'dan üretilmiş)
- `tools/build-ports.js`, `tools/extra-ports.json` — dünya liman listesini üreten betik ve elle eklenen büyük limanlar
- `public/` — arayüz (Leaflet harita)
- `web/`, `tools/build-web.js`, `tools/land-codec.js` — telefon sürümü (rota motoru tarayıcıda Web Worker içinde; kara verisi sıkıştırılmış ikili dosya)
- `docs/` — üretilmiş telefon sürümü (GitHub Pages)

Veri: © OpenStreetMap katkıcıları (ODbL; harita ve kara verisi, @geo-maps/earth-lands-1km), OpenSeaMap, aisstream.io, Eurostat searoute / MARNET.

Bilinen sınırlar: Hamburg (Elbe) ve Anvers (Escaut) gibi nehir limanlarında nehir, kara verisinde görünmeyecek kadar dar olduğu için son kısımlar karadan geçiyor görünebilir. Süveyş, Panama ve Korint kanallarında çizgi kanal boyunca düz gider.
