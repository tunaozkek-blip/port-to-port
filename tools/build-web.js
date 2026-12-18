// Telefon (web) sürümünü üretir: docs/ klasörü (GitHub Pages bu klasörü yayınlar).
// Sunucu gerekmez: rota motoru tarayıcıda Web Worker içinde çalışır. Kullanım: npm run build:web
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const esbuild = require('esbuild');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'docs');
const VERSION = require('../package.json').version;
const BUILD = Date.now().toString(36);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'data'), { recursive: true });
const copyDir = (src, dst) => { fs.mkdirSync(dst, { recursive: true }); for (const f of fs.readdirSync(src, { withFileTypes: true })) { const a = path.join(src, f.name), b = path.join(dst, f.name); f.isDirectory() ? copyDir(a, b) : fs.copyFileSync(a, b); } };
copyDir(path.join(ROOT, 'public'), OUT);

// Rota motoru (route.js + coast.js) tek dosyada; dev kara GeoJSON'u yerine sıkıştırılmış kenar dosyası kullanılır
esbuild.buildSync({ entryPoints: [path.join(ROOT, 'web/worker-entry.js')], bundle: true, minify: true, format: 'iife', platform: 'browser', target: 'es2020',
  external: ['@geo-maps/*'], outfile: path.join(OUT, 'worker.js'), logLevel: 'warning' });

// Kara verisi
const { encode } = require('./land-codec');
const coast = require('../coast');
fs.writeFileSync(path.join(OUT, 'data/land.bin.gz'), zlib.gzipSync(encode(coast._index().edges), { level: 9 }));
fs.copyFileSync(require.resolve('@geo-maps/earth-lands-10km/map.geo.json'), path.join(OUT, 'data/land10km.json'));
// Limanlar (sunucudaki birleşik listeyle aynı)
const ports = [
  ...JSON.parse(fs.readFileSync(path.join(ROOT, 'ports.json'), 'utf8')).map(p => ({ ...p, cc: p.id.slice(0, 2), major: true })),
  ...JSON.parse(fs.readFileSync(path.join(ROOT, 'ports-world.json'), 'utf8')).map(([id, name, lat, lon]) => ({ id, name, cc: id.slice(0, 2), lat, lon }))
];
fs.writeFileSync(path.join(OUT, 'data/ports.json'), JSON.stringify(ports));

// Sayfa: mutlak yolları göreliye çevir, API karşılayıcıyı uygulamadan önce yükle
let html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8')
  .replace('href="/manifest.webmanifest"', 'href="manifest.webmanifest"')
  .replace('href="/apple-touch-icon.png"', 'href="apple-touch-icon.png"')
  .replace('href="/icon-192.png"', 'href="icon-192.png"')
  .replace('<script src="i18n.js"></script>', '<script src="api-shim.js"></script>\n<script src="i18n.js"></script>');
fs.writeFileSync(path.join(OUT, 'index.html'), html);
fs.writeFileSync(path.join(OUT, 'manifest.webmanifest'), JSON.stringify({
  name: 'Port to Port', short_name: 'Port to Port', start_url: './', scope: './', display: 'standalone', background_color: '#0b2545', theme_color: '#0b2545',
  icons: [{ src: 'icon-192.png', sizes: '192x192', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png' }, { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }]
}));
fs.writeFileSync(path.join(OUT, 'api-shim.js'), fs.readFileSync(path.join(ROOT, 'web/api-shim.js'), 'utf8').replace('__VERSION__', VERSION));
// Service worker: tüm uygulama dosyalarını önbelleğe al
const files = [];
const walk = (d, rel = '') => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const r = rel + f.name; if (f.isDirectory()) walk(path.join(d, f.name), r + '/'); else if (!/\.txt$/.test(r)) files.push(r); } };
walk(OUT);
files.push('./');
fs.writeFileSync(path.join(OUT, 'sw.js'), fs.readFileSync(path.join(ROOT, 'web/sw.js'), 'utf8').replace('__VERSION__', VERSION).replace('__BUILD__', BUILD).replace('__FILES__', JSON.stringify(files)));
fs.writeFileSync(path.join(OUT, '.nojekyll'), '');
let total = 0; for (const f of files) if (f !== './') total += fs.statSync(path.join(OUT, f)).size;
console.log(`docs/ hazır: ${files.length} dosya, ${(total / 1e6).toFixed(1)} MB, sürüm ${VERSION}`);
