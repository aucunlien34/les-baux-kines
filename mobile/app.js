// Les Baux Kinés — application mobile (servie par le PC du cabinet, installable sur l'écran d'accueil).
//  1) Scanner un contrat signé : photos des pages → envoyées au PC, qui en fait un PDF et le range.
//     Le téléphone ne garde rien : les photos restent en mémoire le temps de l'envoi.
//  2) Soins à domicile : fiche du patient mise en forme, envoyée par WhatsApp.
//  3) Planning des absences (lecture seule) : calculé par le PC, affiché ici mois par mois.
'use strict';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const S = { etat: null, pile: [], pages: [], doc: true };

// ---------------- Jeton d'association ----------------
// Gardé dans le stockage local ET dans l'adresse (?k=…) : sur iPhone, l'appli ajoutée à l'écran d'accueil
// a son propre stockage, séparé de Safari ; l'adresse enregistrée sur l'écran d'accueil contient le jeton.
const JETON = 'lbk-jeton';
function jeton() {
  const k = new URLSearchParams(location.search).get('k');
  if (k) { try { localStorage.setItem(JETON, k); } catch {} return k; }
  try { return localStorage.getItem(JETON) || ''; } catch { return ''; }
}
function oublierJeton() {
  try { localStorage.removeItem(JETON); } catch {}
  history.replaceState(null, '', location.pathname);
}

// ---------------- Réseau ----------------
async function api(chemin, opts = {}) {
  let r;
  try {
    r = await fetch(chemin, { ...opts, headers: { 'Content-Type': 'application/json', 'X-LBK-Token': jeton(), ...(opts.headers || {}) } });
  } catch {
    throw Object.assign(new Error('PC injoignable'), { reseau: true });
  }
  let d = {};
  try { d = await r.json(); } catch {}
  if (r.status === 401) throw Object.assign(new Error(d.err || 'Téléphone non associé'), { nonAssocie: true });
  if (!r.ok || d.err) throw new Error(d.err || 'Erreur ' + r.status);
  return d;
}

// Envoi avec progression (les photos peuvent peser plusieurs Mo)
function envoyer(chemin, corps, progres) {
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
const VID_MP4 = 'data:video/mp4;base64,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';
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
$('#retour').onclick = () => {
  const enScan = S.pile.length && [ecranScan, ecranBureau].includes(S.pile[S.pile.length - 1][0]);
  if (S.pages.length && enScan && !confirm('Abandonner les pages photographiées ?')) return;
  if (enScan) { viderPages(); sauverScan(); }
  retour();
};
$('#rafraichir').onclick = async () => {
  if (!await charger()) return;
  const [ecran, args] = S.pile[S.pile.length - 1] || [accueil, []];
  ecran(...args);
  toast('À jour.', 1200);
};

// ---------------- Démarrage ----------------
async function demarrer() {
  clearTimeout(S.relance);
  const m = /^#pair=(\d{5})/.exec(location.hash);
  if (m) return ecranAssociation(m[1]);
  if (!jeton()) return ecranAssociation('');
  if (await charger()) {
    S.pile = []; aller(accueil);
    const ctx = await restaurerScan();
    if (ctx) {
      if (ctx.bureau) aller(ecranBureau); else aller(ecranScan, ctx.contrat);
      toast('Pages du scan récupérées', 2500);
    }
  }
}

// Données du PC. L'application du téléphone est fournie par le PC à chaque ouverture : elle est donc
// toujours à jour. Si le PC a été mis à jour pendant qu'elle était ouverte, elle se recharge.
async function charger() {
  const ecran = $('#ecran');
  if (!S.etat) ecran.innerHTML = '<div class="centre muted">Connexion au PC…</div>';
  try {
    const e = await api('/api/etat');
    if (S.version && e.version && e.version !== S.version && !S.pages.length) { location.reload(); return false; }
    S.version = e.version || S.version;
    S.etat = e;
    return true;
  } catch (e) {
    if (e.nonAssocie) { oublierJeton(); ecranAssociation('', 'Ce téléphone n’est plus associé : tapez un nouveau code.'); return false; }
    ecranInjoignable(e);
    return false;
  }
}

// PC injoignable : nouvel essai automatique toutes les 5 secondes
function ecranInjoignable(e) {
  entete('Les Baux Kinés', '', false, false);
  $('#ecran').innerHTML = `<div class="centre"><div class="gros">📡</div>
      <p><b>${e.reseau ? 'Recherche du PC du cabinet…' : esc(e.message)}</b></p>
      <p class="muted small" id="relance"></p></div>
    ${e.reseau ? `<div class="notice warn"><ul class="etapes" style="margin:0">
      <li>Le téléphone doit être connecté au <b>Wi-Fi du cabinet</b> (pas en 4G/5G).</li>
      <li><b>Les Baux Kinés</b> doit être ouvert sur un des PC du cabinet.</li></ul></div>` : ''}
    <button class="btn primary large" id="reessayer">Réessayer maintenant</button>`;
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
    <p>Sur un PC du cabinet : <b>Paramètres › Application mobile › Associer un téléphone</b>. Tapez ici le <b>code à 5 chiffres</b> affiché :</p>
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
    const b = $('#associer'); b.disabled = true; b.textContent = 'Association…';
    try {
      const r = await api('/api/pair', { method: 'POST', body: JSON.stringify({ code: c, name: $('#nomTel').value.trim() }) });
      try { localStorage.setItem(JETON, r.token); } catch {}
      history.replaceState(null, '', location.pathname + '?k=' + encodeURIComponent(r.token));
      ecranInstaller(r.pc);
    } catch (e) {
      b.disabled = false; b.textContent = 'Associer';
      $('#msg').innerHTML = `<div class="notice err">${esc(e.reseau ? 'Le PC ne répond pas : vérifiez que le téléphone est sur le Wi-Fi du cabinet.' : e.message)}</div>`;
    }
  };
}

