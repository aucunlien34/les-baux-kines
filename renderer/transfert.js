// Passe-plat : envoi de fichiers et de dossiers à un autre PC du cabinet, posés sur son Bureau.
// Transfert en flux (le fichier n'est jamais chargé en mémoire), chiffré avec la clé de l'association
// des PC (host/Reseau.cs : EnvoyerFlux / RecevoirFlux). Quelle que soit la taille du fichier.
// Un dossier part fichier par fichier (chemin relatif + identifiant de groupe) : l'autre PC recrée
// l'arborescence sur son Bureau (« Dossier (2) » si le nom est pris). Une seule ligne par dossier ici.
// Fichiers/dossiers glissés n'importe où dans la fenêtre → écran Passe-plat, avec ces éléments à envoyer.
'use strict';

const PP_PC = 'lbk-pp-pc';
const PP = {
  // envois : { id, chemin, nom, taille, pc, pcNom, etat: attente|envoi|fini|echec|annule, envoye, erreur, fichier }
  //   + pour un dossier : { dossier: true, groupe, elements: [{ chemin, rel, taille, repertoire }], nbFichiers, index, fait, cur }
  file: [],
  // réceptions : { transfert, de, nom, total, recu, etat: encours|fini|echec, path, erreur } (+ dossier, nb, index)
  recus: [],
  pcs: [],       // PC associés : { id, name, online }
  encours: false,
  pc: (() => { try { return localStorage.getItem(PP_PC) || ''; } catch { return ''; } })(),
};

function ppTaille(n) {
  n = Number(n) || 0;
  if (n < 1024) return n + ' o';
  const u = ['Ko', 'Mo', 'Go', 'To'];
  let i = -1;
  do { n /= 1024; i++; } while (n >= 1024 && i < u.length - 1);
  return (n >= 100 ? Math.round(n) : n.toFixed(1).replace('.', ',')) + ' ' + u[i];
}
const ppNb = (n) => `${n} fichier${n > 1 ? 's' : ''}`;
const ppId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const ppPage = () => S.view === 'transfert' && document.getElementById('ppPage');

async function ppChargerPcs() {
  try { PP.pcs = ((await api.lanStatus()) || {}).peers || []; } catch { PP.pcs = []; }
  if (!PP.pcs.some((p) => p.id === PP.pc)) PP.pc = (PP.pcs.find((p) => p.online) || PP.pcs[0] || {}).id || '';
}

// Ajout d'éléments (choisis ou glissés) à la file d'envoi, vers le PC choisi
async function ppAjouter(infos) {
  infos = (infos || []).filter((i) => i.existe);
  if (!infos.length) return;
  const pc = PP.pcs.find((p) => p.id === PP.pc);
  if (!pc) { toast('Associez d’abord un autre PC du cabinet (Paramètres › Synchronisation).', 'err'); return; }
  for (const f of infos) {
    if (!f.dossier) { PP.file.push({ id: ppId(), chemin: f.chemin, nom: f.nom, taille: f.taille, pc: pc.id, pcNom: pc.name, etat: 'attente', envoye: 0 }); continue; }
    let l;
    try { l = await api.listerDossier(f.chemin); } catch (e) { toast(`Dossier « ${f.nom} » illisible : ${e.message}`, 'err'); continue; }
    if (l.ignores) toast(`Dossier « ${l.nom} » : ${l.ignores} élément(s) illisible(s) ou raccourci(s) ne seront pas envoyés.`);
    PP.file.push({ id: ppId(), dossier: true, groupe: ppId(), chemin: l.chemin, nom: l.nom, taille: l.total, nbFichiers: l.fichiers,
      elements: l.elements, index: 0, fait: 0, pc: pc.id, pcNom: pc.name, etat: 'attente', envoye: 0 });
  }
  ppDessinerEnvois();
  ppTraiter();
}

