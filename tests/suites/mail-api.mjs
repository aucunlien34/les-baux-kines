// Envoi des e-mails par l'API de Brevo, Resend et Mailjet (services simulés : mêmes adresses, clés, corps et réponses)
import http from 'node:http';
const PORT_API = 48756 + 10 * (Number(process.env.LBK_VOIE) || 0);
process.env.BAC = process.env.BAC || 'mail-api';
process.env.LBK_PC = JSON.stringify({ LBK_MAIL_API: 'http://127.0.0.1:' + PORT_API });
const { ev, shot, v, ok, sleep, clic, taper, mettre, bilan } = await import('../harnais.mjs');
const recus = []; let refuser = null;
const srv = http.createServer((q, r) => {
  let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => {
    recus.push({ m: q.method, u: q.url, h: q.headers, b: JSON.parse(b) });
    const [c, x] = refuser ? refuser(q) : q.url === '/emails' ? [200, { id: 'x' }] : q.url === '/v3/smtp/email' ? [201, { messageId: '<x>' }] : [200, { Messages: [{ Status: 'success', To: [{ Email: 'x' }] }] }];
    r.writeHead(c, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(x));
  });
}).listen(PORT_API, '127.0.0.1');
const saisir = async (s, t) => { await ev(`document.querySelector(${JSON.stringify(s)}).value=''`); await clic(s); await taper(t); };
const vu = (s) => `document.querySelector('${s}').offsetWidth>0`;
const enregistrer = async () => { await clic('.overlay:not([hidden]) footer [data-ok]'); await sleep(500); };
const envoyer = (t = 'Bonjour é') => ev(`rpEnvoyerMail('patient@example.com','Sujet été','${t}').then(r=>r.ok?'ok':r.error)`);
await ev("(async()=>{window.z_urls=[];api.openUrl=(u)=>{z_urls.push(u)};S.data.settings.rappels={...rpReglages(),mail:false,cabinet:'Cabinet « Test »',tel:'0490000000'};S.data.settings.rappelsMail={};await persist();ouvrirRappels('compte')})()"); await sleep(700);
await ok("[...document.querySelector('#rpFourn').options].map(o=>o.text).join()==='Gmail,Brevo,Resend,Mailjet,Autre'", 'cinq hébergeurs au choix');

