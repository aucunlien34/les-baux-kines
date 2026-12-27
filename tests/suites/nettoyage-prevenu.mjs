// Nettoyage des SMS du téléphone (côté PC) ; icônes « prévenu » et rappel de la veille pas parti
import { ev, ok, shot, sleep, clic, mettre, fermerTout, bilan } from '../harnais.mjs';
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];S.data.absences=[];S.data.contrats=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.jours=[0,1,2,3,4,5,6];
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1,smsHeure:'23:59',smsSoir:'',tel:'0490000000'};
window.K=agPraticiens().map(t=>t.id);window.ZP=AG.patients;ZP.forEach(p=>{p.tel='';p.tel2='';p.email='';p.sansRappel=false});[0,1,2,3,4,5].forEach(i=>{ZP[i].tel='061111111'+i});
window.DM=D.addDays(D.today(),1);const vieux='2026-01-01T08:00:00.000Z';window.mk=(id,i,heure,x={})=>({id,praticienId:K[0],patientId:ZP[i].id,type:'',date:DM,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:vieux,creePar:'Secrétariat',maj:vieux,...x});
window.tel=(x)=>rappelsMobile({client:'android',version:'1.8',telephone:'Test',...x});
await persist();agIndex();await agEnregistrer();AGV.date=DM;AGV.vue='cabinet';go('agenda')})()`); await sleep(900);

// 1. Nettoyage : choix, confirmation, demande lue par l'appli SMS, réponses
await ok("tel({action:'rappelsSms'}).nettoyage===null", 'rien à nettoyer sans demande');
await ev("ouvrirReglagesAgenda('messages')"); await sleep(500);
await ok("!!$('#rgNet [data-nsok]')&&$('#rgNet [data-nsc]').options.length===6&&$('#rgNet [data-nsdb]').hidden", 'réglages › messages aux patients : bloc de nettoyage');
await ev("$('#rgNet').scrollIntoView({block:'center'})"); await shot('01-reglage');
await mettre('#rgNet [data-nsc]', 'date'); await ok("!$('#rgNet [data-nsdb]').hidden", '« avant le… » montre la date');
await mettre('#rgNet [data-nsd]', '2026-12-01'); await clic('#rgNet [data-nsok]'); await shot('02-confirmation');
await ok("/01\\/12\\/2026/.test($$('.modal').pop().innerText)&&!S.data.settings.smsNettoyage", 'confirmation avec la date, rien de demandé avant');
await clic('($$(".modal").pop().querySelector("[data-ok]"))'); await sleep(500);
await ok("(()=>{const n=tel({action:'rappelsSms'}).nettoyage;return !!n&&n.avant===new Date('2026-12-01T00:00').getTime()||JSON.stringify(n)})()", 'l’appli SMS reçoit la demande');
await ok("rappelsMobile({action:'rappelsSms',client:'web'}).nettoyage==null", 'un autre téléphone ne la reçoit pas');
await ev("(async()=>{window.nid=S.data.settings.smsNettoyage.id;await agendaMobile({client:'android',action:'rappelNettoyage',id:nid,etat:'attente'})})()"); await sleep(2300);
await ok("/À confirmer sur le téléphone/.test($('#rgNet [data-nse]').innerText)", 'attente de confirmation affichée'); await shot('03-attente');
await ev("agendaMobile({client:'android',action:'rappelNettoyage',id:'autre',etat:'fait',n:9}).then(()=>1)"); await ok("S.data.settings.smsNettoyage.etat==='attente'", 'réponse d’une ancienne demande ignorée');
await ev("agendaMobile({client:'android',action:'rappelNettoyage',id:nid,etat:'fait',n:37}).then(()=>1)"); await sleep(2300);
await ok("/37 SMS effacés/.test($('#rgNet [data-nse]').innerText)&&tel({action:'rappelsSms'}).nettoyage===null", 'effacés : compte affiché, demande terminée'); await shot('04-fait');
await ev("(()=>{rappelsMobile({action:'rappelsSms',client:'android',version:'1.7'});S.data.settings.smsNettoyage=undefined})()"); await clic('#rgNet [data-nsok]');
await ok("!S.data.settings.smsNettoyage&&/1\\.8 nécessaire/.test(document.body.innerText)", 'appli SMS trop ancienne : mise à jour demandée'); await fermerTout();

// 2. Icônes : moyens et états
await ev(`(async()=>{AG.rdv.push(mk('p1',0,'09:00'),mk('p2',1,'09:30'),mk('p3',2,'10:00'),mk('p4',3,'10:30'),mk('p5',4,'11:00',{creeLe:new Date().toISOString()}));
const t=agNow(),e=(r,type,x)=>AG.envois.push({id:'e'+r+type,patientId:AG.rdv.find(y=>y.id===r).patientId,type,genre:'deplacement',rdvId:r,rdvQuand:DM+AG.rdv.find(y=>y.id===r).heure,le:t,texte:'x',...x});
for(const r of AG.rdv.slice(0,4))r.histo=[{q:'dep',le:t}];
e('p1','sms',{});e('p2','sms',{rappelSms:t,rappelSmsEtat:'recu'});e('p2','mail',{rappelMail:t});AG.rdv[2].depPrevenu={quand:DM+'10:00',le:t,moyen:'pers',par:'x'};e('p4','sms',{rappelSms:t});
agIndex();await agEnregistrer();render()})()`); await sleep(500);
const tous = "['p1','p2','p3','p4','p5'].map(id=>pvMoyens(AG.rdv.find(r=>r.id===id)).map(x=>x.canal+':'+x.etat).join()).join(' ')";
await ok(`${tous}==='sms:att sms:recu,mail:env pers: sms:env '||${tous}`, 'en attente, reçu + e-mail, en personne, envoyé, rien');
await ok("$$('.ag-ev[data-rdv=\"p2\"] .pv-ico').length===1&&$$('.ag-ev[data-rdv=\"p5\"] .pv-ico').length===0", 'SMS et e-mail : une seule icône partagée');
await shot('05-icones');

// 3. Rappel de la veille pas parti : rouge, sinon rien
await ev(`(async()=>{AG.envois=[];AG.rdv=[mk('q1',0,'09:00'),mk('q2',1,'09:30',{rappelSms:agNow(),rappelSmsEtat:'recu'}),mk('q3',6,'10:00')];agIndex();await agEnregistrer();render()})()`); await sleep(500);
await ok("(()=>{const f=(i)=>!!pvRappelRouge(AG.rdv.find(r=>r.id===i));return !f('q1')&&!f('q2')&&f('q3')||[f('q1'),f('q2'),f('q3')].join()})()", 'heure d’envoi à venir : pas de rouge, sauf patient sans moyen');
await ev("(()=>{const h=new Date().getHours();S.data.settings.rappels.smsHeure=String(Math.max(0,h-3)).padStart(2,'0')+':00';window.zPl=rpPrevus;rpPrevus=()=>new Map();PVX.t=0;render()})()"); await sleep(400);
const rouges = "$$('.ag-ev .ag-rouge').map(x=>x.closest('[data-rdv]').dataset.rdv).sort().join()";
await ok(`${rouges}==='q1,q3'||${rouges}`, 'heure passée sans départ : rouge ; rappel parti : rien');
await ok("!$('.ag-smsok')", 'plus de logo « SMS reçu »'); await shot('06-rouge');
await ev("(()=>{rpPrevus=zPl;return 1})()");
bilan();
