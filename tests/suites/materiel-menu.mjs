// 2.42.0 : matériel au clic droit sur un rendez-vous ; liste « Choisir le matériel » jamais coupée par la fenêtre
import { ev, ok, shot, sleep, clic, fermerTout, bilan } from '../harnais.mjs';
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];S.data.absences=[];const a=S.data.settings.agenda;a.jours=[0,1,2,3,4,5,6];a.horaires={};a.creneaux=[];
a.materiels=[{id:'m1',nom:'Onde de choc',quantite:1,couleur:'#2a7de1'},{id:'m2',nom:'Pressothérapie',quantite:1,duree:45,couleur:'#c0392b'},...Array.from({length:14},(_,i)=>({id:'x'+i,nom:'Appareil '+(i+1),quantite:1}))];
window.K=agPraticiens().map(t=>t.id);window.J=D.addDays(D.today(),14);while(D.parse(J).getDay()!==1||D.holidayName(J))J=D.addDays(J,1);['ROCHE','POUJOL','FABRE'].forEach((n,i)=>AG.patients.push({id:'z'+i,nom:n,prenom:'Test',tel:'063998001'+i,maj:agNow()}));
const r=(id,k,p,h,x={})=>AG.rdv.push({id,praticienId:K[k],patientId:p,type:'',date:J,heure:h,duree:30,motif:'',note:'',materiels:[],statut:'',maj:agNow(),...x});r('a',0,'z0','10:00');r('b',1,'z1','10:00',{materiels:['m1']});r('c',0,'z2','10:30');r('p',2,'','10:00',{type:'perso',libelle:'Réunion'});
agIndex();await persist();await agEnregistrer();AGV.date=J;AGV.vue='cabinet';AGV.onglet='agenda';go('agenda')})()`); await sleep(1000);
const R = (id) => `AG.rdv.find(r=>r.id==='${id}')`, etat = (id) => `[(${R(id)}.materiels||[]).join('+'),${R(id)}.duree].join()`;
const menu = async (id) => { await ev(`$('[data-rdv="${id}"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:500,clientY:300}))`); await sleep(200); };
const mat = async (id, m) => { await menu(id); await clic('.menu-rdv [data-mr="mat"]'); await sleep(200); if (m) { await clic(`.menu-mat [data-mr="${m}"]`); await sleep(600); } };
await menu('b'); await shot('01-menu'); await ok(`$('.menu-rdv [data-mr="mat"] span').textContent==='Onde de choc'`, 'le matériel du rendez-vous est rappelé');
await mat('a'); await shot('02-sous-menu'); await ok("$$('.menu-mat [data-mr]').length===16&&!$('.menu-mat .on')&&$('.menu-mat [data-mr=m2] span').textContent==='45 min'&&!$('.menu-mat [data-mr=m1] span')", 'tous les matériels, durée annoncée si elle change');
await ok("(()=>{const m=$('.menu-mat').getBoundingClientRect();return m.top>=0&&m.bottom<=innerHeight})()", 'sous-menu entier dans l’écran');
await clic('.menu-mat [data-mr="x3"]'); await sleep(600); await ok(`${etat('a')}==='x3,30'||${etat('a')}`, 'matériel ajouté'); await ok(`$('[data-rdv="a"]').classList.contains('avec-mat')`, 'visible sur le planning');
await mat('a', 'x3'); await ok(`${etat('a')}===',30'||${etat('a')}`, 'recliqué : retiré');
await mat('a', 'm1'); await ok("!!$('.overlay')&&/Onde de choc déjà utilisé/.test($('.overlay').textContent)", 'appareil déjà pris : avertissement'); await shot('03-conflit'); await ok(`${etat('a')}===',30'`, 'rien avant la réponse');
await ev("$$('.overlay button').find(b=>b.textContent.trim()==='Revenir').click()"); await sleep(400); await ok(`${etat('a')}===',30'`, '« Revenir » : inchangé');
await mat('a', 'm1'); await ev("$$('.overlay button').find(b=>b.textContent.trim()==='Mettre quand même').click()"); await sleep(600); await ok(`${etat('a')}==='m1,30'`, '« Mettre quand même »');
await mat('c', 'm2'); await ok(`${etat('c')}==='m2,45'||${etat('c')}`, 'durée du matériel appliquée'); await ev("$$('.toast button').filter(b=>b.textContent==='Annuler').pop().click()"); await sleep(600); await ok(`${etat('c')}===',30'||${etat('c')}`, '« Annuler » : matériel et durée d’avant');
await menu('p'); await ok(`!$('.menu-rdv [data-mr="mat"]')`, 'rendez-vous personnel : pas de matériel'); await ev("$$('.menu-tel').forEach(x=>x.remove())");
// Créneau de matériel : retiré à la main, il ne revient pas en rouvrant et en enregistrant
await ev(`(async()=>{S.data.settings.agenda.creneaux=[{id:'cr',date:J,prat:K[0],a:'10:30',b:'11:00',mat:'x5'}];${R('c')}.materiels=['x5'];await persist();await agEnregistrer();render()})()`); await sleep(500);
await mat('c', 'x5'); await ok(`${etat('c')}===',30'&&${R('c')}.matLibre===true||${etat('c')}`, 'retiré d’un créneau de matériel : retenu'); await mat('c', 'x5'); await ok(`${etat('c')}==='x5,30'&&!${R('c')}.matLibre||${etat('c')}`, 'remis');
// Fenêtre du rendez-vous : liste entière accessible
const liste = "(()=>{const l=$('.mat-choix[open] .mat-liste'),x=l.getBoundingClientRect();l.scrollTop=1e5;const d=[...l.querySelectorAll('input')].pop(),y=d.getBoundingClientRect(),e=document.elementFromPoint(y.left+y.width/2,y.top+y.height/2);return x.top>=0&&x.bottom<=innerHeight&&(e===d||d.closest('label')===e||l.contains(e)&&e.contains(d))||[x.top,x.bottom,innerHeight,e&&e.className].join()})()";
await ev(`ouvrirRdv(${R('a')})`); await sleep(500); await ev("$('.overlay .mat-choix summary').click()"); await sleep(300); await ok(liste, 'fenêtre du rendez-vous : dernier matériel atteint'); await shot('04-liste');
await ev("[...$$('.mat-choix[open] input')].pop().click()"); await sleep(200); await ok("/Appareil 14/.test($('.overlay .mat-pris').textContent)", 'dernier matériel coché'); await fermerTout();
await ev("ouvrirRdv({praticienId:K[0],date:J,heure:'15:00',patientId:'z0'})"); await sleep(500); await ev("$('.overlay .mat-choix summary').click()"); await sleep(300); await ok(liste, 'nouveau rendez-vous : dernier matériel atteint'); await shot('05-nouveau');
await fermerTout(); bilan();
