// Manuel d'installation : textes et dessins de renderer/guide-textes.js + écrans pris dans l'application de test → docs/Manuel-d-installation.pdf
// node docs/notice/installation.mjs   (après tests/construire.ps1). Adresses, codes et QR codes des images sont inventés.
process.env.BAC = 'installation';
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ICI = path.dirname(fileURLToPath(import.meta.url)), R = path.join(ICI, '../../renderer');
const { GUIDE, GUIDE_SOUCIS, GUIDE_MOTS, GUIDE_LIENS } = vm.runInNewContext(fs.readFileSync(path.join(R, 'guide-textes.js'), 'utf8') + ';({GUIDE,GUIDE_SOUCIS,GUIDE_MOTS,GUIDE_LIENS})');
const qrcode = vm.runInNewContext(fs.readFileSync(path.join(R, 'qrcode.js'), 'utf8') + ';qrcode');
const code = (k, nom) => { const x = GUIDE_LIENS[k], q = qrcode(0, 'M'); q.addData(x.url); q.make(); return `<figure class="gd-code"><div><a href="${x.url}">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</a></div><figcaption><b>${nom || x.t}</b><a href="${x.url}">${x.d}</a></figcaption></figure>`; };
const { OUT, BASE, ev, send, sleep, fermerTout, fin, errs } = await import('../../tests/harnais.mjs');
await send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 720, deviceScaleFactor: 1.5, mobile: false });
await ev(`(async()=>{const H=['192.168.1.20:47812'];api.tailscale=async()=>window.TS?{installe:true,connecte:true,ip:'100.64.0.1',nom:''}:{installe:false};
api.mobileStartPairing=async()=>({code:'12345',port:47812,nom:'',hotes:H,urls:['http://192.168.1.20:47812/#pair=12345']});api.lanStartPairing=async()=>'1234';
const l=api.lanStatus;api.lanStatus=async()=>({...await l(),name:'ACCUEIL',addresses:['192.168.1.20'],peers:[],discovered:[]});window.pcHotes=()=>[];rpReglages();S.data.settings.rappels={...rpReglages(),sms:true,tel:'04 65 71 00 00'};S.data.settings.demarrageWindows=true;S.data.settings.eveil=true;await persist()})()`);
const shots = {};
for (const ch of GUIDE) for (const [i, e] of ch.etapes.entries()) if (e.ecran) {
  await ev(`window.TS=${ch.id !== 'tailscale' || !!e.ecran.fait}`); await fermerTout();
  await ev(`(async()=>{S.paramCat='';S.view='home';await gdOuvrir('${ch.id}',${i});GD.el.style.visibility='hidden';$$('.toast').forEach(t=>t.remove())})()`); await sleep(700);
  if (e.ecran.aller === 'pair') await ev("$('#pairList').innerHTML='<div class=\"pm-ligne\"><b>BUREAU</b><button class=\"btn sm\">Associer…</button></div>'");
  await ev("$$('.sms-qr .tel-qr,.tel-deux .tel-qr').forEach(q=>{q.style.position='relative';q.insertAdjacentHTML('beforeend','<b style=\"position:absolute;left:0;right:0;top:50%;transform:translateY(-50%);background:#fff;color:#a44d12;font:700 24px Segoe UI;text-align:center;padding:5px 0\">EXEMPLE</b>')})");
  await sleep(300);
  // Cadre : l'élément montré et ce qui l'entoure
  const z = JSON.parse(await ev("(()=>{const f=" + (e.ecran.aller !== "rappels") + "&&fenHaut(),m=fenHaut(),r=(m?$('.modal',m.ov):$('.pm-corps')).getBoundingClientRect(),c=GD.fl.firstChild.getBoundingClientRect(),w=f?r.width+16:Math.max(620,c.width+130),h=f?Math.min(r.height+16,innerHeight):360,y=f?Math.max(0,r.top-8):Math.max(0,Math.min(innerHeight-h,c.top+c.height/2-h/2)),x=f?Math.max(0,r.left-8):Math.max(0,Math.min(innerWidth-w,m?Math.max(r.left,c.right+30-w):c.left-110));return JSON.stringify({x,y,width:Math.min(innerWidth-x,w),height:h})})()"));
  const q = await send('Page.captureScreenshot', { format: 'png', clip: { ...z, scale: 1 } }), f = path.join(OUT, `${ch.id}-${i + 1}.png`); fs.writeFileSync(f, Buffer.from(q.result.data, 'base64')); shots[ch.id + i] = 'file:///' + f.replace(/\\/g, '/');
  await ev('gdFermer()');
}
const version = fs.readFileSync(path.join(ICI, '../../host/VERSION'), 'utf8').trim(), date = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const css = `@page{size:A4;margin:14mm 14mm 15mm}*{box-sizing:border-box}body{font:12.5pt/1.45 'Segoe UI',Arial,sans-serif;color:#2a2825;margin:0;-webkit-print-color-adjust:exact}
h1{font:700 30pt Georgia,serif;color:#2f6f73;margin:0}.sous{color:#55504a;margin:2px 0 14px}h2{font:700 19pt Georgia,serif;color:#2f6f73;margin:0 0 6px;border-bottom:2px solid #2f6f73;padding-bottom:4px;break-after:avoid}
.chap{break-before:page}.intro{background:#eef4f4;border-radius:8px;padding:9px 13px;margin:0 0 12px}.etape{break-inside:avoid;display:grid;grid-template-columns:1fr 96mm;gap:8mm;align-items:center;padding:12px 0;border-bottom:1px solid #ddd5c8}.etape.tel{grid-template-columns:1fr 84mm}.etape.vrai{grid-template-columns:1fr 112mm;gap:6mm}
.etape h3{font-size:14pt;margin:3px 0 5px;line-height:1.25;display:flex;gap:9px;align-items:flex-start}.etape h3 span{flex:none;min-width:27px;height:27px;border-radius:14px;background:#2f6f73;color:#fff;font-size:12.5pt;display:grid;place-items:center}
.etape p{margin:0 0 6px}.gd-ou{display:inline-block;font-size:9.5pt!important;padding:1px 8px!important}.note{border-left:4px solid #a86a12;background:#fbf0dc;padding:5px 9px;font-size:11pt;margin-top:6px}a{color:#1259a8!important;text-decoration:underline}.gd-codes{flex-wrap:nowrap;justify-content:center;margin:0}.gd-code{width:40mm}.gd-code figcaption{font-size:11pt}.tele td{vertical-align:middle}.tele td:first-child{width:auto}.tele td:last-child{white-space:nowrap}.tele .gd-codes{gap:12mm;margin:12px 0}.tele .gd-code{width:46mm}.tele a{overflow-wrap:anywhere}
.gd-tel-c{min-height:112px}.img{display:flex;justify-content:center;padding-right:50px}.img:has(img){padding:0}.img img{width:100%;border:1px solid #b9b0a2;border-radius:7px}
table{width:100%;border-collapse:collapse}tr{break-inside:avoid}td{padding:7px 6px;border-bottom:1px solid #e4ddd1;vertical-align:top}td:first-child{font-weight:700;width:34%}ol.som{padding-left:24px;margin:4px 0 12px}ol.som li{margin:3px 0}`;
const table = (l) => `<table>${l.map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>`;
const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Les Baux Kinés : manuel d’installation</title><style>${fs.readFileSync(path.join(R, 'guide.css'), 'utf8')}${css}</style></head><body>
<h1>Les Baux Kinés</h1><p class="sous">Manuel d’installation, version ${version}, ${date}</p>
<div class="intro">Ce manuel se suit dans l’ordre, une étape à la fois. <b>La flèche orange montre où appuyer.</b> L’étiquette de chaque étape indique l’appareil : <span class="gd-ou pc">Sur le PC</span> ou <span class="gd-ou tel">Sur le téléphone</span>. Les écrans de Windows et des téléphones sont dessinés : les vrais peuvent être un peu différents, les mots à chercher sont les mêmes ou presque.</div>
<h2>Les chapitres</h2><ol class="som">${GUIDE.map((c) => `<li><b>${c.titre}</b>, ${c.duree}</li>`).join('')}<li><b>En cas de souci</b></li></ol>
<p>Une fois le logiciel installé, ces mêmes étapes s’affichent à l’écran : <b>Paramètres › Aide et tutoriels</b>.</p>
<h2>À préparer</h2><ul><li>Le PC du cabinet, allumé et relié à Internet.</li><li>Le nom et le mot de passe du Wi-Fi du cabinet.</li><li>Pour les SMS : un téléphone Android avec sa carte SIM, et son chargeur.</li><li>Pour l’accès à distance : l’adresse et le mot de passe d’un compte Google, Microsoft ou Apple réservé au cabinet.</li><li>Les téléphones des kinés, chargés.</li></ul>
<div style="break-inside:avoid"><h2>Les mots à connaître</h2>${table(GUIDE_MOTS)}</div>
<section class="chap tele"><h2>Tous les téléchargements</h2><div class="intro">Ces liens mènent toujours à la dernière version. Les étapes à suivre sont dans les chapitres indiqués.</div>
<h3>Sur le PC : cliquer sur le lien</h3><table>${[['logiciel', 1], ['tsPc', 3]].map(([k, n]) => { const x = GUIDE_LIENS[k]; return `<tr><td>${x.t}</td><td><a href="${x.url}">${x.url.replace('https://', '')}</a></td><td>Chapitre ${n}</td></tr>`; }).join('')}</table>
<h3>Sur le téléphone : viser le carré avec l’appareil photo, ou toucher le lien</h3><div class="gd-codes">${code('sms')}${code('tsAndroid')}${code('tsIphone')}</div>
<p>Application SMS : chapitre 4. Tailscale : chapitre 3.</p>
<div class="note">Relier un téléphone au PC demande un autre QR code, personnel et valable 10 minutes : il s’affiche seulement sur l’écran du PC (chapitres 4 et 5).</div></section>
${GUIDE.map((c, n) => `<section class="chap"><h2>${n + 1}. ${c.titre}</h2><div class="intro">${c.intro}</div>${c.etapes.map((e, i) => `<div class="etape ${e.ou} ${e.ecran ? 'vrai' : ''}"><div><span class="gd-ou ${e.ou}">${e.ou === 'tel' ? 'Sur le téléphone' : 'Sur le PC'}</span><h3><span>${i + 1}</span>${e.t}</h3><p>${e.d}</p>${e.papier ? `<div class="note">${e.papier}</div>` : ''}${e.note ? `<div class="note">${e.note}</div>` : ''}</div><div class="img">${e.qr ? `<div class="gd-codes">${e.qr.map((k) => code(k, GUIDE_LIENS[k].nom)).join('')}</div>` : e.dessin || `<img src="${shots[c.id + i]}">`}</div></div>`).join('')}</section>`).join('')}
<section class="chap"><h2>${GUIDE.length + 1}. En cas de souci</h2>${table(GUIDE_SOUCIS)}</section></body></html>`;
const f = path.join(OUT, 'installation.html'), pdf = path.join(OUT, 'installation-' + Date.now() + '.pdf'), final = path.join(ICI, '..', 'Manuel-d-installation.pdf'); fs.writeFileSync(f, html);
const edge = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find((x) => fs.existsSync(x));
execFileSync(edge, ['--headless=new', '--disable-gpu', '--user-data-dir=' + path.join(BASE, 'edge-pdf'), '--no-pdf-header-footer', '--print-to-pdf=' + pdf, 'file:///' + f.replace(/\\/g, '/')], { timeout: 90000, stdio: 'ignore' });
let t = -1; for (let i = 0; i < 60; i++) { const n = fs.existsSync(pdf) ? fs.statSync(pdf).size : 0; if (n && n === t) break; t = n; await sleep(1000); }
fs.copyFileSync(pdf, final); console.log(errs.length ? 'ERREURS ' + errs.join(' | ') : 'sans erreur', final, Math.round(t / 1024) + ' Ko'); fin(errs.length ? 1 : 0);
