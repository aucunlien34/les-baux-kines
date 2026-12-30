// Copies d'écran du mode d'emploi : application de test (tests/construire.ps1), base fictive.
// node docs/notice/captures.mjs  → <LBK_TESTS>/notice/*.png, puis node docs/notice/notice.mjs
process.env.BAC = 'notice';
import fs from 'node:fs'; import path from 'node:path';
const { OUT, ev, shot, sleep, send, clic, taper, mettre, fermerTout, telephone, fin, errs } = await import('../../tests/harnais.mjs');
await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1.5, mobile: false });
const net = () => ev("document.querySelectorAll('.toast').forEach(t=>t.remove())"), photo = async (n) => { await net(); await sleep(250); await shot(n); };
const souris = (x, y) => send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
// Partie de l'écran seulement (menus)
const partie = async (n, x, y, width, height) => { await net(); await sleep(250); const q = await send('Page.captureScreenshot', { format: 'png', clip: { x, y, width, height, scale: 1 } }); fs.writeFileSync(path.join(OUT, n + '.png'), Buffer.from(q.result.data, 'base64')); };
const haut = (s) => `.overlay:last-of-type ${s}`;
// Premier mardi à plus d'une semaine : une journée ordinaire et chargée
await ev(`(async()=>{let d=D.addDays(D.today(),8);while(D.parse(d).getDay()!==2)d=D.addDays(d,1);window.J=d;
S.data.settings.rappels={...rpReglages(),sms:true,mail:true,delai:1,smsHeure:'18:00',smsSoir:'',cabinet:'Les Baux Kinés',tel:'04 65 71 00 00'};S.data.settings.rappelsMail={actif:true,host:'smtp.example.com',from:'cabinet@example.com'};
api.mailSend=async()=>({ok:true});await persist();const l=AG.rdv.filter(r=>r.date===J&&agActif(r)&&r.patientId&&!r.domicile&&r.heure>='09:00'&&r.heure<'12:00').sort((a,b)=>a.heure<b.heure?-1:1);
window.R0=l.find(r=>{const p=agPatient(r.patientId);return p.email&&rpMobile(p)&&!p.note})||l[0];
// Un rendez-vous qui a vécu : pris au téléphone, déplacé, rappelé
const jour=(n,h)=>D.addDays(D.today(),n)+'T'+h+':00.000Z';R0.creeLe=jour(-12,'09:20');R0.creePar=agNomPrat(R0.praticienId)+' (téléphone)';R0.histo=[{q:'dep',le:jour(-5,'13:10'),par:'Secrétariat',de:[R0.date,'14:00',R0.praticienId,30],a:[R0.date,R0.heure,R0.praticienId,30]}];
Object.assign(R0,{rappelSms:jour(-1,'09:00'),rappelSmsEtat:'recu',maj:agNow()});agIndex();if(typeof hiPrendre==='function')hiPrendre();await agEnregistrer();go('home')})()`);
await sleep(6000); await photo('pc-accueil');
await ev("AGV.vue='cabinet';AGV.date=J;go('agenda')"); await sleep(1000); await ev("(()=>{const k=$('#agCorps');if(k)k.scrollTop=60})()"); await photo('pc-planning');
// Heures de travail d'un kiné, matériel
await ev("ouvrirHeures({prat:R0.praticienId,date:J})"); await sleep(500); await ev("(()=>{const s=$$('[data-htb]').pop();s.value=[...s.options].map(o=>o.value).filter(h=>h<s.value).slice(-4)[0];s.dispatchEvent(new Event('change',{bubbles:true}))})()"); await photo('pc-heures'); await fermerTout();
await ev("menuPlanning({clientX:560,clientY:170},{praticienId:R0.praticienId,date:J,heure:R0.heure})"); await sleep(300); await partie('pc-menu-libre', 480, 130, 400, 400); await fermerTout();
await ev("ouvrirAjoutCreneau({praticienId:R0.praticienId,date:J,heure:R0.heure})"); await sleep(500); await photo('pc-materiel'); await fermerTout();
// Un nom tapé dans la barre de recherche, avec une action à annuler
await ev("AGV.vue='semaine';AGV.prat=R0.praticienId;go('agenda')"); await sleep(700); await clic("#agCherche"); await taper(await ev("agPatient(R0.patientId).nom")); await sleep(400); await photo("pc-recherche"); await ev("agOublierFrappe();document.activeElement.blur();AGV.vue='cabinet';go('agenda')"); await sleep(400);
const r0 = "AG.rdv.find(r=>r.id===R0.id)";
await ev(`menuRdv({clientX:560,clientY:170},${r0})`); await sleep(300); await partie('pc-menu', 330, 130, 560, 560); await clic('.menu-rdv [data-mr="rappel"]'); await sleep(300); await partie('pc-menu-rappel', 330, 130, 560, 560); await fermerTout();
// Prise de rendez-vous : dates, puis recherche d'un créneau
await ev("(()=>{const p=AG.patients.find(p=>!p.note&&!agRdvPatient(p.id).some(r=>r.date===J)),h=['08:00','08:30','09:30','10:00','10:30','11:30','12:00','14:00','14:30','15:00','16:00','17:00'].find(h=>agPlages(R0.praticienId,J).some(([a,b])=>[a,b].map(x=>typeof x==='number'?x:agMin(x)).every((x,i)=>i?x>=agMin(h)+30:x<=agMin(h)))&&!agConflits({id:'',praticienId:R0.praticienId,date:J,heure:h,duree:30}).length);ouvrirRdv({praticienId:R0.praticienId,date:J,heure:h,patientId:p.id})})()"); await sleep(700); await photo('pc-rdv'); await fermerTout();
await ev("ouvrirRdv({date:D.addDays(J,1),patientId:R0.patientId},{option:'cher'})"); await sleep(1500); await ev("(()=>{for(const [s,v] of [['#clNb','2'],['#clSem','4']]){const e=document.querySelector(s);if(e){e.value=v;e.dispatchEvent(new Event('change',{bubbles:true}))}}})()"); await sleep(1200); await photo('pc-creneau'); await ev("document.querySelector('#clRes').scrollIntoView()"); await sleep(300); await photo('pc-ideale'); await fermerTout();
// Fiche d'un rendez-vous
await ev(`ouvrirRdv(${r0},{onglet:'actions'})`); await sleep(600); await photo('pc-actions'); await clic('[data-rg="liste"]'); await sleep(300); await photo('pc-liste'); await clic('[data-rg="histo"]'); await sleep(300); await photo('pc-historique'); await fermerTout();
await ev(`ouvrirMessage(agPatient(R0.patientId),{canal:'deux',genre:'rappel',rdv:${r0}})`); await sleep(500); await photo('pc-message'); await fermerTout();
ev(`demanderAnnulation([${r0}])`); await sleep(500); await clic('[data-anp="cabinet"]'); await sleep(300); await photo('pc-annulation'); await fermerTout();
await ev('ouvrirAbsenceImprevue({praticienId:R0.praticienId,date:J})'); await sleep(1200); await photo('pc-absence'); await fermerTout();
await ev("(async()=>{rpNoterCartes([{p:1,nom:'',ok:true},{p:2,nom:'',ok:true}]);const h=(m)=>new Date(Date.now()-m*6e4).toISOString();AG.envois.push(...AG.patients.filter(p=>rpMobile(p)).slice(0,90).map((p,i)=>({id:'nt'+i,type:'sms',genre:'libre',patientId:p.id,tel:rpMobile(p),texte:'Bonjour, votre rendez-vous est confirmé.',le:h(i<3?9:4000),maj:h(9),rappelSms:h(i<3?9:4000),rappelSmsSim:i%2+1,rappelSmsEtat:i<3?'envoye':'recu'})));await agEnregistrer()})()"); await ev("ouvrirRappels('liste')"); await sleep(900); await clic('#rpListe tr.rp-g button, #rpListe tr.rp-g .rp-g-t'); await sleep(400); await photo('pc-rappels'); await fermerTout();
await ev("ouvrirReglagesAgenda('messages')"); await sleep(500); await clic('[data-msg="groupe|sms"] summary'); await photo('pc-messages'); await fermerTout();
await ev("S.data.settings.agenda={...S.data.settings.agenda,secretariat:'Accueil du cabinet',secretariatTel:'04 65 71 00 00'};go('annuaire')"); await sleep(400); await clic("[data-tab=secretariat]"); await sleep(400); await photo("pc-secretariat"); await ev("S.data.settings.agenda.secretariat=''");
// Aide et pas à pas
await ev("api.tailscale=async()=>({installe:false});go('parametres',{cat:'aide'})"); await sleep(400); await photo('pc-aide'); await ev("gdOuvrir('logiciel',9).then(()=>1)"); await sleep(500); await photo('pc-pas'); await ev('gdFermer()');
// Chroniques : quatre patients reportés chaque semaine
await ev("(()=>{AGV.prat=R0.praticienId;go('agenda');document.querySelector('[data-onglet=chroniques]').click()})()"); await sleep(700);
await ev(`(async()=>{const l=[];for(const r of AG.rdv.filter(r=>r.praticienId===R0.praticienId&&r.patientId&&agActif(r)&&r.date>=J&&r.date<D.addDays(J,6)&&!r.materiels.length&&!r.domicile).slice(0,9))l.push({id:'nc'+l.length,patientId:r.patientId,praticienId:r.praticienId,jour:D.parse(r.date).getDay(),heure:r.heure,duree:r.duree,materiels:[],debut:r.date,fin:'',maj:agNow(),creePar:'Secrétariat'});AG.chroniques=l;l.forEach(c=>{agPatient(c.patientId).chronique=true});agIndex();await agEnregistrer();await chProlonger();go('agenda');document.querySelector('[data-onglet=chroniques]').click()})()`); await souris(640, 100); await sleep(1400); await photo('pc-chroniques');
// Téléphone
await ev("(async()=>{AG.chroniques=[];agIndex();await agEnregistrer()})()");
const t = await telephone('R0.praticienId'), J = await ev('J'); await sleep(600);
await t.m("document.querySelectorAll('.notice').forEach(x=>x.remove());[...document.querySelectorAll('header *')].filter(x=>!x.children.length&&/PC :/.test(x.textContent)).forEach(x=>{x.textContent='PC : CABINET'})"); await t.photo('tel-accueil'); await t.m('monAgenda()'); await t.attendre("!!$('#jListe')"); await t.m(`(()=>{A_.date='${J}';A_.jour=null;ecranAgenda()})()`); await sleep(1200); await t.photo('tel-agenda');
await t.m(`aller(ecranRdv,${JSON.stringify(await ev('R0.id'))})`); await t.attendre("!!$('#rModif')"); await t.photo('tel-rdv');
await t.m("$('#rModif').click()"); await t.attendre("!!$('#fCren')"); await t.photo('tel-form'); await t.m("$('#fCren').click()"); await t.attendre("!!$('#cRes [data-x]')"); await t.photo('tel-creneau');
console.log(errs.length || t.erreurs.length ? 'ERREURS ' + [...errs, ...t.erreurs].join(' | ') : 'captures faites'); fin(errs.length ? 1 : 0);
