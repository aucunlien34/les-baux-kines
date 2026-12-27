// Places d'un créneau en groupe : réglées au clic droit pour ce créneau, chaque semaine ou un seul jour ; 5 par défaut pour un matériel « en groupe »
import { ev, shot, ok, sleep, clic, fermerTout, bilan } from '../harnais.mjs';
const J = JSON.stringify, ch = async (s, x) => { await ev(`{const s=$(${J(s)});s.value=${J(x)};s.dispatchEvent(new Event('change',{bubbles:true}))}`); await sleep(120); };
const L1 = '2027-01-04', L2 = '2027-01-11'; // deux lundis
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];const A=S.data.settings.agenda;window.K=agPraticiens().map(t=>t.id);A.jours=[1,2,3,4,5];A.horaires={};A.creneaux=[];A.multiples=[];A.materiels=[{id:'mp',nom:'Piscine',quantite:5,duree:30,groupe:true,seances:[{prat:K[0],jours:[1],horaires:'10h-11h'}]},{id:'mo',nom:'Onde',quantite:1,duree:30}];S.data.absences=[];S.data.contrats=[];
window.pl=(d,p=K[0])=>agSeancesGroupe(p,d).map(g=>agHm(g.a)+'-'+agHm(g.b)+'='+g.places).sort().join();window.mk=(id,i,date,x={})=>({id,praticienId:K[0],patientId:AG.patients[i].id,type:'',date,heure:'10:00',duree:30,motif:'',note:'',statut:'',materiels:['mp'],...x});window.plein=(d,x={})=>agConflitsMateriel(mk('',20,d,x)).map(c=>c.quantite).join();
await persist();await agEnregistrer();AGV.onglet='agenda';AGV.vue='cabinet';AGV.date='${L1}';go('agenda')})()`); await sleep(700);
const menu = async (heure = '10:00') => { await ev(`ouvrirAjoutCreneau({praticienId:K[0],date:AGV.date,heure:'${heure}'},agCreneauxIci(K[0],AGV.date,'${heure}').find(c=>c.mat)||null)`); await sleep(400); };
const valider = async () => { await clic('.overlay:last-of-type footer [data-ok]'); await sleep(700); };
await ok(`pl('${L1}')==='10:00-11:00=5'&&chPlaces(K[0],1)>0`, 'au départ : 5 places, celles du matériel');

// Par le vrai menu du clic droit : un seul jour
const [x, y] = JSON.parse(await ev(`(()=>{const c=$('.ag-col[data-prat="'+K[0]+'"]'),[d0]=agBornes(),k=$('#agCorps');k.scrollTop=0;const r=c.getBoundingClientRect();return JSON.stringify([r.right-6,r.top+(600-d0)*AG_PX+4])})()`));
await ev(`document.elementFromPoint(${x},${y}).dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:${x},clientY:${y},button:2}))`); await sleep(400);
await ok("$$('[data-mp^=\"modifier\"]').some(b=>/Piscine \\(5 places\\)/.test(b.innerText))||$$('[data-mp]').map(b=>b.innerText).join('|')", 'clic droit : « Modifier le créneau », avec ses places'); await shot('01-menu');
await ev("$$('[data-mp^=\"modifier\"]').find(b=>/Piscine/.test(b.innerText)).click()"); await sleep(500);
await ok("$('#crNb').value==='5'&&!$('#crNbBloc').hidden&&$('#crNbBloc span').textContent==='Places'&&$('#crNb').options.length===10&&$('#crRep').value==='1'", 'fenêtre : 5 places, modifiables jusqu’à 10'); await shot('02-fenetre');
await ch('#crNb', '3'); await ch('#crRep', ''); await valider();
await ok(`pl('${L1}')==='10:00-11:00=3'&&pl('${L2}')==='10:00-11:00=5'||pl('${L1}')+' / '+pl('${L2}')`, 'ce jour seulement : 3 places, 5 les autres lundis');
await ok("$$('.ag-grp').some(g=>/: 0 \\/ 3 places/.test(g.title))", 'planning : 0 / 3 places'); await shot('03-planning');
await ev(`(async()=>{for(let i=0;i<3;i++)AG.rdv.push(mk('p'+i,i,'${L1}'),mk('q'+i,i+5,'${L2}'));AG.rdv.push(mk('r',9,'${L2}',{praticienId:K[1]}));agIndex();await agEnregistrer();render()})()`); await sleep(300);
await ok(`plein('${L1}')==='3'&&plein('${L2}')===''&&plein('${L1}',{praticienId:K[1]})===''`, '4e patient : complet ce jour-là, pas les autres');
await ok("agZones(K[0],'2027-01-04').filter(z=>z.mat).every(z=>z.places===3)&&$$('.ag-grp.plein').length===1", 'places libres dessinées selon le créneau');
await menu(); await ok("$('#crNb').value==='3'&&$('#crRep').value===''", 'rouvert : 3 places, ce jour'); await ch('#crNb', '8'); await valider();
await ok(`pl('${L1}')==='10:00-11:00=8'&&S.data.settings.agenda.creneaux.length===1&&plein('${L1}')===''`, 'passé à 8 : un seul créneau');
await ev(`(()=>{for(let i=10;i<15;i++)AG.rdv.push(mk('s'+i,i,'${L1}'));agIndex()})()`); await ok(`plein('${L1}')==='8'&&agConflits(mk('',20,'${L1}')).length===0`, '9e patient : complet, 8 places');
ev(`retirerCreneau(agCreneauxIci(K[0],'${L1}','10:00').find(c=>c.genre==='jour'))`); await sleep(500); await clic('.overlay:last-of-type [data-ok]'); await sleep(700); await ok(`pl('${L1}')==='10:00-11:00=5'`, 'créneau du jour retiré : retour à celui de chaque semaine');

// Chaque semaine
await menu(); await ch('#crNb', '7'); await valider(); await ok(`pl('${L1}')==='10:00-11:00=7'&&pl('${L2}')==='10:00-11:00=7'&&S.data.settings.agenda.multiples.length===0`, 'chaque semaine : 7 places');
await menu(); await ch('#crNb', '5'); await ch('#crRep', ''); await valider(); await ok(`pl('${L1}')==='10:00-11:00=5'&&pl('${L2}')==='10:00-11:00=7'`, 'un jour à 5, sans toucher la semaine');
await ev('S.data.settings.agenda.creneaux=[]');
await menu('15:00'); await ch('#crType', 'mp'); await ok("$('#crNb').value==='5'&&$('#crNbBloc span').textContent==='Places'", 'nouveau créneau piscine : 5 proposé'); await ch('#crNb', '2');
await ch('#crType', 'mo'); await ok("$('#crNb').value==='1'&&$('#crNb').options.length===10", 'autre matériel : un seul patient'); await ch('#crType', 'mp'); await ch('#crNb', '2'); await valider();
await ok(`pl('${L1}').includes('=2')&&!pl('${L2}').includes('=2')&&agMultiples(K[0],'${L1}').length===0`, 'créé avec 2 places');

// Réglages : places par séance, 5 par défaut « en groupe »
await ev("ouvrirReglagesAgenda('materiel')"); await sleep(500); await ok("$('[data-sl=\"0:0\"]').value==='7'", 'réglages : 7 places sur la séance');
await ok("!$('[data-so]').open&&!$('[data-sp]').checkVisibility()&&$('[data-so] summary .muted').textContent==='1'", 'créneaux repliés, avec leur nombre'); await shot('04-reglages');
await clic('[data-so] summary'); await sleep(200); await ok("$('[data-so]').open&&$('[data-sp]').checkVisibility()", 'un clic : dépliés');
await clic('[data-sa="0"]'); await sleep(200); await ok("$('[data-so]').open&&$$('[data-sp]').length===2", 'ajouter une séance : reste déplié'); await shot('05-deplie'); await clic('[data-sx="0:1"]');
await clic('[data-mg="1"]'); await ok("$('[data-mq=\"1\"]').value==='5'", '« en groupe » coché : 5 places'); await clic('[data-mg="1"]'); await ok("$('[data-mq=\"1\"]').value==='1'", 'décoché : retour à 1');
await clic('.overlay:last-of-type footer [data-ok]'); await sleep(800); await ok(`pl('${L2}')==='10:00-11:00=7'&&S.data.settings.agenda.materiels[1].quantite===1`, 'conservé après les réglages'); await fermerTout();
await ev('(()=>{const m=S.data.settings.agenda.materiels[0];window.z7=chPlaces(K[0],1);delete m.seances[0].places;window.z5=chPlaces(K[0],1)})()'); await ok('z7-z5===4||[z7,z5].join()', 'planning Chroniques : places du créneau comptées');
bilan();
