// Deux PC associés, l'un tombe en panne net : l'autre reprend les téléphones et les SMS, sans doublon ni perte.
// Le téléphone des SMS est simulé (mêmes requêtes que l'appli Android) ; l'appli mobile hébergée tourne dans Edge.
import { execFileSync, spawn } from 'node:child_process'; import fs from 'node:fs'; import https from 'node:https'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const V = Number(process.env.LBK_VOIE) || 0, PA = 48750 + 10 * V, PB = PA + 3, HA = '10.66.0.1:' + PA, HB = '10.66.0.2:' + PB;
process.env.LBK_HEURE = 'reelle'; // les deux PC et le téléphone à la même heure
process.env.LBK_PC = JSON.stringify({ LBK_ADRESSES: '10.66.0.1', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PB + 1) });
const h = await import('../harnais.mjs');
const { OUT, PORT_PC, PORT_TEL, sleep, relier, v, ok, ev, shot, vrai, attentif, deverrouiller, lancerPc, premier, aFermer, tuer, bilan } = h;
const D2 = path.join(OUT, 'pc-b'); fs.mkdirSync(D2);
const b0 = lancerPc({ LBK_DATA_DIR: D2, LBK_DESKTOP_DIR: path.join(D2, 'Bureau'), LBK_LAN_TCP: String(PB), LBK_LAN_UDP: String(PB + 1), LBK_ADRESSES: '10.66.0.2', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PA - 1), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT_PC + 2}` });
aFermer.push(b0);
const pret = async (x) => { for (let i = 0; i < 100; i++) { if (await x("typeof AG !== 'undefined' && !!AG && !!document.querySelector('#tuiles')") === true) return; await sleep(200); } };
const B = await relier(PORT_PC + 2, (x) => x.url.includes('lesbauxkines')); await pret(B.evaluer);
const eb = B.evaluer, okb = (e, x) => ok(e, x, eb);
const attendre = async (qui, e, s) => { for (let i = 0; i < s * 4; i++) { if (await qui(e) === true) return i / 4; await sleep(250); } return -1; };

// ---------- Association et première copie ----------
const pin = await ev('api.lanStartPairing()');
await eb(`api.lanPair('127.0.0.1', ${PA}, '${pin}').then(() => apresAssociation()).then(() => 1)`);
await ev('majLanStatus().then(() => synchroniser()).then(() => 1)');
const nA = await ev('AG.patients.length');
v(await attendre(eb, `AG.patients.length === ${nA} && AG.rdv.length > 100`, 30) >= 0, `données recopiées sur le deuxième PC (${nA} patients)`);
await ev("(async()=>{S.data.settings.rappels={...rpReglages(),sms:true,smsHeure:'00:00'};await persist()})()");
await okb('rpReglages().sms === true', 'réglages des SMS recopiés');
await ok("$('#syncBadge').hidden", 'rien d’affiché quand les deux PC répondent (premier)');
await okb("$('#syncBadge').hidden", 'rien d’affiché quand les deux PC répondent (second)');

// ---------- Téléphone des SMS, relié au premier PC ----------
const code = await ev('api.mobileStartPairing().then(r=>r.code)');
const jeton = (await (await fetch(`http://127.0.0.1:${PA}/api/pair`, { method: 'POST', body: JSON.stringify({ code, name: 'Téléphone SMS' }) })).json()).token;
const appel = async (port, corps, t = jeton) => { const r = await fetch(`http://127.0.0.1:${port}/api/agenda`, { method: 'POST', headers: { 'X-LBK-Token': t }, body: JSON.stringify({ client: 'android', version: '1.9', ...corps }) }); return { s: r.status, ...(await r.json()) }; };
let connu = 0; for (let i = 0; i < 40 && connu !== 200; i++) { connu = (await appel(PB, { action: 'rappelsHistorique', client: '' })).s; if (connu !== 200) await sleep(300); }
v(connu === 200 || connu, 'téléphone associé sur un PC, accepté par l’autre');
const l0 = await appel(PA, { action: 'rappelsSms' });
v([HA, HB].every((x) => l0.adresses.split(',').includes(x)) || l0.adresses, 'le téléphone reçoit les adresses des deux PC');
await okb("!!rpAilleurs() && rpReliee()", 'le second PC sait que le téléphone est relié au premier');
v(await eb('!!rpAilleurs().id') === true, 'second PC : il sait à quel PC demander le téléphone (détail : sms-relais)');