// Retour sur l'application (après WhatsApp, l'appareil photo…) : données actualisées, sauf pendant un scan
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !S.etat || S.pages.length) return;
  const haut = S.pile[S.pile.length - 1];
  if (!haut || ![accueil, ecranContrats, ecranDomiciles, ecranPlanning].includes(haut[0])) return;
  if (await charger()) haut[0](...haut[1]);
});

function ecranInstaller(pc) {
  entete('Téléphone associé');
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const installee = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  $('#ecran').innerHTML = `<div class="centre"><div class="gros">✅</div><p><b>Ce téléphone est associé${pc ? ' au PC « ' + esc(pc) + ' »' : ''}.</b></p></div>
    ${installee ? '' : `<div class="notice"><b>Installer l’application :</b>
      ${ios ? '<ol class="etapes" style="margin:8px 0 0"><li>Touchez <b>Partager</b> (carré avec une flèche, en bas de Safari).</li><li>Choisissez <b>« Sur l’écran d’accueil »</b>, puis <b>Ajouter</b>.</li><li>Ouvrez ensuite <b>Baux Kinés</b> depuis l’icône.</li></ol>'
        : '<ol class="etapes" style="margin:8px 0 0"><li>Menu <b>⋮</b> de Chrome.</li><li><b>« Ajouter à l’écran d’accueil »</b>.</li></ol>'}</div>`}
    <button class="btn primary large" id="continuer">Continuer</button>`;
  $('#continuer').onclick = demarrer;
}

