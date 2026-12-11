// Les Baux Kinés — application mobile (servie par le PC du cabinet, installable sur l'écran d'accueil).
//  1) Scanner un contrat signé : photos des pages → envoyées au PC, qui en fait un PDF et le range.
//     Le téléphone ne garde rien : les photos restent en mémoire le temps de l'envoi.
//  2) Soins à domicile : fiche du patient mise en forme, envoyée par WhatsApp.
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
function aller(ecran, ...args) { S.pile.push([ecran, args]); ecran(...args); window.scrollTo(0, 0); }
function retour() {
  if (S.pile.length > 1) S.pile.pop();
  const [ecran, args] = S.pile[S.pile.length - 1] || [accueil, []];
  ecran(...args);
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
  if (!haut || ![accueil, ecranContrats, ecranDomiciles].includes(haut[0])) return;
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
    <button class="tuile" id="tDom"><span class="ico">🏠</span><span><b>Soins à domicile</b>
      <span class="muted small">${e.domiciles.length ? e.domiciles.length + ' demande' + (e.domiciles.length > 1 ? 's' : '') + ' en cours' + (aPourvoir ? ' · ' + aPourvoir + ' à pourvoir' : '') : 'Aucune demande en cours'} — envoi par WhatsApp</span></span></button>
    <p class="muted small" style="margin-top:18px">Les photos et les PDF ne sont pas conservés sur ce téléphone : ils sont assemblés et déposés sur le PC.</p>`;
  $('#tScan').onclick = () => aller(ecranContrats);
  $('#tDom').onclick = () => aller(ecranDomiciles);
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
  const c = S.etat.contrats.find((x) => x.id === id);
  if (!c) return retour();
  contratScan = c;
  entete(c.periode, c.titulaire + ' / ' + c.remplacant, true, false);
  dessinerScan();
}

// Scan libre : PDF déposé sur le Bureau du PC choisi (en dehors de tout dossier)
const PC_BUREAU = 'lbk-pc-bureau';
function ecranBureau() {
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
        <div class="vue"><img src="${p.src}" class="${S.doc ? 'doc' : ''}" style="transform:rotate(${p.rot}deg)${p.rot % 180 ? ';max-width:160px;max-height:130px' : ''}" alt=""></div>
        <div class="outils">
          <button data-g="${i}" aria-label="Vers la gauche" ${i ? '' : 'disabled'}>◀</button>
          <button data-r="${i}" aria-label="Pivoter">↻</button>
          <button data-x="${i}" aria-label="Supprimer">🗑</button>
        </div></div>`).join('')}</div>`
      : `<div class="vide">Photographiez chaque page ${c.libre ? 'du document' : 'du contrat signé'}, dans l’ordre.<br><span class="small">Posez la feuille à plat, bien éclairée, en remplissant l’écran.</span></div>`}
    <div class="pied"><button class="btn primary large" id="bEnvoyer" ${S.pages.length ? '' : 'disabled'}>Envoyer au PC${S.pages.length ? ` (${S.pages.length} page${S.pages.length > 1 ? 's' : ''})` : ''}</button></div>`;
  $('#bPhoto').onclick = () => choisirPhotos(true);
  $('#bPhotos').onclick = () => choisirPhotos(false);
  $('#doc').onchange = (e) => { S.doc = e.target.checked; dessinerScan(); };
  $$('[data-r]').forEach((b) => b.onclick = () => { const p = S.pages[+b.dataset.r]; p.rot = (p.rot + 90) % 360; dessinerScan(); });
  $$('[data-x]').forEach((b) => b.onclick = () => { if (confirm('Supprimer la page ' + (+b.dataset.x + 1) + ' ?')) { S.pages.splice(+b.dataset.x, 1); dessinerScan(); } });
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
  const v = S.pages.length && c ? { pages: S.pages.map((p) => ({ blob: p.blob, rot: p.rot })), bureau: !!c.libre, contrat: c.libre ? '' : c.id,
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
    S.pages = v.pages.map((p) => ({ blob: p.blob, rot: p.rot || 0, src: URL.createObjectURL(p.blob) }));
    S.nomScan = v.nom || ''; S.doc = v.doc !== false;
    return v;
  } catch { return null; }
}
function viderPages() { S.pages.forEach((p) => { try { URL.revokeObjectURL(p.src); } catch {} }); S.pages = []; }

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

