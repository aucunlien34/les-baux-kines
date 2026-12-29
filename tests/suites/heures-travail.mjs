// 2.34.0 : heures de travail modifiées un seul jour ou chaque semaine, sans toucher aux autres jours ni au matériel ; matériel changé ou retiré un seul jour
import { ev, shot, ok, sleep, clic, mettre, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const L1 = '2027-03-01', L2 = '2027-03-08', MA = '2027-03-02'; // deux lundis, un mardi
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];const A=S.data.settings.agenda;window.K=agPraticiens().map(t=>t.id);A.jours=[1,2,3,4,5];A.horaires={[K[0]]:{1:[['08:00','12:00'],['14:00','19:00']],2:[['09:00','12:00']]}};A.creneaux=[];A.multiples=[];A.journees=[];S.data.absences=[];S.data.contrats=[];
A.materiels=[{id:'mp',nom:'Piscine',quantite:5,duree:30,groupe:true,seances:[{prat:K[0],jours:[1],horaires:'10h-11h'}]},{id:'mo',nom:'Onde',quantite:1,duree:30}];
window.h=(d,p=K[0])=>agPlages(p,d).sort((x,y)=>x[0]-y[0]).map(([a,b])=>agHm(a)+'-'+agHm(b)).join();window.ms=(d,p=K[0])=>agSeancesGroupe(p,d).map(g=>(g.mat||g.id)+' '+agHm(g.a)+'-'+agHm(g.b)).sort().join();
const v='2026-01-01T08:00:00.000Z';window.mk=(id,i,date,heure,x={})=>({id,praticienId:K[0],patientId:AG.patients[i].id,type:'',date,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:v,maj:v,...x});
AG.rdv=[mk('a',0,'${L1}','17:30'),mk('b',1,'${L1}','18:00'),mk('c',2,'${L1}','09:00'),mk('d',3,'${L2}','18:00')];
await persist();await agEnregistrer();AGV.onglet='agenda';AGV.vue='cabinet';AGV.date='${L1}';go('agenda')})()`); await sleep(800);
const H = '08:00-12:00,14:00-19:00', rouvrir = async (o) => { await fermerTout(); await ev(`ouvrirHeures({prat:K[0],date:'${L1}',${o}})`); await sleep(400); };
const garder = async () => { await clic('.overlay:last-of-type footer [data-ok]'); await sleep(700); }, neuf = () => ev("(async()=>{const A=S.data.settings.agenda;A.journees=[];A.creneaux=[];A.multiples=[];A.horaires={[K[0]]:{1:[['08:00','12:00'],['14:00','19:00']],2:[['09:00','12:00']]}};await persist();render()})()");
const heures = async (l1, l2, x) => ok(`h('${L1}')==='${l1}'&&h('${L2}')==='${l2}'||h('${L1}')+' / '+h('${L2}')`, x);
await heures(H, H, 'au départ');

// ---------- La journée, par le clic droit en tête de colonne ----------
await ev("$('[data-jt$=\"|'+K[0]+'\"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:500,clientY:120,button:2}))"); await sleep(300); await shot('01-tete');
await ok("$('.menu-jour [data-mr]').dataset.mr==='heures'&&/Modifier la journée/.test($('.menu-jour [data-mr=\"heures\"]').innerText)&&/8h.*12h.*14h.*19h/.test($('.menu-jour [data-mr=\"heures\"]').innerText)&&!$('.menu-jour [data-mr=\"hors\"]')||$('.menu-jour').innerText", 'tête de colonne : « Modifier la journée… », avec ses heures');
await clic('.menu-jour [data-mr="heures"]'); await sleep(500); await shot('02-journee'); await sansDebord('fenêtre de la journée');
await ok("$$('[data-hta]').length===2&&$('#htRep').value===''&&/Fermer la journée/.test($('.overlay [data-fermer]').innerText)", 'toutes les heures du jour ; ce jour seulement');
await mettre('[data-hta="0"]', '09:00'); await mettre('[data-htb="1"]', '17:30'); await ok("/2 rendez-vous.*hors de ces heures/.test($('#htAvis').innerText)", 'rendez-vous touchés annoncés avant d’enregistrer'); await shot('03-avis'); await garder();
await heures('09:00-12:00,14:00-17:30', H, 'réduite ce jour seulement : les autres lundis ne bougent pas');
await ok("AG.rdv.filter(agActif).length===4&&/hors des heures/.test(fenHaut().ov.innerText)&&$$('[data-hd]').length===2&&!$('[data-tout]').hidden", 'les deux rendez-vous restent, signalés'); await sansDebord('liste des rendez-vous'); await ok("$$('[data-ha]').every(b=>b.getBoundingClientRect().right<=b.closest('.modal').getBoundingClientRect().right-10)", 'boutons entiers'); await shot('04-hors');
await clic('.overlay:last-of-type [data-c]'); await sleep(300); await ok("!fenHaut()&&AG.rdv.filter(agActif).length===4", '« Les garder » : rien ne change');
await ev(`(()=>{menuJour({clientX:500,clientY:120},'${L1}',K[0])})()`); await sleep(250); await ok("/2/.test($('.menu-jour [data-mr=\"hors\"] span').innerText)", 'retrouvés dans le menu du jour'); await clic('.menu-jour [data-mr="hors"]'); await sleep(400);
await clic('[data-hd="a"]'); await sleep(500); await ok("!!AGX.deplacer&&AGX.deplacer.id==='a'", 'Déplacer : choix sur le planning'); await ev('agDeplacerFin()');
await ev("ouvrirHorsHeures(['a','b'])"); await sleep(400); await clic('[data-tout]'); await sleep(700); await shot('05-tout-annuler'); await ok("!!fenHaut()&&!/hors des heures/i.test($('header h2',fenHaut().ov).innerText)", 'Tout annuler : fenêtre d’annulation de la période'); await fermerTout();
await ev(`ouvrirHeures({prat:K[0],date:'${L1}'})`); await sleep(400); await ok("!!$('[data-habituel]')", 'journée modifiée : retour possible'); await clic('[data-habituel]'); await sleep(600); await heures(H, H, 'retour aux heures habituelles'); await ok('S.data.settings.agenda.journees.length===0', 'rien de particulier gardé');

// ---------- Fermer la journée ; Annuler du message ; ajouter ----------
await rouvrir(''); await clic('[data-fermer]'); await sleep(700); await heures('', H, 'journée fermée ce jour seulement'); await ok(`ms('${L1}')===''&&ms('${L2}')!==''`, 'pas de piscine ce jour-là, gardée les autres lundis'); await fermerTout(); await shot('06-fermee');
await ev("[...document.querySelectorAll('.toast button')].pop().click()"); await sleep(600); await heures(H, H, '« Annuler » du message : heures rendues');
await rouvrir(''); await clic('[data-htplus]'); await ok("$$('[data-hta]').length===3&&$('[data-hta=\"2\"]').value==='20:00'", 'un créneau de plus'); await mettre('[data-hta="2"]', '19:30'); await mettre('[data-htb="2"]', '21:00'); await garder(); await heures(H + ',19:30-21:00', H, 'créneau ajouté ce jour');
await rouvrir(''); await clic('[data-htx="0"]'); await garder(); await heures('14:00-19:00,19:30-21:00', H, 'créneau fermé dans la journée'); await fermerTout(); await neuf();
await rouvrir(''); await mettre('[data-hta="0"]', '12:30'); await clic('.overlay:last-of-type footer [data-ok]'); await sleep(300); await ok("!!fenHaut()&&/heure de fin/.test($$('.toast').pop().innerText)", 'fin avant début : refusé'); await heures(H, H, 'rien enregistré');

// ---------- Un créneau, par le clic droit sur le planning ----------
await rouvrir("heure:'15:00'"); await shot('07-creneau'); await ok("$$('[data-hta]').length===1&&$('[data-hta]').value==='14:00'&&$('[data-htb]').value==='19:00'&&/Fermer ce créneau/.test($('[data-fermer]').innerText)&&!/Matériel/.test(fenHaut().ov.innerText)", 'seulement le créneau cliqué, sans matériel');
await mettre('[data-htb]', '20:00'); await garder(); await heures('08:00-12:00,14:00-20:00', H, 'créneau agrandi ce jour');
await rouvrir("heure:'15:00'"); await clic('[data-fermer]'); await sleep(700); await heures('08:00-12:00', H, 'créneau fermé ce jour seulement'); await fermerTout();
await rouvrir("heure:'13:00'"); await ok("!$('[data-fermer]')&&/Ouvrir/.test($('header h2',fenHaut().ov).innerText)&&$('[data-hta]').value==='13:00'&&$('[data-htb]').value==='14:00'", 'hors des heures : ouvrir une heure'); await garder(); await heures('08:00-12:00,13:00-14:00', H, 'heures ouvertes ce jour'); await neuf();

// ---------- Tous les lundis ----------
await rouvrir("heure:'09:00'"); await mettre('[data-hta]', '07:30'); await mettre('#htRep', '1'); await ok("$('[data-hta]').value==='07:30'", 'changer la répétition garde la saisie'); await garder(); await heures('07:30-12:00,14:00-19:00', '07:30-12:00,14:00-19:00', 'tous les lundis'); await ok(`h('${MA}')==='09:00-12:00'`, 'les mardis ne bougent pas');
await rouvrir("heure:'15:00'"); await mettre('#htRep', '1'); await clic('[data-fermer]'); await sleep(400); await ok("/Tous les lundis/.test(fenHaut().ov.innerText)", 'fermer chaque semaine : confirmation'); await shot('08-confirmer'); await clic('.overlay:last-of-type [data-ok]'); await sleep(700);
await heures('07:30-12:00', '07:30-12:00', 'créneau fermé tous les lundis'); await ok("$$('[data-hd]').length===3&&$('[data-tout]').hidden", 'rendez-vous de deux lundis : signalés, un par un'); await fermerTout();
await ev(`(async()=>{await htEnregistrer(K[1],'${L1}',false,[['10:00','11:00']],[])})()`); await sleep(300); await ok(`h('${L1}',K[1])==='10:00-11:00'&&h('${L2}',K[1])!=='10:00-11:00'&&!S.data.settings.agenda.horaires[K[1]]`, 'kiné sans horaires propres : ce jour seulement, il garde ceux du cabinet'); await neuf();

// ---------- Plusieurs patients en même temps ----------
await rouvrir("heure:'09:00'"); await clic('[data-hmplus]'); await mettre('[data-hmn]', '3'); await shot('09-plusieurs'); await garder(); await ok(`agMultiples(K[0],'${L1}').map(x=>x.places).join()==='3'&&!agMultiples(K[0],'${L2}').length`, 'trois patients, ce jour seulement');
await rouvrir("heure:'15:00'"); await ok("!$('[data-hmn]')", 'pas montré sur l’autre créneau'); await mettre('[data-htb]', '18:30'); await garder(); await ok(`agMultiples(K[0],'${L1}').length===1`, 'gardé en changeant l’autre créneau'); await fermerTout();
await rouvrir("heure:'09:00'"); await mettre('#htRep', '1'); await clic('[data-hmplus]'); await garder(); await ok(`agMultiples(K[0],'${L2}').length===1&&agMultiples(K[0],'${L1}').length===1`, 'chaque lundi, sans doublon'); await neuf();

// ---------- Matériel : jamais les heures ----------
const ici = (d, t, i = 0) => `agCreneauxIci(K[0],'${d}','${t}')[${i}]`, mat = async (t, m = 'null') => { await fermerTout(); await ev(`ouvrirAjoutCreneau({praticienId:K[0],date:'${L1}',heure:'${t}'},${m})`); await sleep(400); };
await mat('15:00'); await shot('10-materiel'); await sansDebord('fenêtre du matériel'); await ok("$('#crType').options.length===2&&!/heures de travail/i.test(fenHaut().ov.innerText)&&$('#crRep').value===''", 'matériel : lui seul, ce jour seulement');
await mettre('#crType', 'mo'); await ok("$('#crB').value==='15:30'&&$('#crNbBloc').hidden", 'durée du matériel, pas de places'); await garder(); await heures(H, H, 'matériel réservé : heures inchangées'); await ok(`agMatsCreneau(K[0],'${L1}','15:00').join()==='mo'&&agMatsCreneau(K[0],'${L2}','15:00').length===0`, 'réservé ce jour seulement');
await mat('12:00'); await mettre('#crType', 'mo'); await garder(); await ok("/ne travaille pas/.test(fenHaut().ov.innerText)", 'hors des heures : question'); await shot('11-hors'); await clic('.overlay:last-of-type [data-i="1"]'); await sleep(600); await heures(H, H, '« Matériel seulement » : heures inchangées');
await mat('12:30'); await mettre('#crType', 'mo'); await garder(); await clic('.overlay:last-of-type [data-i="2"]'); await sleep(600); await heures('08:00-12:00,12:30-13:00,14:00-19:00', H, '« Ouvrir aussi ces heures » : ce jour seulement'); await neuf();
// Séance de chaque semaine changée, puis retirée, un seul jour
await mat('10:00', ici(L1, '10:00')); await mettre('#crA', '09:00'); await mettre('#crB', '10:00'); await garder();
await ok(`(()=>{const x=agSeancesGroupe(K[0],'${L1}'),y=agSeancesGroupe(K[0],'${L2}');return x.length===1&&x[0].a===540&&y.length===1&&y[0].a===600||JSON.stringify([x,y])})()`, 'piscine avancée ce jour : les autres lundis gardent la leur'); await heures(H, H, 'heures inchangées');
await mat('09:00', ici(L1, '09:00')); await mettre('#crRep', '1'); await garder(); await ok(`(()=>{const f=(d)=>agSeancesGroupe(K[0],d).map(g=>g.a).join();return f('${L1}')==='540'&&f('${L2}')==='540'||f('${L1}')+'/'+f('${L2}')})()`, 'puis étendue à tous les lundis : une seule séance');
ev(`retirerCreneau(${ici(L1, '09:00')})`); await sleep(500); await shot('12-retirer'); await clic('.overlay:last-of-type [data-i="2"]'); await sleep(600); await ok(`ms('${L1}')===''&&ms('${L2}')!==''`, 'retirée ce jour seulement'); await heures(H, H, 'heures toujours là');

// ---------- Menus ; Chroniques ; réglages ----------
await ev(`menuPlanning({clientX:500,clientY:200},{praticienId:K[0],date:'${L2}',heure:'09:00'})`); await sleep(250); await shot('13-menu'); await ok("$$('.menu-plan [data-mp]').map(b=>b.dataset.mp).join()==='patient,perso,absence,heures,materiel,modifier:0,retirer:0'", 'menu : heures et matériel séparés'); await fermerTout();
await ev(`chMenuLibre({clientX:500,clientY:200},{praticienId:K[0],jour:1,heure:'15:00'})`); await sleep(250); await clic('.menu-plan [data-mp="heures"]'); await sleep(400); await ok("$('#htRep').closest('.row').hidden&&/tous les lundis/.test(fenHaut().ov.innerText)", 'Chroniques : chaque semaine d’office'); await mettre('[data-htb]', '18:00'); await garder(); await heures('08:00-12:00,14:00-18:00', '08:00-12:00,14:00-18:00', 'Chroniques : heures de tous les lundis'); await fermerTout();
await ev(`(async()=>{await htEnregistrer(K[0],'${L1}',false,[['08:00','10:00']],[]);1})()`); await fermerTout(); await ev("ouvrirReglagesAgenda()"); await sleep(400); await garder(); await heures('08:00-10:00', '08:00-12:00,14:00-18:00', 'conservé après les réglages');
await ev(`(async()=>{await persist();const d=await api.load();window.zLu=JSON.stringify(((d.data||d).settings.agenda||{}).journees||null)})()`); console.log('relu', await ev('window.zLu'));
await fermerTout(); await ev(`ouvrirHeures({prat:K[0],date:'${L1}'})`); await sleep(300); await ev("document.querySelector('[data-sombre]').click()"); await sleep(400); await shot('14-sombre');
bilan();
