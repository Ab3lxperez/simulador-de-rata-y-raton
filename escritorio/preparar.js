// Copia web/ a app/ y le añade three.js y la letra, para que el programa funcione sin internet.
const fs = require('fs'), path = require('path'), RAIZ = __dirname, APP = path.join(RAIZ, 'app'), TRES = path.join(RAIZ, 'node_modules/three'), LETRA = path.join(RAIZ, 'node_modules/@fontsource/zilla-slab/files');
fs.rmSync(APP, { recursive: true, force: true }); fs.cpSync(path.join(RAIZ, '../web'), APP, { recursive: true });

// solo los archivos de three.js que se importan, siguiendo la cadena
const vistos = new Set(), real = (de, s) => s === 'three' ? 'build/three.module.js' : s.startsWith('three/addons/') ? 'examples/jsm/' + s.slice(13) : s.startsWith('.') && de ? path.posix.join(path.posix.dirname(de), s) : null;
const importa = texto => [...texto.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"\n]+)['"]/g)].map(m => m[1]);
function copia(f) { if (!f || vistos.has(f)) return; vistos.add(f); const o = path.join(TRES, f), d = path.join(APP, 'three', f); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.copyFileSync(o, d); for (const s of importa(fs.readFileSync(o, 'utf8'))) copia(real(f, s)); }
for (const f of fs.readdirSync(APP)) if (f.endsWith('.js')) for (const s of importa(fs.readFileSync(path.join(APP, f), 'utf8'))) if (s.startsWith('three')) copia(real('', s));
fs.copyFileSync(path.join(TRES, 'LICENSE'), path.join(APP, 'three/LICENSE'));

fs.mkdirSync(path.join(APP, 'letra')); let css = '';
for (const p of [400, 500, 700]) for (const [z, r] of [['latin-ext', 'U+0100-02FF'], ['latin', 'U+0000-00FF,U+2000-206F,U+20AC']]) { const f = `zilla-slab-${z}-${p}-normal.woff2`; fs.copyFileSync(path.join(LETRA, f), path.join(APP, 'letra', f)); css += `@font-face{font-family:'Zilla Slab';font-weight:${p};src:url(${f}) format('woff2');unicode-range:${r}}\n`; }
fs.writeFileSync(path.join(APP, 'letra/letra.css'), css);

const idx = path.join(APP, 'index.html'); let h = fs.readFileSync(idx, 'utf8').replace(/https:\/\/cdn\.jsdelivr\.net\/npm\/three@[\d.]+\//g, './three/').replace(/https:\/\/fonts\.googleapis\.com\/[^"]+/, 'letra/letra.css');
if (/https?:\/\//.test(h)) throw new Error('index.html todavía depende de internet: ' + h.match(/https?:\/\/[^"' ]+/)[0]);
fs.writeFileSync(idx, h); console.log('Listo: app/ con', vistos.size, 'archivos de three.js');
