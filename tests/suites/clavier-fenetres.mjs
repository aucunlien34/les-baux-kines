// Entrée valide la fenêtre, Échap la ferme ; une saisie qui serait perdue est toujours signalée, comme au clic à côté
import { ev, shot, ok, sleep, clic, clicXY, touche, taper, fermerTout, bilan } from '../harnais.mjs';
const FEN = "$$('.overlay:not([hidden])').length", ALERTE = "/Fermer sans enregistrer/.test(($$('.overlay').pop()||{innerText:''}).innerText)";
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];S.data.absences=[];S.data.settings.agenda.jours=[0,1,2,3,4,5,6];S.data.settings.agenda.creneaux=[];S.data.settings.agenda.horaires={};window.K=agPraticiens().map(t=>t.id);window.J=D.addDays(D.today(),9);
const v='2026-01-01T08:00:00.000Z';AG.rdv=[{id:'a',praticienId:K[0],patientId:AG.patients[0].id,type:'',date:J,heure:'10:00',duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:v,maj:v}];await persist();await agEnregistrer();AGV.onglet='agenda';AGV.vue='cabinet';AGV.date=J;go('agenda')})()`); await sleep(800);

// Une fenêtre : rien touché, Échap ferme ; touchée, Échap et clic à côté préviennent
const essai = async (nom, ouvrir, toucher) => {
  await ev(`(()=>{${ouvrir}})()`); await sleep(600); await ok(`${FEN}===1`, nom + ' : ouverte');
  await touche('Escape'); await ok(`${FEN}===0`, nom + ' : rien changé, Échap ferme');
  await ev(`(()=>{${ouvrir}})()`); await sleep(600); await toucher();
  await touche('Escape'); await ok(ALERTE, nom + ' : saisie, Échap prévient');
  await touche('Enter'); await ok(`${FEN}===1`, nom + ' : Entrée revient, rien n’est perdu');
  await clicXY(3, 400); await ok(ALERTE, nom + ' : clic à côté, même alerte'); await clic('.overlay:last-of-type footer [data-ok]'); await sleep(400); await ok(`${FEN}===0`, nom + ' : fermée sur demande');
};
await essai('Créneau', "ouvrirAjoutCreneau({praticienId:K[0],date:J,heure:'15:00'})", () => clic('[data-hp="15"]')); await ok('S.data.settings.agenda.creneaux.length===0', 'Créneau : rien d’enregistré');
await essai('Annulation', "demanderAnnulation([AG.rdv.find(r=>r.id==='a')])", async () => { await clic('#anMotif'); await taper('Grippe'); }); await ok("AG.rdv.find(r=>r.id==='a').statut===''", 'Annulation : rien d’annulé');
await essai('Rappels, réglages', "ouvrirRappels('reglages')", async () => { await clic('#rpSmsLimite'); await taper('9'); });
await ev("ouvrirRappels('liste')"); await sleep(500); await touche('Escape'); await ok(`${FEN}===0`, 'Rappels, liste : Échap ferme sans question');

// Entrée valide
await ev("ouvrirAjoutCreneau({praticienId:K[0],date:J,heure:'15:00'})"); await sleep(500); await clic('[data-hp="15"]'); await touche('Enter'); await sleep(500); await ok(`${FEN}===0&&S.data.settings.agenda.creneaux.length===1`, 'Créneau : Entrée enregistre');
await ev("void demanderAnnulation([AG.rdv.find(r=>r.id==='a')])"); await sleep(600); await shot('01-annulation'); await clic('#anMotif'); await taper('Grippe'); await touche('Enter'); await sleep(800); await ok("AG.rdv.find(r=>r.id==='a').statut==='annule'", 'Annulation : Entrée annule le rendez-vous');
await ev("void ask({title:'Test',message:'x',ok:'Effacer',danger:true,focusCancel:true}).then(x=>{window.z_r=x})"); await sleep(300); await touche('Enter'); await ok('window.z_r===false', 'question à risque : Entrée ne détruit rien');
await fermerTout(); bilan();