// ---------------- Accueil ----------------
function accueil() {
  const e = S.etat;
  entete('Les Baux Kinés', e.pc ? 'PC : ' + e.pc : '', false, true);
  const aSigner = e.contrats.filter((c) => !c.signe).length;
  const aPourvoir = e.domiciles.filter((x) => x.aPourvoir > 0).length;
  $('#ecran').innerHTML = `
    <button class="tuile" id="tScan"><span class="ico">📄</span><span><b>Scanner un contrat signé</b>
      <span class="muted small">${aSigner ? aSigner + ' contrat' + (aSigner > 1 ? 's' : '') + ' en attente de signature' : 'Aucun contrat en attente'}</span></span></button>
    <button class="tuile" id="tBureau"><span class="ico">🖨️</span><span><b>Scanner vers le Bureau</b>
      <span class="muted small">Le téléphone sert de scanner : le PDF est déposé sur le Bureau du PC</span></span></button>
    <button class="tuile" id="tPlan"><span class="ico">📅</span><span><b>Planning des absences</b>
      <span class="muted small">${!e.planning ? 'Mettez à jour Les Baux Kinés sur le PC' : e.planning.aRemplacer ? e.planning.aRemplacer + ' absence' + (e.planning.aRemplacer > 1 ? 's' : '') + ' à remplacer' : 'Toutes les absences à venir sont remplacées'}</span></span></button>
    <button class="tuile" id="tDom"><span class="ico">🏠</span><span><b>Soins à domicile</b>
      <span class="muted small">${e.domiciles.length ? e.domiciles.length + ' demande' + (e.domiciles.length > 1 ? 's' : '') + ' en cours' + (aPourvoir ? ' · ' + aPourvoir + ' à pourvoir' : '') : 'Aucune demande en cours'} — envoi par WhatsApp</span></span></button>
    <p class="muted small" style="margin-top:18px">Les photos et les PDF ne sont pas conservés sur ce téléphone : ils sont assemblés et déposés sur le PC.</p>`;
  $('#tScan').onclick = () => aller(ecranContrats);
  $('#tDom').onclick = () => aller(ecranDomiciles);
  $('#tPlan').onclick = () => { if (e.planning) aller(ecranPlanning); else toast('Le PC doit être mis à jour (version 1.8.6 ou plus récente).', 3500); };
  $('#tBureau').onclick = () => { viderPages(); S.nomScan = ''; aller(ecranBureau); };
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
  entete('Scanner vers le Bureau', 'Le PDF sera déposé sur le Bureau', true, false);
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
        <div class="vue"><img src="${p.apercu || p.src}" data-rg="${i}" class="${S.doc ? 'doc' : ''}" style="${p.apercu ? '' : `transform:rotate(${p.rot}deg)${p.rot % 180 ? ';max-width:160px;max-height:130px' : ''}`}" alt=""></div>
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
  $$('[data-x]').forEach((b) => b.onclick = () => { if (confirm('Supprimer la page ' + (+b.dataset.x + 1) + ' ?')) { const [p] = S.pages.splice(+b.dataset.x, 1); try { URL.revokeObjectURL(p.src); if (p.apercu) URL.revokeObjectURL(p.apercu); } catch {} dessinerScan(); } });
  $$('[data-g]').forEach((b) => b.onclick = () => { const i = +b.dataset.g; [S.pages[i - 1], S.pages[i]] = [S.pages[i], S.pages[i - 1]]; dessinerScan(); });
  $('#bEnvoyer').onclick = envoyerScan;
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
function viderPages() { S.pages.forEach((p) => { try { URL.revokeObjectURL(p.src); if (p.apercu) URL.revokeObjectURL(p.apercu); } catch {} }); S.pages = []; }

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
async function preparerPage(p, doc) {
  const cv = await canvasPage(p, 2000);
  const g = cv.getContext('2d');
  if (doc) {
    const d = g.getImageData(0, 0, cv.width, cv.height), px = d.data, n = px.length / 4;
    const lum = new Uint8ClampedArray(n), hist = new Uint32Array(256);
    for (let i = 0; i < n; i++) { const v = (px[4 * i] * 299 + px[4 * i + 1] * 587 + px[4 * i + 2] * 114) / 1000; lum[i] = v; hist[lum[i]]++; }
    const seuil = (q) => { let s = 0; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= q * n) return v; } return 255; };
    const bas = seuil(0.02), clair = Math.max(bas + 30, seuil(0.80)); // le papier (majorité claire) devient blanc
    for (let i = 0; i < n; i++) {
      let v = (lum[i] - bas) / (clair - bas); v = v <= 0 ? 0 : v >= 1 ? 1 : Math.pow(v, 1.4);
      px[4 * i] = px[4 * i + 1] = px[4 * i + 2] = Math.round(v * 255);
    }
    g.putImageData(d, 0, 0);
  }
  return cv.toDataURL('image/jpeg', doc ? 0.72 : 0.8);
}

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
    $('#ecran').innerHTML = `<div class="centre"><div class="gros">✅</div><p><b>${c.libre ? 'PDF déposé sur le Bureau' + (r.pc ? ' de « ' + esc(r.pc) + ' »' : '') : 'Contrat signé déposé sur le Bureau du PC'}</b></p>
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
  entete('Soins à domicile', 'Demandes en cours', true, true);
  const l = S.etat.domiciles;
  const ages = l.map((x) => x.ageJours).filter((a) => a != null);
  const echelle = Math.max(14, ...ages);
  const nonPourvus = l.filter((x) => x.aPourvoir > 0).length;
  const resume = nonPourvus && S.etat.resume ? `<button class="btn whatsapp large" id="bResume" style="margin-bottom:12px">📋 Résumé ${nonPourvus > 1 ? 'des ' + nonPourvus + ' demandes' : 'de la demande'} à pourvoir</button>` : '';
  $('#ecran').innerHTML = resume + (l.length ? l.map((x) => {
    const h = x.ageJours == null ? null : Math.round(120 - 120 * Math.min(1, x.ageJours / echelle));
    return `<button class="item" data-d="${esc(x.id)}"><span class="bande" style="--c:${x.aPourvoir ? 'var(--terre)' : 'var(--ok)'}"></span><span class="corps">
      <span class="l1">${esc(x.patient)}${x.postOp ? ' <span class="tag postop">Post-op</span>' : ''}</span>
      ${x.motif ? `<span class="l2">${esc(x.motif)}</span>` : ''}
      <span class="l2">${x.dateAppel ? `<span class="tag age" style="--h:${h}">Appel ${esc(x.dateAppel)}</span> ` : ''}${x.aPourvoir ? `<span class="tag terre">${x.aPourvoir} jour${x.aPourvoir > 1 ? 's' : ''} à pourvoir</span>` : '<span class="tag ok">Complet</span>'}</span>
      <span class="jours">${x.jours.map((j) => `<span>${esc(j.court)}<i class="${j.initiales ? 'pris' : ''}" style="--c:${esc(j.couleur)}">${esc(j.initiales)}</i></span>`).join('')}</span>
    </span></button>`;
  }).join('') : '<div class="vide">Aucune demande de soins à domicile en cours.</div>');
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
    <div class="choix" id="dest">
      <button class="on" data-t="">Choisir dans WhatsApp</button>
      ${titus.map((t) => `<button data-t="${esc(t.id)}" style="--c:${esc(t.couleur)}"><i></i>${esc(t.nom)}</button>`).join('')}
    </div>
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
  $$('#dest button').forEach((b) => b.onclick = () => {
    $$('#dest button').forEach((x2) => x2.classList.toggle('on', x2 === b));
    dest = titus.find((t) => t.id === b.dataset.t) || null;
    $('#msg').value = texte();
    $('#destInfo').textContent = !dest ? 'WhatsApp s’ouvrira pour choisir la conversation (personne ou groupe du cabinet).'
      : dest.tel ? `La conversation avec ${dest.nom} s’ouvrira directement.` : `Pas de numéro de portable pour ${dest.nom} dans l’annuaire du PC : choisissez la conversation dans WhatsApp.`;
    majLien();
  });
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
try { P_.filtre = localStorage.getItem('lbk-plan-filtre') || ''; } catch {}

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
  const periodes = pl.periodes.filter((p) => !P_.filtre || p.t === P_.filtre);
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
  const duMois = periodes.filter((p) => p.debut <= dN && p.fin >= d1);
  const titus = S.etat.titulaires;
  $('#ecran').innerHTML = `
    <div class="pm-nav"><button class="btn" id="pmPrec" aria-label="Mois précédent">‹</button>
      <b>${capitale(MOIS_FR[m])} ${y}</b>
      <button class="btn" id="pmSuiv" aria-label="Mois suivant">›</button></div>
    ${titus.length > 1 ? `<div class="choix pm-filtre"><button data-f="" class="${P_.filtre ? '' : 'on'}">Tous</button>
      ${titus.map((t) => `<button data-f="${esc(t.id)}" class="${P_.filtre === t.id ? 'on' : ''}" style="--c:${esc(t.couleur)}"><i></i>${esc(t.prenom || t.nom)}</button>`).join('')}</div>` : ''}
    <div class="pm-grille">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j, i) => `<div class="pm-h${i >= 5 ? ' pm-we' : ''}">${j}</div>`).join('')}${cells}</div>
    <div class="pm-leg"><span><i></i>remplacé</span><span><i class="pm-nr"></i>non remplacé</span><span><i class="pm-sans"></i>pas de remplacement</span><span><i class="pm-vacleg"></i>vacances scolaires</span></div>
    <div id="pmJour"></div>
    <h2>Absences de ${MOIS_FR[m]}${duMois.length ? ' (' + duMois.length + ')' : ''}</h2>
    ${duMois.length ? duMois.map((p) => carteAbsence(p, d1)).join('') : '<div class="vide">Aucune absence ce mois-ci.</div>'}`;
  const changer = (n) => { const d = new Date(y, m + n, 1); P_.mois = [d.getFullYear(), d.getMonth()]; P_.jour = null; ecranPlanning(); window.scrollTo(0, 0); };
  const k = (v) => v.slice(0, 7);
  $('#pmPrec').disabled = k(d1) <= min; $('#pmSuiv').disabled = k(d1) >= max;
  $('#pmPrec').onclick = () => changer(-1);
  $('#pmSuiv').onclick = () => changer(1);
  $$('[data-f]').forEach((b) => b.onclick = () => { P_.filtre = b.dataset.f; try { localStorage.setItem('lbk-plan-filtre', P_.filtre); } catch {} ecranPlanning(); });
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

demarrer();
