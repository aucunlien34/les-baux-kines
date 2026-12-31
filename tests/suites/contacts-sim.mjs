// 2.38.0 : contacts de chaque SIM comptés par le Tel SMS (toutes applis), noms de son historique, trois ambiances de couleurs
import { ev, ok, v, shot, sleep, bilan, clic, sansDebord, fermerTout, telephone } from '../harnais.mjs';
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];localStorage.removeItem('lbk-sms-contacts');AG.patients.forEach((p,i)=>{p.tel='061200'+String(1000+i);p.tel2='';delete p.smsSim});
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1,smsHeure:'00:00',smsSoir:''};RP_PAS=0;window.K=agPraticiens().map(t=>t.id);window.DM=D.addDays(D.today(),1);window.MO=D.today().slice(0,7);
window.C2=[{p:1,nom:'Opérateur A',ok:true},{p:2,nom:'Opérateur B',ok:true}];window.tel=(contacts)=>rappelsMobile({action:'rappelsSms',client:'android',version:'1.15',sims:2,cartes:C2,contacts});
window.MA=D.addDays(MO+'-01',-1).slice(0,7);
window.mk=(n1,n2,le=Date.now()-36e5,mois=MO)=>({le,sims:[{p:1,mois:{[MA]:{n:12,plein:'',jours:[[3,12,12,12,12,0]]},[mois]:{n:n1,plein:n1>=250?mois+'-02':'',jours:[[1,100,100,104,103,1],[2,n1-100,n1,n1-90,n1-95,0]]}}},{p:2,mois:{[mois]:{n:n2,plein:'',jours:[[1,n2,n2,n2,n2,0]]}}}]});
AG.patients.push(...Array.from({length:20},(_,i)=>({id:'n'+i,nom:'NOUVEAU'+i,prenom:'P',civilite:'Mme',tel:'06130000'+String(10+i),tel2:'',email:'',maj:agNow()})));
AG.rdv=Array.from({length:20},(_,i)=>({id:'r'+i,praticienId:K[0],patientId:'n'+i,type:'',date:DM,heure:agHm(480+i*20),duree:20,materiels:[],motif:'',note:'',statut:'',creeLe:'2026-01-01T08:00:00Z',maj:agNow()}));
agIndex();await agEnregistrer();go('agenda')})()`); await sleep(400);

// ---------- Sans compte du téléphone : comme avant ----------
await ev('tel().liste.length');
await ok('csComptes()===null&&csContacts().get(1)===0&&csContacts().get(2)===0', 'appli plus ancienne : compte du PC');
await ev('ouvrirContactsSim()'); await ok("/Comptage des contacts/.test($('.overlay:last-of-type').innerText)", 'fenêtre sans compte : où le régler'); await fermerTout();

// ---------- Le téléphone fait foi ----------
await ev('tel(mk(190,187))');
await ok('csContacts().get(1)===190&&csContacts().get(2)===187', 'compte du téléphone repris');
await ok("(()=>{const l=tel(mk(195,187)).liste,n=[1,2].map(s=>l.filter(x=>x.sim===s).length);return n[0]===6&&n[1]===14||n.join()})()", 'nouveaux patients : la SIM la moins chargée d’abord (195 + 6 / 187 + 14)');
await ok("(()=>{const l=tel(mk(249,20)).liste;return l.length===20&&l.every(x=>x.sim===2)||l.length})()", 'SIM proche de la limite : aucun nouveau patient, tous les SMS partent');
await ok('rpEtatPartage().contacts.sims.length===2', 'transmis à l’autre PC');
await ok("csContacts().get(1)===249&&(csNoter(mk(80,20,Date.now(),'2025-06')),csContacts().get(1)===0)", 'nouveau mois sans SMS : remis à zéro');
await ok("(()=>{const a=localStorage.getItem('lbk-sms-comptes');[null,{},{le:0,sims:[]},{le:5,sims:'x'}].forEach(x=>csNoter(x));if(localStorage.getItem('lbk-sms-comptes')!==a)return 'écrasé';csNoter({le:5,sims:[{p:'<b>',mois:{'<i>':{n:1},[MO]:{n:'<u>',plein:'<s>',jours:[['<a>']]}}}]});const ok=!/</.test(localStorage.getItem('lbk-sms-comptes'));localStorage.setItem('lbk-sms-comptes',a);return ok})()", 'données inattendues : ignorées ou nettoyées');

// ---------- Alerte et fenêtre ----------
await ev("(()=>{tel(mk(229,187));localStorage.removeItem('lbk-sms-contacts')})()"); await ok('rpCtNotifs().length===0', '229 contacts : rien');
const alerte = await ev("(()=>{tel(mk(230,187));localStorage.removeItem('lbk-sms-contacts');const l=rpCtNotifs();return l.length===1&&/^SIM 1 Opérateur A : 230 contacts/.test(l[0].titre)&&rpCtNotifs().length===0||JSON.stringify(l)})()");
v(alerte, '230 contacts : prévenu une seule fois');
await ev("(()=>{tel(mk(256,187));ouvrirRappels('liste')})()"); await sleep(600);
await ok("/256 contacts/.test($('.rp-sims').innerText)&&/187 contacts/.test($('.rp-sims').innerText)", 'compte affiché dans les rappels');
await clic('.rp-sims [data-contacts-sim]'); await sleep(400); await shot('01-contacts'); await sansDebord('fenêtre des contacts');
await ok("(()=>{const t=$('#csCorps').innerText;return /256/.test(t)&&/187/.test(t)&&/250e contact/.test(t)&&$$('#csCorps .cs-sims > section').length===2&&$$('#csCorps tr.plein').length===1||t})()", 'détail par SIM, date du 250e contact');
await ev('$(`#csCorps [data-csm="${MA}"]`).click()'); await ok("$$('#csCorps .cs-sims > section').length===1&&/12/.test($('#csCorps .cs-n').innerText)", 'mois précédent'); await fermerTout();
await ev('(()=>{csNoter(mk(100,100,Date.now()-5*864e5));ouvrirContactsSim()})()'); await ok("/Dernière sauvegarde/.test($('#csCorps').innerText)", 'sauvegarde de plus de 3 jours : signalée'); await fermerTout();

