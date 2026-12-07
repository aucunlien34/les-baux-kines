// Synchronisation entre les PC du cabinet, via un dossier partagé du réseau local
// (dossier partagé d'un des PC, ou NAS). Chaque PC garde ses données en local et les fusionne
// avec le fichier commun « les-baux-kines-partage.json » :
//  - au démarrage, après chaque modification (quelques secondes après), toutes les 2 minutes
//    et quand on revient sur la fenêtre ;
//  - fusion fiche par fiche : la modification la plus récente l'emporte (champ « maj ») ;
//  - les suppressions sont notées (« supprimes ») pour être reportées sur l'autre PC.
// Les réglages propres à chaque PC (dossiers, ouverture du PDF, mises à jour…) ne sont pas partagés.
'use strict';

const SYNC = {
  COLL: ['personnes', 'contrats', 'absences', 'domiciles'],
  PARTAGES: ['retro', 'rayon', 'faitA', 'departement'], // valeurs par défaut communes au cabinet
  hashes: new Map(),
  settingsHash: '',
  busy: false, again: false, timer: null, lastFocus: 0,
};

const syncSansMaj = (x) => { const { maj, ...r } = x; return JSON.stringify(r); };
const syncPartage = (st) => Object.fromEntries(SYNC.PARTAGES.map((k) => [k, (st && st[k]) ?? '']));

// État de référence (après chargement ou synchronisation) : sert à repérer ce qui change ensuite
function syncSnapshot() {
  SYNC.hashes = new Map();
  for (const c of SYNC.COLL) for (const x of S.data[c] || []) SYNC.hashes.set(c + ':' + x.id, syncSansMaj(x));
  SYNC.settingsHash = JSON.stringify(syncPartage(S.data.settings));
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
  const sh = JSON.stringify(syncPartage(S.data.settings));
  if (sh !== SYNC.settingsHash) { S.data.settingsMaj = now; SYNC.settingsHash = sh; }
}

// Partie partagée d'un jeu de données (local : réglages communs tirés des paramètres)
function syncPart(o) {
  const r = {};
  for (const c of SYNC.COLL) r[c] = o[c] || [];
  r.memo = o.memo || {};
  r.supprimes = o.supprimes || {};
  r.partage = o.partage || syncPartage(o.settings || {});
  r.settingsMaj = o.settingsMaj || '';
  return r;
}

// Forme comparable (indépendante de l'ordre des listes)
function syncCanon(part) {
  const r = { ...part };
  for (const c of SYNC.COLL) r[c] = [...part[c]].sort((a, b) => String(a.id).localeCompare(String(b.id)));
  return JSON.stringify(r);
}

function syncMerge(local, remote) {
  const L = syncPart(local), R = syncPart(remote);
  const supp = { ...R.supprimes };
  for (const [id, t] of Object.entries(L.supprimes)) if (!supp[id] || t > supp[id]) supp[id] = t;
  const out = { ...local, supprimes: supp };
  for (const c of SYNC.COLL) {
    const m = new Map();
    // Le local passe après le distant : à date égale, il l'emporte
    for (const x of [...R[c], ...L[c]]) {
      const cur = m.get(x.id);
      if (!cur || (x.maj || '') >= (cur.maj || '')) m.set(x.id, x);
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
  if (R.settingsMaj > L.settingsMaj) { Object.assign(out.settings, R.partage); out.settingsMaj = R.settingsMaj; }
  return out;
}

async function synchroniser({ manuel = false } = {}) {
  const dir = S.data && S.data.settings.syncDir;
  if (!dir) { if (manuel) toast('Choisissez d’abord le dossier partagé (Paramètres → Synchronisation).'); return; }
  if (SYNC.busy) { SYNC.again = true; return; }
  SYNC.busy = true;
  S.sync = { ...(S.sync || {}), busy: true };
  renderSyncBadge();
  try {
    syncStamp();
    const txt = await api.syncRead(dir);
    const remote = txt ? JSON.parse(txt) : {};
    if (txt && remote.format !== 'les-baux-kines-partage') throw new Error('Le fichier du dossier partagé n’est pas un fichier Les Baux Kinés.');
    const merged = syncMerge(S.data, remote);
    const partMerged = syncCanon(syncPart(merged));
    const localChange = partMerged !== syncCanon(syncPart(S.data));
    // Fichier commun : réécrit seulement s'il manque des informations
    if (!txt || partMerged !== syncCanon(syncPart(remote))) {
      const shared = { ...remote, format: 'les-baux-kines-partage', version: 1, ...syncPart(merged), majPar: S.info.machine || '', majLe: new Date().toISOString() };
      await api.syncWrite(dir, JSON.stringify(shared));
    }
    if (localChange) {
      S.data = merged;
      await api.saveData(S.data);
      syncSnapshot();
      // Affichage mis à jour, sauf si une fenêtre de saisie est ouverte
      if (!document.querySelector('.overlay')) render();
    }
    S.sync = { ok: true, at: new Date(), error: '', recu: localChange };
    if (manuel) toast(localChange ? 'Synchronisation faite : données de l’autre PC reçues.' : 'Synchronisation faite : tout est à jour.', 'ok');
  } catch (e) {
    S.sync = { ok: false, at: new Date(), error: e.message };
    if (manuel) toast('Synchronisation impossible : ' + e.message, 'err');
  } finally {
    SYNC.busy = false;
    renderSyncBadge();
    if (S.view === 'parametres' && $('#syncState')) $('#syncState').innerHTML = syncStatusHTML();
    if (SYNC.again) { SYNC.again = false; setTimeout(() => synchroniser(), 500); }
  }
}

// Après une modification : synchronisation quelques secondes plus tard (regroupe les saisies rapprochées)
function planSync() {
  if (!S.data || !S.data.settings.syncDir) return;
  clearTimeout(SYNC.timer);
  SYNC.timer = setTimeout(() => synchroniser(), 1500);
}

function syncStatusHTML() {
  const st = S.data.settings, s = S.sync;
  if (!st.syncDir) return '<span class="muted">Pas de synchronisation.</span>';
  if (!s || s.busy && !s.at) return '<span class="muted">Synchronisation en cours…</span>';
  const h = s.at ? s.at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
  return s.ok ? `<span style="color:var(--ok)">✓ Synchronisé à ${esc(h)}</span>`
    : `<span style="color:var(--danger)">Échec à ${esc(h)} : ${esc(s.error)}</span>`;
}

function renderSyncBadge() {
  const b = $('#syncBadge');
  if (!b) return;
  const st = S.data && S.data.settings;
  b.hidden = !st || !st.syncDir;
  if (b.hidden) return;
  const s = S.sync || {};
  b.className = 'sync-badge' + (s.busy ? ' busy' : s.ok === false ? ' ko' : '');
  b.textContent = s.busy ? '⟳ Synchro…' : s.ok === false ? '⚠ Synchro impossible' : s.at ? `⟳ Synchro ${s.at.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}` : '⟳ Synchro';
  b.title = s.ok === false ? `${s.error}\nCliquez pour réessayer.` : `Dossier partagé : ${st.syncDir}\nCliquez pour synchroniser maintenant.`;
}

function demarrerSync() {
  $('#syncBadge').onclick = () => synchroniser({ manuel: true });
  renderSyncBadge();
  synchroniser();
  setInterval(() => synchroniser(), 120000);
  window.addEventListener('focus', () => {
    if (Date.now() - SYNC.lastFocus < 20000) return;
    SYNC.lastFocus = Date.now();
    synchroniser();
  });
}
