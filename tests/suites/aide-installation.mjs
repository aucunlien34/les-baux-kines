// Paramètres › Aide et tutoriels : manuels, pas à pas avec flèche sur l'écran réel
const { ev, v, vrai, clic, shot, sleep, bilan, fermerTout, BASE } = await import('../harnais.mjs'); import fs from 'node:fs'; import path from 'node:path';
const ok = (e, n) => vrai(ev, e, n);
await ev("(()=>{window.OUV=[];api.manuel=async f=>{OUV.push(f);return window.ABS||''};api.openUrl=async u=>{OUV.push(u)};api.tailscale=async()=>({installe:true,connecte:true,ip:'100.64.0.1',nom:''});localStorage.removeItem('lbk-guide');go('parametres',{cat:'aide'})})()"); await sleep(500); await shot('01-aide');
const app = path.join(BASE, 'app', 'Les Baux Kinés', 'docs');
v(['Mode-d-emploi.pdf', 'Manuel-d-installation.pdf'].every((f) => fs.existsSync(path.join(app, f)) && fs.readFileSync(path.join(app, f)).subarray(0, 5).toString() === '%PDF-'), 'les deux manuels sont fournis avec l’application');
await clic('[data-manuel="Manuel-d-installation.pdf"]'); await ok("OUV.join()==='Manuel-d-installation.pdf'", 'manuel ouvert'); await ev("window.ABS='introuvable';window.OUV=[]"); await clic('[data-manuel="Mode-d-emploi.pdf"]'); await sleep(200); await ok("/github.com.*blob\\/v\\d+\\.\\d+\\.\\d+\\/docs\\/Mode-d-emploi\\.pdf$/.test(OUV[1])", 'fichier absent : même version en ligne');
await ok("$$('[data-gd]').length===GUIDE.length", 'un bouton par chapitre');
// Chaque étape a un dessin avec une flèche, ou un écran réel
await ok("GUIDE.every(c=>c.etapes.every(e=>e.ecran?!!GD_ALLER[e.ecran.aller]:e.qr?e.qr.every(k=>GUIDE_LIENS[k].ou==='tel'):(e.dessin.match(/gd-cible/g)||[]).length===1))||GUIDE.flatMap(c=>c.etapes.filter(e=>!e.ecran&&!e.qr&&(e.dessin.match(/gd-cible/g)||[]).length!==1).map(e=>e.t)).join(' | ')", 'une flèche par étape, une seule');
// Liens et QR codes de téléchargement : ceux de GUIDE_LIENS ; jamais de faux QR code dans les dessins
await ok("(()=>{const f=$$('[data-gd-tele] .gd-code');return f.length===3&&f.every(x=>x.querySelector('svg path').getAttribute('d')===new DOMParser().parseFromString(qrTel(x.querySelector('a').getAttribute('href')),'text/html').querySelector('path').getAttribute('d'))})()", 'Téléchargements : un QR code par application de téléphone, celui du lien');
await ev('window.OUV=[]'); for (const s of ['[data-gdlien]', '[data-gd-tele] .gd-code a']) await clic(s); await sleep(200); await ok("OUV.length===2&&OUV[0]===GUIDE_LIENS.logiciel.url&&OUV[1]===GUIDE_LIENS.sms.url&&S.view==='parametres'", 'liens ouverts dans le navigateur, l’application reste en place');
await ok("Object.values(GUIDE_LIENS).every(x=>/^https:\\/\\//.test(x.url))&&!GUIDE.some(c=>c.etapes.some(e=>/gd-qr/.test(e.dessin||'')))", 'aucun faux QR code dans les dessins');
await ev("gdOuvrir('tailscale',9).then(()=>1)"); await sleep(400); await ok("$$('.gd-panneau .gd-code').map(x=>x.innerText.split('\\n')[0]).join()==='Android,iPhone'&&$$('.gd-panneau .gd-code svg').every(q=>{const r=q.getBoundingClientRect(),d=$('.gd-corps',GD.el).getBoundingClientRect();return r.width>=140&&r.bottom<=d.bottom+1&&r.right<=d.right})", 'étape Tailscale : les deux QR codes, entiers'); await shot('01b-tailscale');
await ev("window.OUV=[];gdMontrer(0).then(()=>1)"); await sleep(400); await clic('.gd-txt h3 + p a'); await sleep(200); await ok("OUV.join()===GUIDE_LIENS.tsPc.url&&!!GD.el", 'lien de l’étape ouvert, le pas à pas reste'); await ev("gdFermer();localStorage.removeItem('lbk-guide');go('parametres',{cat:'aide'})"); await sleep(300);
// Toutes les étapes, dans l'ordre : cible trouvée, panneau à l'écran, jamais sur la cible
const total = await ev("GUIDE.reduce((s,c)=>s+c.etapes.length,0)"), pb = [];
for (const [ci, n] of (await ev("JSON.stringify(GUIDE.map(c=>c.etapes.length))").then(JSON.parse)).entries()) for (let i = 0; i < n; i++) {
  await ev(i ? `gdMontrer(${i}).then(()=>1)` : `gdOuvrir(GUIDE[${ci}].id,0).then(()=>1)`); await sleep(260);
  const r = await ev(`(()=>{const e=gdEtape(),p=GD.el.getBoundingClientRect(),c=e.ecran&&gdTrouver(e.ecran.cible),q=c&&c.getBoundingClientRect(),d=$('.gd-corps',GD.el);
const l=[];if(e.ecran&&!c)l.push('cible absente');if(e.ecran&&GD.fl.hidden)l.push('flèche absente');if(p.left<0||p.top<0||p.right>innerWidth||p.bottom>innerHeight)l.push('panneau hors écran '+[p.left,p.top,p.right,p.bottom].map(Math.round));
if(q&&(q.bottom<0||q.top>innerHeight))l.push('cible hors écran');if(q){const x=Math.min(p.right,q.right)-Math.max(p.left,q.left),y=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(x>0&&y>0&&x*y>.25*q.width*q.height)l.push('cible cachée');}
if(d.scrollWidth>d.clientWidth+1)l.push('déborde');const a=$('.gd-dessin .gd-cible',GD.el);if(a){const b=a.getBoundingClientRect(),z=d.getBoundingClientRect();if(b.right+58>z.right+1)l.push('flèche coupée');}
return l.join(', ')})()`);
  if (r) pb.push(`${ci + 1}.${i + 1} ${r}`); await shot(`p-${ci + 1}-${String(i + 1).padStart(2, '0')}`);
}
v(!pb.length, `${total} étapes : flèche et panneau en place` + (pb.length ? ' — ' + pb.join(' ; ') : ''));
await ev('gdFermer()'); await fermerTout(); await ok("!$('.gd-panneau')&&!$('.gd-fleche')", 'fermé : rien ne reste à l’écran');
// Un vrai clic sur le bouton montré ouvre la fenêtre et passe à l'étape suivante
await ev("gdOuvrir('telephones',0).then(()=>1)"); await sleep(300); await clic('[data-tel-pair]'); await sleep(1200); await ok("GD.i===1&&!!gdFenetre('.tel-deux')&&!GD.fl.hidden", 'clic à l’endroit montré : étape suivante'); await shot('02-suite');
await clic('[data-gds]'); await sleep(300); await ok("GD.i===2&&!!gdFenetre('.tel-deux')", 'étape sur le téléphone : le QR code reste affiché'); await shot('03-telephone');
await ok("(()=>{const p=GD.el.getBoundingClientRect(),q=$('#telQrA').getBoundingClientRect();return p.right<=q.left||p.left>=q.right||p.bottom<=q.top||p.top>=q.bottom})()", 'QR code Android visible');
await ev("fenHaut().close()"); await ev("gdMontrer(0).then(()=>1)"); await ev("go('home')"); await sleep(500); await ok("!$('[data-gdici]').hidden&&GD.fl.hidden", 'écran quitté : « Montrer l’écran »'); await clic('[data-gdici]'); await sleep(500); await ok("S.view==='parametres'&&!GD.fl.hidden", 'écran remontré');
await ev("gdMontrer(4).then(()=>1)"); await clic('[data-gdx]'); await ev("go('parametres',{cat:'aide'})"); await sleep(400); await ok("$('[data-gd=telephones].primary').textContent==='Reprendre'&&/étape 5/.test($('[data-pm-cat=aide]').innerText)", 'reprise où l’on s’était arrêté'); await shot('04-reprendre');
await ev("localStorage.setItem('lbk-sombre','1');go('parametres',{cat:'aide'});gdOuvrir('sms',7)"); await sleep(600); await shot('05-sombre'); await ev("localStorage.setItem('lbk-sombre','0');gdFermer()");
bilan();
