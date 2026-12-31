// Synchronisation entre les PC du cabinet.
//  1) Méthode principale : PC associés (code à 5 chiffres), échanges directs et chiffrés sur le réseau local
//     (host/Reseau.cs). Aucun identifiant Windows, rien ne passe par Internet.
//  2) Autre méthode : dossier partagé (NAS…) contenant « les-baux-kines-partage.json ».
// Quand : au démarrage, quand un PC associé apparaît sur le réseau, après chaque modification,
// toutes les 2 minutes et au retour sur la fenêtre.
// Fusion fiche par fiche : la modification la plus récente l'emporte (champ « maj ») ;
// les suppressions sont notées (« supprimes ») pour être reportées sur l'autre PC.
// Les réglages propres à chaque PC (dossiers, ouverture du PDF, mises à jour…) ne sont pas partagés.
'use strict';

const SYNC = {
  COLL: ['personnes', 'contrats', 'absences', 'domiciles', 'contratsArchives', 'telephones'],
  PARTAGES: ['retro', 'rayon', 'faitA', 'departement', 'agenda', 'rappels', 'relaisActif', 'relaisDomaine'], // valeurs par défaut communes au cabinet (et réglages de l'agenda)
  hashes: new Map(),
  plat: new Map(),
  busy: false, again: false, timer: null, lastFocus: 0,
};

const syncSansMaj = (x) => { const { maj, ...r } = x; return JSON.stringify(r); };
// Réglages communs, un par un : { chemin: valeur }. Les horaires sont rangés kiné par kiné, les créneaux un à un : changer un réglage
// sur un PC n'efface jamais ce que l'autre PC vient de changer ailleurs. S.data.settingsMajs : { chemin: date } (gardée aussi pour un réglage retiré)
const SYNC_LISTES = ['creneaux', 'multiples', 'journees'];
const syncTrier = (x) => (Array.isArray(x) ? x.map(syncTrier) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, syncTrier(x[k])])) : x);
const syncTexte = (x) => JSON.stringify(syncTrier(x));
function syncPlat(partage) {
  const o = {};
  for (const k of SYNC.PARTAGES) {
    const v = partage && partage[k];
    if (k !== 'agenda' && k !== 'rappels') { o[k] = v ?? ''; continue; }
    if (!v || typeof v !== 'object') continue;
    for (const [a, b] of Object.entries(v)) {
      if (b === undefined) continue;
      if (k === 'agenda' && a === 'horaires') for (const [t, h] of Object.entries(b || {})) o['agenda/horaires/' + t] = h;
      else if (k === 'agenda' && SYNC_LISTES.includes(a) && Array.isArray(b)) for (const x of b) o[`agenda/${a}/${x.id || syncTexte(x)}`] = x;
      else o[k + '/' + a] = b;
    }
  }
  return o;
}
function syncRanger(plat) {
  const o = {};
  for (const [p, v] of Object.entries(plat)) {
    const [k, a, ...r] = p.split('/');
    if (a === undefined) { o[k] = v; continue; }
    o[k] = o[k] || {};
    if (k === 'agenda' && a === 'horaires') (o[k].horaires = o[k].horaires || {})[r.join('/')] = v;
    else if (k === 'agenda' && SYNC_LISTES.includes(a)) (o[k][a] = o[k][a] || []).push(v);
    else o[k][a] = v;
  }
  return o;
}
// Dates de chaque réglage ; données d'avant la 2.33.0 : la date commune, sauf pour les réglages vides
const syncMajs = (part, plat) => part.settingsMajs || Object.fromEntries(Object.entries(plat).map(([p, v]) => [p, v === '' ? '' : part.settingsMaj || '']));
function syncReglages(L, R) {
  const a = syncPlat(L.partage), b = syncPlat(R.partage), ma = syncMajs(L, a), mb = syncMajs(R, b), plat = {}, majs = {};
  for (const p of new Set([...Object.keys(a), ...Object.keys(ma), ...Object.keys(b), ...Object.keys(mb)])) {
    const ta = ma[p] || '', tb = mb[p] || '', x = a[p], y = b[p];
    // À date égale : un réglage présent l'emporte sur un réglage absent, puis choix identique sur les deux PC
    const distant = tb > ta || (tb === ta && y !== undefined && (x === undefined || syncTexte(y) > syncTexte(x)));
    const v = distant ? y : x;
    if (v !== undefined) plat[p] = v;
    majs[p] = tb > ta ? tb : ta;
  }
  return { plat, majs };
}

const syncPartage = (st) => Object.fromEntries(SYNC.PARTAGES.map((k) => [k, (st && st[k]) ?? '']));

// État de référence (après chargement ou synchronisation) : sert à repérer ce qui change ensuite
function syncSnapshot() {
  SYNC.hashes = new Map();
  for (const c of SYNC.COLL) for (const x of S.data[c] || []) SYNC.hashes.set(c + ':' + x.id, syncSansMaj(x));
  const plat = syncPlat(syncPartage(S.data.settings));
  if (!S.data.settingsMajs) S.data.settingsMajs = syncMajs({ settingsMaj: S.data.settingsMaj }, plat);
  SYNC.plat = new Map(Object.entries(plat).map(([p, v]) => [p, syncTexte(v)]));
  if (typeof anPrendreAbsences === 'function') anPrendreAbsences();
}

