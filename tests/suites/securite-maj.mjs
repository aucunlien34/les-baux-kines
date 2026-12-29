// 2.31.0 : une mise à jour n'est proposée et installée que si elle porte la signature du cabinet (clé d'essai, serveur local)
import http from 'node:http'; import crypto from 'node:crypto'; import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const V = Number(process.env.LBK_VOIE) || 0, PW = 48790 + V, base = `http://127.0.0.1:${PW}/`;
const paire = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 }), bonne = paire(), autre = paire();
const b64 = (x) => Buffer.from(x, 'base64url').toString('base64'), j = bonne.publicKey.export({ format: 'jwk' });
process.env.LBK_PC = JSON.stringify({ LBK_ESSAI_CLE: `<RSAKeyValue><Modulus>${b64(j.n)}</Modulus><Exponent>${b64(j.e)}</Exponent></RSAKeyValue>`, LBK_ESSAI_BASE: base, LBK_UPDATE_URL: base + 'latest' });
const fichiers = new Map(); let demandes = [];
http.createServer((q, r) => { demandes.push(q.url); const f = fichiers.get(q.url); if (!f) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Length': f.length }); r.end(f); }).listen(PW, '127.0.0.1');
const { ev, v, OUT, BASE, bilan } = await import('../harnais.mjs');

// Archive volontairement incomplète : « incomplète » veut dire que la signature et l'empreinte ont été acceptées, sans rien remplacer
const d = path.join(OUT, 'faux'); fs.mkdirSync(path.join(d, 'Les Baux'), { recursive: true }); fs.writeFileSync(path.join(d, 'Les Baux', 'vide.txt'), 'essai');
execFileSync(path.join(process.env.WINDIR, 'System32', 'tar.exe'), ['-a', '-cf', path.join(d, 'a.zip'), '-C', d, 'Les Baux']);
const zip = fs.readFileSync(path.join(d, 'a.zip')), sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const publier = (ver, { cle = bonne, sigVer = ver, contenu = zip, sig = true, retouche = (x) => x } = {}) => {
  const ligne = `lbk1 ${sigVer} zip=${sha(zip)} exe=${'0'.repeat(64)}`, noms = [`LesBauxKines-portable-${ver}.zip`, ...(sig ? [`LesBauxKines-${ver}.sig`] : [])];
  fichiers.clear(); demandes = [];
  fichiers.set(`/v${ver}/${noms[0]}`, contenu);
  if (sig) fichiers.set(`/v${ver}/${noms[1]}`, Buffer.from(retouche(ligne) + '\n' + crypto.sign('RSA-SHA256', Buffer.from(ligne), cle.privateKey).toString('base64') + '\n'));
  fichiers.set('/latest', Buffer.from(JSON.stringify({ tag_name: 'v' + ver, body: '', html_url: '', assets: noms.map((name) => ({ name, size: 1, browser_download_url: base + `v${ver}/` + name })) })));
};
const installer = (ver, plus = {}) => ev(`api.installUpdate(${JSON.stringify({ latest: ver, zipUrl: 'https://exemple.invalid/x.zip', installed: true, ...plus })}).then(()=>'INSTALLÉE',e=>e.message)`);
const attendu = (x, re, t) => v(re.test(x) || x, t);

publier('9.1.0'); v((await ev('api.checkUpdate()')).available === true, 'version signée : proposée');
attendu(await installer('9.1.0'), /incomplète/, 'signature et empreinte bonnes : acceptées');
v(!demandes.some((x) => /invalid/.test(x)) && demandes.includes('/v9.1.0/LesBauxKines-portable-9.1.0.zip'), 'adresse construite par le programme, pas celle reçue');
publier('9.1.0', { sig: false }); const r = await ev('api.checkUpdate()');
v((r.available === false && r.enAttente === true) || JSON.stringify(r), 'version sans signature : pas proposée');
attendu(await installer('9.1.0'), /signature/, 'sans signature : refusée');
publier('9.1.0', { cle: autre }); attendu(await installer('9.1.0'), /signature/, 'signée par une autre clé : refusée');
publier('9.1.0', { retouche: (l) => l.replace(/zip=../, 'zip=ff') }); attendu(await installer('9.1.0'), /signature/, 'empreinte retouchée : refusée');
publier('9.2.0', { sigVer: '9.1.0' }); attendu(await installer('9.2.0'), /signature/, 'signature d’une autre version : refusée');
publier('9.1.0', { contenu: Buffer.concat([zip, Buffer.from('x')]) }); attendu(await installer('9.1.0'), /altéré/, 'fichier modifié après signature : refusé');
publier('1.0.0'); attendu(await installer('1.0.0'), /non valable/, 'retour à une ancienne version : refusé');
attendu(await installer('9.1.0/../x'), /non valable/, 'numéro trafiqué : refusé');
await ev('checkForUpdate(true)'); publier('9.3.0', { sig: false }); await ev('checkForUpdate(true)');
v(await ev("[...document.querySelectorAll('.toast')].some(t=>/en cours de publication/.test(t.innerText))"), 'recherche à la main : « en cours de publication »');
v(!fs.existsSync(path.join(BASE, 'app', 'Les Baux Kinés', 'vide.txt')), 'application de test intacte');
bilan();
