// Les Baux Kinés — changements du jour même
// • Rendez-vous pris, déplacé, annulé ou supprimé pour aujourd'hui : message automatique au kiné concerné, dans la messagerie,
//   et notification sur son téléphone (Web Push). Rien si le kiné a fait lui-même le changement.
// • Le PC qui enregistre le changement compare le planning du jour avant / après, quelques secondes plus tard :
//   un geste annulé aussitôt ne prévient personne. Les autres PC reçoivent le message par la synchronisation habituelle.
// • Rendez-vous déplacé : annoncé une fois qu'il n'a plus bougé pendant une minute, avec l'horaire de départ et l'horaire final.
//   Ceux qui attendent sont gardés dans JM.bouge (et sur le disque : l'application peut être fermée entre-temps).
// • Notification : texte chiffré ici pour le seul téléphone (RFC 8291) ; Google le transporte sans pouvoir le lire.
//   Clés propres à chaque téléphone, dans sa fiche (S.data.telephones[].push), partagée entre les PC du cabinet.
// • AGX.rev : numéro de version de l'agenda ; l'appli mobile attend le suivant (« attendre ») pour se mettre à jour en direct.
'use strict';

const JM = { vu: null, date: '', t: 0, delai: 5000, calme: 60000, bouge: new Map(), session: Math.random().toString(36).slice(2, 10), n: 0, attente: new Set() };

