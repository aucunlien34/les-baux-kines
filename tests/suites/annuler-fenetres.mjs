// Annuler tout un créneau, une partie, ou un seul rendez-vous ; plusieurs moyens de prévenir ; clavier ; clic en dehors ; fenêtre masquée ; « + »
import { ev, shot, ok, sleep, clic, clicXY, touche, taper, mettre, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const R = (id) => `AG.rdv.find(r=>r.id==='${id}')`, haut = (s) => `.overlay:last-of-type ${s}`;
const etendue = async (x) => { await mettre('#anSuite', x); };
const ouvrir = async (id) => { ev(`annulerRdv(${R(id)})`); await sleep(500); };
const annules = (i) => `AG.rdv.filter(r=>r.patientId===ZP[${i}].id&&r.statut==='annule').map(r=>r.id).sort().join()`;
const toast = (re) => ok(`$$('.toast').some(t=>${re}.test(t.innerText))||$$('.toast').map(t=>t.innerText).join('|')`, 'message : ' + re);
const sansToast = () => ev("$$('.toast').forEach(t=>t.remove())");
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];AG.supprimes={};const A=S.data.settings.agenda;A.horaires={};A.creneaux=[];A.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];
window.K=agPraticiens().map(t=>t.id);window.z_env=[];api.mailSend=async(x)=>{z_env.push(x);return{ok:true}};
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1,smsHeure:'23:59',smsSoir:'',tel:'0465710000'};S.data.settings.rappelsMail={actif:false,host:'smtp.x',from:'a@b.fr'};
AG.patients.forEach(p=>{p.tel='';p.tel2='';p.email='';p.sansRappel=false;p.chronique=false});window.ZP=AG.patients;ZP[0].tel='0639980001';ZP[0].email='zero@example.com';ZP[1].tel='0639980002';ZP[3].email='trois@example.com';
window.LU=D.addDays(chLundi(D.today()),14);const vieux='2026-01-01T08:00:00.000Z';window.mk=(id,i,date,heure,k=0,x={})=>({id,praticienId:K[k],patientId:ZP[i].id,type:'',date,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:vieux,creePar:'Secrétariat',maj:vieux,...x});
for(let i=0;i<5;i++)AG.rdv.push(mk('a'+i,0,D.addDays(LU,7*i),'09:00'),mk('b'+i,3,D.addDays(LU,7*i),'10:00'));
AG.rdv.push(mk('x1',0,D.addDays(LU,2),'14:00'),mk('s1',4,D.addDays(LU,3),'11:00'));
agIndex();chCreer({patientId:ZP[1].id,praticienId:K[0],jour:1,heure:'16:00',duree:30,materiels:[],motif:'',note:'',domicile:false,debut:LU,fin:''});ZP[1].chronique=true;
await persist();await agEnregistrer();AGV.date=LU;AGV.vue='semaine';AGV.prat=K[0];go('agenda')})()`); await sleep(1200);

// 1. Étendue
await ouvrir('s1'); await ok("!$('#anSuite')&&/Annuler le rendez-vous$/.test($('.overlay [data-ok]').innerText.trim())", 'rendez-vous isolé : pas de choix à faire'); await fermerTout();
await ouvrir('a1'); await shot('01-annuler');
await ok("[...$('#anSuite').options].map(o=>o.value).join()===',creneau,certains'||[...$('#anSuite').options].map(o=>o.textContent).join('|')", 'rendez-vous répété : trois étendues');
await etendue('creneau'); await ok("/Annuler 5 rendez-vous/.test($('.overlay [data-ok]').innerText)&&$('#anListe').children.length===6&&$('#anReport').hidden", 'tout le créneau : les cinq, y compris celui d’avant'); await shot('02-creneau');
await etendue('certains'); await ok("!$('#anCertains').hidden&&/Annuler 2 rendez-vous/.test($('.overlay [data-ok]').innerText)", 'certains : deux semaines pour commencer');
await mettre('#anSem', '3'); await ok("/Annuler 3 rendez-vous/.test($('.overlay [data-ok]').innerText)", 'pendant 3 semaines : trois rendez-vous'); await shot('03-semaines');
await mettre('#anBorne', 'date'); await ev("(()=>{const e=$('#anDate');e.value=D.addDays(LU,15);e.dispatchEvent(new Event('change',{bubbles:true}))})()"); await sleep(200);
await ok("$('#anSemBloc').hidden&&!$('#anDateBloc').hidden&&/Annuler 2 rendez-vous/.test($('.overlay [data-ok]').innerText)", 'jusqu’à une date : deux rendez-vous'); await shot('04-date'); await sansDebord('fenêtre sans débordement');
await clic(haut('[data-ok]')); await sleep(600); await ok(`${annules(0)}==='a1,a2'||${annules(0)}`, 'seuls ces deux-là sont annulés'); await toast('/2 rendez-vous annulés/');
await ev("$$('.toast button').filter(b=>b.textContent==='Annuler').pop().click()"); await sleep(700); await ok(`${annules(0)}===''&&AG.rdv.filter(r=>r.patientId===ZP[0].id).length===6`, '« Annuler » : tout revient'); await sansToast();

// 2. Cabinet : plusieurs moyens à la fois
await ouvrir('a0'); await etendue('creneau'); await clic('[data-anp="cabinet"]');
await ok("!$('#anMsg').hidden&&$$('[data-anm].on').length===0&&/reste à prévenir/.test($('#anDit').textContent)", 'par le cabinet : aucun moyen coché au départ');
await ok("$$('.an-moyens [data-anm]').map(b=>b.dataset.anm).join()==='sms,mail,pers,tel,sans'", 'SMS, e-mail, en personne, téléphone, ne pas prévenir');
for (const k of ['sms', 'mail', 'pers', 'tel']) await clic(`[data-anm="${k}"]`);
await ok("$$('[data-anm].on').length===4&&!$('#anTxt-sms-bloc').hidden&&!$('#anTxt-mail-bloc').hidden&&/annulés/.test($('#anTxt-sms').value)", 'quatre moyens cochés, deux messages prêts'); await shot('05-moyens');
await clic('[data-anm="sans"]'); await ok("$$('[data-anm].on').length===1&&$('#anTxt-sms-bloc').hidden", 'ne pas prévenir : décoche le reste');
for (const k of ['sms', 'mail', 'pers', 'tel']) await clic(`[data-anm="${k}"]`);
await clic(haut('[data-ok]')); await sleep(900);
await ok(`${annules(0)}==='a0,a1,a2,a3,a4'&&AG.envois.filter(e=>e.patientId===ZP[0].id).map(e=>e.type).sort().join()==='mail,sms'&&z_env.length===1`, 'cinq annulés, un seul SMS et un seul e-mail');
await ok(`(()=>{const l=hiLignes(${R('a2')}).map(x=>x.titre+' '+x.detail).join('|');return /annoncée par SMS/.test(l)&&/annoncée par e-mail/.test(l)&&/Prévenu de l’annulation en personne/.test(l)&&/Prévenu de l’annulation par téléphone/.test(l)||l})()`, 'modifications du rdv : les quatre moyens'); await ok(`(()=>{const l=hiLignes(${R('a2')}).map(x=>x.titre),i=l.lastIndexOf('Annulé par le cabinet');return i>=0&&l.slice(i+1).length===4||l.join('|')})()`, 'l’annulation avant les quatre moyens');
await ok(`pvMoyens(${R('a2')}).map(x=>x.canal).join()==='sms,mail,pers,tel'`, 'quatre icônes'); await shot('06-planning');
await ev(`void ouvrirRdv(${R('a2')},{onglet:'histo'})`); await sleep(500); await shot('07-historique'); await fermerTout(); await sansToast();
await ouvrir('x1'); await clic('[data-anp="cabinet"]'); await clic(haut('[data-ok]')); await sleep(600); await ok(`aiEtatRdv(${R('x1')}).appel===true&&!${R('x1')}.absPrevenu`, 'aucun moyen : reste à prévenir'); await sansToast();
await ouvrir('b0'); await clic('[data-anp="cabinet"]'); await ok("!$('[data-anm=\"sms\"]').disabled&&!$('[data-anm=\"mail\"]').disabled", 'sans portable : SMS cliquable'); await clic('[data-anm="pers"]'); await clic(haut('[data-ok]')); await sleep(600);
await ok(`${R('b0')}.absMoyen==='pers'&&!${R('b0')}.absMoyen2&&!AG.envois.some(e=>e.patientId===ZP[3].id)`, 'en personne seulement : aucun message'); await toast('/patient prévenu/'); await sansToast();

// 3. Patient chronique : le report s'arrête avec le créneau
await ok("AG.rdv.filter(r=>r.patientId===ZP[1].id).length>15", 'chronique : reports créés'); await ev("window.C1=AG.rdv.filter(r=>r.patientId===ZP[1].id).sort((a,b)=>a.date.localeCompare(b.date)).map(r=>r.id);AG.rdv.find(r=>r.id===C1[2]).heure='17:00';agIndex()");
ev('annulerRdv(AG.rdv.find(r=>r.id===C1[1]))'); await sleep(500); await etendue('creneau');
await ok("!$('#anReport').hidden&&$('.overlay [data-ok]').innerText.includes('Annuler '+C1.length+' ')", 'report arrêté annoncé ; la séance déplacée en fait partie'); await shot('08-chronique'); await clic(haut('[data-ok]')); await sleep(800);
await ok("chDuPatient(ZP[1].id).length===0&&!ZP[1].chronique&&AG.rdv.filter(r=>r.patientId===ZP[1].id).every(r=>r.statut==='annule')&&AG.rdv.filter(r=>r.patientId===ZP[1].id).length===C1.length", 'tous annulés et visibles, plus aucun report'); await toast('/Report automatique arrêté/');
await ev("$$('.toast button').filter(b=>b.textContent==='Annuler').pop().click()"); await sleep(800); await ok("chDuPatient(ZP[1].id).length===1&&!AG.rdv.some(r=>r.patientId===ZP[1].id&&r.statut)", '« Annuler » : report et rendez-vous revenus'); await sansToast();

// 4. Clavier
await ev("AGV.date=D.today();AGV.vue='semaine';AGV.prat=K[0];render();document.activeElement.blur()"); await sleep(300);
await touche('ArrowRight'); await ok('AGV.date===D.addDays(D.today(),7)', '→ : semaine suivante'); await touche('ArrowRight'); await touche('ArrowLeft'); await ok('AGV.date===D.addDays(D.today(),7)', '← : semaine d’avant');
await touche(' '); await ok('AGV.date===D.today()', 'Espace : cette semaine');
const FIN = "$('#agCorps').scrollHeight>$('#agCorps').clientHeight+20&&$('#agCorps').scrollTop>=$('#agCorps').scrollHeight-$('#agCorps').clientHeight-2", DEBUT = "$('#agCorps').scrollTop===0";
const avantV = await ev('AGV.date'); await touche('ArrowDown'); await ok(FIN, '↓ : fin de journée'); await touche('ArrowUp'); await ok(DEBUT, '↑ : début de journée'); await ok(`AGV.date==='${avantV}'`, '↑ ↓ : le jour ne change pas');
await ev("AGV.onglet='chroniques';render()"); await sleep(500); await touche('ArrowDown'); await ok(FIN, 'Chroniques, ↓ : fin de journée'); await touche('ArrowUp'); await ok(DEBUT, 'Chroniques, ↑ : début de journée'); await ev("AGV.onglet='agenda';render()"); await sleep(500);
await ev("AGV.vue='jour';render()"); await touche('ArrowLeft'); await ok('AGV.date===D.addDays(D.today(),-1)', '← : la veille'); await touche(' '); await ok('AGV.date===D.today()', 'Espace : aujourd’hui');
await clic('#agCherche'); await touche('ArrowRight'); await ok('AGV.date===D.today()', 'dans la recherche : rien ne bouge'); await ev('document.activeElement.blur()');
await ev("ouvrirRdv({date:LU,heure:'12:00',praticienId:K[0],patientId:ZP[4].id})"); await sleep(400); await clic('[data-manuel]'); await sleep(500);
await ok('!!AGV.selection', 'pointage en cours'); await ev('window.DP=AGV.date;document.activeElement.blur()'); await touche('ArrowRight'); await ok('!!AGV.selection&&AGV.date===D.addDays(DP,7)', 'pointage : → change de semaine'); await touche(' '); await ok('AGV.date===D.today()&&!!AGV.selection', 'pointage : Espace ramène à cette semaine'); await ev("$('[data-sel-annuler]').click()"); await sleep(300);

// 5. Clic en dehors
await ev(`AGV.date=LU;AGV.vue='semaine';render();ouvrirRdv(${R('s1')})`); await sleep(500); await clicXY(6, 400); await ok("FEN.length===0&&!$('#fenetre')", 'rien de saisi : la fenêtre se ferme, sans rester masquée');
await ev("ouvrirRdv({date:LU,heure:'12:00',praticienId:K[0]})"); await sleep(500); await clic('#rdvNote'); await taper('à garder'); await clicXY(6, 400); await sleep(300);
await ok("/Fermer sans enregistrer/.test(fenHaut().ov.innerText)", 'saisie en cours : alerte'); await shot('09-alerte'); await clic(haut('[data-c]')); await ok("FEN.length===1&&$('#rdvNote').value==='à garder'", '« Revenir » : saisie gardée');
await clicXY(6, 400); await sleep(300); await clic(haut('[data-ok]')); await ok("FEN.length===0&&!$('#fenetre')", '« Fermer sans enregistrer »');
await ouvrir('s1'); await clic('#anMotif'); await taper('Ma'); await clicXY(6, 400); await sleep(300); await ok("/Fermer sans enregistrer/.test(fenHaut().ov.innerText)", 'petite fenêtre avec un texte tapé : alerte aussi'); await clic(haut('[data-ok]')); await ok(`FEN.length===0&&agActif(${R('s1')})`, 'fermée, rien d’annulé');

// 6. Fenêtre masquée : ses rendez-vous en attente
await ev("ouvrirRdv({date:LU,heure:'12:00',praticienId:K[0],patientId:ZP[4].id})"); await sleep(500); await clic('.overlay [data-masquer]'); await sleep(400);
await ok("$$('.ag-attente').length===1&&/12:00/.test($('.ag-attente').innerText)&&/en attente/.test($('.ag-attente').innerText)&&$('.ag-attente').closest('.ag-col').dataset.date===LU", 'masquée : rendez-vous en attente sur le planning'); await shot('10-attente');
await touche('ArrowRight'); await ok("$$('.ag-attente').length===0", 'autre semaine : absent'); await touche('ArrowLeft'); await ok("$$('.ag-attente').length===1", 'retour : toujours là');
await ev("ouvrirRdv({date:LU,heure:'13:00',praticienId:K[0]})"); await sleep(500); await ok("fenVisibles().length===1&&!fenHaut().nav.patient()&&$('.overlay:not([hidden]) #rdvHeure').value==='13:00'&&fenMasquees().length===1", 'nouveau rendez-vous : une fenêtre neuve, l’autre attend toujours');
await clicXY(6, 400); await sleep(300); await ok("fenVisibles().length===0&&$$('.ag-attente').length===1", 'refermée : l’attente reste'); await clic('.ag-attente'); await ok("fenHaut()&&fenHaut().nav.patient()===ZP[4].id&&$$('.ag-attente').length===0", 'clic sur l’attente : la fenêtre revient');
await clic(haut('[data-ok]')); await sleep(900); await ok("AG.rdv.some(r=>r.patientId===ZP[4].id&&r.heure==='12:00'&&r.date===LU)&&$$('.ag-attente').length===0", 'enregistré : plus en attente'); await fermerTout(); await sansToast();

// 7. « + » : nouveau patient
await ok("$$('.ag-cherche .ag-nvpat').length===1", '« + » à côté de la recherche de l’agenda'); await clic('#agCherche'); await taper('Zorglub'); await shot('11-plus'); await clic('.ag-cherche .ag-nvpat'); await sleep(500);
await ok("/zorglub/i.test($('#ptNom').value)", 'nouvelle fiche avec le nom tapé'); await clic(haut('[data-ok]')); await sleep(800); await ok("AG.patients.some(p=>/zorglub/i.test(p.nom))&&/zorglub/i.test(fenHaut().ov.innerText)", 'créé, sa fiche s’ouvre'); await shot('12-cree'); await fermerTout();
await ev("AGV.onglet='patients';render()"); await sleep(300); await ok("!!$('.ag-cherche .ag-nvpat')", '« + » dans la liste des patients'); await ev("AGV.onglet='agenda';render()");
await ev("ouvrirRdv({date:LU,heure:'15:00',praticienId:K[0]})"); await sleep(500); await clic('#rdvCherche'); await taper('Plok'); await shot('13-rdv-plus'); await clic('.overlay .ag-nvpat'); await sleep(500); await clic(haut('[data-ok]')); await sleep(700);
await ok("fenVisibles().length===1&&/plok/i.test($('#rdvPatient').innerText)", 'depuis un rendez-vous : créé et choisi'); await fermerTout();
await ev("AGV.selection={slots:[],patientId:'',duree:30,materiels:[]};render()"); await sleep(300); await ok("!!$('#selPat').parentElement.querySelector('.ag-nvpat')", '« + » pendant le pointage'); await shot('14-pointage'); await ev('AGV.selection=null;render()');
await ev('ouvrirChronique()'); await sleep(400); await ok("!!$('#chCherche').parentElement.querySelector('.ag-nvpat')", '« + » dans la chronique'); await fermerTout();
bilan();