// Avant chaque enregistrement : horodate les fiches modifiées, note les fiches supprimées
function syncStamp() {
  const now = new Date().toISOString();
  const vus = new Set();
  for (const c of SYNC.COLL) for (const x of S.data[c] || []) {
    const k = c + ':' + x.id, h = syncSansMaj(x);
    vus.add(k);
    if (SYNC.hashes.get(k) !== h) { x.maj = now; SYNC.hashes.set(k, h); }
  }
  for (const k of [...SYNC.hashes.keys()]) {
    if (!vus.has(k)) { S.data.supprimes[k.slice(k.indexOf(':') + 1)] = now; SYNC.hashes.delete(k); }
  }
  const plat = syncPlat(syncPartage(S.data.settings));
  S.data.settingsMajs = S.data.settingsMajs || {};
  for (const p of new Set([...Object.keys(plat), ...SYNC.plat.keys()])) {
    const t = p in plat ? syncTexte(plat[p]) : undefined;
    if (t === SYNC.plat.get(p)) continue;
    S.data.settingsMajs[p] = S.data.settingsMaj = now;
    if (t === undefined) SYNC.plat.delete(p); else SYNC.plat.set(p, t);
  }
}

// Partie partagée d'un jeu de données (local : réglages communs tirés des paramètres)
function syncPart(o) {
  const r = {};
  for (const c of SYNC.COLL) r[c] = o[c] || [];
  r.memo = o.memo || {};
  r.supprimes = o.supprimes || {};
  r.partage = o.partage || syncPartage(o.settings || {});
  r.settingsMaj = o.settingsMaj || '';
  if (o.settingsMajs) r.settingsMajs = o.settingsMajs;
  r.fusionnes = o.fusionnes || {}; // fiches réunies : { ancien identifiant: fiche gardée }
  return r;
}

// Forme comparable (indépendante de l'ordre des listes)
function syncCanon(part) {
  const r = { ...part };
  for (const c of SYNC.COLL) r[c] = [...part[c]].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return syncTexte(r);
}

function syncMerge(local, remote) {
  const L = syncPart(local), R = syncPart(remote);
  const supp = { ...R.supprimes };
  for (const [id, t] of Object.entries(L.supprimes)) if (!supp[id] || t > supp[id]) supp[id] = t;
  const out = { ...local, supprimes: supp };
  for (const c of SYNC.COLL) {
    const m = new Map();
    // À date égale avec un contenu différent : même choix sur les deux PC, sinon ils resteraient différents
    for (const x of [...R[c], ...L[c]]) {
      const cur = m.get(x.id), a = x.maj || '', b = (cur && cur.maj) || '';
      if (!cur || a > b || (a === b && syncTexte(x) >= syncTexte(cur))) m.set(x.id, x);
    }
    // Supprimé sur un PC : retiré, sauf si la fiche a été modifiée après la suppression
    out[c] = [...m.values()].filter((x) => !(supp[x.id] && supp[x.id] >= (x.maj || '')));
  }
  out.memo = { ...R.memo };
  for (const [k, v] of Object.entries(L.memo)) {
    const r = out.memo[k];
    if (!r || (v.savedAt || '') >= (r.savedAt || '')) out.memo[k] = v;
  }
  out.settings = { ...local.settings };
  const { plat, majs } = syncReglages(L, R);
  Object.assign(out.settings, syncRanger(plat));
  out.settingsMajs = majs;
  out.settingsMaj = R.settingsMaj > L.settingsMaj ? R.settingsMaj : L.settingsMaj;
  out.fusionnes = { ...R.fusionnes, ...L.fusionnes };
  return out;
}

