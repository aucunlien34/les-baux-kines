process.env.BAC = process.env.BAC || 'bac-412';
const { ev, shot, v, sleep, clic, bilan } = await import('../harnais.mjs');
if (process.env.SOMBRE) await ev("localStorage.setItem('lbk-sombre','1');document.body.classList.add('sombre')");
const ok = async (e, t) => { const x = await ev(e); v(x === true || JSON.stringify(x), t); };
const met = async (s, x) => { await ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(500); };
const bouton = async (t) => { await clic(`([...document.querySelectorAll('.overlay:not([hidden]) button')].filter((b)=>b.innerText.trim()===${JSON.stringify(t)}).pop())`); await sleep(400); };
await ev(`window.z_l=()=>[...document.querySelectorAll('#rdvDates .ag-mc-d')].map(e=>e.innerText.match(/\\d\\d\\/\\d\\d/)[0]+' '+e.innerText.match(/\\d\\d:\\d\\d/)[0]).join()`);
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.absences=[];agIndex();await agEnregistrer();go('agenda');AGV.onglet='agenda';AGV.vue='cabinet';AGV.date='2027-02-02';render();window.z_o=()=>ouvrirRdv({praticienId:'k-hebrard',date:'2027-02-02',heure:'10:00',patientId:AG.patients[0].id});z_o()})()`); await sleep(600);
const poser = async (d, date, h) => { await clic(`[data-placer="${d}"]`); await sleep(500); await ev(`AGX.deplacer.poser({date:'${date}',heure:'${h}',praticienId:'k-hebrard'});agDeplacerFin()`); await sleep(500); };
// Déplacer partout, conservé
await ok(`document.querySelectorAll('[data-placer]').length===1`, 'Déplacer sur une date libre');
await met('#rdvSem', '4'); await ok(`document.querySelectorAll('[data-placer]').length===4`, 'Déplacer sur les 4 dates'); await shot('01-deplacer');
await poser('2027-02-09', '2027-02-10', '11:15'); await poser('2027-02-16', '2027-02-16', '14:00');
await met('#rdvSem', '6'); await ok(`z_l()==='02/02 10:00,10/02 11:15,16/02 14:00,23/02 10:00,02/03 10:00,09/03 10:00'||z_l()`, '6 semaines : déplacements gardés');
await met('[data-lgc="heure"]', '09:00'); await met('#rdvSem', '2'); await ok(`z_l()==='02/02 09:00,10/02 11:15'||z_l()`, '2 semaines : seulement ceux qui restent');
await met('#rdvFinSoins', '2027-02-23'); await ok(`z_l()==='02/02 09:00,10/02 11:15,16/02 09:00,23/02 09:00'||z_l()`, 'jusqu’au : gardé aussi');
await ev(`fenHaut().close()`); await sleep(300);
// Un horaire dans chacun des n premiers jours proposés, puis « Ajouter »
const choisirJours = async (n) => { for (let i = 0; i < n; i++) { await ev(`document.querySelectorAll('#clRes .cr-jour')[${i}].querySelector('.cr-h').click()`); await sleep(200); } await clic('[data-crok]'); await sleep(500); };
// Cumul
await ev(`crVue('jour')`); await ev(`ouvrirCreneauLibre()`); await sleep(700); await ok(`document.querySelector('#rdvPris').hidden`, 'rien de choisi au départ');
await met('#clDe', '2027-02-02'); const c = async (q) => { await sleep(400); await clic(q); await sleep(400); };
await c('[data-cl="2027-02-02|k-hebrard|08:15"]'); await ok(`z_l()==='02/02 08:15'||z_l()`, 'premier créneau');
await met('#rdvDuree', '45'); await clic('[data-opt="cher"]'); await sleep(500); await ok(`!document.querySelector('#rdvPris').hidden&&document.querySelectorAll('[data-prisx]').length===1&&document.querySelector('#clDuree').value==='45'`, 'rappel du créneau choisi, durée reprise');
await ok(`!document.querySelector('[data-cl^="2027-02-02"]')&&document.querySelectorAll('[data-cl]').length>0`, 'jour déjà choisi : plus proposé'); await clic('[data-opt="dates"]'); await met('[data-lgc="heure"]', '09:00');
await clic('[data-opt="cher"]'); await met('#clDe', '2027-02-04'); await c('[data-cl="2027-02-04|k-hebrard|08:30"]'); await ok(`z_l()==='02/02 09:00,04/02 08:30'&&document.querySelectorAll('.rdv-lg').length===2||z_l()`, 'deuxième créneau ajouté');
await clic('[data-opt="cher"]'); await met('#clDe', '2027-02-09'); await c('[data-cl="2027-02-09|k-hebrard|08:00"]'); await ok(`z_l()==='02/02 09:00,04/02 08:30,09/02 08:00'&&document.querySelectorAll('.rdv-lg').length===2||z_l()`, 'même jour de semaine, autre heure : ajouté');
await clic('[data-opt="cher"]'); await sleep(300); await shot('03-rappel'); await clic('[data-prisx="2027-02-02"]'); await ok(`document.querySelectorAll('[data-prisx]').length===2&&z_l()==='04/02 08:30,09/02 08:00'||z_l()`, 'croix : retiré, la ligne suit');
await clic('[data-prisx="2027-02-04"]'); await clic('[data-prisx="2027-02-09"]'); await ok(`document.querySelector('#rdvPris').hidden`, 'tout retiré');
await met('#clNb', '2'); await met('#clSem', '3'); await sleep(700); await choisirJours(2); await ok(`document.querySelectorAll('.rdv-lg').length===2&&document.querySelectorAll('#rdvDates .ag-mc-l').length===6||z_l()`, 'série : repart de zéro');
await clic('[data-opt="cher"]'); await met('#clNb', '1'); await met('#clSem', '1'); await met('#clDe', '2027-04-07'); await c('[data-cl="2027-04-07|k-hebrard|08:00"]'); await ok(`document.querySelectorAll('#rdvDates .ag-mc-l').length===7`, 'créneau ajouté à une série');
await ev(`(async()=>{const p=AG.patients[0];const i=document.querySelector('#rdvCherche');i.value=p.nom;i.oninput()})()`); await sleep(300); await clic('#rdvRes [data-i]'); const l = await ev('z_l()'); await clic('[data-ok]'); await sleep(800);
await ok(`AG.rdv.map(r=>r.date.slice(8)+'/'+r.date.slice(5,7)+' '+r.heure).join()===${JSON.stringify(l)}&&AG.rdv.every(r=>r.duree===45)||JSON.stringify(AG.rdv)`, 'enregistré tel quel');
bilan();