// ---------- Noms de l'historique du Tel SMS ----------
await ok("(()=>{const de=i=>AG.patients.find(p=>p.id===i),n=de('n0').tel;de('n1').tel=n;const r=rappelsMobile({action:'nomsNumeros',client:'android',tels:[n,'0699999999','36180','+33'+de('n2').tel.slice(1)]}).noms;return Object.keys(r).length===2&&/NOUVEAU0/.test(r[n])&&/NOUVEAU1/.test(r[n])&&/NOUVEAU2/.test(Object.values(r)[1])||JSON.stringify(r)})()", 'noms des numéros connus seulement, famille réunie');
await ok("Object.keys(rappelsMobile({action:'nomsNumeros',client:'android'}).noms).length===0", 'aucun numéro : aucun nom');

// ---------- Ambiances du PC ----------
const contraste = `(()=>{const L=c=>{const x=document.createElement('canvas').getContext('2d',{willReadFrequently:true});x.fillStyle=c;x.fillRect(0,0,1,1);const[r,g,b]=[...x.getImageData(0,0,1,1).data].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b};
const s=getComputedStyle(document.body),c=n=>n[0]==='-'?s.getPropertyValue(n).trim():n,q=(a,b)=>{const x=L(c(a)),y=L(c(b));return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
const l=[['--ink','--bg'],['--ink-2','--bg'],['--ink-2','--surface'],['--accent','--surface'],['--accent-2','--accent-soft'],['--terre-ink','--terre-soft'],['#ffffff','--plein']].map(([a,b])=>[a,b,q(a,b).toFixed(1)]).filter(x=>x[2]<4.5);return !l.length||l.join(' ; ')})()`;
for (const [a, nom] of [['provence', 'Provence'], ['lagon', 'Bleu-vert'], ['azur', 'Azur'], ['lavande', 'Lavande et miel']]) {
  await ev("go('parametres')"); await sleep(250); await ev("[...document.querySelectorAll('button,a')].find(b=>b.innerText.trim()==='Ce PC').click()"); await sleep(300);
  await clic(`[data-amb=${a}]`); await ok(`document.body.dataset.ambiance==='${a}'&&localStorage.getItem('lbk-ambiance')==='${a}'&&$('[data-amb].on').innerText.trim()==='${nom}'`, `PC, ${nom} : choisie et retenue`);
  if (a === 'lagon') await shot('02-choix');
  for (const s of ['clair', 'sombre']) { await ok(contraste, `${nom}, ${s} : textes lisibles`); await ev("document.body.classList.toggle('sombre')"); }
}
await ev("go('accueil')"); await ok("document.body.dataset.ambiance==='lavande'", 'gardée d’un écran à l’autre');

// ---------- Ambiances de l'appli mobile ----------
const t = await telephone('K[0]'), m = t.m;
await ok("document.documentElement.dataset.ambiance==='provence'", 'mobile : Provence au départ', m); await t.photo('m1-provence');
await m("$('#tCoul').click()"); await sleep(300); await m("[...document.querySelectorAll('button')].find(b=>/^Bleu-vert/.test(b.innerText)).click()"); await sleep(400);
await ok("document.documentElement.dataset.ambiance==='lagon'&&localStorage.getItem('lbk-ambiance')==='lagon'&&/Bleu-vert/.test($('#tCoul').innerText)&&$('meta[name=theme-color]').content==='#17605f'", 'mobile : couleurs changées et retenues', m);
await ok('document.documentElement.scrollWidth<=innerWidth', 'mobile : pas de débordement', m); await t.photo('m2-lagon');
v(t.erreurs.length === 0 || t.erreurs.join('\n'), 'téléphone : aucune erreur');
bilan();
