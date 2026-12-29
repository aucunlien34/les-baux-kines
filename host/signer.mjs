// Signe une version déjà publiée : node host/signer.mjs 2.31.0
// GitHub construit la version ; ce PC vérifie que son contenu est bien celui du dépôt local, puis la signe avec une clé
// que GitHub n'a pas (~/les-baux-kines-keys/maj-signature.pem). Sans cette signature, aucune application ne propose la version.
// Clé perdue : plus aucune mise à jour automatique possible. En garder une copie à l'abri.
import { execFileSync } from 'node:child_process'; import crypto from 'node:crypto'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), version = (process.argv[2] || '').replace(/^v/, ''), tag = 'v' + version;
const arret = (m) => { console.error('REFUS : ' + m); process.exit(1); };
if (!/^\d+\.\d+\.\d+$/.test(version)) arret('version attendue, par exemple 2.31.0');
const git = (...a) => execFileSync('git', ['-C', RACINE, ...a], { maxBuffer: 1e9 }), gh = (...a) => execFileSync('gh', a, { cwd: RACINE, encoding: 'utf8', maxBuffer: 1e9 });
const cle = fs.readFileSync(process.env.LBK_CLE_MAJ || path.join(os.homedir(), 'les-baux-kines-keys', 'maj-signature.pem'));

// La clé publique de l'application doit être celle de cette clé privée
const n = Buffer.from(crypto.createPublicKey(cle).export({ format: 'jwk' }).n, 'base64url').toString('base64');
if (!git('show', tag + ':host/Program.cs').toString().includes('<Modulus>' + n + '</Modulus>')) arret('la clé ne correspond pas à celle de l’application');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lbk-signature-')), zip = path.join(dir, `LesBauxKines-portable-${version}.zip`);
gh('release', 'download', tag, '--dir', dir, '--pattern', '*.zip');
const contenu = path.join(dir, 'contenu'); fs.mkdirSync(contenu);
execFileSync(path.join(process.env.WINDIR, 'System32', 'tar.exe'), ['-xf', zip, '-C', contenu]);
const base = path.join(contenu, fs.readdirSync(contenu)[0]);

// Chaque fichier de l'archive, sauf le programme compilé, doit être identique au dépôt local (fins de ligne mises à part)
const texte = (b) => (b.includes(0) ? b : Buffer.from(b.toString('latin1').replace(/\r\n/g, '\n'), 'latin1'));
const suivis = new Set(git('-c', 'core.quotepath=off', 'ls-tree', '-r', '--name-only', tag).toString().split('\n').filter(Boolean));
const ecarts = [], compiles = []; let verifies = 0;
for (const f of fs.readdirSync(base, { recursive: true })) {
  const p = path.join(base, f), rel = f.replace(/\\/g, '/');
  if (fs.statSync(p).isDirectory()) continue;
  if (/^[^/]+\.exe$/.test(rel)) { compiles.push(rel); continue; }
  const source = [rel, 'host/lib/' + rel, ...(/\.exe\.config$/.test(rel) ? ['host/App.config'] : [])].find((x) => suivis.has(x));
  if (!source) { ecarts.push(rel + ' (absent du dépôt)'); continue; }
  if (texte(git('show', `${tag}:${source}`)).equals(texte(fs.readFileSync(p)))) verifies++; else ecarts.push(rel + ' (différent)');
}
if (ecarts.length) arret('contenu inattendu dans ' + dir + ' :\n  ' + ecarts.join('\n  '));
if (compiles.length !== 1) arret('programmes trouvés : ' + compiles.join(', '));

const sha = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
// L'application se met à jour par le zip. L'installateur n'est ni lu (antivirus) ni vérifiable ici : empreinte nulle, donc refusé comme mise à jour
const ligne = `lbk1 ${version} zip=${sha(zip)} exe=${'0'.repeat(64)}`, signature = crypto.sign('RSA-SHA256', Buffer.from(ligne), cle);
if (!crypto.verify('RSA-SHA256', Buffer.from(ligne), crypto.createPublicKey(cle), signature)) arret('signature incorrecte');
const fichier = path.join(dir, `LesBauxKines-${version}.sig`);
fs.writeFileSync(fichier, ligne + '\n' + signature.toString('base64') + '\n');
if (process.argv[3] === '--essai') console.log('Essai, rien n’est publié : ' + fichier);
else gh('release', 'upload', tag, fichier);
console.log(`${tag} signée : ${verifies} fichiers identiques au dépôt, 1 programme compilé par GitHub.`);
