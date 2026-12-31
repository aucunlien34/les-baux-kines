// 2.43.0 : la chronique appartient au rendez-vous (premier onglet), avec ou sans date de fin ; plus de bandeau ni d'étiquette de patient
import { ev, ok, shot, sleep, clic, mettre, fermerTout, bilan } from '../harnais.mjs';
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];S.data.absences=[];const a=S.data.settings.agenda;a.jours=[0,1,2,3,4,5,6];a.horaires={};a.creneaux=[];window.K=agPraticiens().map(t=>t.id);window.J=D.addDays(D.today(),7);while(D.parse(J).getDay()!==2||D.holidayName(J))J=D.addDays(J,1);
AG.patients.forEach(p=>{p.chronique=false});AG.patients.slice(0,40).forEach(p=>{p.chronique=true;p.kineId=''});['ROCHE','POUJOL','FABRE'].forEach((n,i)=>AG.patients.push({id:'z'+i,nom:n,prenom:'Test',tel:'063998001'+i,maj:agNow()}));
const r=(id,k,p,d,h)=>AG.rdv.push({id,praticienId:K[k],patientId:p,type:'',date:d,heure:h,duree:30,motif:'',note:'',materiels:[],statut:'',maj:agNow()});r('a',0,'z0',J,'10:00');r('b',1,'z1',J,'11:00');r('g',1,'z2',D.addDays(J,14),'11:00');
agIndex();await persist();await agEnregistrer();AGV.date=J;AGV.vue='cabinet';AGV.onglet='chroniques';go('agenda')})()`); await sleep(900);
await ok("!$('.ch-sans')&&!$('[data-chsans]')&&!$$('.notice').some(e=>e.offsetHeight>40)", '40 patients étiquetés sans créneau : aucun bandeau'); await shot('01-chroniques');
await ev("AGV.onglet='agenda';render()"); await sleep(400);
const L = (p) => `AG.rdv.filter(r=>r.patientId==='${p}'&&agActif(r)).sort((a,b)=>a.date<b.date?-1:1)`, ouvrir = async (id) => { await ev(`ouvrirRdv(AG.rdv.find(r=>r.id==='${id}'))`); await sleep(500); }, ok1 = async () => { await clic('.overlay [data-ok]'); await sleep(900); };
// Sans fin
await ouvrir('a'); await ok("$('#rdvChIci').offsetParent!==null&&!$('#rdvChIci').checked&&$('#rdvChFinL').hidden", 'case visible dès l’ouverture du rendez-vous');
await clic('#rdvChIci'); await ok("$('#rdvChaque').checked&&!$('#rdvChFinL').hidden&&!$('#rdvChSans').hidden", 'cochée : date de fin facultative'); await shot('02-case'); await ok1();
await ok(`(()=>{const l=${L('z0')};return l.length>=22&&l.every(r=>D.parse(r.date).getDay()===2&&r.heure==='10:00'&&r.praticienId===K[0])&&chDuPatient('z0')[0].fin===''||l.length})()`, 'sans fin : chaque semaine, même jour, même heure, même kiné');
await ev("AGV.date=D.addDays(J,7);render()"); await sleep(400); await ok("(()=>{const c=$('.ag-ev .ag-chro');if(!c)return 'absent';const a=c.getBoundingClientRect(),b=c.closest('.ag-ev').getBoundingClientRect();return a.bottom<=b.bottom&&/sans fin/.test(c.title)})()", 'repère sur la semaine suivante'); await shot('03-semaine-suivante');
// Le temps passe : prolongé tout seul
await ev(`(async()=>{const c=chDuPatient('z0')[0],g=chGen(c.id);window.der=${L('z0')}.pop().date;AG.rdv=AG.rdv.filter(r=>r.date!==der||r.patientId!=='z0');g.jusqua=D.addDays(der,-7);agIndex();await chProlonger()})()`); await sleep(400); await ok(`${L('z0')}.pop().date===der`, 'sans fin : prolongé automatiquement');
await ouvrir('a'); await ok("/Chaque mardi à 10:00/.test($('#rdvCh').textContent)&&/sans fin/.test($('#rdvCh').textContent)&&!$('#rdvChIci')", 'rendez-vous chronique : annoncé sur le premier onglet'); await shot('04-existant'); await clic('#rdvChVoir'); await ok("$('#rdvChro').offsetParent!==null", '« Modifier ou arrêter » : réglages'); await fermerTout();
// Avec fin, et une semaine déjà prise
await ouvrir('b'); await clic('#rdvChIci'); await ok("!$('#rdvChConf').hidden&&/1 semaine en conflit/.test($('#rdvChConf').textContent)||$('#rdvChConf').textContent", 'semaine déjà prise : signalée'); await mettre('#rdvChFinIci', await ev('D.addDays(J,28)')); await ok("$('#rdvChroFin').value===D.addDays(J,28)&&$('#rdvChSans').hidden", 'date de fin prise en compte'); await shot('05-fin'); await ok1();
await ok(`(()=>{const l=${L('z1')};return l.length===4&&l[l.length-1].date===D.addDays(J,28)&&!l.some(r=>r.date===D.addDays(J,14))||l.map(r=>r.date).join()})()`, 'reporté jusqu’à la fin, sauf la semaine prise');
// Nouveau rendez-vous
await ev("ouvrirRdv({praticienId:K[2],date:J,heure:'09:00',patientId:'z2'})"); await sleep(600); await clic('#rdvChIci'); await sleep(200); await shot('06-nouveau'); await ok1(); await shot('06b-notification');
await ok("(()=>{const t=$$('.toast').filter(x=>x.querySelectorAll('button').length>2);return t.length>0&&t.every(x=>x.offsetHeight<170&&x.querySelector('span').offsetWidth>=200&&x.getBoundingClientRect().top>innerHeight/2)||t.map(x=>[x.offsetWidth,x.offsetHeight]).join()})()", 'notification à trois boutons : petite, texte lisible');
await ok("!$$('.toast').some(t=>/[^.][.][.]([^.]|$)/.test(t.querySelector('span').textContent))", 'pas de point en double');
 await ok(`(()=>{const l=${L('z2')}.filter(r=>r.praticienId===K[2]);return l.length>=22&&l.every(r=>r.heure==='09:00'&&D.parse(r.date).getDay()===2)||l.length})()`, 'nouveau rendez-vous chronique'); await fermerTout();
await ev("ouvrirRdv({praticienId:K[2],date:J,heure:'16:00',type:'perso'})"); await sleep(500); await ok("$('#rdvCh').hidden||$('#rdvCh').offsetParent===null", 'personnel : pas de case'); await fermerTout();
// Clic droit
await ev(`(async()=>{AG.patients.push({id:'z3',nom:'GIRARD',prenom:'Test',tel:'0639980019',maj:agNow()});AG.rdv.push({id:'m',praticienId:K[3],patientId:'z3',type:'',date:J,heure:'10:00',duree:30,motif:'',note:'',materiels:[],statut:'',maj:agNow()});agIndex();await agEnregistrer();AGV.date=J;render()})()`); await sleep(500);
const chro = async (k) => { await ev("$('[data-rdv=\"m\"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:500,clientY:200}))"); await sleep(200); await clic('.menu-rdv [data-mr="chronique"]'); await sleep(200); await shot('08-menu'); await clic(`.menu-chro [data-mr="${k}"]`); await sleep(900); };
await chro('infini'); await ok(`(()=>{const l=${L('z3')};return l.length>=22&&l.every(r=>D.parse(r.date).getDay()===2&&r.heure==='10:00')&&!$('.overlay')||l.length})()`, 'clic droit, sans fin : chronique aussitôt, sans fenêtre');
await ev("$$('.toast button').filter(b=>b.textContent==='Annuler').pop().click()"); await sleep(900); await ok(`${L('z3')}.length===1&&!chDuPatient('z3').length`, '« Annuler » : un seul rendez-vous, comme avant');
await chro('fin'); await ok("document.activeElement.id==='chFin'", 'clic droit, jusqu’au : date de fin demandée'); await mettre('#chFin', await ev('D.addDays(J,21)')); await ok1(); await ok(`${L('z3')}.length===4&&${L('z3')}.pop().date===D.addDays(J,21)`, 'clic droit : reporté jusqu’à la date'); await fermerTout();
// Fiche patient
await ev("ouvrirPatient(agPatient('z0'),{onglet:'chro'})"); await sleep(500); await ok("!$('#ptChronique')&&$$('[data-chc]').length===1", 'fiche patient : ses rendez-vous chroniques, sans case'); await shot('07-fiche'); await ok1(); await ok("chDuPatient('z0').length===1", 'fiche enregistrée : report intact'); await fermerTout();
await ev("ouvrirPatient(null)"); await sleep(400); await ok("!!$('#ptNom')&&!$('#ptChronique')", 'nouveau patient : sans case'); await fermerTout();
await ev("AGV.onglet='patients';render()"); await sleep(500); await ok("$$('[data-pat]').filter(t=>/↻/.test(t.textContent)).every(t=>chDuPatient(t.dataset.pat).length)", 'liste des patients : ↻ seulement s’il y a un rendez-vous chronique');
await fermerTout(); bilan();
