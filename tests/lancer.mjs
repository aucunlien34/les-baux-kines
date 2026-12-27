// Lance les suites une par une : node tests/lancer.mjs            → simplifiée (suites du fichier NOUVEAUTES)
//                                 node tests/lancer.mjs complete  → toutes les suites
//                                 node tests/lancer.mjs a b       → celles-là
// Plusieurs suites à la fois (LBK_VOIES, 2 par défaut : à 3, le PC s’est arrêté net pendant une campagne), chacune avec son dossier et ses ports.
// Un échec est rejoué une fois, seul, à la fin : s'il ne se reproduit pas, il est signalé « instable », jamais passé sous silence.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ICI = path.dirname(fileURLToPath(import.meta.url)), BASE = path.resolve(process.env.LBK_TESTS || path.join(os.tmpdir(), 'lbk-tests')), R = path.join(BASE, 'resultats');
const toutes = fs.readdirSync(path.join(ICI, 'suites')).filter((x) => x.endsWith('.mjs')).map((x) => x.slice(0, -4)).sort(), args = process.argv.slice(2);
const neuves = fs.readFileSync(path.join(ICI, 'NOUVEAUTES'), 'utf8').split(/\s+/).filter(Boolean);
const l = args[0] === 'complete' ? toutes : args.length ? args : neuves, inconnues = l.filter((x) => !toutes.includes(x));
if (inconnues.length) { console.log('Suites inconnues : ' + inconnues.join(', ')); process.exit(1); }
fs.mkdirSync(R, { recursive: true });
const jouer = (s, voie, suffixe = '') => new Promise((fini) => {
  const t = Date.now(), p = spawn(process.execPath, [path.join(ICI, 'suites', s + '.mjs')], { timeout: 330000, env: { ...process.env, LBK_TESTS: BASE, BAC: s, LBK_VOIE: String(voie) } }), b = [];
  p.stdout.on('data', (x) => b.push(x)); p.stderr.on('data', (x) => b.push(x));
  p.on('close', (code) => {
    const out = Buffer.concat(b).toString('utf8');
    fs.writeFileSync(path.join(R, s + suffixe + '.txt'), out);
    fini({ bon: code === 0 && /^TOUT BON/m.test(out), nb: (out.match(/^OK /gm) || []).length, ko: out.split('\n').filter((x) => /^ÉCHEC /.test(x)), s: Math.round((Date.now() - t) / 1000) });
  });
});
let mauvais = 0, instables = 0, total = 0;
const debut = Date.now(), attente = [...l], rejeux = [];
const dire = (etat, s, r, ko = []) => { total += r.nb; console.log(`${etat.padEnd(9)}${s.padEnd(26)}${String(r.nb).padStart(3)} contrôles  ${r.s} s`); for (const x of ko) console.log('           ' + x.slice(0, 260)); };
const voies = Math.max(1, Math.min(Number(process.env.LBK_VOIES) || 2, l.length));
// Avancement estimé toutes les 2 minutes, d'après la durée de chaque suite la dernière fois (55 s si elle est inconnue)
const FD = path.join(R, 'durees.json'), durees = (() => { try { return JSON.parse(fs.readFileSync(FD, 'utf8')); } catch { return {}; } })(), poids = (s) => durees[s] || 55, prevu = l.reduce((n, s) => n + poids(s), 0), encours = new Map();
let fait = 0;
const avance = setInterval(() => { const p = fait + [...encours].reduce((n, [s, t]) => n + Math.min(poids(s) * .95, (Date.now() - t) / 1000), 0); console.log(`AVANCEMENT environ ${Math.min(99, Math.round(p / prevu * 100))} %, reste environ ${Math.max(1, Math.round((prevu - p) / voies / 60))} min`); }, 120000);
await Promise.all(Array.from({ length: voies }, async (_, voie) => {
  await new Promise((r) => setTimeout(r, voie * 3000)); // départs décalés
  for (let s; (s = attente.shift());) { encours.set(s, Date.now()); const r = await jouer(s, voie); encours.delete(s); fait += poids(s); durees[s] = r.s; if (r.bon) dire('BON', s, r); else rejeux.push([s, r]); }
}));
for (const [s, premier] of rejeux) {
  const r = await jouer(s, 0, '-rejeu');
  if (r.bon) { instables++; dire('INSTABLE', s, r, premier.ko); } else { mauvais++; dire('ÉCHEC', s, r, r.ko); }
}
clearInterval(avance); fs.writeFileSync(FD, JSON.stringify(durees));
console.log(`\n${l.length} suites, ${total} contrôles réussis : ${mauvais ? mauvais + ' en échec' : 'tout est bon'}${instables ? `, ${instables} instable(s) à examiner` : ''}. ${Math.floor((Date.now() - debut) / 60000)} min ${Math.round((Date.now() - debut) / 1000) % 60} s, ${voies} à la fois.`);
process.exit(mauvais ? 1 : 0);
