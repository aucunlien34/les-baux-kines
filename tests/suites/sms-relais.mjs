// SMS demandés sur un PC alors que le téléphone est relié à l'autre ; téléphone à deux SIM : deux fois plus de SMS par demi-heure.
// Le téléphone est simulé (mêmes requêtes que l'appli Android : attente ouverte, tournée, réservation, compte rendu).
import fs from 'node:fs'; import path from 'node:path';
const V = Number(process.env.LBK_VOIE) || 0, PA = 48750 + 10 * V, PB = PA + 3;
process.env.LBK_HEURE = 'reelle';
process.env.LBK_PC = JSON.stringify({ LBK_ADRESSES: '10.66.0.1', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PB + 1) });
const h = await import('../harnais.mjs');
const { OUT, PORT_PC, sleep, relier, v, ok, ev, shot, lancerPc, aFermer, bilan } = h;
const D2 = path.join(OUT, 'pc-b'); fs.mkdirSync(D2);
aFermer.push(lancerPc({ LBK_DATA_DIR: D2, LBK_DESKTOP_DIR: path.join(D2, 'Bureau'), LBK_LAN_TCP: String(PB), LBK_LAN_UDP: String(PB + 1), LBK_ADRESSES: '10.66.0.2', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PA - 1), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT_PC + 2}` }));
const pret = async (x) => { for (let i = 0; i < 100; i++) { if (await x("typeof AG !== 'undefined' && !!AG && !!document.querySelector('#tuiles')") === true) return; await sleep(200); } };
const B = await relier(PORT_PC + 2, (x) => x.url.includes('lesbauxkines')); await pret(B.evaluer);
const eb = B.evaluer, okb = (e, x) => ok(e, x, eb);
const attendre = async (qui, e, s) => { for (let i = 0; i < s * 5; i++) { if (await qui(e) === true) return i / 5; await sleep(200); } return -1; };

// ---------- Association ; aucun rappel automatique, seulement des SMS demandés ----------
const pin = await ev('api.lanStartPairing()');
await eb(`api.lanPair('127.0.0.1', ${PA}, '${pin}').then(() => apresAssociation()).then(() => 1)`);
await ev("(async()=>{S.data.settings.rappels={...rpReglages(),sms:false,smsLimite:25};AG.envois=[];await persist();await agEnregistrer();await synchroniser()})()");
const nA = await ev('AG.patients.length');
v(await attendre(eb, `AG.patients.length === ${nA}`, 30) >= 0, 'données recopiées sur le deuxième PC');
await sleep(2500);

// ---------- Téléphone à deux SIM, relié au premier PC ----------
const code = await ev('api.mobileStartPairing().then(r=>r.code)');
const jeton = (await (await fetch(`http://127.0.0.1:${PA}/api/pair`, { method: 'POST', body: JSON.stringify({ code, name: 'Téléphone SMS' }) })).json()).token;
const post = async (chemin, corps) => (await fetch(`http://127.0.0.1:${PA}${chemin}`, { method: 'POST', headers: { 'X-LBK-Token': jeton }, body: JSON.stringify(corps) })).json();
const tel = { sims: 2, parSim: {}, marche: true, partis: [], tests: 0, nettoyage: null };
const appel = (o) => post('/api/agenda', { client: 'android', version: '1.10', ...o });
const tournee = async () => {
  const r = await appel({ action: 'rappelsSms', sims: tel.sims, simNoms: tel.sims > 1 ? 'Opérateur A, Opérateur B' : 'Opérateur A', cartes: [{ p: 1, nom: 'Opérateur A', ok: true }, { p: 2, nom: 'Opérateur B', ok: tel.sims > 1 }] });
  if (r.test) { tel.tests++; await appel({ action: 'rappelsTest', id: r.test }); }
  if (r.nettoyage && r.nettoyage.id !== tel.nettoyage) { tel.nettoyage = r.nettoyage.id; await appel({ action: 'rappelNettoyage', id: r.nettoyage.id, etat: 'fait', n: 7 }); }
  for (const x of r.liste || []) if (x.libere && !x.fait && (await appel({ action: 'rappelSmsFait', id: x.id, ref: 'r' + x.id, sim: x.sim })).n) { tel.parSim[x.sim] = (tel.parSim[x.sim] || 0) + 1; tel.partis.push({ id: x.id, le: Date.now() }); await appel({ action: 'rappelSmsStatut', id: x.id, statut: 'envoye', sim: x.sim }); }
};
await tournee();
const boucle = (async () => { let n = 0; while (tel.marche) { try { const r = await post('/api/attendre', { n, s: 20 }); if (r.n !== n) { n = r.n; await tournee(); } } catch { await sleep(500); } } })();
v(await attendre(ev, 'api.mobileReliee()', 10) >= 0, 'téléphone relié au premier PC');
v(await attendre(eb, '!!rpAilleurs() && rpReliee() && rpAppliRepond()', 25) >= 0, 'le second PC le sait');

// ---------- Deux SIM : deux fois plus de SMS, sur les deux PC ----------
await ok('rpSims() === 2 && rpMax() === 50', 'deux SIM : 50 SMS par demi-heure sur le premier PC');
await attendre(eb, 'rpMax() === 50', 20); await okb('rpSims() === 2 && rpMax() === 50', 'et sur le second');

// ---------- SMS demandé sur le second PC ----------
const pats = JSON.parse(await ev("JSON.stringify(AG.patients.filter(p=>rpMobile(p)).map(p=>p.id))"));
await eb("void (window.zT=[],window.zToast=toast,toast=(m,g)=>{zT.push([String(m),g||'']);return zToast(m,g)})");
const t0 = Date.now();
const r1 = JSON.parse(await eb(`rpEnvoyerListe(agPatient('${pats[0]}'),'cabinetSms','Essai relais','Test').then(r=>JSON.stringify(r))`));
v(/part tout de suite/.test(r1.message) || r1.message, 'second PC : « il part tout de suite »');
for (let i = 0; i < 100 && !tel.partis.length; i++) await sleep(100);
const delai = (tel.partis[0] || { le: Infinity }).le - t0;
v(tel.partis.length === 1 && tel.partis[0].id === r1.id && delai < 5000 || delai, `SMS demandé sur le second PC, envoyé par le téléphone du premier (${delai} ms)`);
v(await attendre(eb, `rpObjet('${r1.id}').rappelSmsEtat === 'envoye'`, 12) >= 0, 'le second PC apprend que le SMS est parti');

// ---------- Synchronisation en échec au moment de la demande : reprise sans rien faire ----------
await sleep(5000); // les synchronisations en cours se terminent
for (const x of [ev, eb]) await x('void (window.zSync=synchroniser,synchroniser=async()=>{})');
const r2 = JSON.parse(await eb(`rpEnvoyerListe(agPatient('${pats[1]}'),'cabinetSms','Essai reprise','Test').then(r=>JSON.stringify(r))`));
await sleep(4000);
v(tel.partis.length === 1, 'coupure entre les PC : rien n’est encore parti');
for (const x of [ev, eb]) await x('void (synchroniser=zSync)');
for (let i = 0; i < 350 && tel.partis.length < 2; i++) await sleep(100);
v(tel.partis.length === 2 && tel.partis[1].id === r2.id, 'la demande repart d’elle-même après la coupure');

// ---------- 60 SMS d'un coup, demandés sur le second PC ----------
await eb(`(async()=>{const now=agNow();for(let i=0;i<60;i++){const p=agPatient(${JSON.stringify(pats)}[i%${pats.length}]);AG.envois.push({id:'lot'+i,type:'sms',patientId:p.id,patientNom:'Lot',tel:rpMobile(p),texte:'Lot '+i,par:'Test',le:now,maj:now})}await agEnregistrer()})()`);
const t1 = Date.now(); for (let i = 0; i < 1000 && tel.partis.length < 60; i++) await sleep(100);
console.log('58 SMS en', Date.now() - t1, 'ms');
await sleep(3000);
v(tel.partis.length === 60 && tel.parSim[1] === 30 && tel.parSim[2] === 30 || JSON.stringify([tel.partis.length, tel.parSim]), '60 SMS partis sans attendre, 30 par SIM ; les suivants attendent');
v(new Set(tel.partis.map((x) => x.id)).size === tel.partis.length, 'aucun doublon');
await ok('rpCompteur() === 60 && rpRetenus().length === 2', 'premier PC : 2 SMS retenus');
v(await attendre(eb, 'rpCompteur() === 60 && rpRetenus().length === 2', 15) >= 0, 'second PC : même compte');

// ---------- Tester et nettoyer depuis le second PC ----------
await eb("void ouvrirRappels('reglages')"); await sleep(700);
await eb("void document.querySelector('.overlay:not([hidden]) [data-testappli]').click()");
v(await attendre(eb, "/L’appli répond/.test(document.querySelector('.overlay:not([hidden]) [data-testappli]').textContent)", 22) >= 0 && tel.tests === 1, '« Tester l’appli » fonctionne depuis le second PC');
await okb("/connectée, 2 SIM/.test($('#rpEtatAppli').innerText) && $('#rpSmsLimite').value==='25' && /par SIM/.test($('#rpSmsLimite').closest('label').innerText)", 'réglages : deux SIM, limite par SIM');
await B.photo('1-reglages-second-pc');
await eb("while(fenHaut())fenHaut().close();{const d=document.createElement('div');d.id='zNet';document.body.append(d);nsMonter(d)}");
const net = await eb("!!document.querySelector('#zNet [data-nsok]')");
if (net === true) {
  await eb("void document.querySelector('#zNet [data-nsok]').click()"); await sleep(500);
  await eb("[...document.querySelectorAll('.overlay:not([hidden]) button')].filter(b=>b.innerText.trim()==='Nettoyer').pop().click()");
  v(await attendre(eb, "(nsDemande()||{}).etat === 'fait' && nsDemande().n === 7", 40) >= 0 && !!tel.nettoyage, '« Nettoyer » fonctionne depuis le second PC, avec le résultat');
} else v('bouton absent', '« Nettoyer » sur le second PC');
v(await eb("zT.filter(x=>x[1]==='err'||/depuis ce PC/.test(x[0])).length") === 0 || await eb('JSON.stringify(zT)'), 'aucun message d’erreur sur le second PC');
await eb('while(fenHaut())fenHaut().close()');

// ---------- Rappels étalés, de bout en bout ; une famille : un seul SMS ----------
const avant = tel.partis.length;
await ev(`(async()=>{const now=agNow(),tot=new Date(Date.now()-72e5).toISOString();AG.envois.forEach(e=>{if(!e.rappelSms)e.sans=now;else e.rappelSms=tot;e.maj=now});RP_PAS=2000;const d=D.addDays(D.today(),1);AG.rdv.filter(r=>r.date>D.today()&&r.date<=D.addDays(d,3)).forEach(r=>{r.statut='annule';r.maj=now});
for(let i=0;i<6;i++){AG.patients.push({id:'fa'+i,nom:'FAMILLE',prenom:'P'+i,civilite:'',tel:'061999000'+(i===5?4:i),tel2:'',email:'',maj:now});AG.rdv.push({id:'fa'+i,praticienId:agPraticiens()[0].id,patientId:'fa'+i,type:'',date:d,heure:agHm(480+i*30),duree:30,materiels:[],motif:'',note:'',statut:'',creeLe:'2026-01-01T08:00:00Z',maj:now})}
S.data.settings.rappels={...S.data.settings.rappels,sms:true,mail:false,delai:1,smsHeure:'00:00',smsSoir:''};agIndex();await persist();await agEnregistrer()})()`);
for (let i = 0; i < 200 && tel.partis.length < avant + 5; i++) await sleep(100);
await sleep(3000);
const etales = tel.partis.slice(avant), ecarts = etales.slice(1).map((x, i) => x.le - etales[i].le);
v(etales.length === 5 && new Set(etales.map((x) => x.id)).size === 5 || JSON.stringify(etales), 'six rendez-vous, dont deux sur le même numéro : cinq SMS');
v(ecarts.every((x) => x >= 600 && x < 4500) || JSON.stringify(ecarts), `le téléphone est réveillé pour chacun, un par un (${ecarts.join(', ')} ms pour 2000 à un tiers près)`);
await ok("['fa4','fa5'].every(i=>rpObjet(i).rappelSmsEtat==='envoye')&&rpObjet('fa5').rappelSmsAvec==='fa4|0'", 'les deux rendez-vous de la famille sont notés envoyés');
await appel({ action: 'rappelSmsStatut', id: 'fa4', statut: 'recu', sim: 1 });
v(await attendre(eb, "['fa4','fa5'].every(i=>rpObjet(i)&&rpObjet(i).rappelSmsEtat==='recu')", 20) >= 0, 'reçu : les deux, sur le second PC aussi');

// ---------- Une SIM en panne : la capacité s'adapte ----------
tel.sims = 1; await tournee();
await ok('rpMax() === 25', 'une seule SIM en service : 25 par demi-heure');
v(await attendre(eb, 'rpMax() === 25', 20) >= 0, 'le second PC aussi');
await ev("location.hash;void (S.view='parametres',render())"); await sleep(400);
v(B.erreurs.length === 0 || B.erreurs.join('\n'), 'aucune erreur JavaScript sur le second PC');
tel.marche = false; await Promise.race([boucle, sleep(500)]);
bilan();