async function ppEnvoyerDossier(it) {
  const els = it.elements;
  while (it.index < els.length) {
    if (it.annule) throw new Error('Envoi annulé.');
    const el = els[it.index];
    it.cur = it.id + '-' + it.index + '-' + Date.now().toString(36);
    ppDessinerEnvois();
    let r;
    try {
      r = await api.fluxEnvoyer({ pc: it.pc, chemin: el.chemin, transfert: it.cur, groupe: {
        groupe: it.groupe, rel: el.rel, repertoire: !!el.repertoire, groupeNb: els.length, groupeIndex: it.index,
        groupeFichiers: it.nbFichiers, groupeTotal: it.taille, groupeAvant: it.fait } });
    } catch (e) {
      const m = String(e.message || e).replace(/^Error: /, '');
      throw new Error(it.annule || /ne répond pas/.test(m) ? m : `${m} (fichier « ${el.rel} »)`);
    }
    if (r && r.dossier) it.fichier = r.dossier;
    it.fait += el.taille; it.envoye = it.fait; it.index++;
  }
}

async function ppTraiter() {
  if (PP.encours) return;
  PP.encours = true;
  try {
    let it;
    while ((it = PP.file.find((x) => x.etat === 'attente'))) {
      it.etat = 'envoi';
      ppDessinerEnvois();
      try {
        if (it.dossier) await ppEnvoyerDossier(it);
        else {
          const r = await api.fluxEnvoyer({ pc: it.pc, chemin: it.chemin, transfert: it.id });
          it.fichier = (r && r.fichier) || it.nom;
        }
        it.etat = 'fini'; it.envoye = it.taille;
      } catch (e) {
        it.etat = it.annule ? 'annule' : 'echec';
        it.erreur = String(e.message || e).replace(/^Error: /, '');
      }
      ppDessinerEnvois();
    }
  } finally { PP.encours = false; }
  const finis = PP.file.filter((x) => x.etat === 'fini' && !x.signale);
  finis.forEach((x) => { x.signale = true; });
  if (finis.length && !ppPage()) toast(finis.length > 1 ? `${finis.length} envois terminés.` : `« ${finis[0].nom} » envoyé à ${finis[0].pcNom}.`, 'ok');
}

function ppAnnuler(id) {
  const it = PP.file.find((x) => x.id === id);
  if (!it) return;
  if (it.etat === 'attente') { it.etat = 'annule'; ppDessinerEnvois(); return; }
  if (it.etat === 'envoi') { it.annule = true; api.fluxAnnuler(it.dossier ? it.cur : it.id).catch(() => {}); }
}

// ---------------- Évènements de l'hôte ----------------
window.addEventListener('lbk:flux:progres', (e) => {
  const d = e.detail || {}, it = PP.file.find((x) => x.id === d.transfert || (x.dossier && x.cur === d.transfert));
  if (!it) return;
  if (it.dossier) it.envoye = it.fait + (Number(d.envoye) || 0);
  else { it.envoye = d.envoye; if (d.total != null) it.taille = d.total; }
  ppMajLigne('e', it.id, it.envoye, it.taille);
});
window.addEventListener('lbk:flux:recu', (e) => {
  const d = e.detail || {};
  const cle = d.groupe ? 'g:' + d.groupe : d.transfert;
  let r = PP.recus.find((x) => x.transfert === cle);
  const nouveau = !r, avant = r ? r.etat + '|' + r.index : '';
  if (!r) { r = { transfert: cle }; PP.recus.unshift(r); }
  if (d.groupe) {
    // Dossier : une ligne pour tout l'envoi, terminée au dernier élément
    const dernier = (Number(d.groupeIndex) || 0) >= (Number(d.groupeNb) || 1) - 1;
    Object.assign(r, { dossier: true, de: d.de, nom: d.groupeNom, path: d.racine, nb: Number(d.groupeFichiers) || 0, index: d.groupeIndex,
      total: Number(d.groupeTotal) || 0, recu: (Number(d.groupeAvant) || 0) + (Number(d.recu) || 0),
      etat: d.etat === 'echec' ? 'echec' : d.etat === 'fini' && dernier ? 'fini' : 'encours', erreur: d.erreur });
  } else Object.assign(r, d);
  if (PP.recus.length > 50) PP.recus.length = 50;
  const termine = d.etat === 'fini' && r.etat === 'fini';
  if (termine && r.dossier) toast(`Dossier reçu de ${r.de} : « ${r.nom} » (${ppNb(r.nb)}, sur le Bureau)`, 'ok', [['Ouvrir', () => api.openPath(r.path)], ['Dossier', () => api.showItem(r.path)]]);
  else if (termine) toast(`Fichier reçu de ${d.de} : « ${d.nom} » (sur le Bureau)`, 'ok', [['Ouvrir', () => api.openPath(d.path)], ['Dossier', () => api.showItem(d.path)]]);
  else if (d.etat === 'echec') toast(`Réception de « ${r.nom} » interrompue : ${d.erreur || 'erreur'}`, 'err');
  if (nouveau || avant !== r.etat + '|' + r.index) ppDessinerRecus();
  else ppMajLigne('r', r.transfert, r.recu, r.total);
});
window.addEventListener('lbk:lan:hello', () => { if (ppPage()) ppChargerPcs().then(ppDessinerPcs); });
window.addEventListener('lbk:lan:paired', () => { if (ppPage()) ppChargerPcs().then(ppDessinerPcs); });