// --------------------------------------------------------------------
// Doublons : même personne saisie sur deux PC avant l'association (identifiants différents),
// même contrat en double. Fusion déterministe (même résultat sur chaque PC) :
//  - fiches : même rôle + même nom + même prénom → une seule fiche (plus petit identifiant),
//    champs vides complétés par les autres ; les contrats, absences, soins à domicile et
//    conditions mémorisées sont rattachés à la fiche gardée ;
//  - contrats : même titulaire, même remplaçant, mêmes dates → un seul (le signé, sinon le plus récent).
// Les fiches et contrats retirés sont notés comme supprimés pour disparaître aussi sur l'autre PC.
// Renvoie le nombre de doublons fusionnés.
// --------------------------------------------------------------------
// Réglages de l'agenda d'un kiné dont les deux fiches ont été réunies : horaires, créneaux, séances, calendrier
function syncReattacher(data) {
  const al = data.fusionnes || {}, st = data.settings || {}, re = (id) => { for (let i = 0; al[id] && i < 9; i++) id = al[id]; return id; };
  if (!Object.keys(al).length) return;
  if (st.moi) st.moi = re(st.moi);
  if (st.messagerieMoi) st.messagerieMoi = re(st.messagerieMoi);
  for (const t of data.telephones || []) if (t.moi && re(t.moi) !== t.moi) { t.moi = re(t.moi); t.maj = new Date().toISOString(); }
  const a = st.agenda;
  if (!a || typeof a !== 'object') return;
  const avant = syncPlat(syncPartage(st)), majs = data.settingsMajs || (data.settingsMajs = syncMajs({ settingsMaj: data.settingsMaj }, avant)), n = { ...a };
  if (a.horaires) {
    n.horaires = {};
    const le = {};
    for (const [t, h] of Object.entries(a.horaires)) { const k = re(t), d = majs['agenda/horaires/' + t] || ''; if (!(k in n.horaires) || d > le[k] || (d === le[k] && t === k)) { n.horaires[k] = h; le[k] = d; } }
  }
  if (a.masques) n.masques = a.masques.filter((t) => !al[t]);
  for (const l of SYNC_LISTES) if (a[l]) n[l] = a[l].map((x) => (x.prat && re(x.prat) !== x.prat ? { ...x, prat: re(x.prat) } : x));
  if (a.materiels) n.materiels = a.materiels.map((m) => (m.seances ? { ...m, seances: m.seances.map((x) => (x.prat ? { ...x, prat: re(x.prat) } : x)) } : m));
  if (a.ical && a.ical.liens) n.ical = { ...a.ical, liens: a.ical.liens.map((x) => (x.kine ? { ...x, kine: re(x.kine) } : x)) };
  const apres = syncPlat(syncPartage({ ...st, agenda: n })), now = new Date().toISOString();
  let change = false;
  for (const p of new Set([...Object.keys(avant), ...Object.keys(apres)])) if (syncTexte(avant[p]) !== syncTexte(apres[p])) { majs[p] = now; change = true; }
  if (change) { st.agenda = n; data.settingsMaj = now; }
}

function dedoublonner(data) {
  const now = new Date().toISOString();
  const nk = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  data.supprimes = data.supprimes || {};
  let n = 0;
  // 1) Fiches
  const groupes = new Map();
  for (const p of data.personnes || []) {
    if (!nk(p.nom)) continue;
    const k = p.role + '|' + nk(p.nom) + '|' + nk(p.prenom);
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push(p);
  }
  const remap = {};
  for (const g of groupes.values()) {
    if (g.length < 2) continue;
    const id = g.map((p) => p.id).sort()[0];
    const recents = [...g].sort((a, b) => (b.maj || '').localeCompare(a.maj || '') || String(a.id).localeCompare(String(b.id)));
    const fiche = { ...recents[0] };
    for (const autre of recents.slice(1)) for (const [k, v] of Object.entries(autre)) {
      if (k === 'archive') continue;
      if ((fiche[k] === undefined || fiche[k] === '' || fiche[k] === null) && v !== '' && v != null) fiche[k] = v;
    }
    // Archivée seulement si toutes les fiches l'étaient
    if (g.some((p) => !p.archive)) delete fiche.archive;
    fiche.id = id; fiche.maj = now;
    for (const p of g) if (p.id !== id) { remap[p.id] = id; data.supprimes[p.id] = now; n++; }
    data.personnes = data.personnes.filter((p) => !g.includes(p) || p === recents[0]);
    data.personnes[data.personnes.indexOf(recents[0])] = fiche;
  }
  const re = (id) => remap[id] || id;
  if (Object.keys(remap).length) {
    for (const c of [...(data.contrats || []), ...(data.contratsArchives || [])]) {
      if (remap[c.titulaireId] || remap[c.remplacantId]) { c.titulaireId = re(c.titulaireId); c.remplacantId = re(c.remplacantId); c.maj = now; }
    }
    for (const a of data.absences || []) if (remap[a.titulaireId]) { a.titulaireId = re(a.titulaireId); a.maj = now; }
    for (const x of data.domiciles || []) {
      let ch = false;
      for (const j of Object.keys(x.jours || {})) if (remap[x.jours[j]]) { x.jours[j] = re(x.jours[j]); ch = true; }
      if (ch) x.maj = now;
    }
    const memo = {};
    for (const [k, v] of Object.entries(data.memo || {})) {
      const k2 = k.split('|').map(re).join('|');
      if (!memo[k2] || (v.savedAt || '') > (memo[k2].savedAt || '')) memo[k2] = v;
    }
    data.memo = memo;
    data.fusionnes = { ...(data.fusionnes || {}), ...remap };
  }
  syncReattacher(data);
  // 2) Contrats
  const parCle = new Map();
  for (const c of data.contrats || []) {
    if (!c.debut || !c.fin) continue;
    const k = [c.titulaireId, c.remplacantId, c.debut, c.fin].join('|');
    if (!parCle.has(k)) parCle.set(k, []);
    parCle.get(k).push(c);
  }
  for (const g of parCle.values()) {
    if (g.length < 2) continue;
    g.sort((a, b) => (!!b.signe - !!a.signe) || (!!b.fichier - !!a.fichier) || (b.createdAt || '').localeCompare(a.createdAt || '') || String(a.id).localeCompare(String(b.id)));
    const garde = g[0];
    for (const c of g.slice(1)) {
      if (!garde.signe && c.signe) { garde.signe = c.signe; garde.signeLe = c.signeLe; garde.maj = now; }
      data.supprimes[c.id] = now; n++;
    }
    data.contrats = data.contrats.filter((c) => !g.includes(c) || c === garde);
  }
  return n;
}

