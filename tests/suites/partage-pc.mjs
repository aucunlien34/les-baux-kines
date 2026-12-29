// 2.33.0 : deux PC associés partagent toutes les données du cabinet, même changées des deux côtés avant l'échange
import fs from 'node:fs'; import path from 'node:path';
process.env.BAC = process.env.BAC || 'partage-pc';
const V = Number(process.env.LBK_VOIE) || 0, PA = 48750 + 10 * V, PB = PA + 3;
process.env.LBK_HEURE = 'reelle';
process.env.LBK_PC = JSON.stringify({ LBK_ADRESSES: '10.66.0.1', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PB + 1) });
const { OUT, PORT_PC, sleep, relier, v, ok, ev, lancerPc, aFermer, bilan } = await import('../harnais.mjs');
const D2 = path.join(OUT, 'pc-b'); fs.mkdirSync(D2);
aFermer.push(lancerPc({ LBK_DATA_DIR: D2, LBK_DESKTOP_DIR: path.join(D2, 'Bureau'), LBK_LAN_TCP: String(PB), LBK_LAN_UDP: String(PB + 1), LBK_ADRESSES: '10.66.0.2', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PA - 1), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT_PC + 2}` }));
const B = await relier(PORT_PC + 2, (x) => x.url.includes('lesbauxkines')), eb = B.evaluer;
for (let i = 0; i < 100 && await eb("typeof AG !== 'undefined' && !!AG && !!document.querySelector('#tuiles')") !== true; i++) await sleep(200);
const attendre = async (qui, e, s) => { for (let i = 0; i < s * 4; i++) { if (await qui(e) === true) return true; await sleep(250); } return false; };
const pin = await ev('api.lanStartPairing()');
await eb(`api.lanPair('127.0.0.1', ${PA}, '${pin}').then(() => apresAssociation()).then(() => 1)`);
await ev('majLanStatus().then(() => synchroniser()).then(() => 1)');
v(await attendre(eb, `AG.patients.length === ${await ev('AG.patients.length')} && AG.rdv.length > 100`, 30), 'première copie');
// Échanges à la demande seulement : chaque PC change des choses « en même temps », puis on échange
const libre = "window.zSync=synchroniser;synchroniser=async()=>{};planSync=()=>{};chProlonger=async()=>{};1";
await sleep(2500); await ev(libre); await eb(libre);
const echange = async () => { for (let i = 0; i < 40 && await ev('SYNC.busy') === true; i++) await sleep(100); await ev('zSync().then(()=>1)'); await sleep(500); };
// Tout ce qui est commun au cabinet, sous une forme comparable
const etat = "syncTexte({p:SYNC.COLL.map(c=>[c,[...(S.data[c]||[])].sort((a,b)=>a.id<b.id?-1:1)]),r:syncPlat(syncPartage(S.data.settings)),m:S.data.memo,a:AG_COLL.map(c=>[c,[...AG[c]].sort((a,b)=>a.id<b.id?-1:1)])})";
const pareil = async (quoi) => { const [x, y] = [await ev(etat), await eb(etat)]; let i = 0; while (i < x.length && x[i] === y[i]) i++; v(x === y || `PC 1 : ${x.slice(Math.max(0, i - 60), i + 60)} / PC 2 : ${y.slice(Math.max(0, i - 60), i + 60)}`, quoi); };
await echange(); await pareil('après l’association : tout est identique');

// ---------- Horaires et réglages changés sur les deux PC avant l'échange ----------
const init = "window.K=P.list('titulaire').map(t=>t.id).sort();window.ag=(x)=>{S.data.settings.agenda={...(S.data.settings.agenda||{}),...x}};window.hor=(t,h)=>ag({horaires:{...((S.data.settings.agenda||{}).horaires||{}),[t]:h}});1";
await ev(init); await eb(init);
await ev("(async()=>{hor(K[0],{1:[['07:15','11:45']],3:[['14:00','19:30']]});ag({creneaux:[...((S.data.settings.agenda||{}).creneaux||[]),{id:'crA',prat:K[0],date:'2027-05-03',a:'19:00',b:'20:00'}]});await persist()})()"); await sleep(30);
await eb("(async()=>{hor(K[1],{2:[['08:30','12:30']]});ag({duree:45,secretariat:'Accueil Un',secretariatTel:'04 00 00 00 00',creneaux:[...((S.data.settings.agenda||{}).creneaux||[]),{id:'crB',prat:K[1],date:'2027-05-04',a:'19:00',b:'20:00'}]});S.data.settings.retro='22';S.data.settings.rappels={...rpReglages(),delai:2};await persist()})()");
await echange();
const vu = "(()=>{const a=S.data.settings.agenda;return JSON.stringify([a.horaires[K[0]]&&a.horaires[K[0]][1],a.horaires[K[1]]&&a.horaires[K[1]][2],a.duree,agSecretariat(),a.creneaux.map(c=>c.id).filter(x=>/^cr[AB]$/.test(x)).sort(),S.data.settings.retro,rpReglages().delai])})()";
const but = JSON.stringify([[['07:15', '11:45']], [['08:30', '12:30']], 45, 'Accueil Un', ['crA', 'crB'], '22', 2]);
for (const [q, n] of [[ev, 'premier'], [eb, 'second']]) { const x = await q(vu); v(x === but || x, `horaires de deux kinés et réglages, changés chacun de son côté : ${n} PC`); }
await ok("JSON.stringify(agPlages(K[1],'2027-05-04').slice(0,1))===JSON.stringify([[510,750]])", 'horaires reçus utilisés par le planning');
// Même réglage des deux côtés : le dernier ; réglage retiré : retiré partout
await ev("(async()=>{hor(K[0],{1:[['08:00','12:00']]});await persist()})()"); await sleep(40); await eb("(async()=>{hor(K[0],{1:[['09:00','13:00']]});const c=S.data.settings.agenda;ag({creneaux:c.creneaux.filter(x=>x.id!=='crA')});await persist()})()"); await echange();
await ok("S.data.settings.agenda.horaires[K[0]][1][0][0]==='09:00'&&!S.data.settings.agenda.creneaux.some(x=>x.id==='crA')", 'même kiné changé deux fois : le dernier ; créneau retiré'); await pareil('réglages identiques');
// Journées modifiées sur chaque PC
await ev("htEnregistrer(K[0],'2027-05-05',false,[['10:00','11:00']],[]).then(()=>1)"); await eb("htEnregistrer(K[1],'2027-05-06',false,[],[]).then(()=>1)"); await echange();
for (const [q, n] of [[ev, 'premier'], [eb, 'second']]) v(await q("agPlages(K[0],'2027-05-05').join()==='600,660'&&agPlages(K[1],'2027-05-06').length===0") === true, `journées modifiées des deux côtés : ${n} PC`);
// Fenêtre des réglages ouverte pendant l'arrivée des horaires : ils ne sont pas écrasés à l'enregistrement
await ev("go('agenda');ouvrirReglagesAgenda('cabinet');1"); await sleep(500); await eb("(async()=>{hor(K[2],{4:[['10:00','15:00']]});await persist()})()"); await echange();
await ev("(()=>{const e=document.querySelector('#rgPas');e.value='30';e.dispatchEvent(new Event('change',{bubbles:true}));fenHaut().ov.querySelector('footer [data-ok]').click()})()"); await sleep(700); await echange();
for (const [q, n] of [[ev, 'premier'], [eb, 'second']]) v(await q("S.data.settings.agenda.pas===30&&(S.data.settings.agenda.horaires[K[2]]||{})[4]&&S.data.settings.agenda.horaires[K[2]][4][0][0]==='10:00'") === true, `réglages ouverts pendant l’échange : rien d’écrasé (${n} PC)`);

// ---------- Chaque type de donnée, des deux côtés ----------
const tout = (n, k) => `(async()=>{const now=agNow(),i='${n}',T=K[${k}],p=AG.patients[${k}];
 S.data.personnes.push({id:'pe'+i,role:'remplacant',nom:'Essai'+i,prenom:'Test'});S.data.contrats.push({id:'co'+i,titulaireId:T,remplacantId:'pe'+i,debut:'2027-06-0${k + 1}',fin:'2027-06-1${k + 1}'});S.data.contratsArchives.push({id:'ar'+i,titulaireId:T,debut:'2026-01-01',fin:'2026-01-02'});
 S.data.absences.push({id:'ab'+i,titulaireId:T,debut:'2027-07-0${k + 1}',fin:'2027-07-1${k + 1}',motif:'Congés'});S.data.domiciles.push({id:'do'+i,patient:'Essai',jours:{1:T}});S.data.memo[T+'|pe'+i]={savedAt:now,retro:'2${k}'};S.data.telephones.push({id:'te'+i,name:'Essai '+i,tokenHash:'x'+i,pairedAt:now});
 AG.patients.push({id:'pt'+i,nom:'Essai'+i,prenom:'Test',tel:'',maj:now});AG.rdv.push({id:'rv'+i,praticienId:T,patientId:'pt'+i,type:'',date:'2027-05-0${k + 3}',heure:'09:00',duree:30,statut:'',materiels:[],motif:'',note:'',creeLe:now,maj:now});
 AG.notes.push({id:agNoteId('2027-05-0${k + 3}',T),date:'2027-05-0${k + 3}',praticienId:T,texte:'Note '+i,par:'x',cree:now,maj:now});AG.messages.push({id:'ms'+i,conv:'tous',de:'secretariat',texte:'Message '+i,le:now,maj:now});AG.lus.push({id:'tous|'+T,conv:'tous',qui:T,le:now,maj:now});
 AG.envois.push({id:'en'+i,type:'mail',genre:'liste',patientId:'pt'+i,texte:'x',sans:true,rappelMail:now,le:now,maj:now});AG.chroniques.push({id:'ch'+i,patientId:'pt'+i,praticienId:T,jour:1,heure:'1${k}:00',duree:30,materiels:[],debut:'2027-05-03',fin:'2027-05-03',maj:now});
 agIndex();await agEnregistrer();await persist()})()`;
await ev(tout('A', 0)); await eb(tout('B', 1)); await echange();
const compte = "[...SYNC.COLL.map(c=>[c,S.data[c]]),...AG_COLL.filter(c=>c!=='lus').map(c=>[c,AG[c]])].filter(([c,l])=>l.filter(x=>/^(pe|co|ar|ab|do|te|pt|rv|ms|en|ch)[AB]$/.test(x.id)||/^Note [AB]$/.test(x.texte||'')).length<2).map(x=>x[0]).join()";
for (const [q, n] of [[ev, 'premier'], [eb, 'second']]) { const x = await q(compte); v(x === '' || 'manque : ' + x, `annuaire, contrats, absences, domiciles, téléphones, patients, rendez-vous, notes, messages, envois, chroniques : ${n} PC`); }
await pareil('toutes les données identiques');
// Modification et suppression
await ev("(async()=>{const r=AG.rdv.find(x=>x.id==='rvB');r.heure='11:15';r.maj=agNow();S.data.absences=S.data.absences.filter(x=>x.id!=='abB');await agEnregistrer();await persist()})()"); await eb("(async()=>{AG.rdv=AG.rdv.filter(x=>x.id!=='rvA');AG.supprimes.rvA=agNow();await agEnregistrer()})()"); await echange();
for (const [q, n] of [[ev, 'premier'], [eb, 'second']]) v(await q("AG.rdv.find(x=>x.id==='rvB').heure==='11:15'&&!AG.rdv.some(x=>x.id==='rvA')&&!S.data.absences.some(x=>x.id==='abB')") === true, `modification et suppressions : ${n} PC`);

// ---------- Un kiné créé séparément sur chaque PC : une seule fiche, avec ses horaires et ses rendez-vous ----------
const kine = (id, h) => `(async()=>{const now=agNow();S.data.personnes.push({id:'${id}',role:'titulaire',nom:'Doublon',prenom:'Alix'});hor('${id}',${h});AG.rdv.push({id:'rv-${id}',praticienId:'${id}',patientId:AG.patients[0].id,type:'',date:'2027-05-10',heure:'${id === 'zz-a' ? '09' : '10'}:00',duree:30,statut:'',materiels:[],motif:'',note:'',creeLe:now,maj:now});agIndex();await persist();await agEnregistrer()})()`;
await ev("(async()=>{S.data.personnes.push({id:'zz-a',role:'titulaire',nom:'Doublon',prenom:'Alix'});await persist()})()"); await eb(kine('zz-b', "{1:[['06:30','10:30']]}")); await echange(); await echange();
for (const [q, n] of [[ev, 'premier'], [eb, 'second']]) { const x = await q("(()=>{const l=S.data.personnes.filter(p=>p.nom==='Doublon'),h=S.data.settings.agenda.horaires,r=AG.rdv.find(x=>x.id==='rv-zz-b');return l.length===1&&JSON.stringify(h[l[0].id])==='{\"1\":[[\"06:30\",\"10:30\"]]}'&&!h['zz-b']&&r.praticienId===l[0].id||JSON.stringify([l,h['zz-a'],h['zz-b'],r])})()"); v(x === true || x, `fiches réunies : horaires et rendez-vous gardés (${n} PC)`); }
await pareil('identiques après la réunion');

// ---------- Ancienne sauvegarde remise sur un PC : l'autre PC lui rend ce qui manque ----------
await ev("(async()=>{const r=AG.rdv.filter(x=>x.id!=='rvB');AG.rdv=r;AG.patients=AG.patients.filter(x=>x.id!=='ptB');agIndex();await agEnregistrer({sync:false})})()");
await eb("(()=>{const vieux='2026-01-01T00:00:00.000Z';for(const x of [AG.rdv.find(r=>r.id==='rvB'),AG.patients.find(p=>p.id==='ptB')])x.maj=vieux})()");
for (let i = 0; i < 3; i++) await echange();
await ok("AG.rdv.some(x=>x.id==='rvB')&&AG.patients.some(x=>x.id==='ptB')", 'données manquantes retrouvées toutes seules'); await pareil('identiques à la fin');
v(B.erreurs.length === 0 || B.erreurs.join('\n'), 'aucune erreur sur le second PC');
bilan();
