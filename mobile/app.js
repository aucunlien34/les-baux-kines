// Les Baux Kinés — application mobile (servie par le PC du cabinet, installable sur l'écran d'accueil).
//  1) Scanner un contrat signé : photos des pages → envoyées au PC, qui en fait un PDF et le range.
//     Le téléphone ne garde rien : les photos restent en mémoire le temps de l'envoi.
//  2) Soins à domicile : fiche du patient mise en forme, envoyée par WhatsApp.
//  3) Planning des absences (lecture seule) : calculé par le PC, affiché ici mois par mois.
//  4) Agenda des rendez-vous (consultation, prise et modification) et messagerie interne du cabinet.
//     Hors du cabinet, le téléphone joint le PC par Tailscale (réseau privé chiffré), ou par le nom de domaine du cabinet
//     (option) : demandes et réponses sont alors chiffrées entre le téléphone et le PC.
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const S = { etat: null, pile: [], pages: [], doc: true };

// ---------------- Appli hébergée sur GitHub (Android) ----------------
// Même appli, ouverte depuis GitHub Pages : elle démarre toujours, puis cherche le PC à toutes ses adresses connues
// (réseau du cabinet et Tailscale). Chrome demande une fois l'accès au « réseau local ». Aucune donnée ne passe par GitHub.
const HEB = location.protocol === 'https:', SITE = 'https://aucunlien34.github.io/les-baux-kines/';
const HOTES = 'lbk-hotes', IOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
const installee = () => !!navigator.standalone || matchMedia('(display-mode: standalone)').matches;
// Seulement des adresses privées : un lien piégé ne peut pas diriger l'appli vers un serveur d'Internet
const hoteOk = (h) => /^(10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d+\.\d+|[a-z0-9-]+\.local):\d{2,5}$/i.test(h);
const lireHotes = () => { try { return JSON.parse(localStorage.getItem(HOTES) || '[]').filter(hoteOk); } catch { return []; } };
const garderHotes = (l) => { const x = [...new Set(l)].filter(hoteOk).slice(0, 12); if (x.length) try { localStorage.setItem(HOTES, JSON.stringify(x)); } catch {} };
const hotePc = () => (HEB ? (S.base || '').replace('http://', '') : location.host);
const lienWeb = () => `${SITE}#k=${encodeURIComponent(jeton())}&h=${lireHotes().slice(0, 6).join(',')}${relais() ? '&r=' + relais() : ''}`;
// Nom de domaine du cabinet (option), annoncé par le PC
const RELAIS = 'lbk-relais', LIEN = 'lbk-lien';
const relaisOk = (d) => d.length < 100 && /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(d);
const relais = () => { try { const d = localStorage.getItem(RELAIS) || ''; return relaisOk(d) ? d : ''; } catch { return ''; } };
const garderRelais = (d) => { try { if (d && relaisOk(d)) localStorage.setItem(RELAIS, d); else localStorage.removeItem(RELAIS); } catch {} };
const parRelais = () => /^https:/.test(S.base || '');
// Venu du QR code (#pair=code&h=adresses) ou de l'appli fournie par le PC (#k=jeton&h=adresses&r=domaine)
const lireLien = (texte) => {
  const p = new URLSearchParams(texte);
  let vu = ''; try { vu = localStorage.getItem(LIEN) || ''; } catch {}
  // iPhone : l'icône garde le lien complet, relu à chaque ouverture ; il ne compte qu'une fois
  const cle = p.get('k') + '|' + (p.get('r') || '');
  if (p.get('k') && cle === vu) return p;
  // Un domaine reçu par un lien peut mener ailleurs qu'au cabinet : à confirmer
  const r = p.get('r') || '';
  if (r && (!relaisOk(r) || (r !== relais() && !confirm(`Relier ce téléphone au cabinet par « ${r} » ?`)))) return new URLSearchParams();
  if (r) garderRelais(r);
  if (p.get('h')) garderHotes(p.get('h').split(','));
  if (p.get('k')) try { localStorage.setItem('lbk-jeton', p.get('k')); localStorage.setItem(LIEN, cle); } catch {}
  return p;
};
if (HEB) {
  const p = lireLien(location.hash.slice(1));
  if (/^\d{5}$/.test(p.get('pair') || '')) S.code = p.get('pair');
  if (p.has('msg')) S.ouvrirMsg = true;
  // iPhone : « Sur l'écran d'accueil » enregistre l'adresse affichée ; le lien y reste, l'icône a son propre stockage
  const garderAdresse = IOS && p.get('k');
  if (location.hash && !garderAdresse) history.replaceState(null, '', location.pathname);
  if (garderAdresse && !installee()) { const m = document.querySelector('link[rel=manifest]'); if (m) m.remove(); }
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    navigator.serviceWorker.addEventListener('message', (e) => { if (!e.data || e.data.ouvrir !== 'msg') return; if (S.etat && !$('#verrou') && M_.moi) { if (S.pile[S.pile.length - 1][0] === ecranMessagerie) ecranMessagerie(); else aller(ecranMessagerie); } else S.ouvrirMsg = true; });
  }
  const oublier = () => { S.base = ''; S.loin = false; };
  addEventListener('online', oublier); addEventListener('offline', oublier);
  if (navigator.connection && navigator.connection.addEventListener) navigator.connection.addEventListener('change', oublier);
}
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.invite = e; });
// Autorisation « réseau local » de Chrome : granted, denied, prompt, ou inconnu (navigateur non compatible)
async function accesLocal() {
  for (const name of ['local-network', 'local-network-access']) try { return (await navigator.permissions.query({ name })).state; } catch {}
  return 'inconnu';
}
const parQuoi = () => (!HEB || !S.base ? '' : parRelais() ? ' · À distance' : /^http:\/\/100\./.test(S.base) ? ' · Tailscale' : ' · Wi-Fi du cabinet');
// Première adresse d'un PC du cabinet qui répond (revérifiée après 3 s : si un PC tombe en panne, l'autre prend le relais)
function trouverPc() {
  if (S.base && Date.now() - S.baseLe < 3000) return Promise.resolve(S.base);
  if (!S.recherche) S.recherche = chercherPc().finally(() => { S.recherche = null; });
  return S.recherche;
}
async function chercherPc() {
  const hotes = lireHotes(), acces = await accesLocal(), stop = new AbortController();
  const dom = jeton() ? relais() : '';
  let refus = null;
  // Tant que Chrome attend la réponse à sa question, ne pas couper
  if (acces === 'denied' && !dom) throw Object.assign(new Error('PC injoignable'), { reseau: true, acces });
  const delai = setTimeout(() => stop.abort(), acces === 'prompt' ? 120000 : acces === 'granted' ? (dom ? 12000 : 6000) : 20000);
  try {
    S.base = await Promise.any([...(dom ? [(async () => {
      // Le direct (Wi-Fi du cabinet) d'abord ; déjà à distance : à peine d'attente
      if (hotes.length && acces !== 'denied' && !IOS) await new Promise((ok) => setTimeout(ok, S.loin ? 250 : 1200));
      const base = 'https://' + dom;
      try { if (!JSON.parse(new TextDecoder().decode((await rlDemander(base, '/api/bonjour', {}, stop.signal)).corps)).lbk) throw new Error(); }
      catch (e) { if (e.inconnu) refus = e; throw e; }
      return base;
    })()] : []), ...(acces === 'denied' ? [] : hotes).map(async (h) => {
      const r = await fetch(`http://${h}/api/bonjour`, { targetAddressSpace: 'local', cache: 'no-store', signal: stop.signal });
      if (!(await r.json()).lbk) throw new Error();
      if (/^100\./.test(h)) await new Promise((ok) => setTimeout(ok, 800)); // le direct (Wi-Fi du cabinet) passe avant Tailscale
      return 'http://' + h;
    })]);
    S.baseLe = Date.now(); S.loin = parRelais();
    return S.base;
  } catch {
    S.base = '';
    if (refus) throw refus;
    throw Object.assign(new Error('PC injoignable'), { reseau: true, acces: await accesLocal() });
  } finally { clearTimeout(delai); stop.abort(); }
}

// ---------------- Nom de domaine du cabinet : chiffrement de bout en bout ----------------
// Même format que host/Relais.cs. La clé vient du jeton du téléphone : le service qui transporte ne peut ni lire ni modifier.
const rlHmac = async (cle, ...b) => new Uint8Array(await crypto.subtle.sign('HMAC', cle, await new Blob(b).arrayBuffer()));
const rlCleHmac = (b) => crypto.subtle.importKey('raw', b, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
async function rlCles() {
  const k = jeton();
  if (S.rl && S.rl.k === k) return S.rl;
  const base = await rlCleHmac(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(k))), d = (t) => rlHmac(base, 'lbk-relais ' + t), aes = (b, u) => crypto.subtle.importKey('raw', b, 'AES-CBC', false, [u]);
  return (S.rl = { k, id: (await d('id')).slice(0, 16), chTel: await aes(await d('chiffre tel'), 'encrypt'), siTel: await rlCleHmac(await d('signe tel')), chPc: await aes(await d('chiffre pc'), 'decrypt'), siPc: await rlCleHmac(await d('signe pc')) });
}
async function rlDemander(base, chemin, opts = {}, signal) {
  const c = await rlCles(), iv = crypto.getRandomValues(new Uint8Array(16)), txt = new TextEncoder();
  const ent = txt.encode(JSON.stringify({ m: opts.method || 'GET', c: chemin, k: c.k, t: Date.now() + (S.rlEcart || 0) })), lg = (n) => new Uint8Array([n >>> 24, n >>> 16, n >>> 8, n]);
  const ch = await crypto.subtle.encrypt({ name: 'AES-CBC', iv }, c.chTel, await new Blob([lg(ent.length), ent, opts.body || '']).arrayBuffer());
  const debut = new Uint8Array([1, ...c.id, ...iv]);
  const r = await fetch(base + '/r', { method: 'POST', body: await new Blob([debut, ch, await rlHmac(c.siTel, debut, ch)]).arrayBuffer(), cache: 'no-store', credentials: 'omit', signal });
  if (r.status === 404) throw Object.assign(new Error('Le PC du cabinet ne reconnaît pas ce téléphone.'), { inconnu: true });
  if (!r.ok) throw new Error('PC injoignable');
  const b = new Uint8Array(await r.arrayBuffer()), n = b.length - 32;
  if (n < 32 || !await crypto.subtle.verify('HMAC', c.siPc, b.slice(n), await new Blob([iv, b.slice(0, n)]).arrayBuffer())) throw new Error('PC injoignable');
  const p = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-CBC', iv: b.slice(0, 16) }, c.chPc, b.slice(16, n))), l = p[2] * 256 + p[3];
  const statut = JSON.parse(new TextDecoder().decode(p.slice(4, 4 + l))).s, corps = p.slice(4 + l);
  // Horloge du téléphone décalée : la demande n'a pas été exécutée, elle repart à l'heure du PC
  if (statut === 409 && !opts.heure) { const h = JSON.parse(new TextDecoder().decode(corps)).heure; if (h) { S.rlEcart = h - Date.now(); return rlDemander(base, chemin, { ...opts, heure: 1 }, signal); } }
  return { statut, corps };
}

// ---------------- Jeton d'association ----------------
// Gardé dans le stockage local ET dans l'adresse (?k=…) : sur iPhone, l'appli ajoutée à l'écran d'accueil
// a son propre stockage, séparé de Safari ; l'adresse enregistrée sur l'écran d'accueil contient le jeton.
const JETON = 'lbk-jeton';
// Adresse Tailscale du PC : la seule qui marche aussi hors du cabinet (l'adresse locale ne répond pas en 4G/5G)
const TS_ADR = 'lbk-tailscale';
const parTailscale = () => /^100\./.test(location.hostname) || /\.ts\.net$/.test(location.hostname);
const lienTailscale = () => { let a = ''; try { a = localStorage.getItem(TS_ADR) || ''; } catch {} return a && !HEB && !parTailscale() ? `http://${a}/?k=${encodeURIComponent(jeton())}` : ''; };
function jeton() {
  const k = !HEB && new URLSearchParams(location.search).get('k');
  if (k) { try { localStorage.setItem(JETON, k); } catch {} return k; }
  try { return localStorage.getItem(JETON) || ''; } catch { return ''; }
}
function oublierJeton() {
  garderRelais('');
  try { localStorage.removeItem(JETON); } catch {}
  history.replaceState(null, '', location.pathname);
}

// ---------------- Réseau ----------------
async function api(chemin, opts = {}) {
  let r;
  const base = HEB ? await trouverPc() : '';
  // PC qui s'éteint pendant la demande : sans limite, le navigateur attendrait plusieurs minutes (le PC répond toujours en moins de 45 s)
  const stop = new AbortController(), fin = chemin === '/api/scan' ? 0 : setTimeout(() => stop.abort(), opts.method ? 50000 : 25000);
  try {
    if (parRelais()) { const x = await rlDemander(base, chemin, opts, stop.signal); r = new Response(x.corps, { status: x.statut }); }
    else r = await fetch(base + chemin, { signal: stop.signal, ...opts, ...(HEB ? { targetAddressSpace: 'local', cache: 'no-store' } : {}), headers: { 'Content-Type': 'application/json', 'X-LBK-Token': jeton(), ...(opts.headers || {}) } });
    if (HEB) S.baseLe = Date.now();
  } catch {
    S.base = '';
    // Lecture seule : nouvel essai par une autre adresse. Un enregistrement n'est jamais renvoyé tout seul (il a pu arriver).
    if (HEB && (!opts.method || opts.lecture) && !opts.essai) return api(chemin, { ...opts, essai: 1 });
    throw Object.assign(new Error('PC injoignable'), { reseau: true });
  } finally { clearTimeout(fin); }
  let d = {};
  try { d = await r.json(); } catch {}
  // Associé à un PC absent, pas encore connu de celui-ci : l'association est gardée
  if (r.status === 401 && d.pcAbsent) throw new Error('Ce PC ne connaît pas encore ce téléphone. Rallumez l’autre PC du cabinet.');
  if (r.status === 401) throw Object.assign(new Error(d.err || 'Téléphone non associé'), { nonAssocie: true });
  if (HEB && /inconnue\.$/.test(d.err || '')) throw new Error('Mettez à jour Les Baux Kinés sur le PC.');
  if (!r.ok || d.err) throw new Error(d.err || 'Erreur ' + r.status);
  return d;
}

// Envoi avec progression (les photos peuvent peser plusieurs Mo)
function envoyer(chemin, corps, progres) {
  if (HEB) { progres(0); return api(chemin, { method: 'POST', body: JSON.stringify(corps) }); }
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', chemin);
    x.setRequestHeader('Content-Type', 'application/json');
    x.setRequestHeader('X-LBK-Token', jeton());
    x.upload.onprogress = (e) => { if (e.lengthComputable) progres(e.loaded / e.total); };
    x.onload = () => {
      let d = {};
      try { d = JSON.parse(x.responseText); } catch {}
      if (x.status === 401) return reject(Object.assign(new Error(d.err || 'Téléphone non associé'), { nonAssocie: true }));
      if (x.status !== 200 || d.err) return reject(new Error(d.err || 'Erreur ' + x.status));
      resolve(d);
    };
    x.onerror = () => reject(Object.assign(new Error('PC injoignable'), { reseau: true }));
    x.timeout = 120000;
    x.ontimeout = () => reject(new Error('Le PC n’a pas répondu à temps.'));
    x.send(JSON.stringify(corps));
  });
}

