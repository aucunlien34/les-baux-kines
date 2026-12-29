const { ev, shot, v, sleep, clic, bilan } = await import('../harnais.mjs');
const ok = async (e, t) => { const x = await ev(e); v(x === true || JSON.stringify(x), t); };
// Un horaire dans chacun des n premiers jours proposés, puis « Ajouter »
const choisirJours = async (n) => { for (let i = 0; i < n; i++) { await ev(`document.querySelectorAll('#clRes .cr-jour')[${i}].querySelector('.cr-h').click()`); await sleep(200); } await clic('[data-crok]'); await sleep(500); };
await ev("crVue('jour')"); // cet essai lit l'affichage jour par jour
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.absences=[];const [A,B]=AG.patients;AG.rdv.push({id:'c1',praticienId:'k-hebrard',patientId:B.id,date:'2027-02-16',heure:'10:00',duree:30,materiels:[],motif:'',note:'',type:'',statut:'',maj:agNow()});agIndex();await agEnregistrer();go('agenda');AGV.onglet='agenda';AGV.vue='cabinet';AGV.date='2027-02-02';render();ouvrirRdv({praticienId:'k-hebrard',date:'2027-02-02',heure:'10:00',patientId:A.id})})()`); await sleep(600);
await ev(`(()=>{const e=document.querySelector('#rdvSem');e.value='3';e.dispatchEvent(new Event('change'))})()`); await sleep(300);
await clic('[data-placer="2027-02-16"]'); await sleep(600);
await ok(`!!AGX.deplacer&&AGX.deplacer.poser instanceof Function`, 'planning ouvert pour la date en conflit');
await ev(`AGX.deplacer.poser({date:'2027-02-17',heure:'11:15',praticienId:'k-hebrard'});agDeplacerFin()`); await sleep(500);
await ok(`[...document.querySelectorAll('#rdvDates .ag-mc-d')].map(e=>e.innerText.match(/\\d\\d\\/\\d\\d.*?\\d\\d:\\d\\d/)[0].slice(0,5)+e.innerText.match(/\\d\\d:\\d\\d/)[0]).join()==='02/0210:00,09/0210:00,17/0211:15'&&!document.querySelector('#rdvDates .acc')`, 'séance déplacée dans la série');
await ev(`(()=>{const e=document.querySelector('[data-lgc="heure"]');e.value='09:00';e.dispatchEvent(new Event('change'))})()`); await ok(`/11:15/.test(document.querySelector('#rdvDates').innerText)&&(document.querySelector('#rdvDates').innerText.match(/09:00/g)||[]).length===2`, 'heure changée : la séance déplacée garde la sienne'); await shot('01');
// chronique cochée puis recherche : un report par jour, pas par date
await clic('[data-rg="chro"]'); await clic('#rdvChaque'); await clic('[data-rg="rdv"]'); await clic('[data-opt="cher"]'); await ev(`(()=>{const s=(q,x)=>{const e=document.querySelector(q);e.value=x;e.dispatchEvent(new Event('change'))};s('#clNb','2');s('#clSem','6')})()`); await sleep(900); await choisirJours(1); await sleep(400);await sleep(500);
await ok(`document.querySelectorAll('#rdvDates .ag-mc-l').length===document.querySelectorAll('.rdv-lg').length`, 'report auto : une date par jour');
await clic('[data-ok]'); await sleep(900); await ok(`AG.chroniques.filter(c=>!c.gen).length>=2&&!fenHaut()`, 'deux reports');
console.log(await ev('JSON.stringify([AG.chroniques.length,AG.chroniques,fenHaut()&&fenHaut().ov.innerText.slice(0,500)])')); await shot('02');
bilan();
