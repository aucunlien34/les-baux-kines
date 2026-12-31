// 2.44.0 : accès hors du cabinet par un nom de domaine (option). Le domaine, Cloudflare et GitHub sont simulés : l'appli
// hébergée s'ouvre dans un vrai navigateur, ses envois vers le domaine sont lus ici puis remis au port du tunnel.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
process.env.BAC = process.env.BAC || 'acces-domaine';
const V = Number(process.env.LBK_VOIE) || 0, RELAIS = 48752 + 10 * V, DOM = 'agenda.cabinet-exemple.fr', SITE = 'https://aucunlien34.github.io/les-baux-kines/';
// Faux programme du tunnel : le node des tests, qui note son environnement (il ignore « tunnel … » et s'arrête : relancé ensuite)
process.env.LBK_PC = JSON.stringify({ LBK_CLOUDFLARED: process.execPath, LBK_RELAIS_VERIF: `http://127.0.0.1:${RELAIS}/verif` });
const { ev, ok, v, shot, sleep, bilan, relier, clic, mettre, deverrouiller, touche, PORT, PORT_TEL, OUT } = await import('../harnais.mjs');
const J = JSON.stringify, base = `http://127.0.0.1:${RELAIS}`, MOBILE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'mobile');
const attendre = async (f, n = 60) => { for (let i = 0; i < n; i++) { if (await f()) return true; await sleep(200); } return false; };
const ecoute = () => fetch(base + '/verif').then((r) => r.json()).then((d) => d.lbk === true, () => false);

// ---------- Désactivé par défaut ----------
v(await ecoute() === false, 'par défaut : port du tunnel fermé');
const code = await ev('api.mobileStartPairing().then(r=>r.code)');
const { token } = await (await fetch(`http://127.0.0.1:${PORT}/api/pair`, { method: 'POST', body: J({ code, name: 'Essai' }) })).json();
const etat = async () => (await fetch(`http://127.0.0.1:${PORT}/api/etat`, { headers: { 'X-LBK-Token': token } })).json();
v((await etat()).relais === '', 'par défaut : aucun domaine annoncé aux téléphones');

// ---------- Réglage ----------
await ev("(S.view='parametres',S.paramCat='telephones',render(),1)"); await sleep(600);
await ev("[...document.querySelectorAll('[data-pm]')].find(x=>x.dataset.pm==='telephones')?.click()"); await sleep(600);
await ev("document.querySelector('#rlPlus').open=true"); await ok("!!document.querySelector('[data-rl-ok]')", 'option présente, à activer');
await mettre('#rlDom', 'pas un domaine'); await clic('[data-rl-ok]'); await ok("!S.data.settings.relaisActif", 'domaine incorrect refusé');
await mettre('#rlDom', 'https://' + DOM + '/'); await mettre('#rlJeton', 'bonjour'); await clic('[data-rl-ok]'); await ok("!S.data.settings.relaisActif", 'jeton incorrect refusé');
const jetonTunnel = Buffer.from(J({ a: 'a'.repeat(32), t: '00000000-0000-0000-0000-000000000000', s: 'c2VjcmV0c2VjcmV0c2VjcmV0' })).toString('base64');
await mettre('#rlDom', 'https://' + DOM + '/'); await mettre('#rlJeton', 'cloudflared.exe service install ' + jetonTunnel); await clic('[data-rl-ok]');
await ok(`S.data.settings.relaisActif==='1'&&S.data.settings.relaisDomaine==='${DOM}'`, 'commande de Cloudflare collée : activé');
v(await attendre(ecoute), 'port du tunnel ouvert');
v(!fs.readdirSync(OUT, { recursive: true }).filter((f) => /\.(json|txt|log)$/.test(f) && !/edge|EBWebView/i.test(f)).some((f) => fs.readFileSync(path.join(OUT, f), 'utf8').includes(jetonTunnel)), 'jeton du tunnel jamais écrit en clair');
await ok("api.relaisEtat().then(e=>e.jeton===true&&!!e.erreur)", 'programme du tunnel lancé, son erreur est remontée');
await sleep(800); await shot('reglage');
await clic('[data-rl-verif]'); await ok("/joignent le cabinet/.test((document.querySelector('#rlEtat')||{}).innerText||'')", '« Vérifier » : aller-retour confirmé');
await shot('verifie');
v((await etat()).relais === DOM, 'domaine annoncé aux téléphones');

