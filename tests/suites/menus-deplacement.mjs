// Menus au clic droit (numéros, fiche, liste, sous-menus), rendez-vous répété déplacé sur plusieurs semaines, message unique
import { ev, shot, ok, sleep, clic, clicXY, touche, mettre, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const R = (id) => `AG.rdv.find(r=>r.id==='${id}')`, haut = (s) => `.overlay:last-of-type ${s}`;
const entrees = "$$('.menu-tel > [data-mr] b').map(b=>b.textContent).join()", menu = async (id) => { await ev("$$('.menu-tel').forEach(x=>x.remove())"); await ev(`menuRdv({clientX:500,clientY:120},${R(id)})`); await sleep(200); };
const horaires = (i) => `AG.rdv.filter(r=>r.patientId===ZP[${i}].id&&agActif(r)).map(r=>D.parse(r.date).getDay()+' '+r.heure).sort().join()`;
const deplacer = async (id, c) => { await ev("$$('.toast').forEach(t=>t.remove())"); await ev(`void deplacerRdv(${R(id)},${c})`); await sleep(450); };
const annuler = async () => { await ev("$$('.toast button').filter(b=>b.textContent==='Annuler').pop().click()"); await sleep(600); };
// LU : lundi dans deux semaines ; patient 0 : quatre lundis à 9 h ; patient 1 : une chronique ; patient 2 : un seul rendez-vous, annulé
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];AG.supprimes={};const A=S.data.settings.agenda;A.horaires={};A.creneaux=[];A.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];
window.K=agPraticiens().map(t=>t.id);api.mailSend=async()=>({ok:true});
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1,smsHeure:'23:59',smsSoir:'',tel:'0465710000'};delete S.data.settings.rappels.depPrevenir;S.data.settings.rappelsMail={actif:false,host:'smtp.x',from:'a@b.fr'};
AG.patients.forEach(p=>{p.tel='';p.tel2='';p.email='';p.sansRappel=false;p.chronique=false});window.ZP=AG.patients;ZP[0].tel='0639980001';ZP[0].tel2='0465710009';ZP[0].email='zero@example.com';ZP[1].tel='0639980002';ZP[2].tel='0639980003';
window.LU=D.addDays(chLundi(D.today()),14);const vieux='2026-01-01T08:00:00.000Z';window.mk=(id,i,date,heure,k=0,x={})=>({id,praticienId:K[k],patientId:ZP[i].id,type:'',date,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:vieux,creePar:'Secrétariat',maj:vieux,...x});
for(let i=0;i<4;i++)AG.rdv.push(mk('a'+i,0,D.addDays(LU,7*i),'09:00'));AG.rdv.push(mk('n1',2,LU,'11:00',0,{statut:'annule',annulePar:'patient',annuleLe:agNow()}),mk('v1',0,D.addDays(D.today(),-7),'09:00'));
JM.delai=300;agIndex();await persist();await agEnregistrer();AGV.date=LU;AGV.vue='cabinet';go('agenda')})()`); await sleep(1200);

// 1. Menu d'un rendez-vous
await menu('a0'); await shot('01-menu');
await ok("(()=>{const n=$('.menu-tel').firstElementChild;return n.className==='menu-tel-num'&&n.querySelectorAll('b').length===2&&parseFloat(getComputedStyle(n.querySelector('b')).fontSize)>=20})()", 'les deux numéros tout en haut, en grand');
await ok(`(()=>{const t=${entrees};return /Fiche du patient,Liste des rdv,Envoyer un message…,Imprimer…/.test(t)&&/Déplacer…/.test(t)&&!/Appeler|Copier|Rappel|planning/.test(t)||t})()`, 'entrées : fiche, liste, message, déplacer ; ni « Appeler » ni « Copier »');
await ok("$$('.menu-tel .mr-sous').length===4", 'quatre entrées marquées comme sous-menus');
await clic('.menu-rdv [data-mr="rappel"]'); await sleep(200); await shot('02-message');
await ok(`${entrees}==='SMS,E-mail,SMS et e-mail,SMS à compléter…,Envoyer ses prochains rendez-vous…'||${entrees}`, 'sous-menu « Envoyer un message »');
await clic('.menu-rappel [data-mr="libre"]'); await sleep(400); await ok("$('#msGenre').value==='libre'&&$('#msMail').hidden", 'SMS à compléter'); await fermerTout();
await menu('a0'); await clic('.menu-rdv [data-mr="depl"]'); await sleep(200); await shot('03-deplacer'); await ok(`${entrees}==='Choisir sur le planning,Trouver un créneau'||${entrees}`, 'sous-menu « Déplacer »');
await clic('.menu-deplacer [data-mr="planning"]'); await sleep(400); await ok("AGX.deplacer&&AGX.deplacer.id==='a0'", 'choisir sur le planning'); await ev('agDeplacerFin()');
await menu('a0'); await clic('.menu-rdv [data-mr="fiche"]'); await sleep(500); await shot('04-fiche'); await ok("$('#ptTel').offsetParent!==null", 'fiche du patient : ouverte sur ses coordonnées'); await fermerTout();
await menu('a0'); await clic('.menu-rdv [data-mr="rdvs"]'); await sleep(500); await shot('05-liste'); await ok("(()=>{const e=$('#ptTel');return(!e||e.offsetParent===null)&&!!fenHaut()})()", 'liste des rdv : autre onglet'); await fermerTout();
await menu('v1'); await clic('.menu-rdv [data-mr="rappel"]'); await sleep(200); await ok("$$('.menu-rappel [data-mr]').map(b=>b.disabled).join()==='true,true,true,false,false'", 'rendez-vous passé : rappels grisés, le reste possible');
await menu('n1'); await shot('06-annule'); await ok(`(()=>{const t=${entrees};return $$('.menu-tel-num b').length===1&&/Fiche du patient,Liste des rdv/.test(t)&&!/Appeler/.test(t)||t})()`, 'rendez-vous annulé : numéro, fiche, liste'); await ev("$$('.menu-tel').forEach(x=>x.remove())");
await ev(`menuAvenir({clientX:500,clientY:120,preventDefault(){}},${R('a0')},()=>{})`); await sleep(200); await shot('07-avenir'); await ok(`${entrees}==='Ouvrir,Fiche du patient,Liste des rdv,Envoyer un message…,Imprimer…,Déplacer…,Modifications du rdv,Annuler le rendez-vous…'&&$$('.menu-tel-num b').length===2||${entrees}`, 'menu des listes'); await ev("$$('.menu-tel').forEach(x=>x.remove())");

// 2. Rendez-vous répété : la fenêtre
const ME = "{date:D.addDays(LU,9),heure:'15:00',praticienId:K[0]}", QUATRE = '1 09:00,1 09:00,1 09:00,1 09:00';
await ev(`AG.rdv=AG.rdv.filter(r=>r.id!=='v1');agIndex()`);
await deplacer('a1', ME); await shot('08-choix');
await ok("(()=>{const l=$$('[data-ds]');return l.map(x=>x.dataset.ds).join()==='a0,a1,a2,a3'&&l.filter(x=>x.checked).map(x=>x.dataset.ds).join()==='a1'})()", 'liste chronologique, le rendez-vous choisi coché'); await sansDebord('fenêtre : rien ne dépasse');
await ok("[...document.querySelectorAll('.overlay:last-of-type footer button')].map(b=>b.innerText.trim()).join()==='Annuler,Déplacer les rdv choisis'", 'deux boutons');
await clic(haut('[data-c]')); await sleep(400); await ok(`${horaires(0)}==='${QUATRE}'||${horaires(0)}`, '« Annuler » : rien ne bouge');
await deplacer('a1', ME); await touche('Escape'); await ok(`!fenHaut()&&${horaires(0)}==='${QUATRE}'`, 'Échap : rien ne bouge');
await deplacer('a1', ME); await clic(haut('header [data-x]')); await sleep(300); await ok(`!fenHaut()&&${horaires(0)}==='${QUATRE}'`, 'croix : rien ne bouge');
await deplacer('a1', ME); await clicXY(6, 6); await sleep(400); await ok(`${R('a1')}.date===D.addDays(LU,9)&&${horaires(0)}==='1 09:00,1 09:00,1 09:00,3 15:00'||${horaires(0)}`, 'clic en dehors : seulement le rendez-vous choisi');
await annuler(); await ok(`${horaires(0)}==='${QUATRE}'||${horaires(0)}`, 'annulé depuis la notification');
await deplacer('a1', "{date:D.addDays(LU,35),heure:'09:00',praticienId:K[0]}"); await ok("!fenHaut()", 'autre semaine, même jour et même heure : pas de question'); await annuler();

// 3. Plusieurs semaines, conflit signalé, un seul message
await ev(`(async()=>{AG.rdv.push(mk('x1',2,D.addDays(LU,16),'15:00'));${R('a2')}.rappelSms=agNow();agIndex();await agEnregistrer()})()`);
await deplacer('a1', ME); await shot('09-conflit'); await ok("$$('.ds-pb').length===1&&/créneau pris/.test($('.ds-pb').textContent)&&!$('[data-ds=a2]').disabled||$$('.ds-pb').map(x=>x.textContent).join('|')", 'conflit signalé, sans bloquer');
await clic('[data-ds="a2"]'); await clic('[data-ds="a3"]'); await clic(haut('[data-ok]')); await sleep(600); await shot('10-deplaces');
await ok(`[1,2,3].every(i=>AG.rdv.find(r=>r.id==='a'+i).date===D.addDays(LU,7*i+2))&&${horaires(0)}==='1 09:00,3 15:00,3 15:00,3 15:00'||${horaires(0)}`, 'trois semaines déplacées, chacune dans la sienne');
await ok(`!${R('a2')}.rappelSms`, 'rappel remis à zéro'); await ok("$$('.toast button').map(b=>b.textContent).join()==='Prévenir le patient…,Annuler'", 'proposé : prévenir le patient');
await ev("$$('.toast button').find(b=>/Prévenir/.test(b.textContent)).click()"); await sleep(500); await shot('11-prevenir');
await ok("$('#msGenre').value==='deplaces'&&/\\(3\\)/.test($('#msGenre').selectedOptions[0].textContent)&&/déplacés/.test($('#msTxtSms').value)&&($('#msTxtSms').value.match(/à 15 h/g)||[]).length===3||$('#msTxtSms').value", 'un message, les trois rendez-vous');
await clic(haut('[data-ok]')); await sleep(600); await ok("AG.envois.length===1&&AG.envois[0].rdvs.length===3&&['a1','a2','a3'].every(i=>pvMoyens(AG.rdv.find(r=>r.id===i)).length===1)&&!pvMoyens(AG.rdv.find(r=>r.id==='a0')).length", 'les trois rendez-vous sont notés prévenus');
await fermerTout(); await deplacer('a1', "{date:D.addDays(LU,10),heure:'16:00',praticienId:K[0]}"); await clic('#dsTout'); await clic(haut('[data-ok]')); await sleep(600); await ok(`${horaires(0)}==='1 09:00,4 16:00,4 16:00,4 16:00'||${horaires(0)}`, '« Tout cocher »');
await annuler(); await ok(`${horaires(0)}==='1 09:00,3 15:00,3 15:00,3 15:00'&&!hiLignes(${R('a1')}).some(x=>/16:00/.test(x.detail))||${horaires(0)}`, '« Annuler » : tout est remis, sans trace');
// Automatique
await ev("(()=>{S.data.settings.rappels.depPrevenir='auto';ZP[0].email='';AG.envois=[]})()"); await deplacer('a1', "{date:D.addDays(LU,10),heure:'17:00',praticienId:K[0]}"); await clic('#dsTout'); await clic(haut('[data-ok]')); await sleep(600);
await ok("AG.envois.length===1&&AG.envois[0].rdvs.length===3&&(AG.envois[0].texte.match(/à 17 h/g)||[]).length===3||JSON.stringify(AG.envois)", 'automatique : un seul message'); await annuler(); await ok("AG.envois.length===0", 'annulé : message pas encore parti retiré'); await ev("delete S.data.settings.rappels.depPrevenir");
// « Ce rendez-vous »
await ev(`ouvrirMessage(ZP[0],{canal:'sms',genre:'ce',rdv:${R('a0')}})`); await sleep(400); await shot('12-ce'); await ok("$('#msGenre').value==='ce'&&($('#msTxtSms').value.match(/^- /gm)||[]).length===1&&/votre rendez-vous/.test($('#msTxtSms').value)||$('#msTxtSms').value", '« Ce rendez-vous » : lui seul'); await clic(haut('[data-ok]')); await sleep(500);
await ok(`AG.envois[0].rdvs.join()==='a0|'+LU+'09:00'&&pvMoyens(${R('a0')}).length===1`, 'envoi lié à ce rendez-vous'); await fermerTout();

// 4. Chronique : le report suit quand tous les suivants sont cochés
await ev("(async()=>{chCreer({patientId:ZP[1].id,praticienId:K[1],jour:1,heure:'10:00',duree:30,materiels:[],motif:'',note:'',domicile:false,debut:LU});await agEnregistrer();window.CR=AG.rdv.filter(r=>r.patientId===ZP[1].id).sort((a,b)=>a.date.localeCompare(b.date)).map(r=>r.id);window.NB=CR.length;window.NS=Object.keys(chGen(chListe()[0].id).sautes).length;window.zNeufs=()=>AG.rdv.filter(r=>r.patientId===ZP[1].id&&!CR.includes(r.id)).length;return 1})()");
const C = (i) => `AG.rdv.find(r=>r.id===CR[${i}])`, siens = 'AG.rdv.filter(r=>r.patientId===ZP[1].id)', uneParSemaine = `new Set(${siens}.map(r=>chLundi(r.date))).size===${siens}.length`;
await ev(`(async()=>{Object.assign(${C(6)},{statut:'annule',annulePar:'patient',annuleLe:agNow()});AG.supprimes[CR[8]]=agNow();AG.rdv=AG.rdv.filter(r=>r.id!==CR[8]);agIndex();await agEnregistrer()})()`);
const versJeudi = async () => { await ev("$$('.toast').forEach(t=>t.remove())"); await ev(`void deplacerRdv(${C(3)},{date:D.addDays(${C(3)}.date,3),heure:'14:00',praticienId:K[1]})`); await sleep(500); };
await versJeudi(); await clic(`[data-ds="${await ev('CR[4]')}"]`); await clic(haut('[data-ok]')); await sleep(600); await ok(`chListe().length===1&&${siens}.filter(r=>r.heure==='14:00').length===2`, 'une partie des suivants : la chronique ne change pas'); await annuler();
await versJeudi(); await ev("$$('[data-ds]:not(:disabled)').forEach(c=>{if(CR.indexOf(c.dataset.ds)>3)c.click()})"); await shot('13-chronique'); await clic(haut('[data-ok]')); await sleep(700); await shot('14-suivie');
await ok("(()=>{const l=chListe();return l.length===2&&l.some(c=>c.jour===4&&c.heure==='14:00'&&!c.fin)&&l.some(c=>c.jour===1&&!!c.fin)||JSON.stringify(l)})()", 'tous les suivants : la chronique passe au jeudi');
await ok(`${siens}.length===NB-1+zNeufs()&&zNeufs()<=NS&&${uneParSemaine}&&CR.every((id,i)=>i===8||AG.rdv.some(r=>r.id===id))||${siens}.length+'/'+NB`, 'aucun rendez-vous perdu, refait ou en double');
await ok(`${siens}.filter(r=>r.heure==='14:00').length===NB-5+zNeufs()&&${C(6)}.statut==='annule'`, 'précédents intacts, l’annulé le reste, le supprimé ne revient pas ; un lundi férié peut devenir un jeudi');
await ev('chProlonger()'); await ok(`${uneParSemaine}&&CR.every((id,i)=>i===8||AG.rdv.some(r=>r.id===id))`, 'prolongation suivante : ni perte ni doublon');
await annuler(); await ok(`chListe().length===1&&!chListe()[0].fin&&${siens}.every(r=>r.heure==='10:00')&&${siens}.length===NB-1||${siens}.length+'/'+NB`, '« Annuler » : chronique et rendez-vous remis');

// 5. Depuis la fiche du rendez-vous : une seule question
await ev(`ouvrirRdv(${R('a1')})`); await sleep(500); await mettre('#rdvHeure', '16:30'); await clic(haut('footer [data-ok]')); await sleep(500); await shot('15-fiche'); await ok("$$('[data-ds]').length===3", 'fiche enregistrée : même fenêtre');
await clic(haut('[data-c]')); await sleep(300); await ok(`!!$('#rdvHeure')&&$('#rdvHeure').value==='16:30'&&${R('a1')}.heure==='15:00'`, 'annuler : la fiche reste ouverte, rien n’est enregistré');
await clic(haut('footer [data-ok]')); await sleep(500); await clic('#dsTout'); await clic(haut('[data-ok]')); await sleep(700); await ok(`!fenHaut()&&${horaires(0)}==='1 09:00,3 16:30,3 16:30,3 16:30'||${horaires(0)}`, 'fiche : les trois semaines');
bilan();
