// 2.42.0 : scans « document », ombres effacées (feuille simulée : éclairage de côté, ombre d'une main, bandeau noir, photo)
import fs from 'fs';
import { v, ok, sleep, telephone, OUT, bilan } from '../harnais.mjs';
const t = await telephone('agPraticiens()[1].id'), { m } = t;
const image = async (e, nom) => fs.writeFileSync(`${OUT}/${nom}.jpg`, Buffer.from((await m(e)).split(',')[1], 'base64'));
await m(`(async()=>{const W=1500,H=2000,c=document.createElement('canvas');c.width=W;c.height=H;const g=c.getContext('2d');g.fillStyle='#e9e6df';g.fillRect(0,0,W,H);
g.fillStyle='#1c1c22';g.font='34px serif';for(let y=330;y<1850;y+=62)g.fillText('Le remplaçant exerce au cabinet du titulaire pendant toute la durée du contrat, art. '+y,110,y);
g.fillRect(110,90,1200,70);g.fillStyle='#fff';g.fillText('CONTRAT DE REMPLACEMENT',420,137);g.fillStyle='#2a4b9a';g.lineWidth=4;g.strokeStyle='#2a4b9a';g.beginPath();g.moveTo(900,1900);g.bezierCurveTo(1000,1840,1050,1980,1250,1880);g.stroke();
g.fillStyle='#5a5048';g.fillRect(1050,1250,300,330);
const o=document.createElement('canvas');o.width=W;o.height=H;const h=o.getContext('2d');h.fillStyle='#fff';h.fillRect(0,0,W,H);const l=h.createLinearGradient(0,0,W,300);l.addColorStop(0,'#fff');l.addColorStop(1,'#8f8f8f');h.fillStyle=l;h.fillRect(0,0,W,H);
h.filter='blur(14px)';h.fillStyle='rgba(20,20,30,.55)';h.beginPath();h.ellipse(420,1500,330,620,.5,0,7);h.fill();g.globalCompositeOperation='multiply';g.drawImage(o,0,0);g.globalCompositeOperation='source-over';
const d=g.getImageData(0,0,W,H);for(let i=0;i<d.data.length;i+=4){const b=(Math.random()-.5)*14;d.data[i]+=b;d.data[i+1]+=b;d.data[i+2]+=b}g.putImageData(d,0,0);
const b=await new Promise(r=>c.toBlob(r,'image/jpeg',.9));window.photo=c.toDataURL('image/jpeg',.9);window.page={blob:b,src:URL.createObjectURL(b),rot:0,coins:null};
window.lire=async(u)=>{const i=await chargerImg(u),k=document.createElement('canvas');k.width=i.width;k.height=i.height;const x=k.getContext('2d');x.drawImage(i,0,0);const p=x.getImageData(0,0,k.width,k.height).data;return (a,b,w,z)=>{const s=[];for(let y=b;y<b+z;y++)for(let q=a;q<a+w;q++)s.push(p[4*(y*i.width+q)]);return s.sort((e,f)=>e-f)}};
const t0=performance.now();window.rendu=await preparerPage(page,true);window.duree=performance.now()-t0;window.R=await lire(rendu);window.P=await lire(photo);window.q=(s,x)=>s[Math.floor((s.length-1)*x)];return 1})()`);
await image('photo', '01-photo'); await image('rendu', '02-rendu'); console.log('durée du rendu', Math.round(await m('duree')), 'ms');
// Entre les lignes de texte : x, y, largeur, hauteur
const bandes = { 'éclairé': [120, 345, 200, 20], 'côté sombre': [1300, 345, 150, 20], 'ombre de la main': [350, 1523, 200, 18], 'bord de l’ombre': [60, 1100, 45, 700], 'bas de page': [200, 1910, 500, 60] };
for (const [n, z] of Object.entries(bandes)) await ok(`q(R(${z}),.03)>=240||[q(R(${z}),.03),q(P(${z}),.5)].join()`, `papier blanc : ${n}`, m);
await ok(`q(P(350,1523,200,18),.5)<q(P(120,345,200,20),.5)*.62`, 'témoin : la photo a bien une ombre marquée', m);
for (const [n, z] of Object.entries({ 'éclairé': [110, 300, 600, 300], 'dans l’ombre': [250, 1400, 400, 300], 'côté sombre': [900, 300, 450, 300] })) await ok(`q(R(${z}),.03)<=70||q(R(${z}),.03)`, `texte noir : ${n}`, m);
await ok('q(R(150,95,200,60),.9)<=60||q(R(150,95,200,60),.9)', 'bandeau noir : reste noir', m); await ok('q(R(1080,1280,240,270),.5)<=170||q(R(1080,1280,240,270),.5)', 'photo sombre : pas blanchie', m);
await ok('q(R(585,962,130,16),.05)>=225||q(R(585,962,130,16),.05)', 'pas de liseré au bord de l’ombre', m);
await ok('q(R(900,1840,350,130),.01)<=140', 'signature lisible', m); await ok('duree<6000||duree', 'rendu rapide', m);
// Vignettes
await m(`(async()=>{S.doc=true;contratScan={libre:true};viderPages();S.pages=[{...page},{...page,rot:90}];dessinerScan();return 1})()`); await t.attendre("document.querySelectorAll('.page img[src]:not(.doc)').length===2"); await sleep(400); await t.photo('03-vignettes');
await ok("S.pages.every(p=>p.docUrl&&$$('.page img').some(i=>i.src===p.docUrl))&&$$('.page img').map(i=>i.naturalWidth<i.naturalHeight).join()==='true,false'", 'vignettes : vrai rendu, page tournée comprise', m);
await m("$('[data-r=\"0\"]').click();1"); await t.attendre("(()=>{const i=$('.page img');return !i.className&&i.naturalWidth>i.naturalHeight})()"); await ok("S.pages[0].rot===90", 'vignette refaite après rotation', m);
await m("$('#doc').click();1"); await sleep(400); await ok("!S.doc&&$$('.page img').every((i,k)=>i.src===S.pages[k].src&&!i.className)", 'couleur : photos d’origine', m);
await ok("(async()=>{const c=await lire(await preparerPage(page,false));return Math.abs(q(c(350,1523,200,18),.5)-q(P(350,1523,200,18),.5))<6})()", 'envoi en couleur : image non modifiée', m);
await m('viderPages();1'); v(t.erreurs.length === 0 || t.erreurs.join('\n'), 'téléphone : aucune erreur'); bilan();
