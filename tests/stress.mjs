// Stress test des deux PC : pannes nettes à répétition (taskkill /F), SMS en file, 10 téléphones, modifications continues.
//   node tests/stress.mjs [pannes=6] [sms=120]     (environ 8 minutes ; construire.ps1 d'abord)
// À la fin : chaque SMS parti une fois et une seule, aucune modification perdue, les deux PC identiques.
import fs from 'node:fs'; import path from 'node:path';
const PANNES = Number(process.argv[2]) || 6, NB = Number(process.argv[3]) || 120;
const V = Number(process.env.LBK_VOIE) || 0, PA = 48750 + 10 * V, PB = PA + 3;
Object.assign(process.env, { BAC: process.env.BAC || 'stress', LBK_HEURE: 'reelle', DELAI: String(12 * 60000), LBK_PC: JSON.stringify({ LBK_ADRESSES: '10.66.0.1', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PB + 1) }) });
const { OUT, PORT_PC, sleep, relier, v, ev, errs, lancerPc, premier, aFermer, tuer, bilan } = await import('./harnais.mjs');
const D2 = path.join(OUT, 'pc-b'); fs.mkdirSync(D2);
const lancer = { A: () => lancerPc(), B: () => lancerPc({ LBK_DATA_DIR: D2, LBK_DESKTOP_DIR: path.join(D2, 'Bureau'), LBK_LAN_TCP: String(PB), LBK_LAN_UDP: String(PB + 1), LBK_ADRESSES: '10.66.0.2', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PA - 1), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT_PC + 2}` }) };
const pc = { A: { port: PA, cdp: PORT_PC, p: premier, ev, erreurs: errs, vivant: true }, B: { port: PB, cdp: PORT_PC + 2 } };
const allumer = async (k) => {
  const x = pc[k]; x.p = lancer[k](); aFermer.push(x.p);
  const l = await relier(x.cdp, (t) => t.url.includes('lesbauxkines')); x.ev = l.evaluer; x.erreurs = l.erreurs;
  for (let i = 0; i < 150; i++) { if (await x.ev("typeof AG !== 'undefined' && !!AG && !!document.querySelector('#tuiles')") === true) break; await sleep(200); }
  x.vivant = true;
};
const jusqua = async (f, s) => { const t = Date.now(); while (Date.now() - t < s * 1000) { if (await f()) return true; await sleep(300); } return false; };
const alea = (n) => Math.floor(Math.random() * n), jsErr = [];
await allumer('B');
const pin = await ev('api.lanStartPairing()');
await pc.B.ev(`api.lanPair('127.0.0.1', ${PA}, '${pin}').then(() => apresAssociation()).then(() => 1)`);
await ev('majLanStatus().then(() => synchroniser()).then(() => 1)');
v(await jusqua(async () => await pc.B.ev('AG.patients.length') === 150, 30), 'deux PC associés, données recopiées');

// Gros agenda : 6 000 rendez-vous passés en plus
await ev(`(async()=>{const n=agNow(),k=agPraticiens(),d0=D.today();for(let i=0;i<6000;i++)AG.rdv.push({id:'st'+i,praticienId:k[i%k.length].id,patientId:AG.patients[i%150].id,type:'',libelle:'',date:D.addDays(d0,-(2+i%200)),heure:'0'+(8+i%2)+':'+(i%2?'30':'00'),duree:30,materiels:[],motif:'',note:'',domicile:false,statut:'',creePar:'stress',creeLe:n,maj:n});await agEnregistrer()})()`);
v(await jusqua(async () => await pc.B.ev("AG.rdv.filter(r=>r.id.startsWith('st')).length") === 6000, 40), '6 000 rendez-vous de plus, recopiés');

const associer = async (nom) => { const code = await ev('api.mobileStartPairing().then(r=>r.code)'); const r = await (await fetch(`http://127.0.0.1:${PA}/api/pair`, { method: 'POST', body: JSON.stringify({ code, name: nom }) })).json(); await sleep(250); return r.token; };
const jetons = []; for (let i = 0; i < 11; i++) jetons.push(await associer('Tél ' + i));
await ev("(async()=>{S.data.settings.rappels={...rpReglages(),sms:false};await persist()})()");
v(await jusqua(async () => await pc.B.ev('S.data.telephones.length') === 11, 20), '11 téléphones connus des deux PC');

// ---------- Téléphone des SMS : même logique que Api.java et Envoi.java ----------
let fini = false, tete = 'A', bascules = 0, plusLong = 0, dernierOk = Date.now();
const partis = new Map(), memoire = new Map(), dejaDits = []; let reserve = null;
const brut = async (k, chemin, corps, jeton, ms) => { const r = await fetch(`http://127.0.0.1:${pc[k].port}${chemin}`, { method: corps ? 'POST' : 'GET', signal: AbortSignal.timeout(ms), headers: { 'X-LBK-Token': jeton }, body: corps && JSON.stringify(corps) }); const d = await r.json(); if (!r.ok || d.err) throw new Error(r.status + ' ' + d.err); return d; };
const post = async (chemin, corps, ms = 20000) => {
  for (const k of [tete, tete === 'A' ? 'B' : 'A']) try { const r = await brut(k, chemin, corps, jetons[0], ms); if (k !== tete) { tete = k; bascules++; } plusLong = Math.max(plusLong, Date.now() - dernierOk); dernierOk = Date.now(); return r; } catch { /* suivant */ }
  throw new Error('PC injoignables');
};
const ag = (c) => post('/api/agenda', { client: 'android', version: '1.9', ...c });
const envoyer = async (x) => {
  if (memoire.has(x.cle)) { await ag({ action: 'rappelSmsFait', id: x.id, deja: memoire.get(x.cle) }); dejaDits.push(x.id); reserve = null; return; }
  if (!x.ref) x.ref = Math.random().toString(36).slice(2); reserve = x;
  if (!(await ag({ action: 'rappelSmsFait', id: x.id, ref: x.ref })).n) { reserve = null; return; }
  memoire.set(x.cle, Date.now()); partis.set(x.id, (partis.get(x.id) || 0) + 1); reserve = null; // SMS parti
  ag({ action: 'rappelSmsStatut', id: x.id, statut: 'recu' }).catch(() => {});
};
const telSms = (async () => {
  let n = 0;
  while (!fini) try {
    if (reserve) await envoyer(reserve);
    const r = await ag({ action: 'rappelsSms' });
    for (const x of r.liste.filter((y) => y.libere && !y.fait).slice(0, 15)) { await envoyer(x); await sleep(60); }
    n = (await post('/api/attendre', { n, s: 3 }, 8000)).n;
  } catch { await sleep(400); }
})();
// ---------- 10 téléphones qui lisent sans arrêt ----------
const lus = [0, 0], tels = jetons.slice(1).map(async (j, i) => { let k = i % 2 ? 'A' : 'B'; while (!fini) { try { await brut(k, i % 3 ? '/api/etat' : '/api/agenda', i % 3 ? null : { action: 'rappelsHistorique' }, j, 25000); lus[0]++; } catch { lus[1]++; k = k === 'A' ? 'B' : 'A'; } await sleep(300 + alea(400)); } });
// ---------- Modifications continues, sur un PC allumé ----------
const ecrits = new Map(); let nEcrits = 0;
const saisies = (async () => { while (!fini) { const k = ['A', 'B'].filter((q) => pc[q].vivant)[alea(2)] || (pc.A.vivant ? 'A' : 'B'), i = alea(150), n = ++nEcrits; try {
  const r = await Promise.race([pc[k].ev(`(async()=>{const p=[...AG.patients].sort((a,b)=>a.id<b.id?-1:1)[${i}];p.note='N${n}';p.maj=agNow();await agEnregistrer();return p.id+' '+p.maj})()`), sleep(6000)]);
  if (typeof r === 'string' && r.includes(' 20')) { const [id, maj] = r.split(' '), a = ecrits.get(id); if (!a || maj > a.maj) ecrits.set(id, { maj, n }); } } catch { /* PC tombé */ } await sleep(350); } })();

// ---------- Pannes ----------
const ids = [];
for (let c = 0; c < PANNES; c++) {
  const vit = pc.A.vivant ? 'A' : 'B';
  ids.push(...JSON.parse(await pc[vit].ev(`(async()=>{const l=AG.patients.filter(p=>rpMobile(p)),out=[];for(let i=0;i<${Math.ceil(NB / PANNES)};i++){out.push((await rpEnvoyerListe(l[(i+${c * 20})%l.length],'cabinetSms','Stress ${c}-'+i,'Test')).id)}await rpForcer(out);return JSON.stringify(out)})()`)));
  await sleep(1500 + alea(2500)); // en plein envoi
  const k = c % 4 === 3 ? (tete === 'A' ? 'B' : 'A') : tete; // le plus souvent, celui qui sert le téléphone
  jsErr.push(...pc[k].erreurs); pc[k].vivant = false; tuer(pc[k].p.pid);
  console.log(`      panne ${c + 1}/${PANNES} : PC ${k}, ${partis.size}/${ids.length} SMS partis`);
  await sleep(6000 + alea(4000));
  await allumer(k); await sleep(5000);
}
v(await jusqua(() => partis.size === ids.length, 150), `tous les SMS sont partis (${partis.size}/${ids.length})`);
await sleep(2000); fini = true; await Promise.race([Promise.all([telSms, saisies, ...tels]), sleep(28000)]);
for (const k of ['A', 'B']) await pc[k].ev('synchroniser().then(()=>1)');
await sleep(4000);

// ---------- Bilan ----------
v([...partis.values()].every((n) => n === 1) || [...partis].filter(([, n]) => n > 1).join(' '), 'aucun SMS parti deux fois');
v([...partis.keys()].every((x) => ids.includes(x)), 'aucun SMS inconnu');
const empreinte = "JSON.stringify([AG.patients,AG.rdv,AG.envois].map(l=>[...l].sort((a,b)=>a.id<b.id?-1:1).map(x=>x.id+(x.maj||'')+(x.note||'')+(x.rappelSms||''))))";
let ea, eb; await jusqua(async () => { ea = await pc.A.ev(empreinte); eb = await pc.B.ev(empreinte); return ea === eb; }, 30);
v(ea === eb, 'les deux PC ont exactement les mêmes données');
for (const k of ['A', 'B']) v(await pc[k].ev(`(()=>{const l=${JSON.stringify(ids)};return l.every(i=>{const e=AG.envois.find(x=>x.id===i);return e&&e.rappelSms})})()`) === true, `PC ${k} : tous les SMS notés envoyés`);
const notes = JSON.parse(await pc.A.ev('JSON.stringify(AG.patients.map(p=>[p.id,p.note,p.maj]))')), perdues = notes.filter(([id, note, maj]) => ecrits.has(id) && maj < ecrits.get(id).maj);
v(perdues.length === 0 || JSON.stringify(perdues.slice(0, 5)), `aucune modification perdue (${nEcrits} saisies)`);
v(await pc.A.ev("AG.rdv.filter(r=>r.id.startsWith('st')).length") === 6000, 'aucun rendez-vous perdu');
jsErr.push(...pc.B.erreurs, ...pc.A.erreurs); v(jsErr.length === 0 || jsErr.slice(0, 3).join('\n'), 'aucune erreur JavaScript pendant les pannes');
console.log(`      ${bascules} bascules, plus longue coupure du téléphone des SMS : ${(plusLong / 1000).toFixed(1)} s ; ${dejaDits.length} doublon(s) évité(s) ; ${lus[0]} lectures, ${lus[1]} refaites sur l'autre PC`);
bilan();
