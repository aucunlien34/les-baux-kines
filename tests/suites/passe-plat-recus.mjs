// Documents reçus (scan d'un téléphone, fichier d'un autre PC) : dans le passe-plat, avec une pastille jusqu'à « Traité ».
import fs from 'node:fs'; import path from 'node:path';
const { ev, ok, v, shot, sleep, bilan, clic, OUT, PORT } = await import('../harnais.mjs');
const code = await ev('api.mobileStartPairing().then(r=>r.code)');
const { token } = await (await fetch(`http://127.0.0.1:${PORT}/api/pair`, { method: 'POST', body: JSON.stringify({ code, name: 'Téléphone Essai' }) })).json();
const jpeg = await ev("(()=>{const c=document.createElement('canvas');c.width=300;c.height=420;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,300,420);return c.toDataURL('image/jpeg')})()");
await ev("window.NT=[];api.notifier=async(t,x)=>{NT.push(t+'|'+x)}");
const scan = async (nom) => (await fetch(`http://127.0.0.1:${PORT}/api/scan`, { method: 'POST', headers: { 'X-LBK-Token': token }, body: JSON.stringify({ bureau: true, pc: '', nom, pages: [jpeg] }) })).json();
await ok("$('#topnav [data-nav=\"transfert\"] .nav-nb').hidden", 'rien reçu : pas de pastille');
const r = await scan('Essai un'); v(r.ok === true && r.fichier === 'Essai un.pdf' || JSON.stringify(r), 'scan envoyé par le téléphone'); await sleep(400);
v(fs.existsSync(path.join(OUT, 'Bureau', 'Essai un.pdf')), 'PDF sur le Bureau');
const nb = "(()=>{const p=$('#topnav [data-nav=\"transfert\"] .nav-nb');return p.hidden?0:Number(p.textContent)})()";
await ok(`${nb}===1&&/1 document à traiter/.test($('.tile[data-mod="transfert"]').innerText)`, 'pastille en haut et sur l’accueil, sans changer d’écran'); await shot('1-accueil');
await ok("NT.join()==='Téléphone Essai vous a envoyé un document|Essai un.pdf'||NT.join()", 'notification Windows : expéditeur et document');
await ev("(()=>{const t=S.data.telephones.find(x=>x.name==='Téléphone Essai');window.QUI=msgParticipants()[1];t.moi=QUI.id})()");
await scan('Essai deux'); await ev("window.dispatchEvent(new CustomEvent('lbk:flux:recu',{detail:{transfert:'f1',de:'PC Essai',nom:'Fichier.docx',total:2048,recu:2048,etat:'fini',path:'C:/x/Fichier.docx'}}));window.dispatchEvent(new CustomEvent('lbk:lan:fichier',{detail:{path:'C:/x/Relais.pdf',telephone:'Autre téléphone'}}))"); await sleep(400);
await ok(`${nb}===4`, 'scans et fichiers d’un autre PC comptés'); await clic('#topnav [data-nav="transfert"]'); await sleep(600);
await ok("(()=>{const t=$('#ppRecus').innerText;return /Essai un\\.pdf/.test(t)&&/Téléphone Essai/.test(t)&&/Relais\\.pdf/.test(t)&&t.includes(QUI.nom)&&NT.includes(QUI.nom+' vous a envoyé un document|Essai deux.pdf')&&NT.includes('PC Essai vous a envoyé un document|Fichier.docx')&&/Autre téléphone/.test(t)&&/Fichier\\.docx/.test(t)})()", 'tous dans « Reçus », avec l’expéditeur'); await shot('2-recus');
await ev("$$('.pp-recu').find(x=>/Essai un/.test(x.innerText)).querySelector('input').click()"); await sleep(300);
await ok(`${nb}===3&&/Essai un/.test($$('.pp-recu').pop().innerText)&&$$('.pp-recu').pop().classList.contains('traite')`, 'case « Traité » : la pastille baisse, la ligne passe en bas');
await ev("$$('.pp-recu').pop().querySelector('input').click()"); await sleep(200); await ok(`${nb}===4`, 'décochée : de nouveau à traiter'); await ev("$$('.pp-recu').find(x=>/Essai un/.test(x.innerText)).querySelector('input').click()"); await sleep(200);
// Dossier au choix
const DOS = path.join(OUT, 'Mes documents reçus'); fs.mkdirSync(DOS, { recursive: true });
await ev("go('parametres',{cat:'pc'})"); await sleep(500); await ok("$('#ppDossier').value===''&&$('#ppDossier').placeholder==='Bureau'", 'dossier du passe-plat : Bureau par défaut');
await ev(`window.z_dir=api.chooseDir;api.chooseDir=async()=>${JSON.stringify(DOS)}`); await clic('[data-ppdos]'); await sleep(600); await ok(`$('#ppDossier').value===${JSON.stringify(DOS)}`, 'dossier choisi'); await shot('4-reglage');
const r3 = await scan('Essai trois'); v(r3.dossier === 'Mes documents reçus' && fs.existsSync(path.join(DOS, 'Essai trois.pdf')) && !fs.existsSync(path.join(OUT, 'Bureau', 'Essai trois.pdf')) || JSON.stringify(r3), 'scan rangé dans ce dossier'); await sleep(300);
await ok("ppOu(PP.recus[0].path)==='dans « Mes documents reçus »'", 'emplacement affiché');
fs.renameSync(DOS, DOS + ' x'); const r4 = await scan('Essai quatre'); v(r4.dossier === '' && fs.existsSync(path.join(OUT, 'Bureau', 'Essai quatre.pdf')) || JSON.stringify(r4), 'dossier introuvable : sur le Bureau, rien n’est perdu'); fs.renameSync(DOS + ' x', DOS);
await ev("(async()=>{PP.recus=PP.recus.filter(x=>!/trois|quatre/.test(x.nom));ppGarder()})()");
// Fermeture puis réouverture
await ev('location.reload()').catch(() => {}); for (let i = 0; i < 60 && await ev("typeof AG!=='undefined'&&!!AG&&!!$('#tuiles')").catch(() => false) !== true; i++) await sleep(250); await sleep(500);
await ok(`${nb}===3&&PP.recus.length===4&&/3 documents à traiter/.test($('.tile[data-mod="transfert"]').innerText)`, 'après réouverture : liste et pastille gardées');
const r5 = await scan('Essai cinq'); v(r5.dossier === 'Mes documents reçus' || JSON.stringify(r5), 'après réouverture : dossier gardé'); await ev("PP.recus.shift();ppGarder();go('parametres',{cat:'pc'})"); await sleep(400); await clic('[data-ppbureau]'); await sleep(400); await ok("ppDossier()===''", 'retour au Bureau');
await ev("go('transfert')"); await sleep(500); await clic('[data-pp-tous]'); await ok(`${nb}===0&&$$('.pp-recu.traite').length===4`, 'tout traité : pastille disparue'); await ev("$$('.toast').forEach(t=>t.remove());1");await shot('3-traites');
await ok("(()=>{const b=document.scrollingElement;return b.scrollWidth<=b.clientWidth})()", 'pas de débordement'); await clic('[data-pp-oter]'); await ok("PP.recus.length===0&&JSON.parse(localStorage.getItem('lbk-pp-recus')).length===0", 'traités retirés de la liste');
v(fs.existsSync(path.join(OUT, 'Bureau', 'Essai un.pdf')), 'le document reste sur le Bureau');
await ok("(()=>{PP.recus=[...Array(60).keys()].map(i=>({transfert:'z'+i,nom:'n',etat:'fini',...(i%2?{traite:'x'}:{})}));ppGarder();return PP.recus.length===50&&ppATraiter().length===30})()", 'liste longue : jamais un document à traiter oublié');
bilan();
