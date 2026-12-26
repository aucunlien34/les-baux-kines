import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { ev, shot, v, sleep, OUT, send, errs, fin, bilan } from '../harnais.mjs';
const J = (o) => JSON.stringify(o); const ch = (sel, val) => ev(`{const s=document.querySelector(${J(sel)});s.value=${J(val)};s.dispatchEvent(new Event('change',{bubbles:true}))}`);


await ev("AGV.date='2027-01-05';document.querySelector('[data-nav=agenda]').click()"); await sleep(700);const souris = async (x, y, button) => { for (const type of ['mousePressed','mouseReleased']) await send('Input.dispatchMouseEvent',{type,x,y,button,clickCount:1}); await sleep(400); };await ev("window.J=[];const q=document.documentElement.requestFullscreen.bind(document.documentElement);document.documentElement.requestFullscreen=()=>{const p=q();p.then(()=>J.push('ok'),e=>J.push('refus '+e));return p};document.addEventListener('fullscreenchange',()=>J.push('chg '+!!document.fullscreenElement+' '+innerWidth+'x'+innerHeight));1");
// plein écran
await send('Emulation.clearDeviceMetricsOverride'); await ev("AGV.vue='semaine';AGV.date='2027-01-05';render()"); await sleep(500);
const [px,py]=JSON.parse(await ev("{const r=document.querySelector('[data-plein]').getBoundingClientRect();JSON.stringify([r.left+10,r.top+10])}")); await souris(px,py,'left'); await sleep(1500); await shot('14-plein');
console.log(await ev("J.join(' | ')"));console.log(await ev("JSON.stringify({plein:document.body.classList.contains('ag-plein'),w:innerWidth,h:innerHeight,sw:screen.width,sh:screen.height,px:AG_PX,vue:AGV.vue})"));
v(await ev("(()=>{const k=document.querySelector('#agCorps');return innerHeight===screen.height&&k.scrollHeight<=k.clientHeight+3&&document.querySelectorAll('.ag-col').length===agPraticiens().length&&k.getBoundingClientRect().bottom<=innerHeight})()"),'plein écran : toute la journée, tous les kinés');
await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape'}); await sleep(1500); v(await ev("!document.body.classList.contains('ag-plein')&&AG_PX===1.4&&AGV.vue==='semaine'&&innerHeight<screen.height&&!!document.querySelector('.ag-barre').offsetHeight"),'retour normal'); await shot('15-retour');
bilan();