// Brevo
await mettre('#rpFourn', 'brevo');
await ok(`${vu('#rpFrom')}&&${vu('#rpPass')}&&!(${vu('#rpHost')})&&!(${vu('#rpUser')})&&document.querySelector('#rpPassT').textContent==='Clé API'`, 'Brevo : adresse et clé API seulement');
await saisir('#rpFrom', 'cabinet@example.com'); await enregistrer();
await ok("!!document.querySelector('#rpPass')&&rpCompte().host===''", 'sans clé : pas enregistré, et dit');
await saisir('#rpPass', 'cle-brevo'); await shot('1-brevo');
await clic('[data-etape]:last-of-type [data-lien], [data-lien*="keys/api"]'); await ok("/^https:\\/\\/app\\.brevo\\.com\\//.test(z_urls[0])", 'lien vers les clés de Brevo'); await enregistrer();
v(await envoyer() === 'ok', 'Brevo : envoyé'); let x = recus.at(-1);
v(x.m === 'POST' && x.u === '/v3/smtp/email' && x.h['api-key'] === 'cle-brevo' && /^LesBauxKines\//.test(x.h['user-agent']), 'Brevo : adresse et clé');
v(x.b.sender.email === 'cabinet@example.com' && x.b.sender.name === 'Cabinet « Test »' && x.b.to[0].email === 'patient@example.com' && x.b.subject === 'Sujet été' && /^Bonjour é\n\nMessage automatique/.test(x.b.textContent) || JSON.stringify(x.b), 'Brevo : contenu');

// Resend : la clé de Brevo n'est jamais réutilisée
await ev("ouvrirRappels('compte')"); await sleep(500); await ok("document.querySelector('#rpFourn').value==='brevo'&&/enregistré/.test(document.querySelector('#rpPass').placeholder)", 'réglage relu');
await mettre('#rpFourn', 'resend'); await ok("document.querySelector('#rpPass').placeholder===''&&/domaine/.test(document.querySelector('#rpAideCompte').textContent)", 'Resend : clé à saisir, domaine à valider');
await enregistrer(); await ok("rpCompte().service==='brevo'", 'autre service sans sa clé : rien ne change');
await saisir('#rpPass', 'cle-resend'); await shot('2-resend'); await enregistrer();
v(await envoyer() === 'ok', 'Resend : envoyé'); x = recus.at(-1);
v(x.u === '/emails' && x.h.authorization === 'Bearer cle-resend' && !!x.h['idempotency-key'] && !!x.h['user-agent'], 'Resend : adresse et clé');
v(x.b.from === '"Cabinet « Test »" <cabinet@example.com>' && x.b.to[0] === 'patient@example.com' && x.b.subject === 'Sujet été' && /^Bonjour é/.test(x.b.text) || JSON.stringify(x.b), 'Resend : contenu');
// Limite de débit : nouvel essai, même référence, un seul envoi compté
let n = 0; const de = recus.length; refuser = () => (++n < 3 ? [429, { message: 'Too many requests' }] : [200, { id: 'y' }]);
v(await envoyer() === 'ok' && recus.length === de + 3 && new Set(recus.slice(de).map((y) => y.h['idempotency-key'])).size === 1, 'trop de demandes : réessayé avec la même référence');
refuser = () => [403, { message: 'The example.com domain is not verified.' }];
{ const e = await envoyer(); v(e === 'Resend : erreur 403 (The example.com domain is not verified.)' || e, 'refus : la raison est affichée'); } refuser = null;

// Mailjet : deux clés
await ev("ouvrirRappels('compte')"); await sleep(500); await mettre('#rpFourn', 'mailjet');
await ok(`${vu('#rpUser')}&&!(${vu('#rpHost')})&&document.querySelector('[data-util] span').textContent==='Clé API'&&document.querySelector('#rpPassT').textContent==='Clé secrète'&&document.querySelector('#rpUser').value===''`, 'Mailjet : clé API et clé secrète');
await saisir('#rpUser', 'publique'); await saisir('#rpPass', 'secrete'); await shot('3-mailjet'); await enregistrer();
v(await envoyer() === 'ok', 'Mailjet : envoyé'); x = recus.at(-1); const g = x.b.Messages[0];
v(x.u === '/v3.1/send' && x.h.authorization === 'Basic ' + Buffer.from('publique:secrete').toString('base64'), 'Mailjet : adresse et clés');
v(g.From.Email === 'cabinet@example.com' && g.To[0].Email === 'patient@example.com' && g.Subject === 'Sujet été' && /^Bonjour é/.test(g.TextPart) || JSON.stringify(g), 'Mailjet : contenu');
refuser = () => [200, { Messages: [{ Status: 'error', Errors: [{ ErrorMessage: 'Sender not validated' }] }] }];
{ const e = await envoyer(); v(e === 'Mailjet : envoi refusé (Sender not validated)' || e, 'Mailjet : refus dans une réponse 200, vu'); }
refuser = () => [401, { ErrorMessage: 'API key authentication/authorization failure.', StatusCode: 401 }];
{ const e = await envoyer(); v(/^Mailjet : clé API refusée/.test(e) || e, 'clé refusée : dit'); } refuser = null;
srv.close(); { const e = await envoyer(); v(e !== 'ok' && e.length > 5 || e, 'service injoignable : erreur affichée'); }

// Retour à un serveur ordinaire
await ev("ouvrirRappels('compte')"); await sleep(500); await mettre('#rpFourn', '');
await ok(`${vu('#rpHost')}&&${vu('#rpUser')}&&document.querySelector('#rpHost').value===''&&document.querySelector('#rpPort').value==='587'&&document.querySelector('[data-util] span').textContent==='Identifiant'`, 'autre hébergeur : champs habituels');
await ok("!JSON.stringify(S.data.settings).includes('secrete')", 'clé absente des données');
bilan();
