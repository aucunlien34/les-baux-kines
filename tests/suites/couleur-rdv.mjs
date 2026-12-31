// 2.40.0 : ambiance Azur, couleur normale des rendez-vous réglable comme celle des matériels
import { ev, v, ok, shot, sleep, clic, mettre, fermerTout, telephone, bilan } from '../harnais.mjs';
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];AG.notes=[];S.data.absences=[];const a=S.data.settings.agenda;a.jours=[0,1,2,3,4,5,6];a.horaires={};a.creneaux=[];const K=agPraticiens()[0].id;window.J=D.addDays(D.today(),14);while(D.parse(J).getDay()!==1||D.holidayName(J))J=D.addDays(J,1);const mts=agReglages().materiels;
const N='ROCHE Élodie,POUJOL Nicolas,VERGNES Sylvie,DELMAS Brigitte,FABRE Guy,MOREL Yves,GIRARD Léa'.split(',');N.forEach((n,i)=>AG.patients.push({id:'z'+i,nom:n.split(' ')[0],prenom:n.split(' ')[1],tel:'06399800'+(10+i),maj:agNow()}));let n=0;
const r=(j,m,i,x={})=>AG.rdv.push({id:'q'+n++,praticienId:K,patientId:'z'+i%7,type:'',date:D.addDays(J,j),heure:agHm(m),duree:30,motif:'',note:'',materiels:[],statut:'',maj:agNow(),...x});
[540,570,600,630].forEach((m,i)=>r(0,m,i));mts.forEach((x,i)=>r(1,540+30*i,i,{materiels:[x.id]}));r(2,540,5,{statut:'absent'});r(2,570,6,{statut:'excuse'});r(2,600,0,{type:'perso',patientId:'',libelle:'Réunion'});
agIndex();await persist();await agEnregistrer();AGV.date=J;AGV.prat=K;AGV.vue='semaine';AGV.onglet='agenda';go('agenda')})()`); await sleep(900);
await ev(`(()=>{const g=document.createElement('canvas').getContext('2d',{willReadFrequently:true});window.rgb=(c)=>{g.fillStyle=c;g.fillRect(0,0,1,1);return [...g.getImageData(0,0,1,1).data].slice(0,3)};window.hex=(c)=>'#'+rgb(c).map(x=>x.toString(16).padStart(2,'0')).join('');
const L=(c)=>{const [r,v,b]=rgb(c).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*r+.7152*v+.0722*b};window.ctr=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
window.NORM='.ag-ev.st-prevu:not(.avec-mat)';window.fond=(s)=>hex(getComputedStyle(document.querySelector(s)).backgroundColor);
window.lisible=()=>{const m=[...document.querySelectorAll('.ag-ev:not(.st-perso)')].flatMap(e=>[e,...e.querySelectorAll('.ag-ev-h,.ag-ev-m')].map(x=>[ctr(getComputedStyle(x).color,getComputedStyle(e).backgroundColor),e.className])).sort((a,b)=>a[0]-b[0])[0];return m[0]>=4.5||m.join()}})()`);
const amb = (a, sombre = false) => ev(`(()=>{localStorage.setItem('lbk-ambiance','${a}');agPeindre();document.body.classList.toggle('sombre',${sombre});return 1})()`);
await ok("fond(NORM)==='#ffffff'&&!document.body.classList.contains('rdv-coul')", 'sans réglage : rien ne change dans les autres ambiances');
await amb('azur'); await sleep(200); await shot('01-azur');
await ok("fond(NORM)==='#4ba3ec'", 'Azur : rendez-vous bleus'); await ok('lisible()', 'Azur : textes lisibles');
await ok("(()=>{const a=fond('.st-absent'),b=fond('.st-excuse'),m=[...document.querySelectorAll('.avec-mat.st-prevu')].map(e=>hex(getComputedStyle(e).backgroundColor));return m.length>1&&![a,b,...m].includes('#4ba3ec')&&new Set(m).size===m.length||[a,b,m].join()})()", 'Azur : matériels, absents et excusés distincts');
await ev("document.querySelector(NORM).classList.add('surligne')"); await ok("fond('.surligne')==='#ffffff'", 'patient recherché bien visible'); await shot('02-recherche'); await ev("document.querySelector('.surligne').classList.remove('surligne')");
// Réglage
await ok("[...document.querySelectorAll('.ag-off,.ag-ev,.ag-col')].every(e=>getComputedStyle(e).backgroundImage==='none')", 'aucune hachure');
const ouvrir = async () => { await ev("ouvrirReglagesAgenda('affichage')"); await sleep(500); };
await ouvrir(); await ok("$('#rgCoulRdv').value==='#4ba3ec'&&$('[data-nu^=Rdv]').classList.contains('sel')", 'réglage : couleur de l’ambiance au départ'); await mettre('#rgCoulRdv', '#f2c14e'); await shot('03-reglage'); await ok("fond(NORM)==='#4ba3ec'", 'rien avant « Enregistrer »');
await clic('.overlay [data-ok]'); await sleep(700); await ok("S.data.settings.agenda.couleurRdv==='#f2c14e'&&fond(NORM)==='#f2c14e'", 'couleur choisie : enregistrée et affichée'); await ok('lisible()', 'texte lisible'); await shot('04-choisie');
await amb('provence'); await ok("fond(NORM)==='#f2c14e'", 'même couleur dans une autre ambiance'); await amb('provence', true); await ok("fond(NORM)==='#f2c14e'", 'et en mode sombre'); await ok('lisible()', 'mode sombre : lisible'); await shot('05-sombre');
await amb('azur', true); await ok('lisible()', 'Azur sombre : lisible'); await amb('azur');
for (const c of ['#000000', '#1a3f8f', '#808080', '#d0342c', '#ffffff']) { await ev(`S.data.settings.agenda.couleurRdv='${c}';agPeindre();1`); await ok('lisible()', 'texte lisible sur ' + c); }
// Autre réglage enregistré entre-temps, réglage reçu illisible, remise d'origine
await ev("S.data.settings.agenda.couleurRdv='#f2c14e';agPeindre();1"); await ouvrir(); await ev("S.data.settings.agenda.couleurRdv='#77cc88';1"); await clic('.overlay [data-ok]'); await sleep(700); await ok("S.data.settings.agenda.couleurRdv==='#77cc88'&&fond(NORM)==='#77cc88'", 'changée entre-temps par l’autre PC : gardée');
await ev("S.data.settings.agenda.couleurRdv='red;x';agPeindre();1"); await ok("fond(NORM)==='#4ba3ec'", 'valeur illisible : ignorée');
await ev("S.data.settings.agenda.couleurRdv='#77cc88';agPeindre();1"); await ouvrir(); await clic('[data-nu="Rdv:"]'); await ok("$('#rgCoulRdv').value==='#4ba3ec'", 'bouton : couleur de l’ambiance'); await clic('.overlay [data-ok]'); await sleep(700); await ok("!S.data.settings.agenda.couleurRdv&&fond(NORM)==='#4ba3ec'", 'remise d’origine enregistrée'); await fermerTout();
await ev("go('accueil')"); await sleep(400); await ok("document.body.dataset.ambiance==='azur'", 'Azur gardé à l’accueil'); await shot('06-accueil');
// Téléphone
const t = await telephone('agPraticiens()[0].id'), { m } = t; await m("localStorage.setItem('lbk-ambiance','azur');peindre();accueil();1"); await sleep(500); await t.photo('m1-azur');
await m("A_.date='" + await ev('J') + "';aller(ecranAgenda);1"); await t.attendre("!!$('.ag-l.st-prevu')"); await sleep(400); await t.photo('m2-planning');
await ok("getComputedStyle($('.ag-l.st-prevu')).backgroundColor==='rgb(185, 220, 250)'&&document.documentElement.scrollWidth<=innerWidth", 'mobile, Azur : rendez-vous bleus, sans débordement', m);
v(t.erreurs.length === 0 || t.erreurs.join('\n'), 'téléphone : aucune erreur');
bilan();