// Page finale : rotation, et rendu « document » (niveaux de gris, blanc du papier rétabli, contraste)
function preparerPage(p, doc) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const droit = p.rot % 180 === 0;
      const cv = document.createElement('canvas');
      cv.width = droit ? img.width : img.height; cv.height = droit ? img.height : img.width;
      const g = cv.getContext('2d');
      g.translate(cv.width / 2, cv.height / 2); g.rotate((p.rot * Math.PI) / 180);
      g.drawImage(img, -img.width / 2, -img.height / 2);
      if (doc) {
        const d = g.getImageData(0, 0, cv.width, cv.height), px = d.data, n = px.length / 4;
        const lum = new Uint8ClampedArray(n), hist = new Uint32Array(256);
        for (let i = 0; i < n; i++) { const v = (px[4 * i] * 299 + px[4 * i + 1] * 587 + px[4 * i + 2] * 114) / 1000; lum[i] = v; hist[lum[i]]++; }
        const seuil = (q) => { let s = 0; for (let v = 0; v < 256; v++) { s += hist[v]; if (s >= q * n) return v; } return 255; };
        const bas = seuil(0.02), haut = Math.max(bas + 30, seuil(0.80)); // le papier (majorité claire) devient blanc
        for (let i = 0; i < n; i++) {
          let v = (lum[i] - bas) / (haut - bas); v = v <= 0 ? 0 : v >= 1 ? 1 : Math.pow(v, 1.4);
          px[4 * i] = px[4 * i + 1] = px[4 * i + 2] = Math.round(v * 255);
        }
        g.putImageData(d, 0, 0);
      }
      resolve(cv.toDataURL('image/jpeg', doc ? 0.72 : 0.8));
    };
    img.onerror = () => reject(new Error('Page illisible'));
    img.src = p.src;
  });
}

async function envoyerScan() {
  const c = contratScan;
  const n = S.pages.length;
  $('#ecran').innerHTML = `<div class="centre"><div class="gros">📤</div><p><b>Envoi au PC…</b></p><p class="muted small" id="etape">Préparation des pages</p>
    <div class="barre-prog"><div id="prog"></div></div></div>`;
  $('#retour').hidden = true;
  try {
    const pages = [];
    for (let i = 0; i < n; i++) { $('#etape').textContent = `Préparation de la page ${i + 1} sur ${n}`; pages.push(await preparerPage(S.pages[i], S.doc)); $('#prog').style.width = ((i + 1) / n) * 30 + '%'; }
    $('#etape').textContent = 'Envoi';
    const corps = c.libre ? { bureau: true, pc: S.pcBureau || '', nom: (S.nomScan || '').trim(), pages } : { contratId: c.id, remplacer: c.signe, pages };
    const r = await envoyer('/api/scan', corps, (f) => { $('#prog').style.width = 30 + f * 65 + '%'; });
    $('#prog').style.width = '100%';
    viderPages(); sauverScan();
    if (!c.libre) c.signe = true;
    entete(c.libre ? 'Document déposé' : 'Contrat déposé', '', false, false);
    $('#ecran').innerHTML = `<div class="centre"><div class="gros">✅</div><p><b>${c.libre ? 'PDF déposé sur le Bureau' + (r.pc ? ' de « ' + esc(r.pc) + ' »' : '') : 'Contrat signé déposé sur le Bureau du PC'}</b></p>
        <p class="muted small">${esc(r.fichier || '')}<br>${n} page${n > 1 ? 's' : ''} — rien n’a été gardé sur ce téléphone.</p></div>
      <button class="btn primary large" id="fin">Terminé</button>
      ${c.libre ? '<button class="btn large" id="encore" style="margin-top:10px">Scanner un autre document</button>' : ''}`;
    $('#fin').onclick = async () => { S.pile = []; await charger(); aller(accueil); };
    if ($('#encore')) $('#encore').onclick = () => { S.nomScan = ''; ecranBureau(); };
  } catch (e) {
    if (e.nonAssocie) { oublierJeton(); return ecranAssociation('', 'Ce téléphone n’est plus associé : tapez un nouveau code.'); }
    $('#retour').hidden = false;
    dessinerScan();
    $('#ecran').insertAdjacentHTML('afterbegin', `<div class="notice err"><b>Envoi impossible :</b> ${esc(e.reseau ? 'le PC ne répond pas (Wi-Fi du cabinet ? Les Baux Kinés ouvert sur le PC ?)' : e.message)}<br>Les pages sont toujours là : réessayez.</div>`);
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

demarrer();