// ---------- Réservations : réponse perdue, panne avant la synchro ----------
const pats = JSON.parse(await ev("JSON.stringify(AG.patients.filter(p=>rpMobile(p)).slice(0,4).map(p=>p.id))"));
for (const id of pats) await ev(`rpEnvoyerListe(agPatient('${id}'),'cabinetSms','Essai ${id}','Test').then(()=>1)`);
v(await attendre(eb, "rpEnvoisSms().length === 4", 15) >= 0, 'SMS demandés sur un PC, vus par l’autre');
const l1 = (await appel(PA, { action: 'rappelsSms' })).liste.filter((x) => x.envoi);
v(l1.length === 4 && l1.every((x) => x.cle && x.cle.startsWith(x.id + '|')) || JSON.stringify(l1), 'chaque SMS porte sa clé');
const [x1, x2, x3, x4] = l1;
v((await appel(PA, { action: 'rappelSmsFait', id: x1.id, ref: 'r1' })).n === 1, 'réservation accordée');
v((await appel(PA, { action: 'rappelSmsFait', id: x1.id, ref: 'r1' })).n === 1, 'réponse perdue : la même réservation, redemandée, est accordée');
v((await appel(PA, { action: 'rappelSmsFait', id: x1.id, ref: 'r2' })).n === 0, 'une autre réservation du même SMS est refusée');
await attendre(eb, `!!rpObjet('${x1.id}').rappelSms`, 15);

