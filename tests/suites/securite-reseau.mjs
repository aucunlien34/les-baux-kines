// 2.31.0 : un appareil inconnu ne peut ni saturer le PC, ni lui faire garder de gros envois ; les appareils associés ne voient aucune différence
import net from 'node:net';
process.env.BAC = process.env.BAC || 'securite-reseau';
const { ev, v, sleep, bilan, PORT, premier } = await import('../harnais.mjs');
import { execFileSync } from 'node:child_process';
const base = `http://127.0.0.1:${PORT}`, J = JSON.stringify;
const memoire = () => Number(execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${premier.pid}).PrivateMemorySize64`], { encoding: 'utf8' }).trim()) / 1048576;
const ouvrir = () => new Promise((ok) => { const s = net.connect(PORT, '127.0.0.1'), o = { s, ferme: false, recu: Buffer.alloc(0), t: Date.now() }; s.on('data', (d) => { o.recu = Buffer.concat([o.recu, d]); }); s.on('error', () => {}); s.on('close', () => { o.ferme = true; o.duree = (Date.now() - o.t) / 1000; }); s.on('connect', () => ok(o)); });
const http = async (requete, corps, attente = 4000) => { const o = await ouvrir(); o.s.write(requete); if (corps) o.s.write(corps); for (let i = 0; i < attente / 50 && !o.ferme; i++) await sleep(50); o.s.destroy(); return o.recu.toString('utf8'); };

// ---------- Associé : tout marche comme avant ----------
const code = await ev('api.mobileStartPairing().then(r=>r.code)');
const { token } = await (await fetch(base + '/api/pair', { method: 'POST', body: J({ code, name: 'Essai' }) })).json();
v(!!token, 'association par code'); const tete = { 'X-LBK-Token': token };
v((await fetch(base + '/api/etat', { headers: tete })).status === 200, 'téléphone associé : accepté');
const photo = Buffer.from([0xFF, 0xD8, 0xFF, 0xC0, 0, 11, 8, 0, 10, 0, 10, 1, 1, 0x11, 0, 0xFF, 0xD9]), page = Buffer.concat([photo.subarray(0, 15), Buffer.alloc(6e6, 1), photo.subarray(15)]).toString('base64');
const scan = await (await fetch(base + '/api/scan', { method: 'POST', headers: tete, body: J({ pages: [page], bureau: true, pc: '', nom: 'essai' }) })).json();
v(!scan.err || J(scan), 'téléphone associé : scan de 8 Mo reçu');

// ---------- Inconnu ----------
const r401 = await fetch(base + '/api/agenda', { method: 'POST', headers: { 'X-LBK-Token': 'faux' }, body: J({ action: 'jour', x: 'a'.repeat(300000) }) });
v(r401.status === 401 && /associé/.test((await r401.json()).err), 'jeton faux : réponse claire, même après un envoi');
v(/ 413 /.test(await http(`POST /api/pair HTTP/1.1\r\nContent-Length: 5000000\r\n\r\n`)), 'association : gros contenu refusé avant lecture');
v(/ 413 /.test(await http(`GET /api/etat HTTP/1.1\r\nContent-Length: 999999999999\r\n\r\n`)), 'taille absurde refusée');
{
  const avant = memoire(), l = []; for (let i = 0; i < 10; i++) l.push(await ouvrir());
  for (const o of l) { const n = Buffer.alloc(4); n.writeInt32BE(60 * 1024 * 1024); o.s.write(n); }
  await sleep(1500); const plus = memoire() - avant;
  v(plus < 100 || `${Math.round(plus)} Mo`, 'dix annonces de 60 Mo : mémoire non réservée');
  for (const o of l) o.s.destroy();
}
{ // Trop de connexions à la fois : refusées, puis de nouveau acceptées
  await sleep(500); const l = []; for (let i = 0; i < 60; i++) l.push(await ouvrir());
  await sleep(700); const refus = l.filter((o) => o.ferme).length, ouvertes = l.filter((o) => !o.ferme);
  v((refus >= 18 && refus <= 25) || refus, `60 connexions muettes : ${refus} refusées`);
  v(await ev('1+1') === 2, 'application toujours utilisable');
  const debut = Date.now(); while (ouvertes.some((o) => !o.ferme) && Date.now() - debut < 20000) await sleep(200);
  const durees = ouvertes.map((o) => o.duree);
  v((ouvertes.every((o) => o.ferme) && Math.max(...durees) < 18) || J(durees), 'connexions muettes coupées en 15 s');
  v((await fetch(base + '/api/etat', { headers: tete })).status === 200, 'ensuite, le téléphone associé passe');
}
{ // Attente longue d'un téléphone associé : ne prend pas la place des inconnus, n'est pas coupée
  const { n } = await (await fetch(base + '/api/attendre', { method: 'POST', headers: tete, body: J({ n: 0, s: 1 }) })).json();
  const t = Date.now(), r = await (await fetch(base + '/api/attendre', { method: 'POST', headers: tete, body: J({ n, s: 18 }) })).json();
  v((r.n === n && Date.now() - t > 17000) || J([r, Date.now() - t]), 'attente de 18 s d’un téléphone associé : pas coupée');
}
bilan();
