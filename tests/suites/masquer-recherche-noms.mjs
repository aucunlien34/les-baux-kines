// Masquer un rendez-vous annulé ; dates et heures jusqu'à zéro ; recherche en tapant sur le planning ; Rappels (icônes, raisons) ; fiche au clic sur un nom
import { ev, shot, ok, sleep, clic, clicXY, touche, taper, mettre, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const R = (id) => `AG.rdv.find(r=>r.id==='${id}')`, haut = (s) => `.overlay:last-of-type ${s}`, frapper = async (t) => { for (const c of t) await touche(c); };
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];AG.supprimes={};const A=S.data.settings.agenda;A.horaires={};A.creneaux=[];A.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];
window.K=agPraticiens().map(t=>t.id);window.z_env=[];api.mailSend=async(x)=>{z_env.push(x);return{ok:true}};
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1,smsHeure:'23:59',smsSoir:'',tel:'0465710000'};S.data.settings.rappelsMail={actif:false,host:'smtp.x',from:'a@b.fr'};
AG.patients.forEach(p=>{p.tel='';p.tel2='';p.email='';p.sansRappel=false;p.chronique=false});window.ZP=AG.patients;
[['Dupond','Alice'],['Dupuis','Bruno'],['Laduperte','Chloé'],['Fredupe','Denis'],['Martin','Émile'],['Le Goffre','Fanny']].forEach(([n,q],i)=>{ZP[i].nom=n;ZP[i].prenom=q});
ZP[0].tel='0639980001';ZP[0].email='zero@example.com';ZP[1].tel='0639980002';ZP[2].email='deux@example.com';
window.LU=D.addDays(chLundi(D.today()),14);window.DM=D.addDays(D.today(),1);const vieux='2026-01-01T08:00:00.000Z';window.mk=(id,i,date,heure,k=0,x={})=>({id,praticienId:K[k],patientId:ZP[i].id,type:'',date,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:vieux,creePar:'Secrétariat',maj:vieux,...x});
for(let i=0;i<6;i++)AG.rdv.push(mk('a'+i,i,LU,agHm(540+30*i)));AG.rdv.push(mk('b0',0,D.addDays(LU,7),'09:00'),mk('b1',1,D.addDays(LU,2),'10:00'));
for(let i=0;i<5;i++)AG.rdv.push(mk('d'+i,i,DM,agHm(600+30*i)));
JM.delai=300;agIndex();await persist();await agEnregistrer();AGV.date=LU;AGV.vue='semaine';AGV.prat=K[0];go('agenda');render()})()`); await sleep(1200);

// 1. Masquer
const annuler = async (id) => { ev(`(async()=>{if(await annulerRdv(${R(id)}))render()})()`); await sleep(500); };
await annuler('a4'); await ok("(()=>{const a=$('[data-anmasquer]').getBoundingClientRect(),b=$('.overlay [data-ok]').getBoundingClientRect();return Math.abs(a.bottom-b.bottom)<2&&a.right<b.left&&/Masquer le rdv/.test($('[data-anmasquer]').innerText)})()", '« Masquer le rdv » en bas, à gauche d’« Annuler le rendez-vous »'); await ok("$('[data-anmasquer]').getAttribute('aria-pressed')==='false'", 'non choisi au départ');
await clic('[data-anmasquer]'); await ok("$('[data-anmasquer]').classList.contains('on')", 'choisi'); await shot('01-masquer'); await clic(haut('[data-ok]')); await sleep(700);
await ok(`${R('a4')}.statut==='annule'&&!$('.ag-ev[data-rdv="a4"]')&&agRdvPatient(ZP[4].id).some(r=>r.id==='a4')`, 'annulé, absent du planning, gardé dans la fiche');
await annuler('a5'); await clic(haut('[data-ok]')); await sleep(700); await ok(`!!$('.ag-ev[data-rdv="a5"]')`, 'sans le bouton : barré sur le planning'); await ev(`menuRdv({clientX:500,clientY:120},${R('a5')})`); await sleep(200); await shot('02-menu');
await ok("/Masquer le rdv/.test($('.menu-tel').innerText)&&!/Effacer/.test($('.menu-tel').innerText)", 'menu : « Masquer le rdv »'); await clic('.menu-tel [data-mr="effacer"]'); await sleep(500); await ok(`!$('.ag-ev[data-rdv="a5"]')`, 'masqué depuis le menu');

// 2. Pointer sans cliquer, puis dates jusqu'à zéro
await ev("ouvrirCreneauLibre()"); await sleep(700); await clic('[data-manuel]'); await sleep(500); await ok("AGV.selection&&AGV.selection.slots.length===0", 'pointage : rien de pointé'); await clic('[data-sel-voir]'); await sleep(600);
await ok("$$('.rdv-lg').length===0&&$$('#rdvDates .ag-mc-l').length===0&&$$('.cal-day.ag-mc-sel').length===0&&/Aucune date choisie/.test($('#rdvLignes').innerText)", '« Voir les rdv pris » : aucun rendez-vous'); await shot('03-aucun');
await clic(haut('[data-ok]')); await ok("FEN.length===1&&!AG.rdv.some(r=>r.creePar!=='Secrétariat')", 'rien à enregistrer'); await clic('.cal-day[data-iso="' + await ev('D.addDays(D.today(),2)') + '"]'); await ok("$$('.rdv-lg').length===1&&$$('#rdvDates .ag-mc-l').length===1", 'date choisie au calendrier'); await clic('#rdvPlus'); await sleep(500); await ok('!!AGX.deplacer', '« Ajouter un jour »'); await ev('agDeplacerFin()'); await sleep(300); await fermerTout();
await ev("ouvrirRdv({patientId:ZP[0].id,praticienId:K[0],date:LU,heure:'16:00'})"); await sleep(500); await clic('[data-lgx]'); await sleep(300); await ok("$$('.rdv-lg').length===0", 'dernière ligne retirée'); await sansDebord('sans débordement');
await clic('#rdvPlus'); await sleep(500); await clicXY(...JSON.parse(await ev("(()=>{const c=$$('.ag-col')[3].getBoundingClientRect(),h=$('#agCorps').getBoundingClientRect();return JSON.stringify([c.x+c.width/2,h.y+h.height/2])})()"))); await sleep(700); await ok("$$('.rdv-lg').length===1&&!!fenHaut()", '« Ajouter un jour » depuis zéro'); await clic('#rdvDates [data-rm]'); await sleep(300); await ok("$$('.rdv-lg').length===0&&$$('#rdvDates .ag-mc-l').length===0", 'croix de la liste : zéro aussi');
await clic('[data-opt="cher"]'); await sleep(600); await clic('[data-opt="dates"]'); await sleep(300); await ok("$$('.rdv-lg').length===0", 'aller et retour par « Trouver un créneau »'); await fermerTout();

// 3. Recherche en tapant
await ev("AGV.date=LU;AGV.vue='semaine';AGV.prat=K[0];render();document.activeElement.blur()"); await sleep(300); await frapper('dup');
await ok("$$('.ag-ev.trouve').map(e=>e.dataset.rdv).sort().join()==='a0,a1,a2,a3,b1'&&/DUP/.test($('#agTrouve').innerText)&&/5 rendez-vous/.test($('#agTrouve').innerText)", 'DUP : Dupond, Dupuis, Laduperte, Fredupe'); await shot('04-dup');
await touche('ArrowRight'); await ok("$$('.ag-ev.trouve').map(e=>e.dataset.rdv).join()==='b0'", 'semaine suivante : la recherche reste'); await touche('ArrowLeft'); await sleep(1700);
await frapper('mar'); await ok("AGX.frappe==='mar'&&$$('.ag-ev.trouve').length===0", 'après un temps d’arrêt : nouvelle recherche'); await touche('Escape'); await ok("!$('#agTrouve')&&!$('.ag-ev.trouve')&&!$('.ag-grille.cherche')&&!AGX.frappe", 'Échap : tout est effacé');
await frapper('dupuis'); await ok("$$('.ag-ev.trouve').map(e=>e.dataset.rdv).join()==='a1,b1'", 'nom entier'); await touche('Escape'); await touche(' '); await ok("AGV.date===D.today()&&!AGX.frappe", 'Espace seul : toujours aujourd’hui');
await clic('#agCherche'); await taper('dup'); await ok("$('#agCherche').value==='dup'&&AGX.frappe==='dup'&&!!$('#agTrouve')||[AGX.frappe,!!$('#agTrouve')].join()", 'dans la barre : ressort aussi sur le planning'); await ev("AGV.recherche='';render()");

// 4. Rappels
await ev("(async()=>{await aiAnnulerRdvs([AG.rdv.find(r=>r.id==='d1')],{genre:'annulation',moyens:{[ZP[1].id]:[]}},'x');await aiAnnulerRdvs([AG.rdv.find(r=>r.id==='b1')],{genre:'annulation',moyens:{[ZP[1].id]:['sms']}},'x');render();ouvrirRappels('liste')})()"); await sleep(1000);
const aligne = "(()=>{const t=$('.rp-prev'),l=[...t.querySelectorAll('tr.as-tete,tbody tr.rp-l')].map(r=>[...r.querySelectorAll('.as-b button')].map(b=>b.getBoundingClientRect()));const ok=l.every(r=>r.length===5&&r.every((b,i)=>Math.abs(b.x+b.width/2-l[0][i].x-l[0][i].width/2)<1&&Math.abs(b.y+b.height/2-r[0].y-r[0].height/2)<1));return ok||JSON.stringify(l.map(r=>r.map(b=>[Math.round(b.x+b.width/2),Math.round(b.y+b.height/2)])))})()";
await clic('[data-rpc="tel"]'); await sleep(300); await shot('05-rappels'); await ok(aligne, 'secrétariat : icônes alignées en lignes et en colonnes'); await sansDebord('rappels : rien ne dépasse');
await ok("$$('[data-rpraison] option').map(o=>o.textContent).join('|')==='Tous (4)|Annulation kiné (1)|Rappel rdv (3)'||$$('[data-rpraison] option').map(o=>o.textContent).join('|')", 'raisons en haut de la colonne');
await mettre('[data-rpraison]', 'Annulation kiné'); await ok("$$('.rp-prev tbody tr.rp-l').length===1&&/Dupuis/i.test($('.rp-prev tbody').innerText)", 'filtre : une seule ligne'); await clic('[data-rptout]'); await ok("RPT.coches.size===1", 'tout cocher : seulement les lignes affichées'); await shot('06-filtre');
await ev('fenHaut().close();ouvrirRappels("liste")'); await sleep(800); await clic('[data-rpc="tel"]'); await sleep(200); await ok("$('[data-rpraison]').value===''&&$$('.rp-prev tbody tr.rp-l').length===4", 'fenêtre refermée : retour à « Tous »');
await clic('[data-rpc="sms"]'); await sleep(300); await ok(aligne, 'SMS : icônes alignées'); await shot('07-sms'); await ok("$$('.rp-prev tbody tr.rp-l').length===2&&!$('[data-rpa^=\"envoyer\"]')", 'une icône SMS, une icône e-mail');

// 5. Fiche au clic sur un nom
await clic('.rp-prev tbody [data-nomp]'); await sleep(500); await ok("FEN.length===2&&/^pt:/.test(fenHaut().nav.cle)&&$('#ptTel').offsetParent!==null", 'nom dans Rappels : fiche ouverte'); await shot('08-fiche'); await clic('.overlay:last-of-type header [data-x]'); await sleep(400);
await ok("FEN.length===1&&fenHaut().nav.cle==='rappels'&&$('[data-rpc].on').dataset.rpc==='sms'", 'fiche fermée : retour aux rappels, même catégorie'); await clic('[data-rg="historique"]'); await sleep(400); await ok("$$('.rp-histo [data-nomp]').length>0||!$('.rp-histo')", 'historique : noms cliquables'); await fermerTout();
await ev("ouvrirRdv(AG.rdv.find(r=>r.id==='a0'))"); await sleep(500); await clic('.overlay header h2'); await sleep(500); await ok("FEN.length===2&&fenHaut().nav.cle==='pt:'+ZP[0].id", 'titre du rendez-vous : fiche'); await clicXY(6, 400); await sleep(400); await ok("FEN.length===1&&fenHaut().nav.cle==='rdv:a0'", 'clic en dehors : retour au rendez-vous'); await fermerTout();
await annuler('a0'); await clic('#anMotif'); await taper('Test'); await clic('.overlay header h2'); await sleep(500); await ok("fenHaut().nav&&fenHaut().nav.cle==='pt:'+ZP[0].id", 'depuis « Annuler » : fiche'); await touche('Escape'); await sleep(400); await ok("FEN.length===1&&$('#anMotif').value==='Test'", 'Échap : retour, saisie gardée'); await fermerTout();
bilan();