// ---------- Appli mobile hébergée (origine GitHub simulée), reliée au premier PC ----------
const ssl = ['C:/Program Files/Git/usr/bin/openssl.exe', 'openssl'].find((x) => x === 'openssl' || fs.existsSync(x)), mob = path.join(path.dirname(fileURLToPath(import.meta.url)), '../../mobile');
execFileSync(ssl, ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=aucunlien34.github.io', '-keyout', path.join(OUT, 'c.key'), '-out', path.join(OUT, 'c.crt')], { stdio: 'ignore', env: { ...process.env, MSYS_NO_PATHCONV: '1', MSYS2_ARG_CONV_EXCL: '*' } });
const site = https.createServer({ key: fs.readFileSync(path.join(OUT, 'c.key')), cert: fs.readFileSync(path.join(OUT, 'c.crt')) }, (q, r) => {
  const f = path.join(mob, path.basename(new URL(q.url, 'https://x').pathname.replace(/\/$/, '/index.html')));
  if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'Content-Type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' }[path.extname(f)] || 'application/json' }); r.end(fs.readFileSync(f));
}).listen(PB + 2, '127.0.0.1');
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((x) => fs.existsSync(x));
spawn(edge, ['--headless=new', `--remote-debugging-port=${PORT_TEL}`, '--user-data-dir=' + path.join(OUT, 'edge'), '--no-first-run', '--ignore-certificate-errors', '--allow-running-insecure-content', '--disable-features=LocalNetworkAccessChecks,BlockInsecurePrivateNetworkRequests', `--host-resolver-rules=MAP aucunlien34.github.io 127.0.0.1:${PB + 2},MAP 10.66.0.1 127.0.0.1,MAP 10.66.0.2 127.0.0.1`, 'about:blank'], { stdio: 'ignore' });
const T = await relier(PORT_TEL, (x) => x.type === 'page'), m = T.evaluer;
await T.envoyer('Page.enable'); await T.envoyer('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
for (const name of ['local-network', 'local-network-access']) await T.envoyer('Browser.setPermission', { permission: { name }, setting: 'granted', origin: 'https://aucunlien34.github.io' });
// L'appli ne connaît que le premier PC au départ
await T.envoyer('Page.navigate', { url: `https://aucunlien34.github.io/les-baux-kines/#k=${encodeURIComponent(jeton)}&h=${HA}` }); await sleep(1500);
await deverrouiller(m);
await m("document.querySelector('#vNon') && document.querySelector('#vNon').click()");
v(await attendre(m, "!!S.etat && S.base === 'http://' + '10.66.0.1:" + PA + "'", 20) >= 0, 'appli mobile ouverte par le premier PC');
await vrai(m, `lireHotes().includes('${HB}')`, 'appli mobile : l’adresse du second PC est retenue');

// ---------- Panne nette du premier PC, un SMS parti sans que l'autre le sache ----------
const parti = Date.now();
// Synchro retenue des deux côtés : sinon, sur un PC chargé, l'information passe avant la panne
for (const x of [ev, eb]) await x('void (window.__syn = synchroniser, synchroniser = async () => {})');
await sleep(1500);
await eb('void (window.__notifs=[],window.__n0=api.notifier)');
v((await appel(PA, { action: 'rappelSmsFait', id: x2.id, ref: 'r3' })).n === 1, 'SMS réservé, puis panne aussitôt');
tuer(premier.pid);
const t0 = Date.now();
await eb('void (synchroniser = window.__syn)');
v(await eb(`!rpObjet('${x2.id}').rappelSms`) === true, 'le second PC n’a pas encore cette information');
const l2 = await appel(PB, { action: 'rappelsSms' });
v(l2.actif && l2.liste.some((x) => x.id === x3.id && x.libere) || JSON.stringify(l2).slice(0, 200), 'second PC : la file des SMS continue tout de suite');
v(l2.liste.find((x) => x.id === x2.id)?.cle === x2.cle, 'le SMS déjà parti est proposé avec la même clé');
v((await appel(PB, { action: 'rappelSmsFait', id: x2.id, deja: parti })).n === 0, 'signalé « déjà parti » : pas renvoyé');
v(await eb(`rpObjet('${x2.id}').rappelSms === new Date(${parti}).toISOString() && rpObjet('${x2.id}').rappelSmsEtat === 'envoye'`) === true, 'noté envoyé, à son heure réelle');
v((await appel(PB, { action: 'rappelSmsFait', id: x3.id, ref: 'r4' })).n === 1, 'SMS suivant réservé sur le second PC');
v(!(await appel(PB, { action: 'rappelsSms' })).liste.some((x) => [x1.id, x2.id, x3.id].includes(x.id)), 'plus aucun de ces SMS à envoyer');
await m("void aller(ecranAgenda)");
const bascule = await attendre(m, `S.base === 'http://${HB}'`, 40);
v(bascule >= 0 && bascule < 35 || bascule, `appli mobile passée sur le second PC (${bascule} s)`);
await vrai(m, "charger().then(() => S.etat && !!S.etat.agenda)", 'appli mobile : données du second PC');
v(await m('!!jeton()') === true, 'appli mobile : association gardée');
// Téléphone inconnu du second PC pendant l'absence du premier : le dire, sans perdre l'association
await sleep(Math.max(0, 25000 - (Date.now() - t0)));
const inc = await appel(PB, { action: 'rappelsSms' }, 'inconnu');
v(inc.s === 401 && inc.pcAbsent === true || JSON.stringify(inc), 'téléphone inconnu : l’absence de l’autre PC est signalée');
const vu = await attendre(eb, "!$('#syncBadge').hidden", 60);
v(vu >= 0 && (Date.now() - t0) < 80000 || vu, `alerte affichée ${Math.round((Date.now() - t0) / 1000)} s après la panne`);
v(/ne répond pas/.test(await eb("$('#syncBadge').textContent")) || await eb("$('#syncBadge').textContent"), 'alerte : quel PC ne répond pas');
v(/dernier contact/.test(await eb("$('#syncBadge').title")) || await eb("$('#syncBadge').title"), 'alerte : heure du dernier contact');
await B.photo('alerte-pc-absent');
await okb('PC_DITS.size === 1', 'une seule notification Windows');
await okb('rpAilleurs() === null && rpAppliRepond()', 'téléphone des SMS noté comme relié au second PC');

// ---------- Retour du premier PC ----------
await eb("(async()=>{AG.patients[0].note='Modifié pendant la panne';AG.patients[0].maj=agNow();await agEnregistrer();await pnEcrire(AG.patients[0].id,'','Note pendant la panne',agMoiNom())})()");
const idM = await eb('AG.patients[0].id');
await sleep(1500);
const a2 = lancerPc(); aFermer.push(a2);
const A2 = await relier(PORT_PC, (x) => x.url.includes('lesbauxkines')); await pret(A2.evaluer);
v(await attendre(A2.evaluer, `agPatient('${idM}').note === 'Modifié pendant la panne'`, 40) >= 0, 'premier PC de retour : il reçoit ce qui a changé');
v(await attendre(A2.evaluer, `pnNotes('${idM}').some(n=>n.texte==='Note pendant la panne')`, 10) >= 0, 'et les notes du patient');
v(await attendre(A2.evaluer, `!!rpObjet('${x3.id}').rappelSms`, 10) >= 0, 'et les SMS partis entre-temps');
v(await attendre(eb, "$('#syncBadge').hidden", 40) >= 0, 'l’alerte disparaît seule');
v(await A2.evaluer("$('#syncBadge').hidden") === true, 'rien d’affiché sur le premier PC');
const l3 = (await appel(PA, { action: 'rappelsSms' })).liste.filter((x) => x.envoi);
v(l3.length === 1 && l3[0].id === x4.id || JSON.stringify(l3), 'un seul SMS reste à envoyer, sur les deux PC');

// ---------- Fermeture normale ----------
await A2.evaluer('void api.quit()');
v(await attendre(eb, "!$('#syncBadge').hidden", 80) >= 0, 'premier PC fermé : signalé');
v(/fermé$/.test(await eb("$('#syncBadge').textContent")) || await eb("$('#syncBadge').textContent"), '« fermé », et non « ne répond pas »');
v(B.erreurs.length === 0 || B.erreurs.join('\n'), 'aucune erreur JavaScript sur le second PC');
v(T.erreurs.length === 0 || T.erreurs.join('\n'), 'aucune erreur JavaScript sur le téléphone');
site.close();
bilan();
