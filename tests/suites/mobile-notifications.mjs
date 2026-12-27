process.env.LBK_PUSH_TEST = 'http://127.0.0.1:48790';
import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import http from 'node:http'; import crypto from 'node:crypto';
const { ev, v, sleep, bilan, OUT } = await import('../harnais.mjs');
// Faux service de notifications
const recus = []; let codePush = 201;
http.createServer((q, r) => { const b = []; q.on('data', (x) => b.push(x)); q.on('end', () => { recus.push({ h: q.headers, b: Buffer.concat(b), u: q.url }); r.statusCode = codePush; r.end(); }); }).listen(48790);
const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys(); const auth = crypto.randomBytes(16);
const hk = (ikm, salt, info, n) => Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, n));
const dechiffre = (b) => { const sel = b.subarray(0, 16), n = b[20], pub = b.subarray(21, 21 + n), c = b.subarray(21 + n); const ikm = hk(ecdh.computeSecret(pub), auth, Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), pub]), 32), d = crypto.createDecipheriv('aes-128-gcm', hk(ikm, sel, 'Content-Encoding: aes128gcm\0', 16), hk(ikm, sel, 'Content-Encoding: nonce\0', 12)); d.setAuthTag(c.subarray(-16)); const t = Buffer.concat([d.update(c.subarray(0, -16)), d.final()]); return JSON.parse(t.subarray(0, t.lastIndexOf(2)).toString()); };
const jeton = (a) => { const [, t, k] = a.match(/^vapid t=([^,]+), k=(.+)$/), [h, p, s] = t.split('.'), pub = Buffer.from(k, 'base64url'); const cle = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } }); return { ok: crypto.verify('sha256', Buffer.from(h + '.' + p), { key: cle, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')), p: JSON.parse(Buffer.from(p, 'base64url')) }; };
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.messages=[];AG.envois=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.settings.agenda.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];JM.delai=300;window.K=agPraticiens().map(t=>t.id);window.J=D.addDays(D.today(),1);
let n=0;window.zr=(i,heure,x={})=>({id:'z'+(n++),praticienId:K[1],patientId:AG.patients[i].id,date:J,heure,duree:30,statut:'',materiels:[],type:'',creeLe:agNow(),maj:agNow(),...x});const pi=(S.data.settings.agenda.materiels||[])[0],mi=pi?[pi.id]:[];
AG.rdv.push(zr(0,'08:00'),zr(1,'09:00'),zr(2,'09:00'),zr(3,'10:00',{duree:60}),zr(4,'10:00'),zr(5,'10:30'));for(let i=6;i<11;i++)AG.rdv.push(zr(i,'11:00',{materiels:mi}));agIndex();await persist();await agEnregistrer();jmReprendre()})()`);
const code = await ev('api.mobileStartPairing().then(r=>r.code)');
const pr = await (await fetch('http://127.0.0.1:48750/api/pair', { method: 'POST', body: JSON.stringify({ code, name: 'Test' }) })).json();
await sleep(1200); await ev('telDefinirMoi(S.data.telephones[S.data.telephones.length-1].id,K[1]).then(()=>1)');
// Téléphone simulé : Edge sans fenêtre, 390 × 844
const prof = path.resolve('edge-439-' + Date.now());
const ed = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--remote-debugging-port=9556', '--user-data-dir=' + prof, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => { try { execSync(`taskkill /F /T /PID ${ed.pid}`, { stdio: 'ignore' }); } catch {} });
let t; for (let i = 0; i < 80 && !t; i++) { await sleep(250); try { t = (await (await fetch('http://127.0.0.1:9556/json')).json()).find((x) => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r); let n = 0; const w = new Map(), errs = [], dial = []; let rep = true;
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description); if (d.method === 'Page.javascriptDialogOpening') { dial.push(d.params.message); env('Page.handleJavaScriptDialog', { accept: rep, promptText: 'Malade' }); } if (w.has(d.id)) w.get(d.id)(d); };
const env = (method, params = {}) => new Promise((res) => { const id = ++n; w.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const m = async (e) => { const r = await env('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
await env('Runtime.enable'); await env('Page.enable'); await env('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const shot = async (nom) => { await sleep(300); const r = await env('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, nom + '.png'), Buffer.from(r.result.data, 'base64')); };
const ok = async (f, e, x) => { const r = await f(e); v(r === true || JSON.stringify(r), x); };
const att = async (e) => { for (let i = 0; i < 40; i++) { if (await m(e) === true) return true; await sleep(150); } console.log('attente vaine', e); return false; };
const met = async (s, x) => { await m(`(()=>{const e=$(${JSON.stringify(s)});e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(200); };
const pret = () => att("!!$('#cRes')&&!$('#cRes').classList.contains('attend')&&!!$('#cSuiv')");
const clic = async (s) => { await m(`$(${JSON.stringify(s)}).click()`); await sleep(250); };
await env('Page.navigate', { url: 'http://127.0.0.1:48750/?k=' + encodeURIComponent(pr.token) }); await sleep(1500);
console.log(await m('document.body.innerText.slice(0,200)'));
if (await m("!!$('#verrou')")) { for (let k = 0; k < 2; k++) { for (const c of '1379') { await m(`[...document.querySelectorAll('.v-pave button')].find(b=>b.innerText.trim()==='${c}').click()`); await sleep(120); } await sleep(700); } if (await m("!!$('#verrou')")) console.log(await m("$('#verrou').innerText")); }
await att("!!$('#tCren')"); await ok(m, "!!$('#tCren')&&S.pile.length===1&&!$('#jListe')", 'ouverture sur le menu principal'); await shot('01-accueil');
await m("monAgenda()"); await att("!!$('#jListe')"); await m(`(()=>{A_.date=${JSON.stringify(await ev('J'))};return ecranAgenda()})()`); await sleep(700); await shot('02-agenda');
await ok(m, 'document.documentElement.scrollWidth<=innerWidth', 'pas de débordement');
console.log(await m("[...document.querySelectorAll('.ag-l.col')].map(x=>x.innerText.replace(/\\s+/g,' ')).join('\\n')"));
await ok(m, "(()=>{const l=[...document.querySelectorAll('.ag-l.col:not(.seance) b')].map(b=>b.innerText);return l.length===5&&document.querySelectorAll('.seance').length===1&&l.slice(0,2).every(t=>/ [A-ZÉ]\\.$/.test(t))||l.join()})()", 'chevauchements : en colonnes, prénom en initiale');
await ok(m, "(()=>{const l=[...document.querySelectorAll('[data-libre]')].map(b=>b.dataset.libre);return l.includes('08:30')&&l.includes('13:00')&&l.includes('13:30')&&l.includes('14:00')||l.join()})()", 'temps libre : une case par demi-heure');
await m("(()=>{const b=$('[data-groupe]');b.scrollIntoView({block:'center'});b.click()})()"); await sleep(300); await shot('03-infos');
await ok(m, "document.querySelectorAll('.feuille [data-r]').length===5&&$('.ag-seance').offsetHeight>100", 'séance touchée : les 5 patients'); await clic('.feuille [data-fm=x]');
// En direct
const y = await m('scrollY'); await ev("(async()=>{AG.rdv.push(zr(12,'14:00'));agIndex();await agEnregistrer()})()"); await sleep(2500); await ok(m, "/14:00/.test($('#jListe').innerText)&&!$('[data-libre=\"14:00\"]')", 'nouveau rendez-vous du PC affiché seul'); await ok(m, `Math.abs(scrollY-${y})<3`, 'position gardée');
// Annulations
await clic('[data-groupe]'); await m("$('.feuille [data-r]').click()"); await att("!!$('[data-annule]')"); await ok(m, "S.pile.length===3", 'clic : fiche du rendez-vous'); await clic('[data-annule="cabinet"]'); await shot('04-annuler'); await m("[...document.querySelectorAll('.feuille-fond button')].find(b=>/sans prévenir/.test(b.innerText)).click()"); await sleep(1000);
await ok(ev, "(()=>{const l=AG.rdv.filter(r=>r.statut==='annule');return l.length===1&&aiEtatRdv(l[0]).sans===true&&!AG.envois.length})()", 'annulé sans prévenir');
await m(`aller(ecranRdv,${JSON.stringify(await ev("AG.rdv.find(r=>r.heure==='08:00').id"))})`); await att("!!$('[data-annule=\"patient\"]')"); await clic('[data-annule="patient"]'); await sleep(900); await ok(ev, "AG.rdv.find(r=>r.heure==='08:00').annuleMotif==='Malade'", 'annulé par le patient, motif');
// Patients
await m("S.pile=[S.pile[0]];accueil();aller(ecranPatients)"); await sleep(1200); await shot('05-patients'); console.log(await m("$('#ptListe').innerText.slice(0,160)"));
await ok(m, "(()=>{const l=[...document.querySelectorAll('#ptListe [data-p] b, #ptListe .l1')].map(b=>b.innerText).filter(t=>t.length>2&&!/\\d/.test(t));return l.length>20&&l.every((x,i)=>!i||l[i-1].localeCompare(x,'fr')<=0)||l.slice(0,9).join()})()", 'patients alphabétiques');
await ev("(async()=>{AG.rdv.push({...zr(14,'23:40'),date:D.today()},{...zr(15,'00:00'),date:D.today(),statut:'annule'},{...zr(16,'09:00'),date:D.today(),praticienId:K[0]});agIndex();await agEnregistrer()})()"); await sleep(1500); await m("charger().then(()=>{S.pile=[];aller(accueil)})"); await sleep(900); await ok(m, "$('#tAgInfo').innerText.startsWith('1 ')&&S.etat.agenda.aujourdhui===2||$('#tAgInfo').innerText", 'accueil : rendez-vous du kiné actif seulement'); await ok(m, "/non lu/.test($('#tMsgInfo').innerText)", 'message signalé'); await ev("(async()=>{AG.rdv.push({...zr(17,'08:30'),date:D.today()});agIndex();await agEnregistrer()})()"); await sleep(17000); await ok(m, "$('#tAgInfo').innerText.startsWith('2 ')", 'accueil ouvert : nombre à jour seul'); await shot('07-accueil');
// Notifications : clé, abonnement, essai, changement du jour
const cle = await m("agApi({action:'pushCle'}).then(r=>r.cle)"); v(Buffer.from(cle, 'base64url').length === 65, 'clé du téléphone'); await ok(m, `agApi({action:'pushCle'}).then(r=>r.cle===${JSON.stringify(cle)})`, 'clé stable');
const abo = { endpoint: 'http://127.0.0.1:48790/envoi/1', keys: { p256dh: ecdh.getPublicKey('base64url'), auth: auth.toString('base64url') } };
await m(`agApi({action:'pushAbo',abo:${JSON.stringify(abo)}}).then(()=>1)`); console.log(await m("agApi({action:'pushTest'}).then(JSON.stringify,e=>e.message)")); await sleep(300);
v(recus.length === 1 && recus[0].h['content-encoding'] === 'aes128gcm' && recus[0].h.ttl === '14400', 'notification envoyée'); const j = jeton(recus[0].h.authorization); v(j.ok && j.p.aud === 'http://127.0.0.1:48790', 'signature valable'); console.log(dechiffre(recus[0].b));
await ev("(async()=>{AG.rdv.push({...zr(13,'23:30'),date:D.today()});agIndex();await agEnregistrer()})()"); await sleep(1500); const d2 = recus[1] && dechiffre(recus[1].b); console.log(d2); v(!!d2 && /23:30/.test(d2.texte) && /nouveau rendez-vous/.test(d2.texte), 'changement du jour : notification avec le détail');
await m("aller(ecranMessagerie)"); await sleep(900); await shot('06-messagerie');
const x = await ev("api.pushSend({url:'https://exemple.fr/x',corps:'',autorisation:''}).then(()=>'envoyé',e=>e.message)"); v(/inconnu/.test(x) || x, 'autre serveur refusé');
codePush = 410; await ev("pushKine(K[1],'t','x').then(()=>1)"); await sleep(500); await ok(ev, "S.data.telephones.every(t=>!t.push||!t.push.abo)", 'abonnement périmé retiré');
v(errs.length === 0 || errs.join('\n'), 'téléphone : aucune erreur'); bilan();
