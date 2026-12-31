// Agenda mobile à l'échelle : hauteur = durée, chevauchements en colonnes, pas de quart d'heure affiché ; « Secrétariat » du suivi d'absence
import { ev, v, ok as verifier, sleep, telephone, bilan } from '../harnais.mjs';
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.messages=[];AG.envois=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.settings.agenda.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];JM.delai=300;window.K=agPraticiens().map(t=>t.id);window.J=D.addDays(D.today(),1);while(D.holidayName(J))J=D.addDays(J,1); // jamais un jour férié (1er janvier) : pas de créneau libre
window.zr=(id,i,heure,duree,x={})=>({id,praticienId:K[1],patientId:AG.patients[i].id,date:J,heure,duree,statut:'',motif:'MOTIFSECRET',materiels:[],type:'',creeLe:agNow(),maj:agNow(),...x});
AG.rdv.push(zr('e30',0,'08:00',30),zr('e60',1,'08:30',60),zr('e15',2,'09:30',15),zr('f30',3,'10:00',30),zr('d1',4,'11:00',30),zr('d2',5,'11:15',30),zr('an',6,'16:00',30,{statut:'annule',annulePar:'patient'}));for(let i=7;i<11;i++)AG.rdv.push(zr('s'+i,i,'15:00',30));agIndex();await persist();await agEnregistrer();jmReprendre()})()`);
const t = await telephone('K[1]'), { m, photo: shot, attendre: att } = t;
const ok = (qui, e, x) => verifier(e, x, qui), clic = async (s) => { await m(`$(${JSON.stringify(s)}).click()`); await sleep(250); };
await att("!!$('#tCren')"); await m('monAgenda()'); await att("!!$('#jListe')"); await m(`(()=>{A_.date=${JSON.stringify(await ev('J'))};return ecranAgenda()})()`); await sleep(700); await shot('01-echelle');
await m("window.zb=(id)=>$('#jListe [data-r=\"'+id+'\"]').closest('.ag-l').getBoundingClientRect();window.zh=(id)=>zb(id).height;window.pres=(a,b)=>Math.abs(a-b)<.6;1");
await ok(m, 'document.documentElement.scrollWidth<=innerWidth', 'pas de débordement');
await ok(m, '!/MOTIF/.test(document.body.innerText)', 'pas de motif');
// Hauteurs
await ok(m, "['f30','d1','d2','an'].every(i=>pres(zh(i),zh('e30')))||['e30','f30','d1','d2','an'].map(zh).join()", 'même durée : même hauteur, seul, en colonne ou annulé');
await ok(m, "pres(zh('e60'),2*zh('e30'))&&pres(2*zh('e15'),zh('e30'))||[zh('e15'),zh('e30'),zh('e60')].join()", '15, 30 et 60 minutes proportionnels');
await ok(m, "pres($('[data-groupe]').getBoundingClientRect().height,zh('e30'))", 'séance à quatre : même hauteur');
await ok(m, "(()=>{const u=zh('e30')/30,o=zb('e30').top;return [['e60',30],['e15',90],['f30',120],['d1',180],['d2',195],['an',480]].every(([i,n])=>pres(zb(i).top-o,n*u))})()", 'chaque rendez-vous à sa place dans la journée, vides compris');
await ok(m, "(()=>{const l=$$('[data-libre]').filter(b=>!b.classList.contains('court')&&!b.classList.contains('cote'));return l.length>3&&l.every(b=>pres(b.getBoundingClientRect().height,zh('e30')))})()", 'demi-heures libres : même hauteur');
// Rendez-vous décalés
await ok(m, "(()=>{const a=zb('d1'),b=zb('d2');return a.right<=b.left+1&&pres(b.top-a.top,a.height/2)})()", 'décalés d’un quart d’heure : deux colonnes');
await ok(m, "(()=>{const t=$('#jListe').innerText;return !/11:15/.test(t)&&/11:00/.test(t)||t})()", 'quart d’heure non écrit');
// Créneaux libres
await ok(m, "(()=>{const b=$('[data-libre=\"09:45\"]');return !!b&&b.innerText.trim()===''&&pres(b.getBoundingClientRect().height,zh('e15'))})()", 'quart d’heure libre : vide à l’échelle, sans texte');
await ok(m, "(()=>{const l=$$('#jListe .ag-l').map(x=>x.getBoundingClientRect());return l.every((a,i)=>l.every((b,k)=>k<=i||a.bottom<=b.top+.6||b.bottom<=a.top+.6||a.right<=b.left+.6||b.right<=a.left+.6))})()", 'aucune case sur une autre');
await ok(m, "(()=>{const b=$('[data-libre=\"16:00\"]');return !!b&&b.classList.contains('cote')})()", 'rendez-vous annulé : horaire repris à côté');
await clic('[data-libre="10:30"]'); await att("!!$('#fOk')"); await ok(m, "(()=>{const e=$('#ecran');return [...e.querySelectorAll('input,select')].some(x=>x.value==='10:30')||[...e.querySelectorAll('input,select')].map(x=>x.id+'='+x.value).join()})()", 'horaire libre touché : bon horaire'); await m('retour()'); await att("!!$('#jListe')"); await sleep(400);
// Séance à quatre
await ok(m, "/15:00/.test($('#jListe').innerText)", 'séance : heure affichée'); await clic('[data-groupe]'); await shot('02-seance'); await ok(m, "document.querySelectorAll('.feuille [data-r]').length===4", 'séance : liste des patients'); await clic('.feuille [data-fm=x]');
// Heure actuelle, à l'échelle
await ev("(async()=>{AG.rdv.push({...zr('j1',0,'10:00',60),date:D.today()});agIndex();await agEnregistrer()})()");
await m("Date.prototype.getHours=()=>10;Date.prototype.getMinutes=()=>30;A_.date=isoAuj();ecranAgenda()"); await sleep(900); await shot('03-maintenant');
await ok(m, "(()=>{const a=zb('j1'),t=$('#jMnt').getBoundingClientRect().top;return Math.abs(t-(a.top+a.height/2))<1.5||[t,a.top,a.height].join()})()", 'heure actuelle au milieu du rendez-vous en cours');
await ok(m, "!!$('[data-r=j1]')&&!$('.venu')", 'rendez-vous en cours : pas de case « venu »');
// Suivi d'absence : secrétariat, en personne ou par téléphone (réponses du PC simulées)
await m("window.zEnv=[];window.zApi=agApi;window.agApi=async(c)=>{if(c.action==='absSuivi')return{titre:'Essai',appels:1,attente:0,patients:[{id:'x1',nom:'ZTEST Paul',tels:['0400000000'],rdvs:['lundi 9:00'],genre:'non',etat:'À appeler',detail:'',appel:true,main:false,parMain:false,sms:false}]};if(c.action==='absPrevenu'){zEnv.push([c.patientId,c.oui,c.moyen].join());return{ok:true}}return zApi(c)};aller(ecranAbsenceSuivi,'op1')"); for (let i = 0; i < 40 && await m("!!$('.ab-sec')") !== true; i++) await sleep(150); await shot('04-secretariat');
await ok(m, "/Secrétariat/.test($('.ab-sec').innerText)&&document.querySelectorAll('.ab-sec .btn').length===2", 'Secrétariat : deux boutons'); await ok(m, 'document.documentElement.scrollWidth<=innerWidth', 'suivi : pas de débordement');
await clic('[data-moyen="pers"]'); await sleep(300); await clic('[data-moyen="tel"]'); await sleep(300); await ok(m, "zEnv.join('|')==='x1,true,pers|x1,true,tel'||zEnv.join('|')", 'moyen envoyé au PC'); await m('window.agApi=zApi;1');
await ev("(async()=>{const r=AG.rdv.find(r=>r.id==='an');r.annulationId='op1';r.annulePar='cabinet';r.annuleLe=agNow();agIndex();await agEnregistrer()})()");
await m("agApi({action:'absPrevenu',op:'op1',patientId:"+JSON.stringify(await ev("AG.rdv.find(r=>r.id==='an').patientId"))+",oui:true,moyen:'pers'}).then(()=>1,e=>e.message)"); await sleep(400);
await ok(ev, "(()=>{const r=AG.rdv.find(r=>r.id==='an');return !!r.absPrevenu&&r.absMoyen==='pers'||[r.absPrevenu,r.absMoyen].join()})()", 'PC : prévenu en personne');
v(t.erreurs.length === 0 || t.erreurs.join('\n'), 'aucune erreur sur le téléphone');
bilan();
