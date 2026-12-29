import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { ev, shot, v, sleep, OUT, send, errs, fin, bilan } from '../harnais.mjs';
const J = (o) => JSON.stringify(o); const ch = (sel, val) => ev(`{const s=document.querySelector(${J(sel)});s.value=${J(val)};s.dispatchEvent(new Event('change',{bubbles:true}))}`);


await send('Emulation.setDeviceMetricsOverride',{width:1500,height:900,deviceScaleFactor:1,mobile:false});
await send('Emulation.setDeviceMetricsOverride',{width:1500,height:950,deviceScaleFactor:1,mobile:false});
const souris = async (x, y, button) => { for (const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{type,x,y,button,clickCount:1}); await sleep(450); };
const clic = async (prat,h,b='right') => { await ev("document.querySelector('.menu-tel')&&document.querySelector('.menu-tel').remove()"); const [x,y]=JSON.parse(await ev("{const c=document.querySelector('.ag-col[data-prat=\""+prat+"\"]');const [d0]=agBornes(),k=document.querySelector('#agCorps');k.scrollTop=Math.max(0,(agMin('"+h+"')-d0)*AG_PX-150);const r=c.getBoundingClientRect();JSON.stringify([r.left+r.width-10,r.top+(agMin('"+h+"')-d0)*AG_PX+4])}")); await souris(x,y,b); };
const mp = async (k) => { await ev("document.querySelector('[data-mp=\""+k+"\"]').click()"); await sleep(450); };
const okk = async () => { await ev("[...document.querySelectorAll('.modal')].pop().querySelector('[data-ok]').click()"); await sleep(700); };
const x1 = async () => { await ev("fenHaut().close()"); await sleep(300); };
await ev("AGV.vue='cabinet';AGV.date='2027-01-05';document.querySelector('[data-nav=agenda]').click()"); await sleep(700);
// fiche : onglets, bloc SMS, cases
console.log(await ev("window.z_L=[];JSON.stringify([AG.patients.length,AG.patients.filter(p=>rpMobile(p)).length,Math.max(...AG.patients.map(p=>rpListeRdv(p).length))])"));
console.log(await ev("window.z_P=AG.patients.filter(p=>rpMobile(p)).sort((a,b)=>rpListeRdv(b).length-rpListeRdv(a).length)[0];window.z_L=rpListeRdv(z_P).slice(0,6);AG.rdv=AG.rdv.filter(r=>r.patientId!==z_P.id||z_L.includes(r));z_L[0].materiels=[\"mt-onde\"];agIndex();z_L[1].praticienId=agPraticiens().find(k=>k.id!==z_L[0].praticienId).id;1"));
console.log('patient à', await ev("z_L.length"), 'rdv');
await ev("ouvrirRdv(z_L[0])"); await sleep(500); await shot('01-fiche');
v(await ev("!/Rendez-vous patient|réunion, pause/.test(document.querySelector('.modal').innerText)"),'onglets simplifiés');
v(await ev("document.querySelector('#rdvMemeJour').hidden&&!!document.querySelector('.mat-case')"),'pas d’alerte à tort, matériels en couleur');
await ev("document.querySelector('[data-sms=sms]').click()"); await sleep(400); await shot('02-sms-un'); v(await ev("document.querySelector('#msGenre').value==='rappel'&&document.querySelector('#msTxtSms').value.length>10"),'Ce rendez-vous'); await x1();
await ev("if(!document.querySelector('[data-sms]'))ouvrirRdv(z_L[0])"); await sleep(300);
await ev("document.querySelector('[data-sms=plus]').click()"); await sleep(400); await shot('03-sms-plus');
v(await ev("document.querySelectorAll('[data-evr]').length===z_L.length&&[...document.querySelectorAll('[data-evr]')].every(c=>c.checked)"),'Plusieurs : tous cochés');
await ev("document.querySelector('[data-evg=\"tous|\"]').click()"); v(await ev("document.querySelector('.modal:last-of-type [data-ok]')?[...document.querySelectorAll('.modal')].pop().querySelector('[data-ok]').disabled:false"),'aucun coché : envoi bloqué');
await ev("document.querySelector('[data-evg=\"mat|mt-onde\"]').click()"); v(await ev("[...document.querySelectorAll('[data-evr]')].filter(c=>c.checked).map(c=>c.dataset.evr).sort().join()===z_L.filter(r=>(r.materiels||[]).includes('mt-onde')).map(r=>r.id).sort().join()"),'par matériel');
await ev("document.querySelector('[data-evg=\"mat|mt-onde\"]').click();document.querySelector('[data-evg=\"prat|'+z_L[1].praticienId+'\"]').click()"); v(await ev("[...document.querySelectorAll('[data-evr]')].filter(c=>c.checked).map(c=>c.dataset.evr).sort().join()===z_L.filter(r=>r.praticienId===z_L[1].praticienId).map(r=>r.id).sort().join()"),'par kiné');
await ev("{const c=document.querySelector('[data-evr=\"'+z_L[0].id+'\"]');if(!c.checked)c.click()}"); await shot('04-choix');
const attendu = await ev("[...document.querySelectorAll('[data-evr]')].filter(c=>c.checked).length");
v(await ev("(document.querySelector('#evTxt').value.match(/\\d+ ?h ?\\d*|\\d\\d:\\d\\d/g)||[]).length>="+attendu),'texte suit les cases : '+await ev("document.querySelector('#evTxt').value"));
await ev("document.querySelector('#evCanal').value"); await okk(); v(await ev("(AG.envois.find(e=>e.rdvs)||{rdvs:[]}).rdvs.length==="+attendu+"&&(D.addDays(z_L[0].date,-1)>D.today()||!!rpEnvoiManuel(z_L[0],'sms'))"),'envoi enregistré, rendez-vous vus comme prévenus');
await ev("document.querySelectorAll('.overlay').forEach(o=>o.remove());render()"); await sleep(300);
// plusieurs patients
await ev("{const x=agRdvDuJour('2027-01-05','k-zerbib').filter(r=>r.patientId&&!(r.materiels||[]).length&&!agCreneauxIci('k-zerbib',r.date,r.heure).some(c=>c.mat))[0];window.z_H=x.heure;window.z_X=x}");
const H = await ev("z_H"); await clic('k-zerbib',H); v(await ev("/Modifier les heures de travail/.test(document.querySelector('[data-mp=heures]').innerText)"),'clic droit dans les heures de travail : modifier'); await shot('05-menu');
await mp('heures'); await ev("document.querySelector('[data-hmplus]').click()"); await shot('06-creneau'); v(await ev("document.querySelector('[data-hmn]').value==='2'&&document.querySelectorAll('[data-hmn] option').length===9"),'2 patients proposé, 2 à 10');
await ch('[data-hmn]','3'); await okk();
v(await ev("agMultiples('k-zerbib','2027-01-05').length===1&&agMultiples('k-zerbib','2027-01-12').length===0"),'×3 ce jour seulement');
const conf = "agConflits({id:'',praticienId:'k-zerbib',date:'2027-01-05',heure:z_H,duree:30}).length"; v(await ev(conf+"===0"),'2e patient : pas de conflit');
await ev("window.aj=(i)=>AG.rdv.push({...z_X,id:'zz'+i,patientId:AG.patients[i].id,rappelSms:''});aj(1);agIndex();render()"); await sleep(300); await shot('07-deux'); v(await ev(conf+"===0"),'3e : pas de conflit');
await ev("aj(2);agIndex();render()"); v(await ev(conf+">0"),'4e : conflit'); await shot('08-trois');
v(await ev("(()=>{const e=[...document.querySelectorAll('.ag-ev')].filter(x=>[z_X.id,'zz1','zz2'].includes(x.dataset.rdv)).map(x=>x.getBoundingClientRect()).sort((a,b)=>a.left-b.left);return e.length===3&&e[0].right<=e[1].left+1&&e[1].right<=e[2].left+1})()"),'trois patients côte à côte');
await clic('k-zerbib',H); await mp('heures'); await shot('09-modifier'); v(await ev("document.querySelector('[data-hmn]').value==='3'&&!!document.querySelector('[data-hmx]')"),'modifier : valeurs reprises');
await ch('[data-hmn]','10'); await ch('#htRep','1'); await okk(); v(await ev("agCreneaux('k-zerbib','2027-01-05').length===0&&agMultiples('k-zerbib','2027-01-12')[0].places===10&&agZones('k-zerbib','2027-01-12').some(z=>z.places===10)"),'modifié : 10 patients, chaque mardi');
await ev("ouvrirReglagesAgenda()"); await sleep(400); await okk(); v(await ev("S.data.settings.agenda.multiples.length===1"),'conservé après les réglages');
await clic('k-zerbib',H); await mp('heures'); await ev("document.querySelector('[data-hmx]').click()"); await ch('#htRep','1'); await okk(); v(await ev("agMultiples('k-zerbib','2027-01-05').length===0"),'retiré');
// heures de travail
await clic('k-zerbib',H); await mp('heures'); await ev("window.z_B0=document.querySelector('[data-htb]').value"); await ev("window.z_B1=(()=>{const s=document.querySelector('[data-htb]');return s.options[s.selectedIndex-1].value})()"); await ch('[data-htb]', await ev('z_B1')); await ch('#htRep','1'); await okk(); await ev("document.querySelectorAll('.overlay').forEach(o=>o.remove());FEN.length=0"); v(await ev("agPlages('k-zerbib','2027-01-12').some(([a,b])=>agHm(b)===z_B1)&&!agPlages('k-zerbib','2027-01-12').some(([a,b])=>agHm(b)===z_B0)"),'heures de travail modifiées');
// matériel auto
await ev("window.z_SE=S.data.settings.agenda.materiels.find(m=>m.groupe).seances[0];window.z_SD=(()=>{let d='2027-01-05';while(D.parse(d).getDay()!==z_SE.jours[0])d=D.addDays(d,1);return d})();AGV.date=z_SD;render()"); await sleep(300); const kp = await ev("z_SE.prat");
v(await ev("(()=>{const l=agSeancesDecoupees(z_SE.prat,z_SD);return l.length===2&&l.every(g=>g.b-g.a===30)})()"),'piscine en demi-heures'); 
await clic(kp,'10:31','left'); await shot('10-piscine'); v(await ev("document.querySelector('#rdvHeure').value==='10:30'&&document.querySelector('#rdvDuree').value==='30'&&document.querySelector(':is([data-mat=mt-piscine],[data-lgm=mt-piscine])').checked"),'piscine 10:30, 30 min, matériel coché tout seul');
await ch('#rdvHeure','15:00'); v(await ev("!document.querySelector(':is([data-mat=mt-piscine],[data-lgm=mt-piscine])').checked"),'autre heure : décoché'); await ch('#rdvHeure','10:30'); await ev("document.querySelector(':is([data-mat=mt-piscine],[data-lgm=mt-piscine])').click()"); await ch('#rdvDuree','45'); v(await ev("!document.querySelector(':is([data-mat=mt-piscine],[data-lgm=mt-piscine])').checked"),'décoché par l’utilisateur : respecté'); await x1();
await clic(kp,'16:00'); await mp('materiel'); await ch('#crType','mt-onde'); v(await ev("agMin(document.querySelector('#crB').value)-agMin(document.querySelector('#crA').value)===30"),'créneau matériel : ½ h'); await ch('#crRep','1'); await okk(); await ev("{const b=[...document.querySelectorAll('.modal')].pop();if(b&&b.querySelector('[data-i=\"2\"]'))b.querySelector('[data-i=\"2\"]').click()}"); await sleep(500);
v(await ev("agMatsCreneau(z_SE.prat,D.addDays(z_SD,7),'16:00').join()==='mt-onde'"),'créneau onde de choc chaque semaine'); await shot('11-onde');
await clic(kp,'16:00'); await ev("[...document.querySelectorAll('[data-mp^=retirer]')][0].click()"); await sleep(400); await ev("[...document.querySelectorAll('.modal')].pop().querySelector('[data-i=\"1\"]').click()"); await sleep(600); v(await ev("agMatsCreneau(z_SE.prat,z_SD,'16:00').length===0"),'créneau onde de choc retiré');
// même jour
await ev("window.z_Q=AG.rdv.find(r=>r.patientId&&r.date===z_SD&&agActif(r));window.z_S0=AGX.sons||0;ouvrirRdv(z_Q)"); await sleep(400); v(await ev("(AGX.sons||0)===z_S0"),'ouverture simple : pas de son'); await x1();
await ev("ouvrirRdv({praticienId:z_Q.praticienId,patientId:z_Q.patientId,date:z_SD,heure:'17:00',duree:30})"); await sleep(400); v(await ev("!document.querySelector('#rdvMemeJour').hidden&&AGX.sons===z_S0+1"),'alerte même jour + son'); await shot('12-meme-jour');
await ch('#rdvDate', await ev("D.addDays(z_SD,700)")); v(await ev("document.querySelector('#rdvMemeJour').hidden"),'autre jour : alerte retirée'); await x1();
// sombre
await ev("document.querySelector('[data-sombre]').click()"); await sleep(400); v(await ev("document.body.classList.contains('sombre')"),'mode sombre'); await shot('13-sombre');
await ev("ouvrirRdv({praticienId:z_Q.praticienId,patientId:z_Q.patientId,date:z_SD,heure:'10:00',duree:30})"); await sleep(700); await shot('14-sombre-rdv'); await x1();
await ev("AGV.vue='semaine';render()"); await sleep(300); await shot('15-sombre-semaine'); await ev("document.querySelector('[data-nouveau]').click()"); await sleep(600); await shot('16-sombre-recherche'); await ev("document.querySelectorAll('.overlay').forEach(o=>o.remove());ouvrirReglagesAgenda()"); await sleep(400); await shot('17-sombre-reglages'); await ev("document.querySelectorAll('.overlay').forEach(o=>o.remove())");
await ev("document.querySelector('[data-nav=annuaire]').click()"); await sleep(400); v(await ev("document.body.classList.contains('sombre')"),'sombre hors agenda'); await ev("document.querySelector('[data-nav=agenda]').click()"); await sleep(300); v(await ev("document.body.classList.contains('sombre')"),'retour agenda : sombre'); await ev("document.querySelector('[data-sombre]').click()"); v(await ev("!document.body.classList.contains('sombre')"),'mode clair');
bilan();