// Intègre des données reçues ; renvoie true si quelque chose a changé ici
async function fusionner(remote) {
  const merged = syncMerge(S.data, remote);
  dedoublonner(merged);
  if (syncCanon(syncPart(merged)) === syncCanon(syncPart(S.data))) return false;
  S.data = merged;
  syncSnapshot();
  await api.saveData(S.data);
  if (typeof agReattacher === 'function') await agReattacher();
  pousserTelephones();
  rendreSansSaut(); // fenêtre de saisie ouverte : à sa fermeture
  return true;
}

const lanPeers = () => (S.lan && S.lan.peers) || [];
const syncActive = () => !!(S.data && (S.data.settings.syncDir || lanPeers().length));

// ---------------- Reprise d'un PC par l'autre ----------------
// Joint à chaque synchronisation : adresses de ce PC (données aux téléphones, qui basculent seuls) et état du téléphone des SMS ici.
// Gardé sur ce PC : les adresses de l'autre servent encore quand il est en panne.
const PC_CLE = 'lbk-pcs';
const pcConnus = () => { try { return JSON.parse(localStorage.getItem(PC_CLE) || '{}'); } catch { return {}; } };
const pcMoi = () => ({ id: (S.lan && S.lan.id) || '', hotes: (S.lan && S.lan.hotes) || [], sms: typeof rpEtatPartage === 'function' ? rpEtatPartage() : null, mail: mpcEtat(), version: (S.info && S.info.version) || '', smsAppli: (S.info && S.info.smsAppli) || '' });
function pcNoter(x) {
  if (!x || !x.id) return;
  const t = pcConnus();
  t[x.id] = { hotes: (Array.isArray(x.hotes) ? x.hotes : []).map(String).slice(0, 6), sms: x.sms || null, le: Date.now() };
  localStorage.setItem(PC_CLE, JSON.stringify(t));
  mpcRecevoir(x.id, x.mail);
  mjRecevoir(x);
}
// Adresses des PC associés, sans celles de ce PC
function pcHotes() {
  const t = pcConnus(), port = (S.lan && S.lan.port) || 47812, l = [];
  for (const p of lanPeers()) { if (t[p.id]) l.push(...t[p.id].hotes); if (p.addr && !(t[p.id] && t[p.id].hotes.length)) l.push(/:\d+$/.test(p.addr) ? p.addr : p.addr + ':' + port); }
  return [...new Set(l)].filter((h) => !((S.lan && S.lan.hotes) || []).includes(h));
}
// Rien à l'écran tant que tous les PC répondent. Une notification si l'un disparaît sans avoir été fermé.
const PC_DITS = new Set();
const pcAbsents = () => lanPeers().filter((p) => p.absent);
async function pcPresence() {
  await majLanStatus();
  const l = pcAbsents();
  for (const id of [...PC_DITS]) if (!l.some((p) => p.id === id)) PC_DITS.delete(id);
  for (const p of l) {
    if (PC_DITS.has(p.id)) continue;
    PC_DITS.add(p.id);
    if (!p.fermeA && p.seenAt) api.notifier(pcSeul() ? 'Ce PC n’est plus sur le réseau' : `${p.name} ne répond plus`, `Dernier contact à ${heure(new Date(p.seenAt))}.${pcSeul() ? ' Vérifiez le câble ou le Wi-Fi.' : (mpcAutre() || {}).id === p.id ? ' Ce PC prend le relais, sauf pour les e-mails.' : ' Ce PC prend le relais.'}`, true).catch(() => {});
  }
  renderSyncBadge();
  if (S.view === 'parametres') renderSyncSection();
}
const pcSeul = () => !!(S.lan && S.lan.hotes && !S.lan.hotes.length);

// Avertissement quand ce PC ne peut pas recevoir (téléphones, appli SMS, autres PC). '' si tout va bien.
function avertEcouteHTML(st) {
  if (!st || !st.listenError) return '';
  if (st.listenBusy) return `<div class="notice warn" data-avert-ecoute>Les téléphones et l’appli SMS ne peuvent pas joindre ce PC : le port ${esc(String(st.tcpPort))} est encore occupé, souvent par un reste de l’ancienne version après une mise à jour. <b>Fermez complètement l’application puis rouvrez-la</b> ; si le message revient, redémarrez le PC.</div>`;
  return `<div class="notice warn" data-avert-ecoute>${esc(st.listenError)}. Les téléphones et les autres PC ne peuvent pas joindre ce PC : autorisez « Les Baux Kinés » dans le pare-feu.</div>`;
}

