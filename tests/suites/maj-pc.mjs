// Un PC à jour le dit à l'autre, qui se met à jour seul quand personne ne s'en sert, puis au téléphone des SMS.
// GitHub et l'installation sont simulés ; la reprise de la fenêtre (LBK_REPRISE) est vérifiée sur la vraie application.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const V = Number(process.env.LBK_VOIE) || 0, PA = 48750 + 10 * V, PB = PA + 3;
process.env.LBK_HEURE = 'reelle';
process.env.LBK_PC = JSON.stringify({ LBK_ADRESSES: '10.66.0.1', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PB + 1) });
const { OUT, PORT_PC, sleep, relier, v, ok, ev, lancerPc, aFermer, bilan } = await import('../harnais.mjs');
const D2 = path.join(OUT, 'pc-b'); fs.mkdirSync(D2);
const b0 = lancerPc({ LBK_REPRISE: 'cachee', LBK_DATA_DIR: D2, LBK_DESKTOP_DIR: path.join(D2, 'Bureau'), LBK_LAN_TCP: String(PB), LBK_LAN_UDP: String(PB + 1), LBK_ADRESSES: '10.66.0.2', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PA - 1), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT_PC + 2}` });
aFermer.push(b0);
const B = await relier(PORT_PC + 2, (x) => x.url.includes('lesbauxkines')), eb = B.evaluer, okb = (e, x) => ok(e, x, eb);
for (let i = 0; i < 100; i++) { if (await eb("typeof AG !== 'undefined' && !!AG && !!document.querySelector('#tuiles')") === true) break; await sleep(200); }
const attendre = async (qui, e, s) => { for (let i = 0; i < s * 5; i++) { if (await qui(e) === true) return i / 5; await sleep(200); } return -1; };
// ---------- Fenêtre cachée avant la mise à jour : toujours cachée après ----------
const visible = () => execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${b0.pid}).MainWindowHandle`], { encoding: 'utf8' }).trim() !== '0';
v(!visible() || 'fenêtre affichée', 'relancée cachée : aucune fenêtre, l’application fonctionne');

// ---------- Deux PC, même version : rien ----------
const pin = await ev('api.lanStartPairing()');
await eb(`(()=>{window.inst=[];window.rech=0;window.rel=null;api.checkUpdate=async()=>{rech++;return rel||{available:false,latest:S.info.version,current:S.info.version}};api.installUpdate=async(r)=>{inst.push(r)};MJ.pas=300;MJ.actif=0})()`);
await eb(`api.lanPair('127.0.0.1', ${PA}, '${pin}').then(() => apresAssociation()).then(() => 1)`);
await attendre(eb, 'AG.patients.length > 50', 30); await sleep(1500);
await okb("!MJ.voulue && !$('#updateBar').innerHTML && !inst.length", 'même version : rien');

// ---------- Téléphone relié au second PC, prévenu dès que le premier propose une appli plus récente ----------
const code = await eb('api.mobileStartPairing().then(r=>r.code)');
const jeton = (await (await fetch(`http://127.0.0.1:${PB}/api/pair`, { method: 'POST', body: JSON.stringify({ code, name: 'Téléphone SMS' }) })).json()).token;
const post = async (c, o) => (await fetch(`http://127.0.0.1:${PB}${c}`, { method: 'POST', headers: { 'X-LBK-Token': jeton }, body: JSON.stringify(o) })).json();
const { n } = await post('/api/attendre', { n: 0, s: 1 });
const reveil = post('/api/attendre', { n, s: 25 });
// ---------- Le premier PC passe en 9.1.0 ----------
await eb("(()=>{rel={available:true,latest:'9.1.0',current:S.info.version,installed:true,zipUrl:'x',notes:''};MJ.actif=Date.now()})()");
await ev("(()=>{S.info.version='9.1.0';S.info.smsAppli='9.1';return synchroniser().then(()=>1)})()");
v(await attendre(eb, "MJ.voulue === '9.1.0' && /9\\.1\\.0/.test($('#updateBar').innerText)", 15) >= 0, 'l’autre PC l’apprend et affiche le bandeau');
v((await reveil).n !== n, 'téléphone réveillé tout de suite');
await sleep(1500); await okb('inst.length === 0', 'PC en cours d’utilisation : rien ne s’installe');
// ---------- Jamais au milieu de quelque chose ----------
const inactif = 'MJ.actif=0;1';
await eb("void ouvrirReglagesAgenda('cabinet')"); await eb(inactif); await sleep(1200); await okb('inst.length === 0 && !mjLibre()', 'fenêtre ouverte : attend'); await eb('MJ.actif=Date.now();while(fenHaut())fenHaut().close()');
await eb("(()=>{go('messages')})()"); await sleep(400); await eb("$('#msgTxt').value='Message en cours';MJ.actif=0"); await sleep(1200); await okb('inst.length === 0 && !mjLibre()', 'message en cours d’écriture : attend');
await eb("MJ.actif=Date.now();$('#msgTxt').value='';go('home')"); await eb("S.draft={titulaireId:'x'};MJ.actif=0"); await sleep(1200); await okb('inst.length === 0', 'contrat en cours de saisie : attend'); await eb('MJ.actif=Date.now();S.draft=null;1');
await eb("S.data.settings.skipVersion='9.1.0';MJ.actif=0"); await sleep(1200); await okb('inst.length === 0', '« Ignorer cette version » : respecté');
// ---------- Libre : une seule installation ----------
await eb("S.data.settings.skipVersion='';MJ.actif=0"); v(await attendre(eb, 'inst.length === 1', 10) >= 0, 'plus personne depuis 5 minutes : mise à jour seule');
await okb("inst[0].latest === '9.1.0' && inst[0].seule === true", 'version de GitHub, reprise de la fenêtre demandée'); await sleep(1500);
await okb('inst.length === 1 && rech <= 2', 'pas de nouvel essai tout de suite, GitHub peu interrogé');
await eb("localStorage.setItem(MJ_ESSAIS,JSON.stringify({v:'9.1.0',n:3,le:0}));1"); await sleep(1200); await okb('inst.length === 1', 'trois essais au plus');
// ---------- Après le redémarrage ----------
await eb("S.info.version='9.1.0';mjDemarrer()"); await okb("/mise à jour en version 9\\.1\\.0/.test(document.body.innerText) && !localStorage.getItem(MJ_FAITE)", 'après le redémarrage : une phrase, une fois');
await ok("!MJ.voulue && !$('#updateBar').innerHTML", 'le PC à jour ne fait rien');
v(B.erreurs.length === 0 || B.erreurs.join('\n'), 'aucune erreur JavaScript sur le second PC');
bilan();
