// Fenêtre « Annulations » (formulaire et suivi), secrétariat en personne ou par téléphone, « Modifications du rdv », bandeau du rendez-vous annulé
import { ev, shot, ok, sleep, clic, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const R = (id) => `AG.rdv.find(r=>r.id==='${id}')`, haut = (s) => `.overlay:last-of-type ${s}`, ligne = (i, q) => `(document.querySelector('[data-asc="${q}|'+ZP[${i}].id+'"]'))`;
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];const A=S.data.settings.agenda;A.horaires={};A.creneaux=[];A.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];
window.K=agPraticiens().map(t=>t.id);window.z_env=[];api.mailSend=async(o)=>{z_env.push(o);return{ok:true}};window.z_pdf=[];api.generatePdf=async(o)=>{z_pdf.push(o);return{ok:true}};
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1,smsHeure:'23:59',smsSoir:'',tel:'0465710000'};S.data.settings.rappelsMail={actif:false,host:'smtp.x',from:'a@b.fr'};
AG.patients.forEach(p=>{p.tel='';p.tel2='';p.email='';p.sansRappel=false});window.ZP=AG.patients;ZP[0].tel='0639980001';ZP[0].email='zero@example.com';ZP[1].tel='0639980002';ZP[3].email='trois@example.com';ZP[4].tel='0639980004';
window.DM=D.addDays(D.today(),3);const vieux='2026-01-01T08:00:00.000Z';window.mk=(id,i,date,heure,k=0,x={})=>({id,praticienId:K[k],patientId:ZP[i].id,type:'',date,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:vieux,creePar:'Secrétariat',maj:vieux,...x});
AG.rdv.push(mk('r0',0,DM,'09:00'),mk('r1',1,DM,'10:00'),mk('r2',2,DM,'11:00'),mk('r3',3,DM,'12:00'),mk('s0',0,D.addDays(DM,1),'09:00',1),mk('s1',1,D.addDays(DM,1),'10:00',1),mk('s4',4,D.addDays(DM,1),'11:00',1),mk('s2',2,D.addDays(DM,1),'14:00',1));
JM.delai=300;agIndex();await persist();await agEnregistrer();AGV.date=DM;AGV.vue='cabinet';go('agenda')})()`); await sleep(1200);

// 1. Une seule fenêtre : annuler, puis le suivi au même endroit
await ev('ouvrirAbsenceImprevue({praticienId:K[0],date:DM})'); await sleep(500);
await ok("fenHaut().ov.querySelector('header h2').textContent==='Annulations'&&!$('#aiForm').hidden&&$('#asCorps').hidden", 'fenêtre « Annulations », formulaire');
await ev(`(()=>{for(const i of [0,1,3]){const s=$('[data-aic="'+ZP[i].id+'"]');s.value='appel';s.dispatchEvent(new Event('change'))}})()`);
await clic(haut('footer [data-ok]')); await sleep(300); await clic(haut('footer [data-ok]')); await sleep(900); await shot('01-suivi');
await ok("FEN.length===1&&$('#aiForm').hidden&&!$('#asCorps').hidden&&$$('[data-lp]').length===4&&aiAAppeler()===4", 'suivi dans la même fenêtre, 4 patients à prévenir'); await sansDebord('suivi : rien ne dépasse');
await ok("['sms','mail','pers','tel','sans'].every(k=>new Set([$('[data-asenv=\"'+k+'\"]'),...$$('[data-asc^=\"'+k+'|\"]')].map(b=>{const r=b.getBoundingClientRect();return Math.round(r.x+r.width/2)})).size===1)", 'boutons alignés en colonnes, ceux du haut compris');
await ok(`${ligne(0, 'sms')}.disabled===false&&!${ligne(1, 'mail')}.disabled&&!${ligne(2, 'sms')}.disabled&&/saisir/.test(${ligne(3, 'sms')}.title)`, 'contact manquant : cliquable, à saisir');

// 2. Une ligne : SMS, puis e-mail en plus, pastilles
await clic(ligne(0, 'sms')); await sleep(400);
await ok(`AG.envois.length===1&&pvMoyens(${R('r0')}).map(x=>x.canal+x.etat).join()==='smsatt'`, 'SMS confié : en attente');
await clic(ligne(0, 'sms')); await ok('AG.envois.length===1', 'deuxième clic : pas de doublon');
await clic(ligne(0, 'mail')); await sleep(700); await ok(`z_env.length===1&&pvMoyens(${R('r0')}).map(x=>x.canal+x.etat).join()==='smsatt,mailenv'`, 'e-mail en plus : le SMS en attente est gardé');
await ev("rpMarquer([AG.envois.find(e=>e.type==='sms').id],'sms')"); await sleep(3400); await ok(`${ligne(0, 'sans')}.disabled&&!!${ligne(0, 'sms')}.closest('tr').querySelector('.pv-ico circle[fill="#f5c400"]')`, 'envoyé : pastille jaune, corbeille grisée');

// 3. Secrétariat et corbeille, annulables d'un nouveau clic
await clic(ligne(1, 'pers')); await sleep(400); await ok(`${R('r1')}.absMoyen==='pers'&&${ligne(1, 'pers')}.classList.contains('on')&&aiAAppeler()===2`, 'prévenu en personne');
await clic(ligne(1, 'pers')); await sleep(400); await ok(`!${R('r1')}.absPrevenu&&!${R('r1')}.absMoyen&&aiAAppeler()===3`, 'nouveau clic : à nouveau pas prévenu');
await clic(ligne(1, 'sans')); await sleep(400); await ok(`!!${R('r1')}.absSans&&${R('r1')}.statut==='annule'&&aiAAppeler()===2`, 'ne pas prévenir : le rendez-vous reste annulé, dans l’historique');
await clic(ligne(1, 'sans')); await sleep(400); await ok(`!${R('r1')}.absSans&&aiAAppeler()===3`, 'ne pas prévenir : annulable');

// 4. Patients cochés
await clic('[data-asenv="tel"]'); await ok('aiAAppeler()===3', 'rien de coché : rien ne change');
for (const i of [2, 3]) await clic(`(document.querySelector('[data-lp="'+ZP[${i}].id+'"]'))`);
await clic('[data-asenv="tel"]'); await sleep(400); await ok(`${R('r2')}.absMoyen==='tel'&&${R('r3')}.absMoyen==='tel'&&aiAAppeler()===1`, 'cochés : prévenus par téléphone'); await shot('02-coches');
await ev("[...document.querySelectorAll('.toast button')].filter(b=>/Annuler/.test(b.innerText)).pop().click()"); await sleep(500); await ok('aiAAppeler()===3', '« Annuler » remet les deux');
await clic('[data-asimp]'); await sleep(400); await ok('z_pdf.length===1', 'liste imprimée');
await ok("!$('#aiOps')&&!$('[data-aiop]')&&!/Récentes/.test($('.modal').innerText)", 'suivi : plus d’annulations récentes en haut'); await fermerTout(); await ev("ouvrirAbsenceImprevue()"); await sleep(400); await ok("!$('#aiForm').hidden&&!/Récentes/.test($('.modal').innerText)&&$('.modal .body').firstElementChild.offsetParent===null", 'nouvelle annulation : le formulaire directement'); await shot('02b-annulation'); await fermerTout();

// 5. À prévenir : secrétariat à la place de « Traité »
await ev("ouvrirRappels()"); await sleep(700); await clic('[data-rpc="tel"]');
await ok("/Secrétariat/.test($('[data-rpc=\"tel\"]').textContent)&&!$('[data-rpa^=\"traite\"]')&&$$('[data-rpa^=\"pers|\"]').length===$$('.rp-prev tbody tr.rp-l').length", 'catégorie « Secrétariat », deux icônes par ligne'); await shot('03-secretariat'); await sansDebord('à prévenir : rien ne dépasse');
await clic(`(document.querySelector('[data-rpa="pers|tel|${await ev(`${R('r2')}.annulationId`)}|'+ZP[2].id+'"]'))`); await sleep(500); await ok(`${R('r2')}.absMoyen==='pers'&&hiLignes(${R('r2')}).some(x=>x.titre==='Prévenu de l’annulation'&&x.detail==='en personne')`, 'prévenu en personne, noté dans les modifications'); await fermerTout();

// 6. Bandeau du rendez-vous annulé : envoi au clic, sans fermer la fiche
await ev(`ouvrirRdv(${R('r1')})`); await sleep(500); await ok("/Patient pas prévenu/.test($('#rdvAnnulDit').textContent)&&$$('[data-pva]').length===4&&!$('[data-pva=\"mail\"]').disabled", 'bandeau : pas prévenu, icônes'); await shot('04-bandeau');
const n0 = await ev('AG.envois.length'); await clic('[data-pva="sms"]'); await sleep(600);
await ok(`AG.envois.length===${n0}+1&&FEN.length>=1&&!$('[data-pva]')&&/SMS en attente/.test($('#rdvAnnulDit').textContent)`, 'SMS parti au clic, bandeau à jour'); await fermerTout();
await ev(`ouvrirRdv(${R('r3')})`); await sleep(500); await clic('[data-pva="pers"]'); await sleep(500); await ok(`${R('r3')}.absMoyen==='pers'&&/en personne/.test($('#rdvAnnulDit').textContent)`, 'bandeau : prévenu en personne'); await fermerTout();
await ev(`(async()=>{agMarquerAnnules([${R('s0')}],'patient');await agEnregistrer();ouvrirRdv(${R('s0')})})()`); await sleep(700);
await ok("!/pas prévenu/.test($('#rdvAnnulDit').textContent)&&$$('[data-pva]').length===4", 'annulé par le patient : rien n’est réclamé'); await clic('[data-pva="sms"]'); await sleep(500);
await ok(`(()=>{const e=AG.envois[AG.envois.length-1];return e.genre==='annulation'&&e.pourRdv==='s0'&&pvPrevenu(${R('s0')})})()`, 'annulé par le patient : message quand même possible'); await fermerTout();

// 7. Modifications du rdv : prévenir du dernier changement
await ev(`deplacerRdv(${R('s1')},{date:D.addDays(DM,1),heure:'16:00',praticienId:K[1]})`); await sleep(500); await ev(`ouvrirRdv(${R('s1')},{onglet:'histo'})`); await sleep(500);
await ok("$('[data-rg-cat=\"histo\"] h4').textContent==='Modifications du rdv'&&/déplacé/.test($('#rdvDernier').textContent)&&$$('[data-pvd]').length===4", 'dernier changement : déplacé'); await shot('05-modifications'); await sansDebord('modifications : rien ne dépasse');
await clic('[data-pvd="sms"]'); await sleep(500); await ok("$('#msGenre').value==='deplacement'", 'message de déplacement proposé'); await clic(haut('footer [data-c]')); await sleep(300);
await clic('[data-pvd="tel"]'); await sleep(500); await ok(`${R('s1')}.depPrevenu.moyen==='tel'&&$('[data-pvd="tel"]').classList.contains('on')&&/Prévenu du déplacement/.test($('#rdvHisto').textContent)`, 'prévenu par téléphone, noté');
await clic('[data-pvd="tel"]'); await sleep(500); await ok(`!${R('s1')}.depPrevenu`, 'nouveau clic : effacé'); await fermerTout();
await ev(`ouvrirRdv(${R('s4')},{onglet:'histo'})`); await sleep(500); await ok("/ajouté/.test($('#rdvDernier').textContent)", 'dernier changement : ajouté'); await clic('[data-pvd="sms"]'); await sleep(500); await ok("$('#msGenre').value==='ce'", 'message « Ce rendez-vous »'); await fermerTout();

// 8. Sombre
await ev("document.body.classList.add('sombre')"); await ev(`ouvrirSuiviAbsence(${R('r0')}.annulationId)`); await sleep(400); await shot('06-sombre'); await sansDebord('sombre : rien ne dépasse');
bilan();