async function majLanStatus() {
  try { S.lan = await api.lanStatus(); } catch (e) { S.lan = null; }
  return S.lan;
}

// Dossier partagé (autre méthode)
async function syncDossier(dir) {
  syncStamp();
  const txt = await api.syncRead(dir);
  const remote = txt ? JSON.parse(txt) : {};
  if (txt && remote.format !== 'les-baux-kines-partage') throw new Error('Le fichier du dossier partagé n’est pas un fichier Les Baux Kinés.');
  const recu = await fusionner(remote);
  const part = syncPart(S.data);
  if (!txt || syncCanon(part) !== syncCanon(syncPart(remote))) {
    const shared = { ...remote, format: 'les-baux-kines-partage', version: 1, ...part, majPar: S.info.machine || '', majLe: new Date().toISOString() };
    await api.syncWrite(dir, JSON.stringify(shared));
  }
  return recu;
}

// PC associé : on envoie nos données, il fusionne et renvoie le résultat, qu'on fusionne à notre tour
// L'agenda (agenda.js) voyage avec : seulement ses changements depuis le dernier échange avec ce PC.
async function syncPC(peer) {
  syncStamp();
  const part = syncPart(S.data);
  const pq = agendaPaquet(peer.id);
  if (pq) part.agenda = pq;
  part.pc = pcMoi();
  const rep = JSON.parse(await api.lanSync(peer.id, JSON.stringify(part)));
  pcNoter(rep.pc);
  const agRecu = rep.agenda ? agendaRecevoir(peer.id, rep.agenda, true) : false;
  return (await fusionner(rep)) || agRecu;
}

async function synchroniser({ manuel = false } = {}) {
  if (!S.data) return;
  await majLanStatus();
  const dir = S.data.settings.syncDir, peers = lanPeers();
  if (!dir && !peers.length) {
    if (manuel) toast('Associez d’abord l’autre PC (Paramètres → Synchronisation → Associer un PC).');
    renderSyncBadge();
    return;
  }
  if (SYNC.busy) { SYNC.again = true; return; }
  SYNC.busy = true;
  await mpcPreparer().catch(() => {});
  S.sync = { ...(S.sync || {}), busy: true };
  S.syncPeers = S.syncPeers || {};
  renderSyncBadge();
  let reussis = 0, recu = false;
  const erreurs = [], horsLigne = [];
  if (dir) {
    try { recu = (await syncDossier(dir)) || recu; reussis++; }
    catch (e) { erreurs.push('Dossier partagé : ' + e.message); }
  }
  for (const peer of peers) {
    try {
      recu = (await syncPC(peer)) || recu; reussis++;
      S.syncPeers[peer.id] = { ok: true, at: new Date() };
    } catch (e) {
      S.syncPeers[peer.id] = { ok: false, at: new Date(), error: e.message };
      // PC qui vient de s'arrêter : la surveillance (pcPresence) le dira s'il ne revient pas
      if (!peer.online || (/injoignable/.test(e.message) && !/délai dépassé|associé|prête|à temps/.test(e.message))) horsLigne.push(peer.name); else erreurs.push(`${peer.name} : ${e.message}`);
    }
  }
  S.sync = { ok: reussis > 0 && !erreurs.length, at: new Date(), error: erreurs.join(' ; '), recu, horsLigne, reussis };
  if (!reussis && !erreurs.length) S.sync.ok = null; // seulement des PC éteints : ce n'est pas une erreur
  if (manuel) {
    if (erreurs.length) toast('Synchronisation incomplète : ' + erreurs.join(' ; '), 'err');
    else if (!reussis) toast(`${horsLigne.join(', ')} hors ligne (éteint ?) : la synchronisation se fera dès son retour sur le réseau.`);
    else toast(recu ? 'Synchronisation faite : données de l’autre PC reçues.' : 'Synchronisation faite : tout est à jour.', 'ok');
  }
  SYNC.busy = false;
  renderSyncBadge();
  if (S.view === 'parametres') renderSyncSection();
  if (SYNC.again) { SYNC.again = false; setTimeout(() => synchroniser(), 500); }
}

// Après une modification : synchronisation quelques secondes plus tard (regroupe les saisies rapprochées)
function planSync() {
  if (!syncActive()) return;
  // Des changements sans pause (rappels envoyés à la suite) ne retardent pas la synchronisation de plus de 4 secondes
  const t = Date.now();
  if (!SYNC.depuis) SYNC.depuis = t;
  clearTimeout(SYNC.timer);
  SYNC.timer = setTimeout(() => { SYNC.depuis = 0; synchroniser(); }, Math.min(1500, Math.max(0, SYNC.depuis + 4000 - t)));
}

const heure = (d) => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