// ---------------- Planning du jour : avant / après ----------------
function jmPhoto() {
  const m = new Map();
  for (const r of agRdvDuJour(D.today())) if (r.type !== 'perso') m.set(r.id, { prat: r.praticienId, heure: r.heure, pat: r.patientId });
  return m;
}
// Rendez-vous prévus aujourd'hui (kine vide : tout le cabinet)
const jmNb = (kine) => agRdvDuJour(D.today()).filter((r) => agActif(r) && r.type !== 'perso' && (!kine || r.praticienId === kine)).length;
const JM_CLE = 'lbk-jour-bouge';
// Rendez-vous déplacés pas encore annoncés : ils gardent leur horaire de départ dans la référence
function jmReprendre() {
  clearTimeout(JM.t); JM.t = 0;
  const auj = D.today();
  if (!JM.vu) try { const s = JSON.parse(localStorage.getItem(JM_CLE) || 'null'); if (s && s.date === auj) JM.bouge = new Map(s.l); } catch {} // au démarrage
  if (JM.date && JM.date !== auj) JM.bouge = new Map();
  JM.date = auj; JM.vu = jmPhoto();
  // Changé entre-temps par l'autre PC : c'est lui qui prévient
  for (const [id, x] of [...JM.bouge]) { const r = AG.rdv.find((y) => y.id === id); if (!r || !agActif(r) || jmPlace(r) !== x.place) JM.bouge.delete(id); }
  for (const [id, x] of JM.bouge) if (x.a) JM.vu.set(id, x.a); else JM.vu.delete(id);
  if (JM.bouge.size) localStorage.setItem(JM_CLE, JSON.stringify({ date: auj, l: [...JM.bouge] })); else localStorage.removeItem(JM_CLE);
  if (JM.bouge.size) jmDans(Math.max(50, Math.min(...[...JM.bouge.values()].map((x) => x.le)) + JM.calme - Date.now()));
}
// Déplacé (heure, jour ou kiné) : à annoncer plus tard. Pris, annulé ou supprimé : tout de suite.
const jmPlace = (r) => (r ? [r.date, r.heure, r.praticienId].join('|') : '');
function jmTrier(avant, apres) {
  const t = Date.now(), bouge = new Map();
  for (const id of new Set([...avant.keys(), ...apres.keys()])) {
    const a = avant.get(id), b = apres.get(id), r = AG.rdv.find((x) => x.id === id), v = JM.bouge.get(id);
    if (a && b && a.prat === b.prat && a.heure === b.heure || !r || !agActif(r)) continue;
    if (!a && !v && !(r.histo || []).some((h) => h.q === 'dep')) continue; // nouveau rendez-vous
    const place = jmPlace(r), le = v && v.place === place ? v.le : t;
    if (t - le < JM.calme) bouge.set(id, { a: a || null, place, le });
  }
  return bouge;
}
function jmPrevoir() {
  if (!JM.vu) return;
  JM.bouge = jmTrier(JM.vu, jmPhoto()); // la minute repart à chaque nouveau déplacement
  if (JM.t && JM.du <= Date.now() + JM.delai) return;
  jmDans(JM.delai);
}
function jmDans(ms) { clearTimeout(JM.t); JM.du = Date.now() + ms; JM.t = setTimeout(() => jmVerifier().catch(() => {}), ms); }
// Qui a fait le changement : le nom noté sur le rendez-vous, sinon la personne de ce PC
function jmAuteur(r) {
  const n = String((r && (r.modifiePar || r.creePar)) || '').replace(/ \(téléphone\)$/, ''), p = n && (n === 'Secrétariat' ? { id: 'secretariat' } : msgParticipants().find((x) => x.court === n || x.nom === n));
  return p ? p.id : agMoi();
}
// Lignes à envoyer : [{ kine, par, h, texte }]
function jmDifferences(avant, apres, auj, d = new Date()) {
  const out = [], mnt = d.getHours() * 60 + d.getMinutes();
  const passe = (x) => !x || mnt - agMin(x.heure) > 30; // heure passée de plus de 30 minutes
  for (const id of new Set([...avant.keys(), ...apres.keys()])) {
    const a = avant.get(id), b = apres.get(id);
    if (a && b && a.prat === b.prat && a.heure === b.heure && a.pat === b.pat) continue;
    if (passe(a) && passe(b)) continue;
    const r = AG.rdv.find((x) => x.id === id);
    if (r && r.ical && (r.modifiePar || r.creePar) === IC_NOM) continue; // vient du calendrier du kiné : il le sait déjà
    const par = jmAuteur(r), nom = agNomPatient(agPatient((b || a).pat));
    const dire = (kine, h, texte) => out.push({ kine, par, h, texte: `${h} ${nom} : ${texte}` });
    if (!a) dire(b.prat, b.heure, 'nouveau rendez-vous');
    else if (!b) {
      if (!r) dire(a.prat, a.heure, 'supprimé');
      else if (!agActif(r)) dire(a.prat, a.heure, `annulé${{ patient: ' par le patient', cabinet: ' par le cabinet' }[agAnnulePar(r)] || ''}${r.annuleMotif ? ` (${r.annuleMotif})` : ''}`);
      else if (r.date !== auj) dire(a.prat, a.heure, `déplacé au ${D.dayShort(r.date)} à ${r.heure}${r.praticienId !== a.prat ? ' avec ' + agNomPrat(r.praticienId) : ''}`);
    } else if (a.prat !== b.prat) {
      dire(a.prat, a.heure, `confié à ${agNomPrat(b.prat)}${a.heure !== b.heure ? ' à ' + b.heure : ''}`);
      dire(b.prat, b.heure, `nouveau rendez-vous, repris de ${agNomPrat(a.prat)}`);
    } else if (a.heure !== b.heure) dire(b.prat, b.heure, `déplacé (était à ${a.heure})`);
    else dire(b.prat, b.heure, `remplace ${agNomPatient(agPatient(a.pat))}`);
  }
  return out.sort((x, y) => x.h.localeCompare(y.h));
}
async function jmVerifier() {
  if (!AG) return;
  const auj = D.today(), avant = JM.vu, memeJour = JM.date === auj;
  if (avant && memeJour) JM.bouge = jmTrier(avant, jmPhoto());
  jmReprendre();
  if (!avant || !memeJour) return;
  const groupes = new Map(), ids = new Set(msgParticipants().map((p) => p.id));
  for (const l of jmDifferences(avant, JM.vu, auj)) {
    if (l.kine === l.par || !ids.has(l.kine)) continue;
    const k = l.par + '|' + l.kine;
    if (!groupes.has(k)) groupes.set(k, { par: l.par, kine: l.kine, l: [] });
    groupes.get(k).l.push(l.texte);
  }
  if (!groupes.size) return;
  const now = agNow(), envois = [];
  for (const g of groupes.values()) {
    const l = g.l.length > 15 ? [...g.l.slice(0, 15), `… et ${g.l.length - 15} autres changements`] : g.l;
    AG.messages.push({ id: 'ms' + uid(), conv: msgConvId(g.par, g.kine), de: g.par, texte: 'Planning du jour\n' + l.map((x) => '• ' + x).join('\n'), le: now, maj: now, auto: true });
    envois.push([g.kine, g.l.length > 1 ? `Planning du jour : ${g.l.length} changements` : 'Planning du jour', l.slice(0, 6).join('\n')]);
  }
  await agEnregistrer();
  majBadgeMessages(true);
  for (const e of envois) pushKine(...e).catch(() => {});
}
// Passage à minuit : le planning du nouveau jour devient la référence
setInterval(() => { if (AG && JM.vu && JM.date !== D.today()) jmReprendre(); }, 30000);

