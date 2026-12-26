const { ev, shot, v, sleep, bilan, clic } = await import('../harnais.mjs');
const ok = async (e, x) => { const r = await ev(e); v(r === true || JSON.stringify(r), x); };
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.plages=[['08:00','20:00']];S.data.settings.agenda.debut='08:00';S.data.settings.agenda.fin='20:00';S.data.settings.agenda.creneaux=[];S.data.settings.agenda.jours=[1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];
window.K=agPraticiens().map(t=>t.id);window.LU=D.addDays(chLundi(D.today()),14);agIndex();await persist();await agEnregistrer();AGV.date=LU;AGV.vue='cabinet';AGV.prat=K[0];go('agenda')})()`); await sleep(1200);
const heures = "$$('.ag-heures span').map(s=>s.textContent)";
await ok(`(()=>{const h=${heures};return h[0]==='08:00'&&h[h.length-1]==='19:00'||h.join()})()`, 'journée normale : 08:00 à 20:00');
await ok("(()=>{AGX.scrollGarde=100;render();return Math.abs($('#agCorps').scrollTop-100)<2})()", 'position gardée');
// Nouveau rendez-vous à 21:00
await ev("ouvrirRdv({praticienId:K[0],date:LU,heure:'19:30',patientId:AG.patients[0].id})"); await sleep(900);
for (let i = 0; i < 6; i++) await clic('#rdvLignes [data-hp="15"]');
await ok("$('#rdvHeure').value==='21:00'", '+ six fois : 21:00'); await shot('01-plus');
await ok("[...$('#rdvHeure').options].every((o,i,l)=>!i||l[i-1].value<o.value)", 'heures dans l’ordre');
await ok("/horaires/i.test(document.querySelector('.modal').innerText)", 'hors horaires signalé');
await clic('#rdvLignes .rdv-lg .field:nth-of-type(1)'); await ok("$('#rdvHeure').value==='21:00'", 'le libellé ne change pas l’heure');
await ev("[...document.querySelectorAll('.modal .btn.primary')].find(b=>/Enregistrer/.test(b.innerText)).click()"); await sleep(900);
if (await ev("!!document.querySelector('.overlay:not([hidden])')")) { await shot('02-question'); console.log(await ev("$$('.overlay:not([hidden])').pop().innerText.slice(0,300)")); await clic('.overlay:last-of-type [data-ok]'); await sleep(900); }
await ok("AG.rdv.length===1&&AG.rdv[0].heure==='21:00'&&AG.rdv[0].date===LU", 'rendez-vous à 21:00 enregistré');
await ev("$$('.overlay').forEach(o=>o.remove());FEN.length=0;AGV.date=LU;AGV.vue='cabinet';AGX.scrollGarde=null;render()"); await sleep(400);
await ok(`(()=>{const h=${heures},e=$('.ag-ev').getBoundingClientRect(),z=$('.ag-zone').getBoundingClientRect();return h[h.length-1]==='21:00'&&h[0]==='08:00'&&e.bottom<=z.bottom+1||h.join()})()`, 'grille élargie ce jour-là'); await ev("$('#agCorps').scrollTop=9999"); await shot('03-grille');
await ev("AGV.date=D.addDays(LU,1);render()"); await ok(`(()=>{const h=${heures};return h[h.length-1]==='19:00'||h.join()})()`, 'lendemain : grille normale');
await ev("AGV.date=D.addDays(LU,1);AGV.vue='semaine';render()"); await ok(`${heures}.pop()==='21:00'`, 'semaine concernée élargie'); await ev("AGV.date=D.addDays(LU,8);render()"); await ok(`${heures}.pop()==='19:00'`, 'semaine suivante normale');
// Modifier : 07:30, et position gardée quand la grille s'agrandit vers le haut
await ev("AGV.date=LU;AGV.vue='cabinet';render();ouvrirRdv(AG.rdv[0])"); await sleep(900); await ev("(()=>{const s=$('#rdvHeure');s.value='08:00';s.dispatchEvent(new Event('change',{bubbles:true}))})()"); await clic('.hr-duree [data-hp="-15"]'); await clic('.hr-duree [data-hp="-15"]'); await ok("$('#rdvHeure').value==='07:30'", 'modifier : 07:30'); await shot('04-modifier');
await ok("(()=>{const b=document.querySelector('.modal .body');return b.scrollWidth<=b.clientWidth})()", 'pas de débordement');
await ev("[...document.querySelectorAll('.modal .btn.primary')].find(b=>/Enregistrer/.test(b.innerText)).click()"); await sleep(900); if (await ev("!!document.querySelector('.overlay:last-of-type [data-ok]')")) { await clic('.overlay:last-of-type [data-ok]'); await sleep(700); }
await ev("$$('.overlay').forEach(o=>o.remove());FEN.length=0;AGX.scrollGarde=null;render()"); await sleep(300); await ok(`AG.rdv[0].heure==='07:30'&&${heures}[0]==='07:00'`, 'grille dès 07:00');
await ok("(()=>{AG.rdv[0].heure='10:00';agIndex();render();$('#agCorps').scrollTop=120;AGX.scrollGarde=120;AG.rdv[0].heure='07:30';agIndex();render();return Math.abs($('#agCorps').scrollTop-(120+60*AG_PX))<2||[$('#agCorps').scrollTop,AG_PX].join()})()", 'même endroit affiché malgré l’heure ajoutée');
// Créneau ajouté et chronique
await ev("ouvrirAjoutCreneau({praticienId:K[1],date:LU,heure:'19:30'})"); await sleep(500); for (let i = 0; i < 4; i++) await clic('.field:nth-child(2) [data-hp="15"]'); await ok("$('#crB').value>'20:00'", 'créneau jusqu’après 20:00'); await shot('05-creneau'); await clic('.overlay:last-of-type [data-ok]'); await sleep(800);
await ok(`(()=>{const h=${heures};return h[h.length-1]>='20:00'||h.join()})()`, 'créneau ajouté : grille élargie');
await ev("(async()=>{AG.chroniques.push({id:'ch1',patientId:AG.patients[2].id,praticienId:K[0],jour:1,heure:'20:30',duree:30,debut:D.today(),fin:'',materiels:[],motif:'',note:'',maj:agNow()});agIndex();AGV.prat=K[0];AGV.onglet='chroniques';render()})()"); await sleep(500); console.log('chroniques', await ev(`${heures}.join()`), await ev("$('.ag-corps')?AGV.onglet:'?'")); await ok(`${heures}.pop()==='20:00'`, 'planning chronique élargi'); await shot('06-chroniques');
bilan();
