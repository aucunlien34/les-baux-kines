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
const prof = path.resolve('edge-441-' + Date.now());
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
await att("!!$('#tCren')"); await sleep(500); await m('monAgenda()'); await att("!!$('#jListe')"); await m("A_.date="+JSON.stringify(await ev('J'))+";ecranAgenda()"); await sleep(700);
await clic('#jNouveau'); await att("!!$('#fHeure')"); await m("$('#fHeure').value='19:30'"); for (let i = 0; i < 6; i++) await clic('[data-hp="15"]'); await ok(m, "$('#fHeure').value==='21:00'", 'mobile : 21:00'); await shot('01-form'); await ok(m, 'document.documentElement.scrollWidth<=innerWidth', 'pas de débordement');
const P = JSON.parse(await ev("JSON.stringify({id:AG.patients[20].id,nom:AG.patients[20].nom})")); await m("$('#fCherche').value="+JSON.stringify(P.nom)+";$('#fCherche').oninput({target:$('#fCherche')})"); await att("!!$('[data-p=\"" + P.id + "\"]')"); await clic('[data-p="' + P.id + '"]'); await ok(m, "$('#fHeure').value==='21:00'", 'heure gardée après le choix du patient');
dial.length = 0; await clic('#fOk'); await sleep(1200); console.log(dial); await ok(ev, "AG.rdv.some(r=>r.patientId===" + JSON.stringify(P.id) + "&&r.heure==='21:00')", 'enregistré à 21:00');
await att("!!$('#jListe')"); await ok(m, "/21:00/.test($('#jListe').innerText)", 'affiché dans l’agenda mobile'); await shot('02-agenda');
v(errs.length === 0 || errs.join('\n'), 'téléphone : aucune erreur'); bilan();