function syncStatusHTML() {
  const s = S.sync;
  if (!syncActive()) return '<span class="muted">Pas de synchronisation : aucun PC associé.</span>';
  if (!s || !s.at) return '<span class="muted">Synchronisation en cours…</span>';
  if (s.ok === null) return `<span class="muted">Dernière tentative à ${esc(heure(s.at))} : ${esc(s.horsLigne.join(', '))} hors ligne.</span>`;
  return s.ok ? `<span style="color:var(--ok)">✓ Synchronisé à ${esc(heure(s.at))}</span>`
    : `<span style="color:var(--danger)">Échec à ${esc(heure(s.at))} : ${esc(s.error)}</span>`;
}

function renderSyncBadge() {
  const b = $('#syncBadge');
  if (!b) return;
  const s = S.sync || {}, abs = pcAbsents(), quand = (p) => { const t = p.fermeA || p.seenAt; return t ? `${p.fermeA ? 'Fermé' : 'Dernier contact'} ${t.slice(0, 10) === D.today() ? '' : 'le ' + D.fr(t.slice(0, 10)).slice(0, 5) + ' '}à ${heure(new Date(t))}` : 'Pas vu depuis l’ouverture de ce PC'; };
  // Un essai en cours garde l'alerte précédente affichée
  if (s.busy && !abs.length) return;
  b.hidden = !syncActive() || (!abs.length && s.ok !== false);
  if (b.hidden) return;
  b.className = 'sync-badge ko';
  b.textContent = pcSeul() && abs.length ? '⚠ Ce PC n’est plus sur le réseau' : abs.length ? `⚠ ${abs.map((p) => p.name).join(', ')} ${abs.length > 1 ? 'absents' : abs[0].fermeA ? 'fermé' : 'ne répond pas'}` : '⚠ Synchro impossible';
  b.title = (abs.length ? abs.map((p) => `${p.name} : ${quand(p).toLowerCase()}`).join('\n') : s.error) + '\nCliquez pour réessayer.';
}

// --------------------------------------------------------------------
// Paramètres : PC associés, association par code
// --------------------------------------------------------------------
function syncSectionHTML(w) {
  return `
    <section class="card"><h3>PC associés</h3>
      <p class="muted small pm-intro">Les PC du cabinet partagent l’agenda, l’annuaire, les contrats et le planning, automatiquement après chaque modification.</p>
      <div id="lanBox"><span class="muted">Chargement…</span></div>
      <div class="row" style="margin-top:12px;flex-wrap:wrap">
        <button class="btn primary" data-pair>Associer un PC…</button>
        <button class="btn" data-syncnow>Synchroniser maintenant</button>
        <span id="syncState">${syncStatusHTML()}</span></div>
      <details class="pm-plus aide"><summary>Qu’est-ce qui est échangé ?</summary>
        <p>L’agenda des rendez-vous et ses patients, l’annuaire, l’historique des contrats, le planning des absences, les soins à domicile et les valeurs par défaut. L’échange est chiffré et direct entre les PC, sur le réseau local : rien ne passe par Internet.</p>
        <p>Les PDF ne sont pas échangés. Pour les ouvrir depuis tous les PC, placez le dossier de rangement des contrats dans un dossier commun.</p></details>
    </section>
    <section class="card"><h3>En cas de problème</h3>
      <div class="pm-ligne"><div><b>Les PC ne se voient pas</b><div class="muted small aide">Autorise Les Baux Kinés dans le pare-feu Windows de ce PC (accord administrateur demandé).</div></div>
        <div class="pm-act"><button class="btn" data-parefeu>Réparer le pare-feu…</button></div></div>
      <details class="pm-plus" ${w.syncDir ? 'open' : ''}><summary>Autre méthode : dossier partagé (NAS, partage Windows)</summary>
        <div class="field" style="margin-top:10px"><span>Dossier partagé</span>
          <div class="row"><input type="text" readonly value="${esc(w.syncDir)}" placeholder="Aucun" style="flex:1">
            <button class="btn" data-sync>Choisir…</button>
            ${w.syncDir ? '<button class="btn" data-nosync>Ne plus utiliser</button>' : ''}</div>
          <span class="hint">Facultatif, en plus ou à la place des PC associés. Choisissez le même dossier sur chaque PC.</span></div>
      </details>
    </section>`;
}

