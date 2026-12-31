// Agenda des rendez-vous du cabinet (prise de rendez-vous par téléphone, par la secrétaire).
// Pas de prise de rendez-vous en ligne : tout se fait ici, sur les PC du cabinet, et depuis l'appli mobile des kinés
// (servie par un PC du cabinet, joignable hors du cabinet par Tailscale).
//
// Données : fichier séparé « agenda.json » (dossier des données), car il peut contenir des dizaines de milliers
// de rendez-vous. Une copie est gardée chaque jour dans « Sauvegardes » (60 jours).
//   patients : { id, civilite, nom, prenom, naissance, tel, tel2, email, adresse, kineId, note, creeLe, maj, importe? }
//   rdv      : { id, praticienId, patientId, date 'AAAA-MM-JJ', heure 'HH:MM', duree (min), motif, note, domicile,
//                statut '' (venu, ou à venir) | 'absent' | 'excuse' | 'annule', serieId, creePar, creeLe, modifiePar, maj, importe? }
//   notes    : { id 'no|date|idKiné ou *' (puis '…|xxxx' pour les notes suivantes), date, praticienId ('' = tout le cabinet), texte, par, cree, maj } — notes en tête de journée (plusieurs possibles)
//   messages : { id, conv ('tous' ou 'a~b'), de ('secretariat' ou idKiné), texte, le, maj } ; lus : { id 'conv|qui', conv, qui, le, maj }
//   Rendez-vous personnel (réunion, pause, indisponibilité…) : type 'perso', libelle, sans patient.
//   chroniques : rendez-vous reportés chaque semaine (chroniques.js) ; un rdv reporté porte chroniqueId et chDate
//   supprimes: { id: date de suppression }
//
// Usage intensif : les rendez-vous et messages de plus de 12 mois (réglable) sont déplacés automatiquement dans des archives
// annuelles (« Archives\agenda-archive-AAAA.json ») : le fichier actif reste léger et rapide, l'historique reste consultable.
//
// Synchronisation entre PC associés : seulement ce qui a changé depuis le dernier échange (et non tout l'agenda),
// joint aux échanges habituels (sync.js). Chaque PC note la dernière version reçue de l'autre (« recu ») et ce que
// l'autre a confirmé avoir reçu (« ack ») ; un PC qui n'a encore rien reçu reçoit tout.
'use strict';

// Réglages communs au cabinet (settings.agenda, synchronisés entre les PC) :
//   jours : jours d'ouverture (0 = dimanche … 6 = samedi) ; horaires : { idKiné: { 1: [['08:00','12:00'], ['14:00','19:00']], … } }
//   (kiné sans horaires : toute la journée du cabinet) ; materiels : [{ id, nom, quantite }] (onde de choc, pressothérapie, balnéo…)
const AG_DEF = { debut: '08:00', fin: '20:00', pas: 15, duree: 30, jours: [1, 2, 3, 4, 5], masques: [], horaires: {}, materiels: [], motif: true };
const AG_DUREES = [10, 15, 20, 30, 40, 45, 60, 90, 120];
const AG_STATUTS = { '': 'Prévu', excuse: 'Absent excusé', absent: 'Absent non excusé', annule: 'Annulé' };
const AG_COLL = ['patients', 'rdv', 'notes', 'messages', 'lus', 'envois', 'chroniques']; // collections synchronisées (envois : SMS / e-mails demandés)
const AG_PX_BASE = 1.4; // pixels par minute dans la grille (1 h = 84 px)
let AG_PX = AG_PX_BASE; // plein écran : calculé pour que toute la journée tienne à l'écran
// Couleur d'un matériel sur les cartes de rendez-vous : celle des réglages, sinon une couleur proposée
const AG_COUL_MAT = ['#2b7de0', '#e08a1e', '#8a4fd0', '#1d9a6c', '#d0457e', '#b8860b', '#3aa6b9', '#7a6a58'];
// Cases à cocher des matériels, dans leur couleur de l'agenda (texte blanc ou foncé selon la couleur)
const agEncre = (c) => { const n = parseInt(String(c).slice(1), 16) || 0; return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? '#1b1b1b' : '#fff'; };
const agCasesMat = (attr, coches, liste = agReglages().materiels) => liste.map((mt) => { const c = agCouleurMat(mt); return `<label class="mat-case" style="--m:${c};--e:${agEncre(c)}"><input type="checkbox" ${attr}="${esc(mt.id)}" ${(coches || []).includes(mt.id) ? 'checked' : ''}> ${esc(mt.nom)}</label>`; }).join('');
const agCouleurMat = (mt, i) => mt.couleur || AG_COUL_MAT[Math.max(0, i === undefined ? agReglages().materiels.findIndex((x) => x.id === mt.id) : i) % AG_COUL_MAT.length];
const agStyleMat = (mt) => { const c = agCouleurMat(mt); return `--m:${c};--e:${agEncre(c)}`; };
let AG = null;
const AGX = { pat: new Map(), jour: new Map(), cle: new Map(), ecriture: Promise.resolve() };
const AGV = { date: null, vue: 'cabinet', prat: '', onglet: 'agenda', recherche: '' };

function agReglages() {
  const s = (S.data && S.data.settings.agenda) || {};
  const r = { ...AG_DEF, ...s };
  if (!Array.isArray(s.jours)) r.jours = s.samedi ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5];
  r.horaires = r.horaires || {}; r.materiels = r.materiels || []; r.masques = r.masques || [];
  return r;
}
// Heures de chaque semaine d'un kiné, un jour de la semaine : [['08:00','12:00']…] (celles du cabinet s'il n'a pas les siennes)
const agPlagesSemaine = (tId, dow) => { const h = agReglages().horaires[tId]; return h ? h[dow] || [] : agPlagesCabinet(); };
// Journée modifiée (heures-travail.js) : remplace, ce jour-là, les heures de chaque semaine
const agJournee = (tId, date) => (agReglages().journees || []).filter((x) => x.prat === tId && x.date === date).pop() || null;
const agEnMinutes = (l) => l.map(([a, b]) => [agMin(a), agMin(b)]).filter(([a, b]) => b > a);
// Plages de travail d'un kiné un jour donné, en minutes : [[début, fin], …] (cabinet entier si aucun horaire saisi)
function agPlages(tId, date) {
  const jo = agJournee(tId, date);
  if (jo) return agEnMinutes(jo.plages || []);
  const l = agEnMinutes(agPlagesSemaine(tId, D.parse(date).getDay()));
  const plus = agCreneaux(tId, date).filter((x) => !x.sansHeures);
  return plus.length ? agUnir([...l, ...plus.map((x) => [agMin(x.a), agMin(x.b)])]) : l;
}
// Créneaux ajoutés pour une seule date (clic sur le planning) : settings.agenda.creneaux [{ id, prat, date, a, b, mat? }].
// Depuis la 2.34.0 : matériel seulement (sansHeures : n'ajoute pas d'heures de travail) ; remplace : { mat, a, b } du créneau de chaque semaine remplacé ce jour-là
// Ceux de chaque semaine sont ajoutés directement aux horaires du kiné (et aux séances du matériel).
const agCreneaux = (tId, date) => (agReglages().creneaux || []).filter((x) => x.prat === tId && x.date === date);
// Plages qui se touchent ou se chevauchent : réunies
function agUnir(l) {
  const out = [];
  for (const [a, b] of [...l].sort((x, y) => x[0] - y[0])) { const d = out[out.length - 1]; if (d && a <= d[1]) d[1] = Math.max(d[1], b); else out.push([a, b]); }
  return out;
}
// Horaires d'ouverture du cabinet : une ou plusieurs périodes [['08:00','13:00'], ['16:30','20:00']]
function agPlagesCabinet() { const rg = agReglages(); return Array.isArray(rg.plages) && rg.plages.length ? rg.plages : [[rg.debut, rg.fin]]; }
const agDansPlages = (tId, date, a, b) => agPlages(tId, date).some(([x, y]) => a >= x && b <= y);
// Bornes de la grille : journée du cabinet, élargie aux horaires des kinés
function agBornes() {
  const rg = agReglages();
  let a = agMin(rg.debut), b = agMin(rg.fin);
  for (const h of Object.values(rg.horaires)) for (const l of Object.values(h || {})) for (const [x, y] of l || []) { a = Math.min(a, agMin(x)); b = Math.max(b, agMin(y)); }
  a = Math.floor(a / 60) * 60; b = Math.ceil(b / 60) * 60;
  return [a, Math.max(b, a + 60)];
}
// Grille affichée : élargie, ces jours-là seulement, aux rendez-vous et créneaux pris hors des horaires. l : [[début, fin]…] en minutes
function agElargir([a, b], l) {
  for (const [x, y] of l) { a = Math.min(a, x); b = Math.max(b, y); }
  return [Math.max(0, Math.floor(a / 60) * 60), Math.min(1440, Math.ceil(b / 60) * 60)];
}
function agBornesVue(colonnes) {
  const l = [], voir = (r) => l.push([agMin(r.heure), agMin(r.heure) + (Number(r.duree) || 15)]), dep = agDepRdv(), sel = AGV.selection;
  for (const c of colonnes) {
    [...agRdvDuJour(c.date, c.prat), ...agAnnulesDuJour(c.date, c.prat)].forEach(voir);
    l.push(...agPlages(c.prat, c.date));
    const ici = (d, p) => d === c.date && p === c.prat;
    for (const x of [...(dep ? [dep] : []), ...((AGX.deplacer || {}).serie || [])]) if (ici(x.date, x.praticienId)) voir(x);
    if (sel) for (const s of sel.slots) if (ici(s.date, s.prat)) voir({ heure: s.heure, duree: sel.duree });
  }
  return agElargir(agBornes(), l);
}
// Position gardée malgré une grille élargie ou revenue à la normale
function agBornesDessin(d0) { if (AGX.scrollGarde != null && AGX.d0 != null) AGX.scrollGarde += (AGX.d0 - d0) * AG_PX; AGX.d0 = d0; }
// Heure : liste entourée de − et +, par 15 minutes, au-delà des horaires prévus
const agPasHeure = (select) => `<div class="h-pas"><button type="button" data-hp="-15" title="15 minutes plus tôt" aria-label="15 minutes plus tôt">−</button>${select}<button type="button" data-hp="15" title="15 minutes plus tard" aria-label="15 minutes plus tard">+</button></div>`;
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-hp]'), s = b && $('select', b.parentElement);
  if (!s || s.disabled) return;
  const h = agHm(Math.max(0, Math.min(1425, agMin(s.value) + Number(b.dataset.hp))));
  if (h === s.value) return;
  if (![...s.options].some((o) => o.value === h)) s.add(new Option(h), [...s.options].findIndex((o) => o.value > h));
  s.value = h;
  for (const t of ['input', 'change']) s.dispatchEvent(new Event(t, { bubbles: true }));
});
// Choix du matériel : les favoris (Réglages de l’agenda › Matériel) en cases, les autres dans la liste du bouton « Choisir le matériel »
function agChoixMat(attr, coches) {
  const l = agReglages().materiels, autres = l.filter((x) => !x.favori);
  return agCasesMat(attr, coches, l.filter((x) => x.favori)) + (autres.length ? `<details class="mat-choix"><summary class="btn sm">${ico('plus', 14)}Choisir le matériel</summary><div class="mat-liste">${agCasesMat(attr, coches, autres)}</div></details><span class="mat-pris">${agMatPris(autres.filter((x) => (coches || []).includes(x.id)))}</span>` : '');
}
const agMatPris = (l) => l.map((x) => `<span class="ag-mat" style="${agStyleMat(x)}">${esc(x.nom)}</span>`).join('');
// Matériel coché dans la liste, rappelé à côté du bouton
const agMajMat = (el) => $$('.mat-choix', el).forEach((d) => { const ids = $$('input', d).filter((c) => c.checked).map((c) => [...c.attributes].find((a) => a.name.startsWith('data-')).value); d.nextElementSibling.innerHTML = agMatPris(ids.map(agMateriel).filter(Boolean)); });
document.addEventListener('change', (e) => { const d = e.target.closest && e.target.closest('.mat-choix'); if (d) agMajMat(d.parentElement); });
// Liste ouverte : posée par-dessus la fenêtre (qui la coupait), du côté où il y a le plus de place, avec son propre défilement
function agPlacerMat(d) {
  const l = $('.mat-liste', d), b = $('summary', d).getBoundingClientRect();
  if (!l || !d.open) return;
  l.style.maxHeight = 'none';
  const h = l.scrollHeight + 2, bas = innerHeight - b.bottom - 12, haut = b.top - 12, dessous = h <= bas || bas >= haut, max = Math.min(h, Math.max(120, dessous ? bas : haut));
  l.style.maxHeight = max + 'px';
  l.style.top = (dessous ? b.bottom + 4 : b.top - 4 - max) + 'px';
  l.style.left = Math.max(8, Math.min(b.left, innerWidth - l.offsetWidth - 8)) + 'px';
}
const agPlacerMats = (e) => { if (!(e.target.closest && e.target.closest('.mat-liste'))) $$('.mat-choix[open]').forEach(agPlacerMat); };
document.addEventListener('toggle', (e) => { if (e.target.matches && e.target.matches('.mat-choix')) agPlacerMat(e.target); }, true);
document.addEventListener('scroll', agPlacerMats, true);
window.addEventListener('resize', agPlacerMats);
// Liste ouverte : un clic à côté ou Échap la referme (sans fermer la fenêtre)
document.addEventListener('mousedown', (e) => $$('.mat-choix[open]').forEach((d) => { if (!d.contains(e.target)) d.open = false; }), true);
window.addEventListener('keydown', (e) => { const l = e.key === 'Escape' ? $$('.mat-choix[open]') : []; if (l.length) { e.preventDefault(); e.stopImmediatePropagation(); l.forEach((d) => { d.open = false; $('summary', d).focus(); }); } }, true);
// Durée d'un matériel (30 min par défaut) : cocher le matériel met le rendez-vous à cette durée, modifiable ensuite
const agDureeMat = (mt) => Number(mt && mt.duree) || 30;
function agMatDuree(el, attr, sel) {
  const s = $(sel, el), d = Math.max(0, ...$$(`[${attr}]`, el).filter((c) => c.checked).map((c) => agDureeMat(agMateriel(c.getAttribute(attr)))));
  if (!s || !d || Number(s.value) === d) return;
  if (![...s.options].some((o) => Number(o.value) === d)) { const o = new Option(d + ' min', d); s.add(o, [...s.options].findIndex((x) => Number(x.value) > d)); }
  s.value = String(d);
}
const agMateriel = (id) => agReglages().materiels.find((x) => x.id === id) || null;
// Places d'un matériel en groupe dans un créneau : celles du créneau si elles sont réglées, sinon celles du matériel
const AG_PLACES_GROUPE = 5;
const agPlacesMat = (mt, c = null) => (mt.groupe && c && Number(c.places)) || Number(mt.quantite) || 1;
// Places réglées sur le créneau même où tombe r (0 : aucune, celles du matériel valent)
function agPlacesPropres(r, mt) {
  if (!mt.groupe || !((mt.seances || []).some((s) => s.places) || agCreneaux(r.praticienId, r.date).some((x) => x.mat === mt.id && x.places))) return 0;
  const a = agMin(r.heure), g = agSeancesGroupe(r.praticienId, r.date).find((x) => x.mat.id === mt.id && x.a <= a && a < x.b);
  return g && g.propre ? g.places : 0;
}
// Matériel déjà entièrement occupé sur le créneau de r : [{ nom, quantite, pris: [rdv…] }]
function agConflitsMateriel(r) {
  const out = [];
  const a = agMin(r.heure), b = a + (Number(r.duree) || 0);
  for (const id of r.materiels || []) {
    const mt = agMateriel(id);
    if (!mt) continue;
    const propres = agPlacesPropres(r, mt), max0 = propres || Number(mt.quantite) || 1; // créneau à places propres : seuls les patients de ce kiné comptent
    const pris = (AGX.jour.get(r.date) || []).filter((x) => agActif(x) && x.id !== r.id && (!propres || x.praticienId === r.praticienId) && (x.materiels || []).includes(id) && agMin(x.heure) < b && a < agMin(x.heure) + (Number(x.duree) || 0));
    // Au même moment : nombre maximal d'appareils utilisés pendant le créneau
    let max = 0;
    for (const t of [a, ...pris.map((x) => agMin(x.heure))].filter((t) => t >= a && t < b)) max = Math.max(max, pris.filter((x) => agMin(x.heure) <= t && t < agMin(x.heure) + (Number(x.duree) || 0)).length);
    if (max >= max0) out.push({ nom: mt.nom, quantite: max0, pris, groupe: !!mt.groupe });
  }
  return out;
}
const agMin = (h) => { const [a, b] = String(h || '0:0').split(':').map(Number); return (a || 0) * 60 + (b || 0); };
const agHm = (m) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const agNow = () => new Date().toISOString();
// Date enregistrée (heure universelle) → jour et heure d'ici, « 2026-12-24T17:29 »
const agLocal = (s) => { if (!/Z$/.test(s || '')) return s || ''; const d = new Date(s), x = (n) => String(n).padStart(2, '0'); return `${D.iso(d)}T${x(d.getHours())}:${x(d.getMinutes())}`; };
const agFin = (r) => agHm(agMin(r.heure) + (Number(r.duree) || 0));

// ---------------- Chargement, index, enregistrement ----------------
function agNormaliser(a) {
  a = a && typeof a === 'object' ? a : {};
  return { format: 'lbk-agenda', version: 1, patients: a.patients || [], rdv: a.rdv || [], notes: a.notes || [], messages: a.messages || [], lus: a.lus || [], envois: a.envois || [], chroniques: a.chroniques || [], supprimes: a.supprimes || {} };
}
async function agCharger() {
  let s = null;
  try { s = await api.agendaLoad(); } catch {}
  try { AG = agNormaliser(s ? JSON.parse(s) : null); } catch { AG = agNormaliser(null); }
  agIndex();
  hiPrendre();
  anPrendre();
  setTimeout(() => agReattacher().catch(() => {}), 0);
  jmReprendre();
  setTimeout(() => { domLierTous().catch(() => {}); }, 0);
  agPurgerSupprimes();
  // Envois de plus de 31 jours : retirés (les contacts du mois restent comptés jusqu'au 31) ; ceux d'un rendez-vous restent un an dans son historique, sans leur texte
  { const il = (j) => new Date(Date.now() - j * 86400000).toISOString(), mois = il(31), an = il(366); AG.envois = AG.envois.filter((e) => (e.le || '') >= mois || ((e.le || '') >= an && (e.rdvId || e.pourRdv || e.rdvs || e.annulation))); for (const e of AG.envois) if ((e.le || '') < mois) delete e.texte; }
  // Archivage automatique : au démarrage (après coup), puis chaque nuit
  setTimeout(() => agArchiver().catch(() => {}), 15000);
  setInterval(() => agArchiver().catch(() => {}), 6 * 3600000);
}
function agIndex() {
  AGX.pat = new Map(AG.patients.map((p) => [p.id, p]));
  AGX.doublons = null; AGX.homonymes = null;
  // Fiches fusionnées (fusion.js) : ce qu'un autre PC a encore noté sur la fiche retirée passe sur la fiche gardée
  AGX.alias = new Map(AG.patients.flatMap((p) => (p.fusions || []).filter((f) => !AGX.pat.has(f.id)).map((f) => [f.id, p.id])));
  if (AGX.alias.size) for (const l of [AG.rdv, AG.envois, AG.chroniques, AG.notes]) for (const r of l) if (AGX.alias.has(r.patientId)) { r.patientId = AGX.alias.get(r.patientId); r.maj = agNow(); }
  AGX.cle = new Map(AG.patients.map((p) => [p.id, norm(`${p.nom || ''} ${p.prenom || ''} ${p.prenom || ''} ${p.nom || ''}`)]));
  AGX.jour = new Map();
  for (const r of AG.rdv) {
    if (r.statut === 'venu') r.statut = ''; // avant la 2.30.0 : présence cochée ; un patient est venu sauf s'il est noté absent ou excusé
    if (!AGX.jour.has(r.date)) AGX.jour.set(r.date, []);
    AGX.jour.get(r.date).push(r);
  }
  AGX.parPatient = null;
}
// Traces de suppression gardées 18 mois (le temps que tous les PC les aient reçues)
function agPurgerSupprimes() {
  const limite = new Date(Date.now() - 548 * 86400000).toISOString();
  for (const [id, t] of Object.entries(AG.supprimes)) if (t < limite) delete AG.supprimes[id];
}
// auto : fait par l'application (report, calendrier partagé…), pas par un geste : rien à annuler
function agEnregistrer({ sync = true, auto = false } = {}) {
  if (sync) depPerimer();
  if (sync) hiNoter(); else hiPrendre(); // historique des rendez-vous ; reçu d'un autre PC : déjà noté là-bas
  anNoter(!sync || auto);
  agIndex();
  pnActualiser();
  jmChange();
  if (sync) jmPrevoir();
  // Une écriture à la fois ; les demandes arrivées pendant ce temps partagent la suivante, qui prend l'état le plus récent
  if (!AGX.suivante) {
    AGX.suivante = AGX.ecriture.then(() => { AGX.suivante = null; return api.agendaSave(JSON.stringify(AG)); }).catch((e) => toast('Erreur d’enregistrement de l’agenda : ' + e.message, 'err'));
    AGX.ecriture = AGX.suivante;
  }
  if (sync) planSync();
  if (typeof rpReveil === 'function') rpReveil();
  return AGX.ecriture;
}
const agPatient = (id) => AGX.pat.get(id) || AGX.pat.get(AGX.alias.get(id)) || null;
function agRdvPatient(id) {
  if (!AGX.parPatient) {
    AGX.parPatient = new Map();
    for (const r of AG.rdv) { if (!AGX.parPatient.has(r.patientId)) AGX.parPatient.set(r.patientId, []); AGX.parPatient.get(r.patientId).push(r); }
  }
  return (AGX.parPatient.get(id) || []).slice().sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
}
const agActif = (r) => r.statut !== 'annule';
// Rendez-vous annulés, gardés barrés dans l'agenda jusqu'à ce qu'on les efface (annulePar : 'patient' ou 'cabinet')
const agAnnulesDuJour = (date, pratId) => (AGX.jour.get(date) || []).filter((r) => !agActif(r) && r.type !== 'perso' && (r.annulePar || r.annulationId) && !r.annuleEfface && (!pratId || r.praticienId === pratId));
const agAnnulePar = (r) => (r.statut !== 'annule' ? '' : r.annulePar || (r.annulationId ? 'cabinet' : ''));
// Motif donné par le patient (pour le cabinet : jamais dans un message ni une impression)
const agMotifAnnul = (r) => (r.statut === 'annule' && r.annuleMotif ? ' : ' + r.annuleMotif : '');
const agStatutTexte = (r) => AG_STATUTS[r.statut || ''] + ({ patient: ' par le patient', cabinet: ' par le cabinet' }[agAnnulePar(r)] || '');
function agMarquerAnnules(l, par, qui = agMoiNom(), motif = '') { const now = agNow(); for (const r of l) { Object.assign(r, { statut: 'annule', annulePar: par, annuleLe: now, maintenu: null, modifiePar: qui, maj: now }); if (motif) r.annuleMotif = motif; else delete r.annuleMotif; } }
// Masqués auparavant : à nouveau barrés sur le planning
const agAnnulesMasques = (date, pratId) => (AGX.jour.get(date) || []).filter((r) => !agActif(r) && r.type !== 'perso' && (r.annulePar || r.annulationId) && r.annuleEfface && (!pratId || r.praticienId === pratId));
async function agMontrerAnnules(l) {
  const now = agNow();
  for (const r of l) { delete r.annuleEfface; r.maj = now; }
  AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
  await agEnregistrer();
  if (S.view === 'agenda') render();
  toast(`${l.length} rendez-vous annulé${l.length > 1 ? 's' : ''} affiché${l.length > 1 ? 's' : ''}.`, 'ok');
}
async function agEffacerAnnules(l) {
  const now = agNow();
  for (const r of l) { r.annuleEfface = true; r.maj = now; }
  AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
  await agEnregistrer();
  if (S.view === 'agenda') render();
  toast(`${l.length} rendez-vous annulé${l.length > 1 ? 's' : ''} masqué${l.length > 1 ? 's' : ''}.`, 'ok', [['Annuler', async () => { for (const r of l) { const x = AG.rdv.find((y) => y.id === r.id); if (x) { delete x.annuleEfface; x.maj = agNow(); } } await agEnregistrer(); if (S.view === 'agenda') render(); }]]);
}
async function agRetablir(r) {
  const x = AG.rdv.find((y) => y.id === r.id);
  if (!x) return;
  const c = agConflits(x);
  if (c.length && !await ask({ title: 'Créneau repris', message: `${esc(c.map((y) => `${agLibelleRdv(y)} (${y.heure})`).join(', '))} : rétablir quand même ?`, ok: 'Rétablir' })) return;
  const prevenu = aiOublier(x);
  Object.assign(x, { statut: '', modifiePar: agMoiNom(), maj: agNow() });
  AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
  await agEnregistrer();
  if (S.view === 'agenda') render();
  rpCompteurs();
  toast(prevenu ? 'Rendez-vous rétabli. Le patient avait été averti de l’annulation : il est dans « À prévenir ».' : 'Rendez-vous rétabli.', prevenu ? 'alerte' : 'ok');
}
// Icônes « prévenu » (prevenu.js), ou « à prévenir » pour une annulation pas encore annoncée
function agBadge(r) {
  const l = pvMoyens(r), e = agActif(r) ? null : aiEtatRdv(r);
  if (e && e.appel) return '<span class="ag-aprev" title="Patient pas encore prévenu de l’annulation">à prévenir</span>' + pvIcones(l);
  if (r.maintenu && !r.maintenu.fait && aiMaintiens().some((x) => x.id === r.maintenu.id)) return '<span class="ag-aprev" title="Rétabli : le patient croit son rendez-vous annulé">à prévenir</span>' + pvIcones(l);
  return pvIcones(l);
}

// ---------------- Fenêtres à menu latéral (comme les Paramètres) ----------------
// cats : [[id, titre, icône, compteur]] ; sections : <section data-rg-cat="id">
const agMenuHTML = (cats, sections, titre) => `<div class="pm-grille rg-grille rg-fiche"><nav class="pm-nav" aria-label="${esc(titre)}">${cats.map(([id, t, ic, nb]) => `<button type="button" data-rg="${id}"><span class="pm-ico">${ICONS[ic]}</span><b>${t}</b><span class="rg-nb" data-rgnb="${id}">${nb || ''}</span></button>`).join('')}</nav><div>${sections}</div></div>`;
function agMenuLier(el, cat, apres) {
  const montrer = (id) => {
    $$('[data-rg-cat]', el).forEach((x) => { x.hidden = x.dataset.rgCat !== id; });
    $$('[data-rg]', el).forEach((b) => { const on = b.dataset.rg === id; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    fenOnglet(el, id, montrer);
    if (apres) apres(id);
  };
  $$('[data-rg]', el).forEach((b) => b.onclick = () => montrer(b.dataset.rg));
  montrer(cat);
  return montrer;
}
// PDF à imprimer ou à consulter : ouvert, jamais rangé sur le disque (fichier temporaire, effacé ensuite)
const agPdfTemp = (o) => api.generatePdf({ dir: '', mode: 'keep', open: true, compact: true, ...o, temp: true });
function agRdvDuJour(date, pratId) {
  return (AGX.jour.get(date) || []).filter((r) => agActif(r) && (!pratId || r.praticienId === pratId))
    .sort((a, b) => a.heure.localeCompare(b.heure));
}

// ---------------- Archivage (usage intensif) ----------------
const agLimiteArchive = () => D.addMonths(D.today(), -(Number(agReglages().archiveMois) || 12));
// Range des rendez-vous / messages dans les archives annuelles (fusion par identifiant côté hôte)
async function agVersArchives({ rdv = [], messages = [] }) {
  const parAn = new Map();
  const ajouter = (an, cle, x) => { if (!parAn.has(an)) parAn.set(an, { rdv: [], messages: [] }); parAn.get(an)[cle].push(x); };
  rdv.forEach((x) => ajouter(String(x.date).slice(0, 4), 'rdv', x));
  messages.forEach((x) => ajouter(String(x.le).slice(0, 4), 'messages', x));
  for (const [an, l] of parAn) await api.agendaArchiver(an, l);
  return parAn.size;
}
async function agArchiver() {
  if (!AG || AGX.archivage) return 0;
  AGX.archivage = true;
  try {
    const limite = agLimiteArchive();
    const rdv = AG.rdv.filter((x) => x.date < limite), messages = AG.messages.filter((x) => (x.le || '') < limite);
    if (!rdv.length && !messages.length) return 0;
    await agVersArchives({ rdv, messages });
    // Retirés de l'agenda actif sans trace de suppression : l'autre PC les archive de lui-même
    const ids = new Set([...rdv, ...messages].map((x) => x.id));
    AG.rdv = AG.rdv.filter((x) => !ids.has(x.id));
    AG.messages = AG.messages.filter((x) => !ids.has(x.id));
    const convs = new Set(AG.messages.map((x) => x.conv));
    AG.lus = AG.lus.filter((x) => convs.has(x.conv) || x.le >= limite);
    await agEnregistrer({ sync: false });
    return ids.size;
  } finally { AGX.archivage = false; }
}
// Historique archivé d'un patient (toutes années)
async function agRdvArchives(pId) {
  const out = [];
  for (const an of (await api.agendaArchives()) || []) {
    const a = await api.agendaArchive(an);
    if (a && a.rdv) out.push(...a.rdv.filter((x) => x.patientId === pId || AGX.alias.get(x.patientId) === pId));
  }
  return out.sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure));
}

// ---------------- Notes en tête de journée ----------------
const agNoteId = (date, pratId) => `no|${date}|${pratId || '*'}`;
// Toutes les notes d'une journée (pour un kiné, ou '' pour tout le cabinet), dans l'ordre d'écriture
const agNotes = (date, pratId) => AG.notes.filter((n) => n.date === date && (n.praticienId || '') === (pratId || '') && (n.id === agNoteId(date, pratId) || n.id.startsWith(agNoteId(date, pratId) + '|')))
  .sort((a, b) => (a.id === agNoteId(date, pratId) ? -1 : b.id === agNoteId(date, pratId) ? 1 : String(a.cree || a.maj).localeCompare(String(b.cree || b.maj))));
const agNote = (date, pratId) => agNotes(date, pratId)[0] || null;
// Écrit une note : id donné → modifie (texte vide = efface) ; sans id → nouvelle note (à côté des autres)
async function agEcrireNote(date, pratId, texte, par, idNote) {
  const base = agNoteId(date, pratId), t = String(texte || '').trim(), now = agNow();
  const cur = idNote ? AG.notes.find((n) => n.id === idNote && (n.id === base || n.id.startsWith(base + '|'))) : null;
  masquerSurvol();
  if (!t) { if (!cur) return; AG.notes = AG.notes.filter((n) => n.id !== cur.id); AG.supprimes[cur.id] = now; }
  else if (cur) Object.assign(cur, { texte: t, par, maj: now });
  else {
    const id = AG.notes.some((n) => n.id === base) ? base + '|' + uid() : base;
    delete AG.supprimes[id];
    AG.notes.push({ id, date, praticienId: pratId || '', texte: t, par, cree: now, maj: now });
  }
  await agEnregistrer();
}
// Notes d'une journée affichées en tête : une étiquette par note, plus « + note »
function agNotesHTML(date, pratId, cabinet) {
  const l = agNotes(date, pratId), cle = `${date}|${esc(pratId || '')}`;
  // Au-delà de deux notes : la première, puis « N autres notes »
  const vues = l.length > 2 ? l.slice(0, 1) : l, cl = cabinet ? 'ag-note-jour' : 'ag-th-note';
  const html = vues.map((n) => `<button class="${cl} pleine" data-note="${cle}|${esc(n.id)}" data-sn="${esc(n.id)}">📝 ${cabinet ? '<b>Cabinet</b> : ' : ''}${esc(n.texte)}</button>`).join('')
    + (l.length > 2 ? `<button class="${cl} pleine autres" data-notes="${cle}">${l.length - 1} autres notes</button>` : '');
  return cabinet && html ? `<div class="ag-notes-jour">${html}</div>` : html;
}
const agPlusNote = (date, pratId) => `<button class="ag-plus" data-note="${date}|${esc(pratId || '')}|" title="Ajouter une note" aria-label="Ajouter une note"><span aria-hidden="true">📝</span></button>`;
// Toutes les notes d'une journée
function ouvrirNotes(date, pratId) {
  const l = agNotes(date, pratId);
  const m = modal({
    title: `Notes du ${D.dayShort(date)} — ${pratId ? agNomPrat(pratId) : 'tout le cabinet'}`,
    body: `<div class="ag-notes-liste">${l.map((n) => `<button type="button" data-nl="${esc(n.id)}"><span>${esc(n.texte)}</span><small>${esc(agQui(n.par) || '—')}, ${esc(D.fr(n.maj.slice(0, 10)))}</small></button>`).join('')}</div>`,
    footer: '<button class="btn primary" data-nl="">Ajouter une note</button>',
  });
  $$('[data-nl]', m.el).forEach((b) => b.onclick = () => { m.close(); editerNote(date, pratId, b.dataset.nl); });
}
// Nombre de rendez-vous de patients (sans les rendez-vous personnels)
const agNbRdv = (date, pratId) => agRdvDuJour(date, pratId).filter((r) => r.type !== 'perso').length;
function editerNote(date, pratId, idNote) {
  const n = idNote ? AG.notes.find((x) => x.id === idNote) || null : null;
  const m = modal({
    title: `Note du ${D.dayShort(date)} — ${pratId ? agNomPrat(pratId) : 'tout le cabinet'}`,
    body: `<textarea id="noteTxt" rows="4" style="width:100%" placeholder="ex. arrive à 10 h, formation l’après-midi, prévenir les patients…">${esc(n ? n.texte : '')}</textarea>
      ${n ? `<p class="muted small">Écrite par ${esc(agQui(n.par) || '—')}, le ${esc(D.fr(agLocal(n.maj).slice(0, 10)))} à ${esc(agLocal(n.maj).slice(11, 16))}.</p>` : ''}`,
    footer: `${n ? '<button class="btn danger" data-suppr>Effacer</button>' : ''}<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Enregistrer</button>`,
  });
  setTimeout(() => $('#noteTxt', m.el).focus(), 30);
  $('[data-c]', m.el).onclick = () => m.close();
  const fin = async (t) => { await agEcrireNote(date, pratId, t, agMoiNom(), n ? n.id : ''); m.close(); if (S.view === 'agenda') render(); };
  $('[data-ok]', m.el).onclick = () => fin($('#noteTxt', m.el).value);
  const sup = $('[data-suppr]', m.el);
  if (sup) sup.onclick = () => fin('');
}
// Qui utilise ce PC (messagerie, notes) : la secrétaire par défaut
const agMoi = () => (S.data && S.data.settings.messagerieMoi) || 'secretariat';
// Noté « Secrétariat » dans les données ; affiché sous le nom choisi (Annuaire › Secrétariat), anciens rendez-vous compris
const agMoiNom = () => (agMoi() === 'secretariat' ? 'Secrétariat' : agNomPrat(agMoi()));
const agSecretariat = () => agReglages().secretariat || 'Secrétariat';
const agQui = (n) => String(n || '').replace(/^Secrétariat(?= \(téléphone\)$|$)/, () => agSecretariat());
// Libellé d'un rendez-vous : patient, ou libellé d'un rendez-vous personnel
const agLibelleRdv = (r) => (r.type === 'perso' ? r.libelle || 'Personnel' : agNomPatient(agPatient(r.patientId)));

// ---------------- Synchronisation entre PC ----------------
const AG_MARQUES = 'lbk-agenda-marques';
function agMarques() { try { return JSON.parse(localStorage.getItem(AG_MARQUES) || '{}'); } catch { return {}; } }
function agSetMarques(m) { try { localStorage.setItem(AG_MARQUES, JSON.stringify(m)); } catch {} }

// Fiches de kinés réunies (sync.js) : les rendez-vous, notes, chroniques et messages suivent la fiche gardée
async function agReattacher() {
  const al = S.data.fusionnes || {}, re = (id) => { for (let i = 0; al[id] && i < 9; i++) id = al[id]; return id; }, now = agNow();
  if (!AG || !Object.keys(al).length) return 0;
  let n = 0;
  const champ = (l, k) => { for (const x of l) if (al[x[k]]) { x[k] = re(x[k]); x.maj = now; n++; } };
  champ(AG.rdv, 'praticienId'); champ(AG.chroniques, 'praticienId'); champ(AG.patients, 'kineId'); champ(AG.messages, 'de');
  for (const r of AG.rdv) if ((r.histo || []).some((h) => (h.de && al[h.de[2]]) || (h.a && al[h.a[2]]))) { r.histo = r.histo.map((h) => ({ ...h, ...(Array.isArray(h.de) ? { de: h.de.map((v, i) => (i === 2 ? re(v) : v)) } : {}), ...(Array.isArray(h.a) ? { a: h.a.map((v, i) => (i === 2 ? re(v) : v)) } : {}) })); r.maj = now; n++; }
  for (const x of AG.notes.filter((y) => al[y.praticienId])) {
    const p = re(x.praticienId), base = agNoteId(x.date, p);
    AG.supprimes[x.id] = now; delete AG.supprimes[base];
    Object.assign(x, { id: AG.notes.some((y) => y.id === base) ? base + '|' + uid() : base, praticienId: p, maj: now }); n++;
  }
  const conv = (c) => (String(c).includes('~') ? String(c).split('~').map(re).sort().join('~') : c);
  for (const x of AG.messages) if (conv(x.conv) !== x.conv) { x.conv = conv(x.conv); x.maj = now; n++; }
  for (const x of AG.lus.filter((y) => conv(y.conv) !== y.conv || al[y.qui])) {
    AG.supprimes[x.id] = now; AG.lus = AG.lus.filter((y) => y !== x); n++;
    const c = conv(x.conv), q = re(x.qui), id = c + '|' + q, d = AG.lus.find((y) => y.id === id);
    if (!d) AG.lus.push({ id, conv: c, qui: q, le: x.le, maj: now }); else if (x.le > d.le) Object.assign(d, { le: x.le, maj: now });
  }
  if (n) { hiPrendre(); await agEnregistrer({ auto: true }); }
  return n;
}
// Empreinte de chaque liste (identifiants et dates de modification) : si l'autre PC n'a pas la même, tout est renvoyé une fois
function agEmpreinte() {
  const limite = agLimiteArchive(), h = (t) => { let v = 2166136261; for (let i = 0; i < t.length; i++) v = Math.imul(v ^ t.charCodeAt(i), 16777619); return v >>> 0; };
  return Object.fromEntries(AG_COLL.map((c) => { let n = 0, s = 0; for (const x of AG[c]) { if ((c === 'rdv' && x.date < limite) || (c === 'messages' && (x.le || '') < limite) || c === 'lus') continue; n++; s = (s + h(x.id + '|' + (x.maj || ''))) >>> 0; } return [c, n + '.' + s]; }));
}

// Changements à envoyer au PC « peerId » (tout, s'il n'a encore rien confirmé)
function agendaPaquet(peerId) {
  if (!AG || !peerId) return null;
  const mq = agMarques(), ack = AGX.toutEnvoyer && AGX.toutEnvoyer.has(peerId) ? '' : (mq.ack || {})[peerId] || '';
  const vide = !AG.patients.length && !AG.rdv.length && !AG.messages.length;
  // Marge de 10 minutes : renvoyer deux fois une fiche est sans effet, en oublier une ne l'est pas
  const depuis = ack ? new Date(Date.parse(ack) - 600000).toISOString() : '';
  const pris = (x) => !depuis || (x.maj || '') >= depuis;
  const supprimes = {};
  for (const [id, t] of Object.entries(AG.supprimes)) if (!depuis || t >= depuis) supprimes[id] = t;
  const pq = { de: (S.lan && S.lan.id) || '', now: agNow(), ack: vide ? '' : (mq.recu || {})[peerId] || '', supprimes, empreinte: agEmpreinte(), ...(depuis ? {} : { complet: true }) };
  for (const c of AG_COLL) pq[c] = AG[c].filter(pris);
  if (AGX.toutEnvoyer) AGX.toutEnvoyer.delete(peerId);
  return pq;
}

// Changements reçus du PC « peerId » ; renvoie true si l'agenda a changé
// reponse : l'autre PC a déjà reçu nos changements ; les deux agendas doivent alors être identiques
function agendaRecevoir(peerId, p, reponse = false) {
  if (!AG || !p || !peerId) return false;
  if (JM.t) jmVerifier().catch(() => {}); // changements faits ici, avant ceux de l'autre PC (qui prévient lui-même)
  let change = false, accuses = false; // accuses : SMS « reçu » que l'autre PC n'avait pas, à lui renvoyer
  for (const [id, t] of Object.entries(p.supprimes || {})) if (!AG.supprimes[id] || t > AG.supprimes[id]) AG.supprimes[id] = t;
  // Éléments déjà archivés ici (plus d'un an) : rangés dans les archives, pas remis dans l'agenda actif
  const limite = agLimiteArchive(), vieux = { rdv: [], messages: [] };
  for (const c of AG_COLL) {
    const m = new Map(AG[c].map((x) => [x.id, x]));
    for (const x of p[c] || []) {
      if ((c === 'rdv' && x.date < limite) || (c === 'messages' && (x.le || '') < limite)) { vieux[c].push(x); continue; }
      const cur = m.get(x.id);
      const neuf = !cur || (x.maj || '') > (cur.maj || ''), y = c === 'rdv' || c === 'envois' ? (neuf ? rmFusion(x, cur) : rmFusion(cur, x)) : neuf ? x : cur;
      if (y !== cur) { m.set(x.id, y); change = true; }
      if (y !== cur && y !== x) accuses = true;
    }
    const liste = [...m.values()].filter((x) => !(AG.supprimes[x.id] && AG.supprimes[x.id] >= (x.maj || '')));
    if (liste.length !== AG[c].length) change = true;
    AG[c] = liste;
  }
  if (vieux.rdv.length || vieux.messages.length) agVersArchives(vieux).catch(() => {});
  const mq = agMarques();
  mq.recu = { ...(mq.recu || {}), [peerId]: p.now || '' };
  if (p.ack) mq.ack = { ...(mq.ack || {}), [peerId]: p.ack };
  agSetMarques(mq);
  AGX.toutEnvoyer = AGX.toutEnvoyer || new Set();
  if (p.complet && !reponse) AGX.toutEnvoyer.add(peerId); // échange complet demandé : on répond de même
  // Agendas différents malgré l'échange (sauvegarde restaurée sur un PC…) : tout est renvoyé, trois fois au plus
  if (reponse && p.empreinte && !p.complet) {
    const moi = agEmpreinte(), n = (AGX.complets || (AGX.complets = {}))[peerId] || 0;
    if (n < 3 && AG_COLL.some((c) => moi[c] !== p.empreinte[c])) { AGX.complets[peerId] = n + 1; AGX.toutEnvoyer.add(peerId); setTimeout(planSync, 0); }
  }
  if (change) {
    agEnregistrer({ sync: false });
    if (accuses) { AGX.toutEnvoyer.add(peerId); setTimeout(planSync, 0); }
    rmRattraper().catch(() => {});
    jmReprendre();
    agReattacher().catch(() => {});
    if (S.view === 'agenda' || S.view === 'messages') rendreSansSaut();
    if (typeof majBadgeMessages === 'function') majBadgeMessages(true);
  }
  return change;
}

// ---------------- Praticiens, jours ouverts, absences ----------------
function agPraticiens() {
  const masques = agReglages().masques || [];
  return P.list('titulaire', { court: true }).filter((t) => !masques.includes(t.id));
}
const agOuvert = (date) => !D.holidayName(date) && agReglages().jours.includes(D.parse(date).getDay());
function agAbsence(tId, date) {
  if (typeof periodesAbsence !== 'function') return null;
  const ps = periodesAbsence([tId], date, date);
  if (!ps.length) return null;
  const p = ps[0];
  const remp = p.contrats.filter((c) => c.debut <= date && date <= c.fin).map(nomRemplacant).filter(Boolean);
  if (remp.length) return { remplace: true, texte: 'Remplacé par ' + remp.join(', ') };
  if (p.pourvu) return { remplace: true, texte: 'Remplacé' + (p.remplacantHors ? ' par ' + p.remplacantHors : '') };
  return { remplace: false, texte: p.sans ? 'Absent (pas de remplacement)' : 'Absent, non remplacé' };
}
// Dans l'appli : surnom, sinon « Prénom N. ». Documents remis au patient : agNomPratLong
const agNomPrat = (id) => { const t = P.get(id); return t ? nomCourt(t) : '—'; };
const agNomPratLong = (id) => P.display(P.get(id));
const agNomPatient = (p) => (p && fuInitiale(p) && p.prenom ? `${p.prenom} ${p.nom}` : p ? `${(p.nom || '').toUpperCase()} ${p.prenom || ''}`.trim() || '—' : 'Patient supprimé');
function agAge(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
  const t = D.today();
  let a = Number(t.slice(0, 4)) - Number(iso.slice(0, 4));
  if (t.slice(5) < iso.slice(5)) a--;
  return a >= 0 && a < 130 ? `${a} an${a > 1 ? 's' : ''}` : '';
}
const agTel = (t) => (typeof telFormat === 'function' ? telFormat(t) : t || '');
// Numéro cliquable : menu Appeler / SMS (rappels.js, rpMenuTel)
const agTelLien = (p, t) => (p && t ? `<a href="#" class="ag-tel" data-tel-p="${esc(p.id)}" data-tel="${esc(t)}" title="Appeler ou envoyer un SMS">📞 ${esc(agTel(t))}</a>` : '');

// Rendez-vous qui chevauchent r (même kiné, même jour)
function agConflits(r) {
  const a = agMin(r.heure), b = a + (Number(r.duree) || 0);
  // Séance en groupe (piscine…) : pas de conflit avec les autres patients du même groupe (les places sont comptées par agConflitsMateriel)
  const groupes = (r.materiels || []).filter((id) => (agMateriel(id) || {}).groupe);
  const autres = agRdvDuJour(r.date, r.praticienId).filter((x) => x.id !== r.id && !(groupes.length && groupes.some((id) => (x.materiels || []).includes(id))))
    .map((x) => ({ x, a: agMin(x.heure), b: agMin(x.heure) + (Number(x.duree) || 0), perso: x.type === 'perso' }));
  return agTrop(autres, agOuvertures(r.praticienId, r.date), a, b, r.type === 'perso').map((y) => y.x);
}
// Créneaux où le kiné reçoit plusieurs patients en même temps : [{ a, b, places }]. Un seul jour : creneaux[].places ;
// chaque semaine : settings.agenda.multiples [{ id, prat, jour, a, b, places }]
function agMultiples(prat, date) {
  const dow = D.parse(date).getDay(), jo = agJournee(prat, date);
  return [...agCreneaux(prat, date).filter((x) => x.places > 1 && (x.mat || !jo) && !(agMateriel(x.mat) || {}).groupe), ...(jo ? jo.multi || [] : (agReglages().multiples || []).filter((x) => x.prat === prat && x.jour === dow))]
    .map((x) => ({ a: agMin(x.a), b: agMin(x.b), places: Number(x.places) || 1 }));
}
// Places du kiné à chaque moment, tous créneaux ouverts en même temps réunis : [{ a, b, places }]
function agOuvertures(prat, date) {
  const multi = agMultiples(prat, date), sc = agSeancesGroupe(prat, date);
  if (!multi.length && sc.length < 2 && !sc.some((g) => g.mat.groupe)) return [];
  const t = [...new Set([...multi, ...sc].flatMap((x) => [x.a, x.b]))].sort((x, y) => x - y), out = [];
  for (let i = 0; i + 1 < t.length; i++) {
    const ici = (l) => l.filter((x) => x.a <= t[i] && t[i] < x.b), s = ici(sc);
    const places = Math.max(0, ...ici(multi).map((x) => x.places), new Set(s.filter((g) => !g.mat.groupe).map((g) => g.mat.id)).size) + s.filter((g) => g.mat.groupe).reduce((n, g) => n + g.places, 0);
    if (places > 1) out.push({ a: t[i], b: t[i + 1], places });
  }
  return out;
}
// Parmi « autres » [{ a, b, perso }], ceux qui empêchent un rendez-vous de a à b : à aucun moment plus de patients que de places
function agTrop(autres, zones, a, b, perso = false) {
  const l = autres.filter((x) => x.a < b && a < x.b);
  if (!l.length || !zones.length || perso) return l;
  const gene = new Set();
  for (const t of [a, ...l.map((x) => x.a), ...zones.flatMap((z) => [z.a, z.b])]) {
    if (t < a || t >= b) continue;
    const ici = l.filter((x) => x.a <= t && t < x.b), places = Math.max(1, ...zones.filter((z) => z.a <= t && t < z.b).map((z) => z.places));
    if (ici.length >= places || ici.some((x) => x.perso)) ici.forEach((x) => gene.add(x));
  }
  return l.filter((x) => gene.has(x));
}
// Matériel des créneaux étiquetés (piscine, onde de choc…) à cet horaire : affecté automatiquement au rendez-vous
function agMatsCreneau(prat, date, heure, duree = 0) {
  const a = agMin(heure), d = Number(duree) || 0;
  return [...new Set(agSeancesGroupe(prat, date).filter((g) => (a >= g.a && a < g.b) || (d && Math.min(a + d, g.b) - Math.max(a, g.a) >= d / 2)).map((g) => g.mat.id))];
}
// Rendez-vous qui change de créneau : il quitte le matériel de l'ancien et prend celui du nouveau
function agMatsDeplace(r, c) {
  const a = r.materiels || [], n = { ...r, ...c };
  if (r.type === 'perso') return a;
  const vieux = agMatsCreneau(r.praticienId, r.date, r.heure, r.duree), neuf = agMatsCreneau(n.praticienId, n.date, n.heure, n.duree);
  return [...new Set([...a.filter((x) => !vieux.includes(x)), ...neuf.filter((x) => a.includes(x) || !(r.matLibre && vieux.includes(x)))])];
}
// Emplacements de rendez-vous d'un créneau à plusieurs places : [{ a, b, places, mat }], coupés à la durée habituelle
const AG_PLACES_MAX = 10;
function agZones(prat, date) {
  const pas = agReglages().duree, out = agSeancesDecoupees(prat, date).filter((g) => g.mat.groupe && g.places > 1).map((g) => ({ a: g.a, b: g.b, places: Math.min(AG_PLACES_MAX, g.places), mat: g.mat }));
  for (const z of agMultiples(prat, date)) for (let a = z.a; a < z.b; a += pas) {
    const b = Math.min(a + pas, z.b);
    if (!out.some((x) => x.a < b && a < x.b)) out.push({ a, b, places: z.places, mat: null });
  }
  return out;
}
// Emplacements encore libres, à côté des rendez-vous déjà pris
function agPlacesLibres(zones, evs) {
  return zones.flatMap((z) => {
    const tous = evs.filter((e) => e.a < z.b && z.a < e.b), ici = tous.filter((e) => agActif(e.r));
    if (ici.some((e) => e.r.type === 'perso')) return [];
    const n = Math.max(z.places + tous.length - ici.length, ...tous.map((e) => e.n)), pris = new Set(tous.map((e) => e.lane)), out = [];
    for (let l = 0; l < n && out.length < z.places - ici.length; l++) if (!pris.has(l)) out.push({ ...z, lane: l, n });
    return out;
  });
}
// Deux rendez-vous qui se chevauchent, même en partie (heures seulement)
const agChevauche = (a, b) => agMin(a.heure) < agMin(b.heure) + (Number(b.duree) || 5) && agMin(b.heure) < agMin(a.heure) + (Number(a.duree) || 5);
// Le patient a un autre rendez-vous au même moment
const agDouble = (r) => agActif(r) && r.type !== 'perso' && agMemeJour(r.patientId, r.date, r.id).some((y) => agChevauche(r, y));
// Rendez-vous d'un patient mis en évidence : nom survolé, sinon patient de la dernière fenêtre masquée
function agSurvolPatient(id) { if ((AGX.survolPat || '') === (id || '')) return; AGX.survolPat = id || ''; agSurligner(); }
function agSurligner() {
  const g = $('.ag-grille');
  if (!g) return;
  let id = AGX.survolPat || '';
  if (!id) for (const m of fenMasquees().reverse()) { const f = [...m.l].reverse().find((x) => x.nav && x.nav.patient && x.nav.patient()); if (f) { id = f.nav.patient(); break; } }
  $$('.ag-ev', g).forEach((ev) => ev.classList.toggle('surligne', !!id && ev.dataset.pid === id));
}
// Autres rendez-vous du patient le même jour
const agMemeJour = (pId, date, sauf) => (pId && date ? agRdvPatient(pId).filter((x) => agActif(x) && x.date === date && x.id !== sauf) : []);
// … dont ceux au même moment : alerte rouge, et confirmation avant d'enregistrer
const agMemeHeure = (x) => (x.type === 'perso' ? [] : agMemeJour(x.patientId, x.date, x.id).filter((y) => agChevauche(x, y)));
const agTexteMemeHeure = (l) => 'patient déjà pris à la même heure (' + agTexteMemeJour(l) + ')';
const agTexteMemeJour = (l) => l.map((y) => `${y.heure}–${agFin(y)} avec ${agNomPrat(y.praticienId)}${(y.materiels || []).map(agMateriel).filter(Boolean).map((x) => ' (' + x.nom + ')').join('')}`).join(', ');
// Prise de rendez-vous : ceux du patient ressortent dans le planning, les autres s'estompent, et ses jours déjà pris sont signalés
const agPatientVise = () => (AGV.selection ? AGV.selection.patientId || '' : AGX.prisePat || '');
function agMarquerPatient() {
  const g = $('.ag-grille'), id = agPatientVise(), p = id && agPatient(id);
  if (!g) return;
  $$('.ag-th-pris').forEach((x) => x.remove());
  g.classList.toggle('vise', !!p);
  const siens = new Map((p ? agRdvPatient(id).filter(agActif) : []).map((r) => [r.id, r]));
  $$('.ag-ev', g).forEach((ev) => ev.classList.toggle('du-patient', siens.has(ev.dataset.rdv)));
  const cols = $$('.ag-col', g), tetes = $$('.ag-th', g), pris = [], cabinet = AGV.vue === 'cabinet';
  for (const date of new Set(cols.map((c) => c.dataset.date))) {
    const l = [...siens.values()].filter((r) => r.date === date).sort((a, b) => a.heure.localeCompare(b.heure));
    cols.forEach((c, i) => {
      if (c.dataset.date !== date) return;
      c.classList.toggle('jour-pris', l.length > 0);
      if (l.length && !cabinet) tetes[i].insertAdjacentHTML('afterbegin', `<span class="ag-th-pris" title="${esc(agTexteMemeJour(l))}">⚠ déjà pris à ${esc(l.map((r) => r.heure).join(', '))}</span>`);
    });
    pris.push(...l);
  }
  const box = $('#agPris');
  if (!box) return;
  box.classList.toggle('rouge', !!AGV.selection && AGV.selection.slots.some((sl) => agSlotDouble(sl) === 2));
  const unJour = cabinet || AGV.vue === 'jour';
  box.hidden = !pris.length;
  if (pris.length) box.innerHTML = `${ico('bell', 22)}<div><b>${agNomLien(p)} a déjà ${pris.length > 1 ? pris.length + ' rendez-vous' : 'un rendez-vous'} ${unJour ? 'ce jour-là' : 'cette semaine'}</b><span>${esc(pris.map((r) => (unJour ? '' : capitaliser(D.dayShort(r.date)) + ' ') + agTexteMemeJour([r])).join(' ; '))}</span></div>`;
}
// Numéro de chaque rendez-vous pointé, dans l'ordre du temps (pas celui des clics)
function agRangs(slots) {
  const out = [];
  slots.map((s, k) => [s.date + s.heure, k]).sort((a, b) => a[0].localeCompare(b[0]) || a[1] - b[1]).forEach(([, k], n) => { out[k] = n + 1; });
  return out;
}
// Créneau coché un jour où le patient a déjà un rendez-vous (ou un autre créneau coché)
// 2 : au même moment, 1 : le même jour, 0 : non
function agSlotDouble(sl) {
  const s = AGV.selection;
  if (!s.patientId) return 0;
  const l = [...agMemeJour(s.patientId, sl.date, ''), ...s.slots.filter((x) => x !== sl && x.date === sl.date).map((x) => ({ heure: x.heure, duree: x.duree || s.duree }))];
  return l.some((x) => agChevauche(x, { heure: sl.heure, duree: sl.duree || s.duree })) ? 2 : l.length ? 1 : 0;
}
// « Toc toc » : deux petits coups sur du bois (le téléphone des SMS répond par le même son)
function agToc() {
  try {
    agAudio = agAudio || new AudioContext();
    if (agAudio.state === 'suspended') agAudio.resume();
    for (const d of [0.02, 0.2]) {
      const t = agAudio.currentTime + d;
      for (const [f, vol, dur] of [[230, 0.5, 0.09], [610, 0.22, 0.045]]) {
        const o = agAudio.createOscillator(), g = agAudio.createGain();
        o.type = 'sine'; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f * 0.72, t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(agAudio.destination); o.start(t); o.stop(t + dur + 0.02);
      }
    }
  } catch {}
}
// Petit son d'alerte (deux notes)
let agAudio = null;
function agSon(notes = [[880, 0], [660, 0.16]]) {
  AGX.sons = (AGX.sons || 0) + 1;
  try {
    agAudio = agAudio || new AudioContext();
    if (agAudio.state === 'suspended') agAudio.resume();
    notes.forEach(([f, d]) => {
      const o = agAudio.createOscillator(), g = agAudio.createGain(), t = agAudio.currentTime + d;
      o.frequency.value = f; o.connect(g); g.connect(agAudio.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.start(t); o.stop(t + 0.17);
    });
  } catch {}
}
// Créneau de matériel de chaque semaine changé ou retiré ce jour-là
const agRemplace = (prat, date, mat, a, b) => agCreneaux(prat, date).some((x) => x.remplace && x.remplace.mat === mat && x.remplace.a === a && x.remplace.b === b);
// Créneaux réservés à un matériel (piscine, onde de choc…) pour un kiné et un jour : [{ mat, a, b, n, places, propre }]
// En groupe : un créneau « ce jour seulement » remplace, sur ses heures, celui de chaque semaine
function agSeancesGroupe(prat, date) {
  const dow = D.parse(date).getDay(), out = [], duJour = agCreneaux(prat, date).filter((x) => x.mat), jo = agJournee(prat, date), heures = jo && agEnMinutes(jo.plages || []);
  for (const mt of agReglages().materiels) {
    for (const se of mt.seances || []) {
      if (se.prat && se.prat !== prat) continue;
      if (!(se.jours || []).includes(dow)) continue;
      let plages = (agLirePlages(se.horaires || '') || []).filter(([h0, h1]) => !agRemplace(prat, date, mt.id, h0, h1)).map(([h0, h1]) => [agMin(h0), agMin(h1)]);
      if (heures) plages = plages.flatMap(([a, b]) => heures.map(([c, d]) => [Math.max(a, c), Math.min(b, d)]).filter(([c, d]) => c < d)); // journée raccourcie : pas de matériel hors des heures
      if (mt.groupe) for (const x of duJour) if (x.mat === mt.id) { const c = agMin(x.a), d = agMin(x.b); plages = plages.flatMap(([a, b]) => (c < b && a < d ? [[a, c], [d, b]].filter(([y, z]) => y < z) : [[a, b]])); }
      for (const [a, b] of plages) {
        const n = agRdvDuJour(date, prat).filter((x) => (x.materiels || []).includes(mt.id) && agMin(x.heure) < b && a < agMin(x.heure) + (Number(x.duree) || 0)).length;
        out.push({ mat: mt, a, b, n, places: agPlacesMat(mt, se), propre: !!(mt.groupe && se.places) });
      }
    }
  }
  for (const x of duJour) {
    const mt = agMateriel(x.mat), a = agMin(x.a), b = agMin(x.b);
    if (!mt || out.some((y) => y.mat.id === mt.id && y.a < b && a < y.b)) continue;
    out.push({ mat: mt, a, b, places: agPlacesMat(mt, x), propre: !!(mt.groupe && x.places), n: agRdvDuJour(date, prat).filter((r) => (r.materiels || []).includes(mt.id) && agMin(r.heure) < b && a < agMin(r.heure) + (Number(r.duree) || 0)).length });
  }
  return out;
}
// Pour l'affichage : les séances en groupe sont découpées à la durée du matériel (½ heure par défaut), chacune avec ses places
function agSeancesDecoupees(prat, date) {
  return agSeancesGroupe(prat, date).flatMap((g) => {
    if (!g.mat.groupe) return [g];
    const out = [], pas = agDureeMat(g.mat);
    for (let a = g.a; a < g.b; a += pas) {
      const b = Math.min(a + pas, g.b);
      out.push({ mat: g.mat, a, b, places: g.places, n: agRdvDuJour(date, prat).filter((r) => (r.materiels || []).includes(g.mat.id) && agMin(r.heure) < b && a < agMin(r.heure) + (Number(r.duree) || 0)).length });
    }
    return out;
  });
}
// Rendez-vous déplacé (autre jour ou autre heure) : le rappel déjà envoyé portait sur l'ancien horaire, il sera renvoyé
function agRappelAZero(r, avant) {
  if (avant === r.date + r.heure) return;
  hiGarderRappels(r, avant);
  if (r.rappelSms) r.rappelTour = (Number(r.rappelTour) || 0) + 1; // l'appli SMS n'envoie jamais deux fois le même tour
  for (const k of ['rappelMail', 'rappelSms', 'rappelSmsRef', 'rappelSmsEtat', 'rappelSmsEtatLe', 'rappelSmsErreur', 'rappelSmsEssais', 'rappelSmsAvec']) delete r[k];
}
// Tous les problèmes d'un rendez-vous (pour les séries et les reports) : [] si aucun
function agProblemes(x) {
  const out = [], mh = agMemeHeure(x);
  if (mh.length) out.push(agTexteMemeHeure(mh));
  const c = agConflits(x);
  if (c.length) out.push('créneau pris par ' + c.map((y) => `${agLibelleRdv(y)} (${y.heure})`).join(', '));
  const cm = agConflitsMateriel(x);
  if (cm.length) out.push(cm.map((y) => y.groupe ? `${y.nom} complet (${y.quantite} places)` : `${y.nom} déjà utilisé`).join(', '));
  const ab = agAbsence(x.praticienId, x.date);
  if (ab && !ab.remplace) out.push(ab.texte.toLowerCase());
  const fe = D.holidayName(x.date);
  if (fe) out.push('jour férié (' + fe + ')');
  else if (!agOuvert(x.date)) out.push('cabinet fermé');
  else if (x.heure && !agDansPlages(x.praticienId, x.date, agMin(x.heure), agMin(x.heure) + (Number(x.duree) || 0))) out.push('hors horaires du kiné');
  return out;
}

// ---------------- Recherche de patients ----------------
const agAVenir = (pId) => { const auj = D.today(); return agRdvPatient(pId).some((r) => r.date >= auj && agActif(r)); };
const agParNom = (a, b) => norm(a.nom || '').localeCompare(norm(b.nom || '')) || norm(a.prenom || '').localeCompare(norm(b.prenom || ''));
function agChercher(q, max = 30) {
  const t = norm(q).replace(/[^a-z0-9 ]+/g, ' ').trim();
  const chiffres = String(q || '').replace(/\D/g, '');
  if (!t && chiffres.length < 4) return [];
  const mots = t.split(/\s+/).filter(Boolean);
  const res = [];
  for (const p of AG.patients) {
    const tel = chiffres.length >= 4 && `${p.tel || ''} ${p.tel2 || ''}`.replace(/\D/g, '').includes(chiffres);
    const nom = mots.length && !/^\d+$/.test(t) && mots.every((m) => (AGX.cle.get(p.id) || '').includes(m));
    const naiss = /^\d{1,2}\/\d{1,2}\/\d{4}$/.test(String(q).trim()) && D.fr(p.naissance) === String(q).trim().replace(/^(\d)\//, '0$1/').replace(/\/(\d)\//, '/0$1/');
    if (tel || nom || naiss) res.push(p);
  }
  // Patients actifs d'abord, puis nom commençant par la recherche, puis ordre alphabétique
  const actif = new Map(res.map((p) => [p.id, agAVenir(p.id) ? 0 : 1]));
  const debut = (p) => (mots[0] && norm(p.nom || '').startsWith(mots[0]) ? 0 : 1);
  return res.sort((a, b) => actif.get(a.id) - actif.get(b.id) || debut(a) - debut(b) || agParNom(a, b)).slice(0, max);
}
function agProchain(pId) {
  const now = D.today();
  return agRdvPatient(pId).find((r) => agActif(r) && r.date >= now) || null;
}

// ====================================================================
// Écran Agenda
// ====================================================================
// Mode sombre : réglage propre à ce PC, pour tout le logiciel (Paramètres › Ce PC)
// Ambiance de couleurs, propre à ce PC elle aussi (ambiances.css)
const AMBIANCES = [['provence', 'Provence', '#b4532f', '#66752f', '#fbf5ec'], ['lagon', 'Bleu-vert', '#2c7a78', '#b8673d', '#faf5ee'], ['lavande', 'Lavande et miel', '#6f5a9c', '#9a6a0c', '#fbf7f4'], ['azur', 'Azur', '#1b6fc0', '#4ba3ec', '#eef1f5']];
const agAmbiance = () => { let a = ''; try { a = localStorage.getItem('lbk-ambiance'); } catch {} return AMBIANCES.some((x) => x[0] === a) ? a : AMBIANCES[0][0]; };
// Couleur normale des rendez-vous (sans matériel) : réglage commun aux PC, sinon celle de l'ambiance
const agRdvParDefaut = () => (agSombre() ? '#dbe3e5' : agAmbiance() === 'azur' ? '#4ba3ec' : '#ffffff');
const agCouleurLue = (cle) => { const c = agReglages()[cle]; return /^#[0-9a-f]{6}$/i.test(c || '') ? c.toLowerCase() : ''; };
const agCouleurRdv = () => agCouleurLue('couleurRdv');
// Fonds du planning : créneaux ouverts et fermés, un choix pour le mode clair et un autre pour le mode sombre
const agCleFond = (quoi) => 'couleur' + quoi + (agSombre() ? 'Sombre' : '');
const agFondParDefaut = (quoi) => { const o = quoi === 'Ouvert'; return agSombre() ? (o ? '#53636a' : '#2b3336') : agAmbiance() === 'azur' ? (o ? '#eceef2' : '#c6c8d0') : (o ? '#e0e1e3' : '#c3c5ca'); };
// Nuanciers proposés : [clair, sombre]
const AG_NUANCES = {
  Ouvert: ['#ffffff #f4f5f7 #eceef2 #d5d9df #f8f2e7 #efe4cf #fdf4c9 #e6f2d8 #d8efe6 #dcebfa #e8e1f5 #fbe3e6', '#7a8b93 #64757c #445258 #36434a #4a4f57 #5c5548 #665f3c #4d5b45 #3f5f5b #3d5873 #544b6b #654a50'],
  Ferme: ['#d9dbe0 #b0b4bb #979ca5 #7d838d #d8cdb9 #c4b18f #e0cd84 #b5cf9b #a3cbbd #a6c8e8 #c1b3df #e2b1b6', '#3f4a4e #353e42 #1f2527 #121617 #25282d #332e25 #38341f #283122 #1f322f #1c2e40 #2c2639 #38262a'],
  Rdv: ['#ffffff #dbe3e5 #f6e7c8 #f2c14e #f5a65b #ef8f8f #e79ac4 #b79be6 #b9dcfa #4ba3ec #8fc7b5 #a9d36f'],
};
const agNuancier = (quoi) => { const l = AG_NUANCES[quoi]; return (l[agSombre() && l[1] ? 1 : 0]).split(' '); };
const agEncreRdv = (c) => { const [r, v, b] = [1, 3, 5].map((i) => { const x = parseInt(c.slice(i, i + 2), 16) / 255; return x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * v + .0722 * b > .18 ? '#04121f' : '#ffffff'; };
function agPeindre() {
  const b = document.body, c = agCouleurRdv() || (agRdvParDefaut() === '#4ba3ec' ? '#4ba3ec' : '');
  b.classList.toggle('sombre', agSombre()); b.dataset.ambiance = agAmbiance(); b.classList.toggle('rdv-coul', !!c);
  if (c) { b.style.setProperty('--rdv', c); b.style.setProperty('--rdv-e', agEncreRdv(c)); }
  const o = agCouleurLue(agCleFond('Ouvert')), f = agCouleurLue(agCleFond('Ferme'));
  b.classList.toggle('fond-ouvert', !!o); b.classList.toggle('fond-ferme', !!f);
  if (o) b.style.setProperty('--ouvert', o);
  if (f) b.style.setProperty('--ferme', f);
  if (o || f) b.style.setProperty('--trait', agEncreRdv(o || agFondParDefaut('Ouvert')));
}
const agSombre = () => { try { return localStorage.getItem('lbk-sombre') === '1'; } catch { return false; } };
const agBtnSombre = () => { const s = agSombre(), t = s ? 'Revenir au mode clair' : 'Mode sombre'; return `<button class="icon-btn ag-ico" data-sombre title="${t}" aria-label="${t}">${ico(s ? 'soleil' : 'lune', 18)}</button>`; };
document.addEventListener('click', (e) => {
  if (!e.target.closest || !e.target.closest('[data-sombre]')) return;
  try { localStorage.setItem('lbk-sombre', agSombre() ? '0' : '1'); } catch {}
  AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
  render();
});
// Agenda / Patients / Chroniques : au même endroit dans les trois, à droite de la deuxième ligne
const agOngletsHTML = () => `<div class="tabs"><button class="${AGV.onglet === 'agenda' ? 'on' : ''}" data-onglet="agenda">Agenda</button><button class="${AGV.onglet === 'patients' ? 'on' : ''}" data-onglet="patients">Patients <span class="muted small">${AG.patients.length}</span></button><button class="${AGV.onglet === 'chroniques' ? 'on' : ''}" data-onglet="chroniques" title="Patients qui reviennent chaque semaine">Chroniques <span class="muted small">${new Set(chListe().filter(chEnCours).map((c) => c.patientId)).size || ''}</span></button></div>`;
const agLierOnglets = (el) => $$('[data-onglet]', el).forEach((b) => b.onclick = () => { AGV.onglet = b.dataset.onglet; render(); });
function renderAgenda(main) {
  if (!AG) { main.innerHTML = '<div class="page"><p class="muted">Chargement de l’agenda…</p></div>'; return; }
  if (!AGV.date) AGV.date = D.today();
  const pr = agPraticiens();
  main.innerHTML = `
    <div class="page ag-page">
      <div class="ag-barre">
        ${AGV.onglet === 'agenda' ? '<div id="agVues"></div>' : ''}
        <div class="ag-cherche">
          <input type="search" id="agCherche" placeholder="Rechercher un patient : nom, prénom ou téléphone" autocomplete="off" value="${esc(AGV.recherche)}">
          <div class="ag-resultats" id="agResultats" hidden></div>
        </div>
        <button class="btn primary" data-nouveau title="Chercher un créneau libre et prendre rendez-vous">${ICONS.plus.replace(/22/g, '16')} Rendez-vous</button>
        ${(() => { const n = rpAPrevenir(); return `<button class="btn ${n ? 'brille' : ''}" data-rappels title="${n ? n + ' patient' + (n > 1 ? 's' : '') + ' à appeler' : 'Rappels de rendez-vous par SMS et e-mail'}">Rappels${n ? ` <span class="nav-nb">${n}</span>` : ''}</button>`; })()}
        <span class="ag-defaire"><button type="button" class="icon-btn" data-defaire disabled>${ico('defaire', 18)}</button><button type="button" class="icon-btn" data-refaire disabled>${ico('refaire', 18)}</button></span>
        <button class="icon-btn" data-reglages title="Réglages de l’agenda et import des données">⚙</button>
        ${agBtnSombre()}
        ${AGV.onglet === 'agenda' ? `<button class="icon-btn ag-ico" data-plein title="Plein écran : toute la journée du cabinet" aria-label="Plein écran">${ico('agrandir', 18)}</button>` : ''}
      </div>
      <div id="agContenu"></div>
    </div>`;
  agLierOnglets(main);
  $('[data-nouveau]', main).onclick = () => ouvrirCreneauLibre();
  if ($('[data-plein]', main)) $('[data-plein]', main).onclick = () => agPleinEcran(true);
  $('[data-reglages]', main).onclick = () => ouvrirReglagesAgenda();
  $('[data-rappels]', main).onclick = () => ouvrirRappels('liste');
  $('[data-defaire]', main).onclick = () => anAppliquer('av');
  $('[data-refaire]', main).onclick = () => anAppliquer('ap');
  anBoutons();
  // Onglet Patients : la liste du dessous se réduit à chaque frappe, sans suggestions
  if (AGV.onglet === 'patients') {
    const inp = $('#agCherche', main);
    agPlusPatient(inp, () => agNouveauPatient(inp.value));
    inp.placeholder = 'Filtrer la liste : nom, prénom ou téléphone';
    inp.oninput = () => { AGV.recherche = inp.value; AGV.patTous = false; renderListePatients($('#agContenu', main)); };
    inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); const tr = $('[data-pat]', main); if (tr && inp.value.trim()) tr.click(); } else if (e.key === 'Escape' && inp.value) { e.preventDefault(); inp.value = ''; inp.oninput(); } };
  } else bindRecherchePatient($('#agCherche', main), $('#agResultats', main), (p) => ouvrirPatient(p), { nouveau: agNouveauPatient });
  if (AGV.onglet === 'patients') renderListePatients($('#agContenu', main));
  else if (AGV.onglet === 'chroniques') renderChroniques($('#agContenu', main));
  else renderGrille($('#agContenu', main));
}

// Depuis la recherche de l'agenda : la fiche créée s'ouvre
const agNouveauPatient = (txt) => ouvrirPatient({ ...devinerNouveau(txt), id: undefined }, { apres: (f) => { AGV.recherche = ''; render(); ouvrirPatient(agPatient(f.id)); } });

// Champ de recherche avec liste de résultats (Entrée : premier résultat)
function bindRecherchePatient(inp, box, choisir, { nouveau } = {}) {
  let liste = [], sel = 0;
  const maj = () => {
    if (inp === $('#agCherche')) { AGV.recherche = inp.value; if (AGV.onglet === 'agenda') { agFrappeBarre(inp.value); agBarreVide(); } }
    liste = agChercher(inp.value, 12);
    sel = 0;
    if (!inp.value.trim()) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = (liste.length ? liste.map((p, i) => {
      const pro = agProchain(p.id);
      return `<button type="button" class="ag-res ${i === sel ? 'sel' : ''}" data-i="${i}"><b>${esc(agNomPatient(p))}</b>
        <span class="muted small">${[p.naissance ? D.fr(p.naissance) : '', agTel(p.tel)].filter(Boolean).map(esc).join(' · ')}</span>
        ${pro ? `<span class="small ag-res-pro">prochain : ${esc(D.dayShort(pro.date))} ${esc(pro.heure)}</span>` : '<span class="small ag-res-pro inactif">inactif</span>'}</button>`;
    }).join('') : '<div class="muted small" style="padding:8px 10px">Aucun patient trouvé.</div>')
      + (nouveau ? '<button type="button" class="ag-res ag-res-nv" data-nv>+ Nouveau patient</button>' : '');
    $$('[data-i]', box).forEach((b) => { b.onmouseenter = () => agSurvolPatient(liste[Number(b.dataset.i)].id); b.onmouseleave = () => agSurvolPatient(''); });
    $$('[data-i]', box).forEach((b) => b.onmousedown = (e) => { e.preventDefault(); fermer(); choisir(liste[Number(b.dataset.i)]); });
    const nv = $('[data-nv]', box);
    if (nv) nv.onmousedown = (e) => { e.preventDefault(); fermer(); nouveau(inp.value); };
  };
  const fermer = () => { if (!box.hidden) agSurvolPatient(''); box.hidden = true; };
  if (nouveau) agPlusPatient(inp, () => { fermer(); nouveau(inp.value); });
  inp.oninput = maj;
  inp.onfocus = () => { if (inp.value.trim()) maj(); else if (inp.id === 'agCherche') agBarreVide(); };
  inp.onblur = () => setTimeout(fermer, 150);
  inp.onkeydown = (e) => {
    const bs = $$('.ag-res', box);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      sel = Math.max(0, Math.min(bs.length - 1, sel + (e.key === 'ArrowDown' ? 1 : -1)));
      bs.forEach((b, i) => b.classList.toggle('sel', i === sel));
      agSurvolPatient(bs[sel] && bs[sel].dataset.i !== undefined ? liste[Number(bs[sel].dataset.i)].id : '');
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const b = bs[sel];
      if (!b) return;
      fermer();
      if (b.dataset.nv !== undefined) nouveau(inp.value); else choisir(liste[Number(b.dataset.i)]);
    } else if (e.key === 'Escape' && !box.hidden) { e.preventDefault(); fermer(); }
    else if (e.key === 'Escape' && inp.id === 'agCherche') { e.preventDefault(); if (AGX.frappeIds) agOublierFrappe(); inp.blur(); }
  };
}

// « + » à côté d'une recherche de patient : nouvelle fiche, avec le nom déjà tapé
function agPlusPatient(inp, faire) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'icon-btn ag-nvpat'; b.title = 'Nouveau patient'; b.setAttribute('aria-label', 'Nouveau patient');
  b.innerHTML = ico('plus', 18);
  b.onclick = faire;
  inp.after(b);
}

// ---------------- Grille (jour : un kiné par colonne ; semaine : un kiné, un jour par colonne) ----------------
function agLanes(liste, zones = []) {
  // Rendez-vous qui se chevauchent : côte à côte dans la colonne
  const ev = liste.map((r) => ({ r, a: agMin(r.heure), b: agMin(r.heure) + Math.max(5, Number(r.duree) || 0) })).sort((x, y) => x.a - y.a || !agActif(x.r) - !agActif(y.r) || y.b - x.b);
  let groupe = [], fin = -1;
  // Un rendez-vous annulé ne prend pas de place : il en reste toujours une à côté de lui
  const fermer = () => { const zs = groupe.some((e) => e.r.type === 'perso') ? [] : zones.filter((z) => groupe.some((e) => e.a < z.b && z.a < e.b)), n = Math.max(...groupe.map((e) => e.lane + 1 + (!zs.length && groupe.every((x) => !agActif(x.r)) ? 1 : 0)), ...zs.map((z) => z.places + groupe.filter((e) => !agActif(e.r) && e.a < z.b && z.a < e.b).length)); groupe.forEach((e) => { e.n = n; }); groupe = []; };
  for (const e of ev) {
    if (groupe.length && e.a >= fin) fermer();
    const prises = new Set(groupe.filter((g) => g.b > e.a).map((g) => g.lane));
    let l = 0; while (prises.has(l)) l++;
    e.lane = l; groupe.push(e); fin = Math.max(fin, e.b);
  }
  if (groupe.length) fermer();
  return ev;
}

function renderGrille(box) {
  if (AGX.deplacer && !agDepRdv()) AGX.deplacer = null;
  const libres15 = agCreneauxDispos(), dureeLibre = Number((agDepRdv() || AGV.selection || {}).duree) || agReglages().duree;
  // Pendant le choix d'un horaire, vue Jour : créneaux libres de chaque kiné, dans le menu
  const nbLibres = (t) => { if (!libres15 || AGV.vue !== 'jour') return ''; const ab = agAbsence(t, AGV.date), n = !agOuvert(AGV.date) || (ab && !ab.remplace) ? 0 : agNbLibres(libres15(t, AGV.date), dureeLibre); return ` · ${n || 'aucun'} créneau${n > 1 ? 'x' : ''} libre${n > 1 ? 's' : ''}`; };
  const rg = agReglages();
  const pr = agPraticiens();
  document.body.classList.add('vue-agenda');
  const vue = AGV.vue; // 'cabinet' : tous les kinés, une journée ; 'jour' / 'semaine' : un seul kiné
  if (vue !== 'cabinet' && !pr.some((t) => t.id === AGV.prat)) AGV.prat = pr[0] ? pr[0].id : '';
  const semaine = vue === 'semaine';
  const lundi = D.addDays(AGV.date, -((D.parse(AGV.date).getDay() + 6) % 7));
  // Semaine : jours d'ouverture du cabinet (du lundi au dimanche)
  const joursSem = [1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j));
  const colonnes = semaine
    ? joursSem.map((j) => ({ date: D.addDays(lundi, (j + 6) % 7), prat: AGV.prat }))
    : vue === 'jour' ? [{ date: AGV.date, prat: AGV.prat }] : pr.map((t) => ({ date: AGV.date, prat: t.id }));
  const [d0, d1] = agBornesVue(colonnes);
  const today = D.today();
  const titre = semaine ? `Semaine du ${D.longNoDay(lundi)}` : capitaliser(D.long(AGV.date));
  const ferie = !semaine && D.holidayName(AGV.date);
  const nb = colonnes.reduce((s, c) => s + agNbRdv(c.date, c.prat), 0);
  // Total de la semaine, pour les kinés affichés
  const nbSem = [...new Set(colonnes.map((c) => c.prat))].reduce((s, t) => s + joursSem.reduce((k, j) => k + agNbRdv(D.addDays(lundi, (j + 6) % 7), t), 0), 0);
  const pastille = (n) => `<span class="ag-nb" title="${n} rendez-vous">${n}</span>`;
  const jourTete = (c) => `data-jt="${c.date}|${esc(c.prat)}"`;
  const heures = [];
  for (let m = d0; m < d1; m += 60) heures.push(m);
  const plein = document.body.classList.contains('ag-plein');
  if (!plein) AG_PX = AG_PX_BASE;
  const hauteur = (d1 - d0) * AG_PX;
  agBornesDessin(d0);
  // Lignes de la grille : heure (trait épais), demi-heure (trait fin), quart et trois quarts (pointillés)
  const lignes = [];
  for (let m = d0; m <= d1; m += 15) lignes.push(`<div class="ag-l q${(m % 60) / 15}" style="top:${(m - d0) * AG_PX}px"></div>`);
  const maintenant = new Date(), nowMin = maintenant.getHours() * 60 + maintenant.getMinutes();
  const rangs = AGV.selection ? agRangs(AGV.selection.slots) : [];
  const vues = `<div class="seg ag-vue"><button class="${vue === 'cabinet' ? 'on' : ''}" data-vue="cabinet" title="Tous les kinés, une journée">Cabinet</button><button class="${vue === 'jour' ? 'on' : ''}" data-vue="jour" title="Un kiné, une journée">Jour</button><button class="${semaine ? 'on' : ''}" data-vue="semaine" title="Un kiné, toute la semaine">Semaine</button></div>`;
  if ($('#agVues')) $('#agVues').innerHTML = plein ? '' : vues;
  box.innerHTML = `
    <div class="ag-nav">
      <button class="icon-btn" data-dec title="${semaine ? 'Semaine précédente' : 'Jour précédent'}">‹</button>
      <button type="button" class="ag-date" data-choixdate title="Choisir une date"><h2 class="ag-titre" ${semaine ? '' : jourTete({ date: AGV.date, prat: vue === 'jour' ? AGV.prat : '' })}>${esc(titre)}</h2></button>
      <button class="icon-btn" data-inc title="${semaine ? 'Semaine suivante' : 'Jour suivant'}">›</button>
      <span class="ag-cal">${ico('calendar', 18)}<input type="date" id="agDate" value="${esc(AGV.date)}" title="Choisir une date" aria-label="Choisir une date"></span>
      <button class="btn sm" data-auj>Aujourd’hui</button>
      ${semaine ? '' : pastille(nb)}${ferie ? `<span class="tag terre">${esc(ferie)}</span>` : ''}
      ${semaine ? '' : agPlusNote(AGV.date, '')}
      ${vue !== 'cabinet' ? `${avImg(AGV.prat, 36)}<select id="agPrat" class="ag-prat" aria-label="Kiné affiché" title="Kiné affiché" style="width:auto;--c:${couleurTitulaire(AGV.prat)};--e:${agEncre(couleurTitulaire(AGV.prat))}">${pr.map((t) => `<option value="${esc(t.id)}" ${t.id === AGV.prat ? 'selected' : ''}>${esc(nomCourt(t))}${nbLibres(t.id)}</option>`).join('')}</select>` : ''}
      ${plein ? vues : agOngletsHTML()}
      ${plein ? '<span id="fenPlein"></span>' + agBtnSombre() + `<button class="btn ag-quitter" data-plein-non title="Quitter le plein écran (Échap)">${ico('reduire', 16)} Quitter le plein écran</button>` : ''}
    </div>
    ${!semaine ? agNotesHTML(AGV.date, '', true) : ''}
    ${!pr.length ? '<div class="empty-state">Aucun titulaire dans l’annuaire : ajoutez les kinés du cabinet dans l’Annuaire (onglet Titulaires) pour avoir leurs colonnes d’agenda.</div>' : `
    ${AGV.selection ? bandeauSelection() + '<div id="agPris" class="ag-meme-jour" role="alert" hidden></div>' : ''}
    ${AGX.deplacer ? (() => { const r = agDepRdv(); return `<div class="ag-bandeau-sel ag-deplacer" id="agDeplacer">${ico('calplus', 18)}${AGX.deplacer.ligne === 'ajout' ? `<b>Ajouter un jour${agPatient(r.patientId) ? ' · ' + esc(agNomPatient(agPatient(r.patientId))) : ''}</b><span class="aide">cliquez sur un horaire libre ; vous pouvez changer de semaine ou de kiné</span>` : AGX.deplacer.ligne ? `<b>Horaire du ${esc(JOURS[D.parse(r.date).getDay()])}${agPatient(r.patientId) ? ' · ' + esc(agNomPatient(agPatient(r.patientId))) : ''}</b><span class="aide">cliquez sur un horaire libre, ou changez de kiné</span>` : `${AGX.deplacer.suite ? `<span class="ag-dep-n">${AGX.deplacer.suite.i + 1} sur ${AGX.deplacer.suite.n}</span>` : ''}<b>Déplacer ${esc(agLibelleRdv(r))}</b><span>${esc(capitaliser(D.dayShort(r.date)))} à ${esc(r.heure)} : ${AGX.deplacer.suite ? '<b class="ag-dep-pb">' + esc(AGX.deplacer.suite.pb) + '</b>' : 'cliquez sur le nouvel horaire'}</span>`}<span style="flex:1"></span>${AGX.deplacer.suite ? '<button type="button" class="btn sm" data-depsans>Ne pas prendre cette séance</button><button type="button" class="btn sm" data-deppasse>Passer</button>' : ''}<button type="button" class="btn sm" data-depnon>${AGX.deplacer.suite ? 'Arrêter' : 'Annuler'}</button></div>`; })() : ''}
    <div class="ag-grille ${AGV.selection || AGX.deplacer ? 'en-selection' : ''}" style="--n:${colonnes.length}">
      <div class="ag-tete">
        <div class="ag-coin" title="${nbSem} rendez-vous dans la semaine"><b>${nbSem}</b><span>semaine</span></div>
        ${colonnes.map((c) => {
          const abs = agAbsence(c.prat, c.date), f = D.holidayName(c.date);
          const lib = semaine ? capitaliser(D.dayShort(c.date)) : agNomPrat(c.prat);
          const pl = agPlages(c.prat, c.date);
          const info = f ? `<span class="ag-th-info ferie">${esc(f)}</span>`
            : abs ? `<span class="ag-th-info ${abs.remplace ? 'remp' : 'abs'}">${esc(abs.texte)}</span>`
            : !agOuvert(c.date) ? '<span class="ag-th-info muted">cabinet fermé</span>'
            : !pl.length ? '<span class="ag-th-info muted">ne travaille pas</span>'
            : `<span class="ag-th-info muted">${pl.map(([a, b]) => agHm(a).replace(':00', 'h') + '–' + agHm(b).replace(':00', 'h')).join(', ')}</span>`;
          return `<div class="ag-th ${c.date === today && semaine ? 'auj' : ''}" ${jourTete(c)} style="--c:${couleurTitulaire(c.prat)}"><div class="ag-th-l"><button type="button" class="ag-th-nom" data-voir="${semaine ? 'jour|' + c.date : 'semaine|' + esc(c.prat)}" title="${semaine ? 'Voir cette journée' : 'Voir son agenda'}"><b>${esc(lib)}</b></button>${pastille(agNbRdv(c.date, c.prat))}${agPlusNote(c.date, c.prat)}</div>${semaine || !avSrc(c.prat) ? info : `<div class="ag-th-2">${avImg(c.prat, 32)}${info}</div>`}
            ${agNotesHTML(c.date, c.prat)}</div>`;
        }).join('')}
      </div>
      <div class="ag-corps" id="agCorps">
        <div class="ag-zone" style="height:${hauteur}px">
          <div class="ag-lignes">${lignes.join('')}</div>
          <div class="ag-heures">${heures.map((m) => `<span style="top:${(m - d0) * AG_PX}px">${agHm(m)}</span>`).join('')}</div>
          ${colonnes.map((c) => {
            const abs = agAbsence(c.prat, c.date), ferme = !agOuvert(c.date);
            // Hors des horaires du kiné : grisé
            const off = [];
            let t = d0;
            for (const [a, b] of ferme ? [] : agPlages(c.prat, c.date).sort((x, y) => x[0] - y[0])) { if (a > t) off.push([t, a]); t = Math.max(t, b); }
            if (t < d1) off.push([t, d1]);
            // Plusieurs patients à la fois : un emplacement par place, les libres restent visibles
            const inactif = ferme || (abs && !abs.remplace), zones = inactif ? [] : agZones(c.prat, c.date);
            const evs = agLanes([...agRdvDuJour(c.date, c.prat), ...agAnnulesDuJour(c.date, c.prat)], zones), libres = agPlacesLibres(zones, evs);
            const large = (a, b, lane, n) => { const l = libres.some((z) => a < z.b && z.a < b) ? '0px' : 'var(--ag-libre)'; return `left:calc((100% - ${l}) * ${lane / n} + 2px);width:calc((100% - ${l}) / ${n} - 4px)`; };
            return `<div class="ag-col ${abs && !abs.remplace ? 'absent' : ''}" data-date="${c.date}" data-prat="${esc(c.prat)}" style="--c:${couleurTitulaire(c.prat)}">
              ${off.map(([a, b]) => `<div class="ag-off" style="top:${(a - d0) * AG_PX}px;height:${(b - a) * AG_PX}px"></div>`).join('')}
              ${inactif || !libres15 ? '' : libres15(c.prat, c.date).map(([a, b]) => `<div class="ag-dispo" style="top:${(a - d0) * AG_PX}px;height:${(b - a) * AG_PX}px"></div>`).join('')}
              ${inactif ? '' : agMultiples(c.prat, c.date).map((z) => `<div class="ag-multi" style="top:${(z.a - d0) * AG_PX}px;height:${(z.b - z.a) * AG_PX}px" title="Jusqu’à ${z.places} patients en même temps"><span>×${z.places}</span></div>`).join('') + agSeancesDecoupees(c.prat, c.date).map((g) => !g.mat.groupe ? `<div class="ag-grp" style="--m:${agCouleurMat(g.mat)};top:${(g.a - d0) * AG_PX}px;height:${(g.b - g.a) * AG_PX}px" title="${esc(g.mat.nom)}"><span>${esc(g.mat.nom)}</span></div>` : `<div class="ag-grp ${g.n >= g.places ? 'plein' : ''}" data-grp="${esc(g.mat.id)}" data-a="${g.a}" data-b="${g.b}" style="--m:${agCouleurMat(g.mat)};top:${(g.a - d0) * AG_PX}px;height:${(g.b - g.a) * AG_PX}px" title="${esc(g.mat.nom)} : ${g.n} / ${g.places} places prises"><span>${esc(g.mat.nom)} · ${g.n}/${g.places}</span></div>`).join('')}
              ${libres.map((z, i) => `<div class="ag-place" ${z.mat ? `data-grp="${esc(z.mat.id)}"` : ''} data-a="${z.a}" data-b="${z.b}" style="--m:${z.mat ? agCouleurMat(z.mat) : 'var(--accent)'};top:${(z.a - d0) * AG_PX + 1}px;height:${(z.b - z.a) * AG_PX - 3}px;${large(z.a, z.b, z.lane, z.n)}" title="${agHm(z.a)} : place libre${z.mat ? ', ' + esc(z.mat.nom) : ''}">${z.mat && (!i || libres[i - 1].a !== z.a) ? `<span>${esc(z.mat.nom)}</span>` : ''}</div>`).join('')}
              ${c.date === today && nowMin >= d0 && nowMin <= d1 ? `<div class="ag-maintenant" style="top:${(nowMin - d0) * AG_PX}px"></div>` : ''}
              ${evs.map(({ r, a, b, lane, n }) => {
                const p = agPatient(r.patientId);
                const top = Math.max(0, (a - d0) * AG_PX), h = Math.max(16, (Math.min(b, d1) - Math.max(a, d0)) * AG_PX - 2);
                const court = h < 30;
                const mats = (r.materiels || []).map(agMateriel).filter(Boolean);
                if (r.type === 'perso') return `<div class="ag-ev st-perso ${court ? 'court' : ''}" data-rdv="${esc(r.id)}" style="top:${top}px;height:${h}px;${large(a, b, lane, n)}"><span class="ag-ev-h">${esc(r.heure)}</span> <b>${esc(r.libelle || 'Personnel')}</b>${!court && r.note ? `<div class="ag-ev-m">${esc(r.note)}</div>` : ''}</div>`;
                return `<div class="ag-ev st-${r.statut || 'prevu'} ${agDouble(r) ? 'doublon' : ''} ${mats.length ? 'avec-mat' : ''} ${n > 2 ? 'etroit' : ''} ${court ? 'court' : ''}" data-rdv="${esc(r.id)}" data-pid="${esc(r.patientId)}" style="${mats.length ? `--m:${agCouleurMat(mats[0])};` : ''}top:${top}px;height:${h}px;${large(a, b, lane, n)}">
                  ${trNoteHTML(r, h < 56)}${agBadge(r)}${r.chroniqueId ? '<span class="ag-chro" title="Chronique : chaque semaine, ' + chJusque(r.chroniqueId) + '">↻</span> ' : ''}<span class="ag-ev-h">${esc(r.heure)}</span> <b>${esc(agNomPatient(p))}</b>${r.domicile ? ' 🏠' : ''}${(() => { const na = pvRappelRouge(r); return na ? `<span class="ag-rouge" role="img" title="Patient non prévenu : ${esc(na)}" aria-label="Patient non prévenu">!</span>` : ''; })()}${mats.map((x) => ` <span class="ag-mat" style="${agStyleMat(x)}">${esc(x.nom)}</span>`).join('')}
                  ${!court && ((rg.motif && r.motif) || r.statut) ? `<div class="ag-ev-m">${esc([r.statut ? agStatutTexte(r) + agMotifAnnul(r) : '', rg.motif ? r.motif : ''].filter(Boolean).join(' · '))}</div>` : ''}</div>`;
              }).join('')}
              ${AGX.deplacer && AGX.deplacer.serie ? AGX.deplacer.serie.filter((x) => x.date === c.date && x.praticienId === c.prat).map((x) => `<div class="ag-prevu ${x.ici ? 'ici' : ''}" style="top:${(agMin(x.heure) - d0) * AG_PX}px;height:${Math.max(16, (Number(x.duree) || rg.duree) * AG_PX - 2)}px">${x.ici ? (AGX.deplacer.ligne ? esc(x.heure) + ' horaire actuel' : 'à déplacer') : esc(x.heure) + ' séance prévue'}</div>`).join('') : ''}
              ${AGV.selection ? AGV.selection.slots.map((sl, k) => sl.date === c.date && sl.prat === c.prat ? `<div class="ag-sel ${['', 'double', 'double meme'][agSlotDouble(sl)]}" data-slot="${k}" style="top:${(agMin(sl.heure) - d0) * AG_PX}px;height:${Math.max(16, (Number(sl.duree || AGV.selection.duree) || rg.duree) * AG_PX - 2)}px" title="${agSlotDouble(sl) ? 'Le patient a déjà un rendez-vous ce jour-là. ' : ''}Cliquer pour retirer"><b>${rangs[k]}</b> ${esc(sl.heure)}${agSlotDouble(sl) ? ' ⚠' : ''}</div>` : '').join('') : ''}
            </div>`;
          }).join('')}
        </div>
      </div>
    </div>
  `}`;
  const dec = (n) => {
    AGV.date = D.addDays(AGV.date, n * (semaine ? 7 : 1));
    // Jour par jour : on saute les jours où le cabinet est fermé (sauf jours fériés, affichés)
    if (!semaine) for (let g = 0; g < 7 && !rg.jours.includes(D.parse(AGV.date).getDay()); g++) AGV.date = D.addDays(AGV.date, n);
    renderGrille(box);
  };
  $('[data-dec]', box).onclick = () => dec(-1);
  $('[data-inc]', box).onclick = () => dec(1);
  $('[data-auj]', box).onclick = () => { AGV.date = D.today(); renderGrille(box); };
  $('[data-choixdate]', box).onclick = () => { const i = $('#agDate', box); i.focus(); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'F4', bubbles: true })); };
  $('#agDate', box).onchange = (e) => { if (e.target.value) { AGV.date = e.target.value; renderGrille(box); } };
  [...$$('[data-vue]', box), ...$$('#agVues [data-vue]')].forEach((b) => b.onclick = () => { AGV.vue = b.dataset.vue; renderGrille(box); });
  agLierOnglets(box);
  $$('[data-note]', box).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const [d, t, ...id] = b.dataset.note.split('|'); editerNote(d, t, id.join('|')); });
  // Au survol : la note en entier (toutes, pour « N autres notes »)
  $$('[data-sn], [data-notes]', box).forEach((b) => {
    b.onmouseenter = (e) => afficherNotes(b.dataset.sn ? AG.notes.filter((n) => n.id === b.dataset.sn) : agNotes(...b.dataset.notes.split('|')), e);
    b.onmousemove = placerSurvol; b.onmouseleave = masquerSurvol;
  });
  $$('[data-notes]', box).forEach((b) => b.onclick = (e) => { e.stopPropagation(); ouvrirNotes(...b.dataset.notes.split('|')); });
  // Clic sur le nom d'un kiné : son agenda ; sur un jour de la semaine : cette journée
  $$('[data-voir]', box).forEach((b) => b.onclick = () => { const [v, x] = b.dataset.voir.split('|'); AGV.vue = v; if (v === 'jour') AGV.date = x; else AGV.prat = x; masquerSurvol(); renderGrille(box); });
  $$('[data-jt]', box).forEach((t) => t.oncontextmenu = (e) => { e.preventDefault(); if (!AGV.selection) menuJour(e, ...t.dataset.jt.split('|')); });
  const sp = $('#agPrat', box);
  if (sp) sp.onchange = () => { AGV.prat = sp.value; renderGrille(box); };
  if (AGV.selection) lierBandeauSelection(box);
  AGX.survolPat = '';
  agMarquerPatient();
  agSurligner();
  agAttente();
  agTrouver();
  fenBouton();
  if (AGX.deplacer) {
    const s = AGX.deplacer.suite;
    $('[data-depnon]', box).onclick = agDeplacerFin;
    if (s) { $('[data-deppasse]', box).onclick = () => { agDeplacerFin(); s.suivre(); }; $('[data-depsans]', box).onclick = () => { agDeplacerFin(); s.sans(); s.suivre(); }; }
  }
  if ($('[data-plein-non]', box)) $('[data-plein-non]', box).onclick = () => agPleinEcran(false);
  const case15 = (col, e) => agHm(Math.max(d0, Math.min(d0 + Math.floor((e.clientY - col.getBoundingClientRect().top) / AG_PX / rg.pas) * rg.pas, d1 - rg.pas)));
  const seance = (g) => (g ? { mat: g.dataset.grp, a: Number(g.dataset.a), b: Number(g.dataset.b) } : null);
  // Clic droit : menu du rendez-vous, ou Patient / Perso / Créneau sur un emplacement libre
  $$('.ag-col', box).forEach((col) => col.oncontextmenu = (e) => {
    e.preventDefault();
    if (AGV.selection || AGX.deplacer) return;
    const ev = e.target.closest('.ag-ev'), r = ev && AG.rdv.find((x) => x.id === ev.dataset.rdv);
    if (r && LOT.size > 1 && LOT.has(r.id)) return lotMenu(e);
    if (r) return menuRdv(e, r);
    menuPlanning(e, { date: col.dataset.date, praticienId: col.dataset.prat, heure: case15(col, e) }, seance(e.target.closest('.ag-place, .ag-grp[data-grp]')));
  });
  // Clic gauche : ouvrir le rendez-vous, ou en prendre un sur un emplacement libre
  $$('.ag-col', box).forEach((col) => col.onclick = (e) => {
    if (AGX.apresGlisser) return;
    if (AGX.deplacer) return agDeplacerIci(col, e);
    if (AGV.selection) {
      // Mode série : chaque clic coche (ou décoche) un créneau
      const sl = e.target.closest('.ag-sel'), gr = e.target.closest('.ag-place, .ag-grp[data-grp]');
      if (sl) AGV.selection.slots.splice(Number(sl.dataset.slot), 1);
      else if (gr) AGV.selection.slots.push({ date: col.dataset.date, prat: col.dataset.prat, heure: agHm(Number(gr.dataset.a)) });
      else {
        const y = e.clientY - col.getBoundingClientRect().top;
        const m = d0 + Math.floor(y / AG_PX / rg.pas) * rg.pas;
        AGV.selection.slots.push({ date: col.dataset.date, prat: col.dataset.prat, heure: agHm(Math.min(m, d1 - rg.pas)) });
      }
      const neuf = !sl && AGV.selection.slots[AGV.selection.slots.length - 1];
      if (neuf && agSlotDouble(neuf)) { agSon(); toast(`${agNomPatient(agPatient(AGV.selection.patientId))} a déjà un rendez-vous ${D.dayShort(neuf.date)}${agSlotDouble(neuf) === 2 ? ' à la même heure' : ''} : cliquez à nouveau sur le créneau pour le retirer.`, agSlotDouble(neuf) === 2 ? 'rouge' : 'alerte'); }
      AGX.scrollGarde = $('#agCorps', box).scrollTop;
      masquerSurvol();
      renderGrille(box);
      return;
    }
    const ev = e.target.closest('.ag-ev'), grp = e.target.closest('.ag-place, .ag-grp[data-grp]');
    if (ev && e.ctrlKey) return lotBasculer(ev.dataset.rdv);
    if (LOT.size) { lotVider(); if (!ev) return; } // clic ailleurs : ne prend pas de rendez-vous, retire la sélection
    if (ev) { masquerSurvol(); const r = AG.rdv.find((x) => x.id === ev.dataset.rdv); if (r) ouvrirRdv(r); return; }
    prendreRdvPatient({ date: col.dataset.date, praticienId: col.dataset.prat, heure: case15(col, e) }, seance(grp));
  });
  // Fiche du patient au survol d'un rendez-vous
  $$('.ag-ev', box).forEach((ev) => {
    ev.onmouseenter = (e) => { if (!AGX.deplacer) afficherSurvol(ev.dataset.rdv, e); agSurvolPatient(ev.dataset.pid || ''); };
    ev.onmousemove = (e) => placerSurvol(e);
    ev.onmouseleave = () => { masquerSurvol(); agSurvolPatient(''); };
  });
  // Sous la souris : cadre de la durée habituelle, à l'horaire que prendrait un clic ; séance en groupe : sa durée.
  // Rendez-vous et places déjà dessinés : surbrillance (CSS)
  if (!AGX.deplacer) $$('.ag-col', box).forEach((col) => {
    const oter = () => { const f = $('.ag-vise', col); if (f) f.remove(); };
    col.addEventListener('mousemove', (e) => {
      if (e.target.closest('.ag-ev, .ag-place, .ag-sel')) return oter();
      const g = e.target.closest('.ag-grp[data-grp]'), a = g ? Number(g.dataset.a) : agMin(case15(col, e)), b = g ? Number(g.dataset.b) : Math.min(d1, a + (Number((AGV.selection || {}).duree) || rg.duree));
      let f = $('.ag-vise', col);
      if (!f) { f = document.createElement('div'); f.className = 'ag-vise'; col.appendChild(f); }
      if (f.dataset.k === a + '|' + b) return;
      f.dataset.k = a + '|' + b;
      Object.assign(f.style, { top: (a - d0) * AG_PX + 'px', height: Math.max(12, (b - a) * AG_PX - 1) + 'px' });
      f.textContent = agHm(a);
    });
    col.addEventListener('mouseleave', oter);
  });
  // Déplacement sur le planning : le rendez-vous suit la souris
  const cibleDep = (col, e) => {
    const r = agDepRdv(), g = e.target.closest('.ag-place, .ag-grp[data-grp]'), duree = Number(r.duree) || rg.duree;
    const mn = g ? Number(g.dataset.a) : Math.max(d0, Math.min(d1 - Math.min(duree, d1 - d0), d0 + Math.floor((e.clientY - col.getBoundingClientRect().top) / AG_PX / rg.pas) * rg.pas));
    return { r, c: { date: col.dataset.date, praticienId: col.dataset.prat, heure: agHm(mn) }, mn, duree };
  };
  const agDeplacerIci = async (col, e) => {
    const { r, c } = cibleDep(col, e);
    AGX.scrollGarde = $('#agCorps', box).scrollTop;
    const { poser, ligne, suite } = AGX.deplacer;
    if (poser) {
      const place = !ligne && c.date === r.date && c.heure === r.heure && c.praticienId === r.praticienId;
      if (place || (await agConfirmerPose(r, c) && poser(c) !== false)) { agDeplacerFin(); if (suite) suite.suivre(); }
      return;
    }
    if (await agPoser(r, c) !== false) agDeplacerFin();
  };
  if (AGX.deplacer) {
    $$('.ag-ev', box).forEach((x) => x.classList.toggle('ag-ev-place', !!AGX.deplacer.id && x.dataset.rdv === AGX.deplacer.id));
    $$('.ag-col', box).forEach((col) => {
      col.onmousemove = (e) => {
        const { r, c, mn, duree } = cibleDep(col, e);
        let f = $('.ag-depot', box);
        if (!f) { f = document.createElement('div'); f.className = 'ag-depot'; }
        if (f.parentNode !== col) col.appendChild(f);
        Object.assign(f.style, { top: (mn - d0) * AG_PX + 'px', height: Math.max(16, duree * AG_PX - 2) + 'px' });
        f.classList.toggle('conflit', agProblemes({ ...r, ...c, materiels: agMatsDeplace(r, c) }).length > 0);
        f.textContent = c.heure + (AGX.deplacer.ligne && !agPatient(r.patientId) ? '' : ' ' + agLibelleRdv(r));
      };
      col.onmouseleave = () => { const f = $('.ag-depot', col); if (f) f.remove(); };
    });
  }
  // Glisser-déposer d'un rendez-vous : vers une autre heure, un autre kiné ou un autre jour affiché
  if (!AGV.selection && !AGX.deplacer) $$('.ag-ev', box).forEach((ev) => ev.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.ctrlKey) return;
    const r = AG.rdv.find((x) => x.id === ev.dataset.rdv);
    if (!r || !agActif(r)) return;
    if (LOT.size > 1 && LOT.has(r.id)) return lotGlisser(e, ev, box, { d0, d1, pas: rg.pas });
    const x0 = e.clientX, y0 = e.clientY, rr = ev.getBoundingClientRect(), duree = Number(r.duree) || rg.duree;
    const corpsG = $('#agCorps', box);
    let drag = null, defile = null;
    const placer = (m) => {
      drag.fant.hidden = true;
      const sous = document.elementFromPoint(m.clientX, m.clientY);
      drag.fant.hidden = false;
      const col = sous && sous.closest('.ag-col');
      if (!col || !box.contains(col)) return;
      const ct = col.getBoundingClientRect();
      let mn = d0 + Math.round((m.clientY - drag.dy - ct.top) / AG_PX / rg.pas) * rg.pas;
      mn = Math.max(d0, Math.min(d1 - Math.min(duree, d1 - d0), mn));
      drag.cible = { date: col.dataset.date, praticienId: col.dataset.prat, heure: agHm(mn) };
      Object.assign(drag.fant.style, { left: (ct.left + 2) + 'px', width: Math.max(80, ct.width - 30) + 'px', top: (ct.top + (mn - d0) * AG_PX) + 'px' });
      $('.ag-ev-h', drag.fant).textContent = agHm(mn);
      drag.fant.classList.toggle('conflit', agProblemes({ ...r, ...drag.cible, materiels: agMatsDeplace(r, drag.cible) }).length > 0);
    };
    const bouge = (m) => {
      if (!drag) {
        if (Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return;
        masquerSurvol();
        const fant = ev.cloneNode(true);
        fant.classList.add('ag-ev-fantome');
        Object.assign(fant.style, { position: 'fixed', height: rr.height + 'px', zIndex: 1000 });
        document.body.appendChild(fant);
        ev.classList.add('ag-ev-place');
        drag = { fant, dy: y0 - rr.top, cible: null };
      }
      placer(m);
      // Défilement automatique près des bords de la grille
      clearInterval(defile);
      const cr = corpsG.getBoundingClientRect(), v = m.clientY < cr.top + 30 ? -12 : m.clientY > cr.bottom - 30 ? 12 : 0;
      if (v) defile = setInterval(() => { corpsG.scrollTop += v; placer(m); }, 30);
    };
    const lacher = async () => {
      window.removeEventListener('pointermove', bouge);
      clearInterval(defile);
      if (!drag) return;
      drag.fant.remove(); ev.classList.remove('ag-ev-place');
      AGX.apresGlisser = true; setTimeout(() => { AGX.apresGlisser = false; }, 80);
      if (drag.cible) { AGX.scrollGarde = corpsG.scrollTop; if (await agPoser(r, drag.cible) === false) AGX.scrollGarde = null; }
    };
    window.addEventListener('pointermove', bouge);
    window.addEventListener('pointerup', lacher, { once: true });
  }));
  lotLier(box);
  // Défilement : vers l'heure actuelle (aujourd'hui) ou vers le premier rendez-vous
  const corps = $('#agCorps', box);
  if (corps && plein) {
    // Plein écran : toute la journée dans la hauteur disponible, sans défilement
    const place = Math.max(300, window.innerHeight - corps.getBoundingClientRect().top - 8), voulu = place / (d1 - d0);
    corps.style.maxHeight = place + 'px';
    if (Math.abs(voulu - AG_PX) > 0.005) { AG_PX = voulu; return renderGrille(box); }
    window.removeEventListener('resize', AGX.ajuster || (() => {}));
    AGX.ajuster = () => { if (document.body.contains(corps)) renderGrille(box); };
    window.addEventListener('resize', AGX.ajuster);
    AGX.scrollGarde = null;
  } else if (corps) {
    const premiers = colonnes.flatMap((c) => agRdvDuJour(c.date, c.prat)).map((r) => agMin(r.heure));
    const debutsTravail = colonnes.flatMap((c) => agPlages(c.prat, c.date).map(([a]) => a));
    const cible = colonnes.some((c) => c.date === today) ? nowMin - 60 : premiers.length ? Math.min(...premiers) - 30 : debutsTravail.length ? Math.min(...debutsTravail) : d0;
    corps.scrollTop = AGX.scrollGarde != null ? AGX.scrollGarde : Math.max(0, (cible - d0) * AG_PX);
    AGX.scrollGarde = null;
    // Agenda à la taille de la fenêtre
    const ajuster = () => { if (!document.body.contains(corps)) { window.removeEventListener('resize', ajuster); return; } corps.style.maxHeight = Math.max(260, window.innerHeight - corps.getBoundingClientRect().top - fenBas()) + 'px'; };
    ajuster();
    window.removeEventListener('resize', AGX.ajuster || (() => {}));
    AGX.ajuster = ajuster;
    window.addEventListener('resize', ajuster);
    // En-têtes alignés sur les colonnes malgré la barre de défilement
    $('.ag-tete', box).style.setProperty('--sb', (corps.offsetWidth - corps.clientWidth) + 'px');
  }
}

// ---------------- Plein écran : la journée entière de tout le cabinet ----------------
async function agPleinEcran(oui) {
  if (oui) {
    AGX.avantPlein = AGV.vue;
    AGV.vue = 'cabinet';
    document.body.classList.add('ag-plein');
    await api.pleinEcran(true).catch(() => {}); // en cas d'échec, l'agenda occupe quand même toute la fenêtre
    render();
  } else {
    if (!document.body.classList.contains('ag-plein')) return;
    document.body.classList.remove('ag-plein');
    AGV.vue = AGX.avantPlein || AGV.vue;
    await api.pleinEcran(false).catch(() => {});
    if (S.view === 'agenda') render();
  }
}
// Lettres tapées sur le planning : les patients dont le nom ou le prénom les contient ressortent. Après 1,5 s sans frappe, on repart
// de zéro à la lettre suivante ; la surbrillance reste, d'une semaine à l'autre, jusqu'à Échap
const AG_FRAPPE = 1500;
function agTrouver(montrer = false) {
  const g = $('.ag-grille'), t = AGX.frappe || '';
  let b = $('#agTrouve');
  if (!g || !t) { if (b) b.remove(); if (g) { g.classList.remove('cherche'); $$('.ag-ev.trouve', g).forEach((x) => x.classList.remove('trouve')); } if (!g) AGX.frappe = ''; return; }
  const q = norm(t), l = $$('.ag-ev', g).filter((ev) => { const p = agPatient(ev.dataset.pid), oui = !!p && (AGX.frappeIds ? AGX.frappeIds.has(p.id) : [`${p.nom} ${p.prenom}`, `${p.prenom} ${p.nom}`].some((x) => norm(x).includes(q))); ev.classList.toggle('trouve', oui); return oui; });
  g.classList.add('cherche');
  if (!b) { b = document.createElement('div'); b.id = 'agTrouve'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
  b.innerHTML = `${ico('loupe', 16)}<b>${esc(t.toUpperCase())}</b><span>${l.length ? `${l.length} rendez-vous` : 'aucun rendez-vous ici'}</span><button type="button" title="Effacer (Échap)" aria-label="Effacer">×</button>`;
  $('button', b).onclick = agOublierFrappe;
  if (montrer && l.length) { const c = $('#agCorps').getBoundingClientRect(), vu = (x) => { const r = x.getBoundingClientRect(); return r.bottom > c.top + 20 && r.top < c.bottom - 20; }; if (!l.some(vu)) l[0].scrollIntoView({ block: 'center' }); }
}
function agOublierFrappe() { if (AGX.frappeIds) agViderCherche(); AGX.frappe = ''; AGX.frappeLe = 0; AGX.frappeIds = null; agTrouver(); }
// Barre de recherche : les mêmes patients que dans la liste ressortent sur le planning
function agViderCherche() { AGV.recherche = ''; const i = $('#agCherche'), b = $('#agResultats'); if (i) i.value = ''; if (b) { b.hidden = true; b.innerHTML = ''; } }
function agFrappeBarre(txt) {
  const t = String(txt || '').trim();
  if (!t) { if (AGX.frappeIds) { AGX.frappe = ''; AGX.frappeIds = null; agTrouver(); } return; }
  AGX.frappe = t; AGX.frappeLe = 0;
  AGX.frappeIds = new Set(agChercher(t, Infinity).map((p) => p.id));
  agTrouver(true);
}
// Barre vide et oubliée : au bout de 5 secondes le curseur en sort, on peut taper directement sur le planning
const AG_BARRE_VIDE = 5000;
let agBarreT = 0;
function agBarreVide() {
  clearTimeout(agBarreT);
  agBarreT = setTimeout(() => { const i = $('#agCherche'); if (i && document.activeElement === i && !i.value.trim() && AGV.onglet === 'agenda') i.blur(); }, AG_BARRE_VIDE);
}
const agClavierLibre = (e) => !e.defaultPrevented && !e.altKey && !e.ctrlKey && !e.metaKey && !e.isComposing && S.view === 'agenda' && AGV.onglet === 'agenda' && !$('.overlay:not([hidden])') && !$('.menu-tel') && !(e.target.matches && e.target.matches('input, textarea, select, [contenteditable]'));
document.addEventListener('keydown', (e) => {
  if (!agClavierLibre(e)) return;
  const suite = !!AGX.frappe && Date.now() - (AGX.frappeLe || 0) < AG_FRAPPE;
  if (e.key === 'Escape') { if (!AGX.frappe) return; e.preventDefault(); return agOublierFrappe(); }
  if (e.key === 'Backspace' && AGX.frappe) AGX.frappe = AGX.frappe.slice(0, -1);
  else if (/^[\p{L}'’-]$/u.test(e.key) || (e.key === ' ' && suite)) AGX.frappe = ((suite ? AGX.frappe : '') + e.key).slice(0, 30);
  else return;
  e.preventDefault();
  if (AGX.frappeIds) { AGX.frappeIds = null; agViderCherche(); }
  AGX.frappeLe = Date.now();
  agTrouver(true);
});
// Planning au clavier : ← → jour ou semaine d'avant, d'après ; Espace : aujourd'hui ; ↑ ↓ début, fin de journée (planning Chroniques compris). Aussi pendant le pointage ou un déplacement
document.addEventListener('keydown', (e) => {
  const quoi = { ArrowLeft: 'dec', ArrowRight: 'inc', ArrowUp: 'haut', ArrowDown: 'bas', ' ': 'auj' }[e.key], c = e.target, vertical = quoi === 'haut' || quoi === 'bas';
  if (!quoi || e.defaultPrevented || e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || e.isComposing || S.view !== 'agenda' || !(AGV.onglet === 'agenda' || (vertical && AGV.onglet === 'chroniques')) || $('.overlay:not([hidden])') || $('.menu-tel')) return;
  if (c.matches && (c.matches('input, textarea, select, [contenteditable]') || (e.key === ' ' && c.matches('button:focus-visible, a:focus-visible, summary')))) return;
  if (vertical) {
    const corps = $('#agCorps');
    if (!corps) return;
    e.preventDefault();
    masquerSurvol();
    corps.scrollTop = quoi === 'haut' ? 0 : corps.scrollHeight;
    return;
  }
  const b = $(`#agContenu [data-${quoi}]`);
  if (!b) return;
  e.preventDefault();
  masquerSurvol();
  if (!(e.repeat && quoi === 'auj')) b.click();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || e.defaultPrevented || $('.overlay:not([hidden])') || $('.menu-tel')) return;
  if (AGX.deplacer) agDeplacerFin(); else if (document.body.classList.contains('ag-plein')) agPleinEcran(false);
});

// ---------------- Déplacer un rendez-vous en cliquant sur le planning ----------------
// Pose un rendez-vous à un nouvel endroit (glisser-déposer, clic) ; false : refusé
async function agPoser(r, c0) {
  if (c0.date === r.date && c0.heure === r.heure && c0.praticienId === r.praticienId) return;
  const c = { ...c0, materiels: agMatsDeplace(r, c0) };
  if (!await agConfirmerPose(r, c)) return false;
  return deplacerRdv(r, c);
}
async function agConfirmerPose(r, c) {
  const pb = agProblemes({ ...r, ...c }), quand = `${capitaliser(D.dayShort(c.date))} à ${c.heure}${c.praticienId !== r.praticienId ? ' avec ' + agNomPrat(c.praticienId) : ''}`;
  const dep = AGX.deplacer, ligne = dep && dep.ligne;
  if (dep && dep.poser) {
    // Séances de la saisie, et rendez-vous du patient, le même jour : signalés, jamais bloquants
    const j = [...(dep.serie || []).filter((x) => x.date === c.date && !x.ici && !x.sienne), ...(r.patientId ? agMemeJour(r.patientId, c.date, r.id).filter((x) => !agChevauche(x, { ...r, ...c }) && !(dep.serie || []).some((y) => y.id && y.id === x.id)) : [])];
    if (j.length) pb.unshift('déjà un rendez-vous ce jour-là : ' + agTexteMemeJour(j));
    if (c.date < D.today()) pb.unshift('cette date est passée');
    return !pb.length || ask({ title: j.length ? 'Déjà un rendez-vous ce jour-là' : 'À vérifier', message: `<b>${esc(quand)}</b><br><br>${pb.map((x) => '• ' + esc(x)).join('<br>')}`, ok: 'Mettre quand même', cancel: 'Revenir' });
  }
  return !pb.length || ask({ title: ligne ? 'Prendre quand même ?' : 'Déplacer quand même ?', message: `${ligne ? '' : esc(agLibelleRdv(r)) + ' → '}<b>${esc(quand)}</b><br><br>${pb.map((x) => '• ' + esc(x)).join('<br>')}`, ok: ligne ? 'Prendre quand même' : 'Déplacer quand même' });
}
// Rendez-vous en cours de déplacement : enregistré, ou séance d'une série pas encore prise (AGX.deplacer.r)
const agDepRdv = () => (AGX.deplacer ? AGX.deplacer.r || AG.rdv.find((x) => x.id === AGX.deplacer.id) || null : null);
// Horaires libres à montrer pendant le choix sur le planning : (kiné, date) → [[début, fin], …] ; null hors de ce mode
function agCreneauxDispos() {
  const r = agDepRdv(), s = AGV.selection;
  if (!r && !s) return null;
  const duree = Number((r || s).duree) || agReglages().duree, mats = (r || s).materiels || [], base = { patientId: '', sauf: r ? r.id : '', duree, jusque: '', actuel: '' };
  // Matériel du créneau d'origine : quitté en changeant d'horaire (agMatsDeplace)
  const garde = r && r.type !== 'perso' ? mats.filter((x) => !agMatsCreneau(r.praticienId, r.date, r.heure, r.duree).includes(x)) : mats;
  const M = [crMoteur({ ...base, materiels: mats }), ...(garde.length < mats.length ? [crMoteur({ ...base, materiels: garde })] : [])];
  return (prat, date) => {
    const out = [], [g0, g1] = agBornes(), pas = agReglages().pas;
    if (date < D.today()) return out;
    for (let m = g0; m + duree <= g1; m += pas) {
      if (M.every((x) => x.non(prat, date, m))) continue;
      const d = out[out.length - 1];
      if (d && m <= d[1]) d[1] = m + duree; else out.push([m, m + duree]);
    }
    return out;
  };
}
// Nombre de séances qui tiennent dans ces horaires libres
const agNbLibres = (l, duree) => l.reduce((s, [a, b]) => s + Math.floor((b - a) / duree), 0);
// Séance d'une série à placer ailleurs : planning de sa semaine, rendez-vous du patient en évidence ; poser({ date, heure, praticienId })
// ligne : horaire d'une ligne de « Nouveau rendez-vous », choisi dans la journée du kiné ; 'ajout' : jour en plus, choisi dans sa semaine
// suite : { i, n, pb, suivre, sans } : plusieurs dates bloquées, placées l'une après l'autre
function agPlacerSurPlanning(r, serie, poser, ligne = false, suite = null) {
  if (AGV.selection) return toast('Terminez d’abord la série en cours sur le planning.', 'err');
  const f = fenHaut();
  if (f) fenMasquer(f, true);
  AGX.deplacer = { id: '', r, ligne, suite, serie: ligne === 'ajout' ? serie : [...serie, { ...r, ici: true }], poser, groupe: f ? f.groupe : 0, avant: { onglet: AGV.onglet, vue: AGV.vue, prat: AGV.prat, date: AGV.date } };
  Object.assign(AGV, { onglet: 'agenda', vue: ligne && ligne !== 'ajout' ? 'jour' : 'semaine', prat: r.praticienId, date: r.date });
  AGX.scrollGarde = (agMin(r.heure) - (AGX.d0 != null ? AGX.d0 : agBornes()[0])) * AG_PX - 140;
  if (S.view === 'agenda') render(); else go('agenda');
}
// Les fenêtres ouvertes se masquent le temps de choisir l'horaire, puis reviennent
function agDeplacerSurPlanning(r) {
  if (AGV.selection) return toast('Terminez d’abord la série en cours sur le planning.', 'err');
  const f = fenHaut();
  if (f) fenMasquer(f, true);
  AGX.deplacer = { id: r.id, groupe: f ? f.groupe : 0 };
  AGV.onglet = 'agenda'; AGV.date = r.date;
  if (AGV.vue !== 'cabinet') AGV.prat = r.praticienId;
  if (S.view === 'agenda') render(); else go('agenda');
}
function agDeplacerFin() {
  const g = AGX.deplacer && AGX.deplacer.groupe;
  if (AGX.deplacer) Object.assign(AGV, AGX.deplacer.avant);
  AGX.deplacer = null;
  if (S.view === 'agenda') { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); }
  if (g && FEN.some((x) => x.groupe === g && x.masque)) fenAfficher(g);
}

// ---------------- Actions sur un rendez-vous (fenêtre, clic droit, glisser-déposer) ----------------
// Déplace un rendez-vous (date, heure, kiné…) ; « Annuler » dans la notification le remet à sa place
// choix : identifiants déjà choisis par dsChoisir (rendez-vous répété). Renvoie false si le déplacement est abandonné
async function deplacerRdv(r0, c, choix = null) {
  const la = () => AG.rdv.find((x) => x.id === r0.id);
  if (!la()) return toast('Ce rendez-vous n’existe plus.', 'err');
  const ids = choix || await dsChoisir(la(), c), r = la();
  if (!ids) return false;
  if (!r) return toast('Ce rendez-vous n’existe plus.', 'err');
  if (ids.length > 1) return dsDeplacer(r, c, ids);
  const avant = r.date + r.heure, ancien = {}, rappels = {}, de = [r.date, r.heure, r.praticienId, r.duree];
  for (const k of Object.keys(c)) ancien[k] = r[k];
  for (const k of ['rappelMail', 'rappelSms', 'rappelSmsEtat', 'rappelSmsEtatLe', 'rappelSmsErreur', 'rappelSmsEssais', 'rappelSmsAvec']) if (k in r) rappels[k] = r[k];
  const mats = (l) => (l || []).map(agMateriel).filter(Boolean).map((x) => x.nom).join(', '), neuf = c.materiels && mats(c.materiels) !== mats(r.materiels) ? ` (${mats(c.materiels) || 'sans matériel'})` : '';
  const quand = `${capitaliser(D.dayShort(c.date))} à ${c.heure}${c.praticienId !== r.praticienId ? ' avec ' + agNomPrat(c.praticienId) : ''}${neuf}`;
  Object.assign(r, c, { modifiePar: agMoiNom(), maj: agNow() });
  agRappelAZero(r, avant);
  await agEnregistrer();
  if (S.view === 'agenda') render();
  if (!AGX.deplacer) fenVerifier();
  const suite = await depSuite([[r, de]]);
  const mj = r.type === 'perso' ? [] : agMemeJour(r.patientId, r.date, r.id), meme = agMemeHeure(r).length > 0, chro = chTrouver(r.chroniqueId);
  if (mj.length) agSon();
  toast(`${agLibelleRdv(r)} déplacé : ${quand}${chro ? ' (cette semaine seulement)' : ''}.${mj.length ? ` ⚠ Déjà un autre rendez-vous ${meme ? 'à la même heure' : 'ce jour-là'} : ` + agTexteMemeJour(mj) + '.' : ''}${suite.texte}`, meme ? 'rouge' : mj.length ? 'alerte' : 'ok', [...(chro && chEnCours(chro) ? [['Chaque semaine…', () => ouvrirChronique(chro, { praticienId: r.praticienId, jour: D.parse(r.date).getDay(), heure: r.heure, duree: r.duree, materiels: r.materiels, debut: r.date })]] : []), ...suite.boutons, ['Annuler', async () => { const deja = suite.auto && await depRetirer(r, false); if (deja) toast('Le patient a déjà été prévenu du déplacement.', 'alerte'); Object.assign(r, ancien, rappels, { maj: agNow() }); AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; await agEnregistrer(); if (S.view === 'agenda') render(); }]]);
}
async function annulerRdv(r) {
  if (r.type !== 'perso') { const cur = AG.rdv.find((x) => x.id === r.id) || r; return (await demanderAnnulation([cur], cur.serieId ? AG.rdv.filter((x) => x.serieId === cur.serieId && agActif(x) && !x.statut && (x.date + x.heure) > (cur.date + cur.heure)).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure)) : [])) > 0; }
  const suite = r.serieId ? AG.rdv.filter((x) => x.serieId === r.serieId && agActif(x) && (x.date + x.heure) > (r.date + r.heure)) : [];
  let quoi = 'un';
  if (suite.length) {
    quoi = await choice({ title: 'Annuler le rendez-vous', message: `Ce rendez-vous fait partie d’une série : ${suite.length} autre${suite.length > 1 ? 's' : ''} séance${suite.length > 1 ? 's' : ''} suivent.`,
      options: [['un', 'Celui-ci seulement', true], ['suite', `Celui-ci et les ${suite.length} suivant${suite.length > 1 ? 's' : ''}`], ['', 'Ne rien annuler']] });
    if (!quoi) return false;
  } else if (!await ask({ title: 'Annuler ce rendez-vous ?', message: `${esc(agLibelleRdv(r))}, ${esc(D.long(r.date))} à ${esc(r.heure)}.<br>${chTrouver(r.chroniqueId) ? 'Seul ce rendez-vous est concerné : les autres semaines continuent.<br>' : ''}${r.type === 'perso' ? '' : 'Il reste visible dans la fiche du patient (rendez-vous annulés).'}`, ok: 'Annuler le rendez-vous', cancel: 'Ne pas annuler', danger: true })) return false;
  const now = agNow();
  for (const x of [AG.rdv.find((y) => y.id === r.id), ...(quoi === 'suite' ? suite : [])]) { if (!x) continue; x.statut = 'annule'; x.annuleLe = now; x.modifiePar = agMoiNom(); x.maj = now; }
  await agEnregistrer();
  toast(quoi === 'suite' ? `${suite.length + 1} rendez-vous annulés.` : 'Rendez-vous annulé.', 'ok');
  return true;
}
async function supprimerRdv(r) {
  if (!await ask({ title: 'Supprimer ce rendez-vous ?', message: `${esc(agLibelleRdv(r))}, ${esc(D.long(r.date))} à ${esc(r.heure)}.${chTrouver(r.chroniqueId) ? '<br>Seul ce rendez-vous est concerné : les autres semaines continuent.' : ''}<br>Il disparaît complètement (y compris de la fiche du patient). Pour garder une trace, utilisez plutôt « Annuler le rendez-vous ».`, ok: 'Supprimer', danger: true })) return false;
  AG.rdv = AG.rdv.filter((x) => x.id !== r.id);
  AG.supprimes[r.id] = agNow();
  await agEnregistrer();
  toast('Rendez-vous supprimé.', 'ok');
  return true;
}
// Haut des menus : numéros du patient, bien lisibles
const menuNumeros = (p) => { const l = p ? [...new Set([p.tel, p.tel2].filter(Boolean).map(agTel))] : []; return p ? `<div class="menu-tel-num">${l.length ? l.map((t) => `<b>${esc(t)}</b>`).join('') : '<span>pas de téléphone</span>'}</div>` : ''; };
const menuEntree = (k, ic, lib, { info = '', off = false, cl = '', sous = false } = {}) => `<button type="button" role="menuitem" class="${cl}" data-mr="${k}" ${sous ? 'aria-haspopup="menu"' : ''} ${off ? 'disabled' : ''}>${ico(ic, 17)}<b>${esc(lib)}</b>${info ? `<span>${esc(info)}</span>` : ''}${sous ? '<i class="mr-sous" aria-hidden="true">▸</i>' : ''}</button>`;
// Clic droit sur un rendez-vous d'une liste (à venir, fiche du patient)
function menuAvenir(e, r, ouvrir) {
  e.preventDefault();
  const b = menuEntree, actif = agActif(r), p = agPatient(r.patientId);
  ouvrirMenuAgenda(e, 'menu-rdv', `${menuNumeros(p)}<div class="menu-tel-tete">${esc(capitaliser(D.dayShort(r.date)))} à ${esc(r.heure)} · ${esc(agNomPrat(r.praticienId))}</div>
    ${b('ouvrir', 'calendar', 'Ouvrir')}${p ? b('fiche', 'patient', 'Fiche du patient') + b('rdvs', 'calendar', 'Liste des rdv') : ''}
    ${actif ? (p ? b('rappel', 'sms', 'Envoyer un message…', { sous: true }) + menuImprimer(r) : '') + b('depl', 'calplus', 'Déplacer…', { sous: true }) + b('histo', 'history', 'Modifications du rdv') + '<hr>' + b('annuler', 'calx', 'Annuler le rendez-vous…', { cl: 'danger' }) : b('retablir', 'refresh', 'Rétablir le rendez-vous') + b('histo', 'history', 'Modifications du rdv')}`, async (k) => {
    const x = AG.rdv.find((y) => y.id === r.id);
    if (!x) return toast('Ce rendez-vous n’existe plus.', 'err');
    if (k === 'fiche') return ouvrirPatient(p, { onglet: 'fiche' });
    if (k === 'rdvs') return ouvrirPatient(p, { onglet: 'liste' });
    if (k === 'rappel') return menuRappel(e, x);
    if (k === 'imprimer') return imprimerRdvChoix(p, [x], true);
    if (k === 'depl') return menuDeplacer(e, x);
    if (k === 'histo') return ouvrirRdv(x, { onglet: 'histo' });
    if (k === 'ouvrir') return ouvrir();
    if (k === 'retablir') { await agRetablir(x); return fenVerifier(); }
    if (await annulerRdv(x)) { chRendre(); fenVerifier(); }
  });
}
// « Envoyer un message… ▸ » : rappel de ce rendez-vous (SMS, e-mail, ou les deux), SMS à compléter, liste. Contact manquant : demandé au clic
function menuRappel(e, r) {
  const p = agPatient(r.patientId);
  if (!p) return;
  const poss = msCanaux(p), nb = rpListeRdv(p).length, passe = r.date + r.heure < aiMaintenant() ? 'rendez-vous passé' : '', b = (k, ic, t, non = '', info = '') => menuEntree(k, ic, t, { info: non || info, off: !!non });
  const sms = poss.includes('sms') ? '' : 'pas de portable', mail = poss.includes('mail') ? '' : 'pas d’e-mail';
  ouvrirMenuAgenda(e, 'menu-rdv menu-rappel', `<div class="menu-tel-tete">Rappel · ${esc(agNomPatient(p))}, ${esc(capitaliser(D.dayShort(r.date)))} à ${esc(r.heure)}</div>
    ${b('sms', 'sms', 'SMS', passe, sms)}${b('mail', 'mail', 'E-mail', passe, mail)}${b('deux', 'envoi', 'SMS et e-mail', passe, !poss.length ? 'ni portable ni e-mail' : sms || mail)}<hr>
    ${b('libre', 'crayon', 'SMS à compléter…', '', sms)}${b('liste', 'sms', 'Envoyer ses prochains rendez-vous…', nb ? '' : 'aucun à venir', poss.length ? '' : 'ni portable ni e-mail')}`, (k) => {
    if (k === 'liste') return ouvrirEnvoiRdv(p);
    ouvrirMessage(p, { canal: k === 'libre' ? 'sms' : k, genre: k === 'libre' ? 'libre' : 'rappel', rdv: r });
  });
}
// « Matériel… ▸ » : cocher ou décocher, comme dans la fenêtre du rendez-vous (la durée devient celle du matériel coché)
function menuMatRdv(e, r) {
  const a = r.materiels || [];
  ouvrirMenuAgenda(e, 'menu-rdv menu-mat', `<div class="menu-tel-tete">Matériel · ${esc(agLibelleRdv(r))}, ${esc(capitaliser(D.dayShort(r.date)))} à ${esc(r.heure)}</div>
    ${agReglages().materiels.map((mt, i) => { const on = a.includes(mt.id), d = agDureeMat(mt); return `<button type="button" role="menuitemcheckbox" aria-checked="${on}" class="${on ? 'on' : ''}" data-mr="${esc(mt.id)}"><i class="mm-c" style="background:${esc(agCouleurMat(mt, i))}" aria-hidden="true">${on ? '✓' : ''}</i><b>${esc(mt.nom)}</b>${!on && d !== Number(r.duree) ? `<span>${d} min</span>` : ''}</button>`; }).join('')}`, (id) => changerMatRdv(r.id, id));
}
async function changerMatRdv(rId, id) {
  const r = AG.rdv.find((y) => y.id === rId), mt = agMateriel(id);
  if (!r || !mt) return toast('Ce rendez-vous n’existe plus.', 'err');
  const avant = { materiels: [...(r.materiels || [])], duree: r.duree, matLibre: r.matLibre }, retire = avant.materiels.includes(id);
  const n = { materiels: retire ? avant.materiels.filter((x) => x !== id) : [...avant.materiels, id], duree: retire ? r.duree : agDureeMat(mt) };
  const deja = agProblemes(r), pb = agProblemes({ ...r, ...n }).filter((x) => !deja.includes(x));
  if (pb.length && !await ask({ title: 'À vérifier', message: `<b>${esc(agLibelleRdv(r))}</b> · ${esc(mt.nom)}<br><br>${pb.map((x) => '• ' + esc(x)).join('<br>')}`, ok: 'Mettre quand même', cancel: 'Revenir' })) return;
  const mettre = async (v) => {
    const x = AG.rdv.find((y) => y.id === rId);
    if (!x) return;
    x.materiels = [...v.materiels]; x.duree = v.duree;
    if (v.matLibre) x.matLibre = true; else delete x.matLibre;
    x.modifiePar = agMoiNom(); x.maj = agNow();
    AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
    await agEnregistrer();
    if (S.view === 'agenda') render();
  };
  n.matLibre = agMatsCreneau(r.praticienId, r.date, r.heure, n.duree).some((x) => !n.materiels.includes(x)); // retiré à la main : le créneau ne le remet pas
  await mettre(n);
  toast(`${agLibelleRdv(r)} : ${mt.nom} ${retire ? 'retiré' : 'ajouté'}${Number(n.duree) !== Number(avant.duree) ? `, ${n.duree} min` : ''}.`, 'ok', [['Annuler', () => mettre(avant)]]);
}
// « Déplacer… ▸ »
function menuDeplacer(e, r) {
  ouvrirMenuAgenda(e, 'menu-rdv menu-deplacer', `<div class="menu-tel-tete">Déplacer · ${esc(agLibelleRdv(r))}, ${esc(capitaliser(D.dayShort(r.date)))} à ${esc(r.heure)}</div>
    ${menuEntree('planning', 'calplus', 'Choisir sur le planning')}${menuEntree('deplacer', 'loupe', 'Trouver un créneau')}`, (k) => (k === 'planning' ? agDeplacerSurPlanning(r) : ouvrirCreneauLibre({ deplacer: r })));
}
// « Imprimer… », dans le menu du rendez-vous
const menuImprimer = (r) => { const passe = r.date + r.heure < aiMaintenant(); return menuEntree('imprimer', 'imprimer', 'Imprimer…', { info: passe ? 'rendez-vous passé' : '', off: passe }); };
const prendreRdvPatient = (r, grp) => ouvrirRdv(grp ? { ...r, heure: agHm(grp.a) } : r); // matériel : affecté d'après le créneau

// ---------------- Clic droit sur un rendez-vous ----------------
function menuRdv(e, r) {
  const chro = chTrouver(r.chroniqueId), p = r.type === 'perso' ? null : agPatient(r.patientId);
  const b = (k, ic, lib, info = '', cl = '', sous = false) => menuEntree(k, ic, lib, { info, cl, sous });
  const creneau = agCreneauxIci(r.praticienId, r.date, r.heure).find((c) => c.mat);
  if (!agActif(r)) {
    const et = aiEtatRdv(r);
    return ouvrirMenuAgenda(e, 'menu-rdv', `${menuNumeros(p)}<div class="menu-tel-tete">${esc(agLibelleRdv(r))} · ${esc(agStatutTexte(r).toLowerCase())}</div>
      ${b('retablir', 'refresh', 'Rétablir le rendez-vous')}
      ${et ? b('prevenir', 'sms', 'Patients prévenus…', et.texte) : ''}
      ${p ? b('fiche', 'patient', 'Fiche du patient') + b('rdvs', 'calendar', 'Liste des rdv') : ''}<hr>
      ${b('effacer', 'masquer', 'Masquer le rdv', 'reste dans sa fiche')}
      ${b('supprimer', 'corbeille', 'Supprimer…', '', 'danger')}`, async (k) => {
      if (k === 'retablir') return agRetablir(r);
      if (k === 'prevenir') return ouvrirSuiviAbsence(r.annulationId);
      if (k === 'fiche') return ouvrirPatient(p, { onglet: 'fiche' });
      if (k === 'rdvs') return ouvrirPatient(p, { onglet: 'liste' });
      if (k === 'effacer') return agEffacerAnnules([r]);
      if (await supprimerRdv(r) && S.view === 'agenda') render();
    });
  }
  ouvrirMenuAgenda(e, 'menu-rdv', `${menuNumeros(p)}<div class="menu-tel-tete">${esc(agLibelleRdv(r))} · ${esc(capitaliser(D.dayShort(r.date)))} à ${esc(r.heure)}</div>
    ${p ? `<div class="mr-statuts" role="group" aria-label="Présence">${[['absent', 'Absent'], ['excuse', 'Excusé']].map(([s, l]) => `<button type="button" role="menuitemcheckbox" aria-checked="${r.statut === s}" class="${r.statut === s ? 'on' : ''} s-${s}" data-mr="st-${s}">${l}</button>`).join('')}</div>
    ${b('fiche', 'patient', 'Fiche du patient')}
    ${b('rdvs', 'calendar', 'Liste des rdv')}
    ${b('rappel', 'sms', 'Envoyer un message…', '', '', true)}
    ${menuImprimer(r)}<hr>` : ''}
    ${p && agReglages().materiels.length ? b('mat', 'gear', 'Matériel…', (r.materiels || []).map(agMateriel).filter(Boolean).map((x) => x.nom).join(', '), '', true) : ''}
    ${creneau ? b('creneau', 'people', 'Créneau de matériel…', agNomCreneau(creneau).split(', ').slice(0, 2).join(', ')) : ''}
    ${b('depl', 'calplus', 'Déplacer…', '', '', true)}
    ${p ? (chro ? b('chmodif', 'repeter', 'Chronique / report auto…', chro.fin ? 'jusqu’au ' + D.fr(chro.fin) : '') + b('charret', 'repeter', 'Arrêter le report après celui-ci…') : b('chronique', 'repeter', 'Rendre chronique…', '', '', true)) : ''}
    ${b('annuler', 'calx', 'Annuler le rendez-vous…')}
    ${b('supprimer', 'corbeille', 'Supprimer…', '', 'danger')}`, async (k) => {
    if (k.startsWith('st-')) {
      const s = k.slice(3), avant = r.statut || '';
      const mettre = async (v) => { const x = AG.rdv.find((y) => y.id === r.id); if (!x) return; x.statut = v; x.modifiePar = agMoiNom(); x.maj = agNow(); AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; await agEnregistrer(); if (S.view === 'agenda') render(); };
      const nv = avant === s ? '' : s;
      await mettre(nv);
      return toast(`${agLibelleRdv(r)} : ${nv ? AG_STATUTS[nv].toLowerCase() : 'absence retirée'}.`, 'ok', [['Annuler', () => mettre(avant)]]);
    }
    if (k === 'fiche') return ouvrirPatient(p, { onglet: 'fiche' });
    if (k === 'rdvs') return ouvrirPatient(p, { onglet: 'liste' });
    if (k === 'rappel') return menuRappel(e, r);
    if (k === 'imprimer') return imprimerRdvChoix(p, [r], true);
    if (k === 'mat') return menuMatRdv(e, r);
    if (k === 'creneau') return ouvrirAjoutCreneau({ praticienId: r.praticienId, date: r.date, heure: r.heure, duree: r.duree }, creneau || null);
    if (k === 'chmodif') return ouvrirChronique(chro, { debut: r.date });
    if (k === 'charret') return chOuvrirArret(chro, r);
    if (k === 'chronique') return chMenuRdv(e, r);
    if (k === 'depl') return menuDeplacer(e, r);
    AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
    const fait = await (k === 'annuler' ? annulerRdv(r) : supprimerRdv(r));
    if (fait && S.view === 'agenda') render(); else AGX.scrollGarde = null;
  });
}

// ---------------- Clic droit sur un emplacement libre : Patient, Perso, heures de travail ou matériel ----------------
function menuPlanning(e, r, grp) {
  const mat = grp && agMateriel(grp.mat);
  const ici = agCreneauxIci(r.praticienId, r.date, r.heure), m0 = agMin(r.heure), pl = agPlages(r.praticienId, r.date).find(([a, b]) => a <= m0 && m0 < b);
  ouvrirMenuAgenda(e, 'menu-plan', `<div class="menu-tel-tete">${esc(capitaliser(D.dayShort(r.date)))} à ${esc(r.heure)} · ${esc(agNomPrat(r.praticienId))}</div>
    <button type="button" role="menuitem" data-mp="patient"><b>Patient</b>${mat ? `<span>${esc(mat.nom)}</span>` : ''}</button>
    <button type="button" role="menuitem" data-mp="perso"><b>Perso</b></button>
    ${r.date >= D.today() ? '<button type="button" role="menuitem" data-mp="absence"><b>Annuler…</b></button>' : ''}
    <hr>${menuHeures(pl)}${menuMateriel(ici)}`, (k) => {
    if (k === 'patient') prendreRdvPatient(r, grp);
    else if (k === 'heures') ouvrirHeures({ prat: r.praticienId, date: r.date, heure: r.heure });
    else if (k === 'perso') { ouvrirRdv({ ...r, type: 'perso' }); setTimeout(() => { const f = fenHaut(), i = f && $('#rdvLibelle', f.ov); if (i) i.focus(); }, 60); }
    else if (k === 'materiel') ouvrirAjoutCreneau(r);
    else if (k === 'absence') ouvrirAbsenceImprevue(r);
    else { const c = ici[Number(k.split(':')[1])]; if (k.startsWith('modifier')) ouvrirAjoutCreneau(r, c); else retirerCreneau(c); }
  });
}

// Lignes communes au planning et aux Chroniques. pl : heures de travail à cet endroit, en minutes ; ici : matériels réservés à cet horaire
const menuHeures = (pl) => `<button type="button" role="menuitem" data-mp="heures"><b>${pl ? 'Modifier les heures de travail…' : 'Ouvrir des heures de travail…'}</b>${pl ? `<span>${esc(agTextePlages([[agHm(pl[0]), agHm(pl[1])]]))}</span>` : ''}</button>`;
const menuMateriel = (ici) => `<button type="button" role="menuitem" data-mp="materiel"><b>${ici.length ? 'Ajouter un matériel…' : 'Matériel…'}</b></button>${ici.map((c, i) => `<button type="button" role="menuitem" data-mp="modifier:${i}"><b>Modifier le matériel…</b><span>${esc(agNomCreneau(c))}</span></button><button type="button" role="menuitem" data-mp="retirer:${i}"><b>Retirer le matériel</b><span>${esc(agNomCreneau(c))}</span></button>`).join('')}`;

// ---------------- Clic droit sur la date (ou l'en-tête d'un kiné) : actions sur la journée ----------------
// prat = '' : tout le cabinet
function menuJour(e, date, prat) {
  const n = agNbRdv(date, prat), avenir = date >= D.today(), ann = agAnnulesDuJour(date, prat), caches = agAnnulesMasques(date, prat);
  const b = (k, ic, lib, info = '', off = false, cl = '') => `<button type="button" role="menuitem" class="${cl}" data-mr="${k}" ${off ? 'disabled' : ''}>${ico(ic, 17)}<b>${esc(lib)}</b>${info ? `<span>${esc(info)}</span>` : ''}</button>`;
  const pl = prat ? agPlages(prat, date).sort((x, y) => x[0] - y[0]).map(([x, y]) => [agHm(x), agHm(y)]) : [], hors = prat && avenir ? htHors(prat, date) : [];
  ouvrirMenuAgenda(e, 'menu-rdv menu-jour', `<div class="menu-tel-tete">${esc(capitaliser(D.dayShort(date)))} · ${esc(prat ? agNomPrat(prat) : 'tout le cabinet')} · ${n} rendez-vous</div>
    ${prat ? b('heures', 'history', 'Modifier la journée…', pl.length ? agTextePlages(pl) : 'ne travaille pas') : ''}
    ${hors.length ? b('hors', 'calx', 'Rendez-vous hors des heures…', String(hors.length)) : ''}${prat ? '<hr>' : ''}
    ${b('nouveau', 'calplus', 'Nouveau rendez-vous…', '', !avenir)}
    ${b('bloquer', 'calendar', 'Rdv personnel…')}
    ${b('note', 'crayon', 'Ajouter une note…')}
    ${b('imprimer', 'imprimer', 'Imprimer la journée', '', !n)}<hr>
    ${avenir ? b('annuler', 'calx', 'Annuler…', '▸', false, 'danger') : ''}
    ${ann.length ? b('effacer', 'masquer', 'Masquer les annulés', String(ann.length)) : ''}
    ${caches.length ? b('montrer', 'calx', 'Afficher les annulés', String(caches.length)) : ''}
    ${AGV.vue !== 'cabinet' ? '<hr>' + b('cabinet', 'people', 'Tout le cabinet ce jour-là') : ''}`, (k) => {
    const o = { praticienId: prat, date };
    if (k === 'heures') return ouvrirHeures({ prat, date });
    if (k === 'hors') return ouvrirHorsHeures(hors.map((r) => r.id));
    if (k === 'nouveau') return ouvrirCreneauLibre({ praticienId: prat, de: date });
    if (k === 'bloquer') { ouvrirRdv({ ...o, type: 'perso' }); return setTimeout(() => { const f = fenHaut(), i = f && $('#rdvLibelle', f.ov); if (i) i.focus(); }, 60); }
    if (k === 'note') return editerNote(date, prat, '');
    if (k === 'imprimer') return imprimerJournee(date, prat);
    if (k === 'effacer') return agEffacerAnnules(ann);
    if (k === 'montrer') return agMontrerAnnules(caches);
    // « Annuler… » s'ouvre sur les quatre choix, tous modifiables dans la fenêtre
    if (k === 'annuler') return ouvrirMenuAgenda(e, 'menu-rdv menu-jour', `<div class="menu-tel-tete">Annuler · ${esc(capitaliser(D.dayShort(date)))} · ${esc(prat ? agNomPrat(prat) : 'tout le cabinet')}</div>
      ${b('maintenant', 'calx', 'Annuler à partir de maintenant…', date === D.today() ? '' : 'aujourd’hui seulement', date !== D.today())}${b('jour', 'calx', 'Annuler la journée…')}${b('jusqua', 'calx', 'Annuler jusqu’à…', '13 h')}${b('apartir', 'calx', 'Annuler à partir de…', '13 h')}${b('periode', 'calx', 'Annuler une période…')}`, (mode) => ouvrirAbsenceImprevue({ ...o, mode }));
    AGV.vue = k; AGV.date = date; if (prat) AGV.prat = prat;
    render();
  });
}
// Liste des rendez-vous d'une journée (PDF ouvert, prêt à imprimer)
async function imprimerJournee(date, prat) {
  const kines = agPraticiens().filter((t) => (!prat || t.id === prat) && agRdvDuJour(date, t.id).length), rg = agReglages(), nom = capitaliser(D.long(date));
  if (!kines.length) return toast('Aucun rendez-vous à imprimer.', 'err');
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; } body { font-family: 'Segoe UI', Arial, sans-serif; color: #2a2825; margin: 0; padding: 4mm 2mm; font-size: 12px; }
    h1 { font-family: Georgia, serif; font-size: 18px; color: #2f6f73; margin: 0 0 10px; border-bottom: 2px solid #2f6f73; padding-bottom: 6px; } h2 { font-size: 14px; margin: 14px 0 4px; }
    table { width: 100%; border-collapse: collapse; } td { padding: 5px 6px; border-bottom: 1px solid #ece6dc; vertical-align: top; } td.h { font-weight: 700; white-space: nowrap; width: 90px; } td.t { white-space: nowrap; width: 110px; } tr { break-inside: avoid; }
  </style></head><body><h1>${esc(nom)}</h1>${kines.map((t) => `<h2>${esc(nomCourt(t))} (${agNbRdv(date, t.id)} rendez-vous)</h2><table><tbody>${agRdvDuJour(date, t.id).map((r) => { const p = agPatient(r.patientId); return `<tr><td class="h">${esc(r.heure)}–${esc(agFin(r))}</td><td><b>${esc(agLibelleRdv(r))}</b>${r.domicile ? ' (domicile)' : ''}</td><td class="t">${esc(p ? agTel(p.tel || p.tel2) : '')}</td><td>${esc([...(r.materiels || []).map(agMateriel).filter(Boolean).map((x) => x.nom), rg.motif ? r.motif : '', r.note].filter(Boolean).join(' · '))}</td></tr>`; }).join('')}</tbody></table>`).join('')}</body></html>`;
  try {
    const res = await agPdfTemp({ html, fileName: cleanName(`Agenda ${date}${prat ? ' ' + agNomPrat(prat) : ''}`) + '.pdf', footer: nom });
    if (!res.ok && !res.canceled) toast(res.error || 'La création du PDF a échoué.', 'err');
  } catch (x) { toast('Erreur : ' + x.message, 'err'); }
}

// Menu à l'endroit du clic ; choisir(valeur de data-mp / data-mr)
function ouvrirMenuAgenda(e, classe, html, choisir) {
  masquerSurvol();
  $$('.menu-tel').forEach((x) => x.remove());
  const menu = document.createElement('div');
  menu.className = 'menu-tel ' + classe;
  menu.setAttribute('role', 'menu');
  menu.innerHTML = html;
  document.body.appendChild(menu);
  const w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(e.clientX + 4, innerWidth - w - 8)) + 'px';
  menu.style.top = Math.max(8, Math.min(e.clientY + 4, innerHeight - h - 8)) + 'px';
  const fermer = () => { menu.remove(); document.removeEventListener('mousedown', dehors, true); document.removeEventListener('keydown', touche, true); document.removeEventListener('wheel', fermer, true); window.removeEventListener('blur', fermer); };
  const dehors = (x) => { if (!menu.contains(x.target)) { fermer(); AGX.apresGlisser = true; setTimeout(() => { AGX.apresGlisser = false; }, 250); } }; // ce clic ferme seulement le menu
  const touche = (x) => {
    const l = $$('button:not(:disabled)', menu), i = l.indexOf(document.activeElement);
    if (x.key === 'Escape') { x.preventDefault(); x.stopPropagation(); fermer(); }
    else if (x.key === 'ArrowDown' || x.key === 'ArrowUp') { x.preventDefault(); l[(i + (x.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length].focus(); }
  };
  setTimeout(() => { if (!menu.isConnected) return; document.addEventListener('mousedown', dehors, true); document.addEventListener('keydown', touche, true); document.addEventListener('wheel', fermer, true); window.addEventListener('blur', fermer); }, 0);
  $('button:not(:disabled)', menu).focus({ preventScroll: true });
  menu.oncontextmenu = (x) => x.preventDefault();
  menu.onclick = (x) => {
    const b = x.target.closest('[data-mp], [data-mr]');
    if (!b || b.disabled) return;
    fermer();
    choisir(b.dataset.mp || b.dataset.mr);
  };
}

// Matériels réservés à un horaire : [{ genre: 'jour' | 'seance', a, b (« HH:MM »), mat, places, hebdo, … }]
function agCreneauxIci(prat, date, heure) {
  const pl = (id, x, sinon) => { const mt = agMateriel(id); return mt && mt.groupe ? agPlacesMat(mt, x) : sinon; };
  const rg = agReglages(), m = agMin(heure), dow = D.parse(date).getDay(), dans = (a, b) => m >= agMin(a) && m < agMin(b), out = [];
  for (const x of agCreneaux(prat, date)) if (x.mat && dans(x.a, x.b)) out.push({ genre: 'jour', id: x.id, a: x.a, b: x.b, mat: x.mat, places: pl(x.mat, x, x.places || 1), hebdo: false, ...(x.remplace ? { remplace: x.remplace } : {}) });
  for (const mt of rg.materiels) (mt.seances || []).forEach((se, j) => {
    if ((se.prat && se.prat !== prat) || !(se.jours || []).includes(dow)) return;
    for (const [a, b] of agLirePlages(se.horaires || '') || []) if (dans(a, b) && !agRemplace(prat, date, mt.id, a, b)) out.push({ genre: 'seance', idx: j, a, b, mat: mt.id, places: pl(mt.id, se, 1), hebdo: true });
  });
  return out.map((x) => ({ ...x, prat, date }));
}
function agNomCreneau(c) {
  const mt = c.mat && agMateriel(c.mat);
  return `${mt ? mt.nom + (mt.groupe ? ` (${c.places} place${c.places > 1 ? 's' : ''})` : '') : 'matériel'}, ${agTextePlages([[c.a, c.b]])}${c.hebdo ? ', tous les ' + JOURS[D.parse(c.date).getDay()] + 's' : ', ce jour seulement'}`;
}
// Horaires du kiné, modifiables (sans horaires propres : il part de ceux du cabinet)
const agHorairesDe = (base, t) => { const h = (base.horaires || {})[t]; return h ? { ...h } : Object.fromEntries(agReglages().jours.map((j) => [j, agPlagesCabinet().map((p) => [...p])])); };
// Réglages de l'agenda (copie) sans ce créneau
function agSansCreneau(base, c) {
  const dow = D.parse(c.date).getDay(), autrePlage = (l) => l.filter(([a, b]) => !(a === c.a && b === c.b));
  if (c.genre === 'jour') return { ...base, creneaux: (base.creneaux || []).filter((x) => x.id !== c.id) };
  // Séance hebdomadaire : on ne retire que ce jour, cette plage et ce kiné ; le reste de la séance est gardé
  return { ...base, materiels: (base.materiels || []).map((mt) => (mt.id !== c.mat ? mt : { ...mt, seances: (mt.seances || []).flatMap((se, j) => {
    if (j !== c.idx) return [se];
    const jours = se.jours.filter((x) => x !== dow), reste = autrePlage(agLirePlages(se.horaires || '') || []);
    return [...(jours.length ? [{ ...se, jours }] : []), ...(reste.length ? [{ ...se, jours: [dow], horaires: agTextePlages(reste) }] : []),
      ...(se.prat ? [] : agPraticiens().filter((t) => t.id !== c.prat).map((t) => ({ ...se, prat: t.id, jours: [dow], horaires: agTextePlages([[c.a, c.b]]) })))];
  }) })) };
}
// … avec, ce jour seulement, un créneau de chaque semaine en moins
const agSansCeJour = (base, c) => ({ ...base, creneaux: [...(base.creneaux || []), { id: 'cr' + uid(), prat: c.prat, date: c.date, a: c.a, b: c.b, sansHeures: true, remplace: { mat: c.mat, a: c.a, b: c.b } }] });
// Réglages de l'agenda (copie) avec ce matériel en plus : c = { prat, date, a, b, mat, places, hebdo, remplace? }. Les heures de travail ne changent pas
function agAvecCreneau(base, c) {
  const dow = D.parse(c.date).getDay(), mt = c.mat && (base.materiels || []).find((x) => x.id === c.mat), groupe = !!(mt && mt.groupe);
  const propres = groupe ? c.places !== agPlacesMat(mt) : c.places > 1; // en groupe : écrites seulement si elles diffèrent de celles du matériel
  if (!c.hebdo) {
    const vieux = D.addMonths(D.today(), -12);
    return { ...base, creneaux: [...(base.creneaux || []).filter((x) => x.date >= vieux && !(groupe && x.mat === c.mat && x.prat === c.prat && x.date === c.date && x.a === c.a && x.b === c.b)),
      { id: 'cr' + uid(), prat: c.prat, date: c.date, a: c.a, b: c.b, mat: c.mat, sansHeures: true, ...(propres ? { places: c.places } : {}), ...(c.remplace ? { remplace: c.remplace } : {}) }] };
  }
  const out = { ...base };
  if (c.mat) out.materiels = (base.materiels || []).map((x) => (x.id === c.mat ? { ...x, seances: [...(x.seances || []), { prat: c.prat, jours: [dow], horaires: agTextePlages([[c.a, c.b]]), ...(groupe && propres ? { places: c.places } : {}) }] } : x));
  if (!groupe && c.places > 1) out.multiples = [...(base.multiples || []).filter((x) => !(x.prat === c.prat && x.jour === dow && x.a === c.a && x.b === c.b)), { id: 'mu' + uid(), prat: c.prat, jour: dow, a: c.a, b: c.b, places: c.places }];
  return out;
}
async function agEnregistrerCreneaux(base) {
  S.data.settings.agenda = base;
  AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
  await persist();
  if (S.view === 'agenda') render();
}

// Réserver un matériel (piscine, onde de choc…) à un horaire, ou modifier cette réservation (modif : élément de agCreneauxIci) ; ce jour
// seulement ou chaque semaine. Les heures de travail se règlent à part (heures-travail.js)
function ouvrirAjoutCreneau(r, modif = null, semaine = false) {
  const rg = agReglages(), [g0, g1] = agBornes(), a0 = agMin(modif ? modif.a : r.heure), dow = D.parse(r.date).getDay(), heures = [];
  if (!rg.materiels.length) return toast('Aucun matériel : ajoutez-le dans les réglages de l’agenda.', 'alerte', [['Ouvrir', () => ouvrirReglagesAgenda('materiel')]]);
  for (let m = g0; m <= g1; m += rg.pas) heures.push(agHm(m));
  const mat0 = modif ? modif.mat : rg.materiels[0].id;
  const fin0 = modif ? modif.b : agHm(Math.min(a0 + (Number(r.duree) || agDureeMat(agMateriel(mat0))), 1425));
  for (const h of [agHm(a0), fin0]) if (!heures.includes(h)) heures.push(h);
  heures.sort();
  const opt = (v) => heures.map((h) => `<option ${h === v ? 'selected' : ''}>${h}</option>`).join('');
  const m = modal({
    title: modif ? 'Modifier le matériel' : 'Réserver un matériel', saisie: true,
    body: `<p style="margin-top:0"><b>${esc(agNomPrat(r.praticienId))}</b>, ${esc(semaine ? 'tous les ' + JOURS[dow] + 's' : D.long(r.date))}</p>
      <div class="grid2"><label class="field"><span>Matériel</span><select id="crType">${rg.materiels.map((g) => `<option value="${esc(g.id)}" ${g.id === mat0 ? 'selected' : ''}>${esc(g.nom)}${g.groupe ? ` (en groupe, ${Number(g.quantite) || 1} places)` : ''}</option>`).join('')}</select></label>
      <label class="field" id="crNbBloc"><span>Places</span><select id="crNb"></select></label></div>
      <div class="grid2" style="margin-top:12px"><div class="field"><span>De</span>${agPasHeure(`<select id="crA" aria-label="De">${opt(agHm(a0))}</select>`)}</div><div class="field"><span>À</span>${agPasHeure(`<select id="crB" aria-label="À">${opt(fin0)}</select>`)}</div></div>
      <label class="field" style="margin-top:12px" ${semaine ? 'hidden' : ''}><span>Répétition</span><select id="crRep"><option value="">Ce jour seulement</option><option value="1" ${semaine ? 'selected' : ''}>Tous les ${JOURS[dow]}s</option></select></label>`,
    footer: `${modif ? '<button class="btn danger" data-suppr>Retirer</button><span style="flex:1"></span>' : ''}<button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>${modif ? 'Enregistrer' : 'Ajouter'}</button>`,
  });
  const el = m.el;
  let finTouchee = !!modif || !!r.duree;
  // En groupe : le nombre de places de ce créneau, au départ celui du matériel
  const places = () => {
    const mt = agMateriel($('#crType', el).value), g = !!(mt && mt.groupe), v = modif && modif.mat === mt.id ? modif.places : agPlacesMat(mt);
    $('#crNbBloc', el).hidden = !g;
    $('#crNb', el).innerHTML = g ? Array.from({ length: Math.max(AG_PLACES_MAX, agPlacesMat(mt), v) }, (_, i) => i + 1).map((k) => `<option value="${k}" ${k === v ? 'selected' : ''}>${k} place${k > 1 ? 's' : ''}</option>`).join('') : '';
  };
  $('#crB', el).onchange = () => { finTouchee = true; };
  $('#crType', el).onchange = () => {
    if (!finTouchee) { const f = agHm(Math.min(1425, agMin($('#crA', el).value) + agDureeMat(agMateriel($('#crType', el).value)))), s = $('#crB', el); if (![...s.options].some((o) => o.value === f)) s.add(new Option(f), [...s.options].findIndex((o) => o.value > f)); s.value = f; }
    places();
  };
  places();
  $('[data-c]', el).onclick = () => m.close();
  if (modif) $('[data-suppr]', el).onclick = async () => { if (await retirerCreneau(modif, semaine)) m.close(); };
  $('[data-ok]', el).onclick = async () => {
    const mat = $('#crType', el).value, groupe = !!(agMateriel(mat) || {}).groupe, hebdo = semaine || !!$('#crRep', el).value;
    const c = { prat: r.praticienId, date: r.date, a: $('#crA', el).value, b: $('#crB', el).value, mat, places: groupe ? Number($('#crNb', el).value) : modif && modif.mat === mat ? modif.places : 1, hebdo };
    const a = agMin(c.a), b = agMin(c.b);
    if (b <= a) return toast('L’heure de fin doit être après l’heure de début.', 'err');
    // Hors des heures de travail : au choix, les ouvrir aussi
    const heuresLa = hebdo ? htLire(c.prat, c.date, true).plages : agPlages(c.prat, c.date).map(([x, y]) => [agHm(x), agHm(y)]);
    let ouvrir = '';
    if (!heuresLa.some(([x, y]) => a >= agMin(x) && b <= agMin(y))) {
      ouvrir = await choice({ title: 'Hors des heures de travail', message: `${esc(agNomPrat(c.prat))} ne travaille pas de ${esc(c.a)} à ${esc(c.b)}.`, options: [['', 'Annuler'], ['non', 'Matériel seulement'], ['oui', 'Ouvrir aussi ces heures', true]] });
      if (!ouvrir) return;
    }
    m.close();
    let base = { ...(S.data.settings.agenda || {}) };
    // Créneau de chaque semaine changé « ce jour seulement » : les autres semaines ne bougent pas
    if (modif && modif.hebdo && !hebdo) c.remplace = { mat: modif.mat, a: modif.a, b: modif.b };
    else if (modif) {
      base = agSansCreneau(base, modif);
      const z = modif.remplace;
      if (z && !hebdo) c.remplace = z;
      else if (z) { // changé un jour, puis étendu à toutes les semaines : prend la place du créneau d'origine
        const idx = (((base.materiels || []).find((x) => x.id === z.mat) || {}).seances || []).findIndex((se) => (!se.prat || se.prat === c.prat) && (se.jours || []).includes(dow) && (agLirePlages(se.horaires || '') || []).some(([x, y]) => x === z.a && y === z.b));
        if (idx >= 0) base = agSansCreneau(base, { genre: 'seance', idx, mat: z.mat, a: z.a, b: z.b, prat: c.prat, date: c.date });
      }
    }
    if (ouvrir === 'oui') { const h = htLire(c.prat, c.date, hebdo); base = htAvec(base, c.prat, c.date, hebdo, [...h.plages, [c.a, c.b]], h.multi); }
    await agEnregistrerCreneaux(agAvecCreneau(base, c));
    toast(`Matériel ${modif ? 'modifié' : 'réservé'} : ${agNomCreneau(c)}.`, 'ok');
  };
}
async function retirerCreneau(c, semaine = false) {
  const n = agRdvDuJour(c.date, c.prat).filter((r) => (r.materiels || []).includes(c.mat) && agMin(r.heure) < agMin(c.b) && agMin(c.a) < agMin(r.heure) + (Number(r.duree) || 0)).length;
  let jour = false;
  const texte = `${esc(capitaliser(agNomCreneau(c)))}.<br>Les heures de travail et les rendez-vous déjà pris ne changent pas.`;
  if (c.hebdo && !semaine) { const k = await choice({ title: 'Retirer ce matériel ?', message: texte, options: [['', 'Annuler'], ['tous', `Tous les ${JOURS[D.parse(c.date).getDay()]}s`], ['jour', 'Ce jour seulement', true]] }); if (!k) return false; jour = k === 'jour'; }
  else if ((n || c.hebdo) && !await ask({ title: 'Retirer ce matériel ?', message: texte, ok: 'Retirer' })) return false;
  const base = { ...(S.data.settings.agenda || {}) };
  await agEnregistrerCreneaux(jour ? agSansCeJour(base, c) : agSansCreneau(base, c));
  toast('Matériel retiré.', 'ok');
  return true;
}

// ---------------- Survol d'un rendez-vous : fiche du patient ----------------
function afficherSurvol(id, e) {
  const ch = chTrouver(id), r = ch ? { ...chRdv(ch, chProchainJour(ch.jour, ch.debut > D.today() ? ch.debut : D.today())) } : AG.rdv.find((x) => x.id === id);
  if (!r) return;
  const p = agPatient(r.patientId);
  let el = $('#agSurvol');
  if (!el) { el = document.createElement('div'); el.id = 'agSurvol'; el.className = 'ag-survol'; document.body.appendChild(el); }
  if (r.type === 'perso') {
    el.innerHTML = `<div class="ag-sv-nom">${esc(r.libelle || 'Personnel')}</div><div class="muted small">Rendez-vous personnel · ${esc(nomCourt(P.get(r.praticienId)))}</div>
      <div class="ag-sv-rdv">${esc(capitaliser(D.dayShort(r.date)))} ${esc(r.heure)}–${esc(agFin(r))}${r.note ? '<br><i>' + esc(r.note) + '</i>' : ''}</div>`;
    el.hidden = false; placerSurvol(e); return;
  }
  const pro = p ? agRdvPatient(p.id).filter((x) => agActif(x) && (x.date + x.heure) > (D.today() + agHm(new Date().getHours() * 60 + new Date().getMinutes())) && x.id !== r.id).slice(0, 4) : [];
  const mats = (r.materiels || []).map(agMateriel).filter(Boolean).map((x) => x.nom);
  el.innerHTML = p ? `
      <div class="ag-sv-nom">${esc((p.nom || '').toUpperCase())} <span>${esc(p.prenom || '')}</span></div>
      ${p.naissance ? `<div class="muted small">Né${p.civilite === 'Mme' ? 'e' : ''} le ${esc(D.fr(p.naissance))} (${esc(agAge(p.naissance))})</div>` : ''}
      <div class="ag-sv-tel">${[p.tel, p.tel2].filter(Boolean).map((t) => '📞 ' + esc(agTel(t))).join('<br>') || '<span class="muted">Pas de téléphone</span>'}</div>
      ${p.note ? `<div class="ag-note small">${esc(p.note)}</div>` : ''}
      <div class="ag-sv-rdv"><b>Ce rendez-vous</b> : ${esc(capitaliser(D.dayShort(r.date)))} ${esc(r.heure)}–${esc(agFin(r))} · ${esc(nomCourt(P.get(r.praticienId)))}${r.motif && agReglages().motif ? '<br>' + esc(r.motif) : ''}${mats.length ? '<br>Matériel : ' + esc(mats.join(', ')) : ''}${r.note ? '<br><i>' + esc(r.note) + '</i>' : ''}${r.statut ? '<br>' + esc(agStatutTexte(r) + agMotifAnnul(r)) : ''}${(() => { const e = aiEtatRdv(r); return e ? ` : <b>${esc(e.texte)}</b>` : ''; })()}${typeof rpEtatRappel === 'function' && rpEtatRappel(r) ? '<br>' + rpEtatRappel(r) : ''}</div>
      <div class="ag-sv-rdv"><b>Prochains rendez-vous</b>${pro.length ? pro.map((x) => `<br>${esc(capitaliser(D.dayShort(x.date)))} ${esc(x.heure)} · ${esc(nomCourt(P.get(x.praticienId)))}`).join('') : ' : aucun'}</div>`
    : '<div class="muted">Patient supprimé.</div>';
  el.hidden = false;
  placerSurvol(e);
}
function afficherNotes(l, e) {
  if (!l.length) return;
  let el = $('#agSurvol');
  if (!el) { el = document.createElement('div'); el.id = 'agSurvol'; el.className = 'ag-survol'; document.body.appendChild(el); }
  el.innerHTML = l.map((n) => `<div class="ag-sv-note">${esc(n.texte)}<small>${esc(agQui(n.par))}</small></div>`).join('');
  el.hidden = false;
  placerSurvol(e);
}
function placerSurvol(e) {
  const el = $('#agSurvol');
  if (!el || el.hidden) return;
  if (e.currentTarget) AGX.survolDe = e.currentTarget;
  const w = el.offsetWidth, h = el.offsetHeight;
  let x = e.clientX + 16, y = e.clientY + 14;
  if (x + w > innerWidth - 8) x = e.clientX - w - 16;
  if (y + h > innerHeight - 8) y = Math.max(8, innerHeight - h - 8);
  el.style.left = x + 'px'; el.style.top = y + 'px';
}
function masquerSurvol() { const el = $('#agSurvol'); if (el) el.hidden = true; }
// Écran redessiné sous la souris : l'élément survolé a disparu sans prévenir, sa bulle aussi doit partir
document.addEventListener('mouseover', (e) => { if (!AG) return; const el = $('#agSurvol'), d = AGX.survolDe; if (el && !el.hidden && d && !(d.isConnected && d.contains(e.target))) masquerSurvol(); });
// Nom d'un patient, partout où il est affiché : un clic ouvre sa fiche ; la fermer ramène là d'où l'on vient
// Numéros et e-mail du patient, au survol. quoi : 'sms' (le portable), 'tel' (ses numéros), 'mail', '' (tout)
function agContactTitre(p, quoi = '') {
  if (!p) return '';
  const tels = [...new Set([p.tel, p.tel2].filter(Boolean))].map(agTel).join(' · '), mail = String(p.email || '').trim();
  return quoi === 'sms' ? agTel(rpMobile(p)) || tels || 'Pas de téléphone' : quoi === 'tel' ? tels || 'Pas de téléphone' : quoi === 'mail' ? mail || 'Pas d’e-mail' : [tels || 'Pas de téléphone', mail || 'Pas d’e-mail'].join('\n');
}
// Date d'un rendez-vous : un clic l'ouvre, le fermer ramène d'où l'on vient
const agRdvLien = (r, texte, p = agPatient(r && r.patientId)) => (r && r.id ? `<span class="rdv-l" role="button" tabindex="0" data-rdvo="${esc(r.id)}" title="${esc(agContactTitre(p, 'tel'))}">${esc(texte)}</span>` : esc(texte));
const agNomLien = (p, texte = '') => { const t = esc(texte || (p ? agNomPatient(p) : '')); return p && p.id ? `<b class="nom-p" data-nomp="${esc(p.id)}" title="${esc(agContactTitre(p))}">${t}</b>` : `<b>${t}</b>`; };
const agOuvrirLien = (e) => {
  const b = AG && e.target.closest && e.target.closest('[data-nomp], [data-rdvo]'), p = b && b.dataset.nomp && agPatient(b.dataset.nomp), r = b && b.dataset.rdvo && AG.rdv.find((x) => x.id === b.dataset.rdvo);
  if (!p && !r) return;
  e.preventDefault(); e.stopPropagation();
  masquerSurvol();
  const avant = fenHaut();
  if (r) ouvrirRdv(r); else ouvrirPatient(p, { onglet: 'fiche' });
  const f = fenHaut();
  if (f && f !== avant) f.retour = true;
};
document.addEventListener('click', agOuvrirLien, true);
document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('[data-rdvo]')) agOuvrirLien(e); }, true);
const capitaliser = (s) => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);

// Rendez-vous d'une fenêtre masquée, pas encore pris : « en attente » sur le planning ; un clic rouvre la fenêtre
function agAttente() {
  $$('.ag-attente').forEach((x) => x.remove());
  if (AGX.d0 == null || AGX.deplacer || S.view !== 'agenda') return;
  for (const m of fenMasquees()) for (const f of m.l) {
    if (!f.nav || !f.nav.attente) continue;
    for (const r of f.nav.attente()) {
      const col = $$('.ag-col').find((c) => c.dataset.date === r.date && c.dataset.prat === r.praticienId);
      if (!col) continue;
      const a = agMin(r.heure), duree = Number(r.duree) || agReglages().duree, x = document.createElement('button');
      x.type = 'button';
      x.className = 'ag-attente' + (agRdvDuJour(r.date, r.praticienId).some((y) => agMin(y.heure) < a + duree && a < agMin(y.heure) + (Number(y.duree) || 0)) ? ' partage' : '');
      x.style.cssText = `top:${(a - AGX.d0) * AG_PX}px;height:${Math.max(16, duree * AG_PX - 2)}px`;
      x.title = 'En attente : cliquer pour reprendre';
      x.innerHTML = `<b>${esc(r.heure)}</b> ${esc(f.nav.nom())} <i>en attente</i>`;
      x.onclick = (e) => { e.stopPropagation(); if (!AGV.selection) fenAfficher(m.groupe); };
      col.appendChild(x);
    }
  }
}

// ====================================================================
// Fenêtre d'un rendez-vous (nouveau ou existant)
// ====================================================================
// serie : séances proposées [{ date, heure, prat }], la première étant r0 ; celles en conflit peuvent être déplacées une par une
// Nouveau rendez-vous, trois options : « dates » (un ou plusieurs jours), « cher » (trouver un créneau, jour par jour) ou pointer sur le planning
function ouvrirRdv(r0, { apres, onglet = '', option = 'dates', recherche = {}, pris = null } = {}) {
  if (r0 && r0.id && fenReprendre('rdv:' + r0.id, onglet)) return;
  const rg = agReglages();
  const existe = !!(r0 && r0.id && AG.rdv.some((x) => x.id === r0.id));
  const r = { praticienId: '', patientId: '', date: AGV.date || D.today(), heure: '', duree: rg.duree, motif: '', note: '', domicile: false, statut: '', ...r0 };
  const pr = agPraticiens();
  if (!r.praticienId) r.praticienId = pr[0] ? pr[0].id : '';
  if (!r.heure) r.heure = premierLibreDuJour(r.praticienId, r.date, r.duree) || rg.debut;
  let patient = agPatient(r.patientId);
  let type = r.type === 'perso' ? 'perso' : 'patient';
  const chro = existe ? chTrouver(r.chroniqueId) : null;
  const heures = [];
  const [g0, g1] = agBornes();
  for (let m = g0; m < g1; m += rg.pas) heures.push(agHm(m));
  if (!heures.includes(r.heure)) heures.push(r.heure), heures.sort();
  const durees = [...new Set([...AG_DUREES, Number(r.duree) || rg.duree])].sort((a, b) => a - b);
  const motifs = [...new Set(AG.rdv.slice(-3000).map((x) => x.motif).filter(Boolean))].slice(0, 60);
  const pratsChoix = P.list('titulaire', { court: true });
  const rythme = !existe ? '' : `<div class="rdv-rythme" id="rdvRythme">
          <label class="field"><span>Séances par semaine</span><select id="rdvParSem">${[1, 2, 3, 4, 5].filter((n) => n <= rg.jours.length).map((n) => `<option>${n}</option>`).join('')}</select></label>
          <label class="field"><span>Jusqu’au</span><input type="date" id="rdvJusque" min="${esc(r.date)}"></label>
          <label class="field"><span>ou nombre de séances</span><input type="number" id="rdvNb" min="1" max="100" value="1"></label>
          <div class="field"><span>Jours</span><div class="ag-jours">${[1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j) || D.parse(r.date).getDay() === j).map((j) => `<label><input type="checkbox" data-j="${j}" ${D.parse(r.date).getDay() === j ? 'checked' : ''}> ${JOURS[j].slice(0, 3)}</label>`).join('')}</div></div>
          <button type="button" class="btn sm" id="rdvVider">Vider</button>
        </div>`;
  const cats = [['rdv', 'Rendez-vous', 'calendar'], ['fiche', 'Fiche patient', 'patient'], ['liste', 'Liste des rdv et Rappels', 'agenda'], ...(existe ? [['serie', 'Copier à d’autres dates', 'calplus']] : []), ['chro', 'Chronique / report auto', 'repeter', chro ? '✓' : ''], ...(existe ? [['histo', 'Modifications du rdv', 'history'], ['actions', 'Actions rapides', 'eclair']] : [])];
  const CLES = ['date', 'heure', 'duree', 'praticienId', 'patientId', 'statut', 'materiels', 'motif', 'note', 'chroniqueId', 'type', 'libelle'], actuel = () => AG.rdv.find((y) => y.id === r.id) || null;
  let courant = 'rdv', chroForm = null;
  const m = modal({
    title: existe ? 'Rendez-vous' : 'Nouveau rendez-vous',
    wide: 'xl', saisie: true,
    nav: { cle: existe ? 'rdv:' + r.id : '', nom: () => (type === 'perso' ? r.libelle || 'Rendez-vous personnel' : patient ? agNomPatient(patient) : 'Nouveau rendez-vous'), patient: () => (type !== 'perso' && patient ? patient.id : ''), vide: () => !existe && type !== 'perso' && !patient,
      attente: () => { if (existe || (type !== 'perso' && !patient && !pose)) return []; const x = lire(); return datesChoisies().filter((d) => !refuse.has(d)).map((d) => avec(x, d)); },
      signature: () => { if (!existe) return ''; const c = actuel(); return c ? JSON.stringify(c, CLES) + JSON.stringify(chTrouver(c.chroniqueId)) : null; },
      lieu: existe ? (o) => { const c = actuel(); return c ? ouvrirRdv(c, { apres, onglet: o }) : false; } : null,
      rouvrir: () => ouvrirRdv(actuel(), { apres, onglet: courant }), aller: (id) => montrer(id), rafraichir: () => rafraichir(),
      masquer: () => { AGX.prisePat = ''; agMarquerPatient(); }, afficher: () => { if (!existe) { AGX.prisePat = type !== 'perso' && patient ? patient.id : ''; agMarquerPatient(); } } },
    onClose: () => { sauverFiche(); AGX.prisePat = ''; agMarquerPatient(); if (ficheTouchee && S.view === 'agenda') { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); } },
    body: `
      <div id="rdvMemeJour" class="ag-meme-jour" role="alert" hidden></div>
      <div id="rdvFin" hidden></div>
${agMenuHTML(cats, `
      <section data-rg-cat="rdv">
      <div class="rdv-haut"><div class="seg" id="rdvType"><button type="button" data-type="patient" class="${type === 'patient' ? 'on' : ''}">Rendez-vous</button><button type="button" data-type="perso" class="${type === 'perso' ? 'on' : ''}">Personnel</button></div>
      ${existe ? '' : `<div class="rdv-opts" id="rdvOpts"><button type="button" data-opt="dates">${ico('calendar', 18)}<b>Dates et heures</b></button><button type="button" data-opt="cher">${ico('loupe', 18)}<b>Trouver un créneau</b></button><button type="button" data-manuel title="Ouvre le planning : cliquez les rendez-vous un par un, puis Valider">${ico('calplus', 18)}<b>Pointer sur le planning</b></button></div>`}</div>
      <div class="field bloc" id="rdvBlocPatient" ${type === 'perso' ? 'hidden' : ''}><span class="bloc-t">${ico('patient', 16)}Patient</span><div id="rdvPatient"></div></div>
      <label class="field" id="rdvBlocPerso" ${type === 'perso' ? '' : 'hidden'}><span>Libellé</span><input type="text" id="rdvLibelle" list="rdvLibelles" value="${esc(r.libelle || '')}" placeholder="Réunion, pause déjeuner, formation, personnel…">
        <datalist id="rdvLibelles">${['Réunion', 'Pause déjeuner', 'Formation', 'Personnel', 'Administratif', 'Visites à domicile'].map((x) => `<option value="${x}">`).join('')}</datalist></label>
      ${existe ? '' : `<div id="rdvOptCher" data-auto hidden><div id="rdvPris" class="field rdv-pris" hidden></div><div id="rdvPan"></div></div>`}
      <div id="rdvOptDates">${existe ? `<div class="grid3" style="margin-top:12px">
        <label class="field"><span>Kiné</span><select id="rdvPrat">${pratsChoix.map((t) => `<option value="${esc(t.id)}" ${t.id === r.praticienId ? 'selected' : ''}>${esc(nomCourt(t))}</option>`).join('')}</select></label>
        <label class="field"><span>Date</span><input type="date" id="rdvDate" value="${esc(r.date)}"></label>
        <div class="grid2 hr-duree">
          <div class="field"><span>Heure</span>${agPasHeure(`<select id="rdvHeure" aria-label="Heure">${heures.map((h) => `<option ${h === r.heure ? 'selected' : ''}>${h}</option>`).join('')}</select>`)}</div>
          <label class="field"><span>Durée</span><select id="rdvDuree">${durees.map((d) => `<option value="${d}" ${d === Number(r.duree) ? 'selected' : ''}>${d} min</option>`).join('')}</select></label>
        </div>
      </div>` : `<div class="rdv-soins"><button type="button" class="btn" id="rdvPlus" title="Ajouter une séance un autre jour de la semaine">${ico('plus', 16)}Ajouter un jour</button>
        <label class="field rdv-lg-s"><span>Durée des soins</span><select id="rdvSem">${RDV_SEM.map((n) => `<option value="${n}">${n} semaine${n > 1 ? 's' : ''}</option>`).join('')}</select></label>
        <label class="field rdv-lg-s"><span>Fin des soins</span><input type="date" id="rdvFinSoins"></label></div>
      <div class="rdv-jours"><div class="field"><span>Jours</span><div class="ag-jours" id="rdvJours"></div></div></div>
      <div id="rdvLignes"></div>`}
      <div id="rdvAlerte"></div><div id="rdvSerieConf" hidden></div>
      ${r.statut === 'annule' ? '' : `<div class="rdv-ch" id="rdvCh" ${type === 'perso' ? 'hidden' : ''}>${chro
        ? `<span class="ag-chro">↻</span> <b>Chaque ${JOURS[chro.jour]} à ${esc(chro.heure)}</b> <span class="muted">${chro.fin ? 'jusqu’au ' + esc(D.fr(chro.fin)) : 'sans fin'}</span><button type="button" class="btn sm" id="rdvChVoir">Modifier ou arrêter…</button>`
        : `<label class="check"><input type="checkbox" id="rdvChIci"> <span><b>↻ Chronique</b> : chaque semaine, même jour, même heure</span></label><label class="rdv-ch-fin" id="rdvChFinL" hidden>jusqu’au <input type="date" id="rdvChFinIci" aria-label="Date de fin, facultative"> <span class="muted small" id="rdvChSans">vide : sans fin</span></label><button type="button" class="link-btn small" id="rdvChConf" hidden></button>`}</div>`}
      <div class="grid2" style="margin-top:12px">
        <label class="field" ${rg.motif ? '' : 'hidden'}><span>Motif (facultatif)</span><input type="text" id="rdvMotif" list="rdvMotifs" value="${esc(r.motif)}" placeholder="ex. rééducation genou, bilan…"><datalist id="rdvMotifs">${motifs.map((x) => `<option value="${esc(x)}">`).join('')}</datalist></label>
        <label class="field"><span>Note</span><input type="text" id="rdvNote" value="${esc(r.note)}" placeholder="facultatif"></label>
      </div>
        ${existe && rg.materiels.length ? `<div class="field" style="margin-top:12px"><span>Matériel</span><div class="ag-jours">${agChoixMat('data-mat', r.materiels)}</div><span class="hint" id="rdvMatAuto"></span></div>` : ''}
      ${existe ? `
        <div class="field" style="margin-top:12px" ${type === 'perso' ? 'hidden' : ''}><span>Absence</span>
          <div class="seg" id="rdvStatut">${['excuse', 'absent'].map((s) => `<button type="button" data-st="${s}" aria-pressed="${r.statut === s}" class="${r.statut === s ? 'on' : ''}">${AG_STATUTS[s]}</button>`).join('')}</div></div>
        ${r.statut === 'annule' ? `<div class="notice warn" style="margin-top:12px"><b>${esc(agStatutTexte(r) + agMotifAnnul(r))}</b>${r.annuleLe ? ' le ' + esc(D.fr(agLocal(r.annuleLe).slice(0, 10))) : ''}<div id="rdvAnnulDit"></div></div>` : ''}
        <p class="muted small">Pris le ${esc(r.creeLe ? D.fr(agLocal(r.creeLe).slice(0, 10)) + ' à ' + agLocal(r.creeLe).slice(11, 16) : '—')}${r.creePar ? ' (' + esc(agQui(r.creePar)) + ')' : ''}${r.ical ? ' · calendrier partagé' : r.importe ? ' · importé' : ''}${r.serieId ? ' · fait partie d’une série' : ''}${type === 'perso' ? '' : ' · <button type="button" class="link-btn small" data-histo>Modifications du rdv</button>'}</p>`
      : ''}
      ${existe ? '' : '<h4 class="ag-rg-t rdv-cal-t">Calendrier <span class="muted small" id="rdvSerieRes"></span></h4><div class="ag-mc-wrap" id="rdvSerieBox"><div id="rdvCal"></div><div class="ag-mc-liste" id="rdvDates"></div></div>'}</div>
      </section><section data-rg-cat="fiche"><h4 class="ag-rg-t">Fiche patient <span class="rdv-fiche-ok" id="rdvFicheOk" role="status" hidden>✓ enregistré</span></h4><div id="rdvFiche" data-auto></div>
      </section><section data-rg-cat="liste"><h4 class="ag-rg-t">Liste des rendez-vous et rappels</h4>${existe ? '<div id="rdvSmsBox"></div>' : ''}<div id="rdvListe"></div>
      </section>${existe ? `<section data-rg-cat="serie"><h4 class="ag-rg-t">Copier à d’autres dates <span class="muted small" id="rdvSerieRes"></span></h4>
        <p class="muted" id="rdvSerieNon" hidden>Report automatique choisi : les dates suivent chaque semaine.</p>
        <div class="ag-serie" id="rdvSerieBox">${rythme}
        <div class="ag-mc-wrap"><div id="rdvCal"></div><div class="ag-mc-liste" id="rdvDates"></div></div></div>
      </section>` : ''}<section data-rg-cat="chro"><h4 class="ag-rg-t">Chronique / report auto</h4>
      ${chro ? '<div id="rdvChro"></div>'
        : `<label class="check rdv-chro-case" id="rdvChroCase" ${type === 'perso' ? 'hidden' : ''}><input type="checkbox" id="rdvChaque"> <span><b>Chronique / report auto</b> : même jour et même heure chaque semaine</span></label>
        <div id="rdvChroBox" hidden><label class="field" style="max-width:220px"><span>Jusqu’au <span class="muted small">(facultatif)</span></span><input type="date" id="rdvChroFin"></label><div id="rdvChroInfo" aria-live="polite"></div></div>`}
      </section>${existe ? `<section data-rg-cat="histo"><h4 class="ag-rg-t">Modifications du rdv</h4>
      <div id="rdvDernier"></div><div id="rdvHisto"></div></section>
      <section data-rg-cat="actions"><h4 class="ag-rg-t">Actions rapides</h4>
        ${r.statut !== 'annule' ? `<div class="rdv-actions"><button type="button" class="btn" data-dep="plan">${ico('calplus', 18)}<span><b>Déplacer</b>choisir sur le planning</span></button><button type="button" class="btn" data-dep="auto">${ico('loupe', 18)}<span><b>Déplacer</b>trouver un créneau</span></button></div>` : ''}
        <div class="rdv-actions"><button type="button" class="btn" data-copier>${ico('plus', 18)}<span><b>Nouveau rendez-vous</b></span></button>${r.statut !== 'annule' ? `<button type="button" class="btn" data-annuler>${ico('calx', 18)}<span><b>Annuler</b></span></button>` : `<button type="button" class="btn" data-retablir>${ico('refresh', 18)}<span><b>Rétablir</b></span></button>`}<button type="button" class="btn danger" data-suppr>${ico('corbeille', 18)}<span><b>Supprimer</b></span></button></div>
        <div class="rdv-actions" id="rdvEcrire" ${type === 'perso' ? 'hidden' : ''}><button type="button" class="btn" data-ecrire="sms">${ico('sms', 18)}<span><b>Envoyer un SMS</b><span data-ecinfo></span></span></button><button type="button" class="btn" data-ecrire="mail">${ico('mail', 18)}<span><b>Envoyer un e-mail</b><span data-ecinfo></span></span></button></div></section>` : ''}`, 'Fiche du rendez-vous')}`,
    footer: `${existe ? '' : icoBtn('data-okimp', 'imprimer', 'Enregistrer et imprimer les rendez-vous')}<button class="btn primary" data-ok>${r.statut === 'annule' ? 'Rétablir' : 'Enregistrer'}</button>`,
  });
  const el = m.el;
  const dessinerHisto = () => { const b = $('#rdvHisto', el), c = actuel(); if (b && c) b.innerHTML = type === 'perso' ? '' : hiHTML(c); dessinerPrevenu(); };
  // Patient prévenu du dernier changement : bandeau du rendez-vous annulé, et tête de « Modifications du rdv ». Redessinés sur place
  const dessinerPrevenu = () => {
    const c = actuel(), p = c && type !== 'perso' && agPatient(c.patientId), a = $('#rdvAnnulDit', el), d = $('#rdvDernier', el);
    const poser = (box, html, lier) => { if (box && box.dataset.vu !== html) { box.dataset.vu = html; box.innerHTML = html; lier(box); } };
    if (!p) { for (const b of [a, d]) if (b) poser(b, '', () => {}); return; }
    const l = pvMoyens(c), prevenu = pvPrevenu(c), aVenir = c.date + c.heure >= aiMaintenant(), voix = l.map((x) => x.canal).filter((x) => x === 'tel' || x === 'pers');
    const etat = l.length ? `<span class="rdv-pv-e">${pvIcones(l, 24)}${esc(pvDit(l))}</span>` : '', lui = !agActif(c) && agAnnulePar(c) === 'patient';
    const secretariat = async (moyen) => { const deja = voix.includes(moyen); await pvSecretariat(c, deja ? voix.find((x) => x !== moyen) || '' : moyen); dessinerHisto(); rpCompteurs(); if (!deja) toast(`Prévenu ${moyen === 'pers' ? 'en personne' : 'par téléphone'}.`, 'ok', [['Annuler', async () => { await pvSecretariat(c, voix[0] || ''); dessinerHisto(); rpCompteurs(); }]]); };
    // Annulé : le message part au clic. Annulé par le patient : il le sait déjà, rien n'est réclamé
    poser(a, agActif(c) ? '' : prevenu ? etat : `${etat}${lui && !aVenir ? '' : `<span class="rdv-pv-e">${lui || etat ? '' : c.absSans ? 'Ne pas prévenir (choix du cabinet)' : '<b>Patient pas prévenu</b>'}${pvBoutons((k) => `data-pva="${k}"`, aiCanaux(p).filter(aiEcrit), '', ctSaisissables(p))}</span>`}`, (box) => $$('[data-pva]', box).forEach((b) => b.onclick = async () => {
      const k = b.dataset.pva;
      if (!aiEcrit(k)) return secretariat(k);
      if (!await ctSaisir(p, k)) return;
      $$('[data-pva]', box).forEach((x) => { x.disabled = true; });
      const n = await aiAnnoncer(actuel(), k, agMoiNom());
      delete box.dataset.vu; dessinerHisto(); rpCompteurs();
      toast(n ? (k === 'sms' ? 'SMS confié au Tel SMS.' : 'E-mail en cours d’envoi.') : 'Message non envoyé.', n ? 'ok' : 'err');
      if (n && k === 'sms') rpLimite();
    }));
    const ch = pvChangement(c), der = (c.histo || []).filter((x) => ['dep', 'ann', 'ret'].includes(x.q)).pop(), genre = ch.quoi === 'annule' ? 'annulation' : ch.quoi === 'deplace' && hiAncien(c) ? 'deplacement' : 'ce';
    const quoi = ch.quoi === 'annule' ? 'annulé' : ch.quoi === 'deplace' ? (genre === 'ce' ? 'modifié' : 'déplacé') : der ? 'rétabli' : 'ajouté';
    poser(d, `<div class="rdv-pv"><span>Dernier changement : <b>${quoi}</b>${ch.le ? ' le ' + esc(hiQuand(ch.le)) : ''}</span>${etat}${aVenir || genre === 'annulation' ? pvBoutons((k) => `data-pvd="${k}"`, msCanaux(p), voix, ctSaisissables(p, false)) : ''}</div>`, (box) => $$('[data-pvd]', box).forEach((b) => b.onclick = () => { const k = b.dataset.pvd; return aiEcrit(k) ? ecrire({ canal: k, genre, apres: dessinerHisto }) : secretariat(k); }));
  };
  const suivrePrevenu = () => { if (!el.isConnected) RPX.suivre.delete(suivrePrevenu); else if (existe) dessinerPrevenu(); }; // message parti ou reçu
  if (existe) RPX.suivre.add(suivrePrevenu);
  const montrer = agMenuLier(el, 'rdv', (id) => { courant = id; if (id === 'histo') dessinerHisto(); });
  if ($('[data-histo]', el)) $('[data-histo]', el).onclick = () => montrer('histo');
  const listeRdv = lrMonter($('#rdvListe', el), { patient: () => (type === 'perso' || !patient ? null : agPatient(patient.id) || null), ici: r.id || '', ouvrir: (x) => (x.id === r.id ? montrer('rdv') : ouvrirRdv(x)), avant: async () => { await sauverFiche(); return true; } });
  // Titre : toujours le NOM et le prénom du patient
  const majTitre = () => {
    { const h = $('.modal header h2', el), p = type !== 'perso' && patient; if (p) { h.dataset.nomp = p.id; h.title = 'Fiche du patient'; } else { delete h.dataset.nomp; h.title = ''; } }
    const nom = type === 'perso' ? 'Rendez-vous personnel' : patient ? agNomPatient(patient) : existe ? 'Patient supprimé' : 'Nouveau rendez-vous';
    $('.modal header h2', el).textContent = existe ? `${nom} · ${capitaliser(D.dayShort(r.date))} à ${r.heure}` : patient && type !== 'perso' ? nom + ' · nouveau rendez-vous' : nom;
    for (const k of ['fiche', 'liste', 'chro', 'histo']) { const b = $(`[data-rg="${k}"]`, el); if (b) b.hidden = type === 'perso' || (k !== 'chro' && !patient); }
    if (!existe) $('[data-okimp]', el).hidden = type === 'perso';
    $('[data-rgnb="liste"]', el).textContent = (patient && type !== 'perso' && agRdvPatient(patient.id).filter((x) => agActif(x) && x.date >= D.today()).length) || '';
    listeRdv.dessiner();
  };
  let statut = r.statut === 'annule' ? '' : r.statut || '';
  $$('#rdvStatut [data-st]', el).forEach((b) => b.onclick = () => { statut = statut === b.dataset.st ? '' : b.dataset.st; $$('#rdvStatut [data-st]', el).forEach((x) => { const on = x.dataset.st === statut; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); });

  // --- Fiche du patient, modifiable ici
  let ficheDe = '', ficheAvant = '', ficheEnCours = false;
  const ficheModifiee = () => !!ficheDe && JSON.stringify(ptLire($('#rdvFiche', el))) !== ficheAvant;
  const dessinerFiche = () => {
    const box = $('#rdvFiche', el);
    if (!patient) { ficheDe = ''; box.innerHTML = ''; return; }
    if (ficheDe === patient.id && (ficheEnCours || ficheModifiee())) return;
    box.innerHTML = ptChampsHTML(patient) + `<div class="row" style="margin-top:12px;justify-content:flex-end"><button type="button" class="btn sm" data-complete>${ico('patient', 16)}Fiche complète</button></div>`;
    ptLier(box);
    $('[data-complete]', box).onclick = async () => { await sauverFiche(); ouvrirPatient(agPatient(patient.id)); };
    ficheDe = patient.id; ficheAvant = JSON.stringify(ptLire(box));
  };
  // Champ quitté : enregistré tout de suite, sans attendre « Enregistrer »
  let ficheTouchee = false;
  const sauverFiche = async () => {
    const f = patient && ficheDe === patient.id && ficheModifiee() ? agPatient(patient.id) : null;
    if (!f) return;
    const v = ptLire($('#rdvFiche', el)), avant = JSON.parse(ficheAvant);
    if (!v.nom) return toast('Indiquez le nom du patient.', 'err');
    for (const k of Object.keys(v)) if (JSON.stringify(v[k]) !== JSON.stringify(avant[k])) f[k] = v[k];
    f.maj = agNow(); patient = f; ficheAvant = JSON.stringify(v); ficheTouchee = true;
    const fait = agEnregistrer();
    if (el.isConnected) { ficheEnCours = true; blocPatient(); ficheEnCours = false; verifier(); $('#rdvFicheOk', el).hidden = false; }
    await fait;
  };
  $('#rdvFiche', el).addEventListener('change', () => { sauverFiche(); });
  $('#rdvFiche', el).addEventListener('input', () => { $('#rdvFicheOk', el).hidden = true; });
  // Rappels : ce rendez-vous (SMS, e-mail, les deux, imprimé), ou plusieurs à cocher (par kiné, par matériel, un par un)
  // Le message partirait avec l'ancien horaire : à enregistrer d'abord
  const horaireSur = () => { const x = lire(), cur = actuel(); if (!cur || !patient) return null; if (['date', 'heure', 'praticienId'].some((k) => x[k] !== cur[k])) { toast('Enregistrez d’abord la modification du rendez-vous : le message indiquerait l’ancien horaire.', 'err'); return null; } return cur; };
  const ecrire = async (o) => { const cur = horaireSur(); if (!cur) return; await sauverFiche(); ouvrirMessage(agPatient(patient.id), { rdv: cur, ...o }); };
  $$('[data-ecrire]', el).forEach((b) => b.onclick = () => ecrire({ canal: b.dataset.ecrire, genre: 'libre' }));
  const dessinerSms = () => {
    const box = $('#rdvSmsBox', el);
    if (!box) return;
    if (!patient || type === 'perso') { box.innerHTML = ''; $('#rdvEcrire', el).hidden = true; return; }
    const poss = msCanaux(patient);
    $$('[data-ecrire]', el).forEach((b) => { const sms = b.dataset.ecrire === 'sms', ok = poss.includes(b.dataset.ecrire); $('[data-ecinfo]', b).textContent = ok ? (sms ? agTel(rpMobile(patient)) : patient.email) : sms ? 'pas de portable' : 'pas d’e-mail'; });
    const nbAV = rpListeRdv(patient).length, fini = r.date < D.today() || !agActif(r);
    box.innerHTML = `<div class="rdv-sms" id="rdvSms"><b>${ico('bell', 18)} Rappel de ce rendez-vous</b>${[['sms', 'SMS'], ['mail', 'E-mail'], ['deux', 'SMS et e-mail']].map(([c, t]) => `<button type="button" class="btn sm" data-sms="${c}" ${fini ? 'disabled' : ''}>${t}</button>`).join('')}<button type="button" class="btn sm" data-sms="imprimer" ${fini ? 'disabled' : ''}>Imprimer…</button><span class="rdv-sms-s"></span><button type="button" class="btn sm" data-sms="plus" ${nbAV ? '' : 'disabled'}>Plusieurs rendez-vous…</button><span class="muted small">${fini ? 'rendez-vous passé ou annulé' : poss.length ? '' : 'ni portable ni e-mail dans la fiche du patient'}</span></div>`;
    $$('[data-sms]', box).forEach((b) => b.onclick = async () => {
      const q = b.dataset.sms;
      if (q !== 'plus' && q !== 'imprimer') return ecrire({ canal: q, genre: 'rappel' });
      const cur = horaireSur();
      if (!cur) return;
      await sauverFiche();
      if (q === 'plus') ouvrirEnvoiRdv(agPatient(patient.id)); else imprimerRdvChoix(agPatient(patient.id), [cur], true);
    });
  };
  // Au retour d'une autre fenêtre : patient et rendez-vous à jour
  const rafraichir = () => {
    if (patient) patient = agPatient(patient.id);
    const c = existe && actuel();
    if (c && ['date', 'heure', 'duree', 'praticienId'].some((k) => String(c[k]) !== String(r[k]))) {
      Object.assign(r, { date: c.date, heure: c.heure, duree: c.duree, praticienId: c.praticienId });
      const h = $('#rdvHeure', el);
      if (![...h.options].some((o) => o.value === c.heure)) h.insertAdjacentHTML('beforeend', `<option>${esc(c.heure)}</option>`);
      h.value = c.heure; $('#rdvDate', el).value = c.date; $('#rdvDuree', el).value = String(c.duree); $('#rdvPrat', el).value = c.praticienId;
    }
    // La recherche en cours n'est pas effacée
    if (patient || !$('#rdvCherche', el)) blocPatient();
    dessinerHisto();
    verifier();
  };

  // --- Patient : choisi, ou recherché. Nouveau : sa fiche s'ouvre par-dessus, puis retour ici avec lui
  const blocPatient = () => {
    const box = $('#rdvPatient', el);
    majTitre();
    dessinerFiche();
    dessinerSms();
    if (patient) {
      const pro = agRdvPatient(patient.id).filter((x) => agActif(x) && x.date >= D.today() && x.id !== r.id).slice(0, 3);
      box.innerHTML = `<div class="ag-patient-carte"><div>${agNomLien(patient)} ${patient.naissance ? `<span class="muted small">né${patient.civilite === 'Mme' ? 'e' : ''} le ${esc(D.fr(patient.naissance))} (${esc(agAge(patient.naissance))})</span>` : ''}
          <div class="rdv-tels">${[patient.tel, patient.tel2].filter(Boolean).map((t) => agTelLien(patient, t)).join(' &nbsp; ') || '<span class="muted">pas de téléphone</span>'}</div>
          ${patient.note ? `<div class="small ag-note">${esc(patient.note)}</div>` : ''}
          ${pro.length ? `<div class="small muted">Prochains : ${pro.map((x) => esc(`${D.dayShort(x.date)} ${x.heure}`)).join(', ')}</div>` : ''}</div>
        <div class="row">${icoBtn('data-fiche', 'patient', 'Fiche du patient', 'sm')}${existe ? '' : '<button class="btn sm" data-chg>Changer</button>'}</div></div>`;
      $('[data-fiche]', box).onclick = () => montrer('fiche');
      const chg = $('[data-chg]', box);
      if (chg) chg.onclick = () => { patient = null; blocPatient(); relancerCher(); setTimeout(() => $('#rdvCherche', el).focus(), 20); };
    } else {
      box.innerHTML = `<div class="ag-cherche"><input type="search" id="rdvCherche" placeholder="Nom, prénom ou téléphone du patient" autocomplete="off"><div class="ag-resultats" id="rdvRes" hidden></div></div>`;
      bindRecherchePatient($('#rdvCherche', box), $('#rdvRes', box), (p) => { patient = p; m.fen.sale = true; if (!existe && !$('#rdvMotif', el).value) { const der = agRdvPatient(p.id).filter(agActif).pop(); if (der) { $('#rdvMotif', el).value = der.motif || ''; } } blocPatient(); verifier(); relancerCher(); },
        { nouveau: (txt) => ouvrirPatient({ ...devinerNouveau(txt), id: undefined, kineId: r0 && r0.heure ? lire().praticienId : '' }, { apres: (f) => { patient = agPatient(f.id); m.fen.sale = true; blocPatient(); verifier(); relancerCher(); } }) });
      setTimeout(() => { const i = $('#rdvCherche', el); if (i) i.focus(); }, 30);
    }
  };
  let panneau = null, opt = 'dates';
  const relancerCher = () => { if (panneau && opt === 'cher') panneau.relancer(patient ? patient.id : ''); };
  // Nouveau rendez-vous : { date (la 1re), heure, duree, prat, sem, mats, dates (Set) }, un jour de semaine par ligne (deux lignes peuvent avoir le même jour) ; mats : null = d'après le créneau
  // Séance = clé : « AAAA-MM-JJ », puis « AAAA-MM-JJ~2 »… pour une autre séance le même jour (jr : sa date)
  const jr = (k) => k.slice(0, 10), clesDu = (d) => [...sel].filter((k) => jr(k) === d);
  const cle = (d) => { let k = d, n = 1; while (sel.has(k) || (existe && k === $('#rdvDate', el).value)) k = `${d}~${++n}`; return k; };
  const cleDe = (l) => [...l.dates].find((k) => jr(k) === l.date && (place.get(k) || {}).lig) || [...l.dates].find((k) => jr(k) === l.date) || l.date;
  const lignes = [], dureeBase = Number(r.duree) || rg.duree;
  const matsAuto = (d, heure, prat, duree) => (type === 'perso' ? [] : [...new Set([...matSiens, ...agMatsCreneau(prat, d, heure, duree)])]);
  const matsLigne = (l) => l.mats || matsAuto(l.date, l.heure, l.prat, l.duree);
  // Plus aucune ligne : la dernière retirée garde le kiné, l'heure et la durée pour la prochaine date choisie
  let derniere = { date: r.date, heure: r.heure, duree: dureeBase, prat: r.praticienId, sem: 1, mats: null, dates: new Set() };
  const lg0 = () => lignes[0] || derniere, retenir = (l) => { derniere = { ...l, sem: 1, dates: new Set() }; };
  if (!existe) lignes.push({ date: r.date, heure: r.heure, duree: dureeBase, prat: r.praticienId, sem: 1, mats: null, dates: new Set([r.date]) });
  const rangJour = (l) => (D.parse(l.date).getDay() + 6) % 7, parJour = () => [...lignes].sort((a, b) => rangJour(a) - rangJour(b) || a.heure.localeCompare(b.heure));
  // Jours de la semaine : simple rappel de ceux des lignes (rien à cocher)
  const dessinerJours = () => {
    const js = lignes.map((l) => D.parse(l.date).getDay());
    $('#rdvJours', el).innerHTML = [1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j) || js.includes(j)).map((j) => `<span class="rdv-j ${js.includes(j) ? 'on' : ''}"${js.includes(j) ? ` title="Jour choisi"` : ''}>${capitaliser(JOURS[j])}</span>`).join('');
  };
  // Prochain jour ouvert sans ligne, dans les 7 jours de la première séance : après la dernière si possible, et où le kiné travaille
  const jourSuivant = () => {
    if (!lignes.length) return derniere.date;
    const l0 = lignes[0], der = lignes[lignes.length - 1].date, js = new Set(lignes.map((l) => D.parse(l.date).getDay()));
    const l = [1, 2, 3, 4, 5, 6].map((n) => D.addDays(l0.date, n)).filter((d) => rg.jours.includes(D.parse(d).getDay()) && !js.has(D.parse(d).getDay()));
    const bon = l.filter((d) => { const a = agAbsence(l0.prat, d); return agPlages(l0.prat, d).length && !(a && !a.remplace) && !(l0.sem === 1 && D.holidayName(d)); });
    return bon.find((d) => d > der) || bon[0] || l.find((d) => d > der) || l[0] || l0.date;
  };
  const dessinerLignes = () => {
    dessinerJours();
    // Affichées du lundi au dimanche ; « lignes » reste dans l'ordre des dates
    $('#rdvLignes', el).innerHTML = parJour().map((l) => { const i = lignes.indexOf(l), id = (x) => (i ? '' : `id="${x}"`), hs = heures.includes(l.heure) ? heures : [...heures, l.heure].sort(); return `<div class="rdv-lg" data-lg="${i}"><b class="rdv-lg-j"></b>
        <label class="field"><span>À partir du</span><input type="date" ${id('rdvDate')} data-lgc="date" value="${esc(l.date)}"></label>
        <div class="field"><span>Heure</span>${agPasHeure(`<select ${id('rdvHeure')} data-lgc="heure" aria-label="Heure">${hs.map((h) => `<option ${h === l.heure ? 'selected' : ''}>${h}</option>`).join('')}</select>`)}</div>
        <label class="field"><span>Durée</span><select ${id('rdvDuree')} data-lgc="duree">${[...new Set([...durees, l.duree])].sort((x, y) => x - y).map((n) => `<option value="${n}">${n} min</option>`).join('')}</select></label>
        <label class="field rdv-lg-k"><span>Kiné</span><select ${id('rdvPrat')} data-lgc="prat">${pratsChoix.map((t) => `<option value="${esc(t.id)}" ${t.id === l.prat ? 'selected' : ''}>${esc(nomCourt(t))}</option>`).join('')}</select></label>
        <button type="button" class="icon-btn" data-lga title="Choisir l’horaire dans l’agenda de ce jour" aria-label="Agenda de ce jour">${ico('calplus', 17)}</button>
        <button type="button" class="icon-btn" data-lgx title="Retirer ce jour" aria-label="Retirer ce jour">×</button>
        ${rg.materiels.length ? `<div class="ag-jours rdv-lg-m" role="group" aria-label="Matériel">${agChoixMat('data-lgm', matsLigne(l))}</div>` : ''}</div>`; }).join('') || '<p class="muted rdv-aucune">Aucune date choisie : cliquez sur le calendrier, ou « Ajouter un jour ».</p>';
    $$('[data-lg]', el).forEach((b) => { const l = lignes[Number(b.dataset.lg)]; $$('[data-lgc]', b).forEach((c) => { c.onchange = () => changerLigne(l, c.dataset.lgc, c.value, c); if (c.type === 'date') { c.onkeydown = (e) => { if (/^\d$/.test(e.key)) c.dataset.tape = '1'; }; c.onpointerdown = () => { delete c.dataset.tape; }; } }); $('[data-lga]', b).onclick = () => placerLigne(l); $$('[data-lgm]', b).forEach((c) => c.onchange = () => changerMats(l, b, c.checked)); const x = $('[data-lgx]', b); if (x) x.onclick = () => retirerLigne(l); });
    majLignes();
  };
  // Valeurs des lignes, sans les redessiner (le curseur reste en place)
  const majLignes = () => { majSoins(); $$('[data-lg]', el).forEach((b) => {
    const l = lignes[Number(b.dataset.lg)], ch = (k) => $(`[data-lgc="${k}"]`, b);
    b.style.order = parJour().indexOf(l); b.classList.toggle('prem', parJour()[0] === l); // date changée : la ligne prend sa place sans perdre la saisie en cours
    $('.rdv-lg-j', b).textContent = capitaliser(JOURS[D.parse(l.date).getDay()]);
    if (ch('date').value !== l.date) ch('date').value = l.date;
    if (![...ch('heure').options].some((o) => o.value === l.heure)) ch('heure').add(new Option(l.heure));
    if (![...ch('duree').options].some((o) => o.value === String(l.duree))) ch('duree').add(new Option(l.duree + ' min', l.duree), [...ch('duree').options].findIndex((o) => Number(o.value) > l.duree));
    ch('heure').value = l.heure; ch('prat').value = l.prat; ch('duree').value = String(l.duree);
  }); };
  // Durée des soins, commune à tous les jours : un nombre de semaines depuis la première séance, ou une date de fin choisie
  const soins = { sem: 1, fin: '' };
  const debutSoins = () => lignes.reduce((a, l) => (l.date < a ? l.date : a), lg0().date);
  const derniereSeance = () => lignes.map((l) => D.addDays(l.date, 7 * (l.sem - 1))).sort().pop() || lg0().date;
  const semEntre = (a, b) => Math.min(60, Math.max(1, Math.floor(D.diffDays(a, b) / 7) + 1));
  const semLigne = (l) => semEntre(l.date, soins.fin || D.addDays(debutSoins(), 7 * soins.sem - 1));
  // Refait la ligne changée, et les autres seulement si leur nombre de semaines change
  // fixe : dates pointées une à une, prolongées seulement si l'on règle la durée des soins
  const semDe = (l) => (l.fixe ? l.sem : semLigne(l));
  const appliquerSoins = (change) => {
    if (!change) lignes.forEach((l) => { l.fixe = false; });
    if (soins.fin) soins.sem = semEntre(debutSoins(), soins.fin);
    for (const l of lignes) { const n = semDe(l); if (l === change || n !== l.sem) { l.sem = n; genererLigne(l); } }
    if (lignes.some((l) => l.fixe)) suivreSoins();
  };
  // Dates choisies autrement (calendrier, recherche, déplacement) : la durée affichée suit
  const suivreSoins = () => { const f = derniereSeance(); if (soins.fin && f > soins.fin) soins.fin = ''; soins.sem = semEntre(debutSoins(), soins.fin || f); };
  const majSoins = () => {
    const s = $('#rdvSem', el), f = $('#rdvFinSoins', el), v = soins.fin || derniereSeance();
    if (![...s.options].some((o) => o.value === String(soins.sem))) s.add(new Option(soins.sem + ' semaines', soins.sem));
    s.value = String(soins.sem);
    f.min = debutSoins(); if (f.value !== v) f.value = v;
  };
  const majMats = () => $$('[data-lg]', el).forEach((b) => { const x = matsLigne(lignes[Number(b.dataset.lg)]); $$('[data-lgm]', b).forEach((c) => { c.checked = x.includes(c.dataset.lgm); }); agMajMat(b); });
  // Matériel d'un jour ; en cocher un règle la durée de ce jour sur la sienne
  const changerMats = (l, b, coche) => {
    pose = true;
    l.mats = $$('[data-lgm]', b).filter((c) => c.checked).map((c) => c.dataset.lgm);
    if (coche) l.duree = Math.max(...l.mats.map((id) => agDureeMat(agMateriel(id))));
    majLignes(); verifier();
  };
  const oublierDate = (d) => { sel.delete(d); refuse.delete(d); place.delete(d); lignes.forEach((l) => l.dates.delete(d)); };
  // Dates d'une ligne : chaque semaine, sans les jours fériés. Séances déplacées et dates refusées gardées, sauf « neuf »
  const genererLigne = (l, neuf = false) => {
    const fin = D.addDays(l.date, 7 * (l.sem - 1)), non = new Set([...l.dates].filter((d) => refuse.has(d)).map(jr)), jour = D.parse(l.date).getDay();
    const gardees = neuf ? [] : [...l.dates].map((d) => [d, place.get(d)]).filter(([, o]) => !o.lig && (!o.de || (o.de >= l.date && o.de <= fin && D.parse(o.de).getDay() === jour)));
    [...l.dates].forEach(oublierDate);
    for (const [d, o] of gardees) { sel.add(d); l.dates.add(d); place.set(d, o); }
    const faites = new Set(gardees.map(([, o]) => o.de));
    const poser = (d) => { const k = cle(d); sel.add(k); l.dates.add(k); place.set(k, { heure: l.heure, prat: l.prat, lig: true }); };
    for (let w = 0; w < l.sem; w++) { const d = D.addDays(l.date, 7 * w); if (!faites.has(d) && ![...l.dates].some((k) => jr(k) === d) && !(l.sem > 1 && D.holidayName(d))) poser(d); }
    if (!l.dates.size) poser(l.date);
    if (!neuf) l.dates.forEach((k) => { if (non.has(jr(k))) refuse.add(k); });
  };
  // Lignes vides retirées ; une ligne dont il ne reste qu'une séance à un autre horaire prend cet horaire
  const rangerLignes = () => {
    for (const l of [...lignes]) {
      const ds = [...l.dates].sort(), os = ds.map((d) => place.get(d));
      if (ds.length && (os.some((o) => o.lig) || (ds.length > 1 && os.some((o) => o.de)))) continue;
      if (!ds.length) { retenir(l); lignes.splice(lignes.indexOf(l), 1); continue; }
      Object.assign(l, { date: jr(ds[0]), heure: os[0].heure, prat: os[0].prat, sem: 1 });
      os.forEach((o) => { if (o.heure === l.heure && o.prat === l.prat) { o.lig = true; delete o.de; } });
      etendre(l);
    }
    trierLignes();
    if (lignes.length) suivreSoins();
  };
  // Début et nombre de semaines d'après les dates de la ligne
  const etendre = (l) => { const f = [...l.dates].map((d) => (place.get(d).lig ? jr(d) : place.get(d).de)).filter(Boolean).sort(); if (f.length) { l.date = f[0]; l.sem = Math.floor(D.diffDays(f[0], f[f.length - 1]) / 7) + 1; } };
  const trierLignes = () => lignes.sort((a, b) => a.date.localeCompare(b.date));
  const ligneDuJour = (j) => lignes.find((l) => D.parse(l.date).getDay() === j);
  const ajouterLigne = (date) => { const l = { date, heure: lg0().heure, duree: lg0().mats && lg0().mats.length ? dureeBase : lg0().duree, prat: lg0().prat, sem: 1, mats: null, fixe: lignes.some((y) => y.fixe), dates: new Set() }; lignes.push(l); trierLignes(); return l; };
  let pose = !!(r0 && r0.heure); // des dates ont été choisies (sinon : simple proposition de départ)
  // « Ajouter un jour » : planning du kiné de la première séance (semaine, autre kiné… au choix) ; le créneau cliqué devient une ligne, au retour dans la fenêtre
  const ajouterJour = () => {
    const x = lire(), l0 = lg0(), d = jourSuivant();
    agPlacerSurPlanning({ ...x, date: d, heure: l0.heure, praticienId: l0.prat, duree: l0.duree, materiels: [], id: '', patientId: type !== 'perso' && patient ? patient.id : '' }, datesChoisies().map((y) => avec(x, y)), (c) => {
      pose = true;
      m.fen.sale = true;
      const l = ajouterLigne(c.date);
      Object.assign(l, { heure: c.heure, prat: c.praticienId });
      if (soins.fin && l.date > soins.fin) soins.fin = '';
      appliquerSoins(l);
      dessinerLignes(); verifier();
    }, 'ajout');
  };
  const retirerLigne = (l) => {
    pose = true;
    m.fen.sale = true;
    [...l.dates].forEach(oublierDate); retenir(l); lignes.splice(lignes.indexOf(l), 1);
    dessinerLignes(); verifier();
  };
  if (!existe) $('#rdvPlus', el).onclick = ajouterJour;
  if (!existe) $('#rdvSem', el).onchange = (e) => { pose = true; soins.sem = Number(e.target.value); soins.fin = ''; appliquerSoins(); majLignes(); verifier(); };
  if (!existe) $('#rdvFinSoins', el).onchange = (e) => {
    const v = e.target.value;
    if (v && v < '2000') return; // année en cours de frappe
    if (v && v < debutSoins()) { toast('La fin doit être après le premier rendez-vous.', 'err'); return majLignes(); }
    pose = true; soins.fin = v; if (!v) soins.sem = 1;
    appliquerSoins(); majLignes(); verifier();
  };
  const demanderMemeJour = (l) => ask({ title: 'Déjà un rendez-vous ce jour-là', message: `<ul class="ag-restants">${l.map((y) => `<li><b>${esc(capitaliser(D.dayShort(y.date)))}</b> : ${esc(y.heure)} avec ${esc(agNomPrat(y.praticienId))}</li>`).join('')}</ul>`, ok: 'Mettre quand même', cancel: 'Revenir' });
  const changerLigne = async (l, k, val, champ) => {
    pose = true;
    if (k === 'duree') { l.duree = Number(val); return verifier(); }
    if (k === 'heure' || k === 'prat') { l[k] = val; for (const d of l.dates) if ((place.get(d) || {}).lig) place.set(d, { heure: l.heure, prat: l.prat, lig: true }); return verifier(); }
    if (!val || val < '2000') return;
    // Une autre ligne a déjà une séance ces jours-là : avertissement, puis « Mettre quand même »
    const avant = l.date;
    if (val === avant) return;
    l.date = val;
    const n = semDe(l), ds = new Set(Array.from({ length: n }, (_, w) => D.addDays(val, 7 * w)));
    l.date = avant;
    const pris = datesChoisies().filter((y) => ds.has(jr(y)) && !l.dates.has(y));
    if (pris.length) {
      // Date tapée au clavier : question posée une fois le champ quitté
      if (champ && champ.dataset.tape) await new Promise((ok) => setTimeout(ok, 0)); // le focus n'est à jour qu'après l'évènement
      if (champ && champ.dataset.tape && champ === document.activeElement) { champ.onblur = () => { champ.onblur = null; delete champ.dataset.tape; changerLigne(l, 'date', champ.value, champ); }; return; }
      const x = lire();
      if (!await demanderMemeJour(pris.map((y) => avec(x, y)))) return majLignes();
      if (!lignes.includes(l)) return;
    }
    l.date = val; calRef = D.parse(val);
    if (soins.fin && val > soins.fin) soins.fin = '';
    appliquerSoins(l); dessinerJours(); majLignes(); verifier();
  };
  // Dates cochées, ou séances retirées (clés) : les lignes suivent
  const basculerDates = (ds, oui) => {
    pose = true;
    m.fen.sale = true;
    for (const d of ds) {
      if (!oui) { oublierDate(d); continue; }
      if (clesDu(d).length) continue;
      const l = ligneDuJour(D.parse(d).getDay()) || ajouterLigne(d);
      sel.add(d); l.dates.add(d); place.set(d, { heure: l.heure, prat: l.prat, lig: true });
    }
    for (const l of lignes) if (ds.some((d) => D.parse(jr(d)).getDay() === D.parse(l.date).getDay())) etendre(l);
    rangerLignes();
    dessinerLignes(); verifier();
  };
  // Créneaux trouvés par la recherche, ajoutés aux dates déjà choisies : une ligne par jour, les semaines à un autre horaire restent à part
  const poserCreneaux = async (trouves, c) => {
    const groupes = new Map(), pareil = (x) => clesDu(x.date).some((k) => { const o = place.get(k); return o.heure === x.heure && o.prat === x.prat; }), avant = pose ? sel.size : 0;
    let slots = pose ? trouves.filter((x) => !pareil(x)) : trouves;
    if (!slots.length) toast(trouves.length > 1 ? 'Ces créneaux sont déjà choisis.' : 'Ce créneau est déjà choisi.', 'ok');
    const memes = pose ? slots.filter((x) => clesDu(x.date).length) : [];
    if (memes.length) {
      const v = await choice({ title: 'Déjà un rendez-vous ce jour-là', message: `<ul class="ag-restants">${memes.map((x) => { const l = clesDu(x.date).map((k) => place.get(k)); return `<li><b>${esc(capitaliser(D.dayShort(x.date)))}</b> : ${l.map((o) => `${esc(o.heure)} (${esc(agNomPrat(o.prat))})`).join(', ')} → ${esc(x.heure)} (${esc(agNomPrat(x.prat))})</li>`; }).join('')}</ul>`,
        options: [['deux', 'Mettre quand même', true], ['neuf', 'Remplacer'], ['ancien', memes.length > 1 ? 'Garder les anciens' : 'Garder l’ancien'], ['', 'Revenir']] });
      if (!v || !el.isConnected) return;
      if (v === 'neuf') memes.forEach((x) => clesDu(x.date).forEach(oublierDate)); else if (v === 'ancien') slots = slots.filter((x) => !clesDu(x.date).length);
    }
    if (!pose) { sel.clear(); refuse.clear(); place.clear(); lignes.length = 0; }
    for (const x of slots) { const j = D.parse(x.date).getDay(); if (!groupes.has(j)) groupes.set(j, []); groupes.get(j).push(x); }
    for (const [j, g] of groupes) {
      g.sort((a, b) => a.date.localeCompare(b.date));
      const deja = lignes.find((l) => l.dates.size && D.parse(l.date).getDay() === j && !g.some((x) => [...l.dates].some((k) => jr(k) === x.date)));
      const nb = (x) => g.filter((y) => y.heure === x.heure && y.prat === x.prat).length, h = deja || g.reduce((a, b) => (nb(b) > nb(a) ? b : a));
      if (deja && deja.duree !== c.duree) toast(`Séances du ${JOURS[j]} : ${deja.duree} min.`, 'ok');
      const l = deja || { date: g[0].date, heure: h.heure, duree: c.duree, prat: h.prat, mats: c.materiels.length ? [...c.materiels] : null, sem: Math.floor(D.diffDays(g[0].date, g[g.length - 1].date) / 7) + 1, dates: new Set() };
      for (const x of g) { const k = cle(x.date); sel.add(k); l.dates.add(k); place.set(k, { heure: x.heure, prat: x.prat, ...(x.heure === h.heure && x.prat === h.prat ? { lig: true } : deja ? {} : { de: x.date }) }); }
      if (deja) etendre(l); else lignes.push(l);
    }
    rangerLignes(); calRef = D.parse((slots[0] || lg0()).date); m.fen.sale = true; pose = true;
    if (avant && slots.length) toast(`${slots.length} date${slots.length > 1 ? 's ajoutées' : ' ajoutée'} : ${sel.size} au total.`, 'ok');
    dessinerLignes(); choisirOption('dates');
    if ($('#rdvChaque', el).checked) majChaque(); else verifier();
    $('.body', el).scrollTop = 0;
  };
  // Rendez-vous pointés sur le planning : une ligne par horaire, les semaines qui se suivent ensemble
  const poserPris = (slots) => {
    lignes.length = 0; sel.clear(); refuse.clear(); place.clear(); pose = true;
    const vus = new Set();
    for (const s of [...slots].sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure))) {
      const id = s.date + s.heure + s.prat, duree = Number(s.duree) || dureeBase, mats = s.mats || s.sansAuto ? [...new Set([...matSiens, ...(s.mats || [])])] : null;
      if (vus.has(id)) continue;
      vus.add(id);
      let l = lignes.find((y) => y.heure === s.heure && y.prat === s.prat && y.duree === duree && JSON.stringify(y.mats) === JSON.stringify(mats) && D.addDays(y.date, 7 * y.sem) === s.date);
      if (l) l.sem++; else lignes.push(l = { date: s.date, heure: s.heure, duree, prat: s.prat, sem: 1, mats, fixe: true, dates: new Set() });
      const k = cle(s.date); sel.add(k); l.dates.add(k); place.set(k, { heure: s.heure, prat: s.prat, lig: true });
      if (s.non) refuse.add(k);
    }
    suivreSoins(); calRef = D.parse(lignes[0].date); m.fen.sale = true;
  };
  // Dates déjà choisies, comptées par la recherche dans les séances de la semaine (avec les semaines sautées : jour férié)
  const prisCher = () => (!pose ? [] : [...new Set([...datesChoisies().filter((d) => !refuse.has(d)).map(jr), ...lignes.flatMap((l) => Array.from({ length: l.sem }, (_, w) => D.addDays(l.date, 7 * w)).filter((d) => l.sem > 1 && D.holidayName(d)))])].sort());
  let prisVus = '';
  // Rappel des dates déjà choisies, en haut de la recherche
  const dessinerPris = () => {
    if (panneau && opt === 'cher') panneau.relancer(undefined, { pris: prisCher() });
    const b = $('#rdvPris', el), ds = pose ? datesChoisies() : [];
    b.hidden = !ds.length;
    b.innerHTML = ds.length ? `<span>Déjà choisi${ds.length > 1 ? 's' : ''} (${ds.length})</span><div class="chips">${ds.map((d) => { const o = place.get(d); return `<span class="chip"><i class="pl-dot" style="--c:${couleurTitulaire(o.prat)}"></i>${esc(capitaliser(D.dayShort(jr(d))))} à ${esc(o.heure)} · ${esc(nomCourt(P.get(o.prat)))}<button type="button" data-prisx="${d}" title="Retirer" aria-label="Retirer">×</button></span>`; }).join('')}</div>` : '';
    $$('[data-prisx]', b).forEach((x) => x.onclick = () => basculerDates([x.dataset.prisx], false));
  };
  const choisirOption = (o) => {
    opt = o;
    $$('[data-opt]', el).forEach((b) => { b.classList.toggle('on', b.dataset.opt === o); b.setAttribute('aria-pressed', b.dataset.opt === o); });
    $('#rdvOptDates', el).hidden = o !== 'dates'; $('#rdvOptCher', el).hidden = o !== 'cher';
    $('footer', el).hidden = $('[data-ok]', el).hidden = o === 'cher';
    if (o !== 'cher') return;
    dessinerPris();
    const l = lg0(), pris = prisCher(), sig = pris.join(), neuf = sig !== prisVus && pris.length ? { de: pris[0], semaines: Math.max(...lignes.map((y) => y.sem)) } : null;
    prisVus = sig;
    if (panneau) return panneau.relancer(patient ? patient.id : '', { pris, neuf, ...(lignes.length === 1 ? { duree: l.duree, ...(l.mats ? { materiels: l.mats } : {}) } : {}) });
    const c = crCriteres({ patientId: patient ? patient.id : '', praticienId: option === 'cher' ? r0 && r0.praticienId : l.prat, de: option === 'cher' ? r0 && r0.date : l.date, duree: l.duree, materiels: [...(l.mats || matSiens)], ...recherche });
    c.pris = pris;
    if (pris.length) c.semaines = neuf.semaines;
    panneau = crPanneau($('#rdvPan', el), c, { choisir: (slots) => poserCreneaux(slots, c) });
  };
  blocPatient();
  if (existe) dessinerPrevenu();
  $$('[data-opt]', el).forEach((b) => b.onclick = () => choisirOption(b.dataset.opt));
  if ($('[data-manuel]', el)) $('[data-manuel]', el).onclick = () => {
    const x = lire(), slots = pose ? datesChoisies().map((d) => { const y = avec(x, d); const l = ligneDe(d); return { date: jr(d), prat: y.praticienId, heure: y.heure, ...(y.duree !== lg0().duree ? { duree: y.duree } : {}), ...(l && l.mats ? { mats: [...l.mats] } : {}), ...(refuse.has(d) ? { non: true } : {}) }; }) : [];
    m.close();
    AGV.onglet = 'agenda';
    AGV.selection = { slots, patientId: patient ? patient.id : '', duree: lg0().duree, materiels: [...matSiens], motif: $('#rdvMotif', el).value.trim(), note: $('#rdvNote', el).value.trim(), vueAvant: AGV.vue };
    // La vue d'avant revient à la fin ; retour d'un « Voir les rdv pris » : là où l'on pointait
    AGV.vue = pris ? pris.vue : 'semaine';
    AGV.date = pris ? pris.date : slots.length ? slots[0].date : lg0().date;
    AGV.prat = pris ? pris.prat : lg0().prat;
    if (S.view === 'agenda') render(); else go('agenda');
  };
  $$('#rdvType [data-type]', el).forEach((b) => b.onclick = () => {
    type = b.dataset.type;
    $$('#rdvType [data-type]', el).forEach((x) => x.classList.toggle('on', x === b));
    $('#rdvBlocPatient', el).hidden = type === 'perso';
    $('#rdvBlocPerso', el).hidden = type !== 'perso';
    if (!existe) { $('#rdvOpts', el).hidden = type === 'perso'; if (type === 'perso') choisirOption('dates'); }
    if ($('#rdvChroCase', el)) $('#rdvChroCase', el).hidden = type === 'perso';
    if ($('#rdvCh', el)) $('#rdvCh', el).hidden = type === 'perso';
    if ($('#rdvChaque', el)) { $('#rdvChaque', el).checked = false; majChaque(); }
    majTitre();
    if (type === 'perso') setTimeout(() => $('#rdvLibelle', el).focus(), 20);
    verifier();
  });
  // Patient chronique : réglages de la chronique ; ou reporter ce rendez-vous chaque semaine
  if (chro) chroForm = chForm($('#rdvChro', el), { base: { ...chro }, c: chro, patient: () => patient, arretRdv: r.date >= D.today() && agActif(r) ? r : null });
  let chroForcer = false;
  const chaqueRdv = () => ({ ...chDepuisRdv({ ...lire(), patientId: patient ? patient.id : '', motif: $('#rdvMotif', el).value.trim(), note: $('#rdvNote', el).value.trim(), domicile: !!r.domicile }), fin: $('#rdvChroFin', el).value });
  // Conflits de la chronique : affichés dès que la case est cochée
  const verifChaque = () => {
    const box = $('#rdvChroInfo', el);
    if (!box || !$('#rdvChaque', el).checked) return;
    $('#rdvChroFin', el).min = lire().date;
    if (!patient) { box.innerHTML = '<p class="muted small">Choisissez le patient.</p>'; return; }
    const x0 = chaqueRdv(), l = existe ? [x0] : parJour().map((y) => ({ ...x0, praticienId: y.prat, heure: y.heure, jour: D.parse(y.date).getDay(), debut: y.date, duree: y.duree, materiels: matsLigne(y) }));
    box.innerHTML = l.map((x) => (l.length > 1 ? `<h4 class="ag-rg-t" style="margin-top:12px">${esc(capitaliser(JOURS[x.jour]))} à ${esc(x.heure)}</h4>` : '') + chConflitsHTML(x, chExaminer(x, { sans: new Set(existe ? [r.id] : []), forcer: chroForcer }), { forcer: chroForcer })).join('');
    $$('#chForcer', box).forEach((f) => { f.onchange = () => { chroForcer = f.checked; verifChaque(); }; });
    majChIci();
  };
  if ($('#rdvChroFin', el)) $('#rdvChroFin', el).onchange = verifChaque;
  // Le même réglage, sur le premier onglet : case, date de fin et conflits
  function majChIci() {
    const ici = $('#rdvChIci', el);
    if (!ici) return;
    const oui = $('#rdvChaque', el).checked, fin = $('#rdvChroFin', el), f = $('#rdvChFinIci', el), conf = oui && $('#rdvChroInfo .ch-conflits b', el);
    ici.checked = oui; f.value = fin.value; f.min = fin.min;
    $('#rdvChFinL', el).hidden = !oui; $('#rdvChSans', el).hidden = !!fin.value;
    $('#rdvChConf', el).hidden = !conf; $('#rdvChConf', el).textContent = conf ? conf.textContent + '…' : '';
  }
  if ($('#rdvChIci', el)) {
    $('#rdvChIci', el).onchange = (e) => { $('#rdvChaque', el).checked = e.target.checked; majChaque(); };
    $('#rdvChFinIci', el).onchange = (e) => { $('#rdvChroFin', el).value = e.target.value; verifChaque(); };
    $('#rdvChConf', el).onclick = () => montrer('chro');
  }
  if ($('#rdvChVoir', el)) $('#rdvChVoir', el).onclick = () => montrer('chro');
  const majChaque = () => { const oui = $('#rdvChaque', el).checked; $('#rdvChroBox', el).hidden = !oui; if (existe) { verifChaque(); $('#rdvSerieNon', el).hidden = !oui; } else { $('#rdvOptDates', el).classList.toggle('chaque', oui); if (oui) { soins.sem = 1; soins.fin = ''; lignes.forEach((l) => { l.sem = 1; genererLigne(l, true); }); } majLignes(); verifier(); } $('#rdvSerieBox', el).hidden = oui; $('[data-rgnb="chro"]', el).textContent = oui ? '✓' : ''; majChIci(); };
  if ($('#rdvChaque', el)) $('#rdvChaque', el).onchange = majChaque;

  // --- Alertes : créneau déjà pris, kiné absent, jour fermé
  // Créneau étiqueté (piscine, onde de choc…) : matériel coché tout seul, pour un nouveau rendez-vous comme pour un ancien,
  // et mis à jour si l'on change d'heure, de date ou de kiné. Décoché à la main : retenu (matLibre).
  let matChoisi = false;
  const matAvant = existe ? agMatsCreneau(r.praticienId, r.date, r.heure, r.duree) : [], matSiens = r.materiels || [];
  const autoMat = () => {
    if (!existe) return majMats();
    if (matChoisi) return;
    const x = { praticienId: $('#rdvPrat', el).value, date: $('#rdvDate', el).value, heure: $('#rdvHeure', el).value, duree: Number($('#rdvDuree', el).value) };
    const passe = existe && r.date < D.today() && ['praticienId', 'date', 'heure', 'duree'].every((k) => String(x[k]) === String(r[k]));
    const auto = type === 'perso' || passe ? [] : agMatsCreneau(x.praticienId, x.date, x.heure, x.duree).filter((id) => matSiens.includes(id) || !(r.matLibre && matAvant.includes(id)));
    const mis = type === 'perso' && !existe ? [] : [...(passe ? matSiens : matSiens.filter((id) => !matAvant.includes(id))), ...auto];
    $$('[data-mat]', el).forEach((c) => { c.checked = mis.includes(c.dataset.mat); });
    if ($('#rdvMatAuto', el)) $('#rdvMatAuto', el).textContent = auto.length ? 'd’après le créneau' : '';
  };
  const matLibre = (x) => type !== 'perso' && agMatsCreneau(x.praticienId, x.date, x.heure, x.duree).some((id) => !x.materiels.includes(id));
  $$('[data-mat]', el).forEach((c) => c.addEventListener('change', () => { matChoisi = true; if (c.checked) agMatDuree(el, 'data-mat', '#rdvDuree'); if ($('#rdvMatAuto', el)) $('#rdvMatAuto', el).textContent = ''; }));
  // Patient déjà pris le même jour : bandeau bien visible et petit son
  let memeJourVu = null;
  const memeJour = (x) => {
    const l = type === 'perso' || !patient || (!existe && !sel.size) ? [] : agMemeJour(patient.id, x.date, r.id), box = $('#rdvMemeJour', el), cle = l.map((y) => y.id).join();
    box.hidden = !l.length;
    const meme = l.some((y) => agChevauche(x, y));
    box.classList.toggle('rouge', meme);
    if (l.length) box.innerHTML = `${ico('bell', 26)}<div><b>${agNomLien(patient)} a déjà ${l.length > 1 ? l.length + ' rendez-vous' : 'un rendez-vous'} ${meme ? 'à la même heure' : 'ce jour-là'}</b><span>${esc(capitaliser(D.long(x.date)))} : ${esc(agTexteMemeJour(l))}</span></div>`;
    // Son : à la prise de rendez-vous ou au changement de patient ou de date, pas à la simple ouverture
    if (cle && cle !== memeJourVu && !(existe && memeJourVu === null)) { agSon(); box.classList.remove('neuf'); void box.offsetWidth; box.classList.add('neuf'); }
    memeJourVu = cle;
    if (!existe) { AGX.prisePat = type !== 'perso' && patient ? patient.id : ''; agMarquerPatient(); }
  };
  const lire = () => (!existe && !lignes.length ? { ...r, type: type === 'perso' ? 'perso' : '', praticienId: derniere.prat, date: derniere.date, heure: derniere.heure, duree: derniere.duree, materiels: matsLigne(derniere) } : { ...r, type: type === 'perso' ? 'perso' : '', praticienId: $('#rdvPrat', el).value, date: $('#rdvDate', el).value, heure: $('#rdvHeure', el).value, duree: Number($('#rdvDuree', el).value),
    materiels: existe ? $$('[data-mat]', el).filter((c) => c.checked).map((c) => c.dataset.mat) : matsLigne(lignes[0]) });
  const verifier = () => {
    if (!lire().date) return;
    autoMat(); agMajMat($('[data-rg-cat="rdv"]', el));
    const x = existe ? lire() : avec(lire(), cleDe(lg0())), msgs = [];
    memeJour(x);
    if (existe) trBandeau($('#rdvFin', el), actuel());
    const conf = agConflits(x);
    if (conf.length) msgs.push(`Créneau déjà pris : ${conf.map((c) => `${c.heure}–${agFin(c)} ${agLibelleRdv(c)}`).map(esc).join(', ')}`);
    const abs = agAbsence(x.praticienId, x.date);
    if (abs && !abs.remplace) msgs.push(`${esc(agNomPrat(x.praticienId))} : ${esc(abs.texte.toLowerCase())} ce jour-là.`);
    else if (abs) msgs.push(`<span class="muted">${esc(agNomPrat(x.praticienId))} est absent : ${esc(abs.texte.charAt(0).toLowerCase() + abs.texte.slice(1))}.</span>`);
    const f = D.holidayName(x.date);
    if (f) msgs.push(`Jour férié (${esc(f)}).`);
    else if (!agOuvert(x.date)) msgs.push('Le cabinet est fermé ce jour-là (week-end).');
    const a0 = agMin(x.heure), pl = agPlages(x.praticienId, x.date);
    if (agOuvert(x.date) && !agDansPlages(x.praticienId, x.date, a0, a0 + x.duree))
      msgs.push(pl.length ? `En dehors des horaires de ${esc(agNomPrat(x.praticienId))} ce jour-là (${pl.map(([a, b]) => agHm(a) + '–' + agHm(b)).join(', ')}).` : `${esc(agNomPrat(x.praticienId))} ne travaille pas ce jour-là.`);
    for (const c of agConflitsMateriel(x)) msgs.push(`Matériel déjà utilisé : <b>${esc(c.nom)}</b>${c.quantite > 1 ? ' (' + c.quantite + ' appareils)' : ''} — ${c.pris.map((y) => `${y.heure} ${agLibelleRdv(y)}`).map(esc).join(', ')}.`);
    // Plusieurs dates : les conflits sont comptés et détaillés dans la liste
    $('#rdvAlerte', el).innerHTML = msgs.length && (existe || sel.size === 1) ? `<div class="notice ${conf.length || (abs && !abs.remplace) || agConflitsMateriel(x).length ? 'alerte' : 'warn'}">${msgs.join('<br>')}</div>` : '';
    majSerie();
    verifChaque();
  };
  const joursSerie = () => $$('[data-j]', el).filter((c) => c.checked).map((c) => Number(c.dataset.j));
  const datesSerie = () => {
    const nb = Math.max(1, Math.min(100, Number(($('#rdvNb', el) || {}).value) || 1));
    const x = lire(), out0 = [];
    const js = joursSerie(), fin = $('#rdvJusque', el).value;
    if (!x.date || !js.length || (!fin && nb <= 1)) return [x.date];
    if (fin) {
      for (let d = x.date; d <= fin && out0.length < 100; d = D.addDays(d, 1)) if (js.includes(D.parse(d).getDay()) && !D.holidayName(d)) out0.push(d);
      return out0.length ? out0 : [x.date];
    }
    const out = [];
    for (let d = x.date, g = 0; out.length < nb && g < 1000; d = D.addDays(d, 1), g++) if (js.includes(D.parse(d).getDay()) && !D.holidayName(d)) out.push(d);
    return out;
  };
  // Dates choisies : pour un nouveau rendez-vous, toutes les dates (la 1re = champ Date) ; pour un existant, les copies en plus
  const sel = new Set();
  const refuse = new Set(); // dates en conflit à ne pas prendre (par défaut, un conflit est pris)
  const place = new Map(); // horaire et kiné propres à une date : { heure, prat, lig } ; lig : ceux de sa ligne (sinon, déplacée)
  const ligneDe = (d) => lignes.find((l) => l.dates.has(d));
  // Durée et matériel : ceux de la ligne ; matériel d'après le créneau de chaque date, tant qu'il n'a pas été choisi à la main
  const avec = (x, d) => { const o = place.get(d), l = ligneDe(d); return { ...x, date: jr(d), ...(o ? { heure: o.heure, praticienId: o.prat } : {}), ...(o && l ? { duree: l.duree, materiels: l.mats || matsAuto(jr(d), o.heure, o.prat, l.duree) } : {}) }; };
  let calRef = D.parse(r.date);
  // Autres séances de la saisie le même jour (sans celles refusées)
  const memeJourSaisie = (x0, k) => [...clesDu(jr(k)).filter((y) => y !== k && !refuse.has(y)).map((y) => ({ ...avec(x0, y), k: y })), ...(existe && jr(k) === x0.date ? [{ ...x0, k: '' }] : [])];
  const pbDate = (x0, k) => {
    const out = [], x = avec(x0, k), d = x.date, mh = patient ? agMemeHeure({ ...x, type: '', patientId: patient.id, date: d }) : [];
    if (mh.length) out.push(agTexteMemeHeure(mh));
    const ms = memeJourSaisie(x0, k).filter((y) => y.k < k && agChevauche(x, y)); // signalé sur une seule des deux
    if (ms.length) out.push('même heure qu’une autre séance (' + ms.map((y) => y.heure).join(', ') + ')');
    const c = agConflits({ ...x, date: d });
    if (c.length) out.push('créneau pris par ' + c.map((y) => `${agLibelleRdv(y)} (${y.heure})`).join(', '));
    const cm = agConflitsMateriel({ ...x, date: d });
    if (cm.length) out.push(cm.map((y) => y.nom + ' déjà utilisé').join(', '));
    const a = agAbsence(x.praticienId, d);
    if (a && !a.remplace) out.push(a.texte.toLowerCase());
    const fe = D.holidayName(d);
    if (fe) out.push('jour férié (' + fe + ')');
    else if (!agOuvert(d)) out.push('cabinet fermé');
    else if (x.heure && !agDansPlages(x.praticienId, d, agMin(x.heure), agMin(x.heure) + x.duree)) out.push('hors horaires du kiné');
    return out;
  };
  const datesChoisies = () => { const t = (k) => jr(k) + ((place.get(k) || {}).heure || ''); return [...sel].sort((a, b) => t(a).localeCompare(t(b)) || a.localeCompare(b)); };
  const caseJour = (iso, x, ptDates) => {
    const dt = D.parse(iso), dow = dt.getDay(), cls = ['cal-day'];
    if (dow === 0 || dow === 6) cls.push('we');
    if (iso === D.today()) cls.push('today');
    if (D.holidayName(iso)) cls.push('hol');
    if (!agOuvert(iso) || !agPlages(x.praticienId, iso).length) cls.push('ag-mc-off');
    if (iso < D.today()) cls.push('ag-mc-passe');
    if (ptDates.has(iso)) cls.push('ag-mc-pt');
    const cur = existe && iso === x.date;
    let pb = [];
    if (cur) cls.push('ag-mc-cur');
    const ks = clesDu(iso);
    if (!cur && ks.length) { const kp = ks.filter((k) => pbDate(x, k).length); pb = [...new Set(kp.flatMap((k) => pbDate(x, k)))]; cls.push('ag-mc-sel'); if (kp.length) cls.push(kp.every((k) => refuse.has(k)) ? 'ag-mc-conf' : 'ag-mc-acc'); }
    const titre = [ks.length > (cur ? 0 : 1) ? `${ks.length + (cur ? 1 : 0)} séances ce jour-là` : '', cur ? 'Ce rendez-vous' : '', D.holidayName(iso), ptDates.has(iso) ? 'Le patient a déjà un rendez-vous ce jour-là' : '', ...pb].filter(Boolean).join(' · ');
    return `<button type="button" class="${cls.join(' ')}" data-iso="${iso}" ${titre ? `title="${esc(titre)}"` : ''}>${dt.getDate()}</button>`;
  };
  const renderCal = () => {
    const box = $('#rdvCal', el);
    if (!box) return;
    const x = lire();
    const ptDates = new Set(patient ? agRdvPatient(patient.id).filter((y) => agActif(y) && y.id !== r.id).map((y) => y.date) : []);
    const mois = (y, mo) => {
      const off = (new Date(y, mo, 1).getDay() + 6) % 7, nbj = new Date(y, mo + 1, 0).getDate();
      let cells = '<span class="cal-empty"></span>'.repeat(off);
      for (let d = 1; d <= nbj; d++) cells += caseJour(D.iso(new Date(y, mo, d)), x, ptDates);
      return `<div class="cal-month"><div class="cal-title">${MOIS[mo]} ${y}</div><div class="cal-grid">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((j, k) => `<button type="button" class="cal-dow ag-mc-dow" data-dow="${(k + 1) % 7}" data-ym="${y}-${mo}" title="Cocher tous les ${JOURS[(k + 1) % 7]}s de ${MOIS[mo]}">${j}</button>`).join('')}${cells}</div></div>`;
    };
    const y = calRef.getFullYear(), mo = calRef.getMonth(), n = new Date(y, mo + 1, 1);
    box.innerHTML = `<div class="cal ag-mc">
        <div class="cal-nav"><button type="button" class="icon-btn" data-mcnav="-1" title="Mois précédent">‹</button><b class="small">${existe || lignes.length === 1 ? `${esc(x.heure || '')} · ${esc(agNomPrat(x.praticienId))}` : ''}</b><button type="button" class="icon-btn" data-mcnav="1" title="Mois suivant">›</button></div>
        <div class="cal-months">${mois(y, mo)}${mois(n.getFullYear(), n.getMonth())}</div>
        <div class="cal-legend"><span><i class="lg lg-sel"></i>Choisie</span><span><i class="lg ag-lg-acc"></i>Conflit, pris quand même</span><span><i class="lg ag-lg-conf"></i>Conflit, non pris</span><span><i class="lg ag-lg-pt"></i>Patient déjà pris</span>${existe ? '<span><i class="lg ag-lg-cur"></i>Ce rendez-vous</span>' : ''}</div></div>`;
    $$('[data-mcnav]', box).forEach((b) => b.onclick = () => { calRef = new Date(calRef.getFullYear(), calRef.getMonth() + Number(b.dataset.mcnav), 1); renderCal(); });
    // Clic sur la lettre d'un jour : coche tous ces jours du mois (ou les décoche s'ils l'étaient tous)
    $$('[data-dow]', box).forEach((b) => b.onclick = () => {
      const [y, mo] = b.dataset.ym.split('-').map(Number), dow = Number(b.dataset.dow), x = lire();
      const ds = [];
      for (let d = 1; d <= new Date(y, mo + 1, 0).getDate(); d++) {
        const iso = D.iso(new Date(y, mo, d));
        if (new Date(y, mo, d).getDay() === dow && iso >= D.today() && !(existe && iso === x.date)) ds.push(iso);
      }
      if (!ds.length) return toast('Plus aucun de ces jours à venir dans ce mois.', 'err');
      if (!existe) { const tous = ds.every((d) => clesDu(d).length), ks = ds.flatMap(clesDu); return basculerDates(tous ? ks : ds, !tous); }
      if (ds.every((d) => clesDu(d).length)) ds.flatMap(clesDu).forEach(oublierDate);
      else ds.forEach((d) => { if (!clesDu(d).length) sel.add(d); });
      verifier();
    });
    $$('.cal-day', box).forEach((b) => b.onclick = async () => {
      const iso = b.dataset.iso;
      if (existe && iso === lire().date) return;
      const ks = clesDu(iso);
      if (ks.length) { if (!existe) return basculerDates(ks, false); ks.forEach(oublierDate); }
      else {
        if (iso < D.today() && !await ask({ title: 'Date passée', message: `${esc(capitaliser(D.long(iso)))} est déjà passé.`, ok: 'Mettre quand même', cancel: 'Revenir' })) return;
        if (!existe) return basculerDates([iso], true);
        sel.add(iso);
      }
      verifier();
    });
  };
  const renderDates = () => {
    const box = $('#rdvDates', el);
    if (!box) return;
    const x = lire(), ds = datesChoisies(), kines = new Set(ds.map((d) => avec(x, d).praticienId)).size > 1, dureesD = new Set(ds.map((d) => avec(x, d).duree)).size > 1;
    let nConf = 0, nAcc = 0;
    box.innerHTML = ds.length ? `<div class="ag-mc-titre">${existe ? 'Rendez-vous en plus' : 'Dates choisies'} (${ds.length})</div>` + ds.map((d) => {
      const pb = pbDate(x, d);
      if (pb.length) { nConf++; if (!refuse.has(d)) nAcc++; }
      const y = avec(x, d);
      return `<div class="ag-mc-l ${pb.length ? (refuse.has(d) ? 'conf' : 'acc') : 'ok'}">
          <div class="ag-mc-d"><b>${esc(capitaliser(D.dayShort(jr(d))))}</b>${d.slice(0, 4) !== D.today().slice(0, 4) ? '/' + d.slice(0, 4) : ''} à ${esc(y.heure)}${kines || y.praticienId !== x.praticienId ? ' · ' + esc(nomCourt(P.get(y.praticienId))) : ''}${dureesD ? ` · ${y.duree} min` : ''}${existe ? '' : y.materiels.map((id) => agMateriel(id)).filter(Boolean).map((t) => ` <span class="ag-mat" style="--m:${agCouleurMat(t)}">${esc(t.nom)}</span>`).join('')}
            ${pb.length ? `<div class="small ag-mc-pb">${esc(pb.join(' ; '))}</div><label class="check small"><input type="checkbox" data-acc="${d}" ${refuse.has(d) ? '' : 'checked'}> <span>Prendre quand même</span></label>` : '<div class="small muted">libre</div>'}${(() => { const mj = [...(type === 'perso' || !patient ? [] : agMemeJour(patient.id, jr(d), r.id)), ...memeJourSaisie(x, d)]; return mj.length ? `<div class="small ag-mj-l ${mj.some((z) => agChevauche(y, z)) ? 'rouge' : ''}">⚠ déjà ce jour-là : ${esc(agTexteMemeJour(mj))}</div>` : ''; })()}</div>
          <button type="button" class="btn sm ${pb.length ? 'primary' : ''}" data-placer="${d}" title="Choisir un autre horaire sur le planning de cette semaine">${ico('calplus', 15)}Déplacer</button>
          <button type="button" class="icon-btn" data-rm="${d}" title="Retirer cette date">×</button></div>`;
    }).join('') : `<div class="muted small">${existe ? 'Cliquez sur des jours du calendrier pour copier ce rendez-vous à la même heure.' : 'Aucune date choisie.'}</div>`;
    const res = $('#rdvSerieRes', el);
    $(`[data-rgnb="${existe ? 'serie' : 'rdv'}"]`, el).textContent = ds.length > (existe ? 0 : 1) ? ds.length : '';
    if (!existe) { const n = ds.length - nConf + nAcc; $('[data-ok]', el).textContent = n > 1 ? `Enregistrer ${n} rendez-vous` : 'Enregistrer'; }
    if (res) res.innerHTML = ds.length > (existe ? 0 : 1) ? `— ${ds.length} date${ds.length > 1 ? 's' : ''}${nConf ? `, <b style="color:var(--danger)">${nConf} en conflit</b>${nConf - nAcc ? ` (${nConf - nAcc} non prise${nConf - nAcc > 1 ? 's' : ''})` : ''}` : ''}` : '';
    const av = $('#rdvSerieConf', el);
    av.hidden = !nConf || (!existe && ds.length < 2);
    if (!av.hidden) {
      const bl = ds.filter((d) => !refuse.has(d) && pbDate(x, d).length);
      av.innerHTML = `<div class="notice warn ag-bloques"><div>${bl.length ? `<b>${bl.length} date${bl.length > 1 ? 's' : ''} bloquée${bl.length > 1 ? 's' : ''}</b> sur ${ds.length}` : ''}${nConf > bl.length ? `${bl.length ? ' · ' : ''}${nConf - bl.length} non prise${nConf - bl.length > 1 ? 's' : ''}` : ''}${bl.length ? `<div class="chips">${bl.slice(0, 12).map((d) => `<button type="button" class="chip" data-bl="${d}" title="${esc(pbDate(x, d).join(' ; '))}">${esc(capitaliser(D.dayShort(jr(d))))} à ${esc(avec(x, d).heure)}</button>`).join('')}${bl.length > 12 ? `<span class="small">et ${bl.length - 12} autres</span>` : ''}</div>` : ''}</div>${bl.length ? `<button type="button" class="btn sm primary" data-blsuite>${bl.length > 1 ? 'Les déplacer une par une' : 'La déplacer'}</button>` : `<button type="button" class="btn sm" data-blvoir>Voir</button>`}</div>`;
      $$('[data-bl]', av).forEach((b) => b.onclick = () => placer(b.dataset.bl));
      if ($('[data-blsuite]', av)) $('[data-blsuite]', av).onclick = () => placerSuite(bl);
      if ($('[data-blvoir]', av)) $('[data-blvoir]', av).onclick = voirDates;
    }
    $$('[data-placer]', box).forEach((b) => b.onclick = () => placer(b.dataset.placer));
    $$('[data-acc]', box).forEach((c) => c.onchange = () => { if (c.checked) refuse.delete(c.dataset.acc); else refuse.add(c.dataset.acc); majDates(); });
    $$('[data-rm]', box).forEach((b) => b.onclick = () => { if (!existe) return basculerDates([b.dataset.rm], false); oublierDate(b.dataset.rm); verifier(); });
  };
  const voirDates = () => { if (existe) return montrer('serie'); montrer('rdv'); choisirOption('dates'); $('#rdvSerieBox', el).scrollIntoView({ block: 'start' }); };
  // Une séance de la série : planning de sa semaine, puis retour ici
  // Dates bloquées, l'une après l'autre : le planning passe tout seul à la suivante, puis la saisie revient
  const placerSuite = (l, i = 0) => {
    const x = lire(), pb = () => pbDate(x, l[i]);
    while (i < l.length && (!sel.has(l[i]) || refuse.has(l[i]) || !pb().length)) i++;
    if (i >= l.length) return voirDates();
    placer(l[i], { i, n: l.length, pb: pb().join(' ; '), suivre: () => placerSuite(l, i + 1), sans: () => { refuse.add(l[i]); majDates(); } });
  };
  const placer = (d, suite = null) => {
    const x = lire();
    agPlacerSurPlanning({ ...avec(x, d), id: '', patientId: patient ? patient.id : '' }, [...(existe ? [x] : []), ...datesChoisies().filter((y) => y !== d).map((y) => avec(x, y))], (c) => {
      const l = existe ? null : lignes.find((y) => y.dates.has(d));
      pose = true;
      if (l && l.dates.size === 1) { Object.assign(l, { date: c.date, heure: c.heure, prat: c.praticienId, sem: 1 }); genererLigne(l, true); trierLignes(); suivreSoins(); dessinerLignes(); }
      else if (l) {
        const o = place.get(d), de = o.lig ? jr(d) : o.de; // de : date d'origine dans la ligne
        oublierDate(d); const k = cle(c.date); l.dates.add(k); sel.add(k);
        place.set(k, { heure: c.heure, prat: c.praticienId, ...(de === c.date && c.heure === l.heure && c.praticienId === l.prat ? { lig: true } : de ? { de } : {}) });
        rangerLignes(); dessinerLignes();
      }
      else { oublierDate(d); const k = cle(c.date); sel.add(k); if (k !== c.date || c.heure !== x.heure || c.praticienId !== x.praticienId) place.set(k, { heure: c.heure, prat: c.praticienId }); }
      m.fen.sale = true;
      verifier();
    }, false, suite);
  };
  // Horaire d'une ligne : agenda du kiné à sa première date, puis retour ici ; un autre kiné peut y être choisi
  const placerLigne = (l) => {
    const x = lire(), k0 = [...l.dates].sort().find((y) => (place.get(y) || {}).lig) || cleDe(l), d = jr(k0);
    agPlacerSurPlanning({ ...avec(x, k0), date: d, heure: l.heure, praticienId: l.prat, id: '', patientId: type !== 'perso' && patient ? patient.id : '' }, datesChoisies().filter((y) => y !== k0).map((y) => ({ ...avec(x, y), sienne: l.dates.has(y) })), (c) => {
      pose = true;
      Object.assign(l, { heure: c.heure, prat: c.praticienId });
      if (c.date !== d) { l.date = c.date; calRef = D.parse(c.date); if (soins.fin && l.date > soins.fin) soins.fin = ''; appliquerSoins(l); trierLignes(); }
      for (const y of l.dates) if ((place.get(y) || {}).lig) place.set(y, { heure: l.heure, prat: l.prat, lig: true });
      for (const y of l.dates) if (jr(y) === c.date) refuse.delete(y);
      m.fen.sale = true;
      dessinerLignes(); verifier();
    }, true);
  };
  const majDates = () => { for (const d of [...place.keys()]) if (!sel.has(d)) place.delete(d); renderCal(); renderDates(); if (!existe) dessinerPris(); };
  const majSerie = majDates;
  const remplirSerie = () => {
    const ds = datesSerie(), x = lire();
    sel.clear(); refuse.clear(); place.clear();
    ds.filter((d) => !(existe && d === x.date)).forEach((d) => sel.add(d));
    majDates();
  };
  (existe ? ['#rdvPrat', '#rdvDate', '#rdvHeure', '#rdvDuree'] : []).forEach((sl) => $(sl, el).addEventListener('change', verifier));
  $$('[data-mat]', el).forEach((c) => c.addEventListener('change', verifier));
  if (existe) {
  const nbInp = $('#rdvNb', el), finInp = $('#rdvJusque', el), parSem = $('#rdvParSem', el);
  const enSerie = () => !!finInp.value || Number(nbInp.value) > 1;
  // La fin de série fixe le nombre de séances
  const serie = () => { if (finInp.value) nbInp.value = datesSerie().length; if (enSerie()) $('#rdvSerieBox', el).open = true; remplirSerie(); };
  $$('[data-j]', el).forEach((c) => c.onchange = () => { parSem.value = String(Math.max(1, Math.min(parSem.options.length, joursSerie().length))); if (enSerie()) serie(); });
  parSem.onchange = () => {
    // Jours répartis dans la semaine, à partir de celui du rendez-vous
    const n = Number(parSem.value), j0 = D.parse(lire().date).getDay(), ouverts = [1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j) || j === j0), l = [...ouverts.slice(ouverts.indexOf(j0)), ...ouverts.slice(0, ouverts.indexOf(j0))];
    const pris = n === 3 && l.length === 5 ? [l[0], l[2], l[4]] : Array.from({ length: n }, (_, i) => l[Math.round(i * l.length / n)]);
    $$('[data-j]', el).forEach((c) => { c.checked = pris.includes(Number(c.dataset.j)); });
    if (!finInp.value && (Number(nbInp.value) < n || n === 1)) nbInp.value = n;
    serie();
  };
  finInp.onchange = () => {
    if (finInp.value && finInp.value < lire().date) { finInp.value = ''; toast('La fin doit être après le premier rendez-vous.', 'err'); }
    if (!finInp.value) nbInp.value = 1;
    serie();
  };
  nbInp.oninput = () => { finInp.value = ''; if (Number(nbInp.value) > 1) $('#rdvSerieBox', el).open = true; remplirSerie(); };
  $('#rdvVider', el).onclick = () => { nbInp.value = 1; finInp.value = ''; sel.clear(); refuse.clear(); majDates(); };
  $('#rdvDate', el).addEventListener('change', () => {
    const nv = $('#rdvDate', el).value;
    if (!nv) return;
    // Jour de la série : celui de la date choisie, si aucun autre n'est coché
    const j = D.parse(nv).getDay();
    if (joursSerie().length <= 1) $$('[data-j]', el).forEach((c) => { c.checked = Number(c.dataset.j) === j; });
    calRef = D.parse(nv);
    finInp.min = nv;
    if (enSerie()) serie(); else majDates();
  }, true);
  } else { if (pris && pris.slots.length) poserPris(pris.slots); else if (pris) { derniere = { ...lignes[0], date: pris.date, dates: new Set() }; lignes.length = 0; calRef = D.parse(pris.date); pose = true; } else genererLigne(lignes[0], true); dessinerLignes(); }
  verifier();
  if (!existe) { $('#rdvOpts', el).hidden = type === 'perso'; choisirOption(type === 'perso' ? 'dates' : option); }
  if (onglet && $(`[data-rg="${onglet}"]`, el) && !$(`[data-rg="${onglet}"]`, el).hidden) montrer(onglet);

  const fini = () => { m.close(); if (S.view === 'agenda') render(); if (apres) apres(); };
  const btnCopier = $('[data-copier]', el);
  if (btnCopier) btnCopier.onclick = () => { ouvrirRdv({ patientId: r.patientId, type: r.type, libelle: r.libelle, praticienId: r.praticienId, date: D.addDays(r.date, 7), duree: r.duree, motif: r.motif, materiels: r.materiels }); };
  $$('[data-dep]', el).forEach((b) => b.onclick = () => { const c = actuel(); if (!c) return; if (b.dataset.dep === 'auto') ouvrirCreneauLibre({ deplacer: c }); else agDeplacerSurPlanning(c); });
  const btnAnn = $('[data-annuler]', el);
  if (btnAnn) btnAnn.onclick = async () => { if (await annulerRdv(r)) fini(); };
  const btnRet = $('[data-retablir]', el);
  if (btnRet) btnRet.onclick = async () => { const c = actuel(); if (!c) return; await agRetablir(c); if (agActif(actuel() || c)) fini(); };
  const btnSup = $('[data-suppr]', el);
  if (btnSup) {
    btnSup.onclick = async () => { if (await supprimerRdv(r)) fini(); };
    btnSup.title = 'Supprimer (touche Suppr)';
    // Touche Suppr : supprimer ce rendez-vous (avec confirmation), sauf en écrivant dans un champ ou dans la fiche et la liste du patient
    const suppr = (e) => {
      if (!el.isConnected) return document.removeEventListener('keydown', suppr);
      if (e.key !== 'Delete' || e.repeat || e.ctrlKey || e.altKey || e.shiftKey || e.defaultPrevented || ['fiche', 'liste'].includes(courant)) return;
      const h = fenHaut(), a = document.activeElement;
      if (!h || !(h.ov === el || h.ov.contains(el) || el.contains(h.ov)) || $('.menu-tel') || (a && a.matches('textarea, [contenteditable], input:not([type=checkbox], [type=radio], [type=color], [type=range])'))) return;
      e.preventDefault(); btnSup.click();
    };
    document.addEventListener('keydown', suppr);
  }

  // impr : une fois enregistrés, choix des rendez-vous à imprimer (jamais une date non enregistrée)
  const valider = async (impr) => {
    const avantIds = new Set(impr ? AG.rdv.map((y) => y.id) : []);
    const imprimer = (chros = []) => { if (impr) imprimerRdvChoix(agPatient(patient.id), agRdvPatient(patient.id).filter((y) => agActif(y) && (!avantIds.has(y.id) || (chros.includes(y.chroniqueId) && y.date >= D.today())))); };
    const x = lire();
    if (!x.date || !x.heure) return toast('Indiquez la date et l’heure.', 'err');
    if (!x.praticienId) return toast('Choisissez le kiné.', 'err');
    if (type === 'perso') { if (!$('#rdvLibelle', el).value.trim()) $('#rdvLibelle', el).value = 'Personnel'; }
    else if (!patient) {
      montrer('rdv'); return toast('Choisissez le patient (ou « + Nouveau patient » dans la liste).', 'err');
    }
    if (existe && !actuel()) { toast('Ce rendez-vous n’existe plus.', 'err'); return m.close(); }
    const ficheNv = type !== 'perso' && ficheModifiee() ? ptLire($('#rdvFiche', el)) : null;
    if (ficheNv && !ficheNv.nom) { montrer('fiche'); return toast('Indiquez le nom du patient.', 'err'); }
    // Contrôles : créneau déjà pris, kiné absent non remplacé
    const chaque = type !== 'perso' && !!$('#rdvChaque', el) && $('#rdvChaque', el).checked;
    const dates = existe ? [x.date] : datesChoisies();
    if (dates.length === 1 && place.has(dates[0])) Object.assign(x, avec(x, dates[0]));
    if (!dates.length || dates.some((d) => !d)) return toast('Choisissez au moins une date.', 'err');
    let garder = dates;
    const extra = existe && !chaque ? datesChoisies().filter((d) => d !== x.date) : [];
    // Conflits restants dans la série : les prendre quand même, ou pas
    const restants = [...(dates.length > 1 ? dates : []), ...extra].filter((d) => !refuse.has(d) && pbDate(x, d).length);
    if (restants.length) {
      const v = await choice({ title: `${restants.length} séance${restants.length > 1 ? 's' : ''} en conflit`, message: `<ul class="ag-restants">${restants.map((d) => `<li><b>${esc(capitaliser(D.dayShort(jr(d))))} à ${esc(avec(x, d).heure)}</b> : ${esc(pbDate(x, d).join(' ; '))}</li>`).join('')}</ul>`,
        options: [['tous', 'Prendre quand même', true], ['sans', 'Ne pas les prendre'], ['', 'Revenir']] });
      if (!v) return voirDates();
      if (v === 'sans') { restants.forEach((d) => refuse.add(d)); majDates(); }
    }
    if (dates.length === 1) {
      const jour = [jr(dates[0])];
      const prises = jour.filter((d) => agConflits({ ...x, date: d }).length || agConflitsMateriel({ ...x, date: d }).length);
      const absent = jour.filter((d) => { const a = agAbsence(x.praticienId, d); return a && !a.remplace; });
      const doubles = type === 'perso' || !patient || (existe && ['date', 'heure'].every((k) => x[k] === r[k]) && Number(x.duree) === Number(r.duree)) ? [] : agMemeHeure({ ...x, type: '', patientId: patient.id, date: jour[0] });
      if (doubles.length && !await ask({ title: 'Patient déjà pris à la même heure', message: `<div class="ag-meme-jour rouge" style="margin:0">${ico('bell', 26)}<div>${agNomLien(patient)}<span>${esc(capitaliser(D.long(jour[0])))} : ${esc(agTexteMemeJour(doubles))}</span></div></div>`, ok: 'Prendre quand même', cancel: 'Revenir', danger: true, focusCancel: true })) return;
      if (prises.length || absent.length) {
        const d = jour[0], c = agConflits({ ...x, date: d }), a = agAbsence(x.praticienId, d), cm = agConflitsMateriel({ ...x, date: d });
        const ligne = `<li>${esc(D.dayShort(d))} : ${c.length ? 'créneau pris par ' + esc(c.map((y) => agLibelleRdv(y)).join(', ')) : ''}${cm.length ? (c.length ? ' ; ' : '') + esc(cm.map((y) => y.nom + ' déjà utilisé').join(', ')) : ''}${c.length && a && !a.remplace ? ' ; ' : ''}${a && !a.remplace ? esc(a.texte.toLowerCase()) : ''}</li>`;
        const v = await choice({ title: 'À vérifier', message: `<ul style="margin:0;padding-left:18px">${ligne}</ul>`, options: [['tous', 'Prendre quand même', true], ['', 'Revenir']] });
        if (!v) return;
      }
    } else {
      garder = dates.filter((d) => !refuse.has(d) || !pbDate(x, d).length);
      if (!garder.length) return toast('Toutes les dates sont marquées « non prises ».', 'err');
    }
    const extraGarder = extra.filter((d) => !refuse.has(d) || !pbDate(x, d).length);
    const ailleurs = (d) => { const o = place.get(d); if (!o) return { date: jr(d) }; const y = avec(x, d); return { date: jr(d), heure: o.heure, praticienId: o.prat, ...(existe ? {} : { duree: y.duree, materiels: y.materiels, matLibre: matLibre(y) || undefined }) }; };
    const chroModif = !!chroForm && type !== 'perso' && chroForm.modifie(), rdvBouge = existe && (['date', 'heure', 'praticienId'].some((k) => x[k] !== r[k]) || Number(x.duree) !== Number(r.duree));
    // Rendez-vous répété : les autres semaines aussi ?
    const ids = rdvBouge && !chroModif && !chaque && type !== 'perso' && !statut && actuel() && patient.id === actuel().patientId ? await dsChoisir(actuel(), { date: x.date, heure: x.heure, praticienId: x.praticienId, duree: x.duree, materiels: x.materiels }) : [r.id];
    if (!ids) return;
    if (existe && !actuel()) { toast('Ce rendez-vous n’existe plus.', 'err'); return m.close(); }
    const now = agNow();
    let ancienHoraire = null, avSerie = null;
    if (ficheNv) { Object.assign(agPatient(patient.id), ptChanges(ficheNv, JSON.parse(ficheAvant)), { maj: now }); ficheAvant = JSON.stringify(ficheNv); }
    const champs = type === 'perso'
      ? { praticienId: x.praticienId, patientId: '', type: 'perso', libelle: $('#rdvLibelle', el).value.trim(), heure: x.heure, duree: x.duree, materiels: x.materiels, motif: '', note: $('#rdvNote', el).value.trim(), domicile: false }
      : { praticienId: x.praticienId, patientId: patient.id, type: '', libelle: '', heure: x.heure, duree: x.duree, materiels: x.materiels, motif: $('#rdvMotif', el).value.trim(), note: $('#rdvNote', el).value.trim(), domicile: !!r.domicile, ...(matLibre(x) ? { matLibre: true } : {}) };
    if (existe) {
      const cur = actuel(), avChro = chAvant();
      const avant = cur.date + cur.heure;
      ancienHoraire = [cur.date, cur.heure, cur.praticienId, cur.duree];
      delete cur.matLibre;
      Object.assign(cur, champs, { date: x.date, statut, modifiePar: agMoiNom(), maj: now });
      agRappelAZero(cur, avant);
      if (AI_CHAMPS.some((k) => k in cur) && aiOublier(cur)) toast('Le patient avait été averti de l’annulation : il est dans « À prévenir ».', 'alerte');
      if (chroModif) {
        const rdvModif = rdvBouge || champs.note !== (r.note || '') || champs.motif !== (r.motif || '');
        // Garde ce rendez-vous tel qu'il vient d'être modifié, à la place de celui recréé la même semaine
        const siens = { chroniqueId: cur.chroniqueId, chDate: cur.chDate };
        if (rdvModif) { delete cur.chroniqueId; delete cur.chDate; }
        agIndex();
        const res = chroForm.appliquer();
        if (rdvModif) {
          const g = res && res.c && AG.rdv.find((y) => y.chroniqueId === res.c.id && y.id !== cur.id && chLundi(y.chDate || y.date) === chLundi(cur.date));
          if (g) { cur.chroniqueId = res.c.id; cur.chDate = g.chDate; chRetirer(new Set([g.id])); } else if (chTrouver(siens.chroniqueId) && !(res && res.c)) Object.assign(cur, siens);
        }
        if (!res) { await agEnregistrer(); return; }
        await agEnregistrer();
        toast(chTexteFait(patient, res), 'ok', [['Annuler', () => chRestaurer(avChro, patient.id)]]);
        return fini();
      }
      if (extraGarder.length) {
        const serieId = cur.serieId || 'se' + uid();
        cur.serieId = serieId;
        for (const d of extraGarder) AG.rdv.push({ id: 'rv' + uid(), ...champs, ...ailleurs(d), statut: '', serieId, creePar: agMoiNom(), creeLe: now, maj: now });
      }
      if (ids.length > 1) avSerie = avChro;
    } else {
      const serieId = garder.length > 1 ? 'se' + uid() : undefined;
      for (const d of garder) AG.rdv.push({ id: 'rv' + uid(), ...champs, ...ailleurs(d), statut: '', ...(serieId ? { serieId } : {}), creePar: agMoiNom(), creeLe: now, maj: now });
    }
    if (chaque) {
      // Ce rendez-vous devient le premier d'un report chaque semaine
      agIndex();
      const av = chAvant(), tous = (existe ? [x.date] : garder).map((d) => chCreer({ ...chDepuisRdv({ ...champs, ...ailleurs(d) }), fin: $('#rdvChroFin', el).value }, chroForcer)), res = tous[0];
      await agEnregistrer();
      const ns = tous.flatMap((t) => Object.values(t.sautes)).filter((y) => !y.startsWith(CH_FERIE)).length;
      toast(`${agNomPatient(patient)} : ${tous.map((t) => chTexte(t.c)).join(' ; ')}${res.c.fin ? ', jusqu’au ' + D.fr(res.c.fin) : ''}.${ns ? ` ${ns} semaine${ns > 1 ? 's' : ''} à placer à la main (onglet Chroniques).` : ''}`, 'ok', [...(existe ? [] : agProposerEnvoi(patient)), ['Annuler le report', () => chRestaurer(av, patient.id)]], existe ? 0 : AG_DUREE_PRIS);
      if (!existe) AGV.date = jr(garder[0]);
      fini();
      return imprimer(tous.map((t) => t.c.id));
    }
    if (avSerie) {
      agIndex();
      const res = dsAppliquer(actuel(), ancienHoraire, ids, { date: x.date, heure: x.heure, praticienId: x.praticienId, duree: x.duree, materiels: x.materiels });
      await agEnregistrer();
      await dsFin(res, avSerie);
      return fini();
    }
    await agEnregistrer();
    const suite = ancienHoraire && actuel() ? await depSuite([[actuel(), ancienHoraire]]) : { texte: '', boutons: [] };
    toast((existe ? (extraGarder.length ? `Rendez-vous enregistré, et ${extraGarder.length} copie${extraGarder.length > 1 ? 's' : ''} à ${x.heure}.` : 'Rendez-vous enregistré.') : garder.length > 1 ? `${garder.length} rendez-vous pris (${D.range(jr(garder[0]), jr(garder[garder.length - 1]))}).` : `Rendez-vous pris : ${D.dayShort(jr(garder[0]))} à ${avec(x, garder[0]).heure}.`) + suite.texte, 'ok', [...(type !== 'perso' && (!existe || extraGarder.length) ? agProposerEnvoi(patient) : []), ...(suite.boutons || [])], type !== 'perso' && (!existe || extraGarder.length) ? AG_DUREE_PRIS : 0);
    if (!existe) AGV.date = jr(garder[0]);
    fini();
    imprimer();
  };
  $('[data-ok]', el).onclick = () => valider(false);
  if (!existe) $('[data-okimp]', el).onclick = () => valider(true);
}

// Rendez-vous pris : envoi de ses rendez-vous à venir proposé, jamais automatique
const AG_DUREE_PRIS = 15000;
const agProposerEnvoi = (p0) => { const p = p0 && agPatient(p0.id); return !p ? [] : [['Envoyer par SMS', () => ouvrirEnvoiRdv(agPatient(p.id), { canal: 'sms' })], ['Envoyer par e-mail', () => ouvrirEnvoiRdv(agPatient(p.id), { canal: 'mail' })]]; };
const RDV_SEM = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15, 20, 26, 30, 40, 52];
// « dupont marie » → nom DUPONT, prénom Marie ; un numéro → téléphone
function devinerNouveau(txt) {
  const t = String(txt || '').trim();
  if (/^[\d\s.+-]{6,}$/.test(t)) return { nom: '', prenom: '', tel: t };
  const mots = t.split(/\s+/).filter(Boolean);
  return { nom: (mots[0] || '').toUpperCase(), prenom: mots.slice(1).map(capitaliser).join(' '), tel: '' };
}

function premierLibreDuJour(pratId, date, duree) {
  const rg = agReglages();
  const auj = date === D.today(), n = new Date(), nowMin = n.getHours() * 60 + n.getMinutes();
  const [g0, g1] = agBornes();
  for (let m = g0; m + duree <= g1; m += rg.pas) {
    if (auj && m < nowMin) continue;
    if (!agDansPlages(pratId, date, m, m + duree)) continue;
    if (!agConflits({ id: '', praticienId: pratId, date, heure: agHm(m), duree }).length) return agHm(m);
  }
  return '';
}

// ====================================================================
// Patients : liste et fiche
// ====================================================================
function renderListePatients(box) {
  const q = AGV.recherche || '';
  const tous = q.trim() ? agChercher(q, Infinity).sort(agParNom) : [...AG.patients].sort(agParNom), max = AGV.patTous ? Infinity : 150, liste = tous.slice(0, max), suspects = new Map(hoSuspects().map((x) => [x.p.id, x.raisons.join(' ; ')]));
  box.innerHTML = `
    <div class="ag-nav ag-nav2"><div class="ag-nav-g">
      <button class="btn primary" data-np>${ICONS.plus.replace(/22/g, '16')} Nouveau patient</button>
      <button class="btn" data-doublons title="Chercher les patients en double et fusionner leurs fiches">${ico('people', 16)} Doublons</button>
      <button class="btn" data-import>Importer des données…</button>
      <span class="muted small">${q.trim() ? `${tous.length} sur ${AG.patients.length}` : `${tous.length} patient${tous.length > 1 ? 's' : ''}`}</span></div>
      ${agOngletsHTML()}
    </div>
    ${liste.length ? `<div class="table-wrap pt-liste"><table class="list"><thead><tr><th>Patient</th><th>Téléphone</th><th>E-mail</th><th>Kiné habituel</th><th>Prochain rendez-vous</th></tr></thead><tbody>
      ${liste.map((p) => { const pro = agProchain(p.id); return `<tr class="clic ${p.tel || p.tel2 || p.email ? '' : 'sans-contact'}" data-pat="${esc(p.id)}" ${p.tel || p.tel2 || p.email ? '' : 'title="Ni téléphone ni e-mail"'}><td><b>${esc(agNomPatient(p))}</b>${domDuPatient(p.id).some((x) => !x.termine) ? ' <span class="tag" title="Soins à domicile en cours">🏠 domicile</span>' : ''}${chDuPatient(p.id).length ? ' <span class="tag" title="Rendez-vous reportés chaque semaine">↻ chronique</span>' : ''}${suspects.has(p.id) ? ` <span class="tag ho-tag" title="Peut-être plusieurs patients : ${esc(suspects.get(p.id))}">homonymes ?</span>` : ''}</td><td>${agTelLien(p, p.tel || p.tel2)}</td><td class="pt-mail">${esc(p.email || '')}</td>
        <td>${p.kineId ? esc(agNomPrat(p.kineId)) : ''}</td><td>${pro ? esc(`${D.dayShort(pro.date)} ${pro.heure} · ${nomCourt(P.get(pro.praticienId))}`) : '<span class="inactif">inactif</span>'}</td></tr>`; }).join('')}
    </tbody></table></div>${tous.length > max ? `<button type="button" class="link-btn" data-pattous style="margin:10px 0">Afficher les ${tous.length - max} autres</button>` : ''}` : `<div class="empty-state">${AG.patients.length ? 'Aucun patient trouvé.' : 'Aucun patient pour l’instant. Ils sont créés au fil des rendez-vous, ou repris de votre ancien logiciel avec « Importer des données… ».'}</div>`}`;
  $('[data-np]', box).onclick = () => ouvrirPatient(null);
  if ($('[data-pattous]', box)) $('[data-pattous]', box).onclick = () => { AGV.patTous = true; renderListePatients(box); };
  $('[data-import]', box).onclick = () => ouvrirImportAgenda();
  $('[data-doublons]', box).onclick = () => ouvrirDoublons();
  fuPastille($('[data-doublons]', box));
  agLierOnglets(box);
  $$('[data-pat]', box).forEach((tr) => tr.onclick = () => ouvrirPatient(agPatient(tr.dataset.pat)));
}

// Coordonnées et notes d'un patient : mêmes champs dans sa fiche et dans celle du rendez-vous. notes : la liste (elle a son onglet dans la fiche)
const ptChampsHTML = (p, notes = true) => `
      <div class="grid3">
        <label class="field"><span>Civilité</span><select id="ptCiv"><option value=""></option>${['Mme', 'M.'].map((c) => `<option ${p.civilite === c ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
        <label class="field"><span>Nom</span><input type="text" id="ptNom" value="${esc(p.nom)}"></label>
        <label class="field"><span>Prénom</span><input type="text" id="ptPrenom" value="${esc(p.prenom)}"></label>
        <label class="field"><span>Date de naissance</span><input type="date" id="ptNaiss" value="${esc(p.naissance)}"></label>
        <label class="field"><span>Téléphone</span><input type="tel" id="ptTel" value="${esc(p.tel)}"></label>
        <label class="field"><span>Autre téléphone</span><input type="tel" id="ptTel2" value="${esc(p.tel2)}"></label>
        <label class="field"><span>E-mail</span><input type="email" id="ptMail" value="${esc(p.email)}"></label>
        <label class="field"><span>Kiné habituel</span><select id="ptKine"><option value="">—</option>${P.list('titulaire', { court: true }).map((t) => `<option value="${esc(t.id)}" ${t.id === p.kineId ? 'selected' : ''}>${esc(nomCourt(t))}</option>`).join('')}</select></label>
        <label class="field"><span>Adresse</span><input type="text" id="ptAdr" value="${esc(p.adresse)}"></label>
        ${p.id ? notes ? `<div class="field full"><span>Notes</span>${pnBlocHTML(p.id)}</div>` : '' : `<label class="field full"><span>Note</span><textarea id="ptNote" rows="2">${esc(p.note)}</textarea></label>`}
      </div>
      <label class="check" style="margin-top:6px"><input type="checkbox" id="ptSansRappel" ${p.sansRappel ? 'checked' : ''}> <span>Ne pas envoyer de rappels (SMS, e-mail) à ce patient</span></label>
      ${trChampsHTML(p)}`;
const ptLire = (el) => ({ civilite: $('#ptCiv', el).value, nom: $('#ptNom', el).value.trim(), prenom: $('#ptPrenom', el).value.trim(), naissance: $('#ptNaiss', el).value,
  tel: $('#ptTel', el).value.trim(), tel2: $('#ptTel2', el).value.trim(), email: $('#ptMail', el).value.trim(), kineId: $('#ptKine', el).value, adresse: $('#ptAdr', el).value.trim(), ...($('#ptNote', el) ? { note: $('#ptNote', el).value.trim() } : {}), sansRappel: $('#ptSansRappel', el).checked, traitement: trLire(el) });
function ptLier(el) { bindCaps($('#ptNom', el), 'nom'); bindCaps($('#ptPrenom', el), 'prenom'); trLier(el); $$('[data-pnotes]', el).forEach(pnDessiner); }

// apres(fiche) : reçoit la fiche enregistrée
function ouvrirPatient(p0, { apres, onglet = '', brouillon = null } = {}) {
  const existe = !!(p0 && p0.id);
  if (existe && fenReprendre('pt:' + p0.id, onglet || 'liste')) return;
  const p = { civilite: '', nom: '', prenom: '', naissance: '', tel: '', tel2: '', email: '', adresse: '', kineId: '', note: '', ...(p0 || {}), ...(brouillon || {}) };
  const rdv = existe ? agRdvPatient(p.id) : [];
  const auj = D.today();
  const avenir = rdv.filter((r) => agActif(r) && r.date >= auj);
  const doms = existe ? domDuPatient(p.id) : [];
  const fiche = ptChampsHTML(p, false);
  let courant = 'liste', montrer = null;
  const cats = [['nouveau', 'Nouveau rdv', 'calplus'], ['liste', 'Liste des rdv et Rappels', 'agenda', avenir.length], ['notes', 'Notes', 'crayon', pnListe(existe ? agPatient(p.id) : null).length], ['chro', 'Chronique / report auto', 'repeter', chDuPatient(p.id).length], ['dom', 'Soins à domicile', 'house', doms.length], ['fiche', 'Coordonnées', 'patient']];
  const m = modal({
    title: existe ? agNomPatient(p) : 'Nouveau patient',
    wide: existe ? 'xl' : true, saisie: true,
    nav: { cle: existe ? 'pt:' + p.id : '', nom: () => (existe ? agNomPatient(p) : 'Nouveau patient'), patient: () => p.id || '', vide: () => !existe, aller: (id) => { if (montrer) montrer(id); }, brouillon: true,
      lieu: existe ? (o) => { const x = agPatient(p.id); return x ? ouvrirPatient(x, { apres, onglet: o }) : false; } : null,
      signature: () => { if (!existe) return ''; const x = agPatient(p.id); return x ? JSON.stringify([x, agRdvPatient(p.id), chDuPatient(p.id), domDuPatient(p.id)]) : null; },
      rouvrir: () => { const b = m.fen.sale ? ptChanges(lire(), base) : null; ouvrirPatient(agPatient(p.id), { apres, onglet: courant, brouillon: b }); if (b) fenHaut().sale = true; } },
    body: `
      ${existe && hoSuspect(agPatient(p.id)) ? `<div class="notice warn ho-avis"><span><b>Peut-être plusieurs patients :</b> ${esc(hoSuspect(agPatient(p.id)).raisons.join(' ; '))}</span><button type="button" class="btn sm" data-hosuspect>Répartir…</button></div>` : ''}
      ${existe && (p.tel || p.tel2) ? `<div class="ag-fiche-tels">${[p.tel, p.tel2].filter(Boolean).map((t) => agTelLien(p, t)).join('')}</div>` : ''}
${existe ? agMenuHTML(cats, `
      <section data-rg-cat="liste" class="ag-fiche-rdv"><h4>Liste des rendez-vous et rappels</h4><div id="ptListe"></div></section>
      <section data-rg-cat="notes" class="ag-fiche-rdv"><h4>Notes</h4>${pnBlocHTML(p.id)}</section>
      <section data-rg-cat="chro" class="ag-fiche-rdv"><h4>Chronique / report auto</h4>
        <div id="ptChro">${chFicheHTML(p)}</div></section>
      <section data-rg-cat="dom" class="ag-fiche-rdv"><h4>Soins à domicile (${doms.length})</h4>
        ${doms.length ? `<div class="ag-doms">${doms.map((x) => `<button class="ag-dom" data-dom="${esc(x.id)}"><b>🏠 ${esc(x.motif || 'Soins à domicile')}</b><span class="muted small">${x.dateDebut ? 'début ' + esc(D.fr(x.dateDebut)) + ' · ' : ''}${domFreq(x)} j/sem. · ${x.termine ? 'terminés le ' + esc(D.fr(x.termine)) : domPris(x) < domFreq(x) ? '<b style="color:var(--danger)">à pourvoir</b>' : 'en cours'}</span></button>`).join('')}</div>` : '<p class="muted">Aucun soin à domicile.</p>'}
        <button type="button" class="btn sm" data-ndom style="margin-top:10px">+ Ajouter des soins à domicile</button></section>
      <section data-rg-cat="fiche"><h4 class="ag-rg-t">Coordonnées</h4>${fiche}${p.importe ? `<p class="muted small">Fiche importée (${esc(p.importe)}).</p>` : ''}</section>`, 'Fiche du patient') : fiche}`,
    footer: `${existe ? `<button class="btn danger" data-suppr title="Supprimer ce patient">Supprimer</button>${icoBtn('data-rdv', 'calplus', 'Nouveau rendez-vous')}${icoBtn('data-imprimer', 'imprimer', 'Imprimer ses rendez-vous')}${icoBtn('data-envoyer', 'sms', 'Envoyer ses prochains rendez-vous')}${icoBtn('data-fusion', 'people', 'Fusionner avec une autre fiche')}` : ''}<span style="flex:1"></span><button class="btn" data-c>Fermer</button><button class="btn primary" data-ok>Enregistrer</button>`,
  });
  const el = m.el;
  // Absences : part des rendez-vous passés, sans ceux annulés par le cabinet
  const statsHTML = (l) => {
    const passe = l.filter((r) => r.date < auj && r.type !== 'perso' && agAnnulePar(r) !== 'cabinet' && (agActif(r) || agAnnulePar(r))), tot = passe.length, nb = (f) => passe.filter(f).length;
    const c = (n, t, cl = '') => `<div class="${cl}"><b>${n}</b> <span>${tot ? Math.round(100 * n / tot) : 0} %</span><small>${t}</small></div>`;
    return `<div class="pt-stats" id="ptStats"><div><b>${tot}</b><small>rendez-vous passés</small></div>${c(nb((r) => r.statut === 'excuse'), 'absences excusées')}${c(nb((r) => r.statut === 'absent'), 'absences non excusées', nb((r) => r.statut === 'absent') ? 'mal' : '')}${c(nb((r) => !agActif(r)), 'annulés par le patient')}</div>`;
  };
  let listeRdv = null;
  if (existe) {
    listeRdv = lrMonter($('#ptListe', el), { patient: () => agPatient(p.id), stats: statsHTML, ouvrir: (r) => ouvrirRdv(r), avant: async () => { if (m.fen.sale) { if (!await enregistrer()) return false; m.fen.sale = false; } return true; } });
    montrer = agMenuLier(el, onglet || 'liste', (id) => { courant = id; });
    $('[data-rg="nouveau"]', el).onclick = () => nouveauRdv({ date: D.today() }, { option: 'cher' }); // une action, pas un onglet
  }
  ptLier(el);
  $$('[data-dom]', el).forEach((b) => b.onclick = () => { const x = S.data.domiciles.find((d) => d.id === b.dataset.dom); if (x) openDomicileEditor(x); });
  if ($('[data-ndom]', el)) $('[data-ndom]', el).onclick = () => openDomicileEditor(null, { patient: agNomPatient(p), telephone: p.tel || p.tel2 || '', adresse: p.adresse || '', patientId: p.id });
  if (!existe) setTimeout(() => $('#ptNom', el).focus(), 30);
  $('[data-c]', el).onclick = () => fenQuitter(m.fen);
  const lire = () => ptLire(el);
  let base = lire();
  for (const k of Object.keys(brouillon || {})) base[k] = (p0 || {})[k]; // saisie reprise : pas encore enregistrée
  if (existe) {
    $$('[data-chc]', el).forEach((b) => b.onclick = () => ouvrirChronique(chTrouver(b.dataset.chc)));
    $('[data-chplus]', el).onclick = () => ouvrirChronique(null, { patientId: p.id, praticienId: $('#ptKine', el).value || p.kineId || AGV.prat });
  }
  const enregistrer = async () => {
    const v = lire();
    if (!v.nom) { toast('Indiquez le nom du patient.', 'err'); return null; }
    const now = agNow();
    let fiche;
    if (existe) { fiche = agPatient(p.id); Object.assign(fiche, ptChanges(v, base), { maj: now }); base = v; } else { fiche = { id: 'pt' + uid(), ...v, note: '', creeLe: now, maj: now }; AG.patients.push(fiche); if (v.note) AG.notes.push({ id: 'np' + uid(), patientId: fiche.id, texte: v.note, par: agMoiNom(), cree: now, maj: now }); }
    await agEnregistrer();
    return fiche;
  };
  $('[data-ok]', el).onclick = async () => {
    // Nouveau patient : la fiche existe peut-être déjà
    const v = lire(), doublon = existe || !v.nom ? null : AG.patients.find((y) => norm(y.nom) === norm(v.nom) && norm(y.prenom) === norm(v.prenom) && (!v.naissance || !y.naissance || y.naissance === v.naissance));
    let f = null;
    if (doublon) {
      const q = await choice({ title: 'Patient déjà enregistré ?', message: `Il existe déjà <b>${esc(agNomPatient(doublon))}</b>${doublon.naissance ? ' (né le ' + esc(D.fr(doublon.naissance)) + ')' : ''}${doublon.tel ? ' — ' + esc(agTel(doublon.tel)) : ''}.`,
        options: [['ancien', 'Utiliser cette fiche', true], ['nouveau', 'Créer un autre patient'], ['', 'Revenir']] });
      if (!q) return;
      if (q === 'ancien') { m.close(); if (apres) apres(doublon); else ouvrirPatient(doublon); return; }
    }
    f = await enregistrer();
    if (!f) return;
    toast('Fiche du patient enregistrée.', 'ok');
    m.close();
    if (apres) apres(f); else if (S.view === 'agenda') render();
  };
  if ($('[data-hosuspect]', el)) $('[data-hosuspect]', el).onclick = async () => { if (m.fen.sale && !await enregistrer()) return; m.fen.sale = false; m.close(); const x = agPatient(p.id); if (x) hoRepartir(x); };
  const bImp = $('[data-imprimer]', el);
  if (bImp) bImp.onclick = () => listeRdv.imprimer();
  if ($('[data-fusion]', el)) $('[data-fusion]', el).onclick = async () => { if (m.fen.sale && !await enregistrer()) return; m.fen.sale = false; m.close(); ouvrirDoublons('choisir', agPatient(p.id)); };
  const bEnv = $('[data-envoyer]', el);
  if (bEnv) bEnv.onclick = () => listeRdv.envoyer('');
  const bRdv = $('[data-rdv]', el);
  const nouveauRdv = async (x = {}, o = {}) => { if (m.fen.sale) { if (!await enregistrer()) return; m.fen.sale = false; } ouvrirRdv({ patientId: p.id, praticienId: $('#ptKine', el).value || '', ...x }, o); };
  if (bRdv) bRdv.onclick = () => nouveauRdv();
  const bSup = $('[data-suppr]', el);
  if (bSup) bSup.onclick = async () => {
    if (!await ask({ title: 'Supprimer ce patient ?', message: `<b>${esc(agNomPatient(p))}</b> et ses ${rdv.length} rendez-vous (passés, à venir et annulés) seront supprimés définitivement, sur tous les PC.`, ok: 'Supprimer', danger: true })) return;
    const now = agNow();
    AG.patients = AG.patients.filter((x) => x.id !== p.id); AG.supprimes[p.id] = now;
    const ids = new Set(rdv.map((r) => r.id));
    AG.rdv = AG.rdv.filter((r) => !ids.has(r.id)); ids.forEach((id) => { AG.supprimes[id] = now; });
    AG.chroniques.filter((c) => c.patientId === p.id).forEach((c) => chOublier(c, now));
    pnOublier(p.id, now);
    await agEnregistrer();
    toast('Patient supprimé.', 'ok');
    m.close();
    if (S.view === 'agenda') render();
  };
}

// ====================================================================
// Réglages de l'agenda (communs aux PC du cabinet)
// ====================================================================
// Horaires saisis librement : « 8h-12h 14h-19h30 », « 08:00-12:00, 14:00-19:00 »… → [['08:00','12:00'], …] (null si illisible)
function agLirePlages(txt) {
  const t = String(txt || '').trim();
  if (!t) return [];
  const heure = (s) => { const m = /^(\d{1,2})(?:[h:.](\d{2})?)?$/i.exec(s.trim()); if (!m) return null; const h = Number(m[1]), mi = Number(m[2] || 0); return h <= 24 && mi < 60 ? agHm(h * 60 + mi) : null; };
  const out = [];
  const net = t.replace(/\s*(?:-|–|\sà\s|\sa\s)\s*/gi, '-');
  for (const morceau of net.split(/[,;/\s]+/).filter(Boolean)) {
    const [a, b, plus] = morceau.split('-');
    if (plus !== undefined) return null;
    const x = heure(a || ''), y = heure(b || '');
    if (!x || !y || agMin(y) <= agMin(x)) return null;
    out.push([x, y]);
  }
  return out.sort((p, q) => agMin(p[0]) - agMin(q[0]));
}
const agTextePlages = (l) => (l || []).map(([a, b]) => `${a.replace(/^0/, '').replace(':00', 'h').replace(':', 'h')}–${b.replace(/^0/, '').replace(':00', 'h').replace(':', 'h')}`).join(', ');

// Horaires d'un jour en trois plages : matin, début et fin d'après-midi. Les horaires déjà saisis sont répartis tels quels ;
// null : ils n'entrent pas dans trois plages (gardés tels quels)
const AG_TROIS = [['Matin', 480, 750], ['Début AM', 780, 990], ['Fin AM', 990, 1200]], AG_COUPES = [0, 780, 990, 1440];
function agTroisPlages(l) {
  const out = AG_TROIS.map(([, a, b]) => ({ on: false, a, b }));
  for (const [a0, b0] of l) {
    // Coupée à 13 h et 16 h 30 ; un reste de moins d'une heure reste avec la plage voisine
    const m = [0, 1, 2].map((i) => [i, Math.max(a0, AG_COUPES[i]), Math.min(b0, AG_COUPES[i + 1])]).filter(([, a, b]) => b > a);
    while (m.length > 1 && m.some(([, a, b]) => b - a < 60)) {
      const k = m.findIndex(([, a, b]) => b - a < 60), v = k ? k - 1 : 1;
      m[v] = [m[v][0], Math.min(m[v][1], m[k][1]), Math.max(m[v][2], m[k][2])]; m.splice(k, 1);
    }
    for (const [i, a, b] of m) { if (out[i].on) return null; out[i] = { on: true, a, b }; }
  }
  return out;
}
const RG_CATS = [['cabinet', 'Cabinet', 'house'], ['kines', 'Horaires des kinés', 'people'], ['materiel', 'Matériel', 'gear'], ['affichage', 'Affichage', 'ecran'], ['messages', 'Messages aux patients', 'crayon'], ['rappels', 'Envoi des rappels', 'sms'], ['ical', 'Calendriers partagés', 'calendar'], ['import', 'Import de données', 'transfert']];
function ouvrirReglagesAgenda(cat = 'cabinet') {
  const rg = agReglages();
  const titus = P.list('titulaire', { court: true });
  const JOURS7 = [1, 2, 3, 4, 5, 6, 0];
  let materiels = rg.materiels.map((x) => ({ ...x, ...(x.seances ? { seances: x.seances.map((s) => ({ ...s })) } : {}) }));
  const m = modal({
    title: 'Réglages de l’agenda',
    wide: 'xl', saisie: true, lieu: (o) => ouvrirReglagesAgenda(o || cat),
    body: `<div class="pm-grille rg-grille"><nav class="pm-nav" aria-label="Réglages">${RG_CATS.map(([id, t, ic]) => `<button type="button" data-rg="${id}"><span class="pm-ico">${ICONS[ic]}</span><b>${t}</b></button>`).join('')}</nav><div>
      <section data-rg-cat="cabinet"><h4 class="ag-rg-t">Cabinet</h4>
      <div class="grid3">
        <label class="field" style="grid-column:span 2"><span>Horaires d’ouverture <span class="muted small">(une ou plusieurs périodes, ex. 8h-13h 16h30-20h)</span></span><input type="text" id="rgHoraires" value="${esc(agTextePlages(agPlagesCabinet()))}" placeholder="8h-13h 16h30-20h"></label>
        <label class="field"><span>Durée habituelle d’un rendez-vous</span><select id="rgDuree">${AG_DUREES.map((d) => `<option value="${d}" ${d === rg.duree ? 'selected' : ''}>${d} minutes</option>`).join('')}</select></label>
      </div>
      <div class="field" style="margin-top:10px"><span>Jours d’ouverture</span>
        <div class="ag-jours">${JOURS7.map((j) => `<label><input type="checkbox" data-jo="${j}" ${rg.jours.includes(j) ? 'checked' : ''}> ${capitaliser(JOURS[j])}</label>`).join('')}</div></div>
      <label class="field" style="margin-top:10px;max-width:260px"><span>Prise de rendez-vous</span><select id="rgPas">${[5, 10, 15, 20, 30].map((p) => `<option value="${p}" ${p === rg.pas ? 'selected' : ''}>par ${p === 15 ? '¼ d’heure' : p === 30 ? '½ heure' : p + ' minutes'}</option>`).join('')}</select></label>

      </section><section data-rg-cat="kines"><h4 class="ag-rg-t">Horaires de travail des kinés</h4>
      <p class="hint" style="margin-top:-4px">Sans horaires propres, le kiné travaille aux heures d’ouverture du cabinet.</p>
      ${titus.length ? '<div class="chips" id="rgKines"></div><div id="rgHor"></div>' : '<span class="muted small">Aucun titulaire dans l’annuaire.</span>'}

      </section><section data-rg-cat="materiel"><h4 class="ag-rg-t">Matériel</h4>
      <p class="hint" style="margin-top:-4px">Appareils à réserver avec un rendez-vous (onde de choc, pressothérapie…). Un appareil déjà pris sur le créneau est signalé. <b>La couleur</b> est celle des rendez-vous avec ce matériel dans le planning ; la couleur du kiné reste en bande sur le côté. <b>En groupe</b> (piscine, balnéo…) : le nombre indique les places ; plusieurs patients au même horaire avec le même kiné ne sont pas en conflit tant qu’il reste des places.</p>
      <div id="rgMat"></div>
      <button class="btn sm" data-addmat style="margin-top:6px">+ Ajouter du matériel</button>

      </section><section data-rg-cat="affichage"><h4 class="ag-rg-t">Affichage</h4>
        <div id="rgCouls"></div>
        <label class="pm-ligne pm-coche"><b>Motif de consultation</b><input type="checkbox" id="rgMotif" ${rg.motif ? 'checked' : ''}></label>
        <p class="hint">Décoché : le motif n’est plus demandé ni affiché ; ceux déjà saisis sont conservés.</p>
        <label class="pm-ligne pm-coche"><b>Proposer de remplir les plannings les plus disponibles en premier</b><input type="checkbox" id="rgRempli" ${rg.remplissage !== false ? 'checked' : ''}></label>
        <p class="hint">Dans « Trouver un créneau », à début des soins et disponibilité égaux. Décoché : ordre alphabétique.</p>
      </section><section data-rg-cat="messages"><h4 class="ag-rg-t">Messages aux patients</h4><div id="rgMsgs"></div><div id="rgNet"></div>
      </section><section data-rg-cat="ical"><h4 class="ag-rg-t">Calendriers partagés (Mon Rendez-vous Kiné, iCal)</h4><div id="rgIcal"></div>
      </section><section data-rg-cat="import"><h4 class="ag-rg-t">Patients et rendez-vous de l’ancien logiciel</h4><button class="btn" data-import>Importer des données…</button></section></div></div>`,
    footer: '<button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Enregistrer</button>',
  });
  const el = m.el;
  const montrer = (id) => {
    $$('[data-rg-cat]', el).forEach((x) => { x.hidden = x.dataset.rgCat !== id; });
    $$('[data-rg]', el).forEach((b) => { const on = b.dataset.rg === id; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    fenOnglet(el, id, montrer);
  };
  $$('[data-rg]', el).forEach((b) => b.onclick = () => montrer(b.dataset.rg));
  const msgs = msMonter($('#rgMsgs', el));
  nsMonter($('#rgNet', el));
  const ical = icMonter($('#rgIcal', el), () => enregistrer());
  montrer(cat);
  // Horaires des kinés : un kiné à la fois, trois plages par jour réglables au quart d'heure
  const jourOuvert = (j) => $(`[data-jo="${j}"]`, el).checked, hTxt = (m) => agHm(m).replace(/^0/, '');
  const versJour = (l) => { const n = (l || []).map(([a, b]) => [agMin(a), agMin(b)]), t = agTroisPlages(n); return t ? { p: t } : { libre: n }; };
  const deJour = (d) => agUnir(d.libre || d.p.filter((x) => x.on).map((x) => [x.a, x.b])).map(([a, b]) => [agHm(a), agHm(b)]);
  const hor = Object.fromEntries(titus.map((t) => [t.id, { affiche: !rg.masques.includes(t.id), jours: rg.horaires[t.id] ? Object.fromEntries(JOURS7.map((j) => [j, versJour(rg.horaires[t.id][j])])) : null }]));
  let kine = (titus.find((t) => t.id === AGV.prat) || titus[0] || {}).id;
  const dessinerHor = () => {
    if (!titus.length) return;
    const h = hor[kine], box = $('#rgHor', el);
    $('#rgKines', el).innerHTML = titus.map((t) => `<button type="button" class="chip ${t.id === kine ? 'on' : ''}" data-hk="${esc(t.id)}"><i class="pl-dot" style="--c:${couleurTitulaire(t.id)}"></i>${esc(nomCourt(t))}</button>`).join('');
    const pas = (j, i, k, v, on) => `<span class="hr-pas"><button type="button" data-pas="${j}:${i}:${k}:-15" ${on ? '' : 'disabled'} aria-label="15 minutes plus tôt">−</button><b>${hTxt(v)}</b><button type="button" data-pas="${j}:${i}:${k}:15" ${on ? '' : 'disabled'} aria-label="15 minutes plus tard">+</button></span>`;
    const ligne = (j) => {
      const d = h.jours[j];
      return `<tr data-hj="${j}"><th>${capitaliser(JOURS[j])}</th>${d.libre ? `<td colspan="3">${esc(agTextePlages(deJour(d)))} <button type="button" class="btn sm" data-trois="${j}">Passer aux 3 plages</button></td>`
        : d.p.map((x, i) => `<td class="${x.on ? 'on' : ''}"><label class="hr-pl"><input type="checkbox" data-hon="${j}:${i}" ${x.on ? 'checked' : ''} aria-label="${AG_TROIS[i][0]}"></label>${pas(j, i, 'a', x.a, x.on)}<i>–</i>${pas(j, i, 'b', x.b, x.on)}</td>`).join('')}
        <td>${icoBtn(`data-recopie="${j}"`, 'copie', 'Recopier sur les autres jours', 'sm')}</td></tr>`;
    };
    box.innerHTML = `<div class="row hr-opt"><label class="check"><input type="checkbox" data-propre ${h.jours ? 'checked' : ''}> <span>Horaires propres</span></label><label class="check"><input type="checkbox" data-aff ${h.affiche ? 'checked' : ''}> <span>Affiché dans l’agenda</span></label></div>`
      + (!h.jours ? `<p class="muted">Horaires du cabinet : ${esc($('#rgHoraires', el).value)}</p>`
        : `<div class="table-wrap"><table class="list hr-table"><thead><tr><th></th>${AG_TROIS.map(([n]) => `<th>${n}</th>`).join('')}<th></th></tr></thead><tbody>${JOURS7.filter(jourOuvert).map(ligne).join('')}</tbody></table></div>`);
    $$('[data-hk]', el).forEach((b) => b.onclick = () => { kine = b.dataset.hk; dessinerHor(); });
    $('[data-aff]', box).onchange = (e) => { h.affiche = e.target.checked; };
    // Première activation : horaires du cabinet proposés sur les jours d'ouverture
    $('[data-propre]', box).onchange = (e) => { const cab = agLirePlages($('#rgHoraires', el).value) || []; h.jours = e.target.checked ? Object.fromEntries(JOURS7.map((j) => [j, versJour(jourOuvert(j) ? cab : [])])) : null; dessinerHor(); };
    $$('[data-hon]', box).forEach((c) => c.onchange = () => { const [j, i] = c.dataset.hon.split(':'); h.jours[j].p[i].on = c.checked; dessinerHor(); const n = $(`[data-hon="${j}:${i}"]`, box); if (n) n.focus(); });
    $$('[data-pas]', box).forEach((b) => b.onclick = () => {
      const [j, i, k, d] = b.dataset.pas.split(':'), x = h.jours[j].p[i], v = x[k] + Number(d);
      if (v < 0 || v > 1425 || (k === 'a' ? v >= x.b : v <= x.a)) return;
      x[k] = v;
      dessinerHor();
      const n = $(`[data-pas="${b.dataset.pas}"]`, box);
      if (n) { n.focus(); fenClic = n; }
    });
    $$('[data-trois]', box).forEach((b) => b.onclick = () => { const l = h.jours[b.dataset.trois].libre; m.fen.sale = true; h.jours[b.dataset.trois] = { p: AG_TROIS.map(([, a, z]) => ({ on: l.some(([x, y]) => x < z && a < y), a, b: z })) }; dessinerHor(); });
    $$('[data-recopie]', box).forEach((b) => b.onclick = () => { m.fen.sale = true; const src = JSON.stringify(h.jours[b.dataset.recopie]); JOURS7.filter(jourOuvert).forEach((j) => { h.jours[j] = JSON.parse(src); }); dessinerHor(); toast(`Horaires du ${JOURS[b.dataset.recopie]} recopiés sur les autres jours.`, 'ok'); });
  };
  dessinerHor();
  $$('[data-jo]', el).forEach((c) => c.onchange = dessinerHor);
  $('#rgHoraires', el).addEventListener('change', dessinerHor);
  // Couleurs du planning : un nuancier par couleur, avec un aperçu ; '' = couleur de l'ambiance
  const COULS = [['Ouvert', 'Créneau ouvert', agCleFond('Ouvert'), agFondParDefaut('Ouvert')], ['Ferme', 'Créneau fermé', agCleFond('Ferme'), agFondParDefaut('Ferme')], ['Rdv', 'Rendez-vous sans matériel', 'couleurRdv', agRdvParDefaut()]];
  const couls = Object.fromEntries(['couleurOuvert', 'couleurFerme', 'couleurOuvertSombre', 'couleurFermeSombre', 'couleurRdv'].map((k) => [k, agCouleurLue(k)]));
  const dessinerCoul = () => {
    const vue = Object.fromEntries(COULS.map(([q, , k, d]) => [q, couls[k] || d]));
    const box = $('#rgCouls', el), actif = box.contains(document.activeElement) ? document.activeElement.dataset.nu : '';
    const rond = (q, k, c, val, titre) => { const on = couls[k] === val; return `<button type="button" class="coul${on ? ' sel' : ''}" style="--c:${c};color:${agEncreRdv(c)}" data-nu="${q}:${val}" title="${titre}" aria-label="${titre}" aria-pressed="${on}">${on ? '✓' : val ? '' : '↺'}</button>`; };
    box.innerHTML = `<div class="ag-ap" aria-hidden="true" style="background:${vue.Ouvert}"><i style="background:${vue.Ferme}"></i><span style="background:${vue.Rdv};color:${agEncreRdv(vue.Rdv)}"><small>09:00</small> <b>PATIENT</b></span></div>`
      + COULS.map(([q, nom, k, d]) => { const l = agNuancier(q).filter((c) => c !== d), perso = couls[k] && !l.includes(couls[k]);
        return `<div class="ag-nu" role="group" aria-label="${nom}"><b>${nom}</b><div class="coul-choix">${rond(q, k, d, '', 'Couleur de l’ambiance')}${l.map((c) => rond(q, k, c, c, c)).join('')}${perso ? rond(q, k, couls[k], couls[k], couls[k]) : ''}<label class="coul-perso" title="Autre couleur"><input type="color" id="rgCoul${q}" value="${vue[q]}" aria-label="${nom} : autre couleur"><span>Autre…</span></label></div></div>`; }).join('');
    $$('[data-nu]', box).forEach((b) => b.onclick = () => { const [q, c] = b.dataset.nu.split(':'); couls[COULS.find((x) => x[0] === q)[2]] = c; m.fen.sale = true; dessinerCoul(); });
    COULS.forEach(([q, , k]) => { $('#rgCoul' + q, box).onchange = (e) => { couls[k] = e.target.value.toLowerCase(); m.fen.sale = true; dessinerCoul(); }; });
    if (actif) { const b = $$('[data-nu]', box).find((x) => x.dataset.nu === actif); if (b) b.focus(); }
  };
  dessinerCoul();
  const matOuverts = new Set(); // créneaux dépliés ; tous repliés à l'ouverture
  const dessinerMat = () => {
    const box = $('#rgMat', el);
    box.innerHTML = materiels.length ? materiels.map((x, i) => `<div class="row ag-mat-ligne">
        <input type="color" data-mc="${i}" value="${esc(agCouleurMat(x, i))}" title="Couleur des rendez-vous avec ce matériel" aria-label="Couleur">
        <input type="text" data-mn="${i}" value="${esc(x.nom)}" placeholder="Nom (ex. Onde de choc)" style="flex:1;max-width:320px">
        <label class="small">${x.groupe ? 'Places' : 'Nombre d’appareils'} <input type="number" data-mq="${i}" min="1" max="50" value="${Number(x.quantite) || 1}" style="width:70px"></label>
        <label class="small">Durée <select data-mt="${i}" style="width:auto">${[...new Set([...AG_DUREES, agDureeMat(x)])].sort((a, b) => a - b).map((d) => `<option value="${d}" ${d === agDureeMat(x) ? 'selected' : ''}>${d} min</option>`).join('')}</select></label>
        <label class="small" title="Plusieurs patients en même temps"><input type="checkbox" data-mg="${i}" ${x.groupe ? 'checked' : ''}> en groupe</label>
        <label class="small" title="Affiché directement dans la prise de rendez-vous, sans passer par « Choisir le matériel »"><input type="checkbox" data-mf="${i}" ${x.favori ? 'checked' : ''}> favori</label>
        <button class="btn sm danger" data-md="${i}">Retirer</button></div>
        ${(x.seances || []).length || x.groupe ? `<details class="ag-seances" data-so="${esc(x.id)}" ${matOuverts.has(x.id) ? 'open' : ''}><summary>Créneaux réservés chaque semaine <span class="muted">${(x.seances || []).length || 'aucun'}</span></summary>
          ${(x.seances || []).map((se, j) => `<div class="row" style="gap:8px;align-items:center;flex-wrap:wrap;margin-top:4px">
            <select data-sp="${i}:${j}" style="width:auto"><option value="">Tous les kinés</option>${titus.map((t) => `<option value="${esc(t.id)}" ${se.prat === t.id ? 'selected' : ''}>${esc(nomCourt(t))}</option>`).join('')}</select>
            <span class="ag-jours">${JOURS7.map((d) => `<label><input type="checkbox" data-sj="${i}:${j}:${d}" ${(se.jours || []).includes(d) ? 'checked' : ''}> ${['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'][d]}</label>`).join('')}</span>
            <input type="text" data-sh="${i}:${j}" value="${esc(se.horaires || '')}" placeholder="11h-12h" style="width:140px">
            ${x.groupe ? `<label class="small">Places <input type="number" data-sl="${i}:${j}" min="1" max="50" value="${agPlacesMat(x, se)}" style="width:60px"></label>` : ''}
            <button class="icon-btn" data-sx="${i}:${j}" title="Retirer la séance">×</button></div>`).join('')}
          <button class="btn sm" data-sa="${i}" style="margin-top:4px">+ Séance</button></details>` : ''}`).join('') : '<div class="muted small">Aucun matériel.</div>';
    const ij = (v) => v.split(':').map(Number);
    $$('[data-so]', box).forEach((d) => d.addEventListener('toggle', () => { if (!d.isConnected) return; if (d.open) matOuverts.add(d.dataset.so); else matOuverts.delete(d.dataset.so); }));
    $$('[data-sp]', box).forEach((c) => c.onchange = () => { const [i, j] = ij(c.dataset.sp); materiels[i].seances[j].prat = c.value; });
    $$('[data-sh]', box).forEach((c) => c.oninput = () => { const [i, j] = ij(c.dataset.sh); materiels[i].seances[j].horaires = c.value; });
    $$('[data-sl]', box).forEach((c) => c.oninput = () => { const [i, j] = ij(c.dataset.sl), n = Number(c.value); if (n >= 1 && n !== agPlacesMat(materiels[i])) materiels[i].seances[j].places = Math.min(50, Math.round(n)); else delete materiels[i].seances[j].places; });
    $$('[data-sj]', box).forEach((c) => c.onchange = () => { const [i, j, d] = ij(c.dataset.sj); const se = materiels[i].seances[j]; se.jours = (se.jours || []).filter((x) => x !== d); if (c.checked) se.jours.push(d); });
    $$('[data-sx]', box).forEach((b) => b.onclick = () => { const [i, j] = ij(b.dataset.sx); materiels[i].seances.splice(j, 1); dessinerMat(); });
    $$('[data-sa]', box).forEach((b) => b.onclick = () => { const i = Number(b.dataset.sa); (materiels[i].seances = materiels[i].seances || []).push({ prat: '', jours: [], horaires: '' }); dessinerMat(); });
    $$('[data-mn]', box).forEach((i) => i.oninput = () => { materiels[Number(i.dataset.mn)].nom = i.value; });
    $$('[data-mc]', box).forEach((i) => i.oninput = () => { materiels[Number(i.dataset.mc)].couleur = i.value; });
    $$('[data-mq]', box).forEach((i) => i.oninput = () => { materiels[Number(i.dataset.mq)].quantite = Math.max(1, Number(i.value) || 1); $$(`[data-sl^="${i.dataset.mq}:"]`, box).forEach((c) => { const [a, j] = ij(c.dataset.sl); c.value = agPlacesMat(materiels[a], materiels[a].seances[j]); }); });
    $$('[data-mt]', box).forEach((s) => s.onchange = () => { materiels[Number(s.dataset.mt)].duree = Number(s.value); });
    $$('[data-md]', box).forEach((b) => b.onclick = () => { materiels.splice(Number(b.dataset.md), 1); dessinerMat(); });
    $$('[data-mf]', box).forEach((c) => c.onchange = () => { materiels[Number(c.dataset.mf)].favori = c.checked; });
    $$('[data-mg]', box).forEach((c) => c.onchange = () => { const x = materiels[Number(c.dataset.mg)]; x.groupe = c.checked; if (c.checked && (Number(x.quantite) || 1) === 1) { x.quantite = AG_PLACES_GROUPE; x.places5 = true; } else if (!c.checked && x.places5 && Number(x.quantite) === AG_PLACES_GROUPE) { x.quantite = 1; delete x.places5; } dessinerMat(); });
  };
  dessinerMat();
  $('[data-addmat]', el).onclick = () => { materiels.push({ id: 'mt' + uid(), nom: '', quantite: 1 }); dessinerMat(); const l = $$('[data-mn]', el); l[l.length - 1].focus(); };
  $('[data-c]', el).onclick = () => fenQuitter(m.fen);
  $('[data-import]', el).onclick = async () => { if (await enregistrer()) ouvrirImportAgenda(); };
  // « Envoi des rappels » : sa fenêtre s'ouvre directement
  $('[data-rg="rappels"]', el).onclick = async () => { if (await enregistrer()) ouvrirRappels('reglages'); };
  $('[data-ok]', el).onclick = async () => { if (await enregistrer()) toast('Réglages de l’agenda enregistrés.', 'ok'); };
  const lireRg = (plages, jours) => {
    const debut = plages[0][0], fin = plages[plages.length - 1][1];
    const horaires = {};
    for (const [id, h] of Object.entries(hor)) {
      if (h.jours) horaires[id] = Object.fromEntries(jours.map((j) => [j, deJour(h.jours[j])]).filter(([, l]) => l.length));
    }
    const mats = materiels.map((x, i) => ({ id: x.id, nom: String(x.nom || '').trim(), quantite: Math.max(1, Number(x.quantite) || 1), duree: agDureeMat(x), couleur: agCouleurMat(x, i), ...(x.favori ? { favori: true } : {}), ...(x.groupe ? { groupe: true } : {}), ...(x.groupe || (x.seances || []).length ? { seances: (x.seances || []).filter((se) => (se.jours || []).length && agLirePlages(se.horaires || '')).map((se) => ({ prat: se.prat || '', jours: [...se.jours].sort(), horaires: agTextePlages(agLirePlages(se.horaires)), ...(x.groupe && Number(se.places) && Number(se.places) !== agPlacesMat(x) ? { places: Number(se.places) } : {}) })) } : {}) })).filter((x) => x.nom);
    return { ical: ical.lire(), plages, debut, fin, pas: Number($('#rgPas', el).value), duree: Number($('#rgDuree', el).value), jours, horaires, materiels: mats, ...couls, motif: $('#rgMotif', el).checked, remplissage: $('#rgRempli', el).checked,
      masques: Object.keys(hor).filter((id) => !hor[id].affiche) };
  };
  // État à l'ouverture : à l'enregistrement, ce qui n'a pas été touché ici garde la valeur reçue entre-temps de l'autre PC
  const depart = (() => { const p = agLirePlages($('#rgHoraires', el).value) || []; return p.length ? lireRg(p.sort((x, y) => agMin(x[0]) - agMin(y[0])), $$('[data-jo]', el).filter((c) => c.checked).map((c) => Number(c.dataset.jo))) : {}; })();
  const enregistrer = async () => {
    const plages = agLirePlages($('#rgHoraires', el).value);
    if (!plages || !plages.length) { montrer('cabinet'); $('#rgHoraires', el).focus(); toast('Horaires d’ouverture illisibles : écrivez par exemple 8h-13h 16h30-20h.', 'err'); return false; }
    plages.sort((x, y) => agMin(x[0]) - agMin(y[0]));
    const jours = $$('[data-jo]', el).filter((c) => c.checked).map((c) => Number(c.dataset.jo));
    if (!jours.length) { montrer('cabinet'); toast('Cochez au moins un jour d’ouverture.', 'err'); return false; }
    const cur = S.data.settings.agenda || {}, t = (x) => syncTexte(x === undefined ? null : x), lu = lireRg(plages, jours);
    for (const k of Object.keys(lu)) if (k !== 'horaires' && k in cur && t(lu[k]) === t(depart[k])) lu[k] = cur[k];
    for (const id of new Set([...Object.keys(cur.horaires || {}), ...Object.keys(lu.horaires)])) {
      if (t(lu.horaires[id]) !== t((depart.horaires || {})[id])) continue;
      if ((cur.horaires || {})[id]) lu.horaires[id] = cur.horaires[id]; else delete lu.horaires[id];
    }
    const liensAvant = JSON.stringify(icReglages().liens);
    S.data.settings.agenda = { ...cur, ...lu };
    { const l = msgs.lire(); if (Object.keys(l).length) S.data.settings.rappels = { ...rpReglages(), ...l }; }
    await persist();
    if (JSON.stringify(icReglages().liens) !== liensAvant) icSync().catch(() => {});
    m.close();
    agPeindre();
    if (S.view === 'agenda') render();
    return true;
  };
}

// ====================================================================
// Appli mobile : requêtes du téléphone (consultation et modification)
// ====================================================================
// « DUPONT M. », « DUPONT J.-P. »
const agNomInitiale = (p) => (fuInitiale(p) ? agNomPatient(p) : '') || [(p.nom || '').toUpperCase(), (p.prenom || '').trim().split(/[\s-]+/).filter(Boolean).map((x) => x.charAt(0).toUpperCase() + '.').join('-')].filter(Boolean).join(' ') || '—';
function agRdvMobile(r) {
  const p = agPatient(r.patientId);
  return { id: r.id, type: r.type || '', libelle: r.libelle || '', materiels: (r.materiels || []).map(agMateriel).filter(Boolean).map((x) => x.nom),
    heure: r.heure, fin: agFin(r), duree: Number(r.duree) || 0, date: r.date, praticienId: r.praticienId, statut: r.statut || '', motif: r.motif || '', note: r.note || '', domicile: !!r.domicile,
    statutTexte: r.statut ? agStatutTexte(r) + agMotifAnnul(r) : '', prevenu: (aiEtatRdv(r) || {}).texte || '', serie: !!r.serieId || !!r.chroniqueId, creePar: agQui(r.creePar), patient: p ? { id: p.id, nom: agNomPatient(p), court: agNomInitiale(p), famille: (p.nom || '').toUpperCase(), tel: p.tel || '', tel2: p.tel2 || '', naissance: p.naissance ? D.fr(p.naissance) : '', age: agAge(p.naissance), note: p.note || '' } : null };
}
function agPatientMobile(p) {
  const pro = agProchain(p.id);
  return { id: p.id, nom: agNomPatient(p), tel: p.tel || '', naissance: p.naissance ? D.fr(p.naissance) : '', prochain: pro ? `${D.dayShort(pro.date)} ${pro.heure}` : '', inactif: !pro, domicile: domDuPatient(p.id).some((x) => !x.termine) };
}

// Champs changés depuis l'ouverture : les autres gardent ce que le téléphone ou l'autre PC a pu modifier entre-temps
const ptChanges = (v, avant) => Object.fromEntries(Object.entries(v).filter(([k, x]) => JSON.stringify(x) !== JSON.stringify(avant[k])));
// Fiche modifiée sur le téléphone : il n'envoie que les champs changés
const PT_MOBILE = ['civilite', 'nom', 'prenom', 'naissance', 'tel', 'tel2', 'email', 'adresse', 'kineId'];
const agFicheMobile = (p) => ({ ...Object.fromEntries(PT_MOBILE.map((k) => [k, String(p[k] || '').trim()])), sansRappel: !!p.sansRappel });
async function agModifierPatientMobile(d, qui) {
  const p = agPatient(d.id), c = d.champs || {}, v = {};
  if (!p) throw new Error('Patient introuvable (supprimé ?).');
  for (const k of PT_MOBILE) if (typeof c[k] === 'string') v[k] = c[k].replace(/\s+/g, ' ').trim().slice(0, 300);
  if ('nom' in v && !(v.nom = CAP.nom(v.nom))) throw new Error('Indiquez le nom du patient.');
  if ('prenom' in v) v.prenom = CAP.prenom(v.prenom);
  if (v.naissance && (!/^\d{4}-\d{2}-\d{2}$/.test(v.naissance) || v.naissance > D.today())) throw new Error('Date de naissance invalide.');
  if (v.civilite && !['Mme', 'M.'].includes(v.civilite)) throw new Error('Civilité invalide.');
  if (v.kineId && !P.get(v.kineId)) throw new Error('Kiné inconnu.');
  if (typeof c.sansRappel === 'boolean') v.sansRappel = c.sansRappel;
  if (!Object.keys(v).length) return { ok: true };
  Object.assign(p, v, { maj: agNow() });
  await agEnregistrer();
  toast(`📱 ${qui} : fiche modifiée — ${agNomPatient(p)}.`, 'ok');
  if (S.view === 'agenda' && !document.querySelector('.overlay:not([hidden])')) render();
  return { ok: true };
}

// Nouveau patient saisi sur le téléphone
function agNouveauPatientMobile(np, kineId, qui) {
  if (!String(np.nom || '').trim()) throw new Error('Indiquez le nom du nouveau patient.');
  const now = agNow(), p = { id: 'pt' + uid(), civilite: '', nom: CAP.nom ? CAP.nom(String(np.nom).trim()) : String(np.nom).trim().toUpperCase(), prenom: CAP.prenom ? CAP.prenom(String(np.prenom || '').trim()) : String(np.prenom || '').trim(),
    tel: String(np.tel || '').trim(), naissance: /^\d{4}-\d{2}-\d{2}$/.test(np.naissance || '') ? np.naissance : '', kineId, creeLe: now, maj: now, creePar: qui };
  AG.patients.push(p);
  return p;
}

async function agendaMobile(d) {
  if (!AG) throw new Error('Agenda pas encore chargé sur le PC : réessayez dans un instant.');
  const rg = agReglages();
  const qui = telQui(d);
  const praticiens = agPraticiens().map((t) => ({ id: t.id, nom: nomCourt(t), court: nomCourt(t), complet: agNomPratLong(t.id), couleur: couleurTitulaire(t.id) }));
  switch (d.action) {
    case 'jour': {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(d.date || '') ? d.date : D.today();
      const pratId = praticiens.some((t) => t.id === d.praticienId) ? d.praticienId : (praticiens[0] || {}).id || '';
      const rdv = agRdvDuJour(date, pratId);
      // Créneaux libres de la journée (entre les rendez-vous), pour en prendre un d'un geste
      const libres = [];
      if (agOuvert(date) && pratId) {
        for (const [x, y] of agPlages(pratId, date)) {
          let t = x;
          for (const r of rdv) { const a = agMin(r.heure), b = a + (Number(r.duree) || 0); if (b <= t || a >= y) continue; if (a - t >= rg.pas) libres.push({ debut: agHm(t), fin: agHm(a) }); t = Math.max(t, b); }
          if (y - t >= rg.pas) libres.push({ debut: agHm(t), fin: agHm(y) });
        }
      }
      // Plusieurs patients à la fois : horaires déjà pris où il reste des places
      if (agOuvert(date) && pratId) for (const z of agMultiples(pratId, date)) for (let t = z.a; t + rg.duree <= z.b; t += rg.duree) {
        const n = rdv.filter((r) => agMin(r.heure) < t + rg.duree && t < agMin(r.heure) + (Number(r.duree) || 0)).length;
        if (n && !agConflits({ id: '', praticienId: pratId, date, heure: agHm(t), duree: rg.duree }).length) libres.push({ debut: agHm(t), fin: agHm(t + rg.duree), places: z.places - n });
      }
      const abs = pratId ? agAbsence(pratId, date) : null;
      const nk = pratId ? agNotes(date, pratId) : [], nc = agNotes(date, '');
      return { rev: jmRev(), date, titre: capitaliser(D.long(date)), ferie: D.holidayName(date) || '', ouvert: agOuvert(date), praticienId: pratId, praticiens, absence: abs,
        noteKine: nk.map((n) => n.texte).join(' · '), noteCabinet: nc.map((n) => n.texte).join(' · '), notesKine: nk.map((n) => ({ id: n.id, texte: n.texte, par: agQui(n.par) })), notesCabinet: nc.map((n) => ({ id: n.id, texte: n.texte, par: agQui(n.par) })), plages: pratId ? agPlages(pratId, date).map(([a, b]) => agHm(a) + '–' + agHm(b)) : [],
        reglages: { debut: rg.debut, fin: rg.fin, pas: rg.pas, duree: rg.duree, durees: AG_DUREES, motif: rg.motif }, rdv: rdv.map(agRdvMobile), annules: agAnnulesDuJour(date, pratId).map(agRdvMobile), libres, today: D.today() };
    }
    case 'patients': {
      const q = String(d.q || '').trim();
      const l = q ? (d.liste ? agChercher(q, 200).sort(agParNom) : agChercher(q, 40)) : [...AG.patients].sort(agParNom).slice(0, 3000);
      return { patients: l.map(agPatientMobile), total: AG.patients.length };
    }
    case 'patient': {
      const p = agPatient(d.id);
      if (!p) throw new Error('Patient introuvable (supprimé ?).');
      const auj = D.today();
      const rdv = agRdvPatient(p.id).filter((x) => agActif(x) && x.type !== 'perso' && x.date >= auj).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure)).slice(0, 40)
        .map((x) => ({ id: x.id, quand: `${capitaliser(D.dayShort(x.date))} ${x.heure}`, kine: nomCourt(P.get(x.praticienId)), couleur: couleurTitulaire(x.praticienId), motif: x.motif || '', statut: x.statut || '' }));
      const domiciles = domDuPatient(p.id).map((x) => ({ id: x.id, motif: x.motif || '', debut: x.dateDebut ? D.fr(x.dateDebut) : '', frequence: domFreq(x), termine: x.termine ? D.fr(x.termine) : '', aPourvoir: !x.termine && domPris(x) < domFreq(x), adresse: adresseComplete(x) }));
      return { patient: { ...agPatientMobile(p), tel2: p.tel2 || '', email: p.email || '', adresse: p.adresse || '', note: p.note || '', notes: pnMobile(p), age: agAge(p.naissance), kine: p.kineId ? agNomPrat(p.kineId) : '' },
        fiche: agFicheMobile(p), kines: P.list('titulaire', { court: true }).map((t) => ({ id: t.id, nom: nomCourt(t) })), rdv, domiciles, sms: { tels: [p.tel, p.tel2].map(rpMobileNum).filter(Boolean), nbRdv: rpListeRdv(p).length } };
    }
    case 'rdv': {
      const r = AG.rdv.find((x) => x.id === d.id);
      if (!r) throw new Error('Rendez-vous introuvable (supprimé ?).');
      const pro = agRdvPatient(r.patientId).filter((x) => agActif(x) && x.date >= D.today() && x.id !== r.id).slice(0, 5).map((x) => `${capitaliser(D.dayShort(x.date))} ${x.heure} · ${nomCourt(P.get(x.praticienId))}`);
      return { rdv: agRdvMobile(r), prochains: pro, praticiens, reglages: { debut: rg.debut, fin: rg.fin, pas: rg.pas, duree: rg.duree, durees: AG_DUREES, motif: rg.motif } };
    }
    case 'enregistrer': {
      const x = d.rdv || {};
      if (!/^\d{4}-\d{2}-\d{2}$/.test(x.date || '') || !/^\d{1,2}:\d{2}$/.test(x.heure || '')) throw new Error('Date ou heure invalide.');
      if (!P.get(x.praticienId)) throw new Error('Kiné inconnu.');
      const duree = Math.max(5, Math.min(480, Number(x.duree) || rg.duree));
      const heure = agHm(agMin(x.heure));
      const cur = x.id ? AG.rdv.find((y) => y.id === x.id) : null;
      if (x.id && !cur) throw new Error('Rendez-vous introuvable (supprimé sur le PC ?).');
      const perso = x.type === 'perso';
      let patient = agPatient(x.patientId);
      if (!perso && !patient && !d.patient) throw new Error('Choisissez le patient.');
      const matsRdv = perso ? [] : cur ? agMatsDeplace(cur, { praticienId: x.praticienId, date: x.date, heure, duree }) : agMatsCreneau(x.praticienId, x.date, heure, duree); // créneau étiqueté : matériel affecté
      if (!d.force) {
        const conf = agConflits({ id: x.id || '', type: perso ? 'perso' : '', praticienId: x.praticienId, date: x.date, heure, duree, materiels: matsRdv });
        const mj = perso || !patient ? [] : agMemeJour(patient.id, x.date, x.id || '');
        const abs = agAbsence(x.praticienId, x.date);
        const msgs = [];
        if (conf.length) msgs.push('Créneau déjà pris : ' + conf.map((c) => `${c.heure} ${agLibelleRdv(c)}`).join(', ') + '.');
        if (abs && !abs.remplace) msgs.push(`${agNomPrat(x.praticienId)} : ${abs.texte.toLowerCase()} ce jour-là.`);
        if (!agOuvert(x.date)) msgs.push(D.holidayName(x.date) ? `Jour férié (${D.holidayName(x.date)}).` : 'Le cabinet est fermé ce jour-là.');
        if (mj.length) msgs.push(`Ce patient a déjà un rendez-vous ${mj.some((y) => agChevauche({ heure, duree }, y)) ? 'À LA MÊME HEURE' : 'ce jour-là'} : ` + agTexteMemeJour(mj) + '.');
        if (msgs.length) return { aConfirmer: msgs.join('\n') };
      }
      const now = agNow();
      if (!perso && !patient) {
        patient = agNouveauPatientMobile(d.patient, x.praticienId, qui);
      }
      const champs = perso
        ? { praticienId: x.praticienId, patientId: '', type: 'perso', libelle: String(x.libelle || '').trim() || 'Personnel', date: x.date, heure, duree, motif: '', note: String(x.note || '').trim(), domicile: false }
        : { praticienId: x.praticienId, patientId: patient.id, type: '', libelle: '', date: x.date, heure, duree, motif: String(x.motif || '').trim(), note: String(x.note || '').trim(), domicile: x.domicile === undefined && cur ? !!cur.domicile : !!x.domicile };
      let r, ancien = null, prevenir = null;
      if (cur) { const avant = cur.date + cur.heure; ancien = [cur.date, cur.heure, cur.praticienId, cur.duree]; Object.assign(cur, champs, perso ? {} : { materiels: matsRdv }, { modifiePar: qui, maj: now }); agRappelAZero(cur, avant); if (cur.statut === 'annule') { cur.statut = ''; aiOublier(cur); } r = cur; }
      else { r = { id: 'rv' + uid(), ...champs, ...(perso ? {} : { materiels: matsRdv }), statut: '', creePar: qui, creeLe: now, maj: now }; AG.rdv.push(r); }
      await agEnregistrer();
      toast(`📱 ${qui} : rendez-vous ${cur ? 'modifié' : 'pris'} — ${agLibelleRdv(r)}, ${D.dayShort(r.date)} à ${r.heure} (${nomCourt(P.get(r.praticienId))}).`, 'ok');
      if (S.view === 'agenda' && !document.querySelector('.overlay:not([hidden])')) render();
      // Déplacé : le téléphone propose de prévenir le patient, ou le message part tout seul (réglage)
      if (ancien && depAnnoncer(r, ancien)) { if (depMode() === 'auto') await depEnvoyer(r, ancien, '', qui, true); else if (depMode() === 'propose') prevenir = { canaux: aiCanaux(agPatient(r.patientId)).filter(aiEcrit), ancien }; }
      return { ok: true, id: r.id, date: r.date, ...(prevenir && prevenir.canaux.length ? { prevenir } : {}) };
    }
    case 'statut': {
      const r = AG.rdv.find((y) => y.id === d.id);
      if (!r) throw new Error('Rendez-vous introuvable.');
      if (d.statut === 'venu') d.statut = ''; // téléphone pas encore à jour
      if (!(d.statut in AG_STATUTS)) throw new Error('Statut inconnu.');
      const now = agNow();
      let canal = '';
      if (d.statut === 'annule' && d.par === 'cabinet' && r.patientId && agActif(r) && r.date + r.heure >= aiMaintenant()) {
        // Annulé par le cabinet : le patient est prévenu par son moyen habituel, sinon il est à appeler
        const n = await aiAnnulerRdvs([r], { genre: 'annulation', ...(d.sansPrevenir ? { canaux: { [r.patientId]: 'aucun' } } : {}) }, qui);
        canal = n.sms ? 'sms' : n.mail ? 'mail' : n.appel ? 'appel' : 'aucun';
      } else {
        if (d.statut === 'annule') agMarquerAnnules([r], d.par === 'cabinet' ? 'cabinet' : 'patient', qui, d.par === 'cabinet' ? '' : String(d.motif || '').trim().slice(0, 120)); else if (r.statut === 'annule') aiOublier(r);
        r.statut = d.statut; r.modifiePar = qui; r.maj = now;
        await agEnregistrer();
      }
      if (d.statut === 'annule') toast(`📱 ${qui} : rendez-vous annulé — ${agLibelleRdv(r)}, ${D.dayShort(r.date)} à ${r.heure}.`);
      if (S.view === 'agenda' && !document.querySelector('.overlay:not([hidden])')) render();
      return { ok: true, canal };
    }
    case 'avatars': return { avatars: Object.fromEntries(agPraticiens().map((t) => [t.id, avSrc(t.id)]).filter((x) => x[1])) };
    case 'patientModifier': return agModifierPatientMobile(d, qui);
    case 'patientNote': return pnMobileEcrire(d, qui);
    case 'note': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) throw new Error('Date invalide.');
      // Ancien téléphone (sans id) : modifie la première note ; nouveau : id de la note, ou « nouvelle »
      await agEcrireNote(d.date, d.praticienId || '', d.texte, qui, d.nouvelle ? '' : d.id || (agNote(d.date, d.praticienId || '') || {}).id || '');
      if (S.view === 'agenda' && !document.querySelector('.overlay:not([hidden])')) render();
      return { ok: true };
    }
    default:
      if (/^abs/.test(d.action || '')) return absencesMobile(d);
      if (/^creneaux/.test(d.action || '')) return creneauxMobile(d);
      if (typeof messagerieMobile === 'function' && /^msg/.test(d.action || '')) return messagerieMobile(d);
      if (typeof rappelsMobile === 'function' && /^(rappel|liste)/.test(d.action || '')) return rappelsMobile(d);
      throw new Error('Requête d’agenda inconnue.');
  }
}

// ====================================================================
// Série de rendez-vous cochés sur le planning (« + Rendez-vous »)
// ====================================================================
function bandeauSelection() {
  const sel = AGV.selection, rg = agReglages(), p = agPatient(sel.patientId);
  const durees = [...new Set([...AG_DUREES, Number(sel.duree) || rg.duree])].sort((a, b) => a - b);
  return `<div class="ag-bandeau-sel">
      <div><b>Pointez les rendez-vous un par un</b> <span class="small">un second clic retire le rendez-vous</span></div>
      <div class="row" style="gap:10px;align-items:center;flex-wrap:wrap;margin-top:6px">
        ${p ? `<span class="ag-sel-pat">👤 ${agNomLien(p)} <button class="link-btn small" data-selpat-x>changer</button></span>`
          : `<div class="ag-cherche" style="min-width:240px;max-width:340px"><input type="search" id="selPat" placeholder="Patient : ses rendez-vous ressortiront" autocomplete="off"><div class="ag-resultats" id="selRes" hidden></div></div>`}
        <label class="small">Durée <select id="selDuree" style="width:auto">${durees.map((d) => `<option value="${d}" ${d === Number(sel.duree) ? 'selected' : ''}>${d} min</option>`).join('')}</select></label>
        <span style="flex:1"></span>
        <button class="btn" data-sel-annuler>Annuler</button>
        <button class="btn" data-sel-voir title="Dates et heures des rendez-vous pointés">${ico('calendar', 16)} Voir les rdv pris</button>
        <span class="muted small">${sel.slots.length} rendez-vous pointé${sel.slots.length > 1 ? 's' : ''}</span>
        <button class="btn primary" data-sel-valider ${sel.slots.length ? '' : 'disabled'}>Valider</button>
      </div></div>`;
}
function lierBandeauSelection(box) {
  const sel = AGV.selection;
  const re = () => { AGX.scrollGarde = ($('#agCorps', box) || {}).scrollTop; renderGrille(box); };
  const inp = $('#selPat', box);
  if (inp) bindRecherchePatient(inp, $('#selRes', box), (p) => { sel.patientId = p.id; re(); },
    { nouveau: (txt) => { const np = devinerNouveau(txt); ouvrirPatient({ ...np, id: undefined }, { apres: (f) => { sel.patientId = f.id; re(); } }); } });
  const x = $('[data-selpat-x]', box);
  if (x) x.onclick = () => { sel.patientId = ''; re(); };
  $('#selDuree', box).onchange = (e) => { sel.duree = Number(e.target.value); sel.slots.forEach((x) => { delete x.duree; }); re(); };
  $('[data-sel-annuler]', box).onclick = () => { AGV.vue = sel.vueAvant || AGV.vue; AGV.selection = null; render(); };
  // « Dates et heures » avec tout ce qui est pointé ; « Pointer sur le planning » y ramène au même endroit
  $('[data-sel-voir]', box).onclick = () => {
    const pris = { slots: sel.slots, vue: AGV.vue, date: AGV.date, prat: AGV.prat };
    $$('.toast.alerte, .toast.rouge').forEach((t) => t.remove());
    AGV.vue = sel.vueAvant || AGV.vue; AGV.selection = null; masquerSurvol(); render();
    ouvrirRdv({ patientId: sel.patientId, praticienId: AGV.prat || '', date: AGV.date, duree: sel.duree, materiels: [...(sel.materiels || [])], motif: sel.motif || '', note: sel.note || '' }, { pris });
  };
  $('[data-sel-valider]', box).onclick = () => validerSelection();
}
function validerSelection() {
  $$('.toast.alerte, .toast.rouge').forEach((t) => { t.style.display = 'none'; }); // ne pas masquer le bouton de validation
  const sel = AGV.selection, rg = agReglages();
  if (!sel || !sel.slots.length) return;
  let patient = agPatient(sel.patientId), pris = false;
  const refuse = new Set(sel.slots.filter((s) => s.non).map((s) => s.date + '|' + s.heure + '|' + s.prat));
  const m = modal({
    title: 'Résumé des rendez-vous',
    wide: true, lieu: () => { if (pris) return false; AGV.selection = sel; render(); validerSelection(); },
    body: `<div class="field"><span>Patient</span><div id="vsPatient"></div></div>
      <div class="grid2" style="margin-top:10px">
        <label class="field" ${rg.motif ? '' : 'hidden'}><span>Motif (facultatif)</span><input type="text" id="vsMotif" value="${esc(sel.motif || '')}" placeholder="ex. rééducation genou"></label>
        ${rg.materiels.length ? `<div class="field"><span>Matériel</span><div class="ag-jours">${agChoixMat('data-vmat', sel.materiels)}</div></div>` : '<span></span>'}
      </div>
      <div class="rdv-rythme">
        <label class="field"><span>Séances par semaine</span><output id="vsParSem"></output></label>
        <label class="field"><span>Répéter chaque semaine</span><select id="vsSemaines">${[1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map((n) => `<option value="${n}">${n === 1 ? 'non (une seule fois)' : n + ' semaines'}</option>`).join('')}</select></label>
        <label class="field"><span>ou jusqu’au</span><input type="date" id="vsJusque"></label>
        <button type="button" class="btn sm" data-vsplus>+ Séance</button></div>
      <div id="vsListe" class="ag-mc-liste" style="max-height:none;margin-top:12px"></div>`,
    footer: '<button class="btn" data-retour>Revenir au planning</button><span style="flex:1"></span><button class="btn primary" data-ok>Confirmer</button>',
  });
  const el = m.el;
  const blocPatient = () => {
    const b = $('#vsPatient', el);
    if (patient) { b.innerHTML = `<div class="ag-patient-carte"><div>${agNomLien(patient)} <span class="small">${agTelLien(patient, patient.tel)}</span></div><button class="btn sm" data-chg>Changer</button></div>`; $('[data-chg]', b).onclick = () => { patient = null; blocPatient(); }; }
    else {
      b.innerHTML = '<div class="ag-cherche"><input type="search" id="vsCherche" placeholder="Nom, prénom ou téléphone du patient" autocomplete="off"><div class="ag-resultats" id="vsRes" hidden></div></div>';
      bindRecherchePatient($('#vsCherche', b), $('#vsRes', b), (p) => { patient = p; sel.patientId = p.id; blocPatient(); liste(); },
        { nouveau: (txt) => ouvrirPatient({ ...devinerNouveau(txt), id: undefined }, { apres: (f) => { patient = agPatient(f.id); sel.patientId = f.id; blocPatient(); liste(); } }) });
      setTimeout(() => { const i = $('#vsCherche', el); if (i) i.focus(); }, 30);
    }
  };
  const mats = () => $$('[data-vmat]', el).filter((c) => c.checked).map((c) => c.dataset.vmat);
  const semaines = () => Number(($('#vsSemaines', el) || {}).value) || 1;
  // Répétition jusqu'à une date : sans doubler les créneaux déjà cochés plus loin
  const tries = () => {
    const fin = $('#vsJusque', el).value, vus = new Set(sel.slots.map((s) => s.date + s.heure + s.prat)), out = [];
    sel.slots.forEach((sl, k) => { for (let w = 0, d = sl.date; w < 60 && (w === 0 || (fin ? d <= fin : w < semaines())); w++, d = D.addDays(sl.date, 7 * w)) { const cle = d + sl.heure + sl.prat; if (w && vus.has(cle)) continue; vus.add(cle); if (!fin || d <= fin) out.push({ ...sl, date: d, k }); } });
    return trier(out);
  };
  const trier = (l) => l.sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  // Créneau étiqueté : matériel affecté tout seul, sauf si on le décoche sur la ligne
  const dureeDe = (sl) => Number(sl.duree || sel.duree) || rg.duree;
  const matsAuto = (sl) => sl.mats ? [] : agMatsCreneau(sl.prat, sl.date, sl.heure, dureeDe(sl));
  const matsDe = (sl) => [...new Set([...mats(), ...(sl.mats || []), ...(sel.slots[sl.k].sansAuto ? [] : matsAuto(sl))])];
  const mjDe = (sl) => (patient ? agMemeJour(patient.id, sl.date, '') : []);
  let sonPour = '';
  const rdvDe = (sl) => ({ id: '', patientId: patient ? patient.id : '', praticienId: sl.prat, date: sl.date, heure: sl.heure, duree: dureeDe(sl), materiels: matsDe(sl) });
  const liste = () => {
    const l = tries();
    let nConf = 0;
    { const sem = new Map(); for (const x of l) { const k = D.addDays(x.date, -((D.parse(x.date).getDay() + 6) % 7)); sem.set(k, (sem.get(k) || 0) + 1); } $('#vsParSem', el).textContent = Math.max(0, ...sem.values()); }
    const nMj = l.filter((sl) => mjDe(sl).length).length, nMh = l.filter((sl) => agMemeHeure(rdvDe(sl)).length).length, cleSon = nMj ? patient.id + nMj : '';
    if (cleSon && cleSon !== sonPour) agSon();
    sonPour = cleSon;
    $('#vsListe', el).innerHTML = `${nMj ? `<div class="ag-meme-jour neuf ${nMh ? 'rouge' : ''}" role="alert">${ico('bell', 26)}<div><b>${agNomLien(patient)} a déjà un rendez-vous ${nMh ? 'à la même heure' : nMj > 1 ? 'sur ' + nMj + ' de ces jours' : 'l’un de ces jours'}</b><span>Jours marqués ⚠ ci-dessous.</span></div></div>` : ''}<div class="ag-mc-titre">${l.length} rendez-vous</div>` + l.map((sl) => {
      const pb = agProblemes(rdvDe(sl)), cle = sl.date + '|' + sl.heure + '|' + sl.prat;
      if (pb.length) nConf++;
      return `<div class="ag-mc-l ${pb.length ? (refuse.has(cle) ? 'conf' : 'acc') : 'ok'}"><div class="ag-mc-d"><i class="pl-dot" style="--c:${couleurTitulaire(sl.prat)}"></i><b>${esc(capitaliser(D.dayShort(sl.date)))}</b> à ${esc(sl.heure)} · ${esc(agNomPrat(sl.prat))}
          ${pb.length ? `<div class="small ag-mc-pb">${esc(pb.join(' ; '))}</div><label class="check small"><input type="checkbox" data-vacc="${esc(cle)}" ${refuse.has(cle) ? '' : 'checked'}> <span>Prendre quand même</span></label>` : `<div class="small muted">libre</div>`}${matsAuto(sl).length ? `<label class="check small"><input type="checkbox" data-vauto="${sl.k}" ${sel.slots[sl.k].sansAuto ? '' : 'checked'}> <span>${esc(matsAuto(sl).map((id) => agMateriel(id).nom).join(', '))} (créneau réservé)</span></label>` : ''}${mjDe(sl).length ? `<div class="small ag-mj-l ${agMemeHeure(rdvDe(sl)).length ? 'rouge' : ''}">⚠ déjà ce jour-là : ${esc(agTexteMemeJour(mjDe(sl)))}</div>` : ''}</div>
          <button type="button" class="icon-btn" data-vrm="${sl.k}" title="Retirer">×</button></div>`;
    }).join('');
    $$('[data-vacc]', el).forEach((c) => c.onchange = () => { if (c.checked) refuse.delete(c.dataset.vacc); else refuse.add(c.dataset.vacc); liste(); });
    $$('[data-vauto]', el).forEach((c) => c.onchange = () => { sel.slots[Number(c.dataset.vauto)].sansAuto = !c.checked; liste(); });
    $$('[data-vrm]', el).forEach((b) => b.onclick = () => { sel.slots.splice(Number(b.dataset.vrm), 1); if (!sel.slots.length) { m.close(); render(); return; } liste(); });
    $('[data-ok]', el).textContent = nConf ? `Confirmer (${nConf} en conflit)` : 'Confirmer';
  };
  $$('[data-vmat]', el).forEach((c) => c.onchange = liste);
  $('#vsSemaines', el).onchange = () => { $('#vsJusque', el).value = ''; liste(); };
  $('#vsJusque', el).onchange = () => { $('#vsSemaines', el).value = '1'; liste(); };
  $('[data-vsplus]', el).onclick = () => { m.close(); render(); };
  blocPatient(); liste();
  $('[data-retour]', el).onclick = () => { m.close(); render(); };
  $('[data-ok]', el).onclick = async () => {
    if (!patient) return toast('Choisissez le patient.', 'err');
    const l = tries().filter((sl) => !(agProblemes(rdvDe(sl)).length && refuse.has(sl.date + '|' + sl.heure + '|' + sl.prat)));
    if (!l.length) return toast('Tous les créneaux sont marqués « non pris ».', 'err');
    const now = agNow(), serieId = l.length > 1 ? 'se' + uid() : undefined, motif = $('#vsMotif', el).value.trim();
    for (const sl of l) AG.rdv.push({ id: 'rv' + uid(), praticienId: sl.prat, patientId: patient.id, type: '', libelle: '', date: sl.date, heure: sl.heure, duree: dureeDe(sl), materiels: matsDe(sl), motif, note: sel.note || '', domicile: false, statut: '', ...(serieId ? { serieId } : {}), creePar: agMoiNom(), creeLe: now, maj: now });
    await agEnregistrer();
    toast(`${l.length} rendez-vous pris pour ${agNomPatient(patient)}.`, 'ok', agProposerEnvoi(patient), AG_DUREE_PRIS);
    AGV.vue = sel.vueAvant || AGV.vue; AGV.selection = null; pris = true;
    m.close();
    render();
  };
}

// ====================================================================
// Fiche patient : actions sur plusieurs rendez-vous cochés
// ====================================================================
async function agActionGroupee(ids, action, apres) {
  const l = ids.map((id) => AG.rdv.find((x) => x.id === id)).filter(Boolean);
  if (!l.length) return;
  const now = agNow(), qui = agMoiNom(), anciens = [];
  if (action === 'annuler' && l.every((x) => x.patientId && x.patientId === l[0].patientId)) { if (await demanderAnnulation(l) && apres) apres(); return; }
  if (action === 'annuler') {
    if (!await ask({ title: `Annuler ${l.length} rendez-vous ?`, message: 'Ils restent visibles dans la fiche du patient (rendez-vous annulés).', ok: 'Annuler les rendez-vous', cancel: 'Ne rien faire', danger: true })) return;
    l.forEach((x) => { x.statut = 'annule'; x.annuleLe = now; x.modifiePar = qui; x.maj = now; });
  } else if (action === 'supprimer') {
    if (!await ask({ title: `Supprimer ${l.length} rendez-vous ?`, message: 'Ils disparaissent complètement. Pour garder une trace, préférez « Annuler ».', ok: 'Supprimer', danger: true })) return;
    const set = new Set(l.map((x) => x.id));
    AG.rdv = AG.rdv.filter((x) => !set.has(x.id)); set.forEach((id) => { AG.supprimes[id] = now; });
  } else if (action === 'kine' || action === 'heure' || action === 'duree') {
    const rg = agReglages(), [g0, g1] = agBornes(), heures = [];
    for (let mn = g0; mn < g1; mn += rg.pas) heures.push(agHm(mn));
    const champ = action === 'kine' ? `<select id="agVal">${P.list('titulaire', { court: true }).map((t) => `<option value="${esc(t.id)}">${esc(nomCourt(t))}</option>`).join('')}</select>`
      : action === 'heure' ? agPasHeure(`<select id="agVal" aria-label="Nouvelle heure">${heures.map((h) => `<option>${h}</option>`).join('')}</select>`)
      : `<select id="agVal">${AG_DUREES.map((d) => `<option value="${d}">${d} min</option>`).join('')}</select>`;
    const v = await new Promise((ok) => {
      const mm = modal({ title: `${{ kine: 'Changer de kiné', heure: 'Changer l’heure', duree: 'Changer la durée' }[action]} (${l.length} rendez-vous)`, saisie: true, body: `<div class="field"><span>${{ kine: 'Kiné', heure: 'Nouvelle heure (même jour)', duree: 'Durée' }[action]}</span>${champ}</div>`,
        footer: '<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Appliquer</button>', onClose: () => ok(null) });
      $('[data-c]', mm.el).onclick = () => mm.close();
      $('[data-ok]', mm.el).onclick = () => { const val = $('#agVal', mm.el).value; ok(val); mm.close(); };
    });
    if (v == null) return;
    if (action !== 'duree') l.forEach((x) => anciens.push([x, [x.date, x.heure, x.praticienId, x.duree]]));
    l.forEach((x) => { const avant = x.date + x.heure; x.materiels = agMatsDeplace(x, action === 'kine' ? { praticienId: v } : action === 'heure' ? { heure: v } : { duree: Number(v) }); if (action === 'kine') x.praticienId = v; else if (action === 'heure') x.heure = v; else x.duree = Number(v); x.modifiePar = qui; x.maj = now; agRappelAZero(x, avant); });
    const conf = l.filter((x) => agProblemes(x).length).length;
    if (conf) toast(`${conf} rendez-vous modifié${conf > 1 ? 's sont' : ' est'} en conflit : à vérifier.`, 'err');
  }
  await agEnregistrer();
  const suite = await depSuite(anciens);
  toast(`${l.length} rendez-vous modifié${l.length > 1 ? 's' : ''}.${suite.texte}`, 'ok', suite.boutons);
  if (apres) apres();
}
