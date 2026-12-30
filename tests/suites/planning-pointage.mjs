// Planning : date unique, vues et onglets échangés, note ; pointage numéroté dans l'ordre du temps, « Voir les rdv pris » ; fiche patient, réglages, téléphones
import { ev, taper, shot, ok, sleep, clic, clicXY, mettre, survol, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const pointer = async (date, h) => { const p = JSON.parse(await ev(`(()=>{const c=document.querySelector('.ag-col[data-date="${date}"]'),k=document.querySelector('#agCorps');k.scrollTop=Math.max(0,(agMin('${h}')-agBornes()[0])*AG_PX-150);const r=c.getBoundingClientRect();return JSON.stringify({x:r.x+r.width/2,y:r.y+(agMin('${h}')-agBornes()[0])*AG_PX+4})})()`)); await clicXY(p.x, p.y); await sleep(400); };
const nums = "[...document.querySelectorAll('.ag-sel')].map(e=>{const s=AGV.selection.slots[e.dataset.slot];return e.querySelector('b').textContent+':'+s.date.slice(5)+' '+s.heure}).sort().join()";
const lignes = "[...document.querySelectorAll('.rdv-lg')].map(b=>['date','heure','duree'].map(k=>b.querySelector('[data-lgc=\"'+k+'\"]').value).join(' ')).sort().join()";
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.notes=[];const A=S.data.settings.agenda;A.horaires={};A.creneaux=[];A.jours=[1,2,3,4,5];S.data.absences=[];window.ZP=AG.patients[0];ZP.tel='0639980001';ZP.tel2='';window.ZK=agPraticiens()[0].id;
AG.rdv.push({id:'z1',praticienId:ZK,patientId:ZP.id,type:'',date:'2027-03-10',heure:'09:00',duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:agNow(),maj:agNow()});agIndex();await agEnregistrer();AGV.onglet='agenda';AGV.vue='cabinet';AGV.prat=ZK;AGV.date='2027-03-10';go('agenda')})()`); await sleep(900);

// 1. En-tête
await shot('01-entete');
await ok("(()=>{const t=document.querySelector('.ag-titre'),i=document.querySelector('#agDate');return /10 mars 2027/i.test(t.textContent)&&+getComputedStyle(t).fontWeight>=700&&getComputedStyle(i).opacity==='0'})()", 'une seule date affichée, en gras');
await ok("!!document.querySelector('.ag-barre [data-vue=cabinet].on')&&!!document.querySelector('.ag-nav [data-onglet=patients]')&&!document.querySelector('.ag-barre [data-onglet]')&&!document.querySelector('.ag-nav [data-vue]')", 'vues en haut, onglets à côté de la date');
await clic('.ag-cal'); await sleep(300); await shot('02-calendrier'); await ok("!!document.querySelector('.choix-date')", 'l’icône ouvre le petit calendrier');
await clic('.choix-date [data-cd="2027-03-12"]'); await sleep(400); await ok("AGV.date==='2027-03-12'&&/12 mars/.test(document.querySelector('.ag-titre').textContent)", 'date choisie : planning à ce jour');
await clic('[data-vue="semaine"]'); await sleep(300); await ok("AGV.vue==='semaine'&&document.querySelector('.ag-barre [data-vue=semaine]').classList.contains('on')&&document.querySelectorAll('[data-vue].on').length===1", 'vue changée, bouton à jour');
for (const o of ['patients', 'chroniques']) { await clic(`[data-onglet="${o}"]`); await sleep(400); await ok(`AGV.onglet==='${o}'&&!document.querySelector('[data-vue]')&&document.querySelectorAll('[data-onglet=agenda]').length===1`, o + ' : retour possible'); await clic('[data-onglet="agenda"]'); await sleep(400); await ok("AGV.onglet==='agenda'&&!!document.querySelector('.ag-grille')", 'revenu à l’agenda'); }
// 2. Note, centrée
await clic('[data-vue="cabinet"]'); await sleep(300);
await ok("[...document.querySelectorAll('button.ag-plus')].every(b=>{const r=b.getBoundingClientRect(),s=b.firstElementChild.getBoundingClientRect();return b.textContent==='📝'&&Math.abs(r.x+r.width/2-s.x-s.width/2)<1.5&&Math.abs(r.y+r.height/2-s.y-s.height/2)<2})", 'icône note centrée partout');

// 3. Pointage
await ev("(()=>{AGV.vue='jour';AGV.date='2027-03-08';render();ouvrirRdv({patientId:ZP.id,praticienId:ZK,date:'2027-03-08'})})()"); await sleep(500); await clic('[data-manuel]'); await sleep(500);
await pointer('2027-03-12', '10:00'); await pointer('2027-03-11', '14:00'); await pointer('2027-03-11', '11:00'); await shot('03-pointage');
await ok(`(${nums})==='1:03-11 11:00,2:03-11 14:00,3:03-12 10:00'||${nums}`, 'numéros dans l’ordre du temps');
await ok("(()=>{const b=document.querySelector('.ag-bandeau-sel').innerText;return b.indexOf('Annuler')<b.indexOf('Voir les rdv pris')&&b.indexOf('Voir les rdv pris')<b.indexOf('3 rendez-vous pointés')})()", '« Voir les rdv pris » entre Annuler et le compte');
await mettre('#selDuree', '45'); await clic('[data-inc]'); await sleep(300); await clic('[data-sel-voir]'); await sleep(600); await shot('04-voir');
const TROIS = '2027-03-11 11:00 45,2027-03-11 14:00 45,2027-03-12 10:00 45';
await ok(`(${lignes})==='${TROIS}'||${lignes}`, 'les trois rendez-vous, avec leur durée'); await ok("document.querySelector('[data-opt=dates]').classList.contains('on')&&!!document.querySelector('.overlay:not([hidden]) .ag-patient-carte')&&!AGV.selection", 'Dates et heures, avec le patient'); await sansDebord('rien ne dépasse');
await mettre('#rdvNote', 'essai'); await clic('[data-manuel]'); await sleep(500);
await ok("AGV.selection.slots.length===3&&AGV.selection.duree===45&&AGV.selection.patientId===ZP.id&&AGV.selection.vueAvant==='jour'&&AGV.vue==='semaine'&&AGV.date==='2027-03-15'", 'retour au planning, au même endroit, rien de perdu');
await clic('[data-dec]'); await sleep(300); await pointer('2027-03-09', '15:00'); await ok(`(${nums}).startsWith('1:03-09 15:00,2:03-11 11:00')||${nums}`, 'pointé avant les autres : numéro 1');
await clic('[data-sel-voir]'); await sleep(500); await ok(`(${lignes})==='2027-03-09 15:00 45,${TROIS}'||${lignes}`, 'deuxième aller : ni perte ni doublon'); await ok("document.querySelector('#rdvNote').value==='essai'", 'note gardée');
await clic('.modal footer [data-ok]'); await sleep(1000); await ok("(()=>{const l=AG.rdv.filter(r=>r.id!=='z1');return l.length===4&&l.every(r=>r.patientId===ZP.id&&r.duree===45&&r.note==='essai')&&AGV.vue==='jour'})()", 'quatre rendez-vous enregistrés, vue d’avant revenue'); await fermerTout();
// Aucun rendez-vous pointé
await ev("ouvrirRdv({patientId:ZP.id,praticienId:ZK,date:'2027-03-16'})"); await sleep(400); await clic('[data-manuel]'); await sleep(400); await clic('[data-sel-voir]'); await sleep(500); await ok("!!document.querySelector('.overlay:not([hidden]) .ag-patient-carte')&&document.querySelectorAll('.rdv-lg').length===0&&/Aucune date choisie/.test(document.querySelector('#rdvLignes').innerText)", 'rien de pointé : aucune date, le patient est gardé'); await fermerTout();

// 4. Fiche patient
await ev('ouvrirPatient(ZP)'); await sleep(400); await shot('05-fiche'); await ok("document.querySelector('.rg-fiche [data-rg]').innerText.trim()==='Nouveau rdv'&&document.querySelector('.rg-fiche [data-rg].on').dataset.rg==='liste'", '« Nouveau rdv » en premier, liste affichée');
await clic('[data-rg="fiche"]'); await clic('#ptAdr'); await taper('à enregistrer');
await clic('[data-rg="nouveau"]'); await sleep(600); await shot('06-nouveau'); await ok("(()=>{const o=fenHaut().ov;return o.querySelector('[data-opt=cher]').classList.contains('on')&&!!o.querySelector('.ag-patient-carte')})()", '« Trouver un créneau » pour ce patient'); await ok("/à enregistrer/.test(agPatient(ZP.id).adresse)", 'fiche modifiée : enregistrée avant'); await fermerTout();

// 5. Réglages : Envoi des rappels
await ev('ouvrirReglagesAgenda()'); await sleep(400); await mettre('#rgDuree', '45'); await clic('[data-rg="rappels"]'); await sleep(900); await shot('07-rappels'); await ok("S.data.settings.agenda.duree===45&&fenHaut().nav.cle==='rappels'", 'réglages des rappels ouverts directement, saisie gardée'); await fermerTout();

// 6. Téléphones
await ev("(()=>{AGV.vue='cabinet';AGV.date='2027-03-10';render()})()"); await sleep(400); await survol('.ag-ev[data-rdv="z1"]'); await sleep(500); await shot('08-survol'); await ok("parseFloat(getComputedStyle(document.querySelector('.ag-sv-tel')).fontSize)>=17", 'survol : numéro agrandi');
await ev("ouvrirRdv(AG.rdv.find(r=>r.id==='z1'))"); await sleep(400); await ok("parseFloat(getComputedStyle(document.querySelector('.rdv-tels .ag-tel')).fontSize)>=17", 'fiche du rendez-vous : numéro agrandi'); await fermerTout();
// Plein écran : les vues restent là
await clic('[data-plein]'); await sleep(1200); await shot('09-plein'); await ok("!!document.querySelector('.ag-nav [data-vue=cabinet]')&&document.querySelectorAll('[data-vue]').length===3", 'plein écran : vues dans l’en-tête'); await ev('agPleinEcran(false)'); await sleep(1000); await ok("!!document.querySelector('.ag-barre [data-vue]')", 'retour normal');
bilan();