// ---------------- Glisser-déposer n'importe où dans la fenêtre ----------------
const ppAvecFichiers = (e) => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
let ppSurvol = 0;
window.addEventListener('dragenter', (e) => { if (!ppAvecFichiers(e)) return; ppSurvol++; document.body.classList.add('pp-drag'); });
window.addEventListener('dragleave', (e) => { if (!ppAvecFichiers(e)) return; if (--ppSurvol <= 0) { ppSurvol = 0; document.body.classList.remove('pp-drag'); } });
window.addEventListener('dragover', (e) => { if (!ppAvecFichiers(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
window.addEventListener('drop', async (e) => {
  if (!ppAvecFichiers(e)) return;
  e.preventDefault(); // sinon la fenêtre « ouvrirait » le fichier
  ppSurvol = 0; document.body.classList.remove('pp-drag');
  const fichiers = [...(e.dataTransfer.files || [])];
  if (!fichiers.length) return;
  let infos;
  try { infos = await api.depot(fichiers); } catch (err) { return toast('Fichiers illisibles : ' + err.message, 'err'); }
  if (S.view !== 'transfert') await go('transfert');
  await ppChargerPcs();
  ppDessinerPcs();
  await ppAjouter(infos);
});

// ---------------- Écran ----------------
function renderTransfert(main) {
  main.innerHTML = `
    <div class="page" id="ppPage" style="max-width:920px">
      <div class="page-head"><div><h1>Passe-plat</h1>
        <div class="muted aide" style="margin-top:4px">Envoyez des fichiers ou des dossiers à un autre PC du cabinet : ils arrivent <b>sur son Bureau</b>. Échange direct sur le réseau local, chiffré, quelle que soit la taille.</div></div></div>
      <section class="card">
        <h3>Envoyer à</h3>
        <div id="ppPcs"><span class="muted">Chargement…</span></div>
        <div class="pp-zone" id="ppZone">
          <div class="pp-zone-ico">⇪</div>
          <div><b>Glissez des fichiers ou des dossiers ici</b> (ou n’importe où dans la fenêtre)</div>
          <div class="muted small" style="margin:6px 0 10px">ou</div>
          <button class="btn primary" data-pp-choisir>Choisir des fichiers…</button>
          <button class="btn" data-pp-dossier>Choisir un dossier…</button>
        </div>
      </section>
      <section class="card" id="ppEnvoisBloc"><h3>Envois</h3><div id="ppEnvois"></div></section>
      <section class="card" id="ppRecusBloc"><h3>Reçus</h3><div id="ppRecus"></div></section>
    </div>`;
  const sansPc = () => { if (PP.pcs.length) return false; toast('Associez d’abord un autre PC du cabinet (Paramètres › Synchronisation).', 'err'); return true; };
  $('[data-pp-choisir]', main).onclick = async () => {
    if (sansPc()) return;
    try { await ppAjouter(await api.pickFiles({ title: 'Fichiers à envoyer' })); } catch (e) { toast(e.message, 'err'); }
  };
  $('[data-pp-dossier]', main).onclick = async () => {
    if (sansPc()) return;
    try {
      const d = await api.chooseDir({ title: 'Dossier à envoyer' });
      if (d) await ppAjouter(await api.fileInfos([d]));
    } catch (e) { toast(e.message, 'err'); }
  };
  ppDessinerEnvois();
  ppDessinerRecus();
  ppChargerPcs().then(ppDessinerPcs);
  // État en ligne des PC, tant que l'écran est affiché
  const t = setInterval(() => { if (!ppPage()) return clearInterval(t); ppChargerPcs().then(ppDessinerPcs); }, 15000);
}

function ppDessinerPcs() {
  const el = document.getElementById('ppPcs');
  if (!el) return;
  if (!PP.pcs.length) {
    el.innerHTML = `<div class="notice info" style="margin:0">Aucun autre PC associé. Associez les PC du cabinet dans <a href="#" data-pp-param>Paramètres › Synchronisation</a> (code à 5 chiffres) : le Passe-plat utilise la même association.</div>`;
    $('[data-pp-param]', el).onclick = (e) => { e.preventDefault(); go('parametres', { cat: 'synchro' }); };
    return;
  }
  el.innerHTML = `<div class="pp-pcs">${PP.pcs.map((p) => `<button class="pp-pc ${p.id === PP.pc ? 'on' : ''}" data-pp-pc="${esc(p.id)}">
      <span class="pp-pc-ico">💻</span><span><b>${esc(p.name)}</b><span class="small ${p.online ? 'pp-ok' : 'muted'}">${p.online ? 'en ligne' : 'pas vu récemment'}</span></span></button>`).join('')}</div>`;
  $$('[data-pp-pc]', el).forEach((b) => b.onclick = () => {
    PP.pc = b.dataset.ppPc;
    try { localStorage.setItem(PP_PC, PP.pc); } catch {}
    ppDessinerPcs();
  });
}

function ppBarre(type, id, fait, total, etat) {
  const pc = total > 0 ? Math.min(100, Math.round((fait / total) * 100)) : (etat === 'fini' ? 100 : 0);
  return `<div class="pp-barre ${etat}" data-pp-${type}="${esc(id)}"><div style="width:${pc}%"></div></div>
    <div class="small muted" data-pp-${type}-txt="${esc(id)}">${etat === 'envoi' || etat === 'encours' ? `${ppTaille(fait)} sur ${ppTaille(total)} — ${pc} %` : ppTaille(total)}</div>`;
}

function ppMajLigne(type, id, fait, total) {
  const b = document.querySelector(`[data-pp-${type}="${CSS.escape(id)}"] > div`), t = document.querySelector(`[data-pp-${type}-txt="${CSS.escape(id)}"]`);
  const pc = total > 0 ? Math.min(100, Math.round((fait / total) * 100)) : 0;
  if (b) b.style.width = pc + '%';
  if (t) t.textContent = `${ppTaille(fait)} sur ${ppTaille(total)} — ${pc} %`;
}

const PP_ETATS = { attente: ['En attente', 'grey'], envoi: ['Envoi…', 'terre'], fini: ['Envoyé', 'ok'], echec: ['Échec', 'err'], annule: ['Annulé', 'grey'], encours: ['Réception…', 'terre'] };

// Sous-titre d'un dossier : nombre de fichiers, et avancement pendant l'envoi
function ppDetailDossier(x, envoi) {
  if (!x.dossier) return '';
  const n = envoi ? x.elements.slice(0, x.index).filter((el) => !el.repertoire).length : Math.min(x.nb || 0, Number(x.index) + 1 || 0);
  const total = envoi ? x.nbFichiers : x.nb;
  const enCours = envoi ? x.etat === 'envoi' || ((x.etat === 'echec' || x.etat === 'annule') && x.index > 0) : x.etat !== 'fini';
  return `<div class="small muted">📁 dossier · ${enCours && total ? `${n} / ${ppNb(total)}` : ppNb(total || 0)}</div>`;
}

function ppDessinerEnvois() {
  const el = document.getElementById('ppEnvois');
  if (!el) return;
  if (!PP.file.length) { el.innerHTML = '<div class="muted small">Aucun envoi pour l’instant.</div>'; return; }
  const termines = PP.file.some((x) => ['fini', 'echec', 'annule'].includes(x.etat));
  el.innerHTML = `<div class="pp-liste">${[...PP.file].reverse().map((x) => {
    const [lib, cls] = PP_ETATS[x.etat] || ['', ''];
    return `<div class="pp-ligne">
      <div class="pp-nom"><b title="${esc(x.chemin)}">${esc(x.nom)}</b><span class="small muted"> → ${esc(x.pcNom)}</span>
        ${ppDetailDossier(x, true)}
        ${x.etat === 'fini' && x.fichier && x.fichier !== x.nom ? `<div class="small muted">enregistré sous « ${esc(x.fichier)} »</div>` : ''}
        ${x.etat === 'echec' ? `<div class="small" style="color:var(--danger)">${esc(x.erreur || '')}</div>` : ''}</div>
      <div class="pp-prog">${ppBarre('e', x.id, x.envoye, x.taille, x.etat)}</div>
      <span class="tag ${cls}">${lib}</span>
      <div class="acts">${x.etat === 'attente' || x.etat === 'envoi' ? `<button class="btn sm" data-pp-annuler="${esc(x.id)}" title="Annuler cet envoi">Annuler</button>`
        : x.etat === 'echec' || x.etat === 'annule' ? `<button class="btn sm" data-pp-relancer="${esc(x.id)}" ${x.dossier && x.index > 0 ? 'title="Reprend là où l’envoi s’est arrêté"' : ''}>${x.dossier && x.index > 0 ? 'Reprendre' : 'Réessayer'}</button>` : ''}</div>
    </div>`;
  }).join('')}</div>${termines ? '<div style="margin-top:10px"><button class="link-btn" data-pp-vider>Effacer les envois terminés</button></div>' : ''}`;
  $$('[data-pp-annuler]', el).forEach((b) => b.onclick = () => ppAnnuler(b.dataset.ppAnnuler));
  $$('[data-pp-relancer]', el).forEach((b) => b.onclick = () => {
    const it = PP.file.find((x) => x.id === b.dataset.ppRelancer);
    if (!it) return;
    // Nouvel essai (vers le même PC). Un dossier reprend à l'élément qui a échoué, dans le même dossier d'arrivée.
    if (it.dossier) Object.assign(it, { etat: 'attente', envoye: it.fait, erreur: '', annule: false });
    else Object.assign(it, { id: ppId(), etat: 'attente', envoye: 0, erreur: '', annule: false });
    ppDessinerEnvois(); ppTraiter();
  });
  const v = $('[data-pp-vider]', el);
  if (v) v.onclick = () => { PP.file = PP.file.filter((x) => !['fini', 'echec', 'annule'].includes(x.etat)); ppDessinerEnvois(); };
}

function ppDessinerRecus() {
  const el = document.getElementById('ppRecus');
  if (!el) return;
  if (!PP.recus.length) { el.innerHTML = '<div class="muted small">Les fichiers et dossiers envoyés par les autres PC arrivent sur le Bureau de ce PC et s’affichent ici.</div>'; return; }
  el.innerHTML = `<div class="pp-liste">${PP.recus.map((x) => {
    const [lib, cls] = PP_ETATS[x.etat] || ['', ''];
    return `<div class="pp-ligne">
      <div class="pp-nom"><b>${esc(x.nom || '')}</b><span class="small muted"> ← ${esc(x.de || '')}</span>
        ${ppDetailDossier(x, false)}
        ${x.etat === 'echec' ? `<div class="small" style="color:var(--danger)">${esc(x.erreur || '')}</div>` : ''}</div>
      <div class="pp-prog">${ppBarre('r', x.transfert, x.recu, x.total, x.etat)}</div>
      <span class="tag ${cls}">${x.etat === 'fini' ? 'Sur le Bureau' : lib}</span>
      <div class="acts">${x.etat === 'fini' || (x.dossier && x.path) ? `<button class="btn sm" data-pp-ouvrir="${esc(x.transfert)}">Ouvrir</button><button class="btn sm icone" data-pp-montrer="${esc(x.transfert)}" title="Afficher dans le dossier" aria-label="Afficher dans le dossier">${ICONS.dossierWin}</button>` : ''}</div>
    </div>`;
  }).join('')}</div>`;
  const parT = (t) => PP.recus.find((x) => x.transfert === t);
  $$('[data-pp-ouvrir]', el).forEach((b) => b.onclick = async () => { const r = await api.openPath(parT(b.dataset.ppOuvrir).path); if (r) toast(r === 'introuvable' ? 'Introuvable (déplacé ou supprimé ?).' : r, 'err'); });
  $$('[data-pp-montrer]', el).forEach((b) => b.onclick = () => api.showItem(parT(b.dataset.ppMontrer).path));
}
