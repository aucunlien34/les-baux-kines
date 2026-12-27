// Grandes fenêtres à la hauteur de leur contenu : bouton de validation juste sous la saisie, haut fixe d'un onglet à l'autre
import { ev, shot, ok, sleep, clic, fermerTout, bilan } from '../harnais.mjs';
const f = "[...document.querySelectorAll('.overlay')].pop().querySelector('.modal')";
// Vide sous le dernier élément visible du contenu
const vide = `(()=>{const m=${f},b=m.querySelector('.body'),r=b.getBoundingClientRect(),bas=Math.max(...[...b.querySelectorAll('*')].filter(e=>e.offsetParent&&e.getBoundingClientRect().height).map(e=>e.getBoundingClientRect().bottom)),o=m.getBoundingClientRect();return {vide:Math.round(r.bottom-bas),h:Math.round(o.height),haut:Math.round(o.top),bas:Math.round(innerHeight-o.bottom),defile:b.scrollHeight>b.clientHeight+1}})()`;
const juste = async (nom) => { const v = JSON.parse(await ev(`JSON.stringify(${vide})`)); console.log(nom, JSON.stringify(v)); await ok(`(()=>{const v=${vide};return v.haut>=15&&v.bas>=15&&(v.defile||v.vide<=60||v.h<=360)||v})()`, nom + ' : pas de grand vide'); };
await ev("(async()=>{S.data.settings.rappels={...rpReglages(),sms:true,mail:true};AG.patients[0].tel='0639980001';AG.patients[0].email='a@example.com';AGV.date=D.today();AGV.vue='cabinet';go('agenda');render();window.PA=AG.patients[0];window.RV=AG.rdv.find(r=>r.type!=='perso'&&agActif(r)&&agPatient(r.patientId))})()"); await sleep(900);
await ev('ouvrirAbsenceImprevue()'); await sleep(700); await shot('01-annulation'); await juste('Annulations'); await ok(`${f}.offsetHeight<460`, 'formulaire court : fenêtre courte'); await fermerTout();
await ev("ouvrirRappels('liste')"); await sleep(1000); await juste('Rappels, à prévenir'); await shot('02-rappels');
for (const o of ['historique', 'reglages', 'messages', 'compte', 'liste']) { await clic(`[data-rg="${o}"]`); await sleep(400); await juste('Rappels, ' + o); await shot('03-' + o); }
await ev("window.z_h=" + f + ".getBoundingClientRect().top"); await clic('[data-rg="compte"]'); await sleep(300); await ok(`Math.abs(${f}.getBoundingClientRect().top-z_h)<1`, 'onglet plus court : le haut ne bouge pas'); await fermerTout();
await ev("ouvrirRdv({praticienId:agPraticiens()[0].id,date:D.addDays(D.today(),2),heure:'10:00'})"); await sleep(900); await juste('Nouveau rendez-vous'); await shot('04-nouveau'); await clic('[data-rg="chro"]'); await sleep(400); await juste('Chronique'); await fermerTout();
await ev('ouvrirRdv(RV)'); await sleep(900); for (const o of ['rdv', 'fiche', 'liste', 'histo', 'actions']) { await clic(`[data-rg="${o}"]`); await sleep(350); await juste('Rendez-vous, ' + o); await shot('05-' + o); } await fermerTout();
await ev("ouvrirPatient(PA,{onglet:'fiche'})"); await sleep(800); await juste('Fiche patient'); await shot('06-patient'); await fermerTout();
await ev('ouvrirMessage(PA)'); await sleep(600); await juste('Message'); await shot('07-message'); await fermerTout();
await ev('ouvrirCreneauLibre()'); await sleep(900); await juste('Trouver un créneau'); await shot('08-creneau'); await fermerTout();
await ev('ouvrirReglagesAgenda()'); await sleep(700); for (const o of await ev("RG_CATS.map(c=>c[0]).filter(c=>c!=='rappels')")) { await clic(`[data-rg="${o}"]`); await sleep(300); await juste('Réglages, ' + o); } await shot('08b-reglages'); await fermerTout();
await ev("document.body.classList.add('sombre')"); await ev('ouvrirAbsenceImprevue()'); await sleep(500); await shot('09-sombre'); await fermerTout();
// Notification : ni sur le bouton de validation, ni un obstacle au clic
await fermerTout(); await ev("ouvrirRdv(AG.rdv.find(r=>r.patientId))"); await sleep(600);
await ev("toast('Essai de notification assez longue','ok',[['Annuler',()=>{window.zAnn=1}]]);toast('Seconde notification','ok')"); await sleep(300); await shot('90-notification');
await ok("(()=>{const b=$$('.overlay footer [data-ok]').pop().getBoundingClientRect();return $$('.toast').length>=2&&$$('.toast').every(t=>{const r=t.getBoundingClientRect();return r.right<b.left||r.left>b.right||r.bottom<b.top||r.top>b.bottom})})()", 'notification : jamais sur « Enregistrer »');
await ok("(()=>{const r=$$('.toast span').pop().getBoundingClientRect(),e=document.elementFromPoint(r.x+4,r.y+4);return !e.closest('.toast')})()", 'notification : le clic passe au travers');
await clic('.toast button'); await ok("window.zAnn===1", 'notification : son bouton répond');
bilan();