async function renderSyncSection() {
  const box = $('#lanBox');
  if (!box) return;
  const st = await majLanStatus();
  if (!$('#lanBox')) return;
  if (!st) { box.innerHTML = '<div class="notice warn">Module réseau indisponible.</div>'; return; }
  const ici = `<div class="muted small" style="margin-bottom:8px">Ce PC : <b>${esc(st.name)}</b>${st.addresses.length ? ` (${esc(st.addresses.join(', '))})` : ''}</div>`;
  const err = st.listenError ? `<div style="margin-bottom:8px">${avertEcouteHTML(st)}</div>` : '';
  const sp = S.syncPeers || {};
  box.innerHTML = ici + err + (st.peers.length ? `<div class="table-wrap"><table class="list" style="min-width:0"><tbody>
      ${st.peers.map((p) => {
        const r = sp[p.id];
        return `<tr><td><b>${esc(p.name)}</b> <span class="tag ${p.online ? 'ok' : 'grey'}">${p.online ? 'en ligne' : 'hors ligne'}</span>
            <div class="muted small">${esc(p.addr || '')}${p.pairedAt ? ` · associé le ${esc(D.fr(p.pairedAt.slice(0, 10)))}` : ''}${!p.online && p.seenAt ? ` · vu pour la dernière fois à ${esc(heure(new Date(p.seenAt)))}` : ''}</div></td>
          <td class="small">${r ? (r.ok ? `<span style="color:var(--ok)">✓ synchronisé à ${esc(heure(r.at))}</span>` : `<span class="muted">${esc(r.error)}</span>`) : ''}</td>
          <td><div class="acts"><button class="btn sm danger" data-unpair="${esc(p.id)}">Dissocier</button></div></td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="notice info">Aucun PC associé. Cliquez sur « Associer un PC… » sur les deux PC.</div>');
  $$('[data-unpair]', box).forEach((b) => b.onclick = async () => {
    const p = st.peers.find((x) => x.id === b.dataset.unpair);
    if (!await ask({ title: 'Dissocier ce PC ?', message: `<b>${esc(p.name)}</b> ne sera plus synchronisé avec ce PC. Les données déjà reçues sont conservées.<br>Faites aussi « Dissocier » sur l’autre PC.`, ok: 'Dissocier', danger: true })) return;
    await api.lanUnpair(p.id);
    renderSyncSection(); renderSyncBadge();
  });
  const st2 = $('#syncState'); if (st2) st2.innerHTML = syncStatusHTML();
}

function bindSyncSection(main) {
  $('[data-pair]', main).onclick = () => ouvrirAssociation();
  $('[data-syncnow]', main).onclick = () => synchroniser({ manuel: true });
  $('[data-parefeu]', main).onclick = () => reparerPareFeu();
  renderSyncSection();
}

// Pare-feu : à faire sur chaque PC du cabinet
async function reparerPareFeu() {
  if (!await ask({ title: 'Réparer le pare-feu de ce PC ?',
    message: 'Les règles du pare-feu Windows concernant Les Baux Kinés (y compris d’éventuels blocages) sont remplacées par des autorisations pour la synchronisation (ports 47811 et 47812, réseaux privés et publics).<br><br>Windows va demander l’accord administrateur : répondez <b>Oui</b>.<br>Faites-le aussi sur l’autre PC.',
    ok: 'Réparer' })) return;
  toast('Réglage du pare-feu en cours…');
  let r;
  try { r = await api.lanFirewall(); } catch (e) { r = e.message; }
  if (r === true) {
    toast('Pare-feu réglé sur ce PC. Faites de même sur l’autre PC si besoin.', 'ok');
    api.lanAnnounce().catch(() => {});
    setTimeout(() => synchroniser({ manuel: true }), 1500);
  } else if (r === 'annule') toast('Réglage annulé (accord administrateur refusé).', 'err');
  else toast('Le pare-feu n’a pas pu être réglé : ' + r, 'err');
}

async function ouvrirAssociation() {
  let pin;
  try { pin = await api.lanStartPairing(); } catch (e) { return toast('Association impossible : ' + e.message, 'err'); }
  let timer = null, fini = false;
  const m = modal({
    title: 'Associer un PC',
    body: `
      <div class="pair-grid">
        <div class="pair-pin"><div class="muted small">Code de ce PC</div><div class="pin">${esc(pin.slice(0, 2))} ${esc(pin.slice(2))}</div>
          <div class="muted small">À taper sur l’autre PC.<br>Valable 10 minutes, tant que cette fenêtre est ouverte.</div></div>
        <div>
          <p style="margin-top:0">Sur l’autre PC, ouvrez aussi <b>Paramètres → Associer un PC</b>. Puis, sur <b>un seul</b> des deux PC, choisissez l’autre dans la liste et tapez <b>son</b> code.</p>
          <div class="muted small" style="font-weight:600;margin-bottom:6px">PC détectés sur le réseau</div>
          <div id="pairList"><span class="muted small">Recherche…</span></div>
          <details style="margin-top:10px"><summary class="muted small" style="cursor:pointer">L’autre PC n’apparaît pas ?</summary>
            <p class="small muted">Vérifiez qu’il est allumé, sur le même réseau, avec cette fenêtre ouverte et Les Baux Kinés autorisé dans le pare-feu. Vous pouvez aussi saisir son adresse IP (affichée dans ses Paramètres) :</p>
            <div class="row"><input type="text" id="pairAddr" placeholder="ex. 192.168.1.20" style="flex:1"><button class="btn" data-manual>Associer…</button></div>
          </details>
        </div>
      </div>`,
    footer: '<button class="btn" data-c>Fermer</button>',
    onClose: () => { fini = true; clearInterval(timer); window.removeEventListener('lbk:lan:paired', onPaired); api.lanStopPairing().catch(() => {}); },
  });
  const onPaired = (e) => { if (fini) return; m.close(); toast(`Associé avec ${e.detail.name}.`, 'ok'); apresAssociation(); };
  window.addEventListener('lbk:lan:paired', onPaired);
  $('[data-c]', m.el).onclick = () => m.close();

  const associer = async (addr, port, nom) => {
    const code = await demanderCode(nom);
    if (!code) return;
    try {
      const r = await api.lanPair(addr, port, code);
      if (fini) return;
      m.close();
      toast(`Associé avec ${r.name}.`, 'ok');
      apresAssociation();
    } catch (e) { toast('Association refusée : ' + e.message, 'err'); }
  };
  $('[data-manual]', m.el).onclick = () => {
    const v = $('#pairAddr', m.el).value.trim();
    if (!v) return toast('Saisissez l’adresse IP de l’autre PC.', 'err');
    const [addr, port] = v.split(':');
    associer(addr, Number(port) || 47812, addr);
  };
  const liste = async () => {
    const st = await majLanStatus();
    if (fini || !st) return;
    const el = $('#pairList', m.el);
    el.innerHTML = st.others.length
      ? st.others.map((o) => `<div class="row pair-row"><span><b>${esc(o.name)}</b> <span class="muted small">${esc(o.addr)}</span></span>
          <button class="btn sm primary" data-pairto="${esc(o.id)}">Associer…</button></div>`).join('')
      : '<span class="muted small">Aucun autre PC détecté pour l’instant…</span>';
    $$('[data-pairto]', el).forEach((b) => b.onclick = () => {
      const o = st.others.find((x) => x.id === b.dataset.pairto);
      associer(o.addr, o.port, o.name);
    });
  };
  liste();
  let n = 0;
  timer = setInterval(() => { if (++n % 3 === 0) api.lanAnnounce().catch(() => {}); liste(); }, 1500);
}

function demanderCode(nom) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({
      title: `Code de ${nom}`,
      body: `<p style="margin-top:0">Tapez le code à 5 chiffres affiché sur <b>${esc(nom)}</b> :</p>
        <input type="text" id="pairCode" inputmode="numeric" maxlength="5" autocomplete="off" class="pin-input" placeholder="•••••">`,
      footer: '<button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Associer</button>',
      onClose: () => { if (!done) resolve(null); },
    });
    const inp = $('#pairCode', m.el);
    inp.oninput = () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 5); };
    const ok = () => {
      if (inp.value.length !== 5) return toast('Le code comporte 5 chiffres.', 'err');
      done = true; const v = inp.value; m.close(); resolve(v);
    };
    inp.onkeydown = (e) => { if (e.key === 'Enter') ok(); };
    $('[data-ok]', m.el).onclick = ok;
    $('[data-c]', m.el).onclick = () => m.close();
    setTimeout(() => inp.focus(), 30);
  });
}

