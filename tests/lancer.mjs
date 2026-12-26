// Lance les suites une par une : node tests/lancer.mjs            → simplifiée (suites du fichier NOUVEAUTES)
//                                 node tests/lancer.mjs complete  → toutes les suites
//                                 node tests/lancer.mjs a b       → celles-là
// Un échec est rejoué une fois : s'il ne se reproduit pas, il est signalé « instable », jamais passé sous silence.
import { spawnSync } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ICI = path.dirname(fileURLToPath(import.meta.url)), BASE = path.resolve(process.env.LBK_TESTS || path.join(os.tmpdir(), 'lbk-tests')), R = path.join(BASE, 'resultats');
const toutes = fs.readdirSync(path.join(ICI, 'suites')).filter((x) => x.endsWith('.mjs')).map((x) => x.slice(0, -4)).sort(), args = process.argv.slice(2);
const neuves = fs.readFileSync(path.join(ICI, 'NOUVEAUTES'), 'utf8').split(/\s+/).filter(Boolean);
const l = args[0] === 'complete' ? toutes : args.length ? args : neuves, inconnues = l.filter((x) => !toutes.includes(x));
if (inconnues.length) { console.log('Suites inconnues : ' + inconnues.join(', ')); process.exit(1); }
fs.mkdirSync(R, { recursive: true });
const jouer = (s, suffixe = '') => { const t = Date.now(), r = spawnSync(process.execPath, [path.join(ICI, 'suites', s + '.mjs')], { encoding: 'utf8', timeout: 330000, env: { ...process.env, LBK_TESTS: BASE, BAC: s } }), out = (r.stdout || '') + (r.stderr || ''); fs.writeFileSync(path.join(R, s + suffixe + '.txt'), out); return { bon: r.status === 0 && /^TOUT BON/m.test(out), nb: (out.match(/^OK /gm) || []).length, ko: out.split('\n').filter((x) => /^ÉCHEC /.test(x)), s: Math.round((Date.now() - t) / 1000) }; };
let mauvais = 0, instables = 0, total = 0;
for (const s of l) {
  let r = jouer(s), etat = r.bon ? 'BON' : 'ÉCHEC'; const premier = r.ko;
  if (!r.bon) { r = jouer(s, '-rejeu'); if (r.bon) { etat = 'INSTABLE'; instables++; } else mauvais++; }
  total += r.nb;
  console.log(`${etat.padEnd(9)}${s.padEnd(26)}${String(r.nb).padStart(3)} contrôles  ${r.s} s`);
  for (const x of (r.bon ? premier : r.ko)) console.log('           ' + x.slice(0, 260));
}
console.log(`\n${l.length} suites, ${total} contrôles réussis : ${mauvais ? mauvais + ' en échec' : 'tout est bon'}${instables ? `, ${instables} instable(s) à examiner` : ''}.`);
process.exit(mauvais ? 1 : 0);