// ---------------- Notifications sur le téléphone ----------------
const b64u = (b) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const deB64u = (s) => Uint8Array.from(atob(String(s).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const pushJoindre = (...l) => { const r = new Uint8Array(l.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of l) { r.set(x, i); i += x.length; } return r; };
const txt8 = (s) => new TextEncoder().encode(s);
const EC = { ecdh: { name: 'ECDH', namedCurve: 'P-256' }, ecdsa: { name: 'ECDSA', namedCurve: 'P-256' } };

async function pushChiffrer(abo, texte) {
  const pub = deB64u(abo.keys.p256dh), auth = deB64u(abo.keys.auth), sel = crypto.getRandomValues(new Uint8Array(16));
  const moi = await crypto.subtle.generateKey(EC.ecdh, true, ['deriveBits']), moiPub = new Uint8Array(await crypto.subtle.exportKey('raw', moi.publicKey));
  const lui = await crypto.subtle.importKey('raw', pub, EC.ecdh, false, []);
  const hkdf = async (cle, salt, info, n) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, await crypto.subtle.importKey('raw', cle, 'HKDF', false, ['deriveBits']), n * 8));
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: lui }, moi.privateKey, 256));
  const ikm = await hkdf(secret, auth, pushJoindre(txt8('WebPush: info\0'), pub, moiPub), 32);
  const cek = await hkdf(ikm, sel, txt8('Content-Encoding: aes128gcm\0'), 16), nonce = await hkdf(ikm, sel, txt8('Content-Encoding: nonce\0'), 12);
  const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']), pushJoindre(txt8(texte), new Uint8Array([2]))));
  return pushJoindre(sel, new Uint8Array([0, 0, 16, 0, moiPub.length]), moiPub, c);
}
async function pushJeton(push, url) {
  const cle = await crypto.subtle.importKey('jwk', push.prive, EC.ecdsa, false, ['sign']);
  const t = b64u(txt8(JSON.stringify({ typ: 'JWT', alg: 'ES256' }))) + '.' + b64u(txt8(JSON.stringify({ aud: new URL(url).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'https://aucunlien34.github.io/les-baux-kines/' })));
  return t + '.' + b64u(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, cle, txt8(t)));
}
// Rend le code de réponse du service de notifications (0 : pas d'Internet)
async function pushTel(tel, titre, texte) {
  const p = tel.push;
  let t = String(texte);
  while (txt8(t).length > 2500) t = t.slice(0, -100) + '…';
  const corps = await pushChiffrer(p.abo, JSON.stringify({ titre, texte: t }));
  let bin = ''; for (const x of corps) bin += String.fromCharCode(x);
  const r = await api.pushSend({ url: p.abo.endpoint, corps: btoa(bin), autorisation: `vapid t=${await pushJeton(p, p.abo.endpoint)}, k=${p.cle}` }).catch(() => ({ code: 0 }));
  // Abonnement périmé (appli désinstallée, notifications coupées)
  if ([404, 410].includes(r.code)) { const f = telFiche(tel.id); if (f && f.push && f.push.abo && f.push.abo.endpoint === p.abo.endpoint) { f.push = { ...f.push, abo: null }; await persist(); } }
  return r.code;
}
async function pushKine(kine, titre, texte, essai = 0) {
  for (const t of (S.data.telephones || []).filter((x) => x.moi === kine && x.push && x.push.abo)) {
    const code = await pushTel(t, titre, texte);
    if ((code === 0 || code >= 500 || code === 429) && essai < 3) setTimeout(() => { const f = telFiche(t.id); if (f && f.push && f.push.abo) pushTel(f, titre, texte).catch(() => {}); }, 60000);
  }
}
async function pushMobile(d) {
  const t = telFiche(d.telephoneId);
  if (!t) throw new Error('Téléphone pas encore connu de ce PC : réessayez dans un instant.');
  if (d.action === 'pushCle') {
    if (!t.push || !t.push.cle) {
      const k = await crypto.subtle.generateKey(EC.ecdsa, true, ['sign']);
      t.push = { cle: b64u(await crypto.subtle.exportKey('raw', k.publicKey)), prive: await crypto.subtle.exportKey('jwk', k.privateKey), abo: null };
      await persist();
    }
    return { cle: t.push.cle };
  }
  if (d.action === 'pushAbo') {
    const a = d.abo, neuf = a && /^https?:\/\//.test(a.endpoint || '') && a.keys && a.keys.p256dh && a.keys.auth ? { endpoint: String(a.endpoint).slice(0, 1000), keys: { p256dh: String(a.keys.p256dh), auth: String(a.keys.auth) } } : null;
    if (a && !neuf) throw new Error('Abonnement aux notifications invalide.');
    if (!t.push && !neuf) return { ok: true };
    if (!t.push) throw new Error('Réessayez : clé absente.');
    if (JSON.stringify(t.push.abo || null) !== JSON.stringify(neuf)) { t.push = { ...t.push, abo: neuf }; await persist(); }
    return { ok: true };
  }
  if (d.action === 'pushTest') {
    if (!t.push || !t.push.abo) throw new Error('Notifications pas encore activées.');
    const code = await pushTel(t, 'Les Baux Kinés', 'Notifications activées : vous serez prévenu des changements du jour.');
    if (code < 200 || code > 299) throw new Error(code ? `Le service de notifications a refusé l’envoi (${code}).` : 'Le PC n’a pas pu joindre le service de notifications (Internet ?).');
    return { ok: true };
  }
  throw new Error('Requête de notification inconnue.');
}

// ---------------- Mise à jour en direct de l'appli mobile ----------------
const jmRev = () => JM.session + '.' + JM.n;
function jmChange() { JM.n++; for (const f of [...JM.attente]) f(); }
// Répond dès que l'agenda change, ou au bout de 20 secondes
function jmAttendre(d) {
  if (d.rev !== jmRev()) return Promise.resolve({ rev: jmRev() });
  return new Promise((ok) => {
    const fin = () => { clearTimeout(t); JM.attente.delete(fin); ok({ rev: jmRev() }); };
    const t = setTimeout(fin, 20000);
    JM.attente.add(fin);
  });
}
