// Homonymes du calendrier partagé : signalés, répartis entre plusieurs patients, puis nouveaux rendez-vous bien dirigés
import { ev, shot, ok, sleep, clic, mettre, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const haut = (s) => `.overlay:last-of-type ${s}`, qui = (id) => `AG.rdv.find(r=>r.id==='${id}').patientId`;
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];AG.supprimes={};S.data.domiciles=[];S.data.settings.agenda.jours=[0,1,2,3,4,5,6];window.K=agPraticiens().map(t=>t.id);window.J=D.addDays(D.today(),20);
const v='2026-01-01T08:00:00.000Z',pt=(id,nom,prenom,x={})=>({id,civilite:'',nom,prenom,naissance:'',tel:'',tel2:'',email:'',adresse:'',kineId:'',note:'',creeLe:v,maj:v,...x}),ic=(id,nom,prenom)=>pt(id,nom,prenom,{ical:true,icals:[agCleTitre(prenom+' '+nom)]});
window.mk=(id,p,k,d,h,x={})=>({id,praticienId:K[k],patientId:p,type:'',date:D.addDays(J,d),heure:h,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:v,maj:v,ical:{cal:'c'+k,cle:id,sig:''},...x});
AG.patients=[pt('dup','MODELE','Alice',{tel:'0639980701',kineId:K[1]}),ic('p1','M.','Alice'),ic('m1','B.','Marie'),ic('l1','C.','Luc'),ic('s1','R.','Anne'),pt('v1','VIDAL','Zoé')];
AG.rdv=[mk('a1','p1',0,0,'09:00'),mk('a2','p1',0,7,'09:00'),mk('b1','p1',1,1,'10:00'),mk('b2','p1',1,8,'10:00'),mk('c1','p1',2,0,'09:15'),mk('m1a','m1',0,0,'14:00'),mk('m1b','m1',0,0,'16:00'),mk('l1a','l1',0,0,'11:00'),mk('l1b','l1',0,3,'11:00'),mk('s1a','s1',0,1,'11:00'),mk('s1b','s1',2,4,'11:00'),mk('z1','v1',0,2,'08:00',{ical:undefined}),mk('z2','v1',1,2,'09:00',{ical:undefined})];
AG.envois=[{id:'e1',type:'sms',patientId:'p1',rdvId:'b1',tel:'0639980701',texte:'x',le:D.today()+'T06:00:00.000Z',rappelSms:'x',rappelSmsEtat:'recu',maj:v}];
await persist();await agEnregistrer();AGV.onglet='patients';AGV.recherche='';go('agenda')})()`); await sleep(1000);

// Signalés
await ok("hoSuspects().map(x=>x.p.id+x.niveau).join()==='m11,p12,s10'||hoSuspects().map(x=>x.p.id+x.niveau).join()", 'signalés : plusieurs kinés, même jour ; ni Luc C. ni une fiche complète');
await ok("/3 kinés/.test(hoSuspect(agPatient('p1')).raisons.join())&&/même heure/.test(hoSuspect(agPatient('p1')).raisons.join())&&/même jour/.test(hoSuspect(agPatient('m1')).raisons.join())", 'raisons');
await ok("$$('.ho-tag').length===3&&$('[data-doublons] .nav-nb').textContent==='3'", 'liste des patients : signalés, comptés sur le bouton'); await shot('01-liste');
await ev("ouvrirPatient(agPatient('p1'))"); await sleep(500); await ok("!!$('[data-hosuspect]')", 'fiche : avertissement'); await shot('02-fiche'); await fermerTout();
await clic('[data-doublons]'); await sleep(500); await ok("$$('#hoListe .fu-l').length===3", 'onglet « Homonymes possibles » ouvert, faute de doublon'); await shot('03-homonymes'); await sansDebord();
await clic('[data-hom="0"]'); await sleep(500); await ok("hoSuspects().map(x=>x.p.id).join()==='p1,s1'", '« Même patient » : plus signalé');

// Répartir entre trois patients
await clic('[data-hoo="0"]'); await sleep(500); await ok("$$('[data-hor]').length===5&&$$('[data-hok]').length===3&&!!$('[data-hoidee=\"dup\"]')", 'tous les rendez-vous, par kiné ; MODELE Alice proposé'); await shot('04-repartir');
await clic('[data-hoidee="dup"]'); await sleep(300); await clic('[data-honeuf]'); await sleep(500); await ok("$('#ptPrenom')?$('#ptPrenom').value==='Alice':'champ'", 'nouveau patient : fiche à remplir, prénom repris');
await ev("(()=>{const n=$('#ptNom');n.value='MARTINET';n.dispatchEvent(new Event('input',{bubbles:true}))})()"); await clic(haut('footer [data-ok]')); await sleep(800);
await ok("$$('.ho-pat').length===3&&$$('[data-hor]').length===5", 'retour à la répartition, avec le nouveau patient'); await ev("window.DEJ=AG.patients.find(p=>p.nom==='MARTINET').id");
await mettre('[data-hok="' + await ev('K[1]') + '"]', 'dup'); await sleep(200); await mettre('[data-hor="c1"]', await ev('DEJ')); await sleep(200);
await ok("$$('.ho-r .fu-tag').length===2&&$('#hoBilan').textContent===''", 'même heure, mais deux patients : plus de gêne'); await shot('05-reparti'); await sansDebord();
await ok("AG.rdv.filter(r=>r.patientId==='p1').length===5", 'rien n’est changé avant d’enregistrer');
await ev("[...document.querySelectorAll('[data-hofiche=\"p1\"]')].pop().click()"); await sleep(500); await ev("(()=>{const n=[...document.querySelectorAll('#ptNom')].pop();n.value='MARCHAL';n.dispatchEvent(new Event('input',{bubbles:true}))})()"); await clic(haut('footer [data-ok]')); await sleep(800);
await ok("$$('.ho-pat b').some(b=>/MARCHAL/.test(b.textContent))", 'fiche du calendrier complétée, retour à la répartition');
await clic(haut('footer [data-ok]')); await sleep(900);
await ok(`[${qui('a1')},${qui('a2')}].join()==='p1,p1'&&[${qui('b1')},${qui('b2')}].join()==='dup,dup'&&${qui('c1')}===DEJ`, 'chaque rendez-vous à son patient');
await ok("['p1','dup',DEJ].every(i=>agPatient(i).icals.includes('alice m'))&&!agPatient('p1').ical&&AG.envois[0].patientId==='dup'", 'nom du calendrier retenu par les trois ; le SMS suit son rendez-vous');
await ok("hoSuspects().map(x=>x.p.id).join()==='s1'&&fuDoublons().length===0", 'plus signalés, ni proposés comme doublons');

// Nouveaux rendez-vous du calendrier
const evt = (cle, d, h, titre = 'Alice M.') => `{cle:'${cle}',date:D.addDays(J,${d}),heure:'${h}',duree:30,titre:'${titre}',texte:''}`, lire = (k, ...l) => ev(`(async()=>{icAppliquer({id:'n${k}',kine:K[${k}]},[${l.join()}]);await agEnregistrer()})()`), neuf = (h, k) => `(AG.rdv.find(r=>r.heure==='${h}'&&r.praticienId===K[${k}]&&r.ical&&r.ical.cal==='n${k}')||{}).patientId`;
await lire(1, evt('n1', 15, '12:00')); await ok(`${neuf('12:00', 1)}==='dup'`, 'même kiné : au patient déjà suivi');
await lire(4, evt('n2', 15, '12:30')); await ok(`(()=>{const p=agPatient(${neuf('12:30', 4)});return p.aTrier==='alice m'&&hoSuspect(p).raisons.includes('patient à préciser')})()`, 'autre kiné : mis à part et signalé, pas deviné');
await lire(4, evt('n2', 15, '12:30'), evt('n3', 16, '12:30')); await ok("AG.patients.filter(p=>p.aTrier).length===1", 'une seule fiche à part');
await ev("hoRepartir(AG.patients.find(p=>p.aTrier))"); await sleep(500); await ok("$$('.ho-pat').length===4", 'ses homonymes déjà connus sont là'); await mettre('[data-hok="' + await ev('K[4]') + '"]', 'p1'); await sleep(200); await clic(haut('footer [data-ok]')); await sleep(900);
await ok(`!AG.patients.some(p=>p.aTrier)&&${neuf('12:30', 4)}==='p1'&&!hoSuspects().some(x=>x.p.id==='p1')`, 'précisé : la fiche à part, vide, disparaît');
await ev("$$('.toast button').filter(b=>b.textContent==='Annuler').pop().click()"); await sleep(900); await ok(`AG.patients.filter(p=>p.aTrier).length===1&&agPatient(${neuf('12:30', 4)}).aTrier==='alice m'`, '« Annuler » : tout revient');
await lire(1, evt('n1', 15, '12:00', 'Zoé V.')); await ok(`agPatient(${neuf('12:00', 1)}).prenom==='Zoé'`, 'autre nom au même rendez-vous du calendrier : autre patient');

// Répartir par kiné ; Même patient puis nouveau kiné
await ev("hoRepartir(agPatient('s1'),[agPatient('v1')])"); await sleep(500); await clic('[data-hokine]'); await sleep(300); await ok("new Set($$('[data-hok]').map(s=>s.value)).size===2", '« Répartir par kiné »'); await ev("fenHaut().sale=false"); await fermerTout();
await ev("hoMemePatient(agPatient('s1'))"); await sleep(400); await ok("!hoSuspect(agPatient('s1'))", 'Anne R. : même patient'); await ev("(()=>{AG.rdv.push(mk('s1c','s1',5,9,'11:00'));agIndex()})()"); await ok("!!hoSuspect(agPatient('s1'))", 'nouveau kiné : signalé de nouveau');
// Rapprochement d'un nom douteux : répartition, pas de fusion à l'aveugle
await ev("ouvrirDoublons('ical')"); await sleep(500); await ev("AG.patients.push({id:'ra',nom:'ROUX',prenom:'Anne',tel:'0639980777',creeLe:'2026-01-01',maj:'2026-01-01'});agIndex()"); await fermerTout(); await ev("ouvrirDoublons('ical')"); await sleep(500);
await ev("[...document.querySelectorAll('#fuIcal .fu-l')].find(l=>/R\\./.test(l.innerText)&&/Anne/.test(l.innerText)).querySelector('[data-fur]').click()"); await sleep(500); await ok("!!$('#hoRdv')&&$$('.ho-pat').some(p=>/ROUX/.test(p.innerText))", 'rapprocher un nom douteux ouvre la répartition');
await mettre(haut('[data-hok]'), 'ra'); await sleep(200); for (const k of [2, 5]) { await mettre('[data-hok="' + await ev(`K[${k}]`) + '"]', 'ra'); await sleep(200); } await clic(haut('footer [data-ok]')); await sleep(900);
await ok("!AG.patients.some(p=>p.id==='s1')&&agRdvPatient('ra').length===3&&agPatient('ra').icals.join()==='anne r'", 'tout au même patient : fiche du calendrier, vide, retirée'); await fermerTout();
bilan();
