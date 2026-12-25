// Ventana de escritorio del simulador.
const { app, BrowserWindow, Menu, protocol, net, screen } = require('electron'), path = require('path'), fs = require('fs'), { pathToFileURL } = require('url');
const APP = path.join(__dirname, 'app'), PRUEBA = process.env.RATAS_PRUEBA;            // RATAS_PRUEBA=foto.png: abre, comprueba, guarda la foto y sale
app.commandLine.appendSwitch('force_high_performance_gpu'); app.commandLine.appendSwitch('ignore-gpu-blocklist'); app.commandLine.appendSwitch('disable-component-update');      // usa la tarjeta gráfica dedicada si la hay
if (PRUEBA) { app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.setPath('userData', PRUEBA + '-datos'); }
protocol.registerSchemesAsPrivileged([{ scheme: 'terrario', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
if (!app.requestSingleInstanceLock()) app.quit();
let v; app.on('second-instance', () => { if (v) { if (v.isMinimized()) v.restore(); v.focus(); } });

app.whenReady().then(() => {
  protocol.handle('terrario', q => { const f = path.normalize(path.join(APP, decodeURIComponent(new URL(q.url).pathname))); return f.startsWith(APP + path.sep) && fs.existsSync(f) ? net.fetch(pathToFileURL(f).toString()) : new Response('No existe', { status: 404 }); });
  Menu.setApplicationMenu(null); const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  v = new BrowserWindow({ width: Math.min(1600, width), height: Math.min(1000, height), minWidth: 640, minHeight: 480, title: 'Rata y Ratón', backgroundColor: '#2b1c12', icon: path.join(__dirname, 'icono.png'), autoHideMenuBar: true, show: !!PRUEBA, webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false } });
  if (!PRUEBA) { v.maximize(); v.show(); }
  v.webContents.setWindowOpenHandler(() => ({ action: 'deny' })); v.webContents.on('will-navigate', e => e.preventDefault());
  v.webContents.on('before-input-event', (e, k) => { if (k.type !== 'keyDown') return; if (k.key === 'F11') { v.setFullScreen(!v.isFullScreen()); e.preventDefault(); } else if (k.key === 'F5') { v.webContents.reload(); e.preventDefault(); } });
  v.loadURL('terrario://app/index.html'); if (PRUEBA) prueba();
});
app.on('window-all-closed', () => app.quit());

async function prueba() {
  const errores = []; v.webContents.on('console-message', e => { if (e.level === 'error') errores.push(e.message); });
  const js = s => v.webContents.executeJavaScript(s), espera = ms => new Promise(r => setTimeout(r, ms)); const abre = async () => { for (let i = 0; i < 120; i++) { await espera(1000); if (await js("document.body?.classList.contains('lista') || false").catch(() => false)) return true; } return false; };
  // guarda, recarga y comprueba que la partida vuelve
  let listo = await abre(); if (listo) { await espera(5000); await js("__sim.esco.lanzar(0, 2); __sim.horm.lanzar(-2, 2, 5); 0"); await espera(2000); v.webContents.reload(); await espera(3000); listo = await abre(); await espera(5000); }
  const d = listo ? await js("({ vivos: __sim.list().length, cuadros: __sim.renderer.info.render.frame, letra: document.fonts.check(\"16px 'Zilla Slab'\"), guarda: __sim.horm.n === 5 && __sim.esco.n === 1 })") : {};
  fs.writeFileSync(PRUEBA, (await v.webContents.capturePage()).toPNG()); const bien = listo && !errores.length && d.vivos >= 4 && d.cuadros > 2 && d.guarda; fs.writeFileSync(PRUEBA + '.json', JSON.stringify({ bien, listo, ...d, errores }, null, 1)); app.exit(bien ? 0 : 1);
}
