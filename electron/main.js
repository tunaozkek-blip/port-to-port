// Port to Port masaüstü uygulaması (Electron).
// Sunucuyu aynı süreçte başlatır ve uygulamayı kendi penceresinde açar. Node.js kurulumu gerekmez.
const { app, BrowserWindow, shell, Menu, dialog } = require('electron');
const path = require('path');

if (!app.requestSingleInstanceLock()) app.quit();
let win;

async function startServer() {
  process.env.P2P_DATA_DIR = app.getPath('userData'); // ayarlar (.env) kullanıcı klasöründe
  const { start } = require('../server');
  try { return await start(47800, '127.0.0.1'); }    // sabit port: tarayıcı ayarları (dil, seçimler) korunur
  catch { return await start(0, '127.0.0.1'); }       // port doluysa rastgele bir port
}

async function createWindow() {
  let port;
  try { port = await startServer(); }
  catch (e) { dialog.showErrorBox('Port to Port', 'Sunucu başlatılamadı / Server failed to start:\n' + e.message); app.quit(); return; }
  const base = `http://127.0.0.1:${port}`;
  win = new BrowserWindow({
    width: 1400, height: 900, minWidth: 820, minHeight: 600, title: 'Port to Port', backgroundColor: '#0b2545',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  Menu.setApplicationMenu(null);
  // Dış bağlantılar (OpenStreetMap vb.) varsayılan tarayıcıda açılır
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(base)) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.loadURL(base + '/');
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