// ---------------- Verrouillage ----------------
// Code à 4 chiffres (et empreinte ou visage, appli hébergée) à chaque ouverture et après 5 minutes d'absence.
// 5 codes faux ou code oublié : le PC retire ce téléphone, il faut l'associer à nouveau.
const PIN = 'lbk-pin', ACTIF = 'lbk-actif', RETRAIT = 'lbk-retrait', ABSENCE = 5 * 60000, ESSAIS = 5;
const V_ = { attente: null, fin: null };
const lirePin = () => { try { return JSON.parse(localStorage.getItem(PIN) || 'null'); } catch { return null; } };
const ecrirePin = (p) => { if (p) localStorage.setItem(PIN, JSON.stringify(p)); else localStorage.removeItem(PIN); };
const b64 = (b) => btoa(String.fromCharCode(...new Uint8Array(b))), deB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const recent = () => { try { const d = Date.now() - Number(sessionStorage.getItem(ACTIF) || 0); return d >= 0 && d < ABSENCE; } catch { return false; } };
const marquerActif = () => { try { sessionStorage.setItem(ACTIF, String(Date.now())); } catch {} };
async function empreintePin(code, sel) {
  if (window.crypto && crypto.subtle) {
    const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
    return b64(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deB64(sel), iterations: 200000 }, k, 256));
  }
  // Appli fournie par le PC (http) : pas de chiffrement du navigateur ; la vraie protection est le retrait après 5 essais
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let t = 0; t < 3000; t++) for (const c of sel + code) { const n = c.charCodeAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); a ^= b >>> 15; }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}
async function poserPin(code) {
  const s = b64(crypto.getRandomValues(new Uint8Array(16)));
  ecrirePin({ ...(lirePin() || {}), s, h: await empreintePin(code, s), n: 0 });
}
function verrou() {
  if (V_.attente) return V_.attente;
  if (lirePin() && recent()) { marquerActif(); return Promise.resolve(); }
  V_.attente = new Promise((ok) => { V_.fin = ok; });
  if (lirePin()) ecranVerrou(); else choisirPin();
  return V_.attente;
}
function ouvrirVerrou() {
  marquerActif();
  fermerClavier();
  const f = V_.fin; V_.attente = null; V_.fin = null;
  if (f) f();
}
function fermerClavier() { const v = $('#verrou'); if (v) v.remove(); document.body.classList.remove('verrouille'); }
// Pavé de chiffres plein écran ; au 4e chiffre, surCode(code) renvoie un message d'erreur ou rien
function clavier(titre, surCode, boutons = []) {
  fermerClavier();
  const v = document.createElement('div');
  v.id = 'verrou';
  v.innerHTML = `<div class="v-ic">${IC.verrou}</div><b class="v-t">${esc(titre)}</b><div class="v-pts">${'<i></i>'.repeat(4)}</div><div class="v-msg" role="alert"></div>
    <div class="v-pave">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map((c) => (c === '' ? '<span></span>' : `<button data-v="${c}" ${c === '⌫' ? 'aria-label="Effacer"' : ''}>${c}</button>`)).join('')}</div>
    <div class="v-bas">${boutons.map(([t], i) => `<button data-vb="${i}">${esc(t)}</button>`).join('')}</div>`;
  document.body.appendChild(v);
  document.body.classList.add('verrouille');
  let code = '', occupe = false;
  const pts = () => $$('.v-pts i', v).forEach((x, i) => x.classList.toggle('on', i < code.length));
  v.onclick = async (e) => {
    const bb = e.target.closest('[data-vb]'), b = e.target.closest('[data-v]');
    if (bb && !occupe) return boutons[Number(bb.dataset.vb)][1]();
    if (!b || occupe) return;
    $('.v-msg', v).textContent = '';
    code = b.dataset.v === '⌫' ? code.slice(0, -1) : code + b.dataset.v;
    pts();
    if (code.length < 4) return;
    occupe = true;
    const m = await surCode(code);
    code = ''; occupe = false; pts();
    if (m) { $('.v-msg', v).textContent = m; try { navigator.vibrate && navigator.vibrate(120); } catch {} }
  };
}
// Vérifie le code ; l'essai est compté avant la vérification (fermer l'appli ne remet pas à zéro)
async function essayerPin(code) {
  const p = lirePin();
  p.n = (p.n || 0) + 1; ecrirePin(p);
  if (await empreintePin(code, p.s) === p.h) { p.n = 0; ecrirePin(p); return ''; }
  const reste = ESSAIS - p.n;
  if (reste <= 0) { await retirerTelephone('essais'); return ''; }
  return `Code faux : encore ${reste} essai${reste > 1 ? 's' : ''}.`;
}
function ecranVerrou() {
  const p = lirePin();
  if ((p.n || 0) >= ESSAIS) return retirerTelephone('essais');
  clavier('Tapez votre code', async (c) => { const m = await essayerPin(c); if (!m && lirePin()) ouvrirVerrou(); return m; }, [
    ...(p.cle && bioPossible() ? [['Empreinte', () => bioOuvrir()]] : []),
    ['Code oublié', () => { if (confirm('Retirer ce Tel SMS ?\n\nIl faudra l’associer à nouveau depuis le PC, puis choisir un nouveau code.')) retirerTelephone('oubli'); }]]);
  if (p.cle && bioPossible()) bioOuvrir(true);
}
function choisirPin(annuler) {
  const b = annuler ? [['Annuler', fermerClavier]] : [];
  clavier(annuler ? 'Nouveau code' : 'Choisissez un code à 4 chiffres', async (c) => {
    if (/^(\d)\1{3}$/.test(c) || '0123456789 9876543210'.includes(c)) return 'Code trop simple.';
    setTimeout(() => clavier('Tapez-le à nouveau', async (c2) => {
      if (c2 !== c) { setTimeout(() => { choisirPin(annuler); $('#verrou .v-msg').textContent = 'Les deux codes sont différents.'; }); return ''; }
      await poserPin(c);
      if (annuler) { fermerClavier(); toast('Code modifié.'); return ''; }
      if (!lirePin().cle && await bioDisponible()) proposerBio(); else ouvrirVerrou();
      return '';
    }, b));
    return '';
  }, b);
}
// Empreinte ou visage, par le verrouillage du téléphone (WebAuthn : page sécurisée seulement)
const bioPossible = () => HEB && !!window.PublicKeyCredential;
async function bioDisponible() { try { return bioPossible() && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; } }
async function bioActiver() {
  const alea = (n) => crypto.getRandomValues(new Uint8Array(n));
  const c = await navigator.credentials.create({ publicKey: { challenge: alea(32), rp: { name: 'Les Baux Kinés' }, user: { id: alea(16), name: 'Les Baux Kinés', displayName: 'Les Baux Kinés' },
    pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }], timeout: 60000,
    authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' } } });
  ecrirePin({ ...lirePin(), cle: b64(c.rawId) });
}
async function bioOuvrir(auto) {
  if (V_.bio) return;
  V_.bio = true;
  try {
    const r = await navigator.credentials.get({ publicKey: { challenge: crypto.getRandomValues(new Uint8Array(32)), allowCredentials: [{ type: 'public-key', id: deB64(lirePin().cle), transports: ['internal'] }], userVerification: 'required', timeout: 60000 } });
    if (!(new Uint8Array(r.response.authenticatorData)[32] & 4)) throw new Error();
    if (V_.attente) { ecrirePin({ ...lirePin(), n: 0 }); ouvrirVerrou(); }
  } catch { if (!auto && $('#verrou .v-msg')) $('#verrou .v-msg').textContent = 'Empreinte non reconnue : tapez votre code.'; } finally { V_.bio = false; }
}
function proposerBio() {
  fermerClavier();
  const v = document.createElement('div');
  v.id = 'verrou';
  v.innerHTML = `<div class="v-ic">${IC.verrou}</div><b class="v-t">Ouvrir avec l’empreinte ?</b><div class="v-msg" role="alert"></div><button class="btn primary large" id="vOui">Activer l’empreinte</button><button class="btn large" id="vNon">Garder le code seul</button>`;
  document.body.appendChild(v); document.body.classList.add('verrouille');
  $('#vNon').onclick = ouvrirVerrou;
  $('#vOui').onclick = async () => { try { await bioActiver(); ouvrirVerrou(); } catch { $('.v-msg', v).textContent = 'Empreinte non activée.'; } };
}
// Ambiance de couleurs, propre à ce téléphone (style.css)
const AMBIANCES = [['provence', 'Provence', '#9c4122'], ['lagon', 'Bleu-vert', '#17605f'], ['lavande', 'Lavande et miel', '#584285'], ['azur', 'Azur', '#155a9e']];
function ambiance() { let a = ''; try { a = localStorage.getItem('lbk-ambiance'); } catch {} return AMBIANCES.find((x) => x[0] === a) || AMBIANCES[0]; }
function peindre() { document.documentElement.dataset.ambiance = ambiance()[0]; document.querySelector('meta[name=theme-color]').content = ambiance()[2]; }
peindre();
function menuCouleurs() { feuilleMenu('Couleurs', AMBIANCES.map(([id, nom]) => [nom + (id === ambiance()[0] ? ' ✓' : ''), () => { try { localStorage.setItem('lbk-ambiance', id); } catch {} peindre(); accueil(); }])); }
async function menuVerrou() {
  const p = lirePin() || {}, dispo = await bioDisponible();
  feuilleMenu('Verrouillage', [
    ['Verrouiller maintenant', () => { try { sessionStorage.removeItem(ACTIF); } catch {} verrou(); }],
    ['Changer le code', () => clavier('Code actuel', async (c) => { const m = await essayerPin(c); if (!m && lirePin()) setTimeout(() => choisirPin(true)); return m; }, [['Annuler', fermerClavier]])],
    ...(p.cle ? [['Désactiver l’empreinte', () => { const x = lirePin(); delete x.cle; ecrirePin(x); toast('Empreinte désactivée.'); }]]
      : dispo ? [['Activer l’empreinte', () => bioActiver().then(() => toast('Empreinte activée.')).catch(() => toast('Empreinte non activée.'))]] : [])]);
}
// Le PC retire le téléphone ; s'il est injoignable, la demande est refaite à la prochaine ouverture (accès bloqué d'ici là)
async function retirerTelephone(raison) {
  try { localStorage.setItem(RETRAIT, JSON.stringify({ k: jeton(), raison })); } catch {}
  ecrirePin(null); try { sessionStorage.removeItem(ACTIF); } catch {}
  clearTimeout(S.relance); viderPages(); sauverScan();
  S.etat = null; S.pile = []; V_.attente = null; V_.fin = null;
  $('#ecran').innerHTML = '';
  oublierJeton();
  fermerClavier();
  ecranAssociation('', raison === 'oubli' ? 'Ce téléphone a été retiré : associez-le à nouveau.' : '5 codes faux : ce téléphone a été retiré. Associez-le à nouveau.');
  await reprendreRetrait();
}
async function reprendreRetrait() {
  let r = null;
  try { r = JSON.parse(localStorage.getItem(RETRAIT) || 'null'); } catch {}
  if (!r) return;
  if (jeton() === r.k) oublierJeton();
  const envoi = api('/api/agenda', { method: 'POST', headers: { 'X-LBK-Token': r.k }, body: JSON.stringify({ action: 'telRetirer', raison: r.raison }) })
    .then(() => localStorage.removeItem(RETRAIT)).catch((e) => { if (e.nonAssocie) localStorage.removeItem(RETRAIT); });
  await Promise.race([envoi, new Promise((ok) => setTimeout(ok, 1500))]);
}
document.addEventListener('visibilitychange', () => {
  if (!jeton() || !lirePin() || V_.attente) return;
  if (document.visibilityState !== 'visible') { if (recent()) marquerActif(); } else if (!recent()) verrou();
});
setInterval(() => { if (document.visibilityState === 'visible' && !V_.attente && jeton() && lirePin() && S.etat) { if (recent()) marquerActif(); else verrou(); } }, 20000);

// ---------------- Navigation ----------------
function toast(msg, ms = 2600) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, ms);
}
function entete(titre, sous = '', retour = false, rafraichir = false) {
  $('#titre').textContent = titre;
  $('#sousTitre').textContent = sous;
  $('#retour').hidden = !retour;
  $('#rafraichir').hidden = !rafraichir;
}
// Écran allumé sur les écrans de scan (jusqu'à l'envoi du PDF) et pendant l'envoi
function besoinEveil() { const h = (S.pile[S.pile.length - 1] || [null])[0]; return !!S.scanEnvoi || ((h === ecranScan || h === ecranBureau) && !S.scanEnvoye); }
// ---------------- Écran allumé pendant les envois et le scan ----------------
// L'API « Wake Lock » n'existe qu'en https ; ici (http du PC) on joue en boucle une mini-vidéo silencieuse,
// invisible, ce qui empêche la mise en veille. Technique et vidéos de NoSleep.js (licence MIT, © Rich Tibbett).
const VID_WEBM = 'data:video/webm;base64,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';
const VID_MP4 = 'data:video/mp4;base64,AAAAHGZ0eXBNNFYgAAACAGlzb21pc28yYXZjMQAAAAhmcmVlAAAGF21kYXTeBAAAbGliZmFhYyAxLjI4AABCAJMgBDIARwAAArEGBf//rdxF6b3m2Ui3lizYINkj7u94MjY0IC0gY29yZSAxNDIgcjIgOTU2YzhkOCAtIEguMjY0L01QRUctNCBBVkMgY29kZWMgLSBDb3B5bGVmdCAyMDAzLTIwMTQgLSBodHRwOi8vd3d3LnZpZGVvbGFuLm9yZy94MjY0Lmh0bWwgLSBvcHRpb25zOiBjYWJhYz0wIHJlZj0zIGRlYmxvY2s9MTowOjAgYW5hbHlzZT0weDE6MHgxMTEgbWU9aGV4IHN1Ym1lPTcgcHN5PTEgcHN5X3JkPTEuMDA6MC4wMCBtaXhlZF9yZWY9MSBtZV9yYW5nZT0xNiBjaHJvbWFfbWU9MSB0cmVsbGlzPTEgOHg4ZGN0PTAgY3FtPTAgZGVhZHpvbmU9MjEsMTEgZmFzdF9wc2tpcD0xIGNocm9tYV9xcF9vZmZzZXQ9LTIgdGhyZWFkcz02IGxvb2thaGVhZF90aHJlYWRzPTEgc2xpY2VkX3RocmVhZHM9MCBucj0wIGRlY2ltYXRlPTEgaW50ZXJsYWNlZD0wIGJsdXJheV9jb21wYXQ9MCBjb25zdHJhaW5lZF9pbnRyYT0wIGJmcmFtZXM9MCB3ZWlnaHRwPTAga2V5aW50PTI1MCBrZXlpbnRfbWluPTI1IHNjZW5lY3V0PTQwIGludHJhX3JlZnJlc2g9MCByY19sb29rYWhlYWQ9NDAgcmM9Y3JmIG1idHJlZT0xIGNyZj0yMy4wIHFjb21wPTAuNjAgcXBtaW49MCBxcG1heD02OSBxcHN0ZXA9NCB2YnZfbWF4cmF0ZT03NjggdmJ2X2J1ZnNpemU9MzAwMCBjcmZfbWF4PTAuMCBuYWxfaHJkPW5vbmUgZmlsbGVyPTAgaXBfcmF0aW89MS40MCBhcT0xOjEuMDAAgAAAAFZliIQL8mKAAKvMnJycnJycnJycnXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXiEASZACGQAjgCEASZACGQAjgAAAAAdBmjgX4GSAIQBJkAIZACOAAAAAB0GaVAX4GSAhAEmQAhkAI4AhAEmQAhkAI4AAAAAGQZpgL8DJIQBJkAIZACOAIQBJkAIZACOAAAAABkGagC/AySEASZACGQAjgAAAAAZBmqAvwMkhAEmQAhkAI4AhAEmQAhkAI4AAAAAGQZrAL8DJIQBJkAIZACOAAAAABkGa4C/AySEASZACGQAjgCEASZACGQAjgAAAAAZBmwAvwMkhAEmQAhkAI4AAAAAGQZsgL8DJIQBJkAIZACOAIQBJkAIZACOAAAAABkGbQC/AySEASZACGQAjgCEASZACGQAjgAAAAAZBm2AvwMkhAEmQAhkAI4AAAAAGQZuAL8DJIQBJkAIZACOAIQBJkAIZACOAAAAABkGboC/AySEASZACGQAjgAAAAAZBm8AvwMkhAEmQAhkAI4AhAEmQAhkAI4AAAAAGQZvgL8DJIQBJkAIZACOAAAAABkGaAC/AySEASZACGQAjgCEASZACGQAjgAAAAAZBmiAvwMkhAEmQAhkAI4AhAEmQAhkAI4AAAAAGQZpAL8DJIQBJkAIZACOAAAAABkGaYC/AySEASZACGQAjgCEASZACGQAjgAAAAAZBmoAvwMkhAEmQAhkAI4AAAAAGQZqgL8DJIQBJkAIZACOAIQBJkAIZACOAAAAABkGawC/AySEASZACGQAjgAAAAAZBmuAvwMkhAEmQAhkAI4AhAEmQAhkAI4AAAAAGQZsAL8DJIQBJkAIZACOAAAAABkGbIC/AySEASZACGQAjgCEASZACGQAjgAAAAAZBm0AvwMkhAEmQAhkAI4AhAEmQAhkAI4AAAAAGQZtgL8DJIQBJkAIZACOAAAAABkGbgCvAySEASZACGQAjgCEASZACGQAjgAAAAAZBm6AnwMkhAEmQAhkAI4AhAEmQAhkAI4AhAEmQAhkAI4AhAEmQAhkAI4AAAAhubW9vdgAAAGxtdmhkAAAAAAAAAAAAAAAAAAAD6AAABDcAAQAAAQAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAwAAAzB0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAABAAAAAAAAA+kAAAAAAAAAAAAAAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAALAAAACQAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAPpAAAAAAABAAAAAAKobWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAB1MAAAdU5VxAAAAAAALWhkbHIAAAAAAAAAAHZpZGUAAAAAAAAAAAAAAABWaWRlb0hhbmRsZXIAAAACU21pbmYAAAAUdm1oZAAAAAEAAAAAAAAAAAAAACRkaW5mAAAAHGRyZWYAAAAAAAAAAQAAAAx1cmwgAAAAAQAAAhNzdGJsAAAAr3N0c2QAAAAAAAAAAQAAAJ9hdmMxAAAAAAAAAAEAAAAAAAAAAAAAAAAAAAAAALAAkABIAAAASAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAGP//AAAALWF2Y0MBQsAN/+EAFWdCwA3ZAsTsBEAAAPpAADqYA8UKkgEABWjLg8sgAAAAHHV1aWRraEDyXyRPxbo5pRvPAyPzAAAAAAAAABhzdHRzAAAAAAAAAAEAAAAeAAAD6QAAABRzdHNzAAAAAAAAAAEAAAABAAAAHHN0c2MAAAAAAAAAAQAAAAEAAAABAAAAAQAAAIxzdHN6AAAAAAAAAAAAAAAeAAADDwAAAAsAAAALAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAACgAAAAoAAAAKAAAAiHN0Y28AAAAAAAAAHgAAAEYAAANnAAADewAAA5gAAAO0AAADxwAAA+MAAAP2AAAEEgAABCUAAARBAAAEXQAABHAAAASMAAAEnwAABLsAAATOAAAE6gAABQYAAAUZAAAFNQAABUgAAAVkAAAFdwAABZMAAAWmAAAFwgAABd4AAAXxAAAGDQAABGh0cmFrAAAAXHRraGQAAAADAAAAAAAAAAAAAAACAAAAAAAABDcAAAAAAAAAAAAAAAEBAAAAAAEAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAAAAAkZWR0cwAAABxlbHN0AAAAAAAAAAEAAAQkAAADcAABAAAAAAPgbWRpYQAAACBtZGhkAAAAAAAAAAAAAAAAAAC7gAAAykBVxAAAAAAALWhkbHIAAAAAAAAAAHNvdW4AAAAAAAAAAAAAAABTb3VuZEhhbmRsZXIAAAADi21pbmYAAAAQc21oZAAAAAAAAAAAAAAAJGRpbmYAAAAcZHJlZgAAAAAAAAABAAAADHVybCAAAAABAAADT3N0YmwAAABnc3RzZAAAAAAAAAABAAAAV21wNGEAAAAAAAAAAQAAAAAAAAAAAAIAEAAAAAC7gAAAAAAAM2VzZHMAAAAAA4CAgCIAAgAEgICAFEAVBbjYAAu4AAAADcoFgICAAhGQBoCAgAECAAAAIHN0dHMAAAAAAAAAAgAAADIAAAQAAAAAAQAAAkAAAAFUc3RzYwAAAAAAAAAbAAAAAQAAAAEAAAABAAAAAgAAAAIAAAABAAAAAwAAAAEAAAABAAAABAAAAAIAAAABAAAABgAAAAEAAAABAAAABwAAAAIAAAABAAAACAAAAAEAAAABAAAACQAAAAIAAAABAAAACgAAAAEAAAABAAAACwAAAAIAAAABAAAADQAAAAEAAAABAAAADgAAAAIAAAABAAAADwAAAAEAAAABAAAAEAAAAAIAAAABAAAAEQAAAAEAAAABAAAAEgAAAAIAAAABAAAAFAAAAAEAAAABAAAAFQAAAAIAAAABAAAAFgAAAAEAAAABAAAAFwAAAAIAAAABAAAAGAAAAAEAAAABAAAAGQAAAAIAAAABAAAAGgAAAAEAAAABAAAAGwAAAAIAAAABAAAAHQAAAAEAAAABAAAAHgAAAAIAAAABAAAAHwAAAAQAAAABAAAA4HN0c3oAAAAAAAAAAAAAADMAAAAaAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAAAJAAAACQAAAAkAAACMc3RjbwAAAAAAAAAfAAAALAAAA1UAAANyAAADhgAAA6IAAAO+AAAD0QAAA+0AAAQAAAAEHAAABC8AAARLAAAEZwAABHoAAASWAAAEqQAABMUAAATYAAAE9AAABRAAAAUjAAAFPwAABVIAAAVuAAAFgQAABZ0AAAWwAAAFzAAABegAAAX7AAAGFwAAAGJ1ZHRhAAAAWm1ldGEAAAAAAAAAIWhkbHIAAAAAAAAAAG1kaXJhcHBsAAAAAAAAAAAAAAAALWlsc3QAAAAlqXRvbwAAAB1kYXRhAAAAAQAAAABMYXZmNTUuMzMuMTAw';
const Eveil = (() => {
  let video = null, verrou = null, actif = false;
  const natif = () => 'wakeLock' in navigator && window.isSecureContext;
  function lancer() {
    if (natif()) {
      if (!verrou) navigator.wakeLock.request('screen').then((v) => { verrou = v; v.addEventListener('release', () => { verrou = null; }); }).catch(() => {});
      return;
    }
    if (!video) {
      video = document.createElement('video');
      video.setAttribute('title', 'Écran allumé'); video.setAttribute('playsinline', '');
      for (const [t, d] of [['webm', VID_WEBM], ['mp4', VID_MP4]]) { const s = document.createElement('source'); s.src = d; s.type = 'video/' + t; video.appendChild(s); }
      video.addEventListener('loadedmetadata', () => {
        if (video.duration <= 1) video.setAttribute('loop', '');
        else video.addEventListener('timeupdate', () => { if (video.currentTime > 0.5) video.currentTime = Math.random(); });
      });
    }
    if (video.paused) video.play().catch(() => {});
  }
  function arreter() { if (verrou) { verrou.release().catch(() => {}); verrou = null; } if (video && !video.paused) video.pause(); }
  // À appeler à chaque changement d'écran ou d'envoi (de préférence pendant un toucher : iOS l'exige pour la vidéo)
  function maj() { actif = besoinEveil(); if (actif) lancer(); else arreter(); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && actif) lancer(); });
  document.addEventListener('pointerdown', () => { if (actif) lancer(); }, true);
  return { maj, etat: () => ({ actif, verrou: !!verrou, video: !!video && !video.paused }) };
})();
function aller(ecran, ...args) { S.pile.push([ecran, args]); ecran(...args); window.scrollTo(0, 0); Eveil.maj(); }
function retour() {
  if (S.pile.length > 1) S.pile.pop();
  const [ecran, args] = S.pile[S.pile.length - 1] || [accueil, []];
  ecran(...args);
  Eveil.maj();
}
// iPhone : le pincement ignore les réglages de la page, il est arrêté ici
for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
$('#retour').onclick = () => {
  if ($('#pfOk') && S.ficheSale && S.ficheSale() && !confirm('Quitter sans enregistrer ?')) return;
  const enScan = S.pile.length && [ecranScan, ecranBureau].includes(S.pile[S.pile.length - 1][0]);
  if (S.pages.length && enScan && !confirm('Abandonner les pages photographiées ?')) return;
  if (enScan) { viderPages(); sauverScan(); }
  retour();
};
$('#rafraichir').onclick = async () => {
  const h = S.pile[S.pile.length - 1];
  if (h && [ecranAgenda, ecranMessagerie].includes(h[0])) { h[0](...h[1]); return; }
  if (!await charger()) return;
  const [ecran, args] = S.pile[S.pile.length - 1] || [accueil, []];
  ecran(...args);
  toast('À jour.', 1200);
};

// ---------------- Démarrage ----------------
async function demarrer() {
  clearTimeout(S.relance);
  if (HEB && IOS && !(jeton() && relais())) return ecranAutreNavigateur();
  if (S.code) { const c = S.code; S.code = ''; return ecranAssociation(c); }
  const m = /^#pair=(\d{5})/.exec(location.hash);
  if (m) return ecranAssociation(m[1]);
  await reprendreRetrait();
  if (!jeton()) return ecranAssociation('');
  await verrou();
  if (!jeton()) return;
  if (await charger()) {
    S.pile = []; aller(accueil);
    const ctx = await restaurerScan();
    if (ctx) {
      if (ctx.bureau) aller(ecranBureau); else aller(ecranScan, ctx.contrat);
      toast('Pages du scan récupérées', 2500);
    } else if (S.pile.length > 1) return; // une tuile a déjà été touchée
    else if (S.ouvrirMsg && M_.moi) { S.ouvrirMsg = false; aller(ecranMessagerie); }
    else if (S.etat.agenda && S.etat.tel && !M_.moi && !moiPlusTard()) aller(ecranQuiSuisJe, 'demarrage');
  }
}

// Données du PC. L'application du téléphone est fournie par le PC à chaque ouverture : elle est donc
// toujours à jour. Si le PC a été mis à jour pendant qu'elle était ouverte, elle se recharge.
async function charger() {
  const ecran = $('#ecran');
  if (!S.etat) ecran.innerHTML = '<div class="centre muted">Connexion au PC…<p id="cnxAcces"></p></div>';
  if (HEB && !S.etat) accesLocal().then((a) => { if (a === 'prompt' && $('#cnxAcces')) $('#cnxAcces').innerHTML = '<b>Touchez « Autoriser »</b> pour l’accès au réseau local.'; });
  try {
    const e = await api('/api/etat');
    if (S.version && e.version && e.version !== S.version && !S.pages.length) { location.reload(); return false; }
    S.version = e.version || S.version;
    S.etat = e;
    if (e.agenda && e.tel) chargerAvatars();
    if (e.hotes) garderHotes([...(S.base ? [hotePc()] : []), ...e.hotes]);
    if (e.relais !== undefined) garderRelais(e.relais);
    if (e.tailscale) try { localStorage.setItem(TS_ADR, e.tailscale); } catch {}
    // À qui est ce téléphone : le PC fait foi ; un choix fait ici avant la 2.5.0 lui est transmis
    if (e.tel) {
      if (e.tel.moi === null) { if (M_.moi) agApi({ action: 'telMoi', moi: M_.moi }).catch(() => {}); }
      else if (e.tel.moi !== M_.moi) garderMoi(e.tel.moi);
    }
    return true;
  } catch (e) {
    if (e.nonAssocie) { oublierJeton(); ecranAssociation('', 'Ce téléphone n’est plus associé : tapez un nouveau code.'); return false; }
    if (HEB && e.acces === 'inconnu' && !relais()) { ecranAutreNavigateur(); return false; }
    ecranInjoignable(e);
    return false;
  }
}

// Navigateur qui ne laisse pas une page de GitHub joindre le PC (iPhone, Firefox…) : appli fournie par le PC
function ecranAutreNavigateur() {
  entete('Les Baux Kinés');
  const l = lireHotes(), ts = l.find((h) => /^100\./.test(h)), loc = l.find((h) => /^(192\.168|10|172)\./.test(h)), fin = S.code ? '#pair=' + S.code : jeton() ? '?k=' + encodeURIComponent(jeton()) : '';
  $('#ecran').innerHTML = `<div class="notice">${IOS ? '<b>Sur iPhone</b>, l’application s’ouvre depuis le PC du cabinet.' : '<b>Ouvrez cette page avec Chrome</b>, à jour, ou passez par le PC du cabinet.'}</div>
    ${loc ? `<a class="btn primary large" href="http://${esc(loc)}/${fin}">Au cabinet (Wi-Fi)</a>` : ''}
    ${ts ? `<a class="btn primary large" style="margin-top:10px" href="http://${esc(ts)}/${fin}">Partout (avec Tailscale)</a>` : ''}
    ${loc || ts ? '' : '<p>Sur le PC : <b>Paramètres › Téléphones › Associer un téléphone</b>, puis visez le QR code.</p>'}
    ${IOS && !jeton() ? '<p class="small muted" style="margin-bottom:0">Ou collez ici le lien copié dans l’application du cabinet :</p><input class="champ" id="lienCab" autocomplete="off" placeholder="https://…"><button class="btn large" id="lienOk">Relier</button>' : ''}`;
  if ($('#lienOk')) $('#lienOk').onclick = () => { const l = $('#lienCab').value.trim(); if (l.startsWith(SITE + '#') && lireLien(l.slice(l.indexOf('#') + 1)).get('k')) demarrer(); else toast('Lien non reconnu.'); };
}
// Bouton d'installation de l'appli hébergée (Chrome propose sa fenêtre, sinon marche à suivre)
async function installerAppli() {
  if (!S.invite) return toast('Menu ⋮ de Chrome, puis « Ajouter à l’écran d’accueil ».', 5000);
  const i = S.invite; S.invite = null; i.prompt();
  try { if ((await i.userChoice).outcome === 'accepted' && $('#insBloc')) $('#insBloc').remove(); } catch {}
}

// Hors du Wi-Fi du cabinet, la liaison passe par Tailscale : ouvrir l'appli (Android), ou sa fiche dans l'App Store (iPhone)
const aTailscale = () => { try { return !!localStorage.getItem(TS_ADR) || lireHotes().some((h) => /^100\./.test(h)); } catch { return false; } };
const boutonTailscale = () => `<a class="btn large" id="ouvrirTs" href="${IOS ? 'https://apps.apple.com/fr/app/tailscale/id1470499037' : 'intent://ouvrir#Intent;package=com.tailscale.ipn;end'}">Ouvrir Tailscale</a>`;
// PC injoignable : nouvel essai automatique toutes les 5 secondes
function ecranInjoignable(e) {
  entete('Les Baux Kinés', '', false, false);
  $('#ecran').innerHTML = `<div class="centre"><div class="gros">📡</div>
      <p><b>${e.reseau ? 'Recherche du PC du cabinet…' : esc(e.message)}</b></p>
      <p class="muted small" id="relance"></p></div>
    ${e.acces === 'denied' ? '<div class="notice err"><b>Accès au réseau local refusé.</b><br>Dans Chrome : ⋮ › Paramètres › Paramètres des sites › Réseau local, autorisez <b>aucunlien34.github.io</b>.</div>' : ''}
    ${e.reseau ? `<div class="notice warn"><ul class="etapes" style="margin:0">
      <li>Au cabinet : le téléphone doit être connecté au <b>Wi-Fi du cabinet</b>.</li>
      <li>Ailleurs (4G/5G, domicile) : ${HEB && relais() ? 'le téléphone doit avoir <b>Internet</b>.' : 'l’appli <b>Tailscale</b> doit être activée sur le téléphone.'}</li>
      <li><b>Les Baux Kinés</b> doit être ouvert sur un des PC du cabinet.</li></ul></div>` : ''}
    ${e.reseau && !HEB ? lireHotes().filter((h) => h !== location.host && !/^100\./.test(h)).slice(0, 3).map((h) => `<a class="btn large" data-autre href="http://${esc(h)}/?k=${encodeURIComponent(jeton())}">Essayer ${esc(h.replace(/:\d+$/, ''))}</a>`).join('') : ''}
    ${e.reseau && lienTailscale() ? `<a class="btn primary large" id="viaTs" href="${esc(lienTailscale())}">Se connecter par Tailscale</a>` : ''}
    ${e.reseau && e.acces !== 'denied' && aTailscale() && !(HEB && relais()) ? boutonTailscale() : ''}
    ${e.reseau && !HEB && relais() ? `<a class="btn primary large" id="viaDom" href="${esc(lienWeb())}">Se connecter hors du cabinet</a>` : ''}
    <button class="btn large" id="reessayer">Réessayer maintenant</button>`;
  $('#reessayer').onclick = demarrer;
  let n = 5;
  const tic = () => {
    if (!$('#relance')) return;
    if (n <= 0) return demarrer();
    $('#relance').textContent = `Nouvel essai dans ${n} s`;
    n--; S.relance = setTimeout(tic, 1000);
  };
  tic();
}

// Association (ou nouvelle association) : code à 5 chiffres affiché par le PC, comme entre les PC
function ecranAssociation(code, msg) {
  entete('Associer ce téléphone');
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const defaut = ios ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Téléphone Android' : 'Téléphone';
  $('#ecran').innerHTML = `
    ${msg ? `<div class="notice warn">${esc(msg)}</div>` : ''}
    ${HEB && !lireHotes().length ? '<div class="notice"><b>Visez le QR code « Android »</b> affiché par le PC (Paramètres › Téléphones › Associer un téléphone), ou tapez son adresse :<input class="champ" id="adrPc" placeholder="192.168.1.20:47812" autocomplete="off" inputmode="url" style="margin-top:8px"></div>' : ''}
    <p>Sur un PC du cabinet : <b>Paramètres › Téléphones › Associer un téléphone</b>. Tapez ici le <b>code à 5 chiffres</b> affiché :</p>
    <input class="champ code" id="code" value="${esc(code)}" inputmode="numeric" pattern="[0-9]*" maxlength="5" autocomplete="one-time-code" placeholder="•••••">
    <p class="small muted" style="margin-bottom:0">Nom de ce téléphone (affiché sur le PC) :</p>
    <input class="champ" id="nomTel" value="${esc(defaut)}" maxlength="60" autocomplete="off">
    <button class="btn primary large" id="associer">Associer</button>
    <div id="msg"></div>`;
  const champ = $('#code');
  champ.oninput = () => { champ.value = champ.value.replace(/\D/g, '').slice(0, 5); };
  if (!code) setTimeout(() => champ.focus(), 300);
  $('#associer').onclick = async () => {
    const c = champ.value;
    if (c.length !== 5) { $('#msg').innerHTML = '<div class="notice err">Le code comporte 5 chiffres.</div>'; return; }
    if ($('#adrPc')) {
      const a = $('#adrPc').value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, ''), h = /:\d+$/.test(a) ? a : a + ':47812';
      if (!hoteOk(h)) { $('#msg').innerHTML = '<div class="notice err">Adresse du PC incorrecte.</div>'; return; }
      garderHotes([h]);
    }
    const b = $('#associer'); b.disabled = true; b.textContent = 'Association…';
    if (HEB && await accesLocal() === 'prompt') $('#msg').innerHTML = '<div class="notice"><b>Touchez « Autoriser »</b> pour l’accès au réseau local.</div>';
    try {
      const r = await api('/api/pair', { method: 'POST', body: JSON.stringify({ code: c, name: $('#nomTel').value.trim() }) });
      try { localStorage.setItem(JETON, r.token); } catch {}
      if (!HEB) history.replaceState(null, '', location.pathname + '?k=' + encodeURIComponent(r.token));
      ecranInstaller(r.pc);
    } catch (e) {
      b.disabled = false; b.textContent = 'Associer';
      if (HEB && e.acces === 'inconnu') { S.code = c; return ecranAutreNavigateur(); }
      $('#msg').innerHTML = `<div class="notice err">${esc(e.acces === 'denied' ? 'Accès au réseau local refusé : autorisez-le dans Chrome (⋮ › Paramètres › Paramètres des sites › Réseau local).' : e.reseau ? 'Le PC ne répond pas : vérifiez que le téléphone est sur le Wi-Fi du cabinet, ou que Tailscale est activé.' : e.message)}</div>${e.reseau && e.acces !== 'denied' && aTailscale() ? boutonTailscale() : ''}`;
    }
  };
}

// Retour sur l'application (après WhatsApp, l'appareil photo…) : données actualisées, sauf pendant un scan
let cacheeLe = 0;
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible') { cacheeLe = Date.now(); return; }
  if (!S.etat || S.pages.length) return;
  const haut = S.pile[S.pile.length - 1];
  // Rouverte après un moment : menu principal, comme au lancement
  if (haut && monKine() && cacheeLe && Date.now() - cacheeLe > 900000 && [accueil, ecranAgenda].includes(haut[0])) {
    if (HEB) return location.reload(); // dernière version de l'appli
    if (await charger()) { S.pile = []; aller(accueil); }
    return;
  }
  if (haut && [ecranAgenda, ecranMessagerie, ecranConversation, ecranRappelsSms].includes(haut[0])) { haut[0](...haut[1]); return; }
  if (!haut || ![accueil, ecranContrats, ecranDomiciles, ecranPlanning].includes(haut[0])) return;
  if (await charger()) haut[0](...haut[1]);
});

function ecranInstaller(pc) {
  entete('Téléphone associé');
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  $('#ecran').innerHTML = `<div class="centre"><div class="gros">✅</div><p><b>Ce téléphone est associé${pc ? ' au PC « ' + esc(pc) + ' »' : ''}.</b></p></div>
    ${installee() ? '' : HEB ? '<button class="btn primary large" id="insOk" style="margin-bottom:10px">Installer l’application</button>' : `<div class="notice"><b>Installer l’application :</b>
      ${ios ? '<ol class="etapes" style="margin:8px 0 0"><li>Touchez <b>Partager</b> (carré avec une flèche, en bas de Safari).</li><li>Choisissez <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b>.</li><li>Ouvrez ensuite <b>Baux Kinés</b> depuis l’icône.</li></ol>'
        : '<ol class="etapes" style="margin:8px 0 0"><li>Menu <b>⋮</b> de Chrome.</li><li><b>« Ajouter à l’écran d’accueil »</b>.</li></ol>'}</div>`}
    <button class="btn primary large" id="continuer">Continuer</button>`;
  $('#continuer').onclick = demarrer;
  if ($('#insOk')) $('#insOk').onclick = installerAppli;
}

