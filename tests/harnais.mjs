// Les Baux Kinés — banc d'essai : lance l'application compilée dans un bac à sable (données fictives) et la pilote.
// Jamais les vraies données : dossier LBK_DATA_DIR propre à la suite, ports réseau à part, aucune annonce sur le réseau.
import { spawn, execFileSync, execSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ICI = path.dirname(fileURLToPath(import.meta.url));
export const BASE = path.resolve(process.env.LBK_TESTS || path.join(os.tmpdir(), 'lbk-tests'));
export const OUT = path.join(BASE, process.env.BAC || 'bac');
// Une voie par suite lancée en même temps (lancer.mjs) : ses propres ports
const VOIE = Number(process.env.LBK_VOIE) || 0;
export const PORT = 48750 + 10 * VOIE, PORT_PC = 9555 + 10 * VOIE, PORT_TEL = 9556 + 10 * VOIE;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EXE = path.join(BASE, 'app', 'Les Baux Kinés', 'Les Baux Kinés.exe');
if (!fs.existsSync(EXE)) { console.log('ÉCHEC application de test absente : lancer tests/construire.ps1'); process.exit(1); }
// Le dossier d'un passage précédent peut rester verrouillé quelques secondes, le temps que ses processus se terminent
for (let i = 0; ; i++) { try { fs.rmSync(OUT, { recursive: true, force: true }); break; } catch (e) { if (i > 40) throw e; await sleep(500); } }
fs.mkdirSync(OUT, { recursive: true });
// La nuit, les contrôles du jour même n'auraient plus de sens : entre 18 h et 8 h, l'application croit qu'il est 10 h 30 (LBK_HEURE=reelle pour garder l'heure)
const heure = new Date().getHours(), DECALAGE = process.env.LBK_HEURE === 'reelle' || (heure >= 8 && heure < 18) ? 0 : new Date().setHours(10, 30, 0, 0) - Date.now();
const HORLOGE = DECALAGE ? `(()=>{if(window.zHorloge)return;window.zHorloge=1;const V=Date,ec=${DECALAGE};window.Date=class Date extends V{constructor(...a){if(a.length)super(...a);else super(V.now()+ec)}static now(){return V.now()+ec}}})()` : '1';
process.env.LBK_DECALAGE = String(DECALAGE);
execFileSync(process.execPath, [path.join(ICI, 'fictif.mjs'), OUT], { stdio: 'ignore' });
process.chdir(BASE);
// Ports de la suite précédente : libérés un instant après sa fin
const occupes = () => execSync('netstat -ano -p TCP').toString().split('\n').filter((x) => /LISTENING/i.test(x) && [PORT, PORT_PC, PORT_TEL].some((n) => new RegExp(':' + n + '\\s').test(x)));
for (let i = 0; occupes().length; i++) { if (i > 40) { console.log('ÉCHEC port occupé : ' + occupes().join(' ').trim()); process.exit(1); } await sleep(500); }
// Un PC de test ; une suite peut en lancer un second (deux-pc) avec d'autres valeurs
export const lancerPc = (plus = {}) => spawn(EXE, [], { env: { ...process.env, LBK_DATA_DIR: OUT, LBK_DESKTOP_DIR: path.join(OUT, 'Bureau'), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT_PC}`, LBK_LAN_TCP: String(PORT), LBK_LAN_UDP: String(PORT - 1), LBK_LAN_ANNOUNCE: '127.0.0.1:48999', ...JSON.parse(process.env.LBK_PC || '{}'), ...plus } });
const p = lancerPc();
export const premier = p, aFermer = []; // autres programmes à fermer à la fin
export const tuer = (pid) => { try { execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' }); } catch { /* déjà fermé */ } };
// Edge se relance lui-même : le téléphone simulé est retrouvé par son port, ou par son dossier s'il n'a pas fini de démarrer
const fermerEdge = () => {
  const q = (execSync('netstat -ano -p TCP').toString().match(new RegExp('127\\.0\\.0\\.1:' + PORT_TEL + '\\s+\\S+\\s+LISTENING\\s+(\\d+)', 'i')) || [])[1];
  if (q) return tuer(q);
  if (!fs.existsSync(path.join(OUT, 'edge'))) return;
  try { for (const x of execFileSync('powershell', ['-NoProfile', '-Command', `Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*${path.join(OUT, 'edge')}*' } | ForEach-Object { $_.ProcessId }`]).toString().split(/\s+/).filter(Boolean)) tuer(x); } catch { /* rien à fermer */ }
};
export const fin = (c) => { for (const x of [p, ...aFermer]) if (x.exitCode === null) tuer(x.pid); fermerEdge(); process.exit(c); };
setTimeout(() => { console.log('ÉCHEC délai dépassé'); fin(1); }, Number(process.env.DELAI) || 290000);
process.on('uncaughtException', (e) => { console.log('ÉCHEC plantage de la suite : ' + e.message + ' ' + (String(e.stack).match(/suites[^)\n]*/) || [''])[0]); fin(1); });

// Liaison avec une page (application du PC, ou navigateur du téléphone simulé)
export async function relier(port, trouver) {
  let t; for (let i = 0; i < 160 && !t; i++) { await sleep(250); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(trouver); } catch { /* pas encore prêt */ } }
  if (!t) throw new Error('fenêtre introuvable (port ' + port + ')');
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let n = 0; const w = new Map(), erreurs = [], quand = {};
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') erreurs.push(d.params.exceptionDetails.exception?.description); if (quand[d.method]) quand[d.method](d.params); if (w.has(d.id)) w.get(d.id)(d); };
  const envoyer = (method, params = {}) => new Promise((res) => { const id = ++n; w.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
  await envoyer('Runtime.enable');
  const evaluer = async (e) => { const r = await envoyer('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
  const photo = async (nom, dossier = OUT) => { await sleep(350); const r = await envoyer('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(dossier, { recursive: true }); fs.writeFileSync(path.join(dossier, nom + '.png'), Buffer.from(r.result.data, 'base64')); };
  return { envoyer, evaluer, photo, erreurs, quand };
}
const pc = await relier(PORT_PC, (x) => x.url.includes('lesbauxkines'));
export const send = pc.envoyer, ev = pc.evaluer, shot = pc.photo, errs = pc.erreurs;
let bon = true, nb = 0;
export const v = (c, x) => { nb++; console.log((c === true ? 'OK    ' : 'ÉCHEC ') + x + (c === true ? '' : ' → ' + c)); if (c !== true) bon = false; };
export const ok = (e, x, qui = ev) => vrai(qui, e, x);
for (let i = 0; i < 100; i++) { if (await ev("typeof AG !== 'undefined' && !!AG && !!document.querySelector('#tuiles')")) break; await sleep(200); }
await ev(HORLOGE); await sleep(1200);

export const touche = async (key, o = {}) => { const code = { Enter: 13, Escape: 27, Tab: 9 }[key]; for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, code: key, windowsVirtualKeyCode: code, text: type === 'keyDown' && key === 'Enter' ? '\r' : undefined, ...o }); await sleep(350); };
export const clicXY = async (x, y, button = 'left') => { await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: 1 }); await sleep(450); };
export const pos = async (s) => JSON.parse(await ev('(()=>{const e=' + (s.startsWith('(') ? s : 'document.querySelector(' + JSON.stringify(s) + ')') + ";if(!e)return 'null';e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2})})()"));
export const clic = async (s, b) => { const q = await pos(s); if (!q) { v('absent', 'clic ' + s); return; } await clicXY(q.x, q.y, b); };
export const survol = async (s) => { const q = await pos(s); await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: q.x, y: q.y }); await sleep(250); };
export const taper = async (t) => { await send('Input.insertText', { text: t }); await sleep(350); };
// Valeur d'un champ, avec les évènements d'une vraie saisie
export const mettre = async (s, x, qui = ev) => { await qui(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.value=${JSON.stringify(x)};for(const t of ['input','change'])e.dispatchEvent(new Event(t,{bubbles:true}))})()`); await sleep(250); };
// PC chargé : attend l'élément à cliquer ou à lire, et laisse 5 secondes à un contrôle pour devenir vrai
export const attentif = (qui) => async (e) => { const s = (String(e).match(/^document\.querySelector\('([^']+)'\)\.(?:click|value)/) || [])[1]; if (s) for (let i = 0; i < 35 && await qui('!!document.querySelector(' + JSON.stringify(s) + ')') !== true; i++) await sleep(150); return qui(e); };
export const vrai = async (qui, e, x) => { let r; for (let i = 0; i < 35; i++) { r = await qui(e); if (r === true) break; await sleep(150); } v(r === true || JSON.stringify(r), x); };
// Code choisi à la première ouverture de l'appli mobile, puis retapé
export const deverrouiller = async (m) => {
  const att = async (e) => { for (let i = 0; i < 60; i++) { if (await m(e) === true) return true; await sleep(150); } return false; };
  if (!await att("!!document.querySelector('#verrou .v-pave button')")) return console.log('      écran du code jamais affiché');
  for (let k = 0; k < 2; k++) {
    if (k) await att("/à nouveau/.test((document.querySelector('#verrou')||{innerText:''}).innerText)");
    for (const c of '1379') { await m(`[...document.querySelectorAll('.v-pave button')].find(b=>b.innerText.trim()==='${c}').click()`); await sleep(120); }
  }
  await att("!document.querySelector('#verrou')");
};
// Plus aucune fenêtre ouverte
export const fermerTout = async () => { await ev("(()=>{document.querySelectorAll('.overlay,.menu-tel').forEach(o=>o.remove());FEN.length=0;return 1})()"); await sleep(150); };
// Aucun débordement horizontal de la fenêtre du dessus
export const sansDebord = (x) => ok("(()=>{const l=[...document.querySelectorAll('.modal .body')],b=l[l.length-1]||document.documentElement;return b.scrollWidth<=b.clientWidth+1||[b.scrollWidth,b.clientWidth].join()})()", x);
export const bilan = () => { v(errs.length === 0 || errs.join('\n'), 'aucune erreur JavaScript'); console.log(`${bon ? 'TOUT BON' : 'ÉCHECS'} (${nb} contrôles)`); fin(bon ? 0 : 1); };

// Téléphone simulé : Edge sans fenêtre, 390 × 844, associé à cette application
export async function telephone(prat) {
  const code = await ev('api.mobileStartPairing().then(r=>r.code)'), pr = await (await fetch(`http://127.0.0.1:${PORT}/api/pair`, { method: 'POST', body: JSON.stringify({ code, name: 'Test' }) })).json();
  await sleep(1200);
  if (prat) await ev(`telDefinirMoi(S.data.telephones[S.data.telephones.length-1].id,${prat}).then(()=>1)`);
  const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((x) => fs.existsSync(x));
  const e = spawn(edge, ['--headless=new', `--remote-debugging-port=${PORT_TEL}`, '--user-data-dir=' + path.join(OUT, 'edge'), '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  const m = await relier(PORT_TEL, (x) => x.type === 'page'), dialogues = [];
  m.quand['Page.javascriptDialogOpening'] = (d) => { dialogues.push(d.message); m.envoyer('Page.handleJavaScriptDialog', { accept: true, promptText: 'Malade' }); };
  await m.envoyer('Page.enable'); await m.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const attendre = async (x) => { for (let i = 0; i < 40; i++) { if (await m.evaluer(x) === true) return true; await sleep(150); } console.log('      attente vaine : ' + x); return false; };
  await m.envoyer('Page.navigate', { url: `http://127.0.0.1:${PORT}/?k=` + encodeURIComponent(pr.token) }); await sleep(1500);
  await deverrouiller(m.evaluer);
  await attendre("!!$('#tCren')"); await m.evaluer(HORLOGE);
  return { m: m.evaluer, photo: m.photo, erreurs: m.erreurs, dialogues, attendre };
}
