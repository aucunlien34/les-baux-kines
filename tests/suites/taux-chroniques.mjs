const { ev, shot, v, sleep, bilan } = await import('../harnais.mjs');
const ok = async (e, t) => { const x = await ev(e); v(x === true || JSON.stringify(x), t); };
await ev("go('agenda');AGV.onglet='chroniques';render()"); await sleep(900); await shot('01-base'); console.log(await ev("document.querySelector('.ch-taux').innerText"));
// semaine type connue : lundi 8 h-12 h (8 places), mardi 9 h-10 h (2), mercredi rien ; samedi etc. rien
await ev(`(()=>{const A=S.data.settings.agenda;window.K=agPraticiens()[0].id;A.duree=30;A.horaires={[K]:{1:[['08:00','12:00']],2:[['09:00','10:00']]}};A.multiples=[];A.materiels=[{id:'mp',nom:'Piscine',quantite:5,duree:30,groupe:true,seances:[]}];AG.chroniques=[];const aj=(j,h,o)=>AG.chroniques.push({id:'c'+Math.random(),patientId:AG.patients[AG.chroniques.length].id,praticienId:K,jour:j,heure:h,duree:30,debut:'2026-01-05',fin:'',materiels:[],...o});aj(1,'08:00');aj(1,'09:00');aj(2,'09:00');aj(1,'10:00',{fin:'2026-02-01'});AGV.prat=K;render()})()`); await sleep(600);
await ok("chPlaces(K,1)===8&&chPlaces(K,2)===2&&chPlaces(K,3)===0", 'places : 8, 2, 0');
await ok("document.querySelector('.ch-taux').innerText.replace(/\\s+/g,' ')==='30 % rempli 3/10'||document.querySelector('.ch-taux').innerText", '3 chroniques sur 10 places : 30 % (terminée non comptée)');
await ok("[...document.querySelectorAll('.ch-taux-j')].map(e=>e.innerText).join()==='25 %,50 %'", 'par jour : 25 %, 50 %, rien les jours non travaillés');
await ev("S.data.settings.agenda.multiples=[{prat:K,jour:1,a:'08:00',b:'09:00',places:3}];render()"); await sleep(300); await ok("chPlaces(K,1)===12", 'deux créneaux à 3 patients : 12 places');
await ev("S.data.settings.agenda.multiples=[];S.data.settings.agenda.materiels[0].seances=[{prat:K,jours:[2],horaires:'9h-10h'}];render()"); await sleep(300); await ok("chPlaces(K,2)===10||chPlaces(K,2)", 'piscine en groupe : 5 places par séance'); await shot('02-taux');
await ok("(()=>{const d=D.addDays(chLundi(D.today()),15);return agOuvertures(K,d).every(x=>x.places===5)})()", 'même nombre de places que dans l’agenda');
await ev("S.data.settings.agenda.horaires={[K]:{}};render()"); await sleep(300); await ok("!document.querySelector('.ch-taux')&&!document.querySelector('.ch-taux-j')", 'aucun horaire : pas de taux');
bilan();