// ---------- Ce qu'Internet peut atteindre ----------
v((await fetch(base + '/api/pair', { method: 'POST', body: J({ code: '12345' }) })).status === 404, 'tunnel : association impossible');
v((await fetch(base + '/api/etat', { headers: { 'X-LBK-Token': token } })).status === 404 && (await fetch(base + '/index.html')).status === 404, 'tunnel : ni données en clair, ni fichiers');
v((await fetch(`http://127.0.0.1:${PORT}/api/etat`, { headers: { 'X-LBK-Token': token, 'Cf-Ray': 'x' } })).status === 403, 'tunnel branché sur le mauvais port : refusé');

// Même format, écrit à part de l'appli
const hm = (k, ...b) => { const h = crypto.createHmac('sha256', k); for (const x of b) h.update(x); return h.digest(); };
const cles = (t) => { const k = crypto.createHash('sha256').update(t).digest(); return Object.fromEntries(['id', 'chiffre tel', 'signe tel', 'chiffre pc', 'signe pc'].map((x) => [x, hm(k, 'lbk-relais ' + x)])); };
const fabriquer = (t, chemin, corps = '', { heure = Date.now(), k = t, m = 'POST' } = {}) => {
  const c = cles(t), iv = crypto.randomBytes(16), e = Buffer.from(J({ m, c: chemin, k, t: heure })), l = Buffer.alloc(4); l.writeUInt32BE(e.length);
  const a = crypto.createCipheriv('aes-256-cbc', c['chiffre tel'], iv), ch = Buffer.concat([a.update(Buffer.concat([l, e, Buffer.from(corps)])), a.final()]), d = Buffer.concat([Buffer.from([1]), c.id.subarray(0, 16), iv]);
  return { iv, c, trame: Buffer.concat([d, ch, hm(c['signe tel'], d, ch)]) };
};
const poster = (trame, plus = {}) => fetch(base + '/r', { method: 'POST', body: trame, ...plus });
const lire = async (r, { iv, c }) => {
  const b = Buffer.from(await r.arrayBuffer()), n = b.length - 32;
  if (!hm(c['signe pc'], iv, b.subarray(0, n)).equals(b.subarray(n))) return { s: 'signature' };
  const a = crypto.createDecipheriv('aes-256-cbc', c['chiffre pc'], b.subarray(0, 16)), p = Buffer.concat([a.update(b.subarray(16, n)), a.final()]), l = p.readUInt32BE(0);
  return { ...JSON.parse(p.subarray(4, 4 + l)), d: JSON.parse(p.subarray(4 + l)) };
};
const f1 = fabriquer(token, '/api/etat', '', { m: 'GET' }), r1 = await lire(await poster(f1.trame), f1);
v(r1.s === 200 && Array.isArray(r1.d.contrats), 'demande chiffrée : réponse chiffrée correcte');
const r1b = await lire(await poster(f1.trame), f1); v(r1b.s === 409 && !r1b.d.contrats && !r1b.d.heure, 'même demande renvoyée par un tiers : refusée');
{ const f = fabriquer(token, '/api/etat'); f.trame[60] ^= 1; v((await poster(f.trame)).status === 403, 'demande modifiée en route : refusée'); }
{ const f = fabriquer('inconnu', '/api/etat'); v((await poster(f.trame)).status === 404, 'téléphone inconnu : refusé'); }
{ const f = fabriquer(token, '/api/etat', '', { k: 'autre' }), r = await lire(await poster(f.trame), f); v(r.s === 401, 'empreinte sans le jeton : refusée'); }
{ const f = fabriquer(token, '/api/pair', J({ code: '1' })), r = await lire(await poster(f.trame), f); v(r.s === 404, 'association refusée, même chiffrée'); }
{ const f = fabriquer(token, '/api/etat', '', { heure: Date.now() - 3600e3 }), r = await lire(await poster(f.trame), f); v(r.s === 409 && Math.abs(r.d.heure - Date.now()) < 5000, 'demande ancienne : refusée, heure du PC donnée'); }
{ // Corps envoyé par morceaux (sans longueur annoncée)
  const f = fabriquer(token, '/api/etat'), flux = new ReadableStream({ start(c) { for (let i = 0; i < f.trame.length; i += 50) c.enqueue(f.trame.subarray(i, i + 50)); c.close(); } });
  const r = await lire(await poster(flux, { duplex: 'half' }), f); v(r.s === 200, 'envoi par morceaux accepté');
}
{ // Scan de 8 Mo
  const photo = Buffer.from([0xFF, 0xD8, 0xFF, 0xC0, 0, 11, 8, 0, 10, 0, 10, 1, 1, 0x11, 0, 0xFF, 0xD9]), page = Buffer.concat([photo.subarray(0, 15), Buffer.alloc(6e6, 1), photo.subarray(15)]).toString('base64');
  const f = fabriquer(token, '/api/scan', J({ pages: [page], bureau: true, pc: '', nom: 'essai' })), r = await lire(await poster(f.trame), f); v((r.s === 200 && r.d.ok) || J(r), 'scan de 8 Mo reçu par le tunnel');
}