// ---------------- Accueil ----------------
function accueil() {
  const e = S.etat;
  entete('Les Baux Kinés', e.pc ? 'PC : ' + e.pc + parQuoi() : '', false, true);
  const aSigner = e.contrats.filter((c) => !c.signe).length;
  const aPourvoir = e.domiciles.filter((x) => x.aPourvoir > 0).length;
  $('#ecran').innerHTML = `
    ${HEB && !installee() ? '<div class="notice" id="insBloc"><b>Installer l’application</b><br><button class="btn primary" id="insOk" style="margin-top:8px">Installer</button></div>' : ''}
    ${!HEB && !IOS && /Android/.test(navigator.userAgent) && e.hotes ? `<div class="notice"><b>Nouvelle application Android</b><br>${relais() ? 'S’ouvre partout, sans Tailscale.' : 'S’ouvre au cabinet sans Tailscale, et ailleurs avec.'} Installez-la avec Chrome, puis supprimez cette icône.<br><a class="btn primary" id="versWeb" style="margin-top:8px" target="_blank" href="${esc(lienWeb())}">Ouvrir la nouvelle application</a></div>` : !HEB && relais() ? `<div class="notice"><b>Utiliser aussi hors du cabinet</b><br>Ouvrez cette adresse dans Safari, puis Partager › « Sur l’écran d’accueil ».<br><a class="btn primary" id="versWeb" style="margin-top:8px" target="_blank" href="${esc(lienWeb())}">Ouvrir l’adresse valable partout</a> <button class="btn" id="copLien" style="margin-top:8px">Copier le lien</button></div>` : lienTailscale() ? `<div class="notice"><b>Utiliser aussi hors du cabinet</b><br>Tailscale activé, ouvrez cette adresse et ajoutez-la à l’écran d’accueil.<br><a class="btn" id="versTs" style="margin-top:8px" target="_blank" href="${esc(lienTailscale())}">Ouvrir l’adresse valable partout</a></div>` : ''}
    ${e.agenda && e.tel ? `<button class="moi-tel" id="tMoi" style="--c:${esc((monIdentite() || {}).couleur || '')}"><i></i><span>${monIdentite() ? esc(monIdentite().nom) : 'Qui utilise ce téléphone ?'}</span><b>${monIdentite() ? 'Changer' : 'Choisir'}</b></button>` : ''}
    <h2 class="acc-theme">Patients et rendez-vous</h2><div class="tuiles">
    ${e.agenda ? tuile('tAgenda', 'calendrier', 'Agenda', `<span id="tAgInfo">${nbJour(monKine() && e.agenda.parKine ? e.agenda.parKine[monKine()] || 0 : e.agenda.aujourdhui)}</span>`) + (crPossible() ? tuile('tCren', 'recherche', 'Trouver un créneau') : '') + tuile('tPat', 'patient', 'Patients') : ''}
    ${tuile('tDom', 'maison', 'Soins à domicile', aPourvoir ? `<b class="rouge">${aPourvoir} à pourvoir</b>` : 'Aucun à pourvoir')}
    ${e.agenda ? tuile('tMsg', 'message', 'Messagerie', '<span id="tMsgInfo"></span>') : ''}
    ${e.agenda && e.agenda.rappelsSms !== undefined ? tuile('tSms', 'sms', 'Rappels SMS', e.agenda.smsAttente ? `${e.agenda.smsAttente} en attente` : 'Aucun en attente') : ''}</div>
    <h2 class="acc-theme">Remplacements</h2><div class="tuiles">
    ${tuile('tPlan', 'absences', 'Absences', !e.planning ? 'PC à mettre à jour' : infoAbsences(e.planning))}
    ${tuile('tScan', 'contrat', 'Contrats signés', aSigner ? aSigner + ' en attente' : '')}</div>
    <h2 class="acc-theme">Cabinet</h2><div class="tuiles">${tuile('tBureau', 'scan', 'Scanner vers le PC')}${pushPossible() ? tuile('tNotif', 'cloche', 'Notifications', pushActif() ? 'Changements du jour' : '<b class="rouge">À activer</b>') : ''}${tuile('tVerrou', 'verrou', 'Verrouillage')}${tuile('tCoul', 'palette', 'Couleurs', ambiance()[1])}</div>`;
  $('#tCoul').onclick = menuCouleurs;
  $('#tVerrou').onclick = menuVerrou;
  if ($('#tNotif')) $('#tNotif').onclick = menuPush;
  if (pushPossible() && pushActif() && !S.pushVu) { S.pushVu = true; pushAbonner().catch(() => {}); }
  $('#tScan').onclick = () => aller(ecranContrats);
  if ($('#insOk')) $('#insOk').onclick = installerAppli;
  if ($('#copLien')) $('#copLien').onclick = async () => { try { await navigator.clipboard.writeText(lienWeb()); toast('Lien copié.'); } catch { prompt('Lien à copier :', lienWeb()); } };
  if ($('#tAgenda')) { $('#tAgenda').onclick = monAgenda; if ($('#tMoi')) $('#tMoi').onclick = () => aller(ecranQuiSuisJe, 'accueil'); $('#tMsg').onclick = () => aller(ecranMessagerie); majTuileMessages(); if ($('#tSms')) $('#tSms').onclick = () => aller(ecranRappelsSms); $('#tPat').onclick = () => aller(ecranPatients); if ($('#tCren')) $('#tCren').onclick = () => aller(ecranCreneaux, { praticienId: monKine() }); }
  $('#tDom').onclick = () => aller(ecranDomiciles);
  $('#tPlan').onclick = () => { if (e.planning) { P_.filtre = ''; P_.mois = null; P_.jour = null; aller(ecranPlanning); } else toast('Le PC doit être mis à jour (version 1.8.6 ou plus récente).', 3500); };
  $('#tBureau').onclick = () => { viderPages(); S.nomScan = ''; aller(ecranBureau); };
}

// Tuile « Absences » : celles du titulaire à qui est le téléphone (tout le cabinet pour le secrétariat)
function infoAbsences(pl) {
  const moi = monKine(), l = pl.periodes.filter((p) => p.fin >= pl.today && (!moi || p.t === moi)), nr = l.filter((p) => p.manque).length;
  return nr ? `<b class="rouge">${nr} à remplacer</b>` : l.length ? l.length + ' à venir' : 'Aucune à venir';
}

// ---------------- Contrats ----------------
function ecranContrats() {
  entete('Scanner un contrat', 'Choisissez le contrat', true, true);
  $('#ecran').innerHTML = `<input class="recherche" id="q" type="search" placeholder="Rechercher un nom…" autocomplete="off"><div id="liste"></div>`;
  const dessiner = () => {
    const q = norm($('#q').value);
    const l = S.etat.contrats.filter((c) => !q || norm(c.titulaire + ' ' + c.remplacant + ' ' + c.periode).includes(q));
    const groupe = (titre, items) => (items.length ? `<h2>${titre}</h2>` + items.map((c) => `
      <button class="item" data-c="${esc(c.id)}" style="--c:${esc(c.couleur)}"><span class="bande"></span><span class="corps">
        <span class="l1">${esc(c.periode)}${c.enCours ? ' <span class="tag terre">en cours</span>' : ''}${c.signe ? ' <span class="tag ok">signé</span>' : ''}</span>
        <span class="l2">${esc(c.titulaire)} / ${esc(c.remplacant)}</span></span></button>`).join('') : '');
    $('#liste').innerHTML = (groupe('À signer', l.filter((c) => !c.signe)) + groupe('Déjà signés', l.filter((c) => c.signe))) || '<div class="vide">Aucun contrat.</div>';
    $$('[data-c]').forEach((b) => b.onclick = () => { viderPages(); aller(ecranScan, b.dataset.c); });
  };
  $('#q').oninput = dessiner;
  dessiner();
}

// ---------------- Scan ----------------
let contratScan = null;
function ecranScan(id) {
  S.scanEnvoye = false;
  const c = S.etat.contrats.find((x) => x.id === id);
  if (!c) return retour();
  contratScan = c;
  entete(c.periode, c.titulaire + ' / ' + c.remplacant, true, false);
  dessinerScan();
}

// Scan libre : PDF déposé sur le Bureau du PC choisi (en dehors de tout dossier)
const PC_BUREAU = 'lbk-pc-bureau';
function ecranBureau() {
  S.scanEnvoye = false;
  contratScan = { libre: true };
  const pcs = S.etat.pcs || [];
  let choisi = '';
  try { choisi = localStorage.getItem(PC_BUREAU) || ''; } catch {}
  if (!pcs.some((p) => p.id === choisi)) choisi = (pcs[0] || {}).id || '';
  S.pcBureau = choisi;
  entete('Scanner vers le PC', 'Le PDF sera déposé sur le PC', true, false);
  dessinerScan();
}

function dessinerScan() {
  const c = contratScan;
  const pcs = S.etat.pcs || [];
  $('#ecran').innerHTML = `
    ${c.signe ? '<div class="notice warn">Ce contrat a déjà un fichier signé : le nouveau scan le <b>remplacera</b>.</div>' : ''}
    ${c.libre ? `
      ${pcs.length > 1 ? `<h2 style="margin-top:4px">Bureau de quel PC ?</h2><div class="choix" id="pcs">${pcs.map((p) => `<button data-pc="${esc(p.id)}" class="${p.id === S.pcBureau ? 'on' : ''}" ${p.enLigne ? '' : 'disabled'}>💻 ${esc(p.nom)}${p.enLigne ? '' : ' (hors ligne)'}</button>`).join('')}</div>`
        : `<p class="muted small" style="margin-top:0">Destination : Bureau du PC <b>${esc((pcs[0] || {}).nom || '')}</b></p>`}
      <p class="small muted" style="margin:12px 2px 0">Nom du fichier (facultatif) :</p>
      <input class="champ" id="nomScan" value="${esc(S.nomScan || '')}" maxlength="80" placeholder="Scan du ${new Date().toLocaleDateString('fr-FR')}" autocomplete="off" style="margin-bottom:4px">` : ''}
    <div class="actions">
      <button class="btn primary" id="bPhoto">📷 ${S.pages.length ? 'Page suivante' : 'Photographier'}</button>
      <button class="btn" id="bPhotos">🖼 Photos</button>
    </div>
    <label class="check"><input type="checkbox" id="doc" ${S.doc ? 'checked' : ''}><span>Rendu « document » (noir et blanc, contrasté)</span></label>
    ${S.pages.length ? `<div class="pages">${S.pages.map((p, i) => `
      <div class="page"><span class="num">${i + 1}</span>
        <div class="vue"><img src="${vueDoc(p) || p.apercu || p.src}" data-rg="${i}" class="${S.doc && !vueDoc(p) ? 'doc' : ''}" style="${p.apercu || vueDoc(p) ? '' : `transform:rotate(${p.rot}deg)${p.rot % 180 ? ';max-width:160px;max-height:130px' : ''}`}" alt=""></div>
        <div class="outils">
          <button data-g="${i}" aria-label="Vers la gauche" ${i ? '' : 'disabled'}>◀</button>
          <button data-rg="${i}" aria-label="Rogner">✂</button>
          <button data-r="${i}" aria-label="Pivoter">↻</button>
          <button data-x="${i}" aria-label="Supprimer">🗑</button>
        </div></div>`).join('')}</div>`
      : `<div class="vide">Photographiez chaque page ${c.libre ? 'du document' : 'du contrat signé'}, dans l’ordre.<br><span class="small">Posez la feuille à plat, bien éclairée, en remplissant l’écran.</span></div>`}
    <div class="pied"><button class="btn primary large" id="bEnvoyer" ${S.pages.length ? '' : 'disabled'}>Envoyer au PC${S.pages.length ? ` (${S.pages.length} page${S.pages.length > 1 ? 's' : ''})` : ''}</button></div>`;
  $('#bPhoto').onclick = () => choisirPhotos(true);
  $('#bPhotos').onclick = () => choisirPhotos(false);
  $('#doc').onchange = (e) => { S.doc = e.target.checked; dessinerScan(); };
  $$('[data-r]').forEach((b) => b.onclick = async () => { const p = S.pages[+b.dataset.r]; p.rot = (p.rot + 90) % 360; if (p.coins) { p.coins = tournerCoins(p.coins); try { await majApercu(p); } catch {} } dessinerScan(); });
  $$('[data-rg]').forEach((b) => b.onclick = () => rogner(+b.dataset.rg));
  $$('[data-x]').forEach((b) => b.onclick = () => { if (confirm('Supprimer la page ' + (+b.dataset.x + 1) + ' ?')) { libererPage(S.pages.splice(+b.dataset.x, 1)[0]); dessinerScan(); } });
  $$('[data-g]').forEach((b) => b.onclick = () => { const i = +b.dataset.g; [S.pages[i - 1], S.pages[i]] = [S.pages[i], S.pages[i - 1]]; dessinerScan(); });
  $('#bEnvoyer').onclick = envoyerScan;
  apercusDoc();
  const nom = $('#nomScan');
  if (nom) nom.oninput = () => { S.nomScan = nom.value; sauverScan(); };
  sauverScan();
  $$('[data-pc]').forEach((b) => b.onclick = () => {
    S.pcBureau = b.dataset.pc;
    try { localStorage.setItem(PC_BUREAU, S.pcBureau); } catch {}
    $$('[data-pc]').forEach((x) => x.classList.toggle('on', x === b));
  });
}

// Pages du scan enregistrées sur le téléphone (IndexedDB) à chaque changement : quand l'appareil
// photo s'ouvre, Android ferme souvent le navigateur pour libérer de la mémoire ; au retour la page
// se recharge et les pages déjà prises seraient perdues. Effacées à l'envoi ou à l'abandon.
const BD = (() => {
  let p;
  const ouvrir = () => p || (p = new Promise((ok, ko) => {
    const r = indexedDB.open('lbk-scan', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('s');
    r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error);
  }));
  const tx = async (mode, f) => {
    const db = await ouvrir();
    return new Promise((ok, ko) => {
      const t = db.transaction('s', mode); const r = f(t.objectStore('s'));
      t.oncomplete = () => ok(r && r.result); t.onerror = () => ko(t.error); t.onabort = () => ko(t.error);
    });
  };
  return { lire: (k) => tx('readonly', (s) => s.get(k)), ecrire: (k, v) => tx('readwrite', (s) => s.put(v, k)), effacer: (k) => tx('readwrite', (s) => s.delete(k)) };
})();
let sauvegarde = Promise.resolve();
function sauverScan() {
  const c = contratScan;
  const v = S.pages.length && c ? { pages: S.pages.map((p) => ({ blob: p.blob, rot: p.rot, coins: p.coins || null })), bureau: !!c.libre, contrat: c.libre ? '' : c.id,
    nom: S.nomScan || '', doc: S.doc, t: Date.now() } : null;
  sauvegarde = sauvegarde.then(() => (v ? BD.ecrire('scan', v) : BD.effacer('scan'))).catch(() => {});
  return sauvegarde;
}
async function restaurerScan() {
  try {
    const v = await BD.lire('scan');
    if (!v || !v.pages || !v.pages.length || Date.now() - v.t > 2 * 86400000) return null;
    if (!v.bureau && !S.etat.contrats.some((x) => x.id === v.contrat)) return null;
    viderPages();
    S.pages = v.pages.map((p) => ({ blob: p.blob, rot: p.rot || 0, coins: p.coins || null, src: URL.createObjectURL(p.blob) }));
    for (const p of S.pages) { try { await majApercu(p); } catch {} }
    S.nomScan = v.nom || ''; S.doc = v.doc !== false;
    return v;
  } catch { return null; }
}
function viderPages() { S.pages.forEach(libererPage); S.pages = []; }

// Photo → image réduite (2000 px au plus), en JPEG
function chargerImage(fichier) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(fichier);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.naturalWidth * k); cv.height = Math.round(img.naturalHeight * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      cv.toBlob((b) => { cv.width = cv.height = 0; b ? resolve(b) : reject(new Error('Image illisible')); }, 'image/jpeg', 0.9);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible')); };
    img.src = url;
  });
}

