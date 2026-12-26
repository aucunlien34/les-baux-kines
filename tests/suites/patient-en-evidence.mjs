import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { ev, shot, v, sleep, OUT, send, errs, fin, bilan } from '../harnais.mjs';
const J = (o) => JSON.stringify(o); const ch = (sel, val) => ev(`{const s=document.querySelector(${J(sel)});s.value=${J(val)};s.dispatchEvent(new Event('change',{bubbles:true}))}`);


await send('Emulation.setDeviceMetricsOverride',{width:1500,height:900,deviceScaleFactor:1,mobile:false});
await send('Emulation.setDeviceMetricsOverride',{width:1500,height:950,deviceScaleFactor:1,mobile:false});
const souris = async (x, y, button) => { for (const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{type,x,y,button,clickCount:1}); await sleep(450); };
const clic = async (prat,h,b='right') => { await ev("document.querySelector('.menu-tel')&&document.querySelector('.menu-tel').remove()"); const [x,y]=JSON.parse(await ev("{const c=document.querySelector('.ag-col[data-prat=\""+prat+"\"]');const [d0]=agBornes(),k=document.querySelector('#agCorps');k.scrollTop=Math.max(0,(agMin('"+h+"')-d0)*AG_PX-150);const r=c.getBoundingClientRect();JSON.stringify([r.left+r.width-10,r.top+(agMin('"+h+"')-d0)*AG_PX+4])}")); await souris(x,y,b); };
const mp = async (k) => { await ev("document.querySelector('[data-mp=\""+k+"\"]').click()"); await sleep(450); };
const okk = async () => { await ev("[...document.querySelectorAll('.modal')].pop().querySelector('[data-ok]').click()"); await sleep(700); };
await ev("AGV.vue='cabinet';AGV.date='2027-01-05';document.querySelector('[data-nav=agenda]').click()"); await sleep(700);
await ev("window.zR=agRdvDuJour('2027-01-05','k-zerbib').find(r=>r.patientId);AGV.selection={slots:[],patientId:'',duree:30,materiels:[]};render()"); await sleep(400);
v(await ev("!document.querySelector('.du-patient')&&!document.querySelector('.ag-grille').classList.contains('vise')"),'sans patient : rien');
await ev("AGV.selection.patientId=zR.patientId;render()"); await sleep(400); await shot('01-cabinet');
v(await ev("[...document.querySelectorAll('.du-patient')].map(e=>e.dataset.rdv).join()===agMemeJour(zR.patientId,'2027-01-05','').map(r=>r.id).join()&&!document.querySelector('#agPris').hidden"),'vue cabinet : mis en avant + bandeau');
await ev("AGV.vue='semaine';AGV.prat='k-hebrard';render()"); await sleep(400); await shot('02-semaine-autre-kine');
v(await ev("!document.querySelector('.ag-autre')&&document.querySelectorAll('.ag-th-pris').length>0"),'semaine d’un autre kiné : rendez-vous indiqués');
await ev("window.zS=AGX.sons||0;{const c=document.querySelector('.ag-col[data-date=\"2027-01-05\"]'),r=c.getBoundingClientRect();c.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+r.width-8,clientY:r.top+(agMin('16:00')-agBornes()[0])*AG_PX+3}))}"); await sleep(300); await shot('03-double');
v(await ev("AGX.sons===zS+1&&!!document.querySelector('.ag-sel.double')&&!!document.querySelector('.toast.alerte')"),'jour déjà pris coché : son, message, créneau orange');
await ev("document.querySelector('[data-sel-valider]').click()"); await sleep(400); await shot('04-valider'); v(await ev("!!document.querySelector('#vsListe .ag-meme-jour')"),'rappelé à la validation'); await ev("document.querySelectorAll('.overlay').forEach(o=>o.remove())");
await ev("document.querySelector('[data-sombre]').click()"); await sleep(300); await shot('05-sombre'); await ev("document.querySelector('[data-sombre]').click();AGV.selection=null;AGV.vue='cabinet';render()"); await sleep(300);
await ev("ouvrirRdv({praticienId:'k-hebrard',patientId:zR.patientId,date:'2027-01-05',heure:'16:00',duree:30})"); await sleep(300); v(await ev("!!document.querySelector('.ag-ev.du-patient')"),'fenêtre de rendez-vous : mis en avant derrière');
await ev("document.querySelector('.modal [data-x]').click()"); await sleep(200); v(await ev("!document.querySelector('.du-patient,.vise,.ag-th-pris')"),'fermée : retour normal');
bilan();
