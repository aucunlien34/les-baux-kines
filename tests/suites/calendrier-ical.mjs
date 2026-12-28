// Calendriers partagés iCal : lecture, patients « Prénom N. », sans doublon, sans rappel, changements et retraits
import http from 'node:http';
import { ev, shot, ok, v, sleep, clic, mettre, fermerTout, bilan } from '../harnais.mjs';
const PORT_CAL = 48756 + 10 * (Number(process.env.LBK_VOIE) || 0);
let corps = '', code = 200; const srv = http.createServer((q, r) => { r.statusCode = code; r.setHeader('Content-Type', 'text/calendar'); r.end(corps); }).listen(PORT_CAL, '127.0.0.1');
const url = `http://127.0.0.1:${PORT_CAL}/a.ics`;
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];AG.supprimes={};S.data.settings.agenda.jours=[0,1,2,3,4,5,6];S.data.settings.agenda.ical=undefined;window.K=agPraticiens().map(t=>t.id);window.J=D.addDays(D.today(),1);
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1};const v='2026-01-01T08:00:00.000Z';AG.patients=[{id:'j1',nom:'DUPONT',prenom:'Jean',tel:'0639980001',creeLe:v,maj:v}];
AG.rdv=[{id:'h1',praticienId:K[0],patientId:'j1',type:'',date:J,heure:'09:00',duree:30,statut:'',materiels:[],creeLe:v,maj:v}];agIndex();jmReprendre();JM.delai=300;await persist();await agEnregistrer();AGV.date=J;AGV.vue='cabinet';AGV.onglet='agenda';go('agenda')})()`); await sleep(800);
const J = (await ev('J')).replaceAll('-', ''), J7 = (await ev('D.addDays(J,7)')).replaceAll('-', ''), nom = await ev('P.get(K[1]).prenom+" "+P.get(K[1]).nom');
const e = (uid, t, titre, x = '') => `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART${t.includes('Z') ? ':' : ';TZID=Europe/Paris:'}${t}\r\nDURATION:PT30M\r\nSUMMARY:${titre}\r\n${x}BEGIN:VALARM\r\nSUMMARY:non\r\nEND:VALARM\r\nEND:VEVENT\r\n`;
const cal = (...l) => 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\n' + l.join('') + 'END:VCALENDAR\r\n';
const A = e('u1', `${J}T090000`, 'Jean D.'), B = e('u2', `${J}T100000`, 'RDV Marie-Cl\r\n aire B.'), C = e('u3', `${J}T110000`, 'Réunion d’équipe'), E = e('u4', `${J}T140000`, 'Marie-Claire B.', 'RRULE:FREQ=WEEKLY;COUNT=3\r\n'), G = 'BEGIN:VEVENT\r\nUID:u5\r\nDTSTART;VALUE=DATE:' + J + '\r\nSUMMARY:Congés\r\nEND:VEVENT\r\n';
corps = cal(A, B, C, E, G);
await ev("ouvrirReglagesAgenda('ical')"); await sleep(500); await clic('[data-icp]'); await ev(`(()=>{const c=$('[data-icu]');c.value=${JSON.stringify(url)};c.dispatchEvent(new Event('input',{bubbles:true}))})()`); await mettre('[data-ick="0"]', await ev('K[0]')); await clic('[data-ica]'); await sleep(1500); await shot('01-reglages');
await ok("/5 nouveaux rendez-vous, 1 modifié/.test($('.ic-etat').textContent)||$('.ic-etat').textContent", 'état du calendrier'); await fermerTout();
await ok("AG.rdv.filter(r=>r.date===J&&r.heure==='09:00').length===1&&!!AG.rdv.find(r=>r.id==='h1').ical", 'rendez-vous déjà saisi (Jean DUPONT) : relié, pas doublé');
await ok("AG.patients.length===2&&(()=>{const p=AG.patients[1];return agNomPatient(p)==='Marie-Claire B.'&&p.ical&&agRdvPatient(p.id).length===4})()||JSON.stringify(AG.patients)", 'patient « Marie-Claire B. » : une seule fiche, quatre rendez-vous');
await ok("AG.rdv.filter(r=>r.type==='perso').map(r=>r.libelle).join()==='Réunion d’équipe'", 'sans patient : rendez-vous personnel ; journée entière ignorée');
await ok("fuDoublons().length===0", 'jamais proposé d’office comme doublon');
await ok("rpNonAvertis().length===0&&rpAEnvoyer('sms').length===0", 'pas de rappel en double, personne « à prévenir »'); await ok("(()=>{S.data.settings.agenda.ical.rappels=true;const n=rpAEnvoyer('sms').length;S.data.settings.agenda.ical.rappels=false;return n===3||n})()", 'rappels au choix');
await ev("AGV.date=J;render()"); await sleep(400); await shot('02-agenda');
const n = await ev('JSON.stringify(AG.rdv)'); await ev('icSync()'); await sleep(300); v(await ev('JSON.stringify(AG.rdv)') === n, 'relu sans changement : rien ne bouge'); await sleep(600); await ok("AG.messages.length===0||JSON.stringify(AG.messages)", 'aucun message automatique aux kinés');
// Heure universelle, déplacement, retrait
await ev("AG.rdv.find(r=>r.heure==='11:00').note='gardée'"); corps = cal(A, e('u2', `${J}T113000`, 'Marie-Claire B.'), C, E, G); await ev('icSync()'); await sleep(300);
await ok("AG.rdv.some(r=>r.date===J&&r.heure==='11:30'&&r.type!=='perso')&&!AG.rdv.some(r=>r.heure==='10:00')", 'déplacé dans le calendrier : suivi ici');
corps = cal(A, C, E); await ev('icSync()'); await sleep(300); await ok("(()=>{const r=AG.rdv.find(r=>r.heure==='11:30');return r.statut==='annule'&&aiAAppeler()===0&&rpAPrevenir()===0})()", 'retiré du calendrier : annulé, personne à prévenir');
corps = cal(A, e('u2', `${J}T113000`, 'Marie-Claire B.'), C, E); await ev('icSync()'); await sleep(300); await ok("AG.rdv.find(r=>r.heure==='11:30').statut===''", 'revenu : rétabli');
corps = cal(); await ev('icSync()'); await sleep(300); await ok("AG.rdv.every(r=>r.statut==='')&&Object.values(icEtats()).some(x=>/à confirmer/.test(x.texte))", 'calendrier vide : rien n’est annulé sans confirmation');
code = 404; await ev('icSync()'); await sleep(300); await ok("Object.values(icEtats()).some(x=>x.ko&&/introuvable/.test(x.texte))", 'lien mort : signalé'); code = 200;
corps = 'bonjour'; await ev('icSync()'); await sleep(300); await ok("Object.values(icEtats()).some(x=>/iCal/.test(x.texte))", 'pas un calendrier : signalé'); await ok("api.icalLire('http://example.com/a.ics').then(()=>false,(e)=>/https/.test(e.message))", 'adresse non sécurisée refusée');
// Tout le cabinet
await ok(`icKine('Agenda de ${nom}')===K[1]&&icKine('rien')===''`, 'kiné reconnu dans le texte');
corps = cal(e('w1', `${J7}T090000`, 'Luc M.', `LOCATION:${nom}\r\n`), e('w2', `${J7}T093000`, 'Luc M.')); await ev(`(async()=>{S.data.settings.agenda.ical.liens=[{id:'cab',url:${JSON.stringify(url)},kine:''}];await icSync()})()`); await sleep(500);
await ok("AG.rdv.filter(r=>r.ical&&r.ical.cal==='cab').map(r=>r.praticienId).join()===K[1]&&/1 sans kiné reconnu/.test(icEtats().cab.texte)", 'calendrier du cabinet : kiné reconnu, sinon signalé');
await ok("(()=>{const f=(t)=>{const p=icPatient(t);return p?p.prenom+'|'+p.nom:''};return [f('Jean D.'),f('Séance - Anne-Marie L'),f('DUPONT Jean'),f('Mme Marie DE LA TOUR'),f('Congés'),f('Occupé')].join()==='Jean|D.,Anne-Marie|L.,Jean|DUPONT,Marie|DE LA TOUR,,'||[f('Jean D.'),f('Séance - Anne-Marie L'),f('DUPONT Jean'),f('Mme Marie DE LA TOUR'),f('Congés')].join()})()", 'noms reconnus dans les titres');
await ok("(()=>{const x=icDate('20270104T090000Z');return x.date==='2027-01-04'&&x.min===540-new Date(2027,0,4).getTimezoneOffset()})()", 'heure universelle convertie');
srv.close(); bilan();