await ev('telDefinirMoi(S.data.telephones[0].id,agPraticiens()[0].id).then(()=>1)');
// ---------- L'appli hébergée, à distance, dans un navigateur ----------
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((x) => fs.existsSync(x));
spawn(edge, ['--headless=new', `--remote-debugging-port=${PORT_TEL}`, '--user-data-dir=' + path.join(OUT, 'edge'), '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const m = await relier(PORT_TEL, (x) => x.type === 'page'), questions = [], transport = []; let panne = false;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
m.quand['Page.javascriptDialogOpening'] = (d) => { questions.push(d.message); m.envoyer('Page.handleJavaScriptDialog', { accept: accepte }); };
let accepte = true;
m.quand['Fetch.requestPaused'] = async ({ requestId, request }) => {
  const u = new URL(request.url), rendre = (code, corps, type) => m.envoyer('Fetch.fulfillRequest', { requestId, responseCode: code, responseHeaders: [{ name: 'Content-Type', value: type }, { name: 'Access-Control-Allow-Origin', value: 'https://aucunlien34.github.io' }], body: Buffer.from(corps).toString('base64') });
  if (u.hostname === 'aucunlien34.github.io') { const f = path.join(MOBILE, u.pathname.replace('/les-baux-kines/', '') || 'index.html'); return fs.existsSync(f) ? rendre(200, fs.readFileSync(f), TYPES[path.extname(f)] || 'text/plain') : rendre(404, '', 'text/plain'); }
  if (u.hostname !== DOM || panne) return m.envoyer('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' });
  const env = Buffer.concat((request.postDataEntries || []).map((x) => Buffer.from(x.bytes, 'base64')));
  const r = await fetch(base + u.pathname, { method: request.method, body: env.length ? env : undefined }), b = Buffer.from(await r.arrayBuffer());
  transport.push({ url: request.url, tetes: J(request.headers), env, b });
  rendre(r.status, b, 'application/octet-stream');
};
await m.envoyer('Page.enable'); await m.envoyer('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
await m.envoyer('Network.enable'); await m.envoyer('Network.setBypassServiceWorker', { bypass: true });
await m.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const M = m.evaluer, lien = (r) => `${SITE}?${Math.random()}#k=${encodeURIComponent(token)}&h=192.168.77.77:47812&r=${r}`;
// Lien piégé : le domaine est demandé, et refusable
accepte = false; await m.envoyer('Page.navigate', { url: lien('pirate.exemple.com') }); await attendre(() => questions.length); await sleep(500);
v(/pirate\.exemple\.com/.test(questions[0] || '') && await M("!localStorage.getItem('lbk-relais')&&!localStorage.getItem('lbk-jeton')") === true, 'domaine reçu par un lien : confirmation demandée, refus respecté');
accepte = true; await m.envoyer('Page.navigate', { url: lien(DOM) }); await sleep(1500);
setTimeout(async () => { for (let i = 0; i < 60; i++) { if (await M("(()=>{const b=[...document.querySelectorAll('#verrou button')].find(x=>/Garder le code/.test(x.innerText));if(b)b.click();return !!b})()") === true) return; await sleep(250); } }, 0);
await deverrouiller(M);
await ok("!!document.querySelector('#tCren')", 'hors du cabinet : accueil affiché par le domaine', M);
await ok("/À distance/.test(document.querySelector('#sousTitre').innerText)", 'mention « À distance »', M);
await ok("location.hash===''", 'jeton retiré de l’adresse', M);
await m.photo('a-distance');
await M("document.querySelector('#tAgenda').click()"); await sleep(2500); await m.photo('agenda');
await ok("api('/api/agenda',{method:'POST',body:JSON.stringify({action:'telMoi',moi:M_.moi})}).then(r=>r.ok===true)", 'enregistrement à distance', M);
await ok("(S.rlEcart=-7200000,api('/api/etat').then(e=>!!e.contrats&&Math.abs(S.rlEcart)<60000))", 'horloge du téléphone décalée de 2 h : corrigée seule', M);
{
  const noms = JSON.parse(await ev("JSON.stringify([...new Set((AG.patients||[]).map(p=>p.nom).filter(n=>n&&n.length>4))].slice(0,200))")), tout = Buffer.concat(transport.flatMap((x) => [Buffer.from(x.url + x.tetes), x.env, x.b])), txt = tout.toString('latin1');
  v((noms.length > 3 && !noms.some((n) => txt.includes(Buffer.from(n).toString('latin1')))) || noms.length, `rien de lisible dans ${transport.length} échanges : aucun nom de patient`);
  v(!txt.includes(token) && !/contrats|agenda"|lbk"/.test(txt.replace(/https:\S+/g, '')) , 'ni le jeton, ni le contenu des demandes');
}
panne = true; await M('S.base="",S.baseLe=0,demarrer(),1'); await ok("/Recherche du PC/.test(document.querySelector('#ecran').innerText)&&!/Tailscale/.test(document.querySelector('#ecran').innerText)", 'coupure : nouvel essai, sans parler de Tailscale', M);
await m.photo('coupure'); panne = false; v(await attendre(async () => await M("!!document.querySelector('#tCren')") === true), 'retour de la connexion : repart seul');
// iPhone : pas d'accès au réseau local depuis l'appli hébergée, tout passe par le domaine ; le lien reste dans l'adresse pour l'icône
await m.envoyer('Emulation.setUserAgentOverride', { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' });
await M("localStorage.removeItem('lbk-lien'),1"); await m.envoyer('Page.navigate', { url: lien(DOM) });
v(await attendre(async () => await M("IOS&&!!document.querySelector('#tCren')&&/#k=.+&r=/.test(location.hash)&&!document.querySelector('link[rel=manifest]')") === true), 'iPhone : ouvert par le domaine, lien gardé pour l’écran d’accueil');
await M("localStorage.removeItem('lbk-jeton'),localStorage.removeItem('lbk-relais'),localStorage.removeItem('lbk-lien'),1"); await m.envoyer('Page.navigate', { url: SITE + '?vide' });
await ok("!!document.querySelector('#lienOk')", 'iPhone sans association : lien à coller', M); await mettre('#lienCab', lien(DOM).replace(/\?[\d.]+/, ''), M); await M("document.querySelector('#lienOk').click()");
v(await attendre(async () => await M("!!document.querySelector('#tCren')") === true), 'iPhone : lien collé, accueil affiché');

// ---------- Retrait et désactivation ----------
await ev("(S.data.telephones=S.data.telephones.slice(0,0),persist().then(()=>1))"); await sleep(800);
{ const f = fabriquer(token, '/api/etat'); v((await poster(f.trame)).status === 404, 'téléphone retiré sur le PC : plus d’accès'); }
await M('S.base="",S.baseLe=0,demarrer(),1'); await ok("/ne reconnaît pas ce téléphone/.test(document.querySelector('#ecran').innerText)", 'le téléphone retiré le dit clairement', M);
v(m.erreurs.length === 0 || m.erreurs.join(' | '), 'aucune erreur sur le téléphone');
await clic('[data-rl-non]'); await touche('Enter'); await ok('!S.data.settings.relaisActif', 'désactivé');
await sleep(500); v(await ecoute() === false, 'port du tunnel refermé');
await ok('api.relaisEtat().then(e=>!e.jeton&&!e.enCours)', 'jeton oublié, programme arrêté');
bilan();
