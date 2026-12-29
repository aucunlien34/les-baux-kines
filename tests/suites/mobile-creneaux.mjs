import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
const { ev, v, sleep, bilan, OUT, PORT, PORT_TEL, deverrouiller, vrai } = await import('../harnais.mjs');
// Données : agenda vide, téléphone de K1 ; patient 0 suivi par K0
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.absences=[];S.data.contrats=[];window.K=agPraticiens().map(t=>t.id);window.PA=AG.patients[0];window.DE=D.addDays(chLundi(D.today()),35);
AG.rdv.push({id:'old',praticienId:K[0],patientId:PA.id,date:D.addDays(D.today(),-10),heure:'09:00',duree:30,statut:'venu',materiels:[]},{id:'dom',praticienId:K[1],patientId:AG.patients[3].id,date:DE,heure:'10:00',duree:30,statut:'',materiels:[],domicile:true});agIndex();await persist();await agEnregistrer()})()`);
const code = await ev('api.mobileStartPairing().then(r=>r.code)');
const pr = await (await fetch(`http://127.0.0.1:${PORT}/api/pair`, { method: 'POST', body: JSON.stringify({ code, name: 'Test' }) })).json();
await sleep(1200); await ev('telDefinirMoi(S.data.telephones[S.data.telephones.length-1].id,K[1]).then(()=>1)');
// Téléphone simulé : Edge sans fenêtre, 390 × 844
const prof = path.join(OUT, 'edge');
const ed = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', `--remote-debugging-port=${PORT_TEL}`, '--user-data-dir=' + prof, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
process.on('exit', () => { try { execSync(`taskkill /F /T /PID ${ed.pid}`, { stdio: 'ignore' }); } catch {} });
let t; for (let i = 0; i < 80 && !t; i++) { await sleep(250); try { t = (await (await fetch(`http://127.0.0.1:${PORT_TEL}/json`)).json()).find((x) => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.onopen = r); let n = 0; const w = new Map(), errs = [], dial = []; let rep = true;
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.method === 'Runtime.exceptionThrown') errs.push(d.params.exceptionDetails.exception?.description); if (d.method === 'Page.javascriptDialogOpening') { dial.push(d.params.message); env('Page.handleJavaScriptDialog', { accept: rep }); } if (w.has(d.id)) w.get(d.id)(d); };
const env = (method, params = {}) => new Promise((res) => { const id = ++n; w.set(id, res); ws.send(JSON.stringify({ id, method, params })); });
const m = async (e) => { const r = await env('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
await env('Runtime.enable'); await env('Page.enable'); await env('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const shot = async (nom) => { await sleep(300); const r = await env('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(OUT, nom + '.png'), Buffer.from(r.result.data, 'base64')); };
const ok = vrai;
const att = async (e) => { for (let i = 0; i < 40; i++) { if (await m(e) === true) return true; await sleep(150); } console.log('attente vaine', e); return false; };
const met = async (s, x) => { await m(`(()=>{const e=$(${JSON.stringify(s)});e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(200); };
const pret = () => att("!!$('#cRes')&&!$('#cRes').classList.contains('attend')&&!!$('#cSuiv')");
const clic = async (s) => { await m(`$(${JSON.stringify(s)}).click()`); await sleep(250); };
await env('Page.navigate', { url: `http://127.0.0.1:${PORT}/?k=` + encodeURIComponent(pr.token) }); await sleep(1500);
console.log(await m('document.body.innerText.slice(0,200)'));
await deverrouiller(m);
await att("!!$('#jListe')"); await ok(m, "!!monKine()||JSON.stringify([monKine(),A_.prat,S.pile.length])", 'agenda ouvert sur le kiné du téléphone');
await m('retour()'); await sleep(400); await shot('00-accueil'); await ok(m, "!!$('#tCren')", 'accueil : Trouver un créneau');
await m("localStorage.setItem('lbk-cr-vue','jour')"); await clic('#tCren'); await pret(); const K = JSON.parse(await ev('JSON.stringify(K)')), DE = await ev('DE');
await ok(m, `$('#cKine').value===${JSON.stringify(K[1])}`, 'limité au kiné actif'); await shot('01-ecran');
await ok(m, "[...document.querySelectorAll('#cRes [data-x]')].length>5&&!document.querySelector('#cRes .cr-kn')", 'créneaux libres du seul kiné'); await ok(m, 'document.documentElement.scrollWidth<=innerWidth', 'pas de débordement');
// Sans patient : refusé
await clic('#cRes [data-x]'); await ok(m, "!$('#cPied').hidden", 'choix : barre du bas'); await clic('#cOk'); await ok(ev, 'AG.rdv.length===2', 'sans patient : rien n’est pris');
// Patient, lundi + jeudi après 14 h, 2 × 4 semaines
await m(`$('#fCherche').value=${JSON.stringify(await ev("PA.nom"))};$('#fCherche').oninput({target:$('#fCherche')})`); await att(`!!$('[data-p="${await ev('PA.id')}"]')`); await clic(`[data-p="${await ev('PA.id')}"]`);
await clic('.cr-js [data-j="1"]'); await clic('.cr-js [data-j="4"]'); await met('[data-h="type"]', 'apres'); await met('[data-h="a"]', '14:00'); await met('#cNb', '2'); await met('#cSem', '4'); await met('#cDe', DE); await sleep(400); await pret();
await clic('[data-v2="kine"]'); await sleep(500); await pret(); await ok(m, "$$('#cRes h2').length===1&&/un seul kiné/i.test($('#cRes h2').innerText)&&[...$$('#cRes .cr-jr')].map(x=>x.innerText).join()==='Lundi,Jeudi'", 'par kiné : ses jours et ses heures'); await m("(()=>{const h=$$('#cRes .cr-h');h[0].querySelector('[data-x]').click();h[1].querySelector('[data-x]').click()})()"); await ok(m, "!$('#cPied').hidden&&/2 jours/.test($('#cOk').innerText)&&$$('#cRes [data-x].on').length===2", 'une heure par jour, chez le même kiné'); await shot('08-par-kine');
await met('#cKine', ''); await sleep(400); await pret(); await shot('09-tous-par-kine'); await ok(m, "$$('#cRes .cr-j').length>1&&!!$('#cPlus')", 'tous les kinés : une carte par kiné, puis « avec 2 kinés »'); await clic('#cPlus'); await ok(m, "$$('#cRes h2').length===2&&document.documentElement.scrollWidth<=innerWidth", 'avec 2 kinés'); await met('#cKine', K[1]); await sleep(400); await pret();
await clic('[data-v2="jour"]'); await sleep(500); await pret();
await ok(m, "[...document.querySelectorAll('#cRes .cr-j b')].map(b=>b.innerText).join()==='Lundi,Jeudi'&&[...document.querySelectorAll('#cRes [data-x]')].every(b=>b.innerText>='14')", 'lundi et jeudi, après 14 h');
await m("[...document.querySelectorAll('.cr-j')].forEach(j=>j.querySelectorAll('[data-x]')[1].click())"); await m('window.scrollTo(0,0)'); await shot('02-choix'); await clic('#cOk'); await att("!!$('#jListe')"); await shot('03-agenda');
await ok(ev, "(()=>{const l=AG.rdv.filter(r=>r.patientId===PA.id&&r.id!=='old');return l.length===8&&l.every(r=>r.praticienId===K[1]&&r.heure>='14'&&[1,4].includes(D.parse(r.date).getDay())&&r.serieId)&&new Set(l.map(r=>r.date)).size===8||JSON.stringify(l.map(r=>r.date+r.heure))})()", '8 rendez-vous enregistrés par le PC, en série');
// Tous les kinés, nouvel ordre ; conflit survenu entre-temps
const P2 = await ev('AG.patients[1].id'); await m(`aller(ecranPatient,${JSON.stringify(P2)})`); await att("!!$('#pCren')"); await clic('#pCren'); await pret(); await met('#cKine', ''); await met('#cDe', DE); await sleep(400); await pret(); await shot('04-tous');
await ok(m, `new Set([...document.querySelectorAll('.cr-j')][0].innerText.match(/[A-Z][a-zé]+/g)).size>2`, 'tous les kinés : noms affichés');
await m("$('#cRes [data-x]').click()"); await ev("(()=>{for(const t of K)AG.rdv.push({id:'cf'+t,praticienId:t,patientId:AG.patients[9].id,date:DE,heure:'08:00',duree:120,statut:'',materiels:[]});agIndex()})()"); rep = false; dial.length = 0; await clic('#cOk'); await sleep(500);
for (let i = 0; i < 35 && !dial.length; i++) await sleep(150); v(dial.length === 1 && /Mettre quand même/.test(dial[0]) || JSON.stringify(dial), 'créneau pris entre-temps : avertissement'); console.log(dial[0]); await ok(ev, "!AG.rdv.some(r=>r.patientId===AG.patients[1].id)", 'refusé : rien'); rep = true; await clic('#cOk'); await att("!!$('#pCren')"); await ok(ev, "AG.rdv.filter(r=>r.patientId===AG.patients[1].id).length===1", '« Mettre quand même » : pris'); await sleep(300); await ok(m, "/à venir \\(1\\)/i.test($('#ecran').innerText)", 'retour à la fiche');
// Répétition modifiée entre-temps : recherche relancée
await clic('#pCren'); await pret(); await met('#cSem', '3'); await met('#cDe', DE); await sleep(400); await pret(); await m("$('#cRes [data-x]').click()"); const h = await m("$('#cRes [data-x]').innerText"), nb0 = await ev('AG.rdv.length'); console.log(h);
await ev(`(()=>{const c=crJours({...crCriteres({patientId:AG.patients[1].id}),prats:[K[1]],semaines:3,de:DE}).jours[0].kines[0].l[0],d=c.seances[1].date;AG.rdv.push({id:'cx',praticienId:K[1],patientId:AG.patients[9].id,date:d,heure:agHm(c.m),duree:30,statut:'',materiels:[]});agIndex()})()`);
await clic('#cOk'); await sleep(900); await ok(ev, `AG.rdv.length===${nb0 + 1}`, 'horaire changé : rien n’est pris'); await pret(); await shot('05-partiel');
// Depuis le formulaire : saisie gardée, nouveau patient ; puis déplacement
await m('S.pile=[S.pile[0]];monAgenda()'); await att("!!$('#jNouveau')"); await clic('#jNouveau'); await att("!!$('#fCren')"); await shot('06-form'); await m("$('#fCherche').value='zztest Jean';$('#fCherche').oninput({target:$('#fCherche')})"); await att("!!$('#fNv')"); await clic('#fNv'); await m("$('#nTel').value='0600000000';$('#nTel').oninput()"); await m("$('#fNote').value='note z'"); await clic('#fCren'); await pret();
await ok(m, "$('#nNom').value==='ZZTEST'&&$('#nTel').value==='0600000000'", 'nouveau patient gardé'); await m('retour()'); await sleep(300); await ok(m, "$('#fNote').value==='note z'&&$('#nTel').value==='0600000000'", 'retour : saisie gardée'); await clic('#fCren'); await pret(); await clic('#cRes [data-x]'); await clic('#cOk'); await att("!!$('#jListe')");
await ok(ev, "(()=>{const p=AG.patients.find(x=>/zztest/i.test(x.nom));const r=p&&AG.rdv.find(x=>x.patientId===p.id);return !!r&&r.note==='note z'&&p.tel==='0600000000'&&r.praticienId===K[1]})()", 'nouveau patient créé avec son rendez-vous');
await m("aller(ecranRdv,'dom')"); await att("!!$('#rModif')"); await clic('#rModif'); await att("!!$('#fCren')"); await clic('#fCren'); await pret(); await ok(m, "!$('#cNb')&&/placer ici/.test(($('#cRes [data-x]').click(),$('#cOk').innerText))", 'déplacement : une séance'); await shot('07-deplacer'); const x = await m("$('.cr-recap').innerText"); await clic('#cOk'); await att("!!$('#jListe')");
console.log(x, await ev("JSON.stringify((({date,heure,domicile})=>({date,heure,domicile}))(AG.rdv.find(r=>r.id==='dom')))")); await ok(ev, "(()=>{const r=AG.rdv.find(r=>r.id==='dom');return r.date+r.heure!==DE+'10:00'&&r.domicile===true})()", 'déplacé, domicile gardé');
// Formulaire simple toujours bon
await clic('#jNouveau'); await att("!!$('#fOk')"); await clic('#fOk'); await ok(m, "/patient/.test($('#toast').innerText)", 'formulaire : patient exigé');
v(errs.length === 0 || errs.join('\n'), 'téléphone : aucune erreur'); bilan();