async function ajouterPhotos(fichiers) {
  if (!fichiers || !fichiers.length || !contratScan) return;
  toast(fichiers.length > 1 ? 'Préparation des pages…' : 'Préparation de la page…', 1200);
  for (const f of fichiers) {
    try { const b = await chargerImage(f); S.pages.push({ blob: b, src: URL.createObjectURL(b), rot: 0 }); await sauverScan(); } catch { toast('Une image n’a pas pu être lue.'); }
  }
  dessinerScan();
  window.scrollTo(0, document.body.scrollHeight);
}
// Un champ fichier NEUF à chaque fois : sur iPhone (appli de l'écran d'accueil), un champ « appareil photo »
// déjà utilisé ne rouvre souvent plus l'appareil photo à la page suivante.
function choisirPhotos(camera) {
  document.querySelectorAll('input.lbk-fichier').forEach((x) => x.remove());
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/*'; inp.className = 'lbk-fichier';
  if (camera) inp.setAttribute('capture', 'environment'); else inp.multiple = true;
  inp.style.cssText = 'position:fixed;left:-1000px;top:0;width:1px;height:1px;opacity:0';
  inp.onchange = () => { const f = [...(inp.files || [])]; inp.remove(); ajouterPhotos(f); };
  document.body.appendChild(inp);
  inp.click();
}

// Page finale : rotation, rognage, et rendu « document » (niveaux de gris, blanc du papier rétabli, contraste)
async function preparerPage(p, doc) { return (await rendrePage(p, doc, 2000)).toDataURL('image/jpeg', doc ? 0.72 : 0.8); }
async function rendrePage(p, doc, taille) {
  const cv = await canvasPage(p, taille);
  const g = cv.getContext('2d');
  if (doc) {
    const d = g.getImageData(0, 0, cv.width, cv.height), px = d.data, n = px.length / 4;
    const lum = new Uint8ClampedArray(n);
    for (let i = 0; i < n; i++) lum[i] = (px[4 * i] * 299 + px[4 * i + 1] * 587 + px[4 * i + 2] * 114) / 1000;
    const gris = effacerOmbres(lum, cv.width, cv.height);
    for (let i = 0; i < n; i++) px[4 * i] = px[4 * i + 1] = px[4 * i + 2] = gris[i];
    g.putImageData(d, 0, 0);
  }
  return cv;
}
// Ombres effacées : chaque point est comparé au papier QUI L'ENTOURE, non à toute la page.
// Le papier est estimé par petits carrés (leur partie claire) ; l'encre et les traits épais sont comblés par les carrés voisins.
function effacerOmbres(lum, W, H) {
  const c = Math.max(5, Math.round(Math.max(W, H) / 125)), w = Math.ceil(W / c), h = Math.ceil(H / c);
  let fond = new Float32Array(w * h);
  const hist = new Uint32Array(256);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    hist.fill(0);
    const x1 = Math.min(W, (i + 1) * c), y1 = Math.min(H, (j + 1) * c);
    let n = 0, v = 255;
    for (let y = j * c; y < y1; y++) for (let x = i * c; x < x1; x++) { hist[lum[y * W + x]]++; n++; }
    for (let s = hist[255]; s < n * 0.15 && v > 0;) s += hist[--v];
    fond[j * w + i] = v;
  }
  // Passe le long des lignes puis des colonnes : f = max, min ou moyenne des r voisins de chaque côté
  const passe = (src, r, f) => {
    let a = src;
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const b = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const l = [];
        for (let k = -r; k <= r; k++) { const X = x + k * dx, Y = y + k * dy; if (X >= 0 && Y >= 0 && X < w && Y < h) l.push(a[Y * w + X]); }
        b[y * w + x] = f(l);
      }
      a = b;
    }
    return a;
  };
  const max = (l) => Math.max(...l), min = (l) => Math.min(...l), moy = (l) => l.reduce((s, v) => s + v, 0) / l.length;
  fond = passe(passe(passe(fond, 3, max), 3, min), 1, moy);
  // Grandes surfaces vraiment sombres (photo, bandeau) : elles restent sombres
  const papier = [...fond].sort((a, b) => a - b)[Math.floor(w * h * 0.95)], plancher = Math.max(24, papier * 0.4);
  const out = new Uint8ClampedArray(W * H), rap = new Uint32Array(256), t = new Uint8ClampedArray(W * H);
  for (let y = 0; y < H; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) / c - 0.5)), j = Math.min(h - 1, Math.floor(fy)), j2 = Math.min(h - 1, j + 1), ty = fy - j;
    for (let x = 0; x < W; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) / c - 0.5)), i = Math.min(w - 1, Math.floor(fx)), i2 = Math.min(w - 1, i + 1), tx = fx - i;
      const b = (fond[j * w + i] * (1 - tx) + fond[j * w + i2] * tx) * (1 - ty) + (fond[j2 * w + i] * (1 - tx) + fond[j2 * w + i2] * tx) * ty;
      const k = y * W + x;
      t[k] = lum[k] / Math.max(plancher, b) * 200; rap[t[k]]++;
    }
  }
  // Encre la plus foncée → noir ; à partir de 80 % du papier voisin → blanc
  let noir = 0;
  for (let s = rap[0]; s < W * H * 0.01 && noir < 255;) s += rap[++noir];
  noir = Math.min(110, Math.max(20, noir));
  const table = new Uint8ClampedArray(256).map((_, v) => { const q = Math.min(1, Math.max(0, (v - noir) / (160 - noir))); return Math.round(255 * Math.pow(q, 1.25)); });
  for (let k = 0; k < out.length; k++) out[k] = table[t[k]];
  return out;
}
// Vignettes : le vrai rendu « document », calculé une fois par page (recalculé après une rotation ou un rognage)
const cleDoc = (p) => p.rot + JSON.stringify(p.coins || 0);
const vueDoc = (p) => (S.doc && p.docUrl && p.docCle === cleDoc(p) ? p.docUrl : '');
let tourDoc = 0;
async function apercusDoc() {
  const tour = ++tourDoc;
  if (!S.doc) return;
  for (const p of [...S.pages]) {
    if (vueDoc(p)) continue;
    const cle = cleDoc(p);
    let b = null;
    try { const cv = await rendrePage(p, true, 700); b = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85)); } catch {}
    if (tour !== tourDoc) return;
    if (!b || !S.pages.includes(p)) continue;
    if (p.docUrl) URL.revokeObjectURL(p.docUrl);
    p.docUrl = URL.createObjectURL(b); p.docCle = cle;
    const im = document.querySelector(`.page img[data-rg="${S.pages.indexOf(p)}"]`);
    if (im && vueDoc(p)) { im.src = p.docUrl; im.className = ''; im.style.cssText = ''; }
  }
}
const libererPage = (p) => { for (const u of [p.src, p.apercu, p.docUrl]) if (u) { try { URL.revokeObjectURL(u); } catch {} } };

// ---------------- Rognage : coins réglables, perspective redressée ----------------
// p.coins = 4 points [x, y] (0..1) dans l'image DÉJÀ tournée de p.rot, dans l'ordre
// haut-gauche, haut-droit, bas-droit, bas-gauche ; null = page entière.
const TOUT = () => [[0, 0], [1, 0], [1, 1], [0, 1]];
const estRogne = (p) => !!p.coins && p.coins.some(([x, y], k) => Math.abs(x - TOUT()[k][0]) > 0.002 || Math.abs(y - TOUT()[k][1]) > 0.002);
// Rotation de 90° (sens horaire) des coins : (x, y) → (1 − y, x), et le haut-gauche devient l'ancien bas-gauche
const tournerCoins = (c) => [c[3], c[0], c[1], c[2]].map(([x, y]) => [1 - y, x]);
function chargerImg(src) {
  return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Page illisible')); i.src = src; });
}
// Image tournée de rot degrés (sens horaire), réduite à max px au plus
function tourner(img, rot, max) {
  const k = Math.min(1, (max || 1e9) / Math.max(img.width, img.height));
  const w = Math.round(img.width * k), h = Math.round(img.height * k), droit = rot % 180 === 0;
  const cv = document.createElement('canvas');
  cv.width = droit ? w : h; cv.height = droit ? h : w;
  const g = cv.getContext('2d');
  g.translate(cv.width / 2, cv.height / 2); g.rotate((rot * Math.PI) / 180);
  g.drawImage(img, -w / 2, -h / 2, w, h);
  return cv;
}
// Redresse le quadrilatère « coins » de src en rectangle (homographie carré → quadrilatère, interpolation bilinéaire)
function redresser(src, coins, max) {
  const W0 = src.width, H0 = src.height;
  const p = coins.map(([x, y]) => [x * W0, y * H0]);
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let W = Math.max(d(p[0], p[1]), d(p[3], p[2])), H = Math.max(d(p[0], p[3]), d(p[1], p[2]));
  const k = Math.min(1, (max || 2000) / Math.max(W, H, 1));
  W = Math.max(8, Math.round(W * k)); H = Math.max(8, Math.round(H * k));
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = p;
  const dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, sx = x0 - x1 + x2 - x3, sy = y0 - y1 + y2 - y3;
  let gg = 0, hh = 0;
  const den = dx1 * dy2 - dx2 * dy1;
  if ((sx || sy) && Math.abs(den) > 1e-9) { gg = (sx * dy2 - dx2 * sy) / den; hh = (dx1 * sy - sx * dy1) / den; }
  const a = x1 - x0 + gg * x1, b = x3 - x0 + hh * x3, c = x0, e = y1 - y0 + gg * y1, f = y3 - y0 + hh * y3, ff = y0;
  const s = src.getContext('2d').getImageData(0, 0, W0, H0).data;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const g = cv.getContext('2d'), out = g.createImageData(W, H), o = out.data, l = W0 * 4;
  for (let j = 0; j < H; j++) {
    const v = (j + 0.5) / H;
    for (let i = 0; i < W; i++) {
      const u = (i + 0.5) / W, w = gg * u + hh * v + 1;
      let fx = (a * u + b * v + c) / w - 0.5, fy = (e * u + f * v + ff) / w - 0.5;
      fx = fx < 0 ? 0 : fx > W0 - 1.001 ? W0 - 1.001 : fx; fy = fy < 0 ? 0 : fy > H0 - 1.001 ? H0 - 1.001 : fy;
      const xi = fx | 0, yi = fy | 0, ax = fx - xi, ay = fy - yi;
      const i00 = yi * l + xi * 4, i01 = i00 + l, q = (j * W + i) * 4;
      for (let k2 = 0; k2 < 3; k2++) {
        const h0 = s[i00 + k2] + (s[i00 + 4 + k2] - s[i00 + k2]) * ax, h1 = s[i01 + k2] + (s[i01 + 4 + k2] - s[i01 + k2]) * ax;
        o[q + k2] = h0 + (h1 - h0) * ay;
      }
      o[q + 3] = 255;
    }
  }
  g.putImageData(out, 0, 0);
  return cv;
}
// Page tournée puis rognée, max px au plus
async function canvasPage(p, max) {
  const cv = tourner(await chargerImg(p.src), p.rot, max);
  return estRogne(p) ? redresser(cv, p.coins, max) : cv;
}
// Vignette de la page rognée (les pages non rognées affichent la photo, tournée en CSS)
async function majApercu(p) {
  if (p.apercu) { URL.revokeObjectURL(p.apercu); p.apercu = ''; }
  if (!estRogne(p)) return;
  const cv = await canvasPage(p, 700);
  const b = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.85));
  if (b) p.apercu = URL.createObjectURL(b);
}

// Écran de rognage : on fait glisser chaque coin (le point suit le doigt sans sauter dessous) ;
// une loupe montre la zone du coin, placée dans le coin de l'écran OPPOSÉ pour que le doigt ne la cache pas.
async function rogner(i) {
  const p = S.pages[i];
  if (!p || document.querySelector('.rognage')) return;
  let src;
  try { src = tourner(await chargerImg(p.src), p.rot, 2000); } catch { return toast('Page illisible'); }
  let coins = (p.coins || TOUT()).map((c) => c.slice());
  const ov = document.createElement('div');
  ov.className = 'rognage';
  ov.innerHTML = `<div class="rg-haut"><b>Rogner la page ${i + 1}</b><span>Placez chaque rond sur un coin du document</span></div>
    <div class="rg-zone"><canvas class="rg-cv"></canvas><canvas class="rg-loupe" hidden></canvas></div>
    <div class="rg-bas"><button class="btn" data-a="tout">Page entière</button><button class="btn" data-a="non">Annuler</button><button class="btn primary" data-a="oui">Valider</button></div>`;
  document.body.appendChild(ov);
  document.body.classList.add('sans-defil');
  const zone = ov.querySelector('.rg-zone'), cv = ov.querySelector('.rg-cv'), lp = ov.querySelector('.rg-loupe');
  const MARGE = 26, LOUPE = 140, ZOOM = 3.5, PRISE = 48;
  let geo = null, dpr = 1, actif = -1, decal = [0, 0];
  const ecran = ([x, y]) => [geo.x + x * geo.w, geo.y + y * geo.h];
  const trace = (g, q) => { g.beginPath(); g.moveTo(q[0][0], q[0][1]); for (let k = 1; k < 4; k++) g.lineTo(q[k][0], q[k][1]); g.closePath(); };
  function dessiner() {
    const g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(src, geo.x, geo.y, geo.w, geo.h);
    const q = coins.map(ecran);
    g.beginPath(); g.rect(geo.x, geo.y, geo.w, geo.h);
    g.moveTo(q[0][0], q[0][1]); for (let k = 1; k < 4; k++) g.lineTo(q[k][0], q[k][1]); g.closePath();
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fill('evenodd');
    trace(g, q); g.lineWidth = 2; g.strokeStyle = '#4fc3f7'; g.stroke();
    q.forEach(([x, y], k) => {
      g.beginPath(); g.arc(x, y, k === actif ? 17 : 13, 0, 2 * Math.PI);
      g.fillStyle = k === actif ? 'rgba(79,195,247,.25)' : 'rgba(255,255,255,.3)'; g.fill();
      g.lineWidth = 3; g.strokeStyle = '#4fc3f7'; g.stroke();
    });
    if (actif >= 0) loupe();
  }
  function loupe() {
    const g = lp.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = '#333'; g.fillRect(0, 0, LOUPE, LOUPE);
    const k = (geo.w / src.width) * ZOOM, cx = coins[actif][0] * src.width, cy = coins[actif][1] * src.height, m = LOUPE / 2;
    g.save(); g.translate(m, m); g.scale(k, k); g.translate(-cx, -cy); g.drawImage(src, 0, 0); g.restore();
    trace(g, coins.map(([x, y]) => [m + (x * src.width - cx) * k, m + (y * src.height - cy) * k]));
    g.lineWidth = 1.5; g.strokeStyle = '#4fc3f7'; g.stroke();
    g.beginPath(); g.moveTo(m - 14, m); g.lineTo(m - 4, m); g.moveTo(m + 4, m); g.lineTo(m + 14, m);
    g.moveTo(m, m - 14); g.lineTo(m, m - 4); g.moveTo(m, m + 4); g.lineTo(m, m + 14);
    g.lineWidth = 2; g.strokeStyle = '#ff5252'; g.stroke();
  }
  function placer() {
    dpr = window.devicePixelRatio || 1;
    const W = zone.clientWidth, H = zone.clientHeight;
    const k = Math.min((W - 2 * MARGE) / src.width, (H - 2 * MARGE) / src.height);
    geo = { w: src.width * k, h: src.height * k }; geo.x = (W - geo.w) / 2; geo.y = (H - geo.h) / 2;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); cv.style.width = W + 'px'; cv.style.height = H + 'px';
    lp.width = lp.height = Math.round(LOUPE * dpr); lp.style.width = lp.style.height = LOUPE + 'px';
    dessiner();
  }
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', (e) => {
    if (actif >= 0) return;
    const [px, py] = pos(e);
    let meilleur = -1, dist = PRISE;
    coins.map(ecran).forEach(([x, y], k) => { const d = Math.hypot(x - px, y - py); if (d < dist) { dist = d; meilleur = k; } });
    if (meilleur < 0) return;
    actif = meilleur;
    const [hx, hy] = ecran(coins[actif]); decal = [hx - px, hy - py];
    // Loupe dans le coin de l'écran opposé au coin saisi (choisi au départ : elle ne saute pas pendant le geste)
    const [nx, ny] = coins[actif], gauche = nx >= 0.5, haut = ny >= 0.5;
    lp.style.left = gauche ? '10px' : ''; lp.style.right = gauche ? '' : '10px';
    lp.style.top = haut ? '10px' : ''; lp.style.bottom = haut ? '' : '10px';
    lp.hidden = false;
    try { cv.setPointerCapture(e.pointerId); } catch {}
    e.preventDefault();
    dessiner();
  });
  cv.addEventListener('pointermove', (e) => {
    if (actif < 0) return;
    const [px, py] = pos(e), lim = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
    coins[actif] = [lim((px + decal[0] - geo.x) / geo.w), lim((py + decal[1] - geo.y) / geo.h)];
    e.preventDefault();
    dessiner();
  });
  const lacher = () => { if (actif < 0) return; actif = -1; lp.hidden = true; dessiner(); };
  cv.addEventListener('pointerup', lacher);
  cv.addEventListener('pointercancel', lacher);
  const fermer = () => { window.removeEventListener('resize', placer); ov.remove(); document.body.classList.remove('sans-defil'); };
  ov.querySelector('[data-a="tout"]').onclick = () => { coins = TOUT(); dessiner(); };
  ov.querySelector('[data-a="non"]').onclick = fermer;
  ov.querySelector('[data-a="oui"]').onclick = async (e) => {
    e.target.disabled = true;
    p.coins = coins;
    if (!estRogne(p)) p.coins = null;
    try { await majApercu(p); } catch {}
    fermer();
    sauverScan();
    dessinerScan();
  };
  window.addEventListener('resize', placer);
  placer();
}


async function envoyerScan() {
  const c = contratScan;
  const n = S.pages.length;
  $('#ecran').innerHTML = `<div class="centre"><div class="gros">📤</div><p><b>Envoi au PC…</b></p><p class="muted small" id="etape">Préparation des pages</p>
    <div class="barre-prog"><div id="prog"></div></div></div>`;
  $('#retour').hidden = true;
  S.scanEnvoi = true; Eveil.maj();
  try {
    const pages = [];
    for (let i = 0; i < n; i++) { $('#etape').textContent = `Préparation de la page ${i + 1} sur ${n}`; pages.push(await preparerPage(S.pages[i], S.doc)); $('#prog').style.width = ((i + 1) / n) * 30 + '%'; }
    $('#etape').textContent = 'Envoi';
    const corps = c.libre ? { bureau: true, pc: S.pcBureau || '', nom: (S.nomScan || '').trim(), pages } : { contratId: c.id, remplacer: c.signe, pages };
    const r = await envoyer('/api/scan', corps, (f) => { $('#prog').style.width = 30 + f * 65 + '%'; });
    $('#prog').style.width = '100%';
    viderPages(); sauverScan();
    if (!c.libre) c.signe = true;
    S.scanEnvoye = true;
    entete(c.libre ? 'Document déposé' : 'Contrat déposé', '', false, false);
    $('#ecran').innerHTML = `<div class="centre"><div class="gros">✅</div><p><b>${c.libre ? 'PDF déposé ' + (r.dossier ? 'dans « ' + esc(r.dossier) + ' »' : 'sur le Bureau') + (r.pc ? ' de « ' + esc(r.pc) + ' »' : '') : 'Contrat signé déposé sur le Bureau du PC'}</b></p>
        <p class="muted small">${esc(r.fichier || '')}<br>${n} page${n > 1 ? 's' : ''} — rien n’a été gardé sur ce téléphone.</p></div>
      <button class="btn primary large" id="fin">Terminé</button>
      ${c.libre ? '<button class="btn large" id="encore" style="margin-top:10px">Scanner un autre document</button>' : ''}`;
    $('#fin').onclick = async () => { S.pile = []; await charger(); aller(accueil); };
    if ($('#encore')) $('#encore').onclick = () => { S.nomScan = ''; ecranBureau(); Eveil.maj(); };
  } catch (e) {
    if (e.nonAssocie) { oublierJeton(); return ecranAssociation('', 'Ce téléphone n’est plus associé : tapez un nouveau code.'); }
    $('#retour').hidden = false;
    dessinerScan();
    $('#ecran').insertAdjacentHTML('afterbegin', `<div class="notice err"><b>Envoi impossible :</b> ${esc(e.reseau ? 'le PC ne répond pas (Wi-Fi du cabinet ? Les Baux Kinés ouvert sur le PC ?)' : e.message)}<br>Les pages sont toujours là : réessayez.</div>`);
  } finally {
    S.scanEnvoi = false; Eveil.maj();
  }
}

// ---------------- Soins à domicile ----------------
function ecranDomiciles() {
  const l = S.etat.domiciles.filter((x) => x.aPourvoir > 0);
  entete('Soins à domicile', l.length ? `${l.length} à pourvoir` : '', true, true);
  const ages = l.map((x) => x.ageJours).filter((a) => a != null);
  const echelle = Math.max(14, ...ages);
  const nonPourvus = l.length;
  const resume = nonPourvus && S.etat.resume ? `<button class="btn whatsapp large" id="bResume" style="margin-bottom:12px">📋 Résumé ${nonPourvus > 1 ? 'des ' + nonPourvus + ' demandes' : 'de la demande'} à pourvoir</button>` : '';
  $('#ecran').innerHTML = resume + (l.length ? l.map((x) => {
    const h = x.ageJours == null ? null : Math.round(120 - 120 * Math.min(1, x.ageJours / echelle));
    return `<button class="item" data-d="${esc(x.id)}"><span class="bande" style="--c:var(--terre)"></span><span class="corps">
      <span class="l1">${esc(x.patient)}${x.postOp ? ' <span class="tag postop">Post-op</span>' : ''}</span>
      ${x.motif ? `<span class="l2">${esc(x.motif)}</span>` : ''}
      <span class="l2">${x.dateAppel ? `<span class="tag age" style="--h:${h}">Appel ${esc(x.dateAppel)}</span> ` : ''}<span class="tag terre">${x.aPourvoir} jour${x.aPourvoir > 1 ? 's' : ''} à pourvoir</span></span>
      <span class="jours">${x.jours.map((j) => `<span>${esc(j.court)}<i class="${j.initiales ? 'pris' : ''}" style="--c:${esc(j.couleur)}">${esc(j.initiales)}</i></span>`).join('')}</span>
    </span></button>`;
  }).join('') : '<div class="vide">Aucun domicile à pourvoir.</div>');
  $$('[data-d]').forEach((b) => b.onclick = () => aller(ecranWhatsApp, b.dataset.d));
  if ($('#bResume')) $('#bResume').onclick = () => aller(ecranWhatsApp, '*');
}

// id = '*' : résumé de toutes les demandes non pourvues, en un seul message
function ecranWhatsApp(id) {
  const x = id === '*' ? (S.etat.resume ? { patient: 'Domiciles à pourvoir', texte: S.etat.resume } : null) : S.etat.domiciles.find((d) => d.id === id);
  if (!x) return retour();
  entete(x.patient, 'Envoyer par WhatsApp', true, false);
  const titus = S.etat.titulaires.filter((t) => t.id !== S.etat.moi);
  let dest = null;
  const texte = () => (dest && dest.prenom ? `Bonjour ${dest.prenom},\n\n` : '') + x.texte;
  $('#ecran').innerHTML = `
    <h2>Destinataire</h2>
    <select class="champ" id="dest"><option value="">Choisir dans WhatsApp</option>${titus.map((t) => `<option value="${esc(t.id)}">${esc(t.nom)}</option>`).join('')}</select>
    <p class="muted small" id="destInfo">WhatsApp s’ouvrira pour choisir la conversation (personne ou groupe du cabinet).</p>
    <h2>Message</h2>
    <textarea id="msg">${esc(texte())}</textarea>
    <div class="actions"><button class="btn" id="copier">📋 Copier</button></div>
    <div class="pied"><a class="btn whatsapp large" id="wa">Envoyer par WhatsApp</a></div>`;
  const majLien = () => {
    const num = dest && dest.tel ? dest.tel : '';
    // Lien de l'application WhatsApp (ouvre directement l'appli installée sur le téléphone)
    $('#wa').href = 'whatsapp://send?' + (num ? 'phone=' + num + '&' : '') + 'text=' + encodeURIComponent($('#msg').value);
  };
  $('#dest').onchange = (ev) => {
    dest = titus.find((t) => t.id === ev.target.value) || null;
    $('#msg').value = texte();
    $('#destInfo').textContent = !dest ? 'WhatsApp s’ouvrira pour choisir la conversation (personne ou groupe du cabinet).'
      : dest.tel ? `La conversation avec ${dest.nom} s’ouvrira directement.` : `Pas de numéro de portable pour ${dest.nom} dans l’annuaire du PC : choisissez la conversation dans WhatsApp.`;
    majLien();
  };
  $('#msg').oninput = majLien;
  $('#copier').onclick = () => {
    const t = $('#msg');
    t.focus(); t.select(); t.setSelectionRange(0, t.value.length);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch {}
    t.blur();
    toast(ok ? 'Message copié.' : 'Copie impossible : sélectionnez le texte et copiez-le.');
  };
  majLien();
}

// ---------------- Planning des absences (lecture seule) ----------------
// Mois en grille (lundi → vendredi, samedi et dimanche étroits comme sur le PC) : une barre colorée par absence,
// hachurée quand le jour n'est pas remplacé. Toucher un jour en donne le détail ; sous la grille, les absences du mois.
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const JOURS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const isoDe = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const P_ = { mois: null, jour: null, filtre: '' };

function remplacantDuJour(p, iso) {
  const c = p.contrats.find((x) => iso >= x.debut && iso <= x.fin);
  if (c) return { ok: true, court: c.court, nom: c.nom };
  if (p.pourvu) return { ok: true, court: p.hors, nom: p.hors };
  if (p.couvert === 'sans') return { ok: true, sans: true };
  return { ok: false };
}
function etatAbsence(p) {
  if (p.couvert === 'sans') return '<span class="tag">Pas de remplacement</span>';
  if (p.pourvu) {
    const noms = [...new Set([...p.contrats.map((c) => c.nom), p.hors].filter(Boolean))].join(', ');
    return `<span class="tag ok">${esc(noms || 'Pourvu')}</span> <span class="muted small">contrat hors application</span>`;
  }
  if (p.couvert === 'aucun') return '<span class="tag terre">Non remplacé</span>';
  const noms = [...new Set(p.contrats.map((c) => c.nom))].join(', ');
  return p.couvert === 'partiel' ? `<span class="tag terre">En partie</span> ${esc(noms)}` : `<span class="tag ok">Remplacé</span> ${esc(noms)}`;
}

function ecranPlanning() {
  const pl = S.etat.planning;
  if (!pl) return retour();
  const [ty, tm] = pl.today.split('-').map(Number);
  if (!P_.mois) P_.mois = [ty, tm - 1];
  let [y, m] = P_.mois;
  // Bornes des données envoyées par le PC
  const min = pl.de.slice(0, 7), max = pl.a.slice(0, 7), cle = isoDe(y, m, 1).slice(0, 7);
  if (cle < min) [y, m] = min.split('-').map((v, i) => Number(v) - i);
  if (cle > max) [y, m] = max.split('-').map((v, i) => Number(v) - i);
  P_.mois = [y, m];
  if (P_.filtre && !S.etat.titulaires.some((t) => t.id === P_.filtre)) P_.filtre = '';
  const moi = monKine(); // ses absences d'abord, puis celles des autres titulaires
  const periodes = pl.periodes.filter((p) => !P_.filtre || p.t === P_.filtre).sort((a, b) => (b.t === moi) - (a.t === moi));
  const d1 = isoDe(y, m, 1), nbJ = new Date(y, m + 1, 0).getDate(), dN = isoDe(y, m, nbJ);
  const vac = (iso) => pl.vacances.find((v) => iso >= v.debut && iso <= v.fin);
  if (P_.jour && P_.jour.slice(0, 7) !== d1.slice(0, 7)) P_.jour = null;
  if (!P_.jour && pl.today.slice(0, 7) === d1.slice(0, 7)) P_.jour = pl.today;

  entete('Planning', capitale(MOIS_FR[m]) + ' ' + y, true, true);
  const decal = (new Date(y, m, 1).getDay() + 6) % 7;
  const semaines = Math.ceil((decal + nbJ) / 7);
  let cells = '';
  for (let i = 0; i < semaines * 7; i++) {
    const d = i - decal + 1, col = i % 7;
    if (d < 1 || d > nbJ) { cells += `<div class="pm-c pm-out${col >= 5 ? ' pm-we' : ''}"></div>`; continue; }
    const iso = isoDe(y, m, d), fer = pl.feries[iso];
    if (col >= 5) { cells += `<div class="pm-c pm-we${fer ? ' pm-fer' : ''}"><span class="pm-n">${d}</span></div>`; continue; }
    const evs = fer ? [] : periodes.filter((p) => iso >= p.debut && iso <= p.fin);
    const montres = evs.slice(0, evs.length > 3 ? 2 : 3);
    cells += `<button class="pm-c${fer ? ' pm-fer' : ''}${vac(iso) ? ' pm-vac' : ''}${iso === pl.today ? ' pm-auj' : ''}${iso === P_.jour ? ' pm-sel' : ''}" data-j="${iso}">
      <span class="pm-n">${d}</span>
      ${fer ? '<span class="pm-fl">férié</span>' : montres.map((p) => { const r = remplacantDuJour(p, iso); return `<i class="${r.sans ? 'pm-sans' : r.ok ? '' : 'pm-nr'}" style="--c:${esc(p.couleur)}">${esc(p.court)}</i>`; }).join('')}
      ${evs.length > montres.length ? `<span class="pm-plus">+${evs.length - montres.length}</span>` : ''}
    </button>`;
  }
  const ceMois = (p) => p.debut <= dN && p.fin >= d1;
  const miennes = periodes.filter((p) => p.t === moi && (p.fin >= pl.today || ceMois(p))), avecMoi = !!moi && (!P_.filtre || P_.filtre === moi);
  const duMois = periodes.filter((p) => ceMois(p) && p.t !== moi);
  const titus = S.etat.titulaires;
  $('#ecran').innerHTML = `
    <div class="pm-nav"><button class="btn" id="pmPrec" aria-label="Mois précédent">‹</button>
      <b>${capitale(MOIS_FR[m])} ${y}</b>
      <button class="btn" id="pmSuiv" aria-label="Mois suivant">›</button></div>
    ${titus.length > 1 ? `<select class="champ pm-filtre" id="pmFiltre" aria-label="Titulaire"><option value="">Tous les titulaires</option>${titus.map((t) => `<option value="${esc(t.id)}" ${P_.filtre === t.id ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select>` : ''}
    <div class="pm-grille">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j, i) => `<div class="pm-h${i >= 5 ? ' pm-we' : ''}">${j}</div>`).join('')}${cells}</div>
    <div class="pm-leg"><span><i></i>remplacé</span><span><i class="pm-nr"></i>non remplacé</span><span><i class="pm-sans"></i>pas de remplacement</span><span><i class="pm-vacleg"></i>vacances scolaires</span></div>
    <div id="pmJour"></div>
    ${avecMoi ? `<h2>Mes absences${miennes.length ? ' (' + miennes.length + ')' : ''}</h2>${miennes.map((p) => carteAbsence(p, p.debut)).join('') || '<div class="vide">Aucune absence à venir.</div>'}` : ''}
    ${avecMoi && P_.filtre ? '' : `<h2>${avecMoi ? 'Autres titulaires, ' + MOIS_FR[m] : 'Absences de ' + MOIS_FR[m]}${duMois.length ? ' (' + duMois.length + ')' : ''}</h2>
    ${duMois.length ? duMois.map((p) => carteAbsence(p, d1)).join('') : '<div class="vide">Aucune absence ce mois-ci.</div>'}`}`;
  const changer = (n) => { const d = new Date(y, m + n, 1); P_.mois = [d.getFullYear(), d.getMonth()]; P_.jour = null; ecranPlanning(); window.scrollTo(0, 0); };
  const k = (v) => v.slice(0, 7);
  $('#pmPrec').disabled = k(d1) <= min; $('#pmSuiv').disabled = k(d1) >= max;
  $('#pmPrec').onclick = () => changer(-1);
  $('#pmSuiv').onclick = () => changer(1);
  if ($('#pmFiltre')) $('#pmFiltre').onchange = (e) => { P_.filtre = e.target.value; ecranPlanning(); };
  $$('[data-j]').forEach((b) => b.onclick = () => { P_.jour = P_.jour === b.dataset.j ? null : b.dataset.j; ecranPlanning(); if (P_.jour) $('#pmJour').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); });
  // Balayage horizontal sur la grille : mois précédent / suivant
  const g = $('.pm-grille');
  let x0 = null, y0 = 0;
  g.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  g.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    x0 = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > 2 * Math.abs(dy)) { if (dx < 0 && k(d1) < max) changer(1); else if (dx > 0 && k(d1) > min) changer(-1); }
  }, { passive: true });
  detailJour(periodes);
}

function detailJour(periodes) {
  const box = $('#pmJour'), iso = P_.jour;
  if (!box || !iso) return;
  const pl = S.etat.planning;
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const fer = pl.feries[iso], vac = pl.vacances.find((v) => iso >= v.debut && iso <= v.fin);
  const evs = fer ? [] : periodes.filter((p) => iso >= p.debut && iso <= p.fin);
  box.innerHTML = `<div class="carte pm-detail"><b>${capitale(JOURS_FR[dt.getDay()])} ${d} ${MOIS_FR[m - 1]}</b>
    ${fer ? `<div class="muted small">Férié : ${esc(fer)}</div>` : ''}${vac ? `<div class="muted small">Vacances scolaires : ${esc(vac.nom)}</div>` : ''}
    ${evs.length ? evs.map((p) => { const r = remplacantDuJour(p, iso); return `<div class="pm-ligne"><i style="--c:${esc(p.couleur)}"></i><span><b>${esc(p.nom)}</b>${p.motif ? ' · ' + esc(p.motif) : ''}<br>
      ${r.sans ? '<span class="tag">Pas de remplacement</span>' : r.ok ? `<span class="tag ok">› ${esc(r.nom || 'Pourvu')}</span>` : '<span class="tag terre">Non remplacé</span>'}</span></div>`; }).join('')
      : fer ? '' : '<div class="muted small" style="margin-top:4px">Personne d’absent.</div>'}</div>`;
}

function carteAbsence(p, d1) {
  return `<div class="item pm-abs"><span class="bande" style="--c:${esc(p.couleur)}"></span><span class="corps">
    <span class="l1">${esc(p.nom)}${p.motif ? ` <span class="tag">${esc(p.motif)}</span>` : ''}</span>
    <span class="l2">${esc(p.periode)}${p.debut < d1 ? ' (suite)' : ''} · ${p.jours} jour${p.jours > 1 ? 's' : ''} ouvré${p.jours > 1 ? 's' : ''}</span>
    <span class="l2">${etatAbsence(p)}</span>
    ${p.note ? `<span class="l2">${esc(p.note)}</span>` : ''}
  </span></div>`;
}
function capitale(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

// ---------------- Icônes, menu en bas d'écran ----------------
const IC = {
  calendrier: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  verrou: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2"/></svg>',
  absences: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M10 13.5l4 4M14 13.5l-4 4"/></svg>',
  patient: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="7.5" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg>',
  maison: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>',
  message: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4 3.5V17H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M7.5 9.5h9M7.5 13h6"/></svg>',
  sms: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8.5L7 21v-4H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1z"/><path d="M8 10.8h.01M12 10.8h.01M16 10.8h.01" stroke-width="3"/></svg>',
  smsok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8.5L7 21v-4H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1z"/><path d="M8 10.8l2.8 2.8 5.2-5.4" stroke-width="2.6"/></svg>',
  contrat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  scan: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M4 12h16"/></svg>',
  tel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3h3l1.5 5-2 1.5a12 12 0 0 0 6 6l1.5-2 5 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/></svg>',
  recherche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 21 21"/><path d="M10.5 7.5v3l2 1.5"/></svg>',
  palette: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.3 0 2-.9 2-1.9 0-1.500-1.300-1.700-1.300-2.900 0-.9.7-1.500 1.700-1.500H17a4 4 0 0 0 4-4C21 6.400 17 3 12 3z"/><circle cx="7.500" cy="11.500" r="1"/><circle cx="10.500" cy="7.500" r="1"/><circle cx="15" cy="7.800" r="1"/></svg>',
  cloche: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7 2.5 7h-17S6 15 6 9"/><path d="M10 20a2.2 2.2 0 0 0 4 0"/></svg>',

  plus3: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5h.01M12 12h.01M12 19h.01"/></svg>',
};
const tuile = (id, ic, titre, info = '') => `<button class="tuile" id="${id}"><span class="ico">${IC[ic]}</span><span><b>${titre}</b>${info ? `<small>${info}</small>` : ''}</span></button>`;
function feuilleMenu(titre, choix) {
  $$('.feuille-fond').forEach((x) => x.remove());
  const f = document.createElement('div');
  f.className = 'feuille-fond';
  f.innerHTML = `<div class="feuille"><div class="feuille-tete"><b>${esc(titre)}</b></div>${choix.map(([t, , id], i) => `<button class="btn large" data-fm="${i}" ${id ? `id="${id}"` : ''}>${esc(t)}</button>`).join('')}<button class="btn large" data-fm="x">Fermer</button></div>`;
  document.body.appendChild(f);
  f.onclick = (e) => { const b = e.target.closest('[data-fm]'); if (e.target !== f && !b) return; f.remove(); if (b && b.dataset.fm !== 'x') choix[Number(b.dataset.fm)][1](); };
}
// Rendez-vous déplacé : prévenir le patient ? (réglage du PC, qui n'envoie « prevenir » que s'il le propose)
function proposerPrevenir(r) {
  if (!r || !r.prevenir) return;
  feuilleMenu('Rendez-vous déplacé : prévenir le patient ?', r.prevenir.canaux.map((c) => [c === 'sms' ? 'Par SMS' : 'Par e-mail', async () => {
    try { const x = await agApi({ action: 'rappelDeplacement', id: r.id, ancien: r.prevenir.ancien, canal: c }); toast(x.canal === 'mail' ? 'E-mail en cours d’envoi' : 'SMS en cours d’envoi', 2500); limiteSms(x.limite); } catch (e) { toast(e.message, 3500); }
  }]));
}
// Limite glissante de SMS sur 30 minutes du Tel SMS : attendre (rien à faire), ou envoyer maintenant
function limiteSms(l) {
  if (!l || !l.ids) return;
  feuilleMenu(`${l.pris} / ${l.max} SMS sur les 30 dernières minutes : ${l.n > 1 ? l.n + ' SMS en attente' : 'SMS en attente'}`, [
    ['Attendre ' + l.heure, () => {}],
    ['Envoyer maintenant (à confirmer sur le Tel SMS)', async () => { try { await agApi({ action: 'listeForcer', ids: l.ids }); toast('Envoi demandé : gardez le Tel SMS à portée.', 4000); } catch (e) { toast(e.message, 4000); } }],
  ]);
}
const heureMnt = () => { const d = new Date(); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

// ---------------- Agenda des rendez-vous (consultation et modification) ----------------
// Le PC fait tout (contrôles, enregistrement, synchronisation) : le téléphone affiche et envoie.
const A_ = { date: null, prat: '', jour: null, rev: '' };
const AG_PRAT = 'lbk-ag-prat', AG_MOI = 'lbk-moi';
try { A_.prat = localStorage.getItem(AG_PRAT) || ''; } catch {}
// Demandes sans effet sur les données : refaites sur l'autre PC si celui-ci vient de tomber
const LECTURES = new Set(['jour', 'avatars', 'patients', 'patient', 'rdv', 'creneaux', 'creneauxInit', 'msgListe', 'msgConv', 'msgParticipants', 'rappelsSms', 'rappelsHistorique', 'listeTexte', 'absListe', 'absSuivi', 'absPrevoir']);
async function agApi(corps) {
  const r = await api('/api/agenda', { lecture: LECTURES.has(corps.action), method: 'POST', body: JSON.stringify(corps) });
  // PC mis à jour pendant que l'appli était ouverte : rechargée dès qu'aucune saisie n'est en cours
  const haut = S.pile.length ? S.pile[S.pile.length - 1][0] : null;
  if (r && r.versionPc && S.version && r.versionPc !== S.version && !S.pages.length && [accueil, ecranAgenda, ecranMessagerie, ecranRappelsSms].includes(haut)) location.reload();
  return r;
}
const isoAuj = () => { const d = new Date(); return isoDe(d.getFullYear(), d.getMonth(), d.getDate()); };
const isoPlus = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); const x = new Date(y, m - 1, d + n); return isoDe(x.getFullYear(), x.getMonth(), x.getDate()); };
const STATUTS = { '': 'Prévu', excuse: 'Absent excusé', absent: 'Absent non excusé', annule: 'Annulé' };

async function ecranAgenda(direct = false) {
  if (!A_.date) A_.date = isoAuj();
  if (!A_.jour) entete('Agenda', 'Chargement…', true, true);
  const ecran = $('#ecran');
  if (!A_.jour) ecran.innerHTML = '<div class="centre muted">Chargement de l’agenda…</div>';
  let j;
  try { j = await agApi({ action: 'jour', date: A_.date, praticienId: A_.prat }); } catch (e) { if (direct) return; ecran.innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  if (S.pile[S.pile.length - 1][0] !== ecranAgenda || (j.date && j.date !== A_.date) || (direct && (occupe() || (A_.prat && A_.prat !== j.praticienId)))) return;
  const y0 = scrollY;
  A_.jour = j; A_.prat = j.praticienId; A_.rev = j.rev || '';
  try { localStorage.setItem(AG_PRAT, A_.prat); } catch {}
  const k = j.praticiens.find((t) => t.id === j.praticienId);
  const auj = j.date === j.today, mnt = heureMnt(), prevus = j.rdv.filter((r) => r.type !== 'perso').length;
  entete(j.titre, prevus + ' rendez-vous' + (j.ferie ? ' · férié' : ''), true, true);
  // Journée à l'échelle ; aujourd'hui, les créneaux libres passés ne sont plus proposés
  const libres = j.libres.flatMap(demiHeures).filter((l) => !auj || l.fin > mnt), tous = [...j.rdv, ...(j.annules || [])];
  const lundi = isoPlus(j.date, -((new Date(j.date + 'T12:00').getDay() + 6) % 7));
  const avis = (cl, t) => `<div class="ag-avis ${cl}">${esc(t)}</div>`;
  ecran.innerHTML = `
    <div class="ag-haut">
      <div class="ag-b1" style="--c:${esc(k ? k.couleur : '')}">${avM(j.praticienId, 38)}<select id="jKine" aria-label="Kiné">${j.praticiens.map((t) => `<option value="${esc(t.id)}" ${t.id === j.praticienId ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select>
        ${auj ? '' : '<button id="jAuj">Auj.</button>'}
        <label class="ag-date" aria-label="Aller à une date">${IC.calendrier}<input type="date" id="jDate" value="${esc(j.date)}"></label>
        <button id="jPlus" aria-label="Autres actions">${IC.plus3}</button></div>
      <div class="ag-sem"><button id="jPrec" aria-label="Semaine précédente">‹</button>${[0, 1, 2, 3, 4, 5, 6].map((n) => { const d = isoPlus(lundi, n); return `<button data-jour="${d}" class="${d === j.date ? 'on' : ''} ${d === j.today ? 'auj' : ''}"><small>${'LMMJVSD'[n]}</small>${Number(d.slice(8))}</button>`; }).join('')}<button id="jSuiv" aria-label="Semaine suivante">›</button></div>
    </div>
    ${j.ferie ? avis('', 'Férié : ' + j.ferie) : !j.ouvert ? avis('', 'Cabinet fermé') : ''}
    ${j.absence ? avis(j.absence.remplace ? 'bien' : 'mal', j.absence.texte) : ''}
    ${j.ouvert && !j.plages.length ? avis('', 'Ne travaille pas ce jour-là') : ''}
    ${(j.notesCabinet || []).map((n) => `<button class="ag-avis note" data-note="" data-nid="${esc(n.id)}"><b>Cabinet</b> ${esc(n.texte)}</button>`).join('')}
    ${(j.notesKine || []).map((n) => `<button class="ag-avis note" data-note="${esc(j.praticienId)}" data-nid="${esc(n.id)}"><b>${esc(k ? k.court : '')}</b> ${esc(n.texte)}</button>`).join('')}
    ${tous.length || libres.length ? echelle(tous, libres, k, j, auj ? mnt : '') : `<div id="jListe" class="ag-liste-m"><div class="vide">${j.ouvert ? 'Aucun rendez-vous' : 'Pas de consultation'}</div></div>`}
    <button class="flottant" id="jNouveau" aria-label="Nouveau rendez-vous">＋</button>`;
  $('#jKine').onchange = (e) => { A_.prat = e.target.value; ecranAgenda(); };
  const allerJour = (d) => { A_.date = d; ecranAgenda(); window.scrollTo(0, 0); }, aller2 = (n) => allerJour(isoPlus(A_.date, n));
  $('#jPrec').onclick = () => aller2(-7);
  $('#jSuiv').onclick = () => aller2(7);
  $('#jDate').onchange = (e) => { if (e.target.value) allerJour(e.target.value); };
  $('#jDate').onclick = (e) => { try { e.target.showPicker(); } catch {} };
  $$('[data-jour]').forEach((b) => b.onclick = () => allerJour(b.dataset.jour));
  if ($('#jAuj')) $('#jAuj').onclick = () => { A_.date = isoAuj(); A_.vu = ''; ecranAgenda(); };
  // Rendez-vous touché : sa fiche
  const brancherRdv = (zone, fermer = () => {}) => {
    $$('[data-r]', zone).forEach((b) => b.onclick = () => { fermer(); aller(ecranRdv, b.dataset.r); });
  };
  brancherRdv($('#jListe'));
  // Séance à plus de trois patients : leur liste s'ouvre en bas d'écran, la journée garde son échelle
  $$('[data-groupe]').forEach((b) => b.onclick = () => {
    const l = b.dataset.groupe.split(' ').map((id) => tous.find((r) => r.id === id)).filter(Boolean);
    feuilleMenu(`${l[0].heure} · ${l.length} rendez-vous`, []);
    const f = $('.feuille-fond');
    $('.feuille-tete', f).insertAdjacentHTML('afterend', `<div class="ag-seance">${l.map((r) => carteRdv(r, k, j)).join('')}</div>`);
    brancherRdv(f, () => f.remove());
  });
  $$('[data-libre]').forEach((b) => b.onclick = () => aller(ecranRdvForm, { date: A_.date, heure: b.dataset.libre, praticienId: A_.prat }));
  $('#jNouveau').onclick = () => aller(ecranRdvForm, { date: A_.date, praticienId: A_.prat });
  const noter = async (pour, nid) => {
    const actuel = nid ? ([...(j.notesKine || []), ...(j.notesCabinet || [])].find((n) => n.id === nid) || {}).texte : '';
    const t = prompt((pour ? `Note du jour pour ${k ? k.court : ''}` : 'Note du jour pour tout le cabinet') + (nid ? ' (vide = effacer) :' : ' :'), actuel || '');
    if (t === null || (!nid && !t.trim())) return;
    try { await agApi({ action: 'note', date: A_.date, praticienId: pour, texte: t, ...(nid ? { id: nid } : { nouvelle: true }) }); ecranAgenda(); } catch (e) { toast(e.message, 3500); }
  };
  $$('[data-note]').forEach((b) => b.onclick = () => noter(b.dataset.note, b.dataset.nid));
  $('#jPlus').onclick = () => feuilleMenu(j.titre, [
    ...(crPossible() ? [['Trouver un créneau', () => aller(ecranCreneaux, { praticienId: A_.prat, de: A_.date }), 'jCren']] : []),
    ['Journée en PDF, à partager', () => aller(ecranPdf, j.date, j.praticienId), 'jPdf'],
    ['Note pour ' + (k ? k.court : 'ce kiné'), () => noter(j.praticienId, '')],
    ['Note pour tout le cabinet', () => noter('', '')],
    ['Absence imprévue : annuler les soins', () => { AB_.f = null; aller(ecranAbsence); }, 'jAbsence']]);
  // À l'ouverture de la journée en cours : l'heure actuelle est amenée à l'écran
  if (auj && A_.vu !== j.date + j.praticienId && $('#jMnt')) { const y = $('#jMnt').getBoundingClientRect().top; if (y > innerHeight * .7) window.scrollBy(0, y - innerHeight * .4); }
  A_.vu = j.date + j.praticienId;
  if (direct) window.scrollTo(0, y0);
  enDirect();
  // Balayage gauche / droite : jour suivant / précédent
  let x0 = null;
  const zone = $('#jListe');
  zone.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  zone.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 70) aller2(dx < 0 ? 1 : -1); });
}

// ---------------- Agenda en direct ----------------
// Le PC répond dès que quelque chose change ; la journée affichée se met alors à jour seule, sauf pendant un geste.
const occupe = () => !!$('.feuille-fond') || !!$('#verrou') || S.doigt || ['jKine', 'jDate'].includes((document.activeElement || {}).id);
addEventListener('touchstart', () => { S.doigt = true; }, { passive: true });
for (const ev of ['touchend', 'touchcancel']) addEventListener(ev, () => { setTimeout(() => { S.doigt = false; }, 400); }, { passive: true });
const surAgenda = () => document.visibilityState === 'visible' && S.pile.length > 0 && S.pile[S.pile.length - 1][0] === ecranAgenda;
async function enDirect() {
  if (A_.direct || !A_.rev) return;
  A_.direct = true;
  const pause = (ms) => new Promise((r) => setTimeout(r, ms));
  let echecs = 0;
  try {
    while (surAgenda()) {
      let r;
      try { r = await agApi({ action: 'attendre', rev: A_.rev }); echecs = 0; } catch { if (++echecs > 6) break; await pause(4000 * echecs); continue; }
      if (r.rev === A_.rev) continue;
      for (let i = 0; i < 20 && occupe() && surAgenda(); i++) await pause(1000);
      if (surAgenda()) { document.activeElement && document.activeElement.blur && document.activeElement.blur(); await ecranAgenda(true); }
      await pause(700);
    }
  } finally { A_.direct = false; }
}
document.addEventListener('visibilitychange', () => { if (surAgenda() && A_.rev && !occupe()) ecranAgenda(true).then(enDirect); });

// ---------------- Notifications (changements du jour) ----------------
const PUSH_NON = 'lbk-push-non';
const pushPossible = () => HEB && 'PushManager' in window && 'Notification' in window && 'serviceWorker' in navigator && !!monKine() && pcDepuis('2.14.0');
const pushActif = () => { try { return Notification.permission === 'granted' && !localStorage.getItem(PUSH_NON); } catch { return false; } };
// Clé fournie par le PC, propre à ce téléphone ; l'abonnement est gardé par le PC, pas par GitHub
async function pushAbonner() {
  const reg = await navigator.serviceWorker.ready, { cle } = await agApi({ action: 'pushCle' });
  const b = (x) => btoa(String.fromCharCode(...new Uint8Array(x))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  let abo = await reg.pushManager.getSubscription();
  if (abo && b(abo.options.applicationServerKey) !== cle) { await abo.unsubscribe(); abo = null; }
  if (!abo) abo = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(atob(cle.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)) });
  await agApi({ action: 'pushAbo', abo: abo.toJSON() });
}
function menuPush() {
  const essai = async () => { try { await pushAbonner(); await agApi({ action: 'pushTest' }); toast('Une notification de test arrive.', 3000); } catch (e) { toast('Notifications : ' + e.message, 5000); } };
  if (pushActif()) return feuilleMenu('Notifications : changements du jour', [['Envoyer une notification de test', essai],
    ['Désactiver', async () => { try { localStorage.setItem(PUSH_NON, '1'); await agApi({ action: 'pushAbo', abo: null }); const a = await (await navigator.serviceWorker.ready).pushManager.getSubscription(); if (a) await a.unsubscribe(); } catch {} toast('Notifications désactivées.'); accueil(); }]]);
  if (Notification.permission === 'denied') return alert('Les notifications sont bloquées pour cette application.\n\nRéglages du téléphone › Applications › Les Baux Kinés › Notifications : autorisez-les, puis revenez ici.');
  Notification.requestPermission().then(async (p) => {
    if (p !== 'granted') return toast('Notifications non autorisées.', 3500);
    try { localStorage.removeItem(PUSH_NON); } catch {}
    await essai();
    accueil();
  });
}

// Absence imprévue (maladie…) : période, patients touchés, puis suivi de ceux qui sont prévenus
const AB_ = { f: null };
async function ecranAbsence() {
  entete('Absence imprévue', 'Annuler les soins et prévenir les patients', true, false);
  let d;
  try { d = await agApi({ action: 'absListe' }); } catch (e) { $('#ecran').innerHTML = `<div class="notice err">${esc(/inconnue/.test(e.message) ? 'Mettez à jour l’application du PC (2.4.0 au moins).' : e.message)}</div>`; return; }
  if (S.pile[S.pile.length - 1][0] !== ecranAbsence) return;
  const dep = A_.date && A_.date > d.today ? A_.date : d.today;
  const f = AB_.f || (AB_.f = { prat: A_.prat || '', du: dep, hd: '', au: dep, hf: '', motif: d.motifs[0], bloquer: true, exclus: [], canaux: {}, modele: d.modele });
  const opt = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  $('#ecran').innerHTML = `
    ${d.ops.length ? `<h2>Annulations récentes</h2>${d.ops.map((x) => `<button class="item" data-op="${esc(x.op)}"><span class="bande" style="--c:${esc(x.couleur)}"></span><span class="corps"><span class="l1">${esc(x.titre)}</span>
      <span class="l2">${x.nb} rendez-vous · ${x.appels ? `<b style="color:var(--danger)">${x.appels} à appeler</b>` : x.attente ? x.attente + ' en attente d’envoi' : x.sans ? x.sans + ' non prévenu' + (x.sans > 1 ? 's' : '') : 'tous prévenus'}</span></span></button>`).join('')}<h2>Nouvelle absence</h2>` : ''}
    <label class="small muted" for="abPrat">Kiné absent</label><select class="champ" id="abPrat" data-f="prat">${opt(d.praticiens.map((t) => [t.id, t.nom]), f.prat)}</select>
    <label class="small muted" for="abDu">Du</label><div class="ab-dh"><input class="champ" type="date" id="abDu" data-f="du" min="${d.today}" value="${esc(f.du)}"><select class="champ" data-f="hd" aria-label="À partir de">${opt([['', 'début de journée'], ...d.heures.slice(0, -1).map((h) => [h, 'à partir de ' + h])], f.hd)}</select></div>
    <label class="small muted" for="abAu">Au</label><div class="ab-dh"><input class="champ" type="date" id="abAu" data-f="au" min="${d.today}" value="${esc(f.au)}"><select class="champ" data-f="hf" aria-label="Jusqu’à">${opt([['', 'fin de journée'], ...d.heures.slice(1).map((h) => [h, 'jusqu’à ' + h])], f.hf)}</select></div>
    <label class="small muted" for="abMotif">Motif (jamais indiqué aux patients)</label><select class="champ" id="abMotif" data-f="motif">${opt(d.motifs.map((x) => [x, x]), f.motif)}</select>
    <div class="pied"><button class="btn primary large" id="abSuite">Voir les patients</button></div>`;
  $$('[data-op]').forEach((b) => b.onclick = () => aller(ecranAbsenceSuivi, b.dataset.op));
  $$('[data-f]').forEach((i) => i.onchange = () => {
    f[i.dataset.f] = i.value; f.exclus = []; f.canaux = {};
    if (i.dataset.f === 'du' && f.au < f.du) { f.au = f.du; $('#abAu').value = f.au; }
  });
  $('#abSuite').onclick = () => aller(ecranAbsencePatients);
}
async function ecranAbsencePatients() {
  entete('Patients à prévenir', '', true, false);
  const f = AB_.f, periode = { prat: f.prat, du: f.du, hd: f.hd, au: f.au, hf: f.hf, motif: f.motif, bloquer: f.bloquer };
  let d;
  const charger = async () => {
    try { d = await agApi({ action: 'absPrevoir', periode, exclus: f.exclus, canaux: f.canaux, modele: f.modele }); } catch (e) { toast(e.message, 4000); if (!d) $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return false; }
    return S.pile[S.pile.length - 1][0] === ecranAbsencePatients;
  };
  const actifs = () => d.patients.map((p) => ({ ...p, rdvs: p.rdvs.filter((r) => !f.exclus.includes(r.id)) })).filter((p) => p.rdvs.length);
  const compte = () => {
    const l = actifs(), n = l.reduce((s, p) => s + p.rdvs.length, 0), k = (c) => l.filter((p) => p.canal === c).length;
    $('#abCompte').innerHTML = `<b>${n} rendez-vous, ${l.length} patient${l.length > 1 ? 's' : ''}</b> : ${k('sms')} par SMS, ${k('mail')} par e-mail, ${k('appel')} à appeler${k('aucun') ? `, ${k('aucun')} sans prévenir` : ''}`;
    $('#abAvert').innerHTML = d.avertissements.map((x) => `<div class="notice warn">${esc(x)}</div>`).join('');
    $('#abMsg').hidden = !d.exemple;
    if (d.exemple) $('#abEx').innerHTML = `<div class="muted small">Aperçu pour ${esc(d.exemple.nom)}</div>${esc(d.exemple.texte)}`;
    const b = $('#abOk'); b.textContent = n ? `Annuler ${n} rendez-vous` : 'Noter l’absence'; b.disabled = !n && !f.bloquer;
    return { n, k };
  };
  const maj = async () => { compte(); if (await charger()) compte(); };
  if (!await charger()) return;
  entete('Patients à prévenir', d.titre, true, false);
  $('#ecran').innerHTML = `<p id="abCompte"></p><div id="abAvert"></div>
    ${d.patients.map((p) => `<div class="carte ab-p"><b>${esc(p.nom)}</b><div class="ab-r">${p.rdvs.map((r) => `<label><input type="checkbox" data-r="${esc(r.id)}" ${f.exclus.includes(r.id) ? '' : 'checked'}> ${esc(r.txt)}</label>`).join('')}</div>
      <select class="champ" data-c="${esc(p.id)}" aria-label="Prévenir par">${p.canaux.map(([k, t]) => `<option value="${k}" ${k === p.canal ? 'selected' : ''}>${k === 'appel' || k === 'aucun' ? t : 'Prévenir par ' + esc(t)}</option>`).join('')}</select></div>`).join('') || '<div class="vide">Aucun rendez-vous à venir sur cette période.</div>'}
    <label class="check"><input type="checkbox" id="abBloq" ${f.bloquer ? 'checked' : ''}><span>Noter l’absence au planning (période fermée aux nouveaux rendez-vous)</span></label>
    <div id="abMsg"><h2>Message</h2><textarea id="abMod" rows="5" style="width:100%">${esc(f.modele)}</textarea><div class="carte small" id="abEx" style="margin-top:8px"></div></div>
    <div class="pied"><button class="btn primary large" id="abOk"></button></div>`;
  compte();
  $$('[data-r]').forEach((c) => c.onchange = () => { f.exclus = c.checked ? f.exclus.filter((x) => x !== c.dataset.r) : [...f.exclus, c.dataset.r]; maj(); });
  $$('[data-c]').forEach((s) => s.onchange = () => { f.canaux[s.dataset.c] = s.value; d.patients.find((p) => p.id === s.dataset.c).canal = s.value; maj(); });
  $('#abBloq').onchange = (e) => { f.bloquer = periode.bloquer = e.target.checked; compte(); };
  $('#abMod').onchange = (e) => { f.modele = e.target.value; maj(); };
  $('#abOk').onclick = async () => {
    const { n, k } = compte();
    f.modele = $('#abMod').value;
    if (k('sms') + k('mail') && !f.modele.trim()) return toast('Écrivez le message à envoyer.', 3500);
    if (n && !confirm(`Annuler ${n} rendez-vous (${d.titre}) ?\n\n${k('sms')} patient(s) prévenu(s) par SMS, ${k('mail')} par e-mail, ${k('appel')} à appeler${k('aucun') ? `, ${k('aucun')} sans être prévenu(s)` : ''}.\nLes messages partent aussitôt.`)) return;
    const b = $('#abOk'), l = actifs(); b.disabled = true;
    try {
      const r = await agApi({ action: 'absValider', periode, ids: l.flatMap((p) => p.rdvs.map((x) => x.id)), canaux: Object.fromEntries(l.map((p) => [p.id, p.canal])), modele: f.modele });
      AB_.f = null; S.pile.pop(); S.pile.pop();
      limiteSms(r.limite);
      if (r.rdv) aller(ecranAbsenceSuivi, r.op); else { toast('Absence notée.'); aller(ecranAgenda); S.pile.splice(-2, 1); }
    } catch (e) { toast(e.message, 4500); b.disabled = false; }
  };
}
async function ecranAbsenceSuivi(op) {
  entete('Patients prévenus', '', true, true);
  let d;
  try { d = await agApi({ action: 'absSuivi', op }); } catch (e) { $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  if (S.pile[S.pile.length - 1][0] !== ecranAbsenceSuivi) return;
  if (d.fini) { $('#ecran').innerHTML = '<div class="vide">Les rendez-vous ont été rétablis.</div>'; return; }
  entete('Patients prévenus', d.titre, true, true);
  const ordre = { non: 0, echec: 0, cours: 1, envoye: 2, efface: 3 }, aSms = d.patients.filter((p) => p.sms);
  $('#ecran').innerHTML = `<div class="notice ${d.appels ? 'warn' : ''}">${d.appels ? `<b>${d.appels} patient${d.appels > 1 ? 's' : ''} à appeler.</b> Une fois prévenu, indiquez-le à côté de « Secrétariat ».` : d.attente ? 'Personne à appeler pour l’instant. Les SMS partent par le Tel SMS. S’il n’est pas disponible, envoyez-les depuis ce téléphone.' : 'Tous les patients ont été prévenus.'}</div>
    ${d.patients.sort((a, b) => ordre[a.genre] - ordre[b.genre]).map((p) => `<div class="carte"><b>${esc(p.nom)}</b><div class="small muted">${esc(p.rdvs.join(', '))}</div>
      <div class="small ab-e ${p.genre}">${esc(p.etat)}${p.detail ? ` <span class="muted">${esc(p.detail)}</span>` : ''}</div>
      ${p.sms || p.parMain ? `<div class="actions" style="margin:8px 0 0">${p.sms ? `<button class="btn" data-smsp="${esc(p.id)}">SMS depuis ce téléphone</button>` : `<button class="btn" data-smsnon="${esc(p.id)}">Pas envoyé</button>`}</div>` : ''}
      ${p.appel || p.main ? `<div class="actions" style="margin:8px 0 0;flex-wrap:wrap">${p.appel ? p.tels.map((t) => `<a class="btn" href="tel:${esc(t.replace(/[^\d+]/g, ''))}">📞 ${esc(t)}</a>`).join('') || '<span class="muted small">Pas de téléphone</span>' : ''}${p.main ? `<button class="btn" data-ok="${esc(p.id)}">Pas encore prévenu</button></div>` : `</div><div class="ab-sec"><span>Secrétariat</span><button class="btn" data-ok="${esc(p.id)}" data-moyen="pers">${IC.patient} En personne</button><button class="btn" data-ok="${esc(p.id)}" data-moyen="tel">${IC.tel} Téléphone</button></div>`}` : ''}</div>`).join('')}
    <button class="btn large" id="abRet">Rétablir les rendez-vous</button>
    ${aSms.length ? `<p class="muted small">Depuis ce téléphone : chaque appui ouvre vos SMS avec le message prêt. Appuyez sur « Envoyer », puis revenez ici pour le suivant.</p><div class="pied"><button class="btn primary large" id="abSms">SMS depuis ce téléphone (${aSms.length} restant${aSms.length > 1 ? 's' : ''})</button></div>` : ''}`;
  const envoyerSms = async (p, b) => {
    b.disabled = true;
    let r;
    try { r = await agApi({ action: 'absSms', op, patientId: p.id }); } catch (e) { toast(e.message, 4000); ecranAbsenceSuivi(op); return; }
    location.href = `sms:${r.tel}${/iPhone|iPad|iPod/.test(navigator.userAgent) ? '&' : '?'}body=${encodeURIComponent(r.texte)}`;
    setTimeout(() => { if (S.pile[S.pile.length - 1][0] === ecranAbsenceSuivi) ecranAbsenceSuivi(op); }, 1500);
  };
  if ($('#abSms')) $('#abSms').onclick = (e) => envoyerSms(aSms[0], e.currentTarget);
  $$('[data-smsp]').forEach((b) => b.onclick = () => envoyerSms(d.patients.find((p) => p.id === b.dataset.smsp), b));
  $$('[data-smsnon]').forEach((b) => b.onclick = async () => { b.disabled = true; try { await agApi({ action: 'absSms', op, patientId: b.dataset.smsnon, oui: false }); toast('SMS remis à envoyer.'); } catch (e) { toast(e.message, 4000); } ecranAbsenceSuivi(op); });
  $$('[data-ok]').forEach((b) => b.onclick = async () => { b.disabled = true; try { await agApi({ action: 'absPrevenu', op, patientId: b.dataset.ok, oui: !!b.dataset.moyen, moyen: b.dataset.moyen || '' }); const y = scrollY; await ecranAbsenceSuivi(op); scrollTo(0, y); } catch (e) { toast(e.message, 4000); b.disabled = false; } });
  $('#abRet').onclick = async () => {
    if (!confirm('Rétablir les rendez-vous à venir ?\n\nL’absence est retirée, et les messages pas encore partis ne partiront pas.')) return;
    const n = d.patients.filter((p) => p.genre === 'envoye' && !p.main).length;
    const prevenir = n > 0 && confirm(`${n} patient(s) ont déjà reçu l’annulation.\n\nOK : leur écrire que c’est maintenu.\nAnnuler : rétablir sans leur écrire.`);
    try { const r = await agApi({ action: 'absRetablir', op, prevenir }); if (r.bilan.length > 1) alert(r.bilan.join('\n\n')); else toast(r.bilan[0], 3500); retour(); } catch (e) { toast(e.message, 4500); }
  };
}

// ---------------- Journée à l'échelle ----------------
const enMin = (h) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5)), enHeure = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
const finRdv = (r) => enMin(r.heure) + Math.max(5, Number(r.duree) || 0);
// Rendez-vous qui se chevauchent, de proche en proche
function grouperRdv(l) {
  const out = [];
  let fin = -1;
  for (const r of [...l].sort((a, b) => a.heure.localeCompare(b.heure))) { if (out.length && enMin(r.heure) < fin) out[out.length - 1].push(r); else out.push([r]); fin = Math.max(fin, finRdv(r)); }
  return out;
}
// Temps libre par demi-heure ; un reste plus court garde sa place à l'échelle, sans texte
function demiHeures(l) {
  if (l.places) return [l];
  const out = [], b = enMin(l.fin);
  for (let t = enMin(l.debut); t < b; t += 30) out.push({ debut: enHeure(t), fin: enHeure(Math.min(b, t + 30)), court: b - t < 30 });
  return out;
}
// Journée à l'échelle : la hauteur dépend seulement de la durée, vides compris (30 minutes = 42 px)
const AG_PXM = 1.4, AG_GOUT = 50, AG_BANDE = 46;
function echelle(rdv, libres, k, j, mnt) {
  const L = libres.map((l) => ({ ...l, a: enMin(l.debut), b: enMin(l.fin) }));
  const d0 = Math.min(...rdv.map((r) => enMin(r.heure)), ...L.map((l) => l.a)), d1 = Math.max(...rdv.map(finRdv), ...L.map((l) => l.b));
  const place = (a, b, plus = '') => `top:${(a - d0) * AG_PXM}px;height:${(b - a) * AG_PXM}px;${plus}`;
  const croise = (x, y) => x.a < y.b && y.a < x.b;
  const html = [], cases = [];
  for (const l of grouperRdv(rdv)) {
    const c = colonnes(l), n = Math.max(...c.map((x) => x.col)) + 1;
    cases.push(...c);
    // Place encore libre pendant ces rendez-vous : bande « ＋ » à droite
    const bande = L.some((z) => c.some((x) => croise(x, z))) ? AG_BANDE : 0, col = n > 1 || c.some((x) => x.l.length > 1), g = col ? AG_GOUT : 0;
    // Heures à gauche : le début du groupe, puis les heures et demies ; aux quarts, le décalage suffit
    if (col) for (const t of new Set(c.map((x) => x.a))) if (t === c[0].a || t % 30 === 0) html.push(`<span class="ag-hg" style="top:${(t - d0) * AG_PXM}px">${enHeure(t)}</span>`);
    for (const x of c) {
      let large = 1; while (x.col + large < n && !c.some((y) => y.col === x.col + large && croise(x, y))) large++;
      const bout = x.col + large === n && !L.some((z) => croise(x, z)) ? bande : 0, w = `(100% - ${g + bande}px) / ${n}`;
      const st = place(x.a, x.b, `left:calc(${g}px + ${w} * ${x.col});width:calc(${w} * ${large} + ${bout}px);`), h = (x.b - x.a) * AG_PXM, cl = h < 20 ? 'bas mini' : h < 34 ? 'bas' : '';
      html.push(x.l.length > 1 ? carteSeance(x.l, k, st, cl) : carteRdv(x.l[0], k, j, { st, col, cl }));
    }
  }
  for (const l of L) {
    const cote = cases.some((x) => croise(x, l)), pl = l.places ? `${l.places} place${l.places > 1 ? 's' : ''}` : '';
    const dedans = cote ? `<span class="pl">＋</span>${pl ? `<small>${l.places} pl.</small>` : ''}` : l.court ? '' : `<span class="h">${esc(l.debut)}</span><span class="n">Libre</span><span class="pl">${pl} ＋</span>`;
    html.push(`<button class="ag-l libre ${cote ? 'cote' : l.court ? 'court' : ''}" style="${place(l.a, l.b, cote ? `right:0;width:${AG_BANDE}px;` : 'left:0;width:100%;')}" data-libre="${esc(l.debut)}" aria-label="Libre à ${esc(l.debut)}${pl ? ', ' + pl : ''}">${dedans}</button>`);
  }
  const m = mnt ? enMin(mnt) : -1;
  if (m >= d0 && m <= d1) html.push(`<div class="ag-mnt" id="jMnt" style="top:${(m - d0) * AG_PXM}px"><span>${mnt}</span></div>`);
  return `<div id="jListe" class="ag-liste-m echelle" style="height:${(d1 - d0) * AG_PXM}px">${html.join('')}</div>`;
}
// Une colonne par rendez-vous en même temps ; au-delà de trois, une seule case par heure de début
function colonnes(l) {
  const placer = (c) => {
    c.sort((x, y) => x.a - y.a || (x.l[0].statut === 'annule') - (y.l[0].statut === 'annule') || y.b - x.b);
    c.forEach((x, i) => { const pris = new Set(c.slice(0, i).filter((y) => y.b > x.a).map((y) => y.col)); x.col = 0; while (pris.has(x.col)) x.col++; });
    return c;
  };
  const c = placer(l.map((r) => ({ l: [r], a: enMin(r.heure), b: finRdv(r) })));
  if (Math.max(...c.map((x) => x.col)) < 3) return c;
  const g = new Map();
  for (const r of l) { const cle = r.heure + (r.statut === 'annule' ? 'a' : ''); if (!g.has(cle)) g.set(cle, []); g.get(cle).push(r); }
  return placer([...g.values()].map((x) => ({ l: x, a: enMin(x[0].heure), b: Math.max(...x.map(finRdv)) })));
}
const nomEtroit = (r) => (r.type === 'perso' ? r.libelle || 'Personnel' : r.patient ? r.patient.court || r.patient.nom : 'Patient supprimé');
function carteSeance(l, k, st, cl) {
  const m = [...new Set(l.flatMap((r) => r.materiels || []))];
  return `<button class="ag-l col seance ${cl}" style="--c:${esc(k ? k.couleur : '')};${st}" data-groupe="${esc(l.map((r) => r.id).join(' '))}"><b>${l[0].statut === 'annule' ? 'Annulés' : esc(m[0] || 'En même temps')} · ${l.length}</b><small>${l.map((r) => esc((r.patient && r.patient.famille) || nomEtroit(r))).join(', ')}</small></button>`;
}

// Une ligne par rendez-vous : heure, nom, matériel, état. Jamais le motif.
const ETATS_COURTS = { excuse: 'Excusé', absent: 'Absent', annule: 'Annulé' };
// pos : place dans la journée à l'échelle (st : position, col : colonne étroite, cl : case basse) ; sans pos, ligne simple
function carteRdv(r, k, j, pos = {}) {
  const st = `style="--c:${esc(k ? k.couleur : '')};${pos.st || ''}"`, cl = `${pos.col ? 'col' : ''} ${pos.cl || ''}`, perso = r.type === 'perso';
  const p = r.patient || {};
  const du = j && r.duree !== j.reglages.duree ? r.duree + '′' : '';
  if (pos.col) {
    const info = [perso ? '' : ETATS_COURTS[r.statut], (r.materiels || [])[0], du].filter(Boolean).map(esc).join(' · ');
    return `<div class="ag-l ${perso ? 'perso' : 'st-' + (ETATS_COURTS[r.statut] ? r.statut : 'prevu')} ${cl}" ${st}><button class="corps" data-r="${esc(r.id)}" aria-label="${esc(r.heure + ' ' + nomEtroit(r))}"><b class="n">${esc(nomEtroit(r))}</b>${info || r.domicile ? `<small>${r.domicile ? IC.maison : ''}${info}</small>` : ''}</button></div>`;
  }
  if (perso) return `<div class="ag-l perso ${cl}" ${st}><button class="corps" data-r="${esc(r.id)}"><span class="h">${esc(r.heure)}</span><span class="n">${esc(r.libelle || 'Personnel')}</span><span class="du">→ ${esc(r.fin)}</span></button></div>`;
  return `<div class="ag-l st-${ETATS_COURTS[r.statut] ? r.statut : 'prevu'} ${cl}" ${st}><button class="corps" data-r="${esc(r.id)}"><span class="h">${esc(r.heure)}</span><span class="n">${esc(p.nom || 'Patient supprimé')}</span>${r.domicile ? IC.maison : ''}${du ? `<span class="du">${esc(du)}</span>` : ''}${r.materiels.map((m) => `<span class="mt">${esc(m)}</span>`).join('')}${ETATS_COURTS[r.statut] ? `<span class="et" title="${esc(r.prevenu || '')}">${ETATS_COURTS[r.statut]}${/reçu|envoyé|prévenu/i.test(r.prevenu || '') && !/non|pas|appeler/i.test(r.prevenu) ? IC.smsok : ''}</span>` : ''}</button></div>`;
}

// ---------------- Une journée en PDF, à partager (WhatsApp, e-mail…) ----------------
// PDF écrit par le téléphone à partir de la journée reçue du PC : A4, Helvetica, texte seul. Jamais le motif.
const PDF_W = { ' ': 278, '!': 278, '"': 355, '%': 889, '&': 667, "'": 191, '(': 333, ')': 333, '*': 389, '+': 584, ',': 278, '-': 333, '.': 278, '/': 278, ':': 278, ';': 278, '@': 1015, '’': 222, '…': 1000, '·': 278,
  A: 667, B: 667, C: 722, D: 722, E: 667, F: 611, G: 778, H: 722, I: 278, J: 500, K: 667, L: 556, M: 833, N: 722, O: 778, P: 667, Q: 778, R: 722, S: 667, T: 611, U: 722, V: 667, W: 944, X: 667, Y: 667, Z: 611,
  c: 500, f: 278, i: 222, j: 222, k: 500, l: 222, m: 833, r: 333, s: 500, t: 278, v: 500, w: 722, x: 500, y: 500, z: 500 };
const PDF_SPE = { '€': 128, '‚': 130, '…': 133, 'Œ': 140, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, 'œ': 156, 'Ÿ': 159 };
const sansAccent = (c) => c.normalize('NFD').charAt(0);
const pdfLargeur = (t, taille, gras) => [...t].reduce((s, c) => s + (PDF_W[c] || PDF_W[sansAccent(c)] || 556), 0) * taille / 1000 * (gras ? 1.08 : 1);
function pdfTexte(t) {
  return [...String(t).replace(/[\u00a0\u202f\u2009]/g, ' ').normalize('NFC')].map((c) => {
    const n = c.codePointAt(0), o = PDF_SPE[c] || (n < 127 || (n > 160 && n < 256) ? n : sansAccent(c).charCodeAt(0));
    return o < 32 ? ' ' : o > 255 || (o > 126 && o < 161 && !PDF_SPE[c]) ? '?' : o === 40 || o === 41 || o === 92 ? '\\' + String.fromCharCode(o) : String.fromCharCode(o);
  }).join('');
}
function pdfLignes(t, large, taille, gras) {
  const out = [];
  let l = '';
  for (let m of String(t).split(/\s+/).filter(Boolean)) {
    if (l && pdfLargeur(l + ' ' + m, taille, gras) <= large) { l += ' ' + m; continue; }
    if (l) out.push(l);
    while (m.length > 1 && pdfLargeur(m, taille, gras) > large) { let n = m.length - 1; while (n > 1 && pdfLargeur(m.slice(0, n), taille, gras) > large) n--; out.push(m.slice(0, n)); m = m.slice(n); }
    l = m;
  }
  if (l) out.push(l);
  return out;
}
// pages : [contenu PDF] → Blob
function pdfFichier(pages, titre) {
  const obj = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [' + pages.map((_, i) => 6 + 2 * i + ' 0 R').join(' ') + '] /Count ' + pages.length + ' >>',
    ...['Helvetica', 'Helvetica-Bold'].map((f) => '<< /Type /Font /Subtype /Type1 /BaseFont /' + f + ' /Encoding /WinAnsiEncoding >>'), '<< /Title (' + pdfTexte(titre) + ') >>'];
  pages.forEach((c, i) => obj.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ' + (7 + 2 * i) + ' 0 R >>', '<< /Length ' + c.length + ' >>\nstream\n' + c + '\nendstream'));
  let s = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
  const pos = obj.map((o, i) => { const p = s.length; s += i + 1 + ' 0 obj\n' + o + '\nendobj\n'; return p; }), x = s.length;
  s += 'xref\n0 ' + (obj.length + 1) + '\n0000000000 65535 f \n' + pos.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size ' + (obj.length + 1) + ' /Root 1 0 R /Info 5 0 R >>\nstartxref\n' + x + '\n%%EOF';
  return new Blob([Uint8Array.from(s, (c) => c.charCodeAt(0))], { type: 'application/pdf' });
}
const nomComplet = (j) => { const k = j.praticiens.find((t) => t.id === j.praticienId) || {}; return k.complet || k.nom || ''; };
const venus = (j) => j.rdv.filter((r) => r.type !== 'perso' && r.statut !== 'excuse' && r.statut !== 'absent');
function pdfJournee(j, notes) {
  const G = 40, D = 555, X = [G, 118, 322, 420], pages = [], kine = nomComplet(j);
  let c = '', y = 0;
  const ecrire = (t, x, yy, taille = 10.5, gras = false, gris = 0) => { c += 'BT /F' + (gras ? 2 : 1) + ' ' + taille + ' Tf ' + gris + ' g ' + x.toFixed(1) + ' ' + yy.toFixed(1) + ' Td (' + pdfTexte(t) + ') Tj ET\n'; };
  const trait = (yy, ep, gris) => { c += ep + ' w ' + gris + ' G ' + G + ' ' + yy.toFixed(1) + ' m ' + D + ' ' + yy.toFixed(1) + ' l S\n'; };
  const page = () => {
    if (c) pages.push(c);
    c = ''; y = 790;
    ecrire(j.titre, G, y, 17, true); ecrire(kine, G, y - 20, 12.5, true, 0.25);
    const n = venus(j).length, d = n + ' rendez-vous';
    ecrire(d, D - pdfLargeur(d, 11), y - 20, 11, false, 0.25);
    y -= 30; trait(y, 1.2, 0.2); y -= 6;
  };
  const place = (h) => { if (y - h < 50) page(); };
  page();
  const avis = [j.ferie ? 'Férié : ' + j.ferie : '', j.absence ? j.absence.texte : '', ...(notes ? [...(j.notesCabinet || []), ...(j.notesKine || [])].map((n) => n.texte) : [])].filter(Boolean);
  for (const a of avis) for (const l of pdfLignes(a, D - G, 10.5)) { place(15); ecrire(l, G, y - 11); y -= 15; }
  if (avis.length) { y -= 4; trait(y, 0.6, 0.6); }
  if (!j.rdv.length) ecrire('Aucun rendez-vous', G, y - 20, 11, false, 0.3);
  for (const r of j.rdv) {
    const p = r.patient || {}, perso = r.type === 'perso', hors = r.statut === 'excuse' || r.statut === 'absent', gris = hors ? 0.5 : 0;
    const nom = pdfLignes(perso ? r.libelle || 'Personnel' : (p.nom || 'Patient supprimé') + (hors ? ' (' + ETATS_COURTS[r.statut].toLowerCase() + ')' : ''), X[2] - X[1] - 8, 11, !perso);
    const tel = perso ? [] : [p.tel, p.tel2].filter(Boolean), info = pdfLignes([r.domicile ? 'À domicile' : '', ...(r.materiels || [])].filter(Boolean).join(' · '), D - X[3], 10);
    const note = notes && r.note ? pdfLignes(r.note, D - X[1], 9.5) : [], n = Math.max(nom.length, tel.length, info.length, 1), h = n * 14 + note.length * 12 + 8;
    place(h);
    ecrire(r.heure + ' – ' + r.fin, X[0], y - 14, 11, true, gris);
    nom.forEach((t, i) => ecrire(t, X[1], y - 14 - 14 * i, 11, !perso, gris));
    tel.forEach((t, i) => ecrire(t, X[2], y - 14 - 14 * i, 10.5, false, gris));
    info.forEach((t, i) => ecrire(t, X[3], y - 14 - 14 * i, 10, false, gris));
    note.forEach((t, i) => ecrire(t, X[1], y - 13 - 14 * n - 12 * i, 9.5, false, 0.3));
    y -= h; trait(y, 0.4, 0.75);
  }
  pages.push(c);
  return pdfFichier(pages.map((x, i) => { c = ''; const t = i + 1 + ' / ' + pages.length; if (pages.length > 1) ecrire(t, D - pdfLargeur(t, 9), 28, 9, false, 0.4); return x + c; }), j.titre + ', ' + kine);
}
// La journée est chargée avant le geste : le partage s'ouvre dès l'appui (le téléphone le refuse après une attente)
async function ecranPdf(date, prat, notes = false) {
  entete('Journée en PDF', '', true, false);
  $('#ecran').innerHTML = '<div class="centre muted">Chargement…</div>';
  let j;
  try { j = await agApi({ action: 'jour', date, praticienId: prat }); } catch (e) { if (S.pile[S.pile.length - 1][0] === ecranPdf) $('#ecran').innerHTML = '<div class="notice err">' + esc(e.message) + '</div>'; return; }
  const haut = S.pile[S.pile.length - 1];
  if (haut[0] !== ecranPdf) return;
  haut[1] = [j.date, j.praticienId, notes];
  const l = venus(j), n = l.length;
  $('#ecran').innerHTML = '<div class="carte pdf-j"><label>Jour<input class="champ" type="date" id="pdfDate" value="' + esc(j.date) + '"></label><label>Kiné<select class="champ" id="pdfKine">' + j.praticiens.map((t) => '<option value="' + esc(t.id) + '"' + (t.id === j.praticienId ? ' selected' : '') + '>' + esc(t.nom) + '</option>').join('') + '</select></label>'
    + '<label class="pdf-n"><input type="checkbox" id="pdfNotes"' + (notes ? ' checked' : '') + '> Avec les notes</label></div>'
    + '<div class="carte"><b>' + esc(j.titre) + '</b><div>' + (n ? n + ' rendez-vous, de ' + esc(l[0].heure) + ' à ' + esc(l.map((r) => r.fin).sort().pop()) : 'Aucun rendez-vous') + '</div></div>'
    + '<div class="actions"><button class="btn primary large" id="pdfPartager">Partager…</button><button class="btn large" id="pdfGarder">Enregistrer</button></div>';
  const changer = () => { if ($('#pdfDate').value) ecranPdf($('#pdfDate').value, $('#pdfKine').value, $('#pdfNotes').checked); };
  for (const id of ['#pdfDate', '#pdfKine', '#pdfNotes']) $(id).onchange = changer;
  const f = new File([pdfJournee(j, notes)], ('Planning ' + j.date + ' ' + nomComplet(j)).replace(/[\\/:*?"<>|]/g, ' ').trim() + '.pdf', { type: 'application/pdf' });
  if (!(navigator.canShare && navigator.canShare({ files: [f] }))) { $('#pdfPartager').remove(); $('#pdfGarder').classList.add('primary'); }
  else $('#pdfPartager').onclick = async () => { try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') toast('Partage impossible : utilisez « Enregistrer ».', 3500); } };
  $('#pdfGarder').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); };
}

async function ecranRdv(id) {
  entete('Rendez-vous', '', true, false);
  let d;
  try { d = await agApi({ action: 'rdv', id }); } catch (e) { $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  if (S.pile[S.pile.length - 1][0] !== ecranRdv) return; // retour pendant le chargement
  const r = d.rdv, p = r.patient, k = d.praticiens.find((t) => t.id === r.praticienId);
  const [y, m, j] = r.date.split('-').map(Number);
  const quand = capitale(`${JOURS_FR[new Date(y, m - 1, j).getDay()]} ${j} ${MOIS_FR[m - 1]}`);
  entete(r.type === 'perso' ? r.libelle || 'Personnel' : p ? p.nom : 'Rendez-vous', p && p.naissance ? `Né(e) le ${p.naissance} (${p.age})` : '', true, false);
  const tel = (t) => `<button class="btn" data-telm="${esc(t)}">${IC.tel} ${esc(t)}</button>`;
  $('#ecran').innerHTML = `
    <div class="carte">
      <div class="fr-q">${esc(quand)}<b>${esc(r.heure)} – ${esc(r.fin)}</b></div>
      <div class="small">${esc(k ? k.nom : '')}${r.materiels.map((x) => ` <span class="mt">${esc(x)}</span>`).join('')}${ETATS_COURTS[r.statut] ? ` <span class="tag postop">${esc(r.statutTexte || STATUTS[r.statut])}</span>` : ''}${r.prevenu ? ' ' + esc(r.prevenu) : ''}</div>
      ${r.note ? `<div class="small" style="margin-top:4px">${esc(r.note)}</div>` : ''}
      ${p && p.note ? `<div class="ag-avis" style="margin:6px 0 0">${esc(p.note)}</div>` : ''}
      ${r.creePar ? `<div class="muted small">Pris par ${esc(r.creePar)}</div>` : ''}
    </div>
    ${p ? `<div class="actions fr-tel">${[p.tel, p.tel2].filter(Boolean).map(tel).join('')}<button class="btn" id="rFiche">${IC.patient} Fiche</button></div>` : r.type === 'perso' ? '' : '<p class="muted">Patient supprimé.</p>'}
    ${r.type === 'perso' || r.statut === 'annule' ? '' : `<div class="seg-m" id="stats">${[['excuse', 'Excusé'], ['absent', 'Absent']].map(([s, t]) => `<button data-st="${s}" aria-pressed="${r.statut === s}" class="${r.statut === s ? 'on' : ''}">${t}</button>`).join('')}</div>`}
    <div class="actions"><button class="btn primary" id="rModif">Modifier / déplacer</button></div>
    ${p ? `<div class="actions"><button class="btn" id="rListe">${IC.sms} Envoyer ses rendez-vous</button></div>` : ''}
    ${r.statut === 'annule' ? '<div class="actions"><button class="btn" id="rRetablir">Rétablir le rendez-vous</button></div>' : r.type === 'perso' ? '<div class="actions"><button class="btn rouge" data-annule="patient">Annuler</button></div>' : '<h2>Annuler</h2><div class="actions"><button class="btn rouge" data-annule="patient">Par le patient</button><button class="btn rouge" data-annule="cabinet">Par le cabinet</button></div>'}
    ${d.prochains.length ? `<h2>Prochains rendez-vous</h2><div class="carte small">${d.prochains.map(esc).join('<br>')}</div>` : ''}`;
  const statut = async (st, par = '', plus = {}) => {
    try { const x = await agApi({ action: 'statut', id, statut: st, par, ...plus }); toast(st !== 'annule' ? 'Enregistré' : { sms: 'Annulé, SMS en cours d’envoi', mail: 'Annulé, e-mail en cours d’envoi', appel: 'Annulé : patient à appeler', aucun: 'Annulé, patient non prévenu' }[x.canal] || 'Rendez-vous annulé', x.canal ? 3000 : 1500); retour(); } catch (e) { toast(e.message, 3500); }
  };
  $$('#stats [data-st]').forEach((b) => b.onclick = () => statut(r.statut === b.dataset.st ? '' : b.dataset.st));
  $('#rModif').onclick = () => aller(ecranRdvForm, { ...r, patientId: p ? p.id : '', patientNom: p ? p.nom : '' });
  $$('[data-annule]').forEach((b) => b.onclick = () => {
    const cab = b.dataset.annule === 'cabinet';
    if (pcDepuis('2.14.0') && r.type !== 'perso') {
      if (cab) return feuilleMenu('Annuler ce rendez-vous', [['Annuler et prévenir le patient', () => statut('annule', 'cabinet')], ['Annuler sans prévenir', () => statut('annule', 'cabinet', { sansPrevenir: true })]]);
      const motif = prompt('Annuler ce rendez-vous ?\n\nMotif (facultatif) :', '');
      if (motif !== null) statut('annule', 'patient', { motif });
      return;
    }
    if (confirm(cab ? 'Annuler ce rendez-vous et prévenir le patient (SMS ou e-mail) ?' : 'Annuler ce rendez-vous ?')) statut('annule', b.dataset.annule);
  });
  if ($('#rRetablir')) $('#rRetablir').onclick = () => statut('');
  if ($('#rListe')) $('#rListe').onclick = () => aller(ecranEnvoiListe, p.id, p.nom);
  if ($('#rFiche')) $('#rFiche').onclick = () => aller(ecranPatient, p.id);
  $$('[data-telm]').forEach((b) => b.onclick = () => feuilleTel(p.id, p.nom, b.dataset.telm));
}

// ---------------- Numéro d'un patient : appeler, SMS de rappel, SMS à compléter ----------------
const estPortable = (t) => /^0[67]\d{8}$/.test(String(t || '').replace(/[^\d+]/g, '').replace(/^\+33/, '0'));
function feuilleTel(patientId, nom, num) {
  const mob = estPortable(num);
  $$('.feuille-fond').forEach((x) => x.remove());
  const f = document.createElement('div');
  f.className = 'feuille-fond';
  f.innerHTML = `<div class="feuille"><div class="feuille-tete"><b>${esc(nom)}</b><br><span class="muted">${esc(num)}</span></div>
    <a class="btn large primary" data-ft="appel" href="tel:${esc(String(num).replace(/[^\d+]/g, ''))}">📞 Appeler</a>
    <button class="btn large" data-ft="rappel" ${mob ? '' : 'disabled'}>💬 SMS : rappel des prochains rendez-vous</button>
    <button class="btn large" data-ft="libre" ${mob ? '' : 'disabled'}>✏️ SMS à compléter</button>
    ${mob ? '' : '<p class="muted small" style="margin:0">Numéro fixe : pas de SMS.</p>'}
    <button class="btn large" data-ft="x">Fermer</button></div>`;
  document.body.appendChild(f);
  const fermer = () => f.remove();
  f.onclick = (e) => {
    if (e.target === f) return fermer();
    const b = e.target.closest('[data-ft]');
    if (!b || b.disabled) return;
    const k = b.dataset.ft;
    if (k === 'appel') { setTimeout(fermer, 300); return; }
    fermer();
    if (k === 'rappel') aller(ecranEnvoiListe, patientId, nom, num);
    else if (k === 'libre') aller(ecranSmsLibre, patientId, nom, num);
  };
}

// SMS à compléter : « Bonjour Mme NOM, … » + signature du cabinet (jamais de surnom)
async function ecranSmsLibre(patientId, nom, num) {
  entete('SMS à compléter', nom, true, false);
  let d;
  try { d = await agApi({ action: 'listeTexte', patientId }); } catch (e) { $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  const tel = estPortable(num) ? String(num).replace(/[^\d+]/g, '') : d.tel;
  if (!tel) { $('#ecran').innerHTML = '<div class="vide">Pas de numéro de portable.</div>'; return; }
  const modele = d.libre || '';
  $('#ecran').innerHTML = `<p class="muted small">Au ${esc(num || tel)}. Complétez le message :</p>
    <textarea id="slTxt" rows="8" style="width:100%"></textarea><p class="muted small" id="slNb"></p>
    <a class="btn large primary" id="slMoi" href="#">Envoyer depuis mon téléphone</a>
    <button class="btn large" id="slCab">Par le Tel SMS</button>`;
  const ta = $('#slTxt');
  ta.value = modele;
  const pos = modele.indexOf('\n\n') + 2;
  setTimeout(() => { ta.focus(); try { ta.setSelectionRange(pos, pos); } catch {} }, 50);
  const nb = () => { const n = ta.value.length; $('#slNb').textContent = `${n} caractères${n > 160 ? ', ' + Math.ceil(n / 153) + ' SMS' : ''}`; };
  ta.oninput = nb; nb();
  const complete = () => { if (ta.value.replace(/\s+/g, ' ').trim() === modele.replace(/\s+/g, ' ').trim()) { toast('Complétez le message avant de l’envoyer.', 3000); return false; } return true; };
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  $('#slMoi').onclick = (e) => { e.preventDefault(); if (complete()) location.href = `sms:${tel}${ios ? '&' : '?'}body=${encodeURIComponent(ta.value)}`; };
  $('#slCab').onclick = async () => {
    if (!complete()) return;
    const b = $('#slCab'); b.disabled = true;
    try { const r = await agApi({ action: 'listeEnvoyer', patientId, canal: 'cabinetSms', texte: ta.value, tel }); toast(r.message, 3500); retour(); limiteSms(r.limite); }
    catch (e) { toast(e.message, 4000); b.disabled = false; }
  };
}

// ---------------- Patients ----------------
async function ecranPatients() {
  entete('Patients', '', true, false);
  $('#ecran').innerHTML = `<input class="recherche" id="ptCherche" type="search" placeholder="Nom, prénom ou téléphone" autocomplete="off" value="${esc(S.ptRecherche || '')}">
    <p class="muted small" id="ptInfo"></p><div id="ptListe"></div>`;
  let t = null;
  const charger = async () => {
    const q = $('#ptCherche').value;
    S.ptRecherche = q;
    let res;
    try { res = await agApi({ action: 'patients', q, liste: true }); } catch (e) { $('#ptListe').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
    if (!$('#ptListe')) return;
    $('#ptInfo').textContent = q.trim() ? `${res.patients.length} trouvé${res.patients.length > 1 ? 's' : ''}` : `${res.total || 0} patients`;
    $('#ptListe').innerHTML = res.patients.map((p) => `<button class="item" data-p="${esc(p.id)}"><span class="corps" style="padding-left:14px"><span class="l1">${esc(p.nom)}${p.domicile ? ' 🏠' : ''}</span>
      <span class="l2">${[p.naissance, p.tel].filter(Boolean).map(esc).join(' · ')}${p.prochain ? ' · <b>' + esc(p.prochain) + '</b>' : p.inactif ? ' · inactif' : ''}</span></span></button>`).join('') || '<div class="vide">Aucun patient trouvé.</div>';
    $$('#ptListe [data-p]').forEach((b) => b.onclick = () => aller(ecranPatient, b.dataset.p));
  };
  $('#ptCherche').oninput = () => { clearTimeout(t); t = setTimeout(charger, 250); };
  await charger();
}

async function ecranPatient(id) {
  entete('Patient', '', true, true);
  let d;
  try { d = await agApi({ action: 'patient', id }); } catch (e) { $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  if (S.pile[S.pile.length - 1][0] !== ecranPatient) return;
  const p = d.patient;
  entete(p.nom, p.naissance ? `né(e) le ${p.naissance} (${p.age})` : '', true, true);
  const tels = [p.tel, p.tel2].filter(Boolean);
  $('#ecran').innerHTML = `
    <div class="carte">
      <div class="actions" style="flex-wrap:wrap">${tels.map((t) => `<button class="btn" data-telm="${esc(t)}">${IC.tel} ${esc(t)}</button>`).join('') || '<span class="muted small">Pas de téléphone</span>'}</div>
      ${p.adresse ? `<a class="btn" style="margin-top:8px" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.adresse)}" target="_blank" rel="noopener">📍 ${esc(p.adresse)}</a>` : ''}
      ${p.email ? `<div class="muted small" style="margin-top:6px">✉️ ${esc(p.email)}</div>` : ''}
      ${p.kine ? `<div class="muted small" style="margin-top:6px">Kiné habituel : ${esc(p.kine)}</div>` : ''}
      ${d.fiche ? '<button class="btn" id="pModif" style="margin-top:8px">Modifier la fiche</button>' : ''}
      ${p.note && !p.notes ? `<div class="notice warn" style="margin:8px 0 0">${esc(p.note)}</div>` : ''}
    </div>
    ${p.notes ? `<h2>Notes${p.notes.length ? ` (${p.notes.length})` : ''}</h2>${p.notes.map((n) => `<button class="carte note-p" data-n="${esc(n.id)}"><span>${esc(n.texte)}</span>${n.dit ? `<small>${esc(n.dit)}</small>` : ''}</button>`).join('')}<button class="btn large" id="pNote">Ajouter une note</button>` : ''}
    ${d.domiciles.length ? `<h2>Soins à domicile</h2>${d.domiciles.map((x) => `<div class="carte small"><b>🏠 ${esc(x.motif || 'Soins à domicile')}</b><br>
      ${x.debut ? 'Début ' + esc(x.debut) + ' · ' : ''}${x.frequence} j/sem. · ${x.termine ? 'terminés le ' + esc(x.termine) : x.aPourvoir ? '<b style="color:var(--danger)">à pourvoir</b>' : 'en cours'}
      ${x.adresse ? `<br><span class="muted">${esc(x.adresse)}</span>` : ''}</div>`).join('')}` : ''}
    ${boutonCreneau('pCren')}
    <h2>Rendez-vous à venir (${d.rdv.length})</h2>
    ${d.rdv.length ? `<div class="ag-liste-m">${d.rdv.map((r) => `<div class="ag-l" style="--c:${esc(r.couleur)}"><button class="corps" data-r="${esc(r.id)}"><span class="n">${esc(r.quand)}</span><span class="du">${esc(r.kine)}</span></button></div>`).join('')}</div>` : '<div class="vide">Aucun rendez-vous à venir.</div>'}
    ${d.rdv.length ? '<button class="btn large" id="pEnvoi">Envoyer ses rendez-vous au patient</button>' : ''}`;
  $$('[data-telm]').forEach((b) => b.onclick = () => feuilleTel(p.id, p.nom, b.dataset.telm));
  $$('[data-r]').forEach((b) => b.onclick = () => aller(ecranRdv, b.dataset.r));
  if ($('#pModif')) $('#pModif').onclick = () => aller(ecranPatientForm, p.id, d.fiche, d.kines || []);
  if ($('#pNote')) $('#pNote').onclick = () => aller(ecranNotePatient, p.id, p.nom);
  $$('[data-n]').forEach((b) => b.onclick = () => aller(ecranNotePatient, p.id, p.nom, p.notes.find((n) => n.id === b.dataset.n)));
  if ($('#pEnvoi')) $('#pEnvoi').onclick = () => aller(ecranEnvoiListe, p.id, p.nom);
  if ($('#pCren')) $('#pCren').onclick = () => aller(ecranCreneaux, { praticienId: monKine(), patientId: p.id, patientNom: p.nom });
}

// Fiche du patient : seuls les champs changés partent, le reste garde ce qui a pu être modifié entre-temps sur le PC
function ecranPatientForm(id, f, kines) {
  entete('Modifier la fiche', [f.nom, f.prenom].filter(Boolean).join(' '), true, false);
  const opt = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const champ = (k, t, type = 'text', plus = '') => `<label>${t}<input class="champ" data-f="${k}" type="${type}" autocomplete="off" ${plus} value="${esc(f[k])}"></label>`;
  if (f.kineId && !kines.some((k) => k.id === f.kineId)) kines = [...kines, { id: f.kineId, nom: '(ancien kiné)' }];
  $('#ecran').innerHTML = `<div class="fiche-f">
    ${champ('tel', 'Téléphone', 'tel')}${champ('tel2', 'Autre téléphone', 'tel')}${champ('email', 'E-mail', 'email', 'autocapitalize="none"')}${champ('adresse', 'Adresse')}
    <label>Civilité<select class="champ" data-f="civilite">${opt([['', '—'], ['Mme', 'Mme'], ['M.', 'M.']], f.civilite)}</select></label>
    ${champ('nom', 'Nom', 'text', 'autocapitalize="characters"')}${champ('prenom', 'Prénom', 'text', 'autocapitalize="words"')}${champ('naissance', 'Date de naissance', 'date')}
    <label>Kiné habituel<select class="champ" data-f="kineId">${opt([['', '—'], ...kines.map((k) => [k.id, k.nom])], f.kineId)}</select></label>
    <label class="coche"><input type="checkbox" data-f="sansRappel" ${f.sansRappel ? 'checked' : ''}> Ne pas envoyer de rappels</label></div>
    <div class="pied"><button class="btn primary large" id="pfOk">Enregistrer</button></div>`;
  const changes = () => Object.fromEntries($$('[data-f]').map((e) => [e.dataset.f, e.type === 'checkbox' ? e.checked : e.value.trim()]).filter(([k, v]) => v !== f[k]));
  S.ficheSale = () => Object.keys(changes()).length > 0;
  $('#pfOk').onclick = async (ev) => {
    const b = ev.currentTarget, champs = changes(), mail = $('[data-f=email]');
    if (!$('[data-f=nom]').value.trim()) { toast('Indiquez le nom du patient.', 2500); return $('[data-f=nom]').focus(); }
    if (mail.validity.badInput || ('email' in champs && !mail.checkValidity())) { toast('Adresse e-mail incorrecte.', 2500); return mail.focus(); }
    if ($('[data-f=naissance]').validity.badInput) { toast('Date de naissance incomplète.', 2500); return; }
    if (!Object.keys(champs).length) return retour();
    b.disabled = true;
    try { await agApi({ action: 'patientModifier', id, champs }); if ($('#pfOk') !== b) return; toast('Fiche enregistrée.'); retour(); } catch (e) { toast(e.message, 4000); b.disabled = false; }
  };
}

// Note d'un patient : nouvelle, ou à modifier (n). La date et l'auteur sont mis par le PC
function ecranNotePatient(patientId, nom, n) {
  entete(n ? 'Note' : 'Nouvelle note', nom, true, false);
  $('#ecran').innerHTML = `<textarea id="nTxt" rows="8" maxlength="4000" aria-label="Note">${esc(n ? n.texte : '')}</textarea>${n && n.dit ? `<p class="muted small">${esc(n.dit)}</p>` : ''}
    <button class="btn primary large" id="nOk">Enregistrer</button>${n ? '<button class="btn large danger" id="nSup">Supprimer</button>' : ''}`;
  const envoyer = async (corps, b) => {
    b.disabled = true;
    try { await agApi({ action: 'patientNote', patientId, id: n ? n.id : '', ...corps }); toast(corps.supprimer ? 'Note supprimée.' : 'Note enregistrée.'); retour(); } catch (e) { toast(e.message, 4000); b.disabled = false; }
  };
  if (!n) $('#nTxt').focus();
  $('#nOk').onclick = (e) => { if (!$('#nTxt').value.trim()) return $('#nTxt').focus(); envoyer({ texte: $('#nTxt').value }, e.currentTarget); };
  if (n) $('#nSup').onclick = (e) => { const b = e.currentTarget; if (confirm('Supprimer cette note ?')) envoyer({ supprimer: true }, b); };
}

// Envoi au patient de la liste de ses rendez-vous à venir (SMS ou e-mail, depuis ce téléphone ou par le cabinet)
async function ecranEnvoiListe(patientId, nom, num) {
  entete('Envoyer ses rendez-vous', nom, true, false);
  let o = { prat: true, mat: true }, d;
  const charger3 = async () => {
    try { d = await agApi({ action: 'listeTexte', patientId, ...o }); } catch (e) { $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
    if (!d.nb) { $('#ecran').innerHTML = '<div class="vide">Aucun rendez-vous à venir.</div>'; return; }
    if (num && estPortable(num)) d.tel = String(num).replace(/[^\d+]/g, '');
    $('#ecran').innerHTML = `<p class="muted small">${d.nb} rendez-vous à venir.</p>
      <div class="choix" id="evOpt"><button data-o="prat" class="${o.prat ? 'on' : ''}">Praticien</button><button data-o="mat" class="${o.mat ? 'on' : ''}">Matériel</button></div>
      <textarea id="evTxt" rows="8" style="width:100%;margin-top:10px">${esc(d.sms)}</textarea>
      <h2>SMS</h2>
      ${d.tel ? `<a class="btn large" id="evSmsMoi" href="#">Depuis mon téléphone</a><button class="btn large" id="evSmsCab">Par le Tel SMS</button>` : '<p class="muted small">Pas de numéro de portable.</p>'}
      <h2>E-mail</h2>
      ${d.email ? `<a class="btn large" id="evMailMoi" href="#">Depuis ma messagerie</a>${d.cabinetMail ? '<button class="btn large" id="evMailCab">Envoyé par le cabinet</button>' : ''}` : '<p class="muted small">Pas d’adresse e-mail.</p>'}`;
    $$('#evOpt [data-o]').forEach((b) => b.onclick = () => { o[b.dataset.o] = !o[b.dataset.o]; charger3(); });
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if ($('#evSmsMoi')) $('#evSmsMoi').onclick = (e) => { e.preventDefault(); location.href = `sms:${d.tel}${ios ? '&' : '?'}body=${encodeURIComponent($('#evTxt').value)}`; };
    if ($('#evMailMoi')) $('#evMailMoi').onclick = (e) => { e.preventDefault(); location.href = `mailto:${encodeURIComponent(d.email)}?subject=${encodeURIComponent(d.sujet)}&body=${encodeURIComponent(d.mail)}`; };
    const parCabinet = async (canal, texte, btn) => {
      btn.disabled = true;
      try { const r = await agApi({ action: 'listeEnvoyer', patientId, canal, texte, tel: d.tel }); toast(r.message, 3500); retour(); limiteSms(r.limite); }
      catch (e) { toast(e.message, 4000); btn.disabled = false; }
    };
    if ($('#evSmsCab')) $('#evSmsCab').onclick = () => parCabinet('cabinetSms', $('#evTxt').value, $('#evSmsCab'));
    if ($('#evMailCab')) $('#evMailCab').onclick = () => parCabinet('cabinetMail', d.mail, $('#evMailCab'));
  };
  await charger3();
}

// ---------------- Patient d'un rendez-vous : existant (recherche) ou nouveau. e = { patient, nouveau } ----------------
function blocPatientRdv(box, e, { fixe = false, change = () => {} } = {}) {
  const re = () => blocPatientRdv(box, e, { fixe, change });
  if (e.patient) {
    box.innerHTML = `<div class="carte" style="display:flex;justify-content:space-between;align-items:center"><b>${esc(e.patient.nom)}</b>${fixe ? '' : '<button class="btn" id="fChg">Changer</button>'}</div>`;
    if ($('#fChg')) $('#fChg').onclick = () => { e.patient = null; re(); change(); };
  } else if (e.nouveau) {
    const n = e.nouveau;
    box.innerHTML = `<div class="carte"><b>Nouveau patient</b>
      <input class="champ" data-np="nom" id="nNom" placeholder="Nom" value="${esc(n.nom)}"><input class="champ" data-np="prenom" id="nPrenom" placeholder="Prénom" value="${esc(n.prenom)}">
      <input class="champ" data-np="tel" id="nTel" type="tel" placeholder="Téléphone" value="${esc(n.tel)}"><p class="small muted" style="margin:0">Date de naissance</p><input class="champ" data-np="naissance" id="nNaiss" type="date" value="${esc(n.naissance)}">
      <button class="btn" id="nAnn">Chercher un patient existant</button></div>`;
    $$('[data-np]', box).forEach((i) => i.oninput = () => { n[i.dataset.np] = i.value; });
    $('#nAnn').onclick = () => { e.nouveau = null; re(); };
  } else {
    box.innerHTML = '<input class="recherche" id="fCherche" placeholder="Rechercher le patient : nom ou téléphone" autocomplete="off"><div id="fRes"></div>';
    let t = null;
    $('#fCherche').oninput = (ev) => {
      clearTimeout(t);
      const q = ev.target.value;
      t = setTimeout(async () => {
        if (!$('#fRes')) return;
        if (q.trim().length < 2) { $('#fRes').innerHTML = ''; return; }
        try {
          const res = await agApi({ action: 'patients', q });
          if (!$('#fRes')) return;
          $('#fRes').innerHTML = res.patients.map((p) => `<button class="item" data-p="${esc(p.id)}" data-n="${esc(p.nom)}"><span class="corps" style="padding-left:14px"><span class="l1">${esc(p.nom)}</span>
              <span class="l2">${[p.naissance, p.tel].filter(Boolean).map(esc).join(' · ')}${p.prochain ? ' · <b>' + esc(p.prochain) + '</b>' : p.inactif ? ' · inactif' : ''}</span></span></button>`).join('')
            + `<button class="btn" id="fNv" style="width:100%">＋ Nouveau patient « ${esc(q)} »</button>`;
          $$('[data-p]', box).forEach((b) => b.onclick = () => { e.patient = { id: b.dataset.p, nom: b.dataset.n }; re(); change(); });
          $('#fNv').onclick = () => { const mots = q.trim().split(/\s+/); e.nouveau = { nom: (mots[0] || '').toUpperCase(), prenom: mots.slice(1).join(' '), tel: '', naissance: '' }; re(); };
        } catch (err) { if ($('#fRes')) $('#fRes').innerHTML = `<div class="notice err">${esc(err.message)}</div>`; }
      }, 250);
    };
  }
}
// Patient manquant ou sans nom : dit pourquoi et renvoie faux
function patientChoisi(e) {
  if (e.patient || (e.nouveau && e.nouveau.nom.trim())) return true;
  toast(e.nouveau ? 'Indiquez le nom du patient.' : 'Choisissez le patient.', 2500);
  return false;
}

// ---------------- Trouver un créneau : le PC cherche (même moteur), le téléphone affiche ----------------
// pre : { praticienId, patientId, patientNom, nouveau, duree, motif, note, dep: rendez-vous à déplacer }. Les critères restent dans pre.c au retour sur l'écran.
const pcDepuis = (v) => { const a = String(S.version || '0').split('.').map(Number), b = v.split('.').map(Number); for (let i = 0; i < 3; i++) if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0); return true; };
const crPossible = () => pcDepuis('2.13.2');
const boutonCreneau = (id) => (crPossible() ? `<button class="btn large" id="${id}">${IC.calendrier} Trouver un créneau</button>` : '');
const heureTxt = (h) => h.replace(/^0/, '').replace(':00', ' h').replace(':', ' h ');
async function ecranCreneaux(pre) {
  const dep = pre.dep || null, ici = () => S.pile.length && S.pile[S.pile.length - 1][0] === ecranCreneaux && S.pile[S.pile.length - 1][1][0] === pre;
  entete(dep ? 'Déplacer le rendez-vous' : 'Trouver un créneau', dep ? `${dep.date.slice(8)}/${dep.date.slice(5, 7)} à ${heureTxt(dep.heure)}` : '', true, false);
  if (!pre.g) {
    $('#ecran').innerHTML = '<div class="centre muted">Chargement…</div>';
    try { pre.g = await agApi({ action: 'creneauxInit', sauf: dep ? dep.id : '' }); } catch (e) { if (ici()) $('#ecran').innerHTML = `<div class="notice err">${esc(/inconnue/.test(e.message) ? 'Le PC doit être mis à jour.' : e.message)}</div>`; return; }
    if (!ici()) return;
  }
  const g = pre.g, kine = (id) => g.praticiens.find((t) => t.id === id) || { nom: '', couleur: '' };
  if (!pre.e) pre.e = { patient: pre.patientId ? { id: pre.patientId, nom: pre.patientNom } : null, nouveau: pre.nouveau || null };
  if (!pre.c) {
    // Limité au kiné actif ; un autre ou « Tous les kinés » sur demande
    const moi = [pre.praticienId, monKine(), A_.prat].find((x) => g.praticiens.some((t) => t.id === x));
    pre.c = { prat: moi || '', jours: [], type: '', a: '17:00', b: '10:00', nb: 1, semaines: 1, duree: Number(pre.duree) || g.duree, de: dep && dep.date > g.today ? dep.date : pre.de > g.today ? pre.de : g.today };
  }
  const c = pre.c, e = pre.e;
  const opt = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  $('#ecran').innerHTML = `<div id="fPatient"></div>
    <select class="champ" id="cKine" aria-label="Kiné">${opt([...g.praticiens.map((t) => [t.id, t.nom]), ['', 'Tous les kinés']], c.prat)}</select>
    <div class="cr-d"><div class="cr-js" role="group" aria-label="Jours"><button data-j="">Tous</button>${g.jours.map((j) => `<button data-j="${j}">${capitale(JOURS_FR[j].slice(0, 3))}</button>`).join('')}</div>
      <div class="cr-hr" id="cHor"></div></div>
    <div class="cr-grille ${dep ? 'seul' : ''}">
      ${dep ? '' : `<label>Séances / sem.<select class="champ" id="cNb">${opt([1, 2, 3, 4, 5, 6].filter((n) => n <= g.jours.length).map((n) => [n, n]), c.nb)}</select></label>
      <label>Pendant<select class="champ" id="cSem">${opt([1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map((n) => [n, n + ' sem.']), c.semaines)}</select></label>`}
      <label>À partir du<input class="champ" type="date" id="cDe" min="${esc(g.today)}" value="${esc(c.de)}"></label></div>
    ${g.vues ? '<div class="seg-m cr-vue"><button data-v2="kine">Par kiné</button><button data-v2="jour">Par jour</button></div>' : ''}
    <div id="cRes" aria-live="polite"></div><div class="pied" id="cPied" hidden></div>`;

  // Par kiné : créneaux réguliers avec le moins de kinés possible ; par jour : tous les kinés libres ce jour-là
  if (!c.vue) { c.vue = 'kine'; try { if (localStorage.getItem('lbk-cr-vue') === 'jour') c.vue = 'jour'; } catch {} }
  const vues = () => $$('[data-v2]').forEach((b) => { const on = b.dataset.v2 === c.vue; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('[data-v2]').forEach((b) => b.onclick = () => { c.vue = b.dataset.v2; try { localStorage.setItem('lbk-cr-vue', c.vue); } catch {} vues(); relancer(); });

  // --- Résultats
  let tour = 0, att = 0, res = null, choix = new Map(), ouverts = new Set(), groupe = '', niveau = 1, enPlus = {};
  const criteres = () => ({ patientId: e.patient ? e.patient.id : '', prats: c.prat ? [c.prat] : [], dispos: [{ jours: c.jours, type: c.type, a: c.a, b: c.b }], nb: c.nb, semaines: c.semaines, duree: c.duree, de: c.de, vue: c.vue, ...(dep ? { sauf: dep.id } : {}) });
  const relancer = () => { clearTimeout(att); att = setTimeout(chercher, 250); choix = new Map(); pied(); $('#cRes').classList.add('attend'); };
  const chercher = async () => {
    const n = ++tour;
    let r;
    try { r = await agApi({ action: 'creneaux', c: criteres() }); } catch (err) { if (n === tour && ici()) { $('#cRes').classList.remove('attend'); $('#cRes').innerHTML = `<div class="notice err">${esc(err.message)}</div><button class="btn large" id="cRe">Réessayer</button>`; $('#cRe').onclick = relancer; } return; }
    if (n !== tour || !ici() || !$('#cRes')) return;
    res = r; choix = new Map(); ouverts = new Set(); groupe = ''; niveau = 1; enPlus = {};
    dessiner();
  };
  const nomK = (id) => (id === c.prat ? '' : kine(id).nom);
  const tags = (l) => l.map((t) => ` <span class="tag postop">${esc(t)}</span>`).join('');
  const lire = (cle) => { const p = cle.split('|'); return p[0] === 's' ? { ...res.jours[p[1]].l[p[2]], date: res.jours[p[1]].date, titre: res.jours[p[1]].titre } : p[0] === 'p' ? res.proche[p[1]] : { ...res[p[0]][p[1]].kines[p[2]].l[p[3]], titre: res[p[0]][p[1]].titre }; };
  const dessiner = () => {
    const box = $('#cRes'), puce = (cle, x, t, g = '') => `<button data-x="${cle}" data-g="${g}" style="--c:${esc(kine(x.prat).couleur)}" class="${x.n < x.t ? 'partiel' : x.t > 1 ? 'plein' : ''}"><i></i>${esc(x.h)}${t ? ` <span>${esc(t)}</span>` : ''}${x.n < x.t ? ` <small>${x.n}/${x.t} sem.</small>` : ''}${x.rempl ? ' <small>rempl.</small>' : ''}</button>`;
    const bloc = (nom) => res[nom].map((j, a) => `<div class="cr-j"><b>${esc(j.titre)}</b>${j.des ? ` <span class="muted small">dès le ${esc(j.des)}</span>` : ''}${j.kines.map((k, b) => { const o = ouverts.has(`${nom}|${a}|${b}`), l = k.l.map((x, i) => [x, i]).filter(([x]) => o || x.k);
      return `${nomK(k.prat) || k.tags.length ? `<div class="cr-kn" style="--c:${esc(kine(k.prat).couleur)}"><i></i>${esc(kine(k.prat).nom)}${tags(k.tags)}</div>` : ''}<div class="choix cr-h">${l.map(([x, i]) => puce(`${nom}|${a}|${b}|${i}`, x)).join('')}${l.length < k.l.length ? `<button class="cr-tous" data-tous="${nom}|${a}|${b}">Tous les horaires</button>` : ''}</div>`; }).join('')}</div>`).join('');
    // PC à partir de la 2.32.0 : le moins de kinés possible, chacun avec ses jours et ses heures
    const teteK = (id) => (nomK(id) ? `<div class="cr-kn gros" style="--c:${esc(kine(id).couleur)}"><i></i>${esc(kine(id).nom)}</div>` : '');
    const tient = (x) => x.t - x.n <= Math.floor(x.t / 3);
    const carteG = (ids, g, ideal) => `<div class="cr-j ${ideal ? 'ideal' : ''}">${ideal ? '<div class="cr-ideal">✓ Solution idéale</div>' : ''}${ids.map((id) => teteK(id) + res.jours.map((j, a) => j.kines.map((k, b) => { if (k.prat !== id) return ''; const cle = `jours|${a}|${b}`, o = ouverts.has(cle + g), tous = k.l.map((x, i) => [x, i]).filter(([x]) => c.nb === 1 || tient(x)), v = tous.filter(([x]) => o || x.k); return v.length ? `<div class="cr-jr">${esc(j.titre)}</div><div class="choix cr-h">${v.map(([x, i]) => puce(`${cle}|${i}`, x, '', g)).join('')}${v.length < tous.length ? `<button class="cr-tous" data-tous="${cle + g}">Tous les horaires</button>` : ''}</div>` : ''; }).join('')).join('')).join('')}</div>`;
    const G = res.groupes || [], suiteG = G[niveau], solutions = G.slice(0, niveau).map((s) => `<h2>${s.nb === 1 ? 'Avec un seul kiné' : `Avec ${s.nb} kinés`}</h2>${[...s.l, ...(s.plus || []).slice(0, enPlus[s.nb] || 0)].map((ids, i) => carteG(ids, `${s.nb}-${i}`, i < (s.ideal || 0))).join('')}${(s.plus || []).length > (enPlus[s.nb] || 0) ? `<button class="btn large" data-autres="${s.nb}">Autres associations (${s.plus.length - (enPlus[s.nb] || 0)})</button>` : ''}`).join('') + (suiteG ? `<button class="btn large" id="cPlus">Voir aussi avec ${suiteG.nb} kinés</button>` : '');
    const simpleKine = () => [...new Set(res.jours.map((j) => j.prat))].map((id) => `<div class="cr-j">${teteK(id)}${res.jours.map((j, a) => (j.prat === id ? `<div class="cr-jr">${esc(j.titre)}</div><div class="choix cr-h">${j.l.map((x, i) => puce(`s|${a}|${i}`, x)).join('')}</div>` : '')).join('')}</div>`).join('');
    box.classList.remove('attend');
    const suite = `<button class="btn large" id="cSuiv">Une semaine plus tard</button>`;
    if (res.simple) box.innerHTML = `<h2>${res.jours.length ? 'Créneaux libres' : 'Aucun créneau exact'}</h2>${res.parKine ? simpleKine() : res.jours.map((j, a) => `<div class="cr-j"><b>${esc(j.titre)}</b>${[...new Set(j.l.map((x) => x.prat))].map((k) => `${nomK(k) ? `<div class="cr-kn" style="--c:${esc(kine(k).couleur)}"><i></i>${esc(kine(k).nom)}</div>` : ''}<div class="choix cr-h">${j.l.map((x, i) => (x.prat === k ? puce(`s|${a}|${i}`, x) : '')).join('')}</div>`).join('')}</div>`).join('')}
      ${res.proche.length ? `<h2>Solutions approchantes</h2>${res.proche.map((x, i) => `<div class="cr-j"><b>${esc(x.titre)}</b>${tags(x.tags)}<div class="choix cr-h">${puce(`p|${i}`, x, kine(x.prat).nom)}</div></div>`).join('')}` : ''}${suite}`;
    else box.innerHTML = `${solutions || `<h2>${!res.jours.length ? 'Aucun créneau exact' : res.groupes && res.parKine ? 'Même à trois kinés, pas assez de jours : jour par jour' : 'Horaires libres'}</h2>${bloc('jours')}${res.autres.length ? `<h2>Autres possibilités</h2>${bloc('autres')}` : ''}`}${suite}`;
    $$('[data-x]', box).forEach((b) => b.onclick = () => {
      if (b.dataset.g !== groupe) { choix = new Map(); groupe = b.dataset.g; }
      const x = lire(b.dataset.x), i = res.simple ? 0 : x.i, avant = choix.get(i);
      if (avant && avant.cle === b.dataset.x) choix.delete(i); else choix.set(i, { cle: b.dataset.x, x });
      pied();
    });
    $$('[data-autres]', box).forEach((b) => b.onclick = () => { enPlus[b.dataset.autres] = (enPlus[b.dataset.autres] || 0) + 10; dessiner(); });
    if ($('#cPlus')) $('#cPlus').onclick = () => { niveau++; dessiner(); };
    $$('[data-tous]', box).forEach((b) => b.onclick = () => { ouverts.add(b.dataset.tous); dessiner(); });
    $('#cSuiv').onclick = () => { $('#cDe').value = isoPlus(c.de, 7); $('#cDe').onchange(); };
    pied();
  };
  const pied = () => {
    const l = [...choix.values()], cles = l.map((y) => y.cle), p = $('#cPied');
    $$('#cRes [data-x]').forEach((b) => { const on = b.dataset.g === groupe && cles.includes(b.dataset.x); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
    p.hidden = !l.length;
    if (!l.length) return;
    const partiels = l.filter(({ x }) => x.n < x.t), reste = c.nb - l.length;
    p.innerHTML = `<div class="cr-recap">${l.sort((a, b) => (a.x.i || 0) - (b.x.i || 0)).map(({ x }) => `<b>${esc(x.titre)} à ${esc(heureTxt(x.h))}</b>${nomK(x.prat) ? ' ' + esc(nomK(x.prat)) : ''}`).join(' · ')}${reste > 0 ? ` <span class="muted">(encore ${reste})</span>` : ''}
      ${partiels.map(({ x }) => `<div class="small muted">${esc(x.titre)} : ${esc(x.d)}</div>`).join('')}</div>
      <button class="btn primary large" id="cOk">${dep ? 'Déplacer ici' : l.length > 1 ? `Prendre ces ${l.length} jours` : 'Prendre ce créneau'}</button>`;
    $('#cOk').onclick = () => prendre(l.map((y) => y.x));
  };
  const prendre = async (l) => {
    if (!patientChoisi(e)) { window.scrollTo(0, 0); return; }
    const corps = dep ? { action: 'enregistrer', rdv: { id: dep.id, type: '', praticienId: l[0].prat, date: l[0].date, heure: l[0].h, duree: c.duree, motif: dep.motif, note: dep.note, domicile: dep.domicile, patientId: e.patient.id } }
      : { action: 'creneauxPrendre', c: criteres(), choix: l, motif: pre.motif || '', note: pre.note || '', ...(e.patient ? {} : { patient: e.nouveau }) };
    const b = $('#cOk'); b.disabled = true;
    try {
      let r = await agApi(corps);
      if (r.aConfirmer) {
        if (!confirm(r.aConfirmer + '\n\nMettre quand même ?')) { b.disabled = false; return; }
        r = await agApi({ ...corps, force: true });
      }
      if (r.perime) { toast('Ce créneau vient de changer : recherche relancée.', 3500); relancer(); return; }
      A_.date = r.date; A_.prat = r.praticienId || l[0].prat; A_.jour = null;
      if (dep) setTimeout(() => proposerPrevenir(r), 400);
      toast(dep ? 'Rendez-vous déplacé' : r.nb > 1 ? `${r.nb} rendez-vous pris` : 'Rendez-vous pris', 2200);
      // Retour à la fiche du patient ou à l'agenda d'où l'on vient
      while (S.pile.length > 1 && ![ecranAgenda, ecranPatient].includes(S.pile[S.pile.length - 1][0])) S.pile.pop();
      const [ecran, args] = S.pile[S.pile.length - 1];
      if (ecran === accueil) aller(ecranAgenda); else { ecran(...args); window.scrollTo(0, 0); Eveil.maj(); }
    } catch (err) { b.disabled = false; toast(err.message, 3500); }
  };

  // --- Critères
  blocPatientRdv($('#fPatient'), e, { fixe: !!dep, change: relancer });
  $('#cKine').onchange = (ev) => { c.prat = ev.target.value; relancer(); };
  const jours = () => $$('.cr-js [data-j]').forEach((b) => { const on = b.dataset.j ? c.jours.includes(Number(b.dataset.j)) : !c.jours.length; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('.cr-js [data-j]').forEach((b) => b.onclick = () => { const j = Number(b.dataset.j); c.jours = !b.dataset.j ? [] : c.jours.includes(j) ? c.jours.filter((x) => x !== j) : [...c.jours, j]; jours(); relancer(); });
  const horaire = () => {
    const h = (q) => `<select class="champ" data-h="${q}" aria-label="${q === 'a' ? 'Heure de début' : 'Heure de fin'}">${opt(g.heures.map((x) => [x, heureTxt(x)]), c[q])}</select>`;
    $('#cHor').innerHTML = `<select class="champ" data-h="type" aria-label="Horaire">${opt([['', 'À toute heure'], ['avant', 'Avant'], ['apres', 'Après'], ['entre', 'Entre']], c.type)}</select>${/apres|entre/.test(c.type) ? h('a') : ''}${c.type === 'entre' ? '<span>et</span>' : ''}${/avant|entre/.test(c.type) ? h('b') : ''}`;
    $$('#cHor [data-h]').forEach((s) => s.onchange = () => { c[s.dataset.h] = s.value; if (c.type === 'entre' && c.b <= c.a) { c.a = g.heures[0]; c.b = g.heures[Math.min(8, g.heures.length - 1)]; } horaire(); relancer(); });
  };
  if (!dep) {
    $('#cNb').onchange = (ev) => { c.nb = Number(ev.target.value); relancer(); };
    $('#cSem').onchange = (ev) => { c.semaines = Number(ev.target.value); relancer(); };
  }
  $('#cDe').onchange = () => { const v = $('#cDe').value; c.de = v > g.today ? v : g.today; $('#cDe').value = c.de; relancer(); };
  vues(); jours(); horaire(); chercher();
}

// Nouveau rendez-vous ou modification (pre : valeurs de départ)
async function ecranRdvForm(pre) {
  // Fiche ouverte sans passer par le planning (recherche d'un patient) : les réglages du jour sont demandés au PC
  if (!A_.jour) {
    entete(pre.id ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous', '', true, false); $('#ecran').innerHTML = '<div class="centre muted">Chargement…</div>';
    const ici = () => S.pile.length && S.pile[S.pile.length - 1][1][0] === pre;
    try { const x = await agApi({ action: 'jour', date: pre.date || A_.date, praticienId: pre.praticienId || A_.prat }); if (!ici()) return; A_.jour = x; } catch (e) { if (ici()) $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  }
  const j = A_.jour;
  const rg = j.reglages;
  const r = { praticienId: A_.prat, date: A_.date, heure: '', duree: rg.duree, motif: '', note: '', patientId: '', patientNom: '', type: '', libelle: '', ...pre };
  const e = { patient: r.patientId ? { id: r.patientId, nom: r.patientNom } : null, nouveau: r.nouveau || null };
  let type = r.type === 'perso' ? 'perso' : 'patient';
  entete(r.id ? 'Modifier le rendez-vous' : 'Nouveau rendez-vous', '', true, false);
  const heures = [];
  const [h0, h1] = [rg.debut, rg.fin].map((h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; });
  for (let mm = Math.min(h0, 7 * 60); mm < Math.max(h1, 20 * 60); mm += rg.pas) heures.push(`${String(Math.floor(mm / 60)).padStart(2, '0')}:${String(mm % 60).padStart(2, '0')}`);
  if (r.heure && !heures.includes(r.heure)) heures.push(r.heure), heures.sort();
  const durees = [...new Set([...rg.durees, Number(r.duree)])].sort((a, b) => a - b);
  $('#ecran').innerHTML = `
    <div class="choix" id="fType"><button data-t="patient" class="${type === 'patient' ? 'on' : ''}">Patient</button><button data-t="perso" class="${type === 'perso' ? 'on' : ''}">Personnel</button></div>
    <div id="fPatient"></div>
    <div id="fPerso" ${type === 'perso' ? '' : 'hidden'}><p class="small muted" style="margin-bottom:0">Libellé</p><input class="champ" id="fLib" value="${esc(r.libelle)}" placeholder="Réunion, pause, formation…"></div>
    ${boutonCreneau('fCren')}
    <p class="small muted" style="margin-bottom:0">Kiné</p>
    <select class="champ" id="fKine">${j.praticiens.map((t) => `<option value="${esc(t.id)}" ${t.id === r.praticienId ? 'selected' : ''}>${esc(t.nom)}</option>`).join('')}</select>
    <div class="ag-form2">
      <div><p class="small muted" style="margin:0">Date</p><input class="champ" type="date" id="fDate" value="${esc(r.date)}"></div>
      <div class="ag-hr"><p class="small muted" style="margin:0">Heure</p><div><button type="button" data-hp="-15" aria-label="15 minutes plus tôt">−</button><select class="champ" id="fHeure" aria-label="Heure">${heures.map((h) => `<option ${h === r.heure ? 'selected' : ''}>${h}</option>`).join('')}</select><button type="button" data-hp="15" aria-label="15 minutes plus tard">+</button></div></div>
      <div><p class="small muted" style="margin:0">Durée</p><select class="champ" id="fDuree">${durees.map((d) => `<option value="${d}" ${d === Number(r.duree) ? 'selected' : ''}>${d} min</option>`).join('')}</select></div>
    </div>
    <div id="fMotifBloc" ${type === 'perso' || rg.motif === false ? 'hidden' : ''}><p class="small muted" style="margin-bottom:0">Motif (facultatif)</p><input class="champ" id="fMotif" value="${esc(r.motif)}"></div>
    <p class="small muted" style="margin-bottom:0">Note</p><input class="champ" id="fNote" value="${esc(r.note)}">
    <div class="pied"><button class="btn primary large" id="fOk">Enregistrer</button></div>`;
  // − et + : 15 minutes, au-delà des horaires prévus
  $$('[data-hp]').forEach((b) => b.onclick = () => {
    const s = $('#fHeure'), h = enHeure(Math.max(0, Math.min(1425, enMin(s.value) + Number(b.dataset.hp))));
    if (![...s.options].some((o) => o.value === h)) s.add(new Option(h), [...s.options].findIndex((o) => o.value > h));
    s.value = h;
  });
  if (!r.heure) $('#fHeure').value = (j.libres[0] && j.libres[0].debut) || rg.debut;
  const blocPatient = () => { $('#fPatient').hidden = type === 'perso'; blocPatientRdv($('#fPatient'), e, { fixe: !!r.id }); if ($('#fCren')) $('#fCren').hidden = type === 'perso'; };
  blocPatient();
  // Recherche de créneau : limitée au kiné choisi ici, la saisie est gardée au retour
  if ($('#fCren')) $('#fCren').onclick = () => {
    const v = { ...r, praticienId: $('#fKine').value, date: $('#fDate').value || r.date, heure: $('#fHeure').value, duree: Number($('#fDuree').value), motif: $('#fMotif').value, note: $('#fNote').value, patientId: e.patient ? e.patient.id : '', patientNom: e.patient ? e.patient.nom : '', nouveau: e.nouveau };
    S.pile[S.pile.length - 1][1] = [v];
    aller(ecranCreneaux, { praticienId: v.praticienId, patientId: v.patientId, patientNom: v.patientNom, nouveau: v.nouveau, duree: v.duree, motif: v.motif, note: v.note, de: v.date, ...(r.id ? { dep: { ...v, date: r.date, heure: r.heure, praticienId: r.praticienId } } : {}) });
  };
  $$('#fType [data-t]').forEach((b) => b.onclick = () => {
    type = b.dataset.t;
    $$('#fType [data-t]').forEach((x) => x.classList.toggle('on', x === b));
    $('#fPerso').hidden = type !== 'perso'; $('#fMotifBloc').hidden = type === 'perso' || rg.motif === false;
    blocPatient();
  });
  $('#fOk').onclick = async () => {
    const corps = { action: 'enregistrer', rdv: { id: r.id || '', type: type === 'perso' ? 'perso' : '', libelle: $('#fLib').value, praticienId: $('#fKine').value, date: $('#fDate').value, heure: $('#fHeure').value,
      duree: Number($('#fDuree').value), motif: $('#fMotif').value, note: $('#fNote').value, patientId: e.patient ? e.patient.id : '' } };
    if (type !== 'perso' && !patientChoisi(e)) return;
    if (type !== 'perso' && !e.patient) corps.patient = e.nouveau;
    const b = $('#fOk'); b.disabled = true;
    try {
      let res = await agApi(corps);
      if (res.aConfirmer) {
        if (!confirm(res.aConfirmer + '\n\nEnregistrer quand même ?')) { b.disabled = false; return; }
        res = await agApi({ ...corps, force: true });
      }
      A_.date = res.date || corps.rdv.date;
      A_.prat = corps.rdv.praticienId;
      toast(r.id ? 'Rendez-vous modifié' : 'Rendez-vous pris', 1800);
      setTimeout(() => proposerPrevenir(res), 400);
      // Retour à l'agenda (après une modification : on saute le détail)
      while (S.pile.length > 1 && S.pile[S.pile.length - 1][0] !== ecranAgenda) S.pile.pop();
      if (S.pile[S.pile.length - 1][0] === ecranAgenda) { ecranAgenda(); window.scrollTo(0, 0); } else retour();
      Eveil.maj();
    } catch (err) { b.disabled = false; toast(err.message, 3500); }
  };
}

// ---------------- Messagerie interne ----------------
const M_ = { moi: '' };
try { M_.moi = localStorage.getItem(AG_MOI) || ''; } catch {}
const MOI_TARD = 'lbk-moi-tard';
const moiPlusTard = () => { try { return !!localStorage.getItem(MOI_TARD); } catch { return false; } };
function garderMoi(id) { M_.moi = id; try { if (id) localStorage.setItem(AG_MOI, id); else localStorage.removeItem(AG_MOI); } catch {} }
const monIdentite = () => ((S.etat && S.etat.identites) || []).find((p) => p.id === M_.moi) || null;
const monKine = () => { const p = monIdentite(); return S.etat && S.etat.agenda && p && p.id !== 'secretariat' ? p.id : ''; };
// Agenda du jour, sur la colonne du kiné à qui est le téléphone
function monAgenda() { A_.date = null; A_.jour = null; if (monKine()) A_.prat = monKine(); aller(ecranAgenda); }

async function ecranMessagerie() {
  entete('Messagerie', '', true, true);
  if (!M_.moi) return ecranQuiSuisJe();
  let d;
  try { d = await agApi({ action: 'msgListe', moi: M_.moi }); } catch (e) {
    if (/Choisissez qui/.test(e.message)) return ecranQuiSuisJe();
    $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return;
  }
  if (S.pile[S.pile.length - 1][0] !== ecranMessagerie) return;
  const moi = d.participants.find((p) => p.id === M_.moi);
  entete('Messagerie', moi ? 'Vous : ' + moi.nom : '', true, true);
  $('#ecran').innerHTML = d.convs.map((c) => `<button class="item" data-c="${esc(c.id)}"><span class="bande" style="--c:${esc(c.couleur)}"></span>${c.avec ? avM(c.avec, 38) : ''}<span class="corps">
      <span class="l1">${esc(c.nom)}${c.nonLus ? ` <span class="msg-nb-m">${c.nonLus}</span>` : ''}</span>
      <span class="l2">${c.dernier ? esc((c.dernier.mien ? 'Vous : ' : c.id === 'tous' ? c.dernier.nom.split(' ')[0] + ' : ' : '') + c.dernier.texte.slice(0, 70)) : 'Aucun message'}</span></span>
      ${c.dernier ? `<span class="muted small" style="align-self:center;padding-right:4px">${esc(c.dernier.jour === 'Aujourd’hui' ? c.dernier.heure : c.dernier.jour.split(' ').slice(0, 2).join(' '))}</span>` : ''}</button>`).join('')
    + '<button class="btn" id="mQui" style="width:100%;margin-top:14px">Changer d’identité</button>';
  $$('[data-c]').forEach((b) => b.onclick = () => aller(ecranConversation, b.dataset.c));
  $('#mQui').onclick = () => ecranQuiSuisJe();
}

// suite : 'demarrage' (premier lancement), 'accueil' (Changer), sinon la messagerie
// Photos des kinés, demandées au PC une fois par ouverture (rien si le PC est plus ancien)
const AV = { l: null, le: 0 };
const avM = (id, taille) => { const s = AV.l && AV.l[id]; return /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s || '') ? `<img class="av" src="${s}" alt="" style="width:${taille}px;height:${taille}px">` : AV.l ? '' : `<span hidden data-av="${esc(id)}|${taille}"></span>`; };
async function chargerAvatars() {
  if (Date.now() - AV.le < 600000) return;
  AV.le = Date.now();
  try { AV.l = (await agApi({ action: 'avatars' })).avatars || {}; } catch { return; }
  $$('[data-av]').forEach((e) => { const [id, t] = e.dataset.av.split('|'); e.outerHTML = avM(id, t); });
}
async function ecranQuiSuisJe(suite) {
  entete('Qui utilise ce téléphone ?', '', true, false);
  let d = S.etat && S.etat.identites ? { participants: S.etat.identites } : null;
  if (!d) try { d = await agApi({ action: 'msgParticipants' }); } catch (e) { $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  $('#ecran').innerHTML = `<div class="choix qui">${d.participants.map((p) => `<button data-p="${esc(p.id)}" class="${p.id === M_.moi ? 'on' : ''}" style="--c:${esc(p.couleur)}"><i></i>${avM(p.id, 34)}${esc(p.nom)}</button>`).join('')}</div>${suite === 'demarrage' ? '<button class="btn" id="quiTard" style="width:100%;margin-top:14px">Plus tard</button>' : ''}`;
  if ($('#quiTard')) $('#quiTard').onclick = () => { try { localStorage.setItem(MOI_TARD, '1'); } catch {} retour(); };
  $$('[data-p]').forEach((b) => b.onclick = async () => {
    try { await agApi({ action: 'telMoi', moi: b.dataset.p }); } catch (e) { return toast(e.message, 3500); }
    garderMoi(b.dataset.p);
    if (S.etat && S.etat.tel) S.etat.tel.moi = M_.moi;
    if (!suite) return ecranMessagerie();
    S.pile = []; aller(accueil);
  });
}

async function ecranConversation(conv) {
  entete('Messagerie', '', true, false);
  const dessiner = (d) => {
    entete(d.conv.nom, d.conv.id === 'tous' ? 'Tout le cabinet' : 'Conversation privée', true, false);
    let jour = '';
    const liste = d.messages.map((m) => {
      const sep = m.jour !== jour ? `<div class="msg-jour-m">${esc(m.jour)}</div>` : '';
      jour = m.jour;
      return `${sep}<div class="msg-m ${m.mien ? 'mien' : ''}" style="--c:${esc(m.couleur)}">${m.mien ? '' : `<span class="msg-de-m">${avM(m.de, 24)}${esc(m.nom)}</span>`}<div>${esc(m.texte)}</div><span class="msg-h-m">${esc(m.heure)}</span></div>`;
    }).join('') || '<div class="vide">Aucun message pour l’instant.</div>';
    const ancien = $('#mTxt') ? $('#mTxt').value : '';
    $('#ecran').innerHTML = `<div class="msg-liste-m" id="mListe">${liste}</div>
      <div class="pied msg-saisie-m"><textarea id="mTxt" rows="1" placeholder="Message…"></textarea><button class="btn primary" id="mEnv">Envoyer</button></div>`;
    $('#mTxt').value = ancien;
    window.scrollTo(0, document.body.scrollHeight);
    $('#mEnv').onclick = async () => {
      const t = $('#mTxt').value.trim();
      if (!t) return;
      $('#mEnv').disabled = true;
      try { const r = await agApi({ action: 'msgEnvoyer', moi: M_.moi, conv, texte: t }); $('#mTxt').value = ''; dessiner({ conv: d.conv, messages: r.messages }); }
      catch (e) { toast(e.message, 3000); $('#mEnv').disabled = false; }
    };
  };
  const charger2 = async () => {
    try { const d = await agApi({ action: 'msgConv', moi: M_.moi, conv }); if (S.pile[S.pile.length - 1][0] === ecranConversation) dessiner(d); }
    catch (e) { if (!$('#mListe')) $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; }
  };
  await charger2();
  // Nouveaux messages : relecture toutes les 15 secondes tant que la conversation est ouverte
  clearInterval(S.msgTimer);
  S.msgTimer = setInterval(() => {
    if (S.pile[S.pile.length - 1][0] !== ecranConversation) { clearInterval(S.msgTimer); return; }
    if (document.visibilityState === 'visible' && !($('#mTxt') && document.activeElement === $('#mTxt') && $('#mTxt').value)) charger2();
  }, 15000);
}

// Nombre de messages non lus (tuile de l'accueil)
const nbJour = (n) => n + ' rendez-vous aujourd’hui';
// Accueil resté ouvert : messages et nombre de rendez-vous à jour
setInterval(() => { if (document.visibilityState === 'visible' && S.etat && !$('#verrou') && S.pile.length && S.pile[S.pile.length - 1][0] === accueil) majTuileMessages(); }, 15000);
async function majTuileMessages() {
  const el = $('#tMsgInfo');
  if (!el || !M_.moi) return;
  try { const d = await agApi({ action: 'msgListe', moi: M_.moi }); if ($('#tAgInfo') && d.rdvJour !== undefined) $('#tAgInfo').textContent = nbJour(d.rdvJour); if ($('#tMsgInfo')) $('#tMsgInfo').innerHTML = d.total ? `<b style="color:var(--danger)">${d.total} message${d.total > 1 ? 's' : ''} non lu${d.total > 1 ? 's' : ''}</b>` : ''; } catch {}
}

// ---------------- Rappels SMS (Tel SMS) ----------------
// Les SMS sont préparés par le PC, premiers rendez-vous d'abord, libérés à heure fixe.
// Chaque appui ouvre l'appli SMS du téléphone avec le message prêt : il reste à appuyer sur « Envoyer ».
const SMS_ = { vue: 'attente' };
async function ecranRappelsSms(vue) {
  if (vue) { SMS_.vue = vue; S.pile[S.pile.length - 1][1] = []; }
  if (SMS_.vue === 'histo') return ecranSmsHisto();
  entete('Rappels SMS', '', true, true);
  let d;
  try { d = await agApi({ action: 'rappelsSms' }); } catch (e) { $('#ecran').innerHTML = `<div class="notice err">${esc(e.message)}</div>`; return; }
  if (S.pile[S.pile.length - 1][0] !== ecranRappelsSms || SMS_.vue !== 'attente') return;
  if (!d.actif) { $('#ecran').innerHTML = smsOnglets(0) + '<div class="notice">Les rappels par SMS ne sont pas activés (agenda du PC → Rappels → Réglages).</div>'; brancherSmsOnglets(); return; }
  // Partis sans accusé de réception : restent ici jusqu'à la remise (PC à partir de la 2.29.0)
  const remises = d.remises || [], blocRemises = remises.length ? `<div class="sms-paquet"><div class="sms-pq-t"><b>Remise à confirmer</b> <span class="muted small">${remises.length} SMS</span></div>${remises.map((x) => `<div class="sms-l"><div class="corps"><span class="l1">${esc(x.patient)}</span><span class="l2">${esc(x.detail)}</span><span class="l2 ${x.inconnue ? 'rouge' : ''}">${esc(capitale(x.etat))}</span></div></div>`).join('')}</div>` : '';
  const attente = d.liste.filter((x) => !x.fait), prets = attente.filter((x) => x.libere);
  entete('Rappels SMS', prets.length ? `${prets.length} à envoyer` : d.prochain ? 'Début à ' + d.prochain : remises.length ? 'Remise à confirmer' : 'Tout est envoyé', true, true);
  const paquets = [...new Set(attente.map((x) => x.paquet))];
  // Téléphone Android : appli « LBK Rappels SMS » pour l'envoi automatique (téléchargée depuis le PC, connectée en un appui)
  const nomLocal = /\.local(:|$)/i.test(hotePc());
  const hotes = [...new Set([...(nomLocal ? [] : [hotePc()]), ...String(d.adresses || '').split(',').filter(Boolean), hotePc()].filter(Boolean))].join(',');
  const blocAuto = /Android/i.test(navigator.userAgent) ? `<details class="sms-auto"><summary>Envoi automatique par ce téléphone</summary>
      <a class="btn" target="_blank" href="sms.html">1. Télécharger et installer l’appli</a>
      <a class="btn primary" id="smsConnecter" href="lbksms://config?pc=${encodeURIComponent(hotes)}&k=${encodeURIComponent(jeton())}">2. Connecter l’appli SMS</a></details>` : '';
  $('#ecran').innerHTML = smsOnglets(attente.length + remises.length) + blocRemises + (attente.length ? paquets.map((k) => {
    const l = d.liste.filter((x) => x.paquet === k), lib = l[0].libere, nbFait = l.filter((x) => x.fait).length, reste = l.filter((x) => !x.fait);
    return `<div class="sms-paquet ${lib ? '' : 'attente'}"><div class="sms-pq-t"><b>${k ? 'Rappels' : 'Envois demandés'}</b> <span class="muted small">${reste.length} SMS · ${lib ? (nbFait ? `${nbFait}/${l.length} envoyés` : 'à envoyer') : 'à ' + esc(l[0].heurePaquet)}</span></div>
      ${reste.map((x) => `<div class="sms-l"><div class="corps"><span class="l1">${esc(x.patient)}</span><span class="l2">${esc(capitale(x.jour))} à ${esc(x.heure)}${x.kine ? ' · ' + esc(x.kine) : ''}</span></div>
        ${lib ? `<button class="btn sm" data-sms="${esc(x.id)}">Envoyer</button>` : ''}</div>`).join('')}</div>`;
  }).join('') : remises.length ? '' : '<div class="vide">Aucun SMS en attente.</div>') + blocAuto
    + (prets.length ? `<div class="pied"><button class="btn primary" id="smsSuivant" style="width:100%">Envoyer le suivant (${prets.length} restant${prets.length > 1 ? 's' : ''})</button></div>` : '');
  brancherSmsOnglets();
  const envoyer = async (x) => {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    let r;
    try { r = await agApi({ action: 'rappelSmsFait', id: x.id }); } catch (e) { toast(e.message, 3000); return; }
    if (r.n === 0) { toast('Ce SMS est déjà parti.', 3000); ecranRappelsSms(); return; }
    location.href = `sms:${x.tel}${ios ? '&' : '?'}body=${encodeURIComponent(x.texte)}`;
    setTimeout(() => { if (S.pile[S.pile.length - 1][0] === ecranRappelsSms) ecranRappelsSms(); }, 1500);
  };
  $$('[data-sms]').forEach((b) => b.onclick = () => envoyer(d.liste.find((x) => x.id === b.dataset.sms)));
  if ($('#smsSuivant')) $('#smsSuivant').onclick = () => envoyer(prets[0]);
  // Paquet suivant libéré à son heure : relecture chaque minute (vibration à l'arrivée d'un paquet)
  clearInterval(S.smsTimer);
  S.smsTimer = setInterval(async () => {
    if (S.pile[S.pile.length - 1][0] !== ecranRappelsSms) { clearInterval(S.smsTimer); return; }
    if (document.visibilityState !== 'visible') return;
    try { const n = await agApi({ action: 'rappelsSms' }); if (n.aEnvoyer > prets.length) { try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch {} ecranRappelsSms(); } } catch {}
  }, 60000);
}

// Onglets « En attente » et « Historique »
const smsOnglets = (n) => `<div class="onglets"><button data-sv="attente" class="${SMS_.vue === 'attente' ? 'on' : ''}">En attente${n == null ? '' : ' (' + n + ')'}</button><button data-sv="histo" class="${SMS_.vue === 'histo' ? 'on' : ''}">Historique</button></div>`;
function brancherSmsOnglets() { $$('[data-sv]').forEach((b) => b.onclick = () => { ecranRappelsSms(b.dataset.sv); window.scrollTo(0, 0); }); }
// SMS partis ou en échec, par jour d'envoi
async function ecranSmsHisto() {
  let d;
  try { d = await agApi({ action: 'rappelsHistorique' }); } catch (e) { $('#ecran').innerHTML = smsOnglets() + `<div class="notice err">${esc(e.message)}</div>`; brancherSmsOnglets(); return; }
  if (S.pile[S.pile.length - 1][0] !== ecranRappelsSms || SMS_.vue !== 'histo') return;
  entete('Rappels SMS', d.jours + ' derniers jours', true, true);
  $('#ecran').innerHTML = smsOnglets() + ([...new Set(d.liste.map((x) => x.date))].map((j) => {
    const l = d.liste.filter((x) => x.date === j), ko = l.filter((x) => x.echec).length, ok = l.length - ko;
    return `<div class="sms-paquet"><div class="sms-pq-t"><b>${j === isoAuj() ? 'Aujourd’hui' : esc(l[0].jour)}</b> <span class="muted small">${ok} envoyé${ok > 1 ? 's' : ''}${ko ? ` · <b class="rouge">${ko} échec${ko > 1 ? 's' : ''}</b>` : ''}</span></div>
      ${l.map((x) => `<div class="sms-l"><span class="sms-h">${esc(x.heure)}</span><div class="corps"><span class="l1">${esc(x.patient)}</span><span class="l2">${esc(x.detail)}</span></div>${x.sim ? `<span class="sim" title="SIM ${Number(x.sim)}">${Number(x.sim)}</span>` : ''}<span class="tag ${x.echec ? 'postop' : 'ok'}">${esc(capitale(x.etat))}</span></div>`).join('')}</div>`;
  }).join('') || '<div class="vide">Aucun SMS envoyé.</div>');
  brancherSmsOnglets();
}

demarrer();