async function apresAssociation() {
  await majLanStatus();
  if (S.view === 'parametres') renderSyncSection();
  renderSyncBadge();
  synchroniser({ manuel: true });
}

// --------------------------------------------------------------------
// Démarrage et évènements de l'hôte
// --------------------------------------------------------------------
function demarrerSync() {
  $('#syncBadge').onclick = () => synchroniser({ manuel: true });
  // Un PC associé nous envoie ses données : on fusionne et on renvoie le résultat
  window.addEventListener('lbk:lan:incoming', async (e) => {
    const { req, payload } = e.detail;
    try {
      await mpcPreparer().catch(() => {});
      syncStamp();
      const msg = JSON.parse(payload);
      pcNoter(msg.pc);
      const de = msg.agenda && msg.agenda.de;
      const agRecu = de ? agendaRecevoir(de, msg.agenda) : false;
      const recu = (await fusionner(msg)) || agRecu;
      const rep = syncPart(S.data);
      if (de) { const pq = agendaPaquet(de); if (pq) rep.agenda = pq; }
      rep.pc = pcMoi();
      await api.lanReply(req, JSON.stringify(rep));
      S.sync = { ok: true, at: new Date(), error: '', recu, horsLigne: [], reussis: 1 };
      renderSyncBadge();
      if (S.view === 'parametres') renderSyncSection();
    } catch (err) { api.lanReply(req, null, err.message).catch(() => {}); }
  });
  // Un PC associé vient d'apparaître sur le réseau
  window.addEventListener('lbk:lan:hello', () => synchroniser());
  window.addEventListener('lbk:lan:presence', () => pcPresence().catch(() => {}));
  window.addEventListener('lbk:lan:pairfail', (e) => toast('Association annulée : ' + e.detail.reason, 'err'));
  majLanStatus().then(() => { renderSyncBadge(); synchroniser(); });
  setInterval(() => synchroniser(), 120000);
  window.addEventListener('focus', () => {
    if (Date.now() - SYNC.lastFocus < 20000) return;
    SYNC.lastFocus = Date.now();
    synchroniser();
  });
}
