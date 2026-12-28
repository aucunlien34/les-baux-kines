// « Imprimer… » dans le menu principal ; numéro ou e-mail manquant : demandé au clic, enregistré dans la fiche, puis envoi normal
import { ev, send, shot, ok, sleep, clic, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const R = (id) => `AG.rdv.find(r=>r.id==='${id}')`, haut = (s) => `.overlay:last-of-type ${s}`, P = (i) => `agPatient(ZID[${i}])`;
const entrees = "$$('.menu-tel [data-mr] b').map(b=>b.textContent).join()", ote = () => ev("$$('.toast,.menu-tel').forEach(t=>t.remove())");
const mettre = (s, v) => ev(`(()=>{const i=document.querySelector('${haut(s)}');i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
const entree = async () => { for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }); };
const menu = async (id, sous) => { await ote(); await ev(`menuRdv({clientX:500,clientY:150},${R(id)})`); await sleep(200); if (sous) { await clic('.menu-rdv [data-mr="rappel"]'); await sleep(200); await clic(`.menu-rappel [data-mr="${sous}"]`); await sleep(400); } };
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];const A=S.data.settings.agenda;A.horaires={};A.creneaux=[];A.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];
window.K=agPraticiens().map(t=>t.id);window.z_env=[];api.mailSend=async(o)=>{z_env.push(o);return{ok:true}};window.z_pdf=[];api.generatePdf=async(o)=>{z_pdf.push(o);return{ok:true}};
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:3,smsHeure:'23:59',smsSoir:'',tel:'0465710000',depPrevenir:'propose'};S.data.settings.rappelsMail={actif:false,host:'smtp.x',from:'a@b.fr'};
AG.patients.forEach(p=>{p.tel='';p.tel2='';p.email='';p.note='';p.sansRappel=false;p.chronique=false});window.ZID=AG.patients.slice(0,12).map(p=>p.id);
agPatient(ZID[1]).tel='0465710001';agPatient(ZID[2]).tel='0465710002';agPatient(ZID[2]).tel2='0465710003';agPatient(ZID[2]).note='Étage 2';
window.J=D.addDays(D.today(),9);const vieux='2026-01-01T08:00:00.000Z';window.mk=(id,i,date,heure,k=0,x={})=>({id,praticienId:K[k],patientId:ZID[i],type:'',date,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:vieux,creePar:'Secrétariat',maj:vieux,...x});
for(let i=0;i<11;i++)AG.rdv.push(mk('r'+i,i,J,String(8+i).padStart(2,'0')+':00'));AG.rdv.push(mk('v1',0,D.addDays(D.today(),-7),'09:00'));
JM.delai=300;agIndex();await persist();await agEnregistrer();AGV.date=J;AGV.vue='cabinet';go('agenda')})()`); await sleep(1200);

// 1. Menus
await menu('r0'); await shot('01-menu'); await ok(`/Envoyer un message…,Imprimer…,.*Déplacer…/.test(${entrees})||${entrees}`, '« Imprimer… » dans le menu principal');
await clic('.menu-rdv [data-mr="imprimer"]'); await sleep(400); await ok("$('[name=ipQuoi]:checked').value==='nouveaux'&&/Ce rendez-vous/.test(fenHaut().ov.innerText)", 'Imprimer : ce rendez-vous proposé'); await fermerTout();
await ote(); await ev(`menuAvenir({clientX:500,clientY:120,preventDefault(){}},${R('r0')},()=>{})`); await sleep(200); await ok(`/Envoyer un message…,Imprimer…,Déplacer…/.test(${entrees})||${entrees}`, 'aussi dans les listes');
await menu('v1'); await ok("$('.menu-rdv [data-mr=\"imprimer\"]').disabled", 'rendez-vous passé : Imprimer grisé');
await menu('r0'); await clic('.menu-rdv [data-mr="rappel"]'); await sleep(200); await shot('02-sous-menu'); await ok(`${entrees}==='SMS,E-mail,SMS et e-mail,SMS à compléter…,Envoyer ses prochains rendez-vous…'&&$$('.menu-rappel [data-mr]').every(b=>!b.disabled)||${entrees}`, 'sous-menu sans Imprimer, tout cliquable sans contact');

// 2. SMS sans aucun numéro
await clic('.menu-rappel [data-mr="sms"]'); await sleep(400); await shot('03-saisie');
await ok("/Aucun numéro enregistré, saisir le numéro/.test(fenHaut().ov.innerText)&&!$('#ctMail')&&fenHaut().ov.querySelector('[data-ok]').innerText.trim()==='Enregistrer et envoyer'&&document.activeElement.id==='ctTel'", 'fenêtre : numéro demandé, curseur prêt'); await sansDebord('saisie : rien ne dépasse');
await clic(haut('[data-ok]')); await sleep(200); await ok("!!$('#ctTel')", 'vide : refusé'); await mettre('#ctTel', '04 65 71 00 09'); await clic(haut('[data-ok]')); await sleep(200); await ok(`!!$('#ctTel')&&${P(0)}.tel===''`, 'numéro fixe : refusé, rien d’enregistré');
await clic(haut('[data-c]')); await sleep(300); await ok(`!fenHaut()&&${P(0)}.tel===''&&AG.envois.length===0`, 'Annuler : rien');
await menu('r0', 'sms'); await mettre('#ctTel', '06.39.98.00.10'); await entree(); await sleep(700); await shot('04-envoi');
await ok(`rpMobileNum(${P(0)}.tel)==='0639980010'&&!$('#ctTel')&&$('#msGenre').value==='rappel'&&/06 ?39 ?98 ?00 ?10/.test($('#msSms').innerText)`, 'Entrée : numéro enregistré, puis envoi ouvert');
await clic(haut('[data-ok]')); await sleep(600); await ok("AG.envois.length===1&&AG.envois[0].type==='sms'&&!fenHaut()", 'SMS confié au téléphone');

// 3. E-mail, les deux, numéro fixe déjà là, deux cases prises
await menu('r0', 'mail'); await ok("/Aucun e-mail enregistré, saisir l’e-mail/.test(fenHaut().ov.innerText)&&!$('#ctTel')", 'e-mail demandé'); await mettre('#ctMail', 'zero@'); await clic(haut('[data-ok]')); await sleep(200); await ok("!!$('#ctMail')", 'adresse incomplète : refusée');
await mettre('#ctMail', 'zero@example.com'); await clic(haut('[data-ok]')); await sleep(600); await ok(`${P(0)}.email==='zero@example.com'&&!$('#msMail').hidden&&$('#msSms').hidden`, 'e-mail enregistré, envoi ouvert'); await fermerTout();
await menu('r1', 'deux'); await shot('05-deux'); await ok("!!$('#ctTel')&&!!$('#ctMail')&&/Aucun portable enregistré/.test(fenHaut().ov.innerText)&&/04 ?65 ?71 ?00 ?01/.test(fenHaut().ov.innerText)", 'SMS et e-mail : les deux champs, le fixe rappelé');
await mettre('#ctTel', '0639980011'); await mettre('#ctMail', 'un@example.com'); await clic(haut('[data-ok]')); await sleep(600); await ok(`${P(1)}.tel==='0465710001'&&rpMobileNum(${P(1)}.tel2)==='0639980011'&&$('[data-mc="deux"]').classList.contains('on')`, 'le fixe est gardé, le portable à côté'); await fermerTout();
await menu('r2', 'libre'); await mettre('#ctTel', '0639980012'); await clic(haut('[data-ok]')); await sleep(600); await ok(`${P(2)}.tel==='0465710002'&&rpMobileNum(${P(2)}.tel2)==='0639980012'&&/Étage 2/.test(${P(2)}.note)&&/Autre téléphone : 04 ?65 ?71 ?00 ?03/.test(${P(2)}.note)`, 'deux fixes : aucun numéro perdu'); await fermerTout();
await menu('r3', 'liste'); await ok("!!$('#ctTel')&&!!$('#ctMail')", 'ses prochains rendez-vous : l’un ou l’autre'); await mettre('#ctMail', 'trois@example.com'); await clic(haut('[data-ok]')); await sleep(600); await ok(`!!$('#evCanal')&&$('#evCanal').value==='cabinetMail'&&${P(3)}.tel===''`, 'un seul suffit');
await ev("(()=>{const s=$('#evCanal');s.value='cabinetSms';s.dispatchEvent(new Event('change'))})()"); await sleep(400); await mettre('#ctTel', '0639980013'); await clic(haut('[data-ok]')); await sleep(600); await ok("FEN.length===1&&$('#evCanal').value==='cabinetSms'&&/0639980013/.test($('#evCanal').selectedOptions[0].textContent)", 'autre moyen choisi dans la fenêtre d’envoi'); await fermerTout();

// 4. Changer de moyen dans le message : le texte écrit est gardé
await ev(`ouvrirMessage(${P(0)},{canal:'sms'})`); await sleep(300); await fermerTout(); await ev(`${P(3)}.tel='';ouvrirMessage(${P(3)},{canal:'mail',genre:'libre'})`); await sleep(300); await mettre('#msTxtMail', 'Texte gardé'); await clic('[data-mc="sms"]'); await sleep(300); await mettre('#ctTel', '0639980014'); await clic(haut('[data-ok]')); await sleep(600);
await ok("FEN.length===1&&$('[data-mc=\"sms\"]').classList.contains('on')&&!$('#msSms').hidden", 'SMS choisi'); await clic('[data-mc="mail"]'); await ok("$('#msTxtMail').value==='Texte gardé'", 'texte de l’e-mail gardé'); await fermerTout();

// 5. Fiche du rendez-vous et fiche du patient : à jour, sans rien effacer ensuite
await ev(`ouvrirRdv(${R('r4')},{onglet:'actions'})`); await sleep(500); await ok("$$('[data-ecrire]').every(b=>!b.disabled)", 'fiche du rendez-vous : boutons cliquables'); await clic('[data-ecrire="sms"]'); await sleep(400); await mettre('#ctTel', '0639980020'); await clic(haut('[data-ok]')); await sleep(700); await ok("$('#msGenre').value==='libre'", 'envoi ouvert'); await clic(haut('[data-c]')); await sleep(600);
await ok("FEN.length===1&&rpMobileNum($('#rdvFiche #ptTel').value)==='0639980020'", 'coordonnées à jour derrière'); await shot('06-fiche-rdv'); await clic(haut('[data-ok]')); await sleep(600); await ok(`rpMobileNum(${P(4)}.tel)==='0639980020'`, 'Enregistrer : numéro toujours là'); await fermerTout();
await ev(`ouvrirPatient(${P(5)})`); await sleep(500); await clic('#ptListe [data-lrenv="sms"]'); await sleep(400); await mettre('#ctTel', '0639980021'); await clic(haut('[data-ok]')); await sleep(700); await ok("!!$('#evCanal')", 'fiche patient : envoi ouvert'); await clic(haut('[data-c]')); await sleep(700);
await ok("FEN.length===1&&rpMobileNum($('#ptTel').value)==='0639980021'", 'fiche patient à jour derrière'); await clic(haut('[data-ok]')); await sleep(600); await ok(`rpMobileNum(${P(5)}.tel)==='0639980021'`, 'enregistrée : numéro toujours là'); await fermerTout();

await bilan();
