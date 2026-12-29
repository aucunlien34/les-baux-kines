const { ev, shot, v, sleep, clic, clicXY, pos, send, touche, bilan } = await import('../harnais.mjs');
const J = JSON.stringify, ok = async (e, t) => { const x = await ev(e); v(x === true || J(x), t); };
const met = async (s, x) => { await ev(`(()=>{const e=document.querySelector(${J(s)});e.value=${J(x)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(500); };
const lig = (j) => `([...document.querySelectorAll('.rdv-lg')].find(e=>e.querySelector('.rdv-lg-j').innerText==='${j}'))`;
const metL = async (j, k, x) => { await ev(`(()=>{const e=${lig(j)}.querySelector('[data-lgc="${k}"]');e.value='${x}';e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(250); };
// Un horaire dans chacun des n premiers jours proposés, puis « Ajouter »
const choisirJours = async (n) => { for (let i = 0; i < n; i++) { await ev(`document.querySelectorAll('#clRes .cr-jour')[${i}].querySelector('.cr-h').click()`); await sleep(200); } await clic('[data-crok]'); await sleep(500); };
// « Ajouter un jour » passe par le planning
const jour = async (d, h) => { await clic('#rdvPlus'); await sleep(600); await ev(`AGX.deplacer.poser({date:'${d}',heure:'${h}',praticienId:'k-hebrard'});agDeplacerFin()`); await sleep(500); };
await ev("crVue('jour')"); // cet essai lit l'affichage jour par jour
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.settings.agenda.materiels=[{id:'mpis',nom:'Piscine',quantite:5,duree:45,groupe:false,favori:true},{id:'mpre',nom:'Pressothérapie',quantite:1,duree:20,favori:true}];S.data.absences=[];P.get('k-hebrard').surnom='Jojo';agIndex();await agEnregistrer();go('agenda');AGV.onglet='agenda';AGV.vue='cabinet';AGV.date='2027-02-01';render();ouvrirRdv({praticienId:'k-hebrard',date:'2027-02-01',heure:'18:00',patientId:AG.patients[0].id})})()`); await sleep(700);
if (process.env.SOMBRE) await ev("localStorage.setItem('lbk-sombre','1');document.body.classList.add('sombre')");
// --- haut de la fenêtre, surnom
await ok(`(()=>{const y=s=>{const r=document.querySelector(s).getBoundingClientRect();return r.top+r.height/2};return Math.abs(y('#rdvType')-y('[data-opt="dates"]'))<4&&Math.abs(y('#rdvType')-y('[data-opt="cher"]'))<4&&y('#rdvType')<y('#rdvPatient')})()`, 'une seule ligne en haut');
await ok(`document.querySelector('#rdvPrat').selectedOptions[0].text==='Jojo'`, 'surnom dans le menu');
// --- calendrier à la molette
const p = JSON.parse(await ev(`(()=>{const r=document.querySelector('#rdvDate').getBoundingClientRect();return JSON.stringify({x:r.right-18,y:r.top+r.height/2,g:r.left+20})})()`));
await clicXY(p.g, p.y); await ok(`!document.querySelector('.choix-date')`, 'clic dans la date : pas de calendrier'); await clicXY(p.x, p.y); await sleep(300);
await ok(`!!document.querySelector('.choix-date [data-cd="2027-02-01"].on')`, 'icône : notre calendrier'); await shot('01-cal');
const c = await pos('.cd-l'); const vus = new Set();
for (let i = 0; i < 25; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: c.x, y: c.y, deltaX: 0, deltaY: 120 }); await sleep(90); (JSON.parse(await ev(`JSON.stringify([...document.querySelectorAll('.cd-l h5')].map(h=>h.innerText))`))).forEach((x) => vus.add(x)); }
await shot('02-cal-defile'); console.log(await ev(`document.querySelector('[data-cdm]').selectedOptions[0].text+' '+document.querySelector('[data-cdy]').value+' '+document.querySelector('.cd-l').scrollTop`)); v(vus.size > 18 || vus.size, 'molette : les mois s’ajoutent');
await ok(`(()=>{const k=[...document.querySelectorAll('.cd-l section')].map(s=>Number(s.dataset.k));return k.every((x,i)=>!i||x===k[i-1]+1)})()`, 'mois à la suite, sans trou');
for (let i = 0; i < 60; i++) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: c.x, y: c.y, deltaX: 0, deltaY: -120 }); await sleep(40); } await sleep(300);
console.log(await ev(`document.querySelector('[data-cdm]').selectedOptions[0].text+' '+document.querySelector('[data-cdy]').value`)); await ok(`(()=>{const k=[...document.querySelectorAll('.cd-l section')].map(s=>Number(s.dataset.k));return k.every((x,i)=>!i||x===k[i-1]+1)&&Number(document.querySelector('[data-cdy]').value)<2027})()`, 'molette vers le haut');
await touche('Escape'); await ok(`!document.querySelector('.choix-date')&&!!fenHaut()`, 'Échap ferme seulement le calendrier');
await clicXY(p.x, p.y); await sleep(200); await clic('[data-cd="2027-02-08"]'); await ok(`document.querySelector('#rdvDate').value==='2027-02-08'&&!document.querySelector('.choix-date')`, 'jour choisi');
await clicXY(p.x, p.y); await touche('ArrowUp'); await touche('Enter'); await ok(`document.querySelector('#rdvDate').value==='2027-02-01'&&!!fenHaut()`, 'clavier');
// --- recherche : le lundi compte
await met('#rdvSem', '4'); await clic('[data-opt="cher"]'); await sleep(900);
await ok(`document.querySelector('#clNb').value==='2'&&document.querySelector('#clSem').value==='4'&&document.querySelector('#clDe').value==='2027-02-01'&&/dont 1/.test(document.querySelector('#clDeja').innerText)`, 'recherche préremplie : 2 par semaine dont 1'); await shot('03-cher');
await ok(`document.querySelectorAll('#clRes .cr-jour').length>0&&[...document.querySelectorAll('#clRes .cr-jour-t')].every(e=>!/Lundi/.test(e.innerText))`, 'jours proposés : jamais le lundi');
await choisirJours(1); await sleep(500); await ok(`document.querySelectorAll('.rdv-lg').length===2&&document.querySelectorAll('#rdvDates .ag-mc-l').length===8`, '2 séances par semaine pendant 4 semaines');
await clic('[data-opt="cher"]'); await sleep(900); await ok(`document.querySelector('#clNb').value==='3'`, 'suite : 3e séance proposée');
await met('#clNb', '2'); await sleep(500); await ok(`/déjà choisies/.test(document.querySelector('#clRes').innerText)`, '2 demandées, 2 déjà choisies');
await met('#clSem', '6'); await sleep(900); await shot('04-partiel'); console.log(await ev(`document.querySelector('#clRes .cr-jour').innerText.slice(0,80)`));
await choisirJours(2); await sleep(500); await ok(`(()=>{const l=[...document.querySelectorAll('[data-placer]')].map(b=>b.dataset.placer),s={};l.forEach(d=>{const k=Math.floor(D.diffDays('2027-02-01',d)/7);s[k]=(s[k]||0)+1});return JSON.stringify(s)==='{"0":2,"1":2,"2":2,"3":2,"4":2,"5":2}'||JSON.stringify(s)})()`, 'semaines 5 et 6 complétées à 2');
await ev(`fenHaut().close()`); await sleep(300); await ev(`[...document.querySelectorAll('.overlay:not([hidden]) button')].filter(b=>/Fermer sans/.test(b.innerText)).forEach(b=>b.click())`); await sleep(300);
// --- matériel et durée par jour
await ev(`ouvrirRdv({praticienId:'k-hebrard',date:'2027-03-01',heure:'09:00',patientId:AG.patients[0].id})`); await sleep(500); await clic(`(${lig('Lundi')}.querySelector('[data-lgm="mpis"]'))`); await jour('2027-03-04', '09:00');
await ok(`${lig('Jeudi')}.querySelector('[data-lgc="duree"]').value==='30'&&!${lig('Jeudi')}.querySelector('[data-lgm]:checked')`, 'jeudi : sans matériel, durée habituelle');
await clic(`(${lig('Jeudi')}.querySelector('[data-lgm="mpre"]'))`); await metL('Jeudi', 'heure', '11:00'); await met('#rdvSem', '2');
await ok(`${lig('Lundi')}.querySelector('[data-lgc="duree"]').value==='45'&&${lig('Jeudi')}.querySelector('[data-lgc="duree"]').value==='20'`, 'durée d’après le matériel de chaque jour'); await shot('05-materiel');
await ok(`[...document.querySelectorAll('.rdv-lg')].every(b=>[...b.children].every(c=>c.getBoundingClientRect().right<=b.getBoundingClientRect().right+1))`, 'rien ne dépasse');
await clic(`(${lig('Jeudi')}.querySelector('[data-lga]'))`); await sleep(500); await ok(`agDepRdv().duree===20&&agDepRdv().materiels.join()==='mpre'`, 'agenda : durée et matériel de la ligne'); await clic('[data-depnon]'); await sleep(300);
await ev(`document.querySelector('.rdv-cal-t').scrollIntoView()`); await shot('06-dates');
// aller et retour par le planning
await clic('[data-manuel]'); await sleep(500); await clic('[data-sel-valider]'); await sleep(500); await shot('07-planning'); await ev(`fenHaut().ov.querySelector('[data-ok]').click()`); await sleep(900);
await ok(`(()=>{const l=AG.rdv.map(r=>r.date.slice(5)+' '+r.heure+' '+r.duree+' '+r.materiels.join('+')).sort().join();return l==='03-01 09:00 45 mpis,03-04 11:00 20 mpre,03-08 09:00 45 mpis,03-11 11:00 20 mpre'||l})()`, 'planning : durée et matériel gardés'); await ev(`AG.rdv=[];agIndex()`);
await ev(`ouvrirRdv({praticienId:'k-hebrard',date:'2027-03-01',heure:'09:00',patientId:AG.patients[0].id})`); await sleep(500); await clic(`(${lig('Lundi')}.querySelector('[data-lgm="mpis"]'))`); await jour('2027-03-04', '09:00'); await clic(`(${lig('Jeudi')}.querySelector('[data-lgm="mpre"]'))`); await clic('[data-ok]'); await sleep(900);
await ok(`(()=>{const l=AG.rdv.map(r=>r.date.slice(5)+' '+r.heure+' '+r.duree+' '+r.materiels.join('+')).sort().join();return l==='03-01 09:00 45 mpis,03-04 09:00 20 mpre'||l})()`, 'enregistré : durée et matériel par jour');
// existant : inchangé
await ev(`ouvrirRdv(AG.rdv[0])`); await sleep(500); await ok(`document.querySelectorAll('[data-mat]').length===2&&!!document.querySelector('#rdvDuree')&&!document.querySelector('#rdvOpts')`, 'rendez-vous existant'); await shot('08-existant');
bilan();
