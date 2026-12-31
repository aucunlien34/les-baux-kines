// 2.42.0 : touche Suppr dans un rendez-vous ouvert
import { ev, ok, shot, sleep, touche, fermerTout, bilan } from '../harnais.mjs';
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];S.data.absences=[];const a=S.data.settings.agenda;a.jours=[0,1,2,3,4,5,6];a.horaires={};a.creneaux=[];window.K=agPraticiens()[0].id;window.J=D.addDays(D.today(),14);while(D.holidayName(J))J=D.addDays(J,1);
AG.patients.push({id:'z0',nom:'ROCHE',prenom:'Test',tel:'0639980010',maj:agNow()});['a','b','c'].forEach((id,i)=>AG.rdv.push({id,praticienId:K,patientId:i===2?'':'z0',type:i===2?'perso':'',libelle:i===2?'Réunion':'',date:J,heure:agHm(540+60*i),duree:30,motif:'',note:'à revoir',materiels:[],statut:'',maj:agNow()}));
agIndex();await persist();await agEnregistrer();AGV.date=J;AGV.vue='cabinet';AGV.onglet='agenda';go('agenda')})()`); await sleep(900);
const la = (id) => `!!AG.rdv.find(r=>r.id==='${id}')`, question = "$$('.overlay').some(o=>/Supprimer ce rendez-vous \\?/.test(o.textContent))";
const ouvrir = async (id) => { await ev(`ouvrirRdv(AG.rdv.find(r=>r.id==='${id}'))`); await sleep(500); };
await touche('Delete'); await sleep(200); await ok(`!${question}&&AG.rdv.length===3`, 'planning seul : sans effet');
await ouvrir('a'); console.log('champ actif à l’ouverture :', await ev("document.activeElement.outerHTML.slice(0,90)"));
await touche('Delete'); await sleep(400); await ok(question, 'rendez-vous ouvert : confirmation demandée'); await shot('01-confirmation'); await ok(la('a'), 'rien avant la réponse');
await touche('Escape'); await sleep(400); await ok(`!${question}&&${la('a')}&&!!$('.overlay')`, 'Échap : gardé, fenêtre toujours ouverte');
await ev("$('#rdvNote').focus()"); await touche('Delete'); await sleep(300); await ok(`!${question}`, 'en écrivant une note : sans effet');
await ev("$('#rdvNote').blur();$('[data-rg=\"fiche\"]').click()"); await sleep(300); await touche('Delete'); await sleep(300); await ok(`!${question}`, 'onglet fiche du patient : sans effet');
await ev("$('[data-rg=\"rdv\"]').click()"); await sleep(300); await touche('Delete'); await sleep(400); await ev("$$('.overlay button').filter(b=>b.textContent.trim()==='Supprimer').pop().click()"); await sleep(700);
await ok(`!${la('a')}&&${la('b')}&&!$('.overlay')`, 'confirmé : supprimé, fenêtre fermée, les autres gardés');
await touche('Delete'); await sleep(300); await ok(`!${question}&&${la('b')}`, 'après fermeture : sans effet');
await ouvrir('c'); await ev('document.activeElement.blur()'); await touche('Delete'); await sleep(400); await ok(question, 'rendez-vous personnel aussi'); await touche('Escape'); await sleep(300); await fermerTout();
await ev("ouvrirRdv({praticienId:K,date:J,heure:'15:00',patientId:'z0'})"); await sleep(500); await ev('document.activeElement.blur()'); await touche('Delete'); await sleep(300); await ok(`!${question}`, 'nouveau rendez-vous : sans effet');
await fermerTout(); bilan();
