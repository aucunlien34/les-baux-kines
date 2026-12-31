// Les Baux Kinés — interface
'use strict';

// ====================================================================
// Outils
// ====================================================================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const ICONS = {
  aide: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M9.3 9.3a2.8 2.8 0 1 1 4 2.5c-.9.4-1.3 1-1.3 1.9M12 17.2v.1"/></svg>',
  dossierWin: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 6.5A1.5 1.5 0 0 1 3.5 5h5.2l2 2H20.5A1.5 1.5 0 0 1 22 8.5V9H2z" fill="#e0a526"/><path d="M2 9h20v9.5a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 18.5z" fill="#ffc83d"/><path d="M2 9h20v1.2H2z" fill="#f2b631"/></svg>',
  doc: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  patient: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="7.5" r="3.8"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/><path d="M12 14.5v3M10.5 16h3"/></svg>',
  bell: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9a6 6 0 0 1 12 0c0 6 2.5 7.5 2.5 7.5h-17S6 15 6 9"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
  people: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6"/></svg>',
  history: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>',
  gear: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  euro: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 7a7 7 0 1 0 0 10M4 10h10M4 14h10"/></svg>',
  award: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="9" r="6"/><path d="M8.5 14 7 22l5-3 5 3-1.5-8"/></svg>',
  calendar: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>',
  transfert: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h13"/><path d="m13 4 4 4-4 4"/><path d="M20 16H7"/><path d="m11 12-4 4 4 4"/></svg>',
  house: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/><path d="M10 20v-5h4v5"/></svg>',
  agenda: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/><circle cx="12" cy="15.5" r="3"/><path d="M12 14.2v1.4l.9.7"/></svg>',
  message: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-4 3.5V17H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/><path d="M7.5 9.5h9M7.5 13h6"/></svg>',
  phone: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18.5h2"/></svg>',
  ecran: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/></svg>',
  refresh: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11a8 8 0 0 0-14.3-4L3 9.5"/><path d="M3 4.5v5h5"/><path d="M4 13a8 8 0 0 0 14.3 4l2.7-2.5"/><path d="M21 19.5v-5h-5"/></svg>',
  mail: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6.5L20.5 7"/></svg>',
  sms: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8.5L7 21v-4H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1z"/><path d="M8 10.8h.01M12 10.8h.01M16 10.8h.01" stroke-width="2.6"/></svg>',
  smsok: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8.5L7 21v-4H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1z"/><path d="M8 10.8l2.8 2.8 5.2-5.4" stroke-width="2.6"/></svg>',
  appel: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.5 3.5h3l1.5 4.5-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/></svg>',
  crayon: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20l1-4.5L16.5 4a2 2 0 0 1 3 3L8 18.5z"/><path d="M14.5 6l3 3"/></svg>',
  copie: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h2"/></svg>',
  repeter: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 2.5 20.5 6 17 9.5"/><path d="M3.5 11V9.5A3.5 3.5 0 0 1 7 6h13.5"/><path d="M7 21.5 3.5 18 7 14.5"/><path d="M20.5 13v1.5A3.5 3.5 0 0 1 17 18H3.5"/></svg>',
  calplus: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h7"/><path d="M16 3v4M8 3v4M3 10h18M18 15v6M15 18h6"/></svg>',
  calx: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M10 13.5l4 4M14 13.5l-4 4"/></svg>',
  envoi: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 3 10.5 13.5"/><path d="M21 3l-6.5 18-4-7.5L3 9.5z"/></svg>',
  coche: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7"/></svg>',
  corbeille: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9.5 7V4.5h5V7M6 7l1 13.5h10L18 7M10 11v6M14 11v6"/></svg>',
  disquette: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3.5h11l4.5 4.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V5A1.5 1.5 0 0 1 5 3.5z"/><path d="M7.5 3.5V9h8V3.5M7 20.5V13.5h10v7"/></svg>',
  croix: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="#d0342c" stroke-width="2.8"/></svg>',
  imprimer: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V3.5h10V9M7 17.5H5a2 2 0 0 1-2-2V11a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4.5a2 2 0 0 1-2 2h-2"/><path d="M7 14h10v6.5H7z"/></svg>',
  loupe: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>',
  eclair: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z"/></svg>',
  oeil: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>',
  masquer: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.4 0 10 7 10 7a17 17 0 0 1-3.2 4M6.5 6.6A17 17 0 0 0 2 12s3.6 7 10 7a10 10 0 0 0 5.2-1.5M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>',
  defaire: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 4L3.5 8.5L8 13"/><path d="M4 8.5h10a6 6 0 0 1 0 12H8"/></svg>',
  refaire: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4l4.5 4.5L16 13"/><path d="M20 8.5H10a6 6 0 0 0 0 12h6"/></svg>',
  retour: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6"/></svg>',
  agrandir: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  reduire: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
  lune: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
  soleil: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></svg>',
  plus: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
};

const ico = (nom, taille = 16) => ICONS[nom].replace(/(width|height)="22"/g, `$1="${taille}"`);
// Mêmes icônes dans toutes les fenêtres : croix rouge pour fermer, disquette pour enregistrer…
// Bouton en icône seule : l'intitulé est dans l'info-bulle
const icoBtn = (attr, icone, titre, cl = '') => `<button type="button" class="btn ico-seul ${cl}" ${attr} title="${esc(titre)}" aria-label="${esc(titre)}">${ico(icone)}</button>`;
// Textes d'aide : masqués, sauf choix contraire (Paramètres › Ce PC)
const aidesVisibles = () => { try { return localStorage.getItem('lbk-aides') === '1'; } catch { return false; } };
const ICO_BOUTONS = [[/^Fermer$/, 'croix'], [/^Enregistrer$/, 'disquette'], [/^Supprimer$/, 'corbeille'], [/^Imprimer/, 'imprimer']];

// ====================================================================
// État & persistance
// ====================================================================
const DEFAULT_DATA = () => ({
  version: 1,
  settings: {
    rootDir: '', retro: '', rayon: '', faitA: '', ouvrirApres: true, autoUpdate: true, skipVersion: '',
    departement: 'l’Hérault', // département proposé par défaut (fiches, conciliation)
    copieDir: '', copieSub: 'aucun', // dossier doublon : 'aucun' | 'remplacant' | 'titulaire' (sous-dossiers)
    dossierPP: '', // dossier du passe-plat ('' : Bureau ; propre à chaque PC)
    syncDir: '', // dossier partagé du réseau pour la synchronisation entre PC (propre à chaque PC)
    moi: '', // soins à domicile : titulaire pour lequel on coche sur ce PC
  },
  personnes: [],
  contrats: [],
  contratsArchives: [], // contrats retirés de l'historique : { ...contrat, id: 'ar-…', idOrigine, retireLe }
  memo: {}, // conditions mémorisées : par titulaire (id) et par binôme (idTitulaire|idRemplaçant)
  absences: [], // planning : { id, titulaireId, debut, fin, motif, note, pourvu?, remplacantHors?, sansRemplacement? } (pourvu = contrat fait hors appli)
  domiciles: [], // soins à domicile : { id, patient, dateAppel, dateDebut, motif, postOp, frequence, jours: {1..5: idTitulaire}, termine }
  telephones: [], // téléphones associés (appli mobile) : { id, name, tokenHash, pairedAt } — partagés entre les PC
  supprimes: {}, // synchronisation : id → date de suppression
  settingsMaj: '',
});

const S = { data: null, info: null, view: 'home', draft: null, annuaireTab: 'titulaire', calendar: null };

async function persist() {
  anNoterAbsences();
  try { syncStamp(); await api.saveData(S.data); } catch (e) { toast('Erreur d’enregistrement : ' + e.message, 'err'); }
  planSync();
  pousserTelephones();
}

const P = {
  get: (id) => S.data.personnes.find((p) => p.id === id) || null,
  // Les fiches archivées n'apparaissent plus dans les listes de choix (option tous: true pour les inclure).
  // Ordre alphabétique du nom (listes « NOM Prénom ») ; court: true pour les listes qui affichent nomCourt (surnom, sinon « Prénom N. »).
  list: (role, opts = {}) => S.data.personnes.filter((p) => p.role === role && (opts.tous || !p.archive))
    .sort((a, b) => (opts.court ? norm(nomCourt(a)).localeCompare(norm(nomCourt(b))) : 0) || norm(a.nom + ' ' + a.prenom).localeCompare(norm(b.nom + ' ' + b.prenom))),
  archives: (role) => P.list(role, { tous: true }).filter((p) => p.archive),
  label: (p) => (p ? `${(p.nom || '').toUpperCase()} ${p.prenom || ''}`.trim() : '—'),
  display: (p) => (p ? nomComplet(p) : '—'),
  folderName: (p) => cleanName(P.label(p)),
  ville: (p) => {
    const lines = String(p?.adresse || '').split('\n').map((l) => l.trim()).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = lines[i].match(/\b\d{5}\s+(.+)$/);
      if (m) return m[1].replace(/\s+cedex.*$/i, '').trim();
    }
    return '';
  },
};

const cleanName = (s) => String(s).replace(/[\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim();

// ====================================================================
// Majuscules automatiques (prénom, nom, ville) et champ « département »
// ====================================================================
const PARTICULES = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'sur', 'sous', 'en', 'et', 'lès', 'aux', 'au', 'd', 'l']);
const CAP = {
  // Saisie tout en minuscules ou tout en majuscules : on la remet en forme.
  // Saisie déjà mixte (« McAllister », « DUPONT-Martin ») : seule la première lettre est forcée.
  _mot(s, particules) {
    const t = String(s || '').replace(/\s+/g, ' ').trim();
    if (!t) return '';
    const brut = t === t.toLowerCase() || t === t.toUpperCase();
    if (!brut) return particules ? t[0].toUpperCase() + t.slice(1) : t.replace(/(^|[\s-])(\p{L})/gu, (m, a, l) => a + l.toUpperCase());
    return t.toLowerCase().replace(/\p{L}+/gu, (w, i) => (particules && i > 0 && PARTICULES.has(w) ? w : w[0].toUpperCase() + w.slice(1)));
  },
  prenom: (s) => CAP._mot(s, false), // jean-pierre → Jean-Pierre
  nom: (s) => String(s || '').replace(/\s+/g, ' ').trim().toUpperCase(), // dupont → DUPONT
  ville: (s) => CAP._mot(s, true), // saint-jean-de-vedas → Saint-Jean-de-Vedas
  // Adresse : seule la ville de la ligne « code postal + ville » est mise en forme
  adresse: (s) => String(s || '').split('\n').map((l) => {
    const m = l.trim().match(/^(\d{5})\s+(.+)$/);
    return m ? `${m[1]} ${CAP.ville(m[2])}` : l.trim();
  }).join('\n').trim(),
};

// Met en forme un champ quand on le quitte (la correction est visible tout de suite)
function bindCaps(input, kind) {
  if (!input) return;
  input.addEventListener('change', () => {
    const v = CAP[kind](input.value);
    if (v !== input.value) { input.value = v; input.dispatchEvent(new Event('input', { bubbles: true })); }
  });
}

// Champ département : numéro (« 34 ») ou nom (« herault », « lozere »), corrigé en « l’Hérault », « la Lozère »…
function depInput(attrs, value) {
  return `<input type="text" ${attrs} value="${esc(value)}" list="dep-list" autocomplete="off" placeholder="n° ou nom, ex. 34 ou Hérault"><div class="dep-hint"></div>`;
}
function bindDep(input) {
  if (!input) return;
  const hint = input.nextElementSibling && input.nextElementSibling.classList.contains('dep-hint') ? input.nextElementSibling : null;
  const show = () => {
    if (!hint) return;
    const v = input.value.trim(), f = DEP.trouver(v);
    hint.className = 'dep-hint ' + (f ? 'ok' : v ? 'ko' : '');
    hint.innerHTML = f ? `Conseil départemental de l’ordre <b>${esc(DEP.de(f))}</b> (${esc(DEP.code(f))})`
      : v ? 'Département non reconnu : le texte sera repris tel quel.' : '';
  };
  const fix = () => { const f = DEP.trouver(input.value); if (f && f !== input.value) input.value = f; show(); };
  // Choix dans la liste (« 34 · l’Hérault ») : corrigé immédiatement
  input.addEventListener('input', () => { if (/ · /.test(input.value)) fix(); else show(); });
  input.addEventListener('change', () => { fix(); input.dispatchEvent(new Event('input', { bubbles: true })); });
  show();
}

// ====================================================================
// Modules (tuiles de l'accueil) — ajouter ici les futures fonctionnalités
// ====================================================================
const MODULES = [
  { id: 'agenda', titre: 'Agenda des rendez-vous', desc: 'Prise de rendez-vous par téléphone : agenda du cabinet et de chaque kiné, patients, matériel.', icon: ICONS.agenda, primary: true, view: 'agenda',
    badge: () => { if (!AG) return ''; const n = agRdvDuJour(D.today()).length; return n ? `${n} rendez-vous aujourd’hui` : ''; } },
  { id: 'messages', titre: 'Messagerie', desc: 'Messages entre le secrétariat et les kinés, sur les PC et les téléphones.', icon: ICONS.message, view: 'messages',
    badge: () => { if (!AG) return ''; const n = msgTotal(agMoi()); return n ? `${n} message${n > 1 ? 's' : ''} non lu${n > 1 ? 's' : ''}` : ''; } },
  { id: 'patients', titre: 'Patients', desc: 'Fiches des patients : coordonnées, rendez-vous, soins à domicile. Un clic sur un numéro pour appeler ou envoyer un SMS.', icon: ICONS.patient, view: 'agenda', onglet: 'patients',
    badge: () => (AG ? `${AG.patients.length} patient${AG.patients.length > 1 ? 's' : ''}` : '') },
  { id: 'rappels', titre: 'Rappels', desc: 'Rappels de rendez-vous par SMS et e-mail : file d’attente des SMS, patients non avertis, réglages.', icon: ICONS.bell, action: () => ouvrirRappels(),
    badge: () => { if (!AG || typeof rpNonAvertis !== 'function') return ''; const na = rpAPrevenir(); const n = rpReglages().sms ? rpPaquetsSms().items.filter((x) => !x.fait && !x.avec).length + rpEnvoisSms().length : 0; return na ? `${na} patient${na > 1 ? 's' : ''} à appeler` : n ? `${n} SMS en file d’attente` : ''; } },
  { id: 'contrat', titre: 'Nouveau contrat', desc: 'Contrat de remplacement d’après le contrat-type de l’Ordre, généré en PDF.', icon: ICONS.doc, view: 'contrat' },
  { id: 'annuaire', titre: 'Annuaire des kinés', desc: 'Titulaires (avec leur signature) et remplaçants enregistrés.', icon: ICONS.people, view: 'annuaire' },
  { id: 'historique', titre: 'Historique', desc: 'Tous les contrats générés, à rouvrir ou à refaire.', icon: ICONS.history, view: 'historique' },
  { id: 'parametres', titre: 'Paramètres', desc: 'Agenda et rappels, contrats, téléphones, synchronisation, sauvegardes.', icon: ICONS.gear, view: 'parametres' },
  { id: 'planning', titre: 'Planning des absences', desc: 'Absences des titulaires, agenda et liste par mois imprimables en PDF.', icon: ICONS.calendar, view: 'planning',
    badge: () => { const n = periodesAbsence([], D.today(), null).filter((p) => p.absenceId && aRemplacer(p)).length; return n ? `${n} absence${n > 1 ? 's' : ''} à remplacer` : ''; } },
  { id: 'domicile', titre: 'Soins à domicile', desc: 'Demandes de soins à domicile des patients et répartition des jours entre titulaires.', icon: ICONS.house, view: 'domicile',
    badge: () => { const n = domAPourvoir(); return n ? `${n} patient${n > 1 ? 's' : ''} à pourvoir` : ''; } },
  { id: 'transfert', titre: 'Passe-plat', desc: 'Envoyer des fichiers à un autre PC du cabinet : ils arrivent sur son Bureau. Glissez-les dans la fenêtre.', icon: ICONS.transfert, view: 'transfert', badge: () => ppBadge() },
];

// Thèmes des tuiles de l'accueil (l'ordre et le thème de chaque tuile peuvent être changés par clic maintenu, mémorisés sur ce PC)
const THEMES = [
  { id: 'patients', titre: 'Patients et rendez-vous', mods: ['agenda', 'patients', 'rappels', 'domicile', 'messages'] },
  { id: 'rempla', titre: 'Remplacements', mods: ['planning', 'contrat', 'historique'] },
  { id: 'cabinet', titre: 'Cabinet', mods: ['annuaire', 'transfert', 'parametres'] },
];
function dispositionTuiles() {
  let perso = null;
  try { perso = JSON.parse(localStorage.getItem('lbk-tuiles-2') || 'null'); } catch { perso = null; }
  const places = {};
  THEMES.forEach((t) => { places[t.id] = (perso && Array.isArray(perso[t.id]) ? perso[t.id] : t.mods).filter((id) => MODULES.some((m) => m.id === id)); });
  // Tuile absente de la disposition (module ajouté par une mise à jour) : dans son thème d'origine
  const vus = new Set(Object.values(places).flat());
  MODULES.forEach((m) => { if (vus.has(m.id)) return; const t = THEMES.find((x) => x.mods.includes(m.id)) || THEMES[THEMES.length - 1]; places[t.id].push(m.id); vus.add(m.id); });
  // Une tuile ne peut être qu'à un endroit
  const deja = new Set();
  THEMES.forEach((t) => { places[t.id] = places[t.id].filter((id) => !deja.has(id) && deja.add(id)); });
  return places;
}
function tuileHTML(m) {
  return `<button class="tile ${m.primary ? 'primary' : ''} ${m.soon ? 'soon' : ''}" data-mod="${m.id}" ${m.soon ? 'tabindex="-1"' : ''}>
            <span class="ti">${m.icon}</span>
            <span class="tt">${esc(m.titre)}</span>
            <span class="td aide">${esc(m.desc)}</span>
            ${m.soon ? '<span class="badge">Bientôt</span>' : ''}
            ${m.badge && m.badge() ? `<span class="badge alert">${esc(m.badge())}</span>` : ''}
          </button>`;
}
// Déplacement des tuiles : clic maintenu (0,4 s) puis glisser, dans le thème ou vers un autre
function lierDeplacementTuiles(main) {
  const zone = $('#tuiles', main);
  let attente = null, drag = null, empecherClic = false;
  const fin = () => { clearTimeout(attente); attente = null; };
  zone.addEventListener('pointerdown', (e) => {
    const t = e.target.closest('.tile'); if (!t || e.button !== 0) return;
    const x0 = e.clientX, y0 = e.clientY;
    const bouge = (ev) => { if (!drag && Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) { fin(); window.removeEventListener('pointermove', bouge); } };
    window.addEventListener('pointermove', bouge);
    window.addEventListener('pointerup', () => { fin(); window.removeEventListener('pointermove', bouge); }, { once: true });
    attente = setTimeout(() => {
      window.removeEventListener('pointermove', bouge);
      const r = t.getBoundingClientRect();
      const fantome = t.cloneNode(true);
      fantome.classList.add('tile-fantome');
      Object.assign(fantome.style, { width: r.width + 'px', height: r.height + 'px', left: r.left + 'px', top: r.top + 'px' });
      document.body.appendChild(fantome);
      t.classList.add('tile-place');
      zone.classList.add('en-deplacement');
      drag = { t, fantome, dx: x0 - r.left, dy: y0 - r.top };
      try { t.setPointerCapture(e.pointerId); } catch {}
    }, 400);
  });
  zone.addEventListener('pointermove', (e) => {
    if (!drag) return;
    drag.fantome.style.left = (e.clientX - drag.dx) + 'px'; drag.fantome.style.top = (e.clientY - drag.dy) + 'px';
    drag.fantome.hidden = true;
    const sous = document.elementFromPoint(e.clientX, e.clientY);
    drag.fantome.hidden = false;
    if (!sous) return;
    const cible = sous.closest('.tile'), groupe = sous.closest('[data-theme]');
    if (cible && cible !== drag.t && zone.contains(cible)) {
      const rc = cible.getBoundingClientRect();
      cible.parentNode.insertBefore(drag.t, e.clientX < rc.left + rc.width / 2 ? cible : cible.nextSibling);
    } else if (groupe && !cible) {
      const g = $('.tiles', groupe);
      const apres = [...g.querySelectorAll('.tile')].filter((x) => x !== drag.t).find((x) => { const rc = x.getBoundingClientRect(); return e.clientY < rc.top || (e.clientY < rc.bottom && e.clientX < rc.left + rc.width / 2); });
      g.insertBefore(drag.t, apres || null);
    }
  });
  const lacher = () => {
    if (!drag) return;
    drag.fantome.remove(); drag.t.classList.remove('tile-place'); zone.classList.remove('en-deplacement');
    const disp = {};
    $$('[data-theme]', zone).forEach((g) => { disp[g.dataset.theme] = $$('.tile', g).map((x) => x.dataset.mod); });
    localStorage.setItem('lbk-tuiles-2', JSON.stringify(disp));
    drag = null; empecherClic = true; setTimeout(() => { empecherClic = false; }, 50);
    $$('[data-theme]', zone).forEach((g) => g.classList.toggle('vide', !$('.tile', g)));
  };
  zone.addEventListener('pointerup', lacher);
  zone.addEventListener('pointercancel', lacher);
  zone.addEventListener('click', (e) => { if (empecherClic) { e.stopPropagation(); e.preventDefault(); } }, true);
  zone.addEventListener('contextmenu', (e) => { if (drag) e.preventDefault(); });
  const rz = $('[data-tuiles-reset]', main);
  if (rz) rz.onclick = () => { localStorage.removeItem('lbk-tuiles-2'); render(); };
}

const VIEWS = {
  home: { titre: 'Accueil', render: renderHome },
  agenda: { titre: 'Agenda', render: renderAgenda },
  messages: { titre: 'Messagerie', render: renderMessages },
  contrat: { titre: 'Nouveau contrat', render: renderContrat },
  annuaire: { titre: 'Annuaire', render: renderAnnuaire },
  historique: { titre: 'Historique', render: renderHistorique },
  parametres: { titre: 'Paramètres', render: renderParametres },
  planning: { titre: 'Planning des absences', render: renderPlanning },
  domicile: { titre: 'Soins à domicile', render: renderDomiciles },
  transfert: { titre: 'Passe-plat', render: renderTransfert },
};

async function go(view, opts = {}) {
  // Écran avec des modifications non enregistrées (Paramètres) : on demande avant de le quitter
  if (S.leaveGuard && !(await S.leaveGuard())) return;
  S.leaveGuard = null;
  if (opts.tab) S.annuaireTab = opts.tab;
  if (opts.cat) S.paramCat = opts.cat;
  if (view === 'contrat' && (opts.reset || !S.draft || opts.from)) S.draft = newDraft(opts);
  S.view = view;
  render();
  $('#main').scrollTop = 0;
}

function render() {
  S.aRendre = false;
  const v = VIEWS[S.view] || VIEWS.home;
  agPeindre();
  document.body.classList.toggle('aides', aidesVisibles());
  $('#crumbs').innerHTML = S.view === 'home' ? '' : `<span>›</span><b>${esc(v.titre)}</b>`;
  // Navigation rapide en haut à droite : bouton de l'écran courant en surbrillance
  $$('#topnav [data-nav]').forEach((b) => {
    const n = b.dataset.nav;
    const ag = S.view === 'agenda' && typeof AGV !== 'undefined';
    b.classList.toggle('on', n === 'patients' ? ag && AGV.onglet === 'patients' : n === 'agenda' ? ag && AGV.onglet !== 'patients' : (n === S.view || (S.view === 'annuaire' && n === S.annuaireTab)));
  });
  pageNoter();
  v.render($('#main'));
}
// Précédent / Suivant entre les écrans (et leurs rubriques)
const PAGES = { l: [], i: -1 };
const pageIci = () => ({ view: S.view, onglet: S.view === 'agenda' && typeof AGV !== 'undefined' ? AGV.onglet : '', tab: S.view === 'annuaire' ? S.annuaireTab : '', cat: S.view === 'parametres' ? S.paramCat || '' : '' });
function pageNoter() {
  const p = pageIci(), h = PAGES.l[PAGES.i];
  if (h && h.view === 'parametres' && p.view === h.view && !h.cat) h.cat = p.cat;
  if (!h || JSON.stringify(h) !== JSON.stringify(p)) { PAGES.l.length = PAGES.i + 1; PAGES.l.push(p); if (PAGES.l.length > 60) PAGES.l.shift(); PAGES.i = PAGES.l.length - 1; }
  $('#pagePrec').disabled = PAGES.i < 1; $('#pageSuiv').disabled = PAGES.i >= PAGES.l.length - 1;
}
async function pageAller(d) {
  const p = PAGES.l[PAGES.i + d];
  if (!p) return;
  const b = p.view === 'parametres' && S.view === p.view && $(`#main [data-pm="${p.cat}"]`);
  if (b) { PAGES.i += d; b.click(); return; } // même écran : les modifications en attente sont gardées
  if (S.leaveGuard && !(await S.leaveGuard())) return;
  S.leaveGuard = null;
  PAGES.i += d;
  S.view = p.view;
  if (p.view === 'agenda') AGV.onglet = p.onglet || 'agenda';
  if (p.tab) S.annuaireTab = p.tab;
  if (p.view === 'parametres') S.paramCat = p.cat || undefined;
  if (p.view === 'contrat' && !S.draft) S.draft = newDraft({});
  render();
  $('#main').scrollTop = 0;
}

// ====================================================================
// Notifications & boîtes de dialogue
// ====================================================================
function toast(msg, kind = '', actions = [], duree = 0) {
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.innerHTML = `<span>${esc(String(msg).replace(/([^.])\.\.(?!\.)/g, '$1.'))}</span>`; // « avec Paul M.. » : un seul point
  actions.forEach(([label, fn]) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => { fn(); t.remove(); };
    t.appendChild(b);
  });
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), duree || (actions.length ? 9000 : 4000));
}

// Anniversaire d'un titulaire, ou d'un remplaçant présent au cabinet ce jour-là (contrat de remplacement en cours),
// d'après la date de naissance de sa fiche : fenêtre à chaque ouverture de l'application.
// Né un 29 février : fêté le 28 février les années non bissextiles.
function anniversairesDuJour(iso = D.today()) {
  const [an, mm, jj] = iso.split('-').map(Number);
  const bissextile = (an % 4 === 0 && an % 100 !== 0) || an % 400 === 0;
  const estLeJour = (p) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(p.naissanceDate || '');
    if (!m) return false;
    let [m2, j2] = [Number(m[2]), Number(m[3])];
    if (m2 === 2 && j2 === 29 && !bissextile) j2 = 28;
    return m2 === mm && j2 === jj;
  };
  const age = (p) => an - Number(p.naissanceDate.slice(0, 4));
  const titulaires = P.list('titulaire').filter(estLeJour).map((p) => ({ p, age: age(p) }));
  // Remplaçants : seulement s'ils sont au cabinet ce jour-là (un contrat de remplacement en cours)
  const remplacants = P.list('remplacant').filter(estLeJour).map((p) => {
    const cs = S.data.contrats.filter((c) => c.remplacantId === p.id && c.debut && c.fin && c.debut <= iso && iso <= c.fin);
    if (!cs.length) return null;
    const pour = [...new Set(cs.map((c) => nomCtr(c.titulaireId, c.titulaireNom)).filter(Boolean))];
    return { p, age: age(p), remplace: pour };
  }).filter(Boolean);
  return [...titulaires, ...remplacants];
}
function annoncerAnniversaires() {
  const liste = anniversairesDuJour();
  if (!liste.length) return;
  const lignes = liste.map(({ p, age, remplace }) => `<div style="font-size:1.15em;margin:6px 0"><b>${esc(nomCourt(p))}</b>${age > 0 && age < 120 ? ` <span class="muted">(${age} ans)</span>` : ''}
    ${remplace ? `<div class="muted small">${p.civilite === 'Madame' ? 'remplaçante' : 'remplaçant'} de ${esc(remplace.join(', '))}</div>` : ''}</div>`).join('');
  const m = modal({
    title: liste.length > 1 ? 'Anniversaires du jour' : 'Anniversaire du jour',
    body: `<div style="text-align:center;line-height:1.5"><div style="font-size:48px;line-height:1.2">🎂🎉</div>
      <p>${liste.length > 1 ? 'C’est aujourd’hui l’anniversaire de :' : 'C’est aujourd’hui l’anniversaire de'}</p>${lignes}
      <p class="muted small" style="margin-top:12px">${liste.length > 1 ? 'Pensez à le leur souhaiter !' : 'Pensez à le lui souhaiter !'}</p></div>`,
    footer: '<button class="btn primary" data-ok>Fermer</button>',
  });
  m.el.querySelector('[data-ok]').onclick = () => m.close();
  m.el.querySelector('[data-ok]').focus();
}

// ---------------- Fenêtres ----------------
// Pile des fenêtres ouvertes, la dernière au-dessus. Options d'une fenêtre :
//   boite : question courte (confirmation, choix) ; saisie : prévenir avant de perdre ce qui a été saisi ;
//   nav : fenêtre qu'on peut masquer et où l'on peut revenir { cle, nom(), patient(), vide(), signature(), rouvrir(), rafraichir(), masquer(), afficher(), attente() }
//     attente : rendez-vous pas encore pris, montrés sur le planning tant que la fenêtre est masquée
//     signature : ce que la fenêtre affiche ; si elle a changé au retour, la fenêtre est rouverte à jour (null : n'existe plus)
// Un groupe = une suite de fenêtres ouvertes l'une depuis l'autre : elles se masquent et s'affichent ensemble.
const FEN = [];
let fenNo = 0, fenClic = null;
const fenVisibles = () => FEN.filter((f) => !f.masque);
const fenHaut = () => { const l = fenVisibles(); return l[l.length - 1] || null; };
const fenMasquees = () => [...new Set(FEN.filter((f) => f.masque).map((f) => f.groupe))].map((g) => { const l = FEN.filter((f) => f.groupe === g); return { groupe: g, l, haut: l.filter((f) => f.nav).pop() || l[l.length - 1] }; });
const fenBas = () => 10; // place laissée sous le planning
function fenMaj() {
  const l = fenVisibles();
  l.forEach((f, i) => {
    f.ov.classList.toggle('dessous', !!f.nav && l.slice(i + 1).some((g) => g.nav));
  });
  fenBouton();
  fenHistSuivre();
  if (typeof agSurligner === 'function') agSurligner();
  if (typeof agAttente === 'function') agAttente();
}
// ---------------- Précédent / Suivant dans les fenêtres ----------------
// Chaque fenêtre ouverte et chaque rubrique du menu latéral est une étape { f, onglet }. Une fenêtre fermée est rouverte par
// son « lieu » (fonction (onglet) → ouverture, ou false si elle n'existe plus) ; sans lieu, l'étape est sautée.
const HIST = { l: [], i: -1, gel: false };
const fenLieu = (f) => f.lieu || (f.nav && f.nav.lieu) || null;
function fenHistVers(d) {
  for (let j = HIST.i + d; j >= 0 && j < HIST.l.length; j += d) if (FEN.includes(HIST.l[j].f) || fenLieu(HIST.l[j].f)) return j;
  return -1;
}
function fenHistMaj() {
  const p = fenHistVers(-1) >= 0, s = fenHistVers(1) >= 0;
  FEN.filter((f) => !f.boite).forEach((f) => { const n = f.ov.querySelector('.fen-nav'); n.hidden = !p && !s; n.querySelector('[data-prec]').disabled = !p; n.querySelector('[data-suiv]').disabled = !s; });
}
function fenHistAjouter(f, onglet = '') { HIST.l.length = HIST.i + 1; HIST.l.push({ f, onglet }); HIST.i = HIST.l.length - 1; if (HIST.l.length > 60) { HIST.l.shift(); HIST.i--; } }
// Rubrique affichée dans une fenêtre (agMenuLier)
function fenOnglet(el, id, aller) {
  const f = FEN.find((x) => x.ov === el);
  if (!f) return;
  if (aller) f.aller = aller;
  const h = HIST.l[HIST.i];
  if (HIST.gel || !h || h.f !== f) return;
  if (f.neuf || !h.onglet) h.onglet = id; else if (h.onglet !== id) fenHistAjouter(f, id);
  fenHistMaj();
}
// Après une fermeture : l'étape courante est celle de la fenêtre du dessus ; tout fermé, on repart de zéro
function fenHistSuivre() {
  if (HIST.gel) return;
  const h = fenHaut();
  if (!h) { if (!FEN.length) setTimeout(() => { if (!FEN.length) { HIST.l = []; HIST.i = -1; } }, 600); return; }
  if (h.boite) return;
  if (!HIST.l[HIST.i] || HIST.l[HIST.i].f !== h) { let j = HIST.i; while (j >= 0 && HIST.l[j].f !== h) j--; if (j >= 0) HIST.i = j; }
  fenHistMaj();
}
async function fenAller(d) {
  const j = fenHistVers(d), c = fenHaut();
  if (j < 0 || !c || c.boite || HIST.gel) return;
  const h = HIST.l[j], ouvertes = fenVisibles(), k = ouvertes.indexOf(h.f);
  // Fenêtres quittées : celles au-dessus de l'étape, ou la fenêtre du dessus si l'étape est à rouvrir en arrière
  const quittees = h.f === c ? [] : k >= 0 ? ouvertes.slice(k + 1) : d < 0 ? [c] : [];
  if (quittees.some(fenAPerdre) && !await fenPerdre()) return;
  HIST.gel = true;
  let ok = true;
  try {
    quittees.forEach(fenRetirer);
    if (h.f !== c && k < 0) {
      const vieux = h.f, avant = fenHaut();
      ok = await fenLieu(vieux)(h.onglet) !== false && fenHaut() !== avant;
      if (ok) { const n = fenHaut(); HIST.l.forEach((x) => { if (x.f === vieux) x.f = n; }); }
    } else {
      if (h.f !== c) fenVerifier(h.f);
      const f = h.f.suite || h.f;
      if (h.onglet && f.aller && f.onglet !== h.onglet) f.aller(h.onglet);
    }
  } finally { HIST.gel = false; }
  if (ok) HIST.i = j; else { HIST.l.splice(j, 1); if (j <= HIST.i) HIST.i--; toast('Cette fenêtre n’existe plus.', 'err'); }
  fenMaj();
}
document.addEventListener('keydown', (e) => {
  if (!e.altKey || e.ctrlKey || e.shiftKey || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
  e.preventDefault();
  const d = e.key === 'ArrowLeft' ? -1 : 1;
  if (fenHaut()) fenAller(d); else pageAller(d);
});
// Fenêtre ouverte alors qu'une autre est masquée : la masquée se ferme, sauf si quelque chose y attend (saisie, rendez-vous pas encore pris)
const fenAttend = (x) => fenAPerdre(x) || !!(x.nav && x.nav.attente && x.nav.attente().length);
function fenArbitrer(f) {
  const m = fenMasquees().pop();
  if (!m || HIST.gel || f.boite || (typeof AGX !== 'undefined' && AGX.deplacer)) return;
  if (!m.l.some(fenAttend)) m.l.forEach(fenRetirer);
}
// Fenêtre masquée (une seule) : bouton en haut à droite, à gauche des raccourcis ; en plein écran, dans la barre du planning
function fenBouton() {
  const m = fenMasquees().pop();
  let b = $('#fenetre');
  if (!m) { if (b) b.remove(); return; }
  if (!b) { b = document.createElement('div'); b.id = 'fenetre'; b.className = 'fen-m'; }
  const nom = m.haut.nav ? m.haut.nav.nom() : 'Fenêtre';
  b.innerHTML = `<button type="button" class="fen-voir" title="Afficher la fenêtre : ${esc(nom)}">${ico('oeil', 17)}<span>Afficher :</span><b>${esc(nom)}</b></button><button type="button" class="fen-x" title="Fermer" aria-label="Fermer">×</button>`;
  b.querySelector('.fen-voir').onclick = () => fenAfficher(m.groupe);
  b.querySelector('.fen-x').onclick = async () => {
    const l = FEN.filter((f) => f.groupe === m.groupe);
    if (l.some(fenAttend) && !await fenPerdre()) return;
    l.forEach(fenRetirer); fenMaj();
  };
  const plein = document.body.classList.contains('ag-plein') && $('#fenPlein');
  if (plein) plein.appendChild(b); else $('#topnav').before(b);
}
// Retirée sans rouvrir ni mettre à jour ce qu'il y a dessous
function fenRetirer(f) { const i = FEN.indexOf(f); if (i < 0) return; FEN.splice(i, 1); f.ov.remove(); if (f.onClose) f.onClose(); }
// Quelque chose serait perdu : saisie dans une fenêtre à enregistrer, ou texte tapé dans une petite fenêtre
const fenAPerdre = (f) => f.sale && (f.saisie || (!f.nav && !!f.texte));
const fenPerdre = () => ask({ title: 'Fermer sans enregistrer ?', message: 'Les modifications seront perdues.', ok: 'Fermer sans enregistrer', cancel: 'Revenir', danger: true, focusCancel: true });
// tout : ferme aussi les fenêtres du dessous (croix), sauf si une saisie y attend
async function fenQuitter(f, tout = false) {
  if (f.retour) tout = false; // ouverte depuis un nom : retour là d’où l’on vient
  if (fenAPerdre(f) && !await fenPerdre()) return false;
  if (tout) { const l = fenVisibles(), bas = []; for (let i = l.indexOf(f) - 1; i >= 0 && l[i].nav && !l[i].sale; i--) bas.push(l[i]); bas.forEach(fenRetirer); }
  f.close();
  return true;
}
// Une seule fenêtre masquée : la nouvelle remplace l'ancienne. force : le temps de choisir un horaire sur le planning
async function fenMasquer(f, force = false) {
  if (!force) {
    const vieilles = fenMasquees(), l = vieilles.flatMap((x) => x.l);
    if (l.some(fenAttend) && !await ask({ title: 'Remplacer la fenêtre masquée ?', message: `<b>${esc(vieilles.map((x) => (x.haut.nav ? x.haut.nav.nom() : 'Fenêtre')).join(', '))}</b> : ce qui n’est pas enregistré sera perdu.`, ok: 'Remplacer', danger: true, focusCancel: true })) return false;
    l.forEach(fenRetirer);
  }
  FEN.filter((x) => x.groupe === f.groupe).forEach((x) => { x.defile = x.ov.querySelector('.body').scrollTop; x.masque = true; x.ov.hidden = true; if (x.nav && x.nav.masquer) x.nav.masquer(); });
  fenMaj();
  // Retour à l'agenda, si l'on est dans la liste des patients
  if (S.view === 'agenda' && typeof AGV !== 'undefined' && AGV.onglet === 'patients') { AGV.onglet = 'agenda'; render(); }
  return true;
}
function fenAfficher(groupe) {
  const haut = fenHaut();
  if (typeof AGX !== 'undefined' && AGX.deplacer) { Object.assign(AGV, AGX.deplacer.avant); AGX.deplacer = null; if (S.view === 'agenda') render(); }
  FEN.filter((x) => x.groupe === groupe && x.masque).forEach((x) => { FEN.splice(FEN.indexOf(x), 1); FEN.push(x); x.masque = false; if (haut) x.groupe = haut.groupe; document.body.appendChild(x.ov); x.ov.hidden = false; x.ov.querySelector('.body').scrollTop = x.defile || 0; });
  fenMaj();
  fenVerifier();
}
// Fenêtre déjà ouverte et masquée pour ce rendez-vous ou ce patient : affichée au lieu d'en ouvrir une seconde
function fenReprendre(cle, onglet = '') {
  const f = FEN.find((x) => x.nav && x.nav.cle && x.nav.cle === cle);
  if (!f) return false;
  if (f.masque) { const n = FEN.filter((x) => x.groupe === f.groupe); if (n.slice(n.indexOf(f) + 1).some((x) => x.sale)) { fenAfficher(f.groupe); return true; } n.slice(n.indexOf(f) + 1).forEach(fenRetirer); fenAfficher(f.groupe); }
  else { const l = fenVisibles(), haut = l.slice(l.indexOf(f) + 1); if (haut.some((x) => x.sale)) return false; haut.forEach(fenRetirer); fenMaj(); fenVerifier(f); }
  const g = fenHaut();
  if (onglet && g && g.nav && g.nav.aller) g.nav.aller(onglet);
  return true;
}
// Au retour sur une fenêtre : remise à jour si ce qu'elle montre a changé
function fenVerifier(f = fenHaut()) {
  if (f && f.auRetour && !f.masque) f.auRetour();
  if (!f || f.masque || !f.nav) return;
  const n = f.nav, sig = n.signature ? n.signature() : '';
  if (sig === null) return f.close();
  if (sig !== f.sig && n.rouvrir) {
    f.sig = sig;
    if (f.sale && !n.brouillon) toast('Modifié entre-temps : vérifiez avant d’enregistrer.', 'alerte');
    else {
      const gel = HIST.gel;
      HIST.gel = true;
      fenRetirer(f);
      try { n.rouvrir(); } finally { HIST.gel = gel; }
      f.suite = fenHaut();
      if (f.suite && f.retour) f.suite.retour = true;
      HIST.l.forEach((x) => { if (x.f === f) x.f = f.suite; });
      fenHistSuivre();
      return;
    }
  }
  if (n.rafraichir) n.rafraichir();
  if (n.afficher) n.afficher();
}
document.addEventListener('pointerdown', (e) => { fenClic = e.target.closest ? e.target.closest('button') : null; }, true);
// Échap : ferme la fenêtre du dessus. Entrée : la valide (sauf dans une note, une recherche, ou sur un bouton atteint au clavier).
document.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') { fenClic = null; return; }
  if ((e.key !== 'Escape' && e.key !== 'Enter') || e.defaultPrevented || e.isComposing || e.repeat || $('.menu-tel')) return;
  const f = fenHaut(), c = e.target;
  if (!f || (c && c.isConnected === false)) return;
  if (e.key === 'Escape') { e.preventDefault(); fenQuitter(f); return; }
  if (e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
  const dedans = f.ov.contains(c);
  if (dedans && c.matches('textarea, a, summary, [contenteditable], input[type=search], input[type=file]')) return;
  if (dedans && c.matches('button') && c !== fenClic) return;
  try { if (dedans && c.matches('select:open')) return; } catch {}
  const ok = [...f.ov.querySelectorAll('footer [data-ok], footer .btn.primary')].find((b) => !b.disabled && b.offsetParent && (!b.classList.contains('danger') || 'entree' in b.dataset)); // bouton rouge : seulement s'il le permet (tout s'y rétablit d'un clic)
  if (!ok && dedans) return;
  e.preventDefault();
  if (!ok) return;
  if (dedans && c.blur) c.blur(); // la dernière saisie est prise en compte
  ok.click();
});

// Grande fenêtre : à la hauteur de son contenu, centrée à l'ouverture. Ensuite le haut ne descend plus : les onglets restent sous la souris
function fenPlacer(ov) {
  const md = ov.querySelector('.modal'), debut = Date.now();
  let haut = null, ecran = innerHeight;
  const placer = () => {
    const h = md.offsetHeight;
    if (!h) return; // masquée
    const reste = Math.max(0, innerHeight - 32 - h);
    haut = haut === null || ecran !== innerHeight || Date.now() - debut < 400 ? Math.round(reste / 2) : Math.min(haut, reste);
    ecran = innerHeight;
    md.style.marginTop = haut + 'px';
  };
  new ResizeObserver(placer).observe(md);
  placer();
}
function modal({ title, body, footer = '', wide = false, onClose, nav = null, boite = false, saisie = false, lieu = null, patient = '' }) {
  const ov = document.createElement('div');
  ov.className = 'overlay';
  ov.innerHTML = `<div class="modal ${wide ? 'wide' : ''} ${wide === 'xl' ? 'xl' : ''}">
    <header>${boite ? '' : `<span class="fen-nav" hidden><button type="button" class="icon-btn" data-prec title="Précédent (Alt + ←)" aria-label="Précédent">${ico('retour', 17)}</button><button type="button" class="icon-btn" data-suiv title="Suivant (Alt + →)" aria-label="Suivant">${ico('retour', 17)}</button></span>`}<h2 ${patient ? `data-nomp="${esc(patient)}" title="${esc(agContactTitre(agPatient(patient)))}"` : ''}>${esc(title)}</h2>${nav ? `<button class="btn sm" data-masquer title="Masquer et revenir à l’agenda">${ico('masquer', 16)}Masquer</button>` : ''}<button class="icon-btn" data-x title="Fermer">×</button></header>
    <div class="body">${body}</div>${footer ? `<footer>${footer}</footer>` : ''}</div>`;
  // Une seule croix : le bouton « Fermer » du bas est remplacé par celle du haut
  const bas = [...ov.querySelectorAll('footer [data-c]')].find((b) => b.textContent.trim() === 'Fermer');
  if (bas) { bas.remove(); ov.querySelector('[data-x]').setAttribute('data-c', ''); const f = ov.querySelector('footer'); if (!f.querySelector('button, a, input, select')) f.remove(); }
  const dessous = fenHaut(), f = { ov, nav, boite, saisie, onClose, sale: false, masque: false, groupe: dessous ? dessous.groupe : ++fenNo, suite: null, lieu, neuf: true, sig: nav && nav.signature ? nav.signature() : '' };
  const close = () => {
    if (f.suite) return f.suite.close(); // rouverte entre-temps
    if (!FEN.includes(f)) return;
    const haut = fenHaut() === f;
    fenRetirer(f); fenMaj();
    if (haut && !boite) fenVerifier();
    if (S.aRendre) setTimeout(() => { if (S.aRendre && !document.querySelector('.overlay:not([hidden])')) rendreSansSaut(); }, 0);
  };
  f.close = close;
  // À côté de la fenêtre : elle se ferme, avec une alerte si une saisie serait perdue. Seul le bouton « Masquer » la garde
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) fenQuitter(f); });
  ov.querySelector('[data-x]').onclick = close;
  if (!boite) { ov.querySelector('[data-prec]').onclick = () => fenAller(-1); ov.querySelector('[data-suiv]').onclick = () => fenAller(1); }
  setTimeout(() => { f.neuf = false; }, 0);
  if (nav) ov.querySelector('[data-masquer]').onclick = () => fenMasquer(f);
  if (nav || saisie) ov.addEventListener('click', (e) => { if (e.target.closest('header [data-x]')) { e.stopPropagation(); fenQuitter(f, !!nav); } }, true);
  // Saisie en cours (gestes de l'utilisateur seulement)
  const sale = (e) => { if (e.isTrusted && !e.target.matches('[type=search], [data-ck], [data-ck-tout], [data-lrf], [data-lp], [data-lp-tout]') && !e.target.closest('[data-auto]')) { f.sale = true; if (e.type === 'input' && e.target.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=date]):not([type=file])')) f.texte = true; } };
  ov.addEventListener('input', sale); ov.addEventListener('change', sale);
  ov.addEventListener('click', (e) => { if (e.isTrusted && e.target.closest('.body .seg button, [data-pas], [data-hp]')) f.sale = true; });
  ov.querySelectorAll('footer .btn').forEach((b) => {
    const x = !b.querySelector('svg') && ICO_BOUTONS.find(([re]) => re.test(b.textContent.trim()));
    if (!x) return;
    // Supprimer, Imprimer : icône seule (sauf dans les confirmations)
    if (/corbeille|imprimer/.test(x[1]) && !('ok' in b.dataset)) { const t = b.title || b.textContent.trim(); b.title = t; b.setAttribute('aria-label', t); b.innerHTML = ico(x[1]); b.classList.add('ico-seul'); }
    else b.insertAdjacentHTML('afterbegin', ico(x[1]));
  });
  document.body.appendChild(ov);
  if (wide) fenPlacer(ov);
  FEN.push(f);
  if (!boite && !HIST.gel) fenHistAjouter(f);
  fenArbitrer(f);
  fenMaj();
  return { el: ov, close, fen: f };
}

function ask({ title, message, ok = 'Confirmer', cancel = 'Annuler', danger = false, focusCancel = false }) {
  return new Promise((resolve) => {
    let done = false;
    const m = modal({
      title, boite: true,
      body: `<div style="line-height:1.55">${message}</div>`,
      footer: `<button class="btn" data-c>${esc(cancel)}</button><button class="btn ${danger ? 'danger' : 'primary'}" data-ok>${esc(ok)}</button>`,
      onClose: () => { if (!done) resolve(false); },
    });
    m.el.querySelector('[data-c]').onclick = () => m.close();
    m.el.querySelector('[data-ok]').onclick = () => { done = true; m.close(); resolve(true); };
    m.el.querySelector(focusCancel ? '[data-c]' : '[data-ok]').focus();
  });
}

// Boîte à plusieurs choix : options = [[valeur, libellé, principal?], …] ; renvoie la valeur ('' si fermée)
function choice({ title, message, options }) {
  return new Promise((resolve) => {
    let val = '';
    const m = modal({
      title, boite: true,
      body: `<div style="line-height:1.55">${message}</div>`,
      footer: options.map(([v, l, p], i) => `<button class="btn ${p ? 'primary' : ''}" data-i="${i}">${esc(l)}</button>`).join(''),
      onClose: () => resolve(val),
    });
    $$('[data-i]', m.el).forEach((b) => b.onclick = () => { val = options[Number(b.dataset.i)][0]; m.close(); });
  });
}

// ====================================================================
// ACCUEIL
// ====================================================================
function renderHome(main) {
  setTimeout(async () => { try { const h = avertEcouteHTML(await majLanStatus()); const z = $('#avertEcoute'); if (z) z.innerHTML = h ? `<div style="margin-bottom:14px">${h}</div>` : ''; } catch {} }, 0);
  const today = D.today();
  const nbT = P.list('titulaire').length, nbR = P.list('remplacant').length;
  const aVenir = S.data.contrats.filter((c) => c.fin >= today).sort((a, b) => a.debut.localeCompare(b.debut)).slice(0, 5);
  const h = new Date().getHours();
  main.innerHTML = `
    <div class="page">
      <div class="hero">
        <div><h1>${h < 18 ? 'Bonjour' : 'Bonsoir'}</h1><p>Que souhaitez-vous faire ?</p></div>
        <div class="stats">
          <div class="stat"><b>${nbT}</b><span>titulaires</span></div>
          <div class="stat"><b>${nbR}</b><span>remplaçants</span></div>
          <div class="stat"><b>${S.data.contrats.length}</b><span>contrats</span></div>
        </div>
      </div>
      ${bandeauConflitsHTML()}
      <div id="avertEcoute"></div>
      <div id="tuiles">
        ${(() => { const disp = dispositionTuiles(); return THEMES.map((t) => `<section class="theme ${disp[t.id].length ? '' : 'vide'}" data-theme="${t.id}">
          <div class="section-title theme-titre">${esc(t.titre)}</div>
          <div class="tiles">${disp[t.id].map((id) => tuileHTML(MODULES.find((m) => m.id === id))).join('')}</div></section>`).join(''); })()}
        <p class="muted small tuiles-aide"><span class="aide">Maintenez le clic sur une tuile pour la déplacer.</span>${localStorage.getItem('lbk-tuiles-2') ? ' <button class="link-btn small" data-tuiles-reset>Rétablir la disposition d’origine</button>' : ''}</p>
      </div>
      ${aVenir.length ? `
        <div class="section-title">Remplacements en cours et à venir</div>
        <div class="upcoming">
          ${aVenir.map((c) => `
            <div class="u">
              <div><b>${esc(D.range(c.debut, c.fin))}</b>
                <span class="muted"> — ${esc(nomCtr(c.titulaireId, c.titulaireNom))} remplacé·e par ${esc(nomRemplacant(c))}</span>
                ${c.debut <= today ? ' <span class="tag terre">en cours</span>' : ''}</div>
              <button class="btn sm" data-open="${c.id}">Ouvrir le PDF</button>
            </div>`).join('')}
        </div>` : ''}
    </div>`;
  $$('[data-mod]', main).forEach((b) => b.addEventListener('click', () => {
    const m = MODULES.find((x) => x.id === b.dataset.mod);
    if (m.soon) return toast('Ce module sera ajouté dans une prochaine version.');
    if (m.action) return m.action();
    if (m.view === 'agenda') AGV.onglet = m.onglet || 'agenda';
    go(m.view, m.view === 'contrat' ? { reset: !S.draft || S.draft.done } : {});
  }));
  lierDeplacementTuiles(main);
  $$('[data-open]', main).forEach((b) => b.addEventListener('click', () => openContratFile(S.data.contrats.find((c) => c.id === b.dataset.open))));
}

// ====================================================================
// FICHE PERSONNE (titulaire / remplaçant)
// ====================================================================
const PERSON_FIELDS = [
  ['naissanceDate', 'date de naissance'], ['naissanceLieu', 'lieu de naissance'], ['cdo', 'conseil départemental'],
  ['numeroOrdre', 'n° d’inscription'], ['adresse', 'adresse'], ['email', 'adresse électronique'],
];
function missingFields(p) {
  return PERSON_FIELDS.filter(([k]) => !(k === 'numeroOrdre' && p.transfert) && !String(p[k] || '').trim()).map(([, l]) => l);
}

function openPersonEditor(person, role, onSaved) {
  const isNew = !person;
  const p = person ? structuredClone(person) : { id: uid(), role, civilite: '', prenom: '', nom: '', naissanceDate: '', naissanceLieu: '', cdo: S.data.settings.departement || DEP.DEFAUT, numeroOrdre: '', adresse: '', email: '', transfert: false, signature: '', dossier: '', notes: '' };
  const isT = p.role === 'titulaire';
  const roleLbl = isT ? 'titulaire' : 'remplaçant(e)';

  const m = modal({
    title: isNew ? `Nouveau ${roleLbl}` : `${P.display(p)}`, saisie: true,
    body: `
      <form class="grid2" id="pf" autocomplete="off">
        <div class="field full"><span>Civilité</span>
          <div class="seg">
            <label><input type="radio" name="civilite" value="Madame" ${p.civilite === 'Madame' ? 'checked' : ''}>Madame</label>
            <label><input type="radio" name="civilite" value="Monsieur" ${p.civilite === 'Monsieur' ? 'checked' : ''}>Monsieur</label>
          </div></div>
        <label class="field"><span>Prénom</span><input type="text" name="prenom" value="${esc(p.prenom)}" required></label>
        <label class="field"><span>Nom</span><input type="text" name="nom" value="${esc(p.nom)}" required></label>
        <label class="field"><span>Date de naissance</span><input type="date" name="naissanceDate" value="${esc(p.naissanceDate)}"></label>
        <label class="field"><span>Lieu de naissance</span><input type="text" name="naissanceLieu" value="${esc(p.naissanceLieu)}" placeholder="Ville"></label>
        <label class="field"><span>Conseil départemental de l’ordre <span class="hint">(département d’inscription)</span></span>
          ${depInput('name="cdo"', p.cdo)}</label>
        <label class="field"><span>Numéro d’inscription à l’Ordre</span><input type="text" name="numeroOrdre" value="${esc(p.numeroOrdre)}"></label>
        <label class="check full"><input type="checkbox" name="transfert" ${p.transfert ? 'checked' : ''}>
          <span>Demande d’inscription en cours pour <b>transfert de résidence professionnelle</b> <span class="muted small">(le contrat utilisera la formulation prévue par l’Ordre pour ce cas)</span></span></label>
        <label class="field full"><span>${isT ? 'Adresse professionnelle (cabinet)' : 'Adresse personnelle (« demeurant »)'}</span>
          <textarea name="adresse" rows="3" placeholder="N° et rue&#10;Code postal Ville">${esc(p.adresse)}</textarea></label>
        <label class="field"><span>Adresse électronique</span><input type="email" name="email" value="${esc(p.email)}"></label>
        <label class="field"><span>${isT ? 'Portable <span class="hint">(WhatsApp, depuis l’appli mobile)</span>' : 'Téléphone'}</span><input type="tel" name="telephone" value="${esc(p.telephone || '')}" placeholder="06 12 34 56 78"></label>
        <label class="field full"><span>Surnom <span class="hint">(facultatif — affichage court, par exemple sur le calendrier du planning)</span></span>
          <input type="text" name="surnom" maxlength="20" value="${esc(p.surnom || '')}" placeholder="ex. ${esc((p.prenom || 'Marie').split(/[ -]/)[0])}" style="max-width:240px"></label>
        ${avChampHTML()}
        ${isT ? `
          <div class="field full"><span>Couleur <span class="hint">(planning des absences et soins à domicile)</span></span>
            <div class="coul-choix" id="coulChoix"></div></div>
          <div class="field full"><span>Dossier de rangement des contrats de ce titulaire</span>
            <div class="row"><input type="text" name="dossier" value="${esc(p.dossier)}" readonly placeholder="Par défaut : ${esc(defaultDirLabel(p))}" style="flex:1">
              <button type="button" class="btn sm" data-dir>Choisir…</button>
              <button type="button" class="btn sm" data-dir-reset>Par défaut</button></div></div>` : ''}
        <div class="field full" ${isT ? '' : 'style="display:none"'}><span>Signature <span class="hint">(image PNG/JPG ou tracé à la souris — ajoutée au PDF si cochée)</span></span>
          <div class="sig-zone">
            <div class="sig-preview" id="sigPrev"></div>
            <div style="display:flex;flex-direction:column;gap:6px">
              <button type="button" class="btn sm" data-draw>Dessiner…</button>
              <label class="btn sm" style="justify-content:center">Importer une image<input type="file" accept="image/png,image/jpeg" hidden data-file></label>
              <button type="button" class="btn sm danger" data-sigdel>Supprimer</button>
            </div>
          </div>
          <div class="pad-wrap" id="padWrap" hidden>
            <div class="pad-line"><canvas class="pad" id="pad"></canvas></div>
            <div class="row" style="margin-top:8px;justify-content:flex-end">
              <button type="button" class="btn sm" data-padclear>Effacer</button>
              <button type="button" class="btn sm primary" data-padok>Utiliser ce tracé</button></div>
          </div></div>
        ${isT ? `<div class="field full"><span>Paraphe <span class="hint">(initiales en bas de chaque page du contrat, si coché à la génération)</span></span>
          <div class="row"><input type="text" name="paraphe" maxlength="8" value="${esc(p.paraphe || '')}" placeholder="${esc(initiales(p))}" style="width:110px">
            <button type="button" class="btn sm" data-paraph-auto>Mes initiales</button>
            <span class="paraphe-apercu" id="paraphPrev"></span></div></div>` : ''}
        <label class="field full"><span>Notes <span class="hint">(internes, n’apparaissent pas sur le contrat)</span></span>
          <textarea name="notes" rows="2">${esc(p.notes)}</textarea></label>
      </form>`,
    footer: `${!isNew ? `<button class="btn danger" data-del>Supprimer</button><button class="btn" data-arch style="margin-right:auto">${p.archive ? 'Restaurer' : 'Archiver'}</button>` : ''}
      <button class="btn" data-cancel>Annuler</button><button class="btn primary" data-save>Enregistrer</button>`,
  });
  const f = $('#pf', m.el);
  avChampLier(m.el, p, m.fen);
  bindDep(f.cdo);
  bindCaps(f.prenom, 'prenom'); bindCaps(f.nom, 'nom'); bindCaps(f.naissanceLieu, 'ville'); bindCaps(f.adresse, 'adresse');
  f.telephone.onblur = () => { f.telephone.value = telFormat(f.telephone.value); };
  const drawSig = () => { $('#sigPrev', m.el).innerHTML = p.signature ? `<img src="${p.signature}">` : 'Aucune signature'; };
  drawSig();
  if (isT) {
    const apercu = () => { const v = f.paraphe.value.trim(); $('#paraphPrev', m.el).textContent = v; $('#paraphPrev', m.el).hidden = !v; };
    f.paraphe.oninput = apercu;
    $('[data-paraph-auto]', m.el).onclick = () => { f.paraphe.value = initiales({ prenom: f.prenom.value, nom: f.nom.value }); apercu(); };
    apercu();
  }

  // Couleur : choix dans la palette ou couleur personnalisée ; en cas de conflit, échange proposé
  let couleur = null, couleurInitiale = null, couleurChoisie = false, echange = null;
  const proprietaire = (c) => {
    const map = couleursTitulaires();
    return P.list('titulaire').find((t) => t.id !== p.id && (map[t.id] || '').toLowerCase() === c.toLowerCase()) || null;
  };
  const pastille = (c) => `<i class="coul-mini" style="--c:${c}"></i>`;
  const dessinerCouleurs = () => {
    const h2 = $('header h2', m.el);
    let dot = $('.fiche-coul', h2);
    if (!dot) { dot = document.createElement('i'); dot.className = 'fiche-coul'; dot.title = 'Couleur du titulaire'; h2.prepend(dot); }
    dot.style.setProperty('--c', couleur);
    const cases = [...PLAN_COULEURS];
    if (!cases.includes(couleur)) cases.push(couleur);
    $('#coulChoix', m.el).innerHTML = cases.map((c) => {
      const o = proprietaire(c);
      return `<button type="button" class="coul ${c === couleur ? 'sel' : ''}" style="--c:${c}" data-coul="${c}"
        title="${c === couleur ? 'Couleur de ce titulaire' : o ? 'Utilisée par ' + esc(nomCourt(o)) : 'Libre'}">${o && c !== couleur ? esc(initiales(o)) : c === couleur ? '✓' : ''}</button>`;
    }).join('') + `<label class="coul-perso" title="Autre couleur"><input type="color" value="${couleur}" data-coulperso><span>Autre…</span></label>
      ${echange ? `<span class="small muted">${pastille(echange.couleur)} sera donnée à ${esc(nomCourt(P.get(echange.id)))}</span>` : ''}`;
    $$('[data-coul]', m.el).forEach((b) => b.onclick = () => choisirCouleur(b.dataset.coul));
    $('[data-coulperso]', m.el).onchange = (e) => choisirCouleur(e.target.value.toLowerCase());
  };
  const choisirCouleur = async (c) => {
    if (c === couleur) return;
    const o = proprietaire(c);
    if (o) {
      const ok = await ask({
        title: 'Couleur déjà utilisée',
        message: `${pastille(c)} Cette couleur est celle de <b>${esc(nomCourt(o))}</b>.<br><br>
          Lui attribuer la couleur de ${esc(P.display(p) !== '—' && p.nom ? P.display(p) : 'ce titulaire')} ${pastille(couleurInitiale)} à la place ?`,
        ok: 'Oui, échanger les couleurs', cancel: 'Non',
      });
      if (!ok) return dessinerCouleurs();
      echange = { id: o.id, couleur: couleurInitiale };
    } else echange = null;
    couleur = c; couleurChoisie = true;
    dessinerCouleurs();
  };
  if (isT) {
    const map = couleursTitulaires();
    couleur = couleurInitiale = (!isNew && map[p.id]) || PLAN_COULEURS.find((c) => !Object.values(map).includes(c)) || PLAN_COULEURS[0];
    dessinerCouleurs();
  }

  if (isT) {
    $('[data-dir]', m.el).onclick = async () => {
      const d = await api.chooseDir({ title: `Dossier des contrats de ${P.display(p)}`, defaultPath: p.dossier || S.data.settings.rootDir || undefined });
      if (d) f.dossier.value = d;
    };
    $('[data-dir-reset]', m.el).onclick = () => { f.dossier.value = ''; };
  }

  // Import d'image : redimensionnée (largeur max 900 px) pour garder un annuaire léger
  $('[data-file]', m.el).onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Marges blanches ou transparentes retirées : la signature occupe tout le cadre (écran et PDF)
        const src = document.createElement('canvas');
        src.width = img.width; src.height = img.height;
        const g = src.getContext('2d');
        g.drawImage(img, 0, 0);
        const px = g.getImageData(0, 0, src.width, src.height).data;
        let x0 = src.width, y0 = src.height, x1 = -1, y1 = -1;
        for (let y = 0; y < src.height; y++) {
          for (let x = 0; x < src.width; x++) {
            const i = (y * src.width + x) * 4;
            if (px[i + 3] > 40 && (px[i] < 200 || px[i + 1] < 200 || px[i + 2] < 200)) {
              if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            }
          }
        }
        if (x1 < 0) { x0 = 0; y0 = 0; x1 = src.width - 1; y1 = src.height - 1; } // image sans trait détecté : gardée telle quelle
        const marge = Math.round(Math.max(x1 - x0, y1 - y0) * 0.03);
        x0 = Math.max(0, x0 - marge); y0 = Math.max(0, y0 - marge);
        x1 = Math.min(src.width - 1, x1 + marge); y1 = Math.min(src.height - 1, y1 + marge);
        const w = x1 - x0 + 1, h = y1 - y0 + 1;
        const k = Math.min(1, 900 / w);
        const c = document.createElement('canvas');
        c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext('2d').drawImage(src, x0, y0, w, h, 0, 0, c.width, c.height);
        p.signature = c.toDataURL('image/png');
        drawSig();
      };
      img.src = rd.result;
    };
    rd.readAsDataURL(file);
  };
  $('[data-sigdel]', m.el).onclick = () => { p.signature = ''; drawSig(); };

  let pad = null;
  $('[data-draw]', m.el).onclick = () => {
    $('#padWrap', m.el).hidden = false;
    if (!pad) pad = setupPad($('#pad', m.el));
  };
  $('[data-padclear]', m.el).onclick = () => pad && pad.clear();
  $('[data-padok]', m.el).onclick = () => {
    const url = pad && pad.export();
    if (!url) return toast('Le tracé est vide.');
    p.signature = url; drawSig();
    $('#padWrap', m.el).hidden = true; pad.clear();
  };

  $('[data-cancel]', m.el).onclick = () => m.close();
  if (!isNew) {
    $('[data-arch]', m.el).onclick = async () => {
      const cible = P.get(p.id);
      if (!cible) return;
      if (await archiverPersonne(cible, !cible.archive)) { m.close(); onSaved && onSaved(cible); render(); }
    };
    $('[data-del]', m.el).onclick = async () => {
      const n = S.data.contrats.filter((c) => c.titulaireId === p.id || c.remplacantId === p.id).length;
      const ok = await ask({ title: 'Supprimer de l’annuaire ?', message: `${esc(P.display(p))} sera retiré(e) de l’annuaire.${n ? `<br><br>Les ${n} contrat(s) de l’historique et leurs PDF sont conservés.` : ''}`, ok: 'Supprimer', danger: true });
      if (!ok) return;
      S.data.personnes = S.data.personnes.filter((x) => x.id !== p.id);
      if (S.draft) { if (S.draft.titulaireId === p.id) S.draft.titulaireId = ''; if (S.draft.remplacantId === p.id) S.draft.remplacantId = ''; }
      await persist(); m.close(); onSaved && onSaved(null); render();
    };
  }
  $('[data-save]', m.el).onclick = async () => {
    const fd = new FormData(f);
    for (const k of ['prenom', 'nom', 'naissanceDate', 'naissanceLieu', 'cdo', 'numeroOrdre', 'adresse', 'email', 'notes', 'dossier', 'paraphe', 'telephone', 'surnom']) {
      if (fd.has(k)) p[k] = String(fd.get(k) || '').trim();
    }
    if (p.telephone) p.telephone = telFormat(p.telephone);
    // Les remplaçants signent et paraphent eux-mêmes chaque contrat
    if (!isT) { delete p.signature; delete p.paraphe; }
    if (!p.surnom) delete p.surnom;
    if (!p.avatar) delete p.avatar;
    p.prenom = CAP.prenom(p.prenom); p.nom = CAP.nom(p.nom);
    p.naissanceLieu = CAP.ville(p.naissanceLieu); p.adresse = CAP.adresse(p.adresse); p.cdo = DEP.canon(p.cdo);
    p.civilite = fd.get('civilite') || '';
    p.transfert = !!fd.get('transfert');
    if (!p.nom || !p.prenom) return toast('Le nom et le prénom sont obligatoires.', 'err');
    if (!p.civilite) return toast('Choisissez Madame ou Monsieur.', 'err');
    if (isT && couleurChoisie) {
      // Les couleurs automatiques des autres titulaires sont figées, pour qu'elles ne changent pas
      const map = couleursTitulaires();
      for (const t of S.data.personnes) if (t.role === 'titulaire' && t.id !== p.id && !t.couleur && map[t.id]) t.couleur = map[t.id];
      p.couleur = couleur;
      const o = echange && S.data.personnes.find((x) => x.id === echange.id);
      if (o) o.couleur = echange.couleur;
    }
    const i = S.data.personnes.findIndex((x) => x.id === p.id);
    if (i >= 0) S.data.personnes[i] = p; else S.data.personnes.push(p);
    await persist();
    m.close();
    toast(isNew ? `${P.display(p)} ajouté(e) à l’annuaire.` : 'Fiche enregistrée.', 'ok');
    onSaved && onSaved(p);
  };
  setTimeout(() => f.prenom.focus(), 30);
}

function defaultDirLabel(p) {
  const root = S.data.settings.rootDir || '(dossier principal à définir)';
  return `${root}\\${P.folderName(p) || 'Nom du titulaire'}`;
}

// Zone de signature à la souris / au stylet
function setupPad(canvas) {
  const dpr = window.devicePixelRatio || 1;
  const r = canvas.getBoundingClientRect();
  canvas.width = r.width * dpr; canvas.height = r.height * dpr;
  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#14213d';
  let drawing = false, last = null, empty = true;
  const pos = (e) => { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top, p: e.pressure || 0.5 }; };
  canvas.addEventListener('pointerdown', (e) => { drawing = true; last = pos(e); canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drawing) return;
    const pt = pos(e);
    ctx.lineWidth = 1.6 + pt.p * 1.6;
    ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(pt.x, pt.y); ctx.stroke();
    last = pt; empty = false;
  });
  const up = () => { drawing = false; };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointerleave', up);
  return {
    clear() { ctx.clearRect(0, 0, canvas.width, canvas.height); empty = true; },
    // Exporte le tracé recadré au plus juste (fond transparent)
    export() {
      if (empty) return null;
      const { width: w, height: h } = canvas;
      const data = ctx.getImageData(0, 0, w, h).data;
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] > 0) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      }
      const pad = 8 * dpr;
      x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w, x1 + pad); y1 = Math.min(h, y1 + pad);
      const out = document.createElement('canvas');
      out.width = x1 - x0; out.height = y1 - y0;
      out.getContext('2d').drawImage(canvas, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
      return out.toDataURL('image/png');
    },
  };
}

// ====================================================================
// NOUVEAU CONTRAT
// ====================================================================
function newDraft(opts = {}) {
  const d = {
    titulaireId: '', remplacantId: '', debut: '', fin: '',
    retro: '', dateVersement: '', rayon: '', cdoConciliation: '', penalite: '',
    faitLe: D.today(), faitA: '', signT: true, signR: true, paraphT: true, versMode: '1m',
    touched: {}, done: false, memo: null,
  };
  if (opts.titulaireId) d.titulaireId = opts.titulaireId;
  if (opts.remplacantId) d.remplacantId = opts.remplacantId;
  if (opts.debut) { d.debut = opts.debut; d.fin = finContrat(opts.fin || ''); } // « Faire le contrat » depuis une absence du planning
  else if (!opts.from) proposerAbsence(d);
  if (opts.from) { // « Refaire » depuis l'historique : contrat repris à l'identique (dates comprises), on ne change que ce qu'on veut
    const c = opts.from;
    if (P.get(c.titulaireId)) d.titulaireId = c.titulaireId;
    if (P.get(c.remplacantId)) d.remplacantId = c.remplacantId;
    Object.assign(d, {
      debut: c.debut || '', fin: c.fin || '', faitLe: c.faitLe || d.faitLe,
      retro: c.retro || '', rayon: c.rayon || '', cdoConciliation: c.cdoConciliation || '', penalite: c.penalite || '',
      faitA: c.faitA || '',
      versMode: c.dateVersement && c.fin ? `j:${D.diffDays(c.fin, c.dateVersement)}` : '1m',
    });
    // Date limite de versement reprise telle quelle (elle suit la fin si on change la fin)
    d.dateVersement = c.dateVersement || versementFrom(d.fin, d.versMode);
    d.touched = { retro: true, rayon: true, cdoConciliation: true, penalite: true, faitA: true, dateVersement: true };
  }
  autoFill(d);
  return d;
}

// Titulaire choisi sans période : première absence à venir du planning (pas encore remplacée)
function proposerAbsence(d) {
  if (!d.titulaireId || d.debut) return;
  const a = absencesAVenir(d.titulaireId)[0];
  if (a) { d.debut = a.debut; d.fin = finContrat(a.fin); d.periodeProposee = true; }
}

// Week-end compris dans le contrat : une absence du planning finit souvent un vendredi ; le contrat peut aller
// jusqu'au dimanche qui suit. Choix fait dans la période du contrat, retenu pour les contrats suivants.
const vendrediAuDimanche = (iso) => (iso && D.parse(iso).getDay() === 5 ? D.addDays(iso, 2) : iso);
const finContrat = (fin) => (S.data.settings.contratWeekend ? vendrediAuDimanche(fin) : fin);
const memeFin = (absFin, fin) => fin === absFin || fin === vendrediAuDimanche(absFin);

function lastContrat(pred) {
  return S.data.contrats.filter(pred).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0] || null;
}

// Délai de versement de la rétrocession, mémorisé sous forme de règle :
// '15' (fin + 15 j), '1m' (fin + 1 mois), 'eom' (fin du mois suivant), 'j:N' (fin + N jours)
function versementFrom(fin, mode) {
  if (!fin) return '';
  if (mode === '15') return D.addDays(fin, 15);
  if (mode === 'eom') return D.endOfNextMonth(fin);
  if (mode && mode.startsWith('j:')) return D.addDays(fin, Number(mode.slice(2)) || 0);
  return D.addMonths(fin, 1);
}

// Conditions mémorisées : d'abord celles du binôme titulaire + remplaçant, sinon celles du titulaire.
// Repli sur l'historique pour les contrats créés avant la mémorisation.
function memoFor(d) {
  const m = S.data.memo || {};
  if (!d.titulaireId) return null;
  const pair = d.remplacantId && m[`${d.titulaireId}|${d.remplacantId}`];
  if (pair) return { ...pair, source: 'pair' };
  if (m[d.titulaireId]) return { ...m[d.titulaireId], source: 'titulaire' };
  const c = lastContrat((x) => x.titulaireId === d.titulaireId && x.remplacantId === d.remplacantId)
    || lastContrat((x) => x.titulaireId === d.titulaireId);
  if (!c) return null;
  return { ...c, versMode: `j:${D.diffDays(c.fin, c.dateVersement || D.addMonths(c.fin, 1))}`, source: c.remplacantId === d.remplacantId ? 'pair' : 'titulaire' };
}

function rememberConditions(d) {
  const T = P.get(d.titulaireId), R = P.get(d.remplacantId);
  const memo = {
    retro: d.retro, rayon: d.rayon, penalite: d.penalite, cdoConciliation: d.cdoConciliation,
    faitA: d.faitA, versMode: d.versMode, signT: d.signT, signR: d.signR, paraphT: d.paraphT,
    remplacantNom: P.display(R), titulaireNom: P.display(T), debut: d.debut, fin: d.fin, savedAt: new Date().toISOString(),
  };
  S.data.memo = S.data.memo || {};
  S.data.memo[d.titulaireId] = memo;
  S.data.memo[`${d.titulaireId}|${d.remplacantId}`] = memo;
}

// Pré-remplit les champs non modifiés à la main : conditions mémorisées, puis paramètres par défaut
function autoFill(d) {
  const T = P.get(d.titulaireId);
  const st = S.data.settings;
  const ref = memoFor(d);
  d.memo = ref;
  const set = (k, val) => { if (!d.touched[k]) d[k] = val ?? ''; };
  set('retro', ref?.retro || st.retro);
  set('rayon', ref?.rayon || st.rayon);
  set('penalite', ref?.penalite || '');
  set('cdoConciliation', ref?.cdoConciliation || T?.cdo || st.departement || '');
  set('faitA', ref?.faitA || st.faitA || P.ville(T) || '');
  if (!d.touched.signT && ref && typeof ref.signT === 'boolean') d.signT = ref.signT;
  if (!d.touched.paraphT && ref && typeof ref.paraphT === 'boolean') d.paraphT = ref.paraphT;
  if (!d.touched.signR && ref && typeof ref.signR === 'boolean' && ref.source === 'pair') d.signR = ref.signR;
  if (!d.touched.dateVersement) {
    d.versMode = ref?.versMode || '1m';
    d.dateVersement = versementFrom(d.fin, d.versMode);
  }
}

// Ignore les conditions mémorisées pour ce contrat et repart des valeurs par défaut (Paramètres)
function resetToDefaults(d) {
  const T = P.get(d.titulaireId);
  const st = S.data.settings;
  Object.assign(d, {
    retro: st.retro || '', rayon: st.rayon || '', penalite: '', cdoConciliation: T?.cdo || st.departement || '',
    faitA: st.faitA || P.ville(T) || '', versMode: '1m', signT: true, signR: true, paraphT: true, memo: null,
  });
  d.dateVersement = versementFrom(d.fin, d.versMode);
  ['retro', 'rayon', 'penalite', 'cdoConciliation', 'faitA', 'dateVersement', 'signT', 'signR'].forEach((k) => { d.touched[k] = true; });
}

function pairStats(tId, rId, excludeId) {
  const list = S.data.contrats.filter((c) => c.titulaireId === tId && c.remplacantId === rId && c.id !== excludeId);
  const jours = list.reduce((s, c) => s + D.diffDays(c.debut, c.fin) + 1, 0);
  return { n: list.length, jours };
}

function habituels(tId) {
  const seen = new Set(), out = [];
  S.data.contrats.filter((c) => c.titulaireId === tId).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .forEach((c) => { if (!seen.has(c.remplacantId) && P.get(c.remplacantId)) { seen.add(c.remplacantId); out.push(P.get(c.remplacantId)); } });
  return out.slice(0, 6).sort((a, b) => norm(nomCourt(a)).localeCompare(norm(nomCourt(b))));
}

// Nom du contrat : « rempla <surnom du remplaçant> pour <surnom du titulaire> <Mois> <AA> - à signer.pdf »
// (mois et année du début du remplacement ; prénom si la personne n'a pas de surnom)
const surnomFichier = (p) => (p.surnom && p.surnom.trim()) || p.prenom || P.label(p);
function fileNameFor(d) {
  const T = P.get(d.titulaireId), R = P.get(d.remplacantId);
  const mois = d.debut ? MOIS[Number(d.debut.slice(5, 7)) - 1] : '';
  const quand = d.debut ? mois.charAt(0).toUpperCase() + mois.slice(1) + ' ' + d.debut.slice(2, 4) : '[Mois] [AA]';
  return cleanName(`rempla ${R ? surnomFichier(R) : '[Remplaçant]'} pour ${T ? surnomFichier(T) : '[Titulaire]'} ${quand} - à signer`) + '.pdf';
}

function renderContrat(main) {
  const d = S.draft;
  main.innerHTML = `
    <div class="page">
      <div class="page-head">
        <div><h1>Contrat de remplacement</h1>
          <div class="muted" style="margin-top:4px">D’après le contrat-type du Conseil national de l’ordre des masseurs-kinésithérapeutes (version du 28/03/2023)</div></div>
        <button class="btn" data-reset>Nouveau contrat vierge</button>
      </div>
      <div class="contrat-layout">
        <div>
          <section class="card"><h3><span class="step">1</span>Titulaire remplacé</h3>
            <div class="row"><select id="selT"></select><button class="btn" data-new="titulaire">+ Nouveau titulaire</button></div>
            <div id="cardT"></div></section>

          <section class="card"><h3><span class="step">2</span>Remplaçant</h3>
            <div class="row"><select id="selR"></select><button class="btn" data-new="remplacant">+ Nouveau remplaçant</button></div>
            <div id="habituels"></div>
            <div id="cardR"></div></section>

          <section class="card"><h3><span class="step">3</span>Période de remplacement</h3>
            <div id="periodSummary"></div>
            <div id="cal"></div>
            <div class="period-inputs">
              <label class="field"><span>Début</span><input type="date" id="debut" value="${esc(d.debut)}"></label>
              <label class="field"><span>Fin</span><input type="date" id="fin" value="${esc(d.fin)}"></label>
            </div>
            <div id="periodNotes"></div></section>

          <section class="card"><h3><span class="step">4</span>Conditions financières et clauses</h3>
            <div id="memoNotice"></div>
            <div class="grid2">
              <label class="field"><span>Rétrocession au remplaçant <span class="hint">(art. 6)</span></span>
                <div class="suffix"><input type="number" min="0" max="100" step="0.5" id="retro" value="${esc(d.retro)}"><em>%</em></div></label>
              <div class="field"><span>Versement de la rétrocession avant le <span class="hint">(art. 6)</span></span>
                <input type="date" id="dateVersement" value="${esc(d.dateVersement)}">
                <div class="chips" id="versChips">
                  <button type="button" class="chip" data-vers="15">Fin + 15 j</button>
                  <button type="button" class="chip" data-vers="1m">Fin + 1 mois</button>
                  <button type="button" class="chip" data-vers="eom">Fin du mois suivant</button>
                </div></div>
              <label class="field"><span>Rayon de non-installation <span class="hint">(art. 9)</span></span>
                <div class="suffix"><input type="number" min="0" step="0.5" id="rayon" value="${esc(d.rayon)}"><em>km</em></div></label>
              <label class="field"><span>Conciliation : conseil départemental de <span class="hint">(art. 10)</span></span>
                ${depInput('id="cdoConciliation"', d.cdoConciliation)}</label>
              <label class="field"><span>Clause pénale de non-installation <span class="hint">(facultative, art. 9)</span></span>
                <div class="suffix"><input type="number" min="0" step="1" id="penalite" value="${esc(d.penalite)}" placeholder="aucune"><em>€</em></div></label>
            </div>
          </section>

          <section class="card"><h3><span class="step">5</span>Signature</h3>
            <div class="grid2">
              <label class="field"><span>Fait le</span><input type="date" id="faitLe" value="${esc(d.faitLe)}"></label>
              <label class="field"><span>À</span><input type="text" id="faitA" value="${esc(d.faitA)}" placeholder="Ville"></label>
            </div>
            <div id="sigChecks" style="margin-top:14px;display:grid;gap:8px"></div>
          </section>
        </div>

        <aside class="aside"><div class="card recap" id="recap"></div></aside>
      </div>
    </div>`;

  // Sélecteurs de personnes
  const fillSelect = (sel, role, val) => {
    const list = P.list(role, { court: true });
    sel.innerHTML = `<option value="">${list.length ? '— Choisir dans l’annuaire —' : '— Annuaire vide : créez une fiche —'}</option>` +
      list.map((p) => `<option value="${p.id}" ${p.id === val ? 'selected' : ''}>${esc(nomMenu(p, list))}${p.cdo ? ` — ${esc(p.cdo)}` : ''}</option>`).join('');
  };
  fillSelect($('#selT'), 'titulaire', d.titulaireId);
  fillSelect($('#selR'), 'remplacant', d.remplacantId);

  const choose = (role, id) => {
    if (role === 'titulaire') {
      d.titulaireId = id;
      if (d.periodeProposee) { d.debut = ''; d.fin = ''; d.periodeProposee = false; }
      proposerAbsence(d);
    } else d.remplacantId = id;
    autoFill(d);
    renderContrat(main);
  };
  $('#selT').onchange = (e) => choose('titulaire', e.target.value);
  $('#selR').onchange = (e) => choose('remplacant', e.target.value);
  $$('[data-new]', main).forEach((b) => b.onclick = () => openPersonEditor(null, b.dataset.new, (p) => p && choose(b.dataset.new, p.id)));
  $('[data-reset]', main).onclick = async () => {
    if (d.titulaireId || d.remplacantId || d.debut) {
      if (!await ask({ title: 'Repartir de zéro ?', message: 'Les informations saisies pour ce contrat seront effacées (l’annuaire n’est pas modifié).', ok: 'Effacer' })) return;
    }
    go('contrat', { reset: true });
  };

  renderPersonCard('T');
  renderPersonCard('R');
  renderHabituels();

  // Calendrier
  S.calendar = new RangeCalendar($('#cal'), {
    start: d.debut || null, end: d.fin || null,
    busy: busyPeriods(d.titulaireId),
    onChange: (a, b) => { setPeriod(a, b || ''); },
  });
  $('#debut').onchange = (e) => { const a = e.target.value; setPeriod(a, d.fin && d.fin >= a ? d.fin : ''); S.calendar.set(d.debut || null, d.fin || null); };
  $('#fin').onchange = (e) => { const b = e.target.value; if (d.debut && b && b < d.debut) { toast('La fin doit être après le début.', 'err'); e.target.value = d.fin; return; } setPeriod(d.debut, b); S.calendar.set(d.debut || null, d.fin || null); };

  // Département (corrigé avant les autres écouteurs) et ville avec majuscules
  bindDep($('#cdoConciliation'));
  bindCaps($('#faitA'), 'ville');

  // Champs simples
  for (const k of ['retro', 'dateVersement', 'rayon', 'cdoConciliation', 'penalite', 'faitLe', 'faitA']) {
    $('#' + k).addEventListener('input', (e) => {
      d[k] = e.target.value; d.touched[k] = true;
      // Date saisie à la main : on retient l'écart avec la fin du remplacement
      if (k === 'dateVersement') { d.versMode = d.fin && d.dateVersement ? `j:${D.diffDays(d.fin, d.dateVersement)}` : d.versMode; markVersChips(); }
      renderRecap();
    });
  }
  $$('[data-vers]', main).forEach((b) => b.onclick = () => {
    d.versMode = b.dataset.vers;
    d.touched.dateVersement = true;
    d.dateVersement = versementFrom(d.fin, d.versMode);
    $('#dateVersement').value = d.dateVersement;
    markVersChips();
    renderRecap();
  });
  markVersChips();
  renderMemoNotice();

  renderPeriod();
  renderSigChecks();
  renderRecap();
}

function markVersChips() {
  const mode = S.draft.versMode;
  $$('[data-vers]').forEach((b) => b.classList.toggle('on', b.dataset.vers === mode));
}

function renderMemoNotice() {
  const d = S.draft;
  const el = $('#memoNotice');
  if (!el) return;
  const m = d.memo;
  if (!m) {
    el.innerHTML = d.titulaireId
      ? '<div class="notice info aide" style="margin:-4px 0 14px">Premier contrat pour ce titulaire : les conditions saisies ici seront mémorisées et proposées au prochain remplacement.</div>'
      : '';
    return;
  }
  const quand = m.debut && m.fin ? ` (${esc(D.range(m.debut, m.fin))})` : '';
  const qui = m.source === 'pair'
    ? `du dernier remplacement de ${esc(nomCtr(m.titulaireId || d.titulaireId, m.titulaireNom))} par ${esc(nomCtr(m.remplacantId || d.remplacantId, m.remplacantNom))}`
    : `du dernier contrat de ${esc(nomCtr(m.titulaireId || d.titulaireId, m.titulaireNom))}, avec ${esc(nomCtr(m.remplacantId, m.remplacantNom))}`;
  el.innerHTML = `<div class="notice info" style="margin:-4px 0 14px;display:flex;justify-content:space-between;gap:10px;align-items:center">
      <span>Conditions reprises ${qui}${quand}.</span>
      <button class="link-btn" data-memoreset style="white-space:nowrap">Valeurs par défaut</button></div>`;
  $('[data-memoreset]', el).onclick = () => { resetToDefaults(d); renderContrat($('#main')); toast('Valeurs par défaut appliquées à ce contrat.'); };
}

// Contrat en préparation : le remplaçant est-il déjà pris chez un autre titulaire ? (contrôle dans planning.js)
// « Refaire » un contrat de l'historique : ce contrat-là n'est pas compté.
function conflitsContrat(d) {
  if (!d.remplacantId || !d.titulaireId || !d.debut || !d.fin) return [];
  return conflitsPour({ cle: cleRemplacant(d.remplacantId), titulaireId: d.titulaireId, debut: d.debut, fin: d.fin, contratId: d.refaitId || '' });
}

function busyPeriods(tId) {
  if (!tId) return [];
  return S.data.contrats.filter((c) => c.titulaireId === tId).map((c) => ({ debut: c.debut, fin: c.fin, label: nomRemplacant(c) }));
}

function setPeriod(a, b) {
  const d = S.draft;
  d.debut = a || ''; d.fin = b || ''; d.periodeProposee = false;
  $('#debut').value = d.debut; $('#fin').value = d.fin;
  // La règle de versement (mémorisée ou choisie) suit la nouvelle date de fin
  d.dateVersement = versementFrom(d.fin, d.versMode);
  $('#dateVersement').value = d.dateVersement;
  renderPeriod();
  renderRecap();
}

function renderPeriod() {
  const d = S.draft;
  const el = $('#periodSummary');
  if (!d.debut) {
    el.innerHTML = '<div class="period-summary empty"><span class="ps-main">Cliquez sur le premier jour, puis sur le dernier jour du remplacement.</span></div>';
  } else if (!d.fin) {
    el.innerHTML = `<div class="period-summary"><span class="ps-main">${esc(D.range(d.debut))}</span><span class="ps-sub">Cliquez maintenant sur le dernier jour</span></div>`;
  } else {
    const n = D.diffDays(d.debut, d.fin) + 1;
    const sem = n >= 7 ? ` · ${(n / 7).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} semaine${n >= 14 ? 's' : ''}` : '';
    el.innerHTML = `<div class="period-summary"><span class="ps-main">${esc(D.range(d.debut, d.fin))}</span><span class="ps-sub">${n} jour${n > 1 ? 's' : ''}${sem}</span></div>`;
  }

  const notes = [];
  const abs = d.titulaireId ? absencesAVenir(d.titulaireId) : [];
  if (abs.length) {
    notes.push(`<div class="notice info"><div>${d.periodeProposee ? 'Période proposée d’après le <b>planning des absences</b>. Autres absences prévues :' : 'Absences prévues au planning pour ce titulaire :'}</div>
      <div class="chips" style="margin-top:6px">${abs.slice(0, 6).map((a) => `<button type="button" class="chip ${a.debut === d.debut && memeFin(a.fin, d.fin) ? 'on' : ''}" data-abs="${a.debut}|${a.fin}">${esc(D.range(a.debut, a.fin))}${a.motif ? ' · ' + esc(a.motif) : ''}</button>`).join('')}</div></div>`);
  }
  if (d.debut && d.fin) {
    // Case « samedi et dimanche » : fin un vendredi (on peut prolonger) ou un dimanche (on peut revenir au vendredi)
    const jf = D.parse(d.fin).getDay();
    const vendredi = jf === 5 ? d.fin : jf === 0 && D.addDays(d.fin, -2) >= d.debut ? D.addDays(d.fin, -2) : '';
    if (vendredi) notes.push(`<label class="check" style="margin:10px 0"><input type="checkbox" id="perWeekend" ${jf === 0 ? 'checked' : ''}>
      <span><b>Inclure le samedi et le dimanche</b> <span class="muted">— contrat jusqu’au ${esc(D.dayShort(D.addDays(vendredi, 2)))} au lieu du ${esc(D.dayShort(vendredi))}</span></span></label>`);
    const hol = D.holidaysBetween(d.debut, d.fin);
    if (hol.length) notes.push(`<div class="notice terre">Jour${hol.length > 1 ? 's' : ''} férié${hol.length > 1 ? 's' : ''} inclus : ${hol.map((h) => `${esc(h.name)} (${D.dayShort(h.iso)})`).join(', ')}.</div>`);
    const conf = conflitsContrat(d);
    if (conf.length) notes.push(`<div class="notice alerte">${alerteConflitsHTML(nomCourt(P.get(d.remplacantId)), conf)}</div>`);
    const overlap = busyPeriods(d.titulaireId).filter((b) => b.debut <= d.fin && b.fin >= d.debut);
    if (overlap.length) notes.push(`<div class="notice warn">Attention : cette période chevauche un contrat déjà établi pour ce titulaire (${overlap.map((o) => `${esc(D.range(o.debut, o.fin))} avec ${esc(o.label)}`).join(' ; ')}).</div>`);
    if (d.titulaireId && d.remplacantId) {
      const st = pairStats(d.titulaireId, d.remplacantId);
      const total = st.jours + D.diffDays(d.debut, d.fin) + 1;
      if (total >= 90) notes.push(`<div class="notice warn">Cumul de remplacement entre ces deux confrères : <b>${total} jours</b> (≥ 3 mois). La clause de non-installation de l’article 9 s’appliquera à la fin de ce contrat.</div>`);
      else if (st.n) notes.push(`<div class="notice info">Cumul avec ce titulaire, contrat compris : ${total} jours sur ${st.n + 1} remplacements. L’article 9 (non-installation) ne s’applique qu’à partir de 3 mois cumulés.</div>`);
    }
  }
  $('#periodNotes').innerHTML = notes.join('');
  $$('#periodNotes [data-abs]').forEach((b) => b.onclick = () => {
    const [x, y0] = b.dataset.abs.split('|'), y = finContrat(y0);
    setPeriod(x, y); S.calendar.set(x, y);
  });
  const we = $('#perWeekend');
  if (we) we.onchange = () => {
    const f = we.checked ? D.addDays(d.fin, 2) : D.addDays(d.fin, -2);
    S.data.settings.contratWeekend = we.checked; // retenu pour les prochains contrats faits depuis le planning
    persist();
    setPeriod(d.debut, f); S.calendar.set(d.debut, f);
  };
}

function renderPersonCard(which) {
  const d = S.draft;
  const p = P.get(which === 'T' ? d.titulaireId : d.remplacantId);
  const el = $('#card' + which);
  if (!p) { el.innerHTML = ''; return; }
  const miss = missingFields(p);
  el.innerHTML = `
    <div class="person-card">
      <div>
        <div class="pn">${esc(p.civilite)} ${esc(P.display(p))}</div>
        <div class="pl">
          ${p.cdo ? `CDO ${esc(p.cdo)}` : ''}${p.transfert ? ' · <span class="tag terre">transfert en cours</span>' : p.numeroOrdre ? ` · n° ${esc(p.numeroOrdre)}` : ''}<br>
          ${esc((p.adresse || '').replace(/\n/g, ', '))}${p.email ? ` · ${esc(p.email)}` : ''}
        </div>
        ${miss.length ? `<div class="missing">À compléter : ${esc(miss.join(', '))}</div>` : ''}
      </div>
      <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
        ${p.role !== 'titulaire' ? (p.telephone ? `<span class="small">📞 ${esc(p.telephone)}</span>` : '') : p.signature ? `<img class="sigthumb" src="${p.signature}" title="Signature enregistrée">` : '<span class="tag grey">pas de signature</span>'}
        <button class="btn sm" data-edit>Modifier la fiche</button>
      </div>
    </div>`;
  $('[data-edit]', el).onclick = () => openPersonEditor(p, p.role, (np) => {
    if (!np) return;
    autoFill(d);
    renderContrat($('#main'));
  });
}

function renderHabituels() {
  const d = S.draft;
  const el = $('#habituels');
  if (!d.titulaireId) { el.innerHTML = ''; return; }
  const list = habituels(d.titulaireId);
  if (!list.length) { el.innerHTML = ''; return; }
  el.innerHTML = `<div class="row" style="margin-top:10px"><span class="muted small">Remplaçants habituels :</span>
    <div class="chips">${list.map((p) => `<button class="chip ${p.id === d.remplacantId ? 'on' : ''}" data-hab="${p.id}">${esc(nomMenu(p, list))}</button>`).join('')}</div></div>`;
  $$('[data-hab]', el).forEach((b) => b.onclick = () => { d.remplacantId = b.dataset.hab; autoFill(d); renderContrat($('#main')); });
}

function renderSigChecks() {
  const d = S.draft;
  const T = P.get(d.titulaireId), R = P.get(d.remplacantId);
  const line = (p, key, role) => {
    if (!p) return `<div class="muted small">Signature du ${role} : choisissez d’abord le ${role}.</div>`;
    if (!p.signature) return `<div class="row small"><span class="muted">${esc(P.display(p))} n’a pas de signature enregistrée — le contrat sera signé à la main.</span><button class="link-btn" data-addsig="${p.id}">Ajouter une signature</button></div>`;
    return `<label class="check"><input type="checkbox" data-sig="${key}" ${d[key] ? 'checked' : ''}><span>Insérer la signature de <b>${esc(P.display(p))}</b> (${role})</span>
      <img src="${p.signature}" style="height:26px;max-width:120px;object-fit:contain;margin-left:8px"></label>`;
  };
  if (d.paraphT === undefined) d.paraphT = true;
  const paraph = !T ? '' : !T.paraphe
    ? `<div class="row small"><span class="muted">${esc(P.display(T))} n’a pas de paraphe enregistré — les pages seront paraphées à la main.</span><button class="link-btn" data-addsig="${T.id}">Ajouter un paraphe</button></div>`
    : `<label class="check"><input type="checkbox" data-sig="paraphT" ${d.paraphT ? 'checked' : ''}><span>Parapher chaque page avec les initiales de <b>${esc(P.display(T))}</b> (remplacé)</span>
      <span class="paraphe-apercu" style="margin-left:8px">${esc(T.paraphe)}</span></label>`;
  const lignR = R ? `<div class="muted small">${esc(P.display(R))} (remplaçant) signe et paraphe lui-même le contrat.</div>` : '';
  $('#sigChecks').innerHTML = line(T, 'signT', 'remplacé') + lignR + paraph;
  $$('[data-sig]').forEach((c) => c.onchange = () => { d[c.dataset.sig] = c.checked; d.touched[c.dataset.sig] = true; renderRecap(); });
  $$('[data-addsig]').forEach((b) => b.onclick = () => openPersonEditor(P.get(b.dataset.addsig), P.get(b.dataset.addsig).role, () => renderContrat($('#main'))));
}

function contratData() {
  const d = S.draft;
  const T = P.get(d.titulaireId), R = P.get(d.remplacantId);
  return {
    remplace: T, remplacant: R,
    debut: d.debut, fin: d.fin, retro: d.retro, dateVersement: d.dateVersement, rayon: d.rayon,
    cdoConciliation: d.cdoConciliation, penalite: d.penalite, faitLe: d.faitLe, faitA: d.faitA,
    signRemplace: d.signT && T?.signature ? T.signature : '',
    signRemplacant: '', // le remplaçant signe à la main
    parapheRemplace: d.paraphT !== false && T?.paraphe ? T.paraphe : '',
  };
}

function checkDraft() {
  const d = S.draft;
  const T = P.get(d.titulaireId), R = P.get(d.remplacantId);
  const bloquant = [], manque = [];
  if (!T) bloquant.push('Choisir le titulaire remplacé');
  if (!R) bloquant.push('Choisir le remplaçant');
  if (!d.debut || !d.fin) bloquant.push('Choisir la période (début et fin)');
  if (T) missingFields(T).forEach((f) => manque.push(`Titulaire : ${f}`));
  if (R) missingFields(R).forEach((f) => manque.push(`Remplaçant : ${f}`));
  if (!String(d.retro).trim()) manque.push('Pourcentage de rétrocession');
  if (!d.dateVersement) manque.push('Date limite de versement');
  if (!String(d.rayon).trim()) manque.push('Rayon de non-installation');
  if (!d.cdoConciliation.trim()) manque.push('Conseil départemental de conciliation');
  if (!d.faitLe) manque.push('Date de signature (« Fait le »)');
  if (!d.faitA.trim()) manque.push('Lieu de signature (« À »)');
  const alertes = [];
  if (d.fin && d.dateVersement && d.dateVersement < d.fin) alertes.push('La date de versement est antérieure à la fin du remplacement.');
  if (d.debut && d.faitLe && d.faitLe > d.debut) alertes.push('Le contrat est signé après le début du remplacement.');
  if (d.retro && (Number(d.retro) <= 0 || Number(d.retro) > 100)) alertes.push('Le pourcentage de rétrocession doit être compris entre 0 et 100.');
  return { bloquant, manque, alertes };
}

// Depuis 1.7.4, aucun dossier n'est créé : contrats générés et contrats signés sont posés sur le Bureau,
// puis rangés à la main par l'utilisateur (l'Historique les retrouve : « Retrouvé ? » / « Localiser… »).
const bureauPC = () => (S.info && S.info.desktop) || '';
// Organisation des versions précédentes (Contrats\<année>\À signer et Signés), encore reconnue pour les anciens contrats
const DOSSIER_CONTRATS = 'Contrats', DOSSIER_A_SIGNER = 'À signer', DOSSIER_SIGNES = 'Signés';
async function sousDossier(base, sub) { return (await api.resolvePath({ baseDir: base, subDir: sub, fileName: 'x' })).dir; }
// L'année est celle du début du remplacement
const anneeContrat = (debut) => (/^\d{4}/.test(debut || '') ? debut.slice(0, 4) : String(new Date().getFullYear()));
async function creerSousDossiers(base, annee) {
  const dossierAnnee = await sousDossier(await sousDossier(base, DOSSIER_CONTRATS), annee || anneeContrat(''));
  const dirs = [await sousDossier(dossierAnnee, DOSSIER_A_SIGNER), await sousDossier(dossierAnnee, DOSSIER_SIGNES)];
  await api.mkdirs(dirs);
  return { aSigner: dirs[0], signes: dirs[1] };
}

async function targetDir(T) {
  let base = T.dossier || S.data.settings.rootDir;
  const sub = T.dossier ? '' : P.folderName(T);
  if (!base) {
    const ok = await ask({ title: 'Où ranger les contrats ?', message: 'Choisissez le <b>dossier principal</b> des contrats.<br>Un sous-dossier sera créé automatiquement pour chaque titulaire.<br><span class="muted small">Modifiable ensuite dans Paramètres, ou titulaire par titulaire dans l’annuaire.</span>', ok: 'Choisir le dossier…' });
    if (!ok) return null;
    base = await api.chooseDir({ title: 'Dossier principal des contrats', defaultPath: S.info.documents });
    if (!base) return null;
    S.data.settings.rootDir = base;
    await persist();
  }
  return (await api.resolvePath({ baseDir: base, subDir: sub, fileName: 'x.pdf' })).dir;
}

function renderRecap() {
  const d = S.draft;
  const T = P.get(d.titulaireId), R = P.get(d.remplacantId);
  const chk = checkDraft();
  const n = d.debut && d.fin ? D.diffDays(d.debut, d.fin) + 1 : 0;
  const dir = 'Bureau (à ranger ensuite)';
  $('#recap').innerHTML = `
    <h2>Récapitulatif</h2>
    <dl>
      <dt>Remplacé</dt><dd>${T ? esc(P.display(T)) : '<span class="muted">—</span>'}</dd>
      <dt>Remplaçant</dt><dd>${R ? esc(P.display(R)) : '<span class="muted">—</span>'}</dd>
      <dt>Période</dt><dd>${d.debut && d.fin ? `${esc(D.range(d.debut, d.fin))}<br><span class="muted">${n} jour${n > 1 ? 's' : ''}</span>` : '<span class="muted">—</span>'}</dd>
      <dt>Rétrocession</dt><dd>${d.retro ? `${esc(d.retro)} %` : '<span class="muted">—</span>'}${d.dateVersement ? `<br><span class="muted">avant le ${esc(D.fr(d.dateVersement))}</span>` : ''}</dd>
      <dt>Non-install.</dt><dd>${d.rayon ? `${esc(d.rayon)} km` : '<span class="muted">—</span>'}${d.penalite ? `<br><span class="muted">clause pénale ${esc(d.penalite)} €</span>` : ''}</dd>
      <dt>Signé</dt><dd>${d.faitLe ? esc(D.fr(d.faitLe)) : '—'}${d.faitA ? ` à ${esc(d.faitA)}` : ''}</dd>
    </dl>
    <div class="fname"><b>Fichier</b>${esc(fileNameFor(d))}</div>
    <div class="fname"><b>Dossier</b>${esc(dir)}</div>
    ${S.data.settings.copieDir ? `<div class="fname"><b>Copie</b>${esc(copieLabel(T, R))}</div>` : ''}
    ${chk.bloquant.length ? `<ul class="warnlist" style="color:var(--danger)">${chk.bloquant.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    ${chk.manque.length ? `<ul class="warnlist">${chk.manque.slice(0, 6).map((x) => `<li>Non renseigné : ${esc(x)}</li>`).join('')}${chk.manque.length > 6 ? `<li>… et ${chk.manque.length - 6} autre(s)</li>` : ''}</ul>` : ''}
    ${chk.alertes.length ? `<ul class="warnlist">${chk.alertes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
    <div class="actions">
      <button class="btn primary big" data-gen ${chk.bloquant.length ? 'disabled' : ''}>Générer le PDF</button>
      <button class="btn" data-preview ${chk.bloquant.length ? 'disabled' : ''}>Aperçu du contrat</button>
    </div>`;
  $('[data-gen]').onclick = generer;
  $('[data-preview]').onclick = () => {
    const m = modal({ title: 'Aperçu du contrat', wide: true, body: '<iframe id="pv"></iframe>', footer: '<button class="btn" data-c>Fermer</button><button class="btn primary" data-g>Générer le PDF</button>' });
    $('.body', m.el).style.cssText = 'flex:1;padding:0;overflow:hidden';
    $('#pv', m.el).srcdoc = buildContratHTML(contratData()).replace('<body>', '<body style="padding:18mm 19mm;max-width:210mm;margin:0 auto">');
    $('[data-c]', m.el).onclick = () => m.close();
    $('[data-g]', m.el).onclick = () => { m.close(); generer(); };
  };
}

async function generer() {
  const d = S.draft;
  const chk = checkDraft();
  if (chk.bloquant.length) return toast(chk.bloquant[0], 'err');
  const avert = [...chk.manque.map((x) => `Non renseigné : ${x}`), ...chk.alertes];
  if (avert.length) {
    const ok = await ask({
      title: 'Contrat incomplet',
      message: `Les points suivants sont à vérifier :<ul class="warnlist">${avert.map((x) => `<li>${esc(x)}</li>`).join('')}</ul><p class="muted small">Les informations manquantes apparaîtront en pointillés, à compléter à la main.</p>`,
      ok: 'Générer quand même', cancel: 'Compléter',
    });
    if (!ok) return;
  }
  const T = P.get(d.titulaireId), R = P.get(d.remplacantId);
  const conf = conflitsContrat(d);
  if (conf.length && !await ask({
    title: 'Remplaçant chez deux titulaires',
    message: alerteConflitsHTML(nomCourt(R), conf) + '<p>C’est possible (par exemple à mi-temps chez chacun), mais vérifiez que c’est bien voulu avant de générer ce contrat.</p>',
    ok: 'Générer le contrat', cancel: 'Revoir les dates',
  })) return;
  // Contrat posé directement sur le Bureau, sans créer de dossier : l'utilisateur le range ensuite lui-même
  const dir = bureauPC();
  if (!dir) return toast('Bureau de Windows introuvable.', 'err');
  const fileName = fileNameFor(d);
  let mode = 'replace';
  if (await api.exists((await api.resolvePath({ baseDir: dir, subDir: '', fileName })).file)) {
    mode = await choice({
      title: 'Fichier existant',
      message: `« ${esc(fileName)} » existe déjà sur le Bureau.`,
      options: [['', 'Annuler'], ['keep', 'Garder les deux'], ['replace', 'Remplacer', true]],
    });
    if (!mode) return;
  }
  const btn = $('[data-gen]');
  if (btn) { btn.disabled = true; btn.textContent = 'Génération…'; }
  try {
    const cd = contratData();
    const res = await api.generatePdf({
      html: buildContratHTML(cd),
      paraphe: cd.parapheRemplace,
      dir, fileName,
      footer: `Contrat de remplacement — ${P.display(T)} / ${P.display(R)} — ${D.fr(d.debut)} au ${D.fr(d.fin)}`,
      open: S.data.settings.ouvrirApres !== false,
      mode,
      copies: await copieDirs(T, R),
    });
    if (!res.ok) { if (!res.canceled) toast(res.error || 'La génération a échoué.', 'err'); return; }
    const c = {
      id: uid(), createdAt: new Date().toISOString(),
      titulaireId: T.id, remplacantId: R.id, titulaireNom: P.display(T), remplacantNom: P.display(R),
      debut: d.debut, fin: d.fin, retro: d.retro, dateVersement: d.dateVersement, rayon: d.rayon,
      cdoConciliation: d.cdoConciliation, penalite: d.penalite, faitLe: d.faitLe, faitA: d.faitA, fichier: res.path,
    };
    // Si le même fichier a été remplacé, on met à jour l'entrée existante
    const same = S.data.contrats.findIndex((x) => x.fichier === res.path);
    if (same >= 0) S.data.contrats[same] = c; else S.data.contrats.push(c);
    rememberConditions(d);
    await persist();
    d.done = true;
    toast(res.copies && res.copies.length ? 'Contrat enregistré (copie faite dans le dossier doublon).' : 'Contrat enregistré.', 'ok', [['Ouvrir', () => api.openPath(res.path)], ['Dossier', () => api.showItem(res.path)]]);
    if (res.copyErrors && res.copyErrors.length) toast('La copie dans le dossier doublon a échoué : ' + res.copyErrors.join(' ; '), 'err');
  } catch (e) {
    toast('Erreur : ' + e.message, 'err');
  } finally {
    if (btn && document.body.contains(btn)) { btn.disabled = false; btn.textContent = 'Générer le PDF'; }
  }
}

// Dossier doublon (Paramètres) : tous les contrats, éventuellement rangés par remplaçant ou par titulaire
function copieSub(T, R) {
  const st = S.data.settings;
  if (st.copieSub === 'remplacant') return R ? P.folderName(R) : '[Remplaçant]';
  if (st.copieSub === 'titulaire') return T ? P.folderName(T) : '[Titulaire]';
  return '';
}
async function copieDirs(T, R) {
  const st = S.data.settings;
  if (!st.copieDir) return [];
  return [(await api.resolvePath({ baseDir: st.copieDir, subDir: copieSub(T, R), fileName: 'x.pdf' })).dir];
}
function copieLabel(T, R) {
  const sub = copieSub(T, R);
  return sub ? `${S.data.settings.copieDir}\\${sub}` : S.data.settings.copieDir;
}

async function openContratFile(c, signe) {
  if (!c) return;
  const r = await api.openPath(signe ? c.signe : c.fichier);
  if (r) toast(r === 'introuvable' ? 'Le fichier PDF est introuvable (déplacé ou supprimé ?).' : r, 'err');
}

// ====================================================================
// ANNUAIRE
// ====================================================================
async function archiverPersonne(p, archiver) {
  const qui = esc(P.display(p));
  if (archiver) {
    const ok = await ask({
      title: 'Archiver cette fiche ?',
      message: `<b>${qui}</b> n’apparaîtra plus dans les listes (nouveau contrat, planning, soins à domicile).<br><br>
        Ses contrats restent dans l’historique, ses PDF ne sont pas touchés, et la fiche peut être restaurée à tout moment (Annuaire → Archivés).`,
      ok: 'Oui, archiver', cancel: 'Annuler', focusCancel: true,
    });
    if (!ok) return false;
    p.archive = D.today();
  } else delete p.archive;
  await persist();
  toast(archiver ? `${P.display(p)} archivé(e).` : `${P.display(p)} restauré(e) dans l’annuaire.`, 'ok');
  return true;
}

const annuaireOnglets = (role) => [['titulaire', `Titulaires (${P.list('titulaire').length})`], ['remplacant', `Remplaçants (${P.list('remplacant').length})`], ['secretariat', 'Secrétariat']].map(([k, t]) => `<button class="${role === k ? 'on' : ''}" data-tab="${k}">${t}</button>`).join('');
// Secrétariat : nom affiché partout (messagerie, téléphones, historique) et téléphone, facultatif. Commun aux PC, enregistré à la saisie
function renderSecretariat(main) {
  const a = S.data.settings.agenda || {};
  main.innerHTML = `
    <div class="page">
      <div class="page-head"><h1>Annuaire</h1></div>
      <div class="toolbar"><div class="tabs">${annuaireOnglets('secretariat')}</div></div>
      <section class="card an-secr"><div class="grid2">
        <label class="field"><span>Nom</span><input type="text" id="seNom" maxlength="40" value="${esc(a.secretariat || '')}" placeholder="Secrétariat"></label>
        <label class="field"><span>Téléphone</span><input type="tel" id="seTel" maxlength="20" value="${esc(telFormat(a.secretariatTel || ''))}" placeholder="facultatif"></label>
      </div></section>
    </div>`;
  $$('[data-tab]', main).forEach((b) => b.onclick = () => { S.annuaireTab = b.dataset.tab; S.annuaireArch = false; render(); });
  const garder = async (k, v) => {
    if (((S.data.settings.agenda || {})[k] || '') === v) return;
    S.data.settings.agenda = { ...(S.data.settings.agenda || {}), [k]: v };
    await persist();
    toast('Secrétariat enregistré.', 'ok');
  };
  $('#seNom', main).onchange = (e) => { e.target.value = e.target.value.trim().replace(/\s+/g, ' '); garder('secretariat', e.target.value); };
  $('#seTel', main).onchange = (e) => { e.target.value = telFormat(e.target.value.trim()); garder('secretariatTel', e.target.value); };
}
function renderAnnuaire(main) {
  const role = S.annuaireTab;
  if (role === 'secretariat') return renderSecretariat(main);
  const voirArch = !!S.annuaireArch;
  const nbArch = P.archives(role).length;
  main.innerHTML = `
    <div class="page">
      <div class="page-head"><h1>Annuaire</h1>
        <button class="btn primary" data-new>+ ${role === 'titulaire' ? 'Nouveau titulaire' : 'Nouveau remplaçant'}</button></div>
      <div class="toolbar">
        <div class="tabs">
          ${annuaireOnglets(role)}
        </div>
        <input type="search" id="q" placeholder="Rechercher…">
        ${nbArch || voirArch ? `<button class="btn sm ${voirArch ? 'primary' : ''}" data-arch>${voirArch ? '← Retour aux fiches actives' : `🗄 Archivés (${nbArch})`}</button>` : ''}
      </div>
      ${voirArch ? '<div class="notice info aide" style="margin:0 0 12px">Fiches archivées : elles n’apparaissent plus dans les listes de choix. « Restaurer » les remet dans l’annuaire.</div>' : ''}
      <div id="alist"></div>
    </div>`;
  $$('[data-tab]', main).forEach((b) => b.onclick = () => { S.annuaireTab = b.dataset.tab; S.annuaireArch = false; render(); });
  const arch = $('[data-arch]', main);
  if (arch) arch.onclick = () => { S.annuaireArch = !voirArch; render(); };
  $('[data-new]', main).onclick = () => openPersonEditor(null, role, () => render());
  const draw = () => {
    const q = norm($('#q').value);
    const list = (voirArch ? P.archives(role) : P.list(role)).filter((p) => !q || norm(`${p.nom} ${p.prenom} ${p.cdo} ${p.email} ${p.telephone || ''} ${p.adresse}`).includes(q));
    const el = $('#alist');
    if (!list.length) {
      el.innerHTML = `<div class="empty-state">${voirArch ? (nbArch ? 'Aucun résultat.' : 'Aucune fiche archivée.') : P.list(role).length ? 'Aucun résultat.' : `Aucun ${role === 'titulaire' ? 'titulaire' : 'remplaçant'} enregistré pour l’instant.<br>Les fiches créées depuis un contrat apparaissent aussi ici.`}</div>`;
      return;
    }
    el.innerHTML = `<div class="table-wrap"><table class="list"><thead><tr>
        <th>Nom</th><th>Inscription</th><th>Contact</th><th>Contrats</th>${role === 'titulaire' ? '<th>Signature</th>' : ''}<th></th></tr></thead><tbody>
      ${list.map((p) => {
        const n = S.data.contrats.filter((c) => (role === 'titulaire' ? c.titulaireId : c.remplacantId) === p.id).length;
        const miss = missingFields(p);
        return `<tr>
          <td>${role === 'titulaire' ? `<i class="pl-dot" style="--c:${couleurTitulaire(p.id)}" title="Couleur du titulaire"></i>` : ''}${avImg(p.id, 34)}<b>${esc(P.label(p))}</b>${p.archive ? `<div class="muted small">Archivé le ${esc(D.fr(p.archive))}</div>` : ''}${!p.archive && miss.length ? `<div class="missing">${miss.length} info(s) manquante(s)</div>` : ''}</td>
          <td>${esc(p.cdo || '—')}${p.numeroOrdre ? `<div class="muted small">n° ${esc(p.numeroOrdre)}</div>` : ''}</td>
          <td class="small">${esc(p.email || '')}${p.telephone ? `<div>${esc(p.telephone)}</div>` : ''}<div class="muted">${esc(P.ville(p))}</div></td>
          <td>${n ? `<span class="tag">${n}</span>` : '<span class="muted">0</span>'}</td>
          ${role === 'titulaire' ? `<td>${p.signature ? `<img src="${p.signature}" style="height:24px;max-width:90px;object-fit:contain">` : '<span class="muted small">—</span>'}</td>` : ''}
          <td><div class="acts">
            ${p.archive ? `<button class="btn sm primary" data-restore="${p.id}">Restaurer</button>` : `<button class="btn sm" data-contrat="${p.id}">Nouveau contrat</button>`}
            ${role === 'titulaire' ? `<button class="btn sm icone" data-folder="${p.id}" title="Ouvrir le dossier des contrats" aria-label="Ouvrir le dossier des contrats">${ICONS.dossierWin}</button>` : ''}
            <button class="btn sm" data-edit="${p.id}">Modifier</button>
            ${p.archive ? '' : `<button class="btn sm" data-archive="${p.id}" title="Retirer des listes sans supprimer">Archiver</button>`}</div></td></tr>`;
      }).join('')}</tbody></table></div>`;
    $$('[data-edit]', el).forEach((b) => b.onclick = () => openPersonEditor(P.get(b.dataset.edit), role, () => render()));
    $$('[data-archive]', el).forEach((b) => b.onclick = async () => { if (await archiverPersonne(P.get(b.dataset.archive), true)) render(); });
    $$('[data-restore]', el).forEach((b) => b.onclick = async () => { await archiverPersonne(P.get(b.dataset.restore), false); if (!P.archives(role).length) S.annuaireArch = false; render(); });
    $$('[data-contrat]', el).forEach((b) => b.onclick = () => go('contrat', { reset: true, [role === 'titulaire' ? 'titulaireId' : 'remplacantId']: b.dataset.contrat }));
    $$('[data-folder]', el).forEach((b) => b.onclick = async () => {
      const p = P.get(b.dataset.folder);
      const dir = p.dossier || (S.data.settings.rootDir ? await sousDossier(S.data.settings.rootDir, P.folderName(p)) : '');
      if (!dir) return toast('Aucun dossier de rangement défini (fiche du titulaire ou Paramètres).');
      const r = await api.openPath(dir); // aucun dossier n'est créé
      if (r) toast(r === 'introuvable' ? 'Ce dossier n’existe pas : ' + dir : r, 'err');
    });
  };
  $('#q').oninput = draw;
  draw();
}

// ====================================================================
// HISTORIQUE
// ====================================================================
// Contrat retiré de l'historique : déplacé dans l'archive (nouvel identifiant, pour la synchronisation)
function archiverContrat(c) {
  S.data.contrats = S.data.contrats.filter((x) => x.id !== c.id);
  S.data.contratsArchives = S.data.contratsArchives || [];
  S.data.contratsArchives.push({ ...c, id: 'ar-' + c.id + '-' + Date.now().toString(36), idOrigine: c.id, retireLe: new Date().toISOString() });
}
function restaurerContrat(a) {
  if (!a) return;
  const { idOrigine, retireLe, maj, ...c } = a;
  c.id = idOrigine && !S.data.contrats.some((x) => x.id === idOrigine) ? idOrigine : uid();
  S.data.contratsArchives = S.data.contratsArchives.filter((x) => x.id !== a.id);
  S.data.contrats.push(c);
}

function renderHistorique(main) {
  const titus = P.list('titulaire', { tous: true, court: true });
  main.innerHTML = `
    <div class="page">
      <div class="page-head"><h1>Historique des contrats</h1>
        ${S.data.contrats.length ? '<button class="btn primary" data-import-signe>Importer un contrat signé…</button>' : ''}</div>
      <div class="toolbar">
        <select id="fT"><option value="">Tous les titulaires</option>${titus.map((p) => `<option value="${p.id}">${esc(nomMenu(p, titus))}</option>`).join('')}</select>
        <input type="search" id="q" placeholder="Rechercher un nom…">
      </div>
      <div id="hlist"></div>
      <div id="harch"></div>
    </div>`;
  let draw = async () => {
    const fT = $('#fT').value, q = norm($('#q').value);
    const list = S.data.contrats
      .filter((c) => (!fT || c.titulaireId === fT) && (!q || norm(`${c.titulaireNom} ${c.remplacantNom} ${nomsCtr(c)}`).includes(q)))
      .sort((a, b) => b.debut.localeCompare(a.debut));
    const el = $('#hlist');
    if (!list.length) { el.innerHTML = `<div class="empty-state">${S.data.contrats.length ? 'Aucun résultat.' : 'Aucun contrat généré pour l’instant.'}</div>`; return; }
    const exists = await Promise.all(list.map((c) => api.exists(c.fichier)));
    const signes = await Promise.all(list.map((c) => c.signe ? api.exists(c.signe) : false));
    const today = D.today();
    // Archivage automatique : un contrat dont la date de fin est passée va dans « Contrats archivés »
    // (calculé à l'affichage : rien n'est modifié dans les données, donc rien à synchroniser)
    const passe = (c) => !!c.fin && c.fin < today;
    const nbPasses = list.filter(passe).length, nbActifs = list.length - nbPasses;
    const tableau = (filtre) => `<div class="table-wrap"><table class="list"><thead><tr><th>Période</th><th>Titulaire</th><th>Remplaçant</th><th>Rétro.</th><th>Fichier</th><th></th></tr></thead><tbody>
      ${list.map((c, i) => !filtre(c) ? '' : `<tr data-row="${c.id}">
        <td><b>${esc(D.range(c.debut, c.fin))}</b> <span class="muted small">${D.parse(c.debut).getFullYear()}</span>
          ${c.debut <= today && c.fin >= today ? ' <span class="tag terre">en cours</span>' : c.debut > today ? ' <span class="tag">à venir</span>' : ''}</td>
        <td>${esc(nomCtr(c.titulaireId, c.titulaireNom))}</td><td>${esc(nomRemplacant(c))}</td>
        <td>${c.retro ? esc(c.retro) + ' %' : '—'}</td>
        <td class="fcell">${c.signe ? (signes[i] ? `<span class="tag terre" title="Signé, importé le ${esc(D.fr(c.signeLe || ''))}">Signé</span>` : '<span class="tag grey" title="Fichier signé déplacé ou supprimé">signé introuvable</span>')
          : exists[i] ? '<span class="tag">À signer</span>' : '<span class="tag grey" title="Fichier déplacé ou supprimé">introuvable</span>'}</td>
        <td><div class="acts">
          ${signes[i] ? `<button class="btn sm" data-open-signe="${c.id}">Ouvrir le signé</button>` : exists[i] ? `<button class="btn sm" data-open="${c.id}">Ouvrir</button>` : ''}
          ${signes[i] || exists[i] ? `<button class="btn sm icone" data-show="${c.id}" title="Afficher dans le dossier" aria-label="Afficher dans le dossier">${ICONS.dossierWin}</button>` : ''}
          <button class="btn sm" data-signe="${c.id}" title="${c.signe ? 'Remplacer le contrat signé' : 'Copier le contrat signé sur le Bureau et le rattacher à ce contrat'}">${c.signe ? 'Réimporter' : 'Importer signé'}</button>
          <button class="btn sm" data-redo="${c.id}" title="Nouveau contrat avec les mêmes personnes et conditions">Refaire</button>
          <button class="btn sm danger" data-del="${c.id}" title="Retirer de l’historique">×</button></div></td></tr>`).join('')}</tbody></table></div>`;
    const ouvert = S.histPassesOuvert || (q && !nbActifs);
    el.innerHTML = (nbActifs ? tableau((c) => !passe(c)) : `<div class="empty-state">Aucun contrat en cours ou à venir${q || fT ? ' pour cette recherche' : ''}.</div>`)
      + (nbPasses ? `<details class="hist-passes" style="margin-top:16px"${ouvert ? ' open' : ''}><summary style="cursor:pointer"><b>Contrats archivés</b> <span class="muted">— date passée (${nbPasses})</span></summary>
        <div style="margin-top:8px">${tableau(passe)}</div></details>` : '');
    const det = $('.hist-passes', el);
    if (det) det.ontoggle = () => { S.histPassesOuvert = det.open; };
    const byId = (id) => S.data.contrats.find((c) => c.id === id);
    $$('[data-open]', el).forEach((b) => b.onclick = () => openContratFile(byId(b.dataset.open)));
    $$('[data-show]', el).forEach((b) => b.onclick = async () => { const c = byId(b.dataset.show); api.showItem(c.signe && await api.exists(c.signe) ? c.signe : c.fichier); });
    $$('[data-open-signe]', el).forEach((b) => b.onclick = () => openContratFile(byId(b.dataset.openSigne), true));
    $$('[data-signe]', el).forEach((b) => b.onclick = async () => { if (await importerSigne(byId(b.dataset.signe))) draw(); });
    $$('[data-redo]', el).forEach((b) => b.onclick = () => go('contrat', { from: byId(b.dataset.redo) }));
    // Contrats signés déplacés à la main (Bureau → dossier de rangement du titulaire), éventuellement renommés
    const jeton = (S.histJeton = (S.histJeton || 0) + 1);
    proposerRetrouves(list, exists, signes).then((trouves) => {
      if (jeton !== S.histJeton || !document.body.contains(el)) return;
      for (const c of list) {
        const i = list.indexOf(c), cands = trouves[c.id] || [];
        if (signes[i] || (!cands.length && exists[i])) continue;
        const cell = $(`tr[data-row="${c.id}"] .fcell`, el);
        if (!cell) continue;
        const b = document.createElement('button');
        b.className = 'btn sm ' + (cands.length ? 'primary' : '');
        b.style.marginLeft = '6px';
        b.textContent = cands.length ? `Retrouvé ? (${cands.length})` : 'Localiser…';
        b.title = cands.length ? 'Fichier qui semble correspondre à ce contrat, trouvé sur le Bureau ou dans le dossier du titulaire' : 'Indiquer où se trouve le fichier du contrat';
        b.onclick = async () => { if (await pointerContrat(c, cands)) draw(); };
        cell.appendChild(b);
      }
    });
    $$('[data-del]', el).forEach((b) => b.onclick = async () => {
      const c = byId(b.dataset.del);
      if (!await ask({ title: 'Retirer de l’historique ?', message: `Le contrat ${esc(D.range(c.debut, c.fin))} (${esc(nomsCtr(c))}) sera retiré de l’historique et rangé dans les <b>contrats retirés</b> (en bas de cette page), d’où il pourra être restauré.<br><br>Le fichier PDF n’est <b>pas</b> supprimé et l’absence reste au planning.`, ok: 'Retirer', danger: true })) return;
      garderAbsence(c);
      archiverContrat(c);
      await persist(); draw();
    });
  };
  // Contrats retirés : conservés dans une archive, restaurables
  const drawArch = () => {
    const el = $('#harch'), arch = S.data.contratsArchives || [];
    if (!el) return;
    if (!arch.length) { el.innerHTML = ''; return; }
    const liste = [...arch].sort((a, b) => (b.retireLe || '').localeCompare(a.retireLe || ''));
    el.innerHTML = `<details style="margin-top:18px"${S.archOuvert ? ' open' : ''}><summary class="muted" style="cursor:pointer">Contrats retirés de l’historique (${arch.length})</summary>
      <div class="table-wrap" style="margin-top:8px"><table class="list"><thead><tr><th>Période</th><th>Titulaire</th><th>Remplaçant</th><th>Retiré le</th><th></th></tr></thead><tbody>
      ${liste.map((c) => `<tr><td><b>${esc(D.range(c.debut, c.fin))}</b> <span class="muted small">${c.debut ? D.parse(c.debut).getFullYear() : ''}</span></td>
        <td>${esc(nomCtr(c.titulaireId, c.titulaireNom))}</td><td>${esc(nomRemplacant(c))}</td>
        <td class="small">${c.retireLe ? esc(D.fr(c.retireLe.slice(0, 10))) : ''}</td>
        <td><div class="acts">${c.fichier ? `<button class="btn sm" data-aopen="${c.id}">Ouvrir</button>` : ''}<button class="btn sm" data-restore="${c.id}">Restaurer</button></div></td></tr>`).join('')}
      </tbody></table></div></details>`;
    $('details', el).ontoggle = (e) => { S.archOuvert = e.target.open; };
    const byA = (id) => arch.find((x) => x.id === id);
    $$('[data-aopen]', el).forEach((b) => b.onclick = () => openContratFile(byA(b.dataset.aopen)));
    $$('[data-restore]', el).forEach((b) => b.onclick = async () => {
      restaurerContrat(byA(b.dataset.restore));
      await persist(); draw();
      toast('Contrat remis dans l’historique.', 'ok');
    });
  };
  const draw0 = draw;
  draw = async () => { await draw0(); drawArch(); };
  $('#fT').onchange = draw;
  $('#q').oninput = draw;
  const imp = $('[data-import-signe]', main);
  if (imp) imp.onclick = async () => { if (await importerSigne(null)) draw(); };
  draw();
}

// ---- Contrat signé : copié dans <titulaire> › Contrats › <année> › Signés ----
const nomFichier = (p) => String(p || '').split(/[\\/]/).pop();
const dossierParent = (p) => String(p || '').replace(/[\\/][^\\/]*$/, '');

// Contrat le plus probable pour un fichier : noms du titulaire / remplaçant et dates présents dans le nom
function devinerContrat(fichier, liste) {
  const n = norm(nomFichier(fichier));
  let best = null, bestScore = 0;
  for (const c of liste) {
    let sc = 0;
    if (norm(nomFichier(c.fichier).replace(/\.pdf$/i, '')) && n.includes(norm(nomFichier(c.fichier).replace(/\.pdf$/i, '')))) sc += 10;
    for (const mot of norm(`${c.titulaireNom} ${c.remplacantNom}`).split(/\s+/)) if (mot.length > 2 && n.includes(mot)) sc += 2;
    if (c.debut && n.includes(c.debut)) sc += 3;
    if (!c.signe) sc += 1;
    if (sc > bestScore) { best = c; bestScore = sc; }
  }
  return bestScore >= 3 ? best : null;
}

function choisirContrat(fichier) {
  return new Promise((resolve) => {
    const liste = [...S.data.contrats].sort((a, b) => (!!a.signe - !!b.signe) || b.debut.localeCompare(a.debut));
    const devine = devinerContrat(fichier, liste);
    let done = false;
    const m = modal({
      title: 'À quel contrat correspond ce fichier ?',
      body: `<p class="muted small" style="margin-top:0">Fichier : <b>${esc(nomFichier(fichier))}</b></p>
        <label class="field full"><span>Contrat</span><select id="selC">${liste.map((c) => `<option value="${c.id}" ${devine && devine.id === c.id ? 'selected' : ''}>${esc(D.range(c.debut, c.fin))} ${D.parse(c.debut).getFullYear()} — ${esc(nomsCtr(c))}${c.signe ? ' (déjà signé)' : ''}</option>`).join('')}</select></label>
        ${devine ? '<p class="hint">Contrat proposé d’après le nom du fichier : vérifiez-le.</p>' : ''}`,
      footer: '<button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Ranger</button>',
      onClose: () => { if (!done) resolve(null); },
    });
    $('[data-c]', m.el).onclick = () => m.close();
    $('[data-ok]', m.el).onclick = () => { done = true; const c = S.data.contrats.find((x) => x.id === $('#selC', m.el).value); m.close(); resolve(c || null); };
  });
}

// src : fichier déjà fourni (téléphone) ; opts.silencieux : aucune question sur le PC, erreurs renvoyées ;
// opts.remplacer : remplace un contrat signé déjà rangé. En mode silencieux, renvoie le chemin du fichier rangé.
async function importerSigne(c, src = null, opts = {}) {
  const echec = (m) => { if (opts.silencieux) throw new Error(m); toast(m, 'err'); return false; };
  if (!src) src = await api.pickFile({ title: c ? `Contrat signé — ${c.titulaireNom} / ${c.remplacantNom}` : 'Choisir le contrat signé' });
  if (!src) return false;
  if (!c) { c = await choisirContrat(src); if (!c) return false; }
  if (c.signe && await api.exists(c.signe) && !opts.remplacer) {
    if (opts.silencieux) return echec('Ce contrat a déjà un fichier signé.');
    const ok = await ask({ title: 'Contrat déjà signé', message: `Un contrat signé est déjà rangé pour cette période :<br><b>${esc(nomFichier(c.signe))}</b><br><br>Le remplacer par le nouveau fichier ?`, ok: 'Remplacer', focusCancel: true });
    if (!ok) return false;
  }
  // Contrat signé posé sur le Bureau (aucun dossier créé), à ranger ensuite par l'utilisateur
  const bureau = bureauPC();
  if (!bureau) return echec('Bureau de Windows introuvable.');
  // Fichier choisi déjà sur le Bureau : on le rattache tel quel, sans en faire une copie
  if (!opts.silencieux && memeChemin(dossierParent(src).replace(/[\\/]+$/, ''), bureau.replace(/[\\/]+$/, ''))) {
    c.signe = src; c.signeLe = D.today();
    await persist();
    toast(`Contrat signé rattaché : « ${nomFichier(src)} ».`, 'ok', [['Ouvrir', () => api.openPath(src)], ['Dossier', () => api.showItem(src)]]);
    return true;
  }
  try {
    const dirs = { signes: bureau };
    const ext = (nomFichier(src).match(/\.[^.]+$/) || ['.pdf'])[0].toLowerCase();
    const racine = (nomFichier(c.fichier) || fileNameFor(c)).replace(/\.pdf$/i, '').replace(/ - à signer$/i, '');
    const remplacer = c.signe && nomFichier(c.signe).toLowerCase() === (racine + ' - signé' + ext).toLowerCase();
    const r = await api.copyInto({ src, dir: dirs.signes, fileName: `${racine} - signé${ext}`, mode: remplacer ? 'replace' : 'keep' });
    if (!r.ok) return echec(r.error || 'Le rangement a échoué.');
    c.signe = r.path; c.signeLe = D.today();
    await persist();
    toast(`Contrat signé${opts.source ? ' (' + opts.source + ')' : ''} posé sur le Bureau : « ${nomFichier(r.path)} ».`, 'ok', [['Ouvrir', () => api.openPath(r.path)], ['Dossier', () => api.showItem(r.path)]]);
    return opts.silencieux ? r.path : true;
  } catch (e) { return echec('Erreur : ' + e.message); }
}

// ---- Contrats déplacés ou renommés à la main ----
// Les contrats sont générés (souvent sur le Bureau), puis, une fois signés, rangés à la main dans le
// dossier de rangement du titulaire, parfois sous un autre nom. On cherche les PDF qui leur ressemblent
// sur le Bureau et dans ce dossier (sous-dossiers compris), et on propose de « pointer dessus ».
function dossierTitulaire(T) {
  if (!T) return '';
  if (T.dossier) return T.dossier;
  const root = S.data.settings.rootDir;
  return root ? root.replace(/[\\/]+$/, '') + '\\' + P.folderName(T) : '';
}
const variantesDate = (iso) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return [];
  const [a, m, j] = iso.split('-');
  return [a + m + j, j + m + a, ...['-', '.', '_', ' '].flatMap((x) => [a + x + m + x + j, j + x + m + x + a])];
};
const memeChemin = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();

// Ressemblance d'un fichier avec un contrat (0 = aucun rapport)
function scoreFichier(c, f) {
  const n = norm(f.name.replace(/\.pdf$/i, ''));
  const racine = norm(nomFichier(c.fichier || '').replace(/\.pdf$/i, '').replace(/ - a signer$/i, ''));
  if (racine && n.startsWith(racine)) return 100; // nom d'origine, éventuellement suivi de « - signé »
  const date = variantesDate(c.debut).some((v) => n.includes(v));
  // Une autre date dans le nom : c'est un autre contrat
  if (!date && /\d{4}[-._ ]?\d{2}[-._ ]?\d{2}|\d{2}[-._ ]\d{2}[-._ ]\d{4}/.test(n)) return 0;
  const R = P.get(c.remplacantId), T = P.get(c.titulaireId);
  const mots = (p, txt) => norm(p ? p.nom : txt).split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  const rNom = mots(R, c.remplacantNom).some((w) => n.includes(w));
  const rPre = R && norm(R.prenom).length > 2 && n.includes(norm(R.prenom));
  const tNom = mots(T, c.titulaireNom).some((w) => n.includes(w));
  if (!date && !rNom) return 0;
  return (date ? 6 : 0) + (rNom ? 4 : 0) + (rPre ? 1 : 0) + (tNom ? 1 : 0);
}

// Fichiers candidats pour les contrats sans fichier signé : { idContrat: [fichiers triés] }
async function proposerRetrouves(list, exists, signes) {
  const vises = list.filter((c, i) => !signes[i]);
  if (!vises.length) return {};
  const bureau = S.info && S.info.desktop;
  const dirs = [...new Set(vises.map((c) => dossierTitulaire(P.get(c.titulaireId))).filter(Boolean))];
  let fichiers = [];
  try { fichiers = [...(bureau ? await api.listPdf([bureau], 3) : []), ...(dirs.length ? await api.listPdf(dirs, 4) : [])]; } catch { return {}; }
  // Fichiers déjà rattachés à un contrat : exclus
  const pris = new Set();
  for (const c of [...S.data.contrats, ...(S.data.contratsArchives || [])]) for (const p of [c.fichier, c.signe]) if (p) pris.add(p.toLowerCase());
  const res = {};
  for (const c of vises) {
    const i = list.indexOf(c);
    const dossierT = (dossierTitulaire(P.get(c.titulaireId)) || '').toLowerCase();
    const vus = new Set();
    const cands = fichiers
      .filter((f) => !pris.has(f.path.toLowerCase()) && !vus.has(f.path.toLowerCase()) && vus.add(f.path.toLowerCase()))
      .map((f) => {
        const surBureau = !!bureau && f.path.toLowerCase().startsWith(bureau.toLowerCase() + '\\') && !(dossierT && f.path.toLowerCase().startsWith(dossierT + '\\'));
        const dansDossierT = !!dossierT && f.path.toLowerCase().startsWith(dossierT + '\\');
        return { ...f, surBureau, dansDossierT, score: scoreFichier(c, f) };
      })
      // Bureau : seulement si le fichier d'origine a disparu (sinon ce n'est qu'un double)
      .filter((f) => f.score > 0 && (f.dansDossierT || !exists[i]) && (f.dansDossierT || f.surBureau))
      .sort((a, b) => b.score - a.score || (b.mtime || '').localeCompare(a.mtime || ''))
      .slice(0, 6);
    if (cands.length) res[c.id] = cands;
  }
  return res;
}

// Choix du fichier à rattacher au contrat (fichier signé ou fichier à signer)
function pointerContrat(c, cands) {
  return new Promise((resolve) => {
    let fini = false;
    const ligne = (f, k) => `<label class="retrouve">
        <input type="radio" name="fic" value="${k}" ${k === 0 ? 'checked' : ''}>
        <span><b>${esc(f.name)}</b><br><span class="small muted">${esc(f.dir)}${f.mtime ? ' — modifié le ' + esc(D.fr(f.mtime.slice(0, 10))) + ' à ' + esc(f.mtime.slice(11)) : ''}</span></span>
        <button type="button" class="btn sm" data-voir="${k}">Ouvrir</button></label>`;
    const m = modal({
      title: cands.length ? 'Contrat retrouvé ?' : 'Localiser le contrat',
      wide: true,
      body: `<p style="margin-top:0">Contrat <b>${esc(D.range(c.debut, c.fin))}</b> — ${esc(nomsCtr(c))}</p>
        ${cands.length ? `<p class="muted small">Fichier${cands.length > 1 ? 's' : ''} qui semble${cands.length > 1 ? 'nt' : ''} correspondre, trouvé${cands.length > 1 ? 's' : ''} sur le Bureau ou dans le dossier de rangement du titulaire :</p>
          <div class="retrouves">${cands.map(ligne).join('')}</div>`
          : '<p class="muted">Aucun fichier correspondant n’a été trouvé sur le Bureau ni dans le dossier de rangement du titulaire. Choisissez le fichier vous-même.</p>'}
        <label class="check" style="margin-top:12px"><input type="checkbox" id="estSigne" ${!cands.length || !cands[0].surBureau ? 'checked' : ''}><span>C’est le contrat <b>signé</b></span></label>
        <p class="hint">L’application pointe simplement sur ce fichier, sans le déplacer ni le renommer.</p>`,
      footer: `<button class="btn" data-c>Annuler</button><button class="btn" data-autre>Choisir un autre fichier…</button>${cands.length ? '<button class="btn primary" data-ok>Pointer dessus</button>' : ''}`,
      onClose: () => { if (!fini) resolve(false); },
    });
    const majSigne = () => { const k = Number(($('input[name=fic]:checked', m.el) || {}).value); if (cands[k]) $('#estSigne', m.el).checked = !cands[k].surBureau; };
    $$('input[name=fic]', m.el).forEach((r) => r.onchange = majSigne);
    $$('[data-voir]', m.el).forEach((b) => b.onclick = (e) => { e.preventDefault(); api.openPath(cands[Number(b.dataset.voir)].path); });
    const rattacher = async (chemin) => {
      const signe = $('#estSigne', m.el).checked;
      if (signe) { c.signe = chemin; c.signeLe = D.today(); } else c.fichier = chemin;
      fini = true; m.close();
      await persist();
      toast(`${signe ? 'Contrat signé' : 'Contrat'} rattaché : ${nomFichier(chemin)}`, 'ok', [['Ouvrir', () => api.openPath(chemin)]]);
      resolve(true);
    };
    $('[data-c]', m.el).onclick = () => m.close();
    const ok = $('[data-ok]', m.el);
    if (ok) ok.onclick = () => rattacher(cands[Number($('input[name=fic]:checked', m.el).value)].path);
    $('[data-autre]', m.el).onclick = async () => {
      const p = await api.pickFile({ title: 'Fichier du contrat', dir: dossierTitulaire(P.get(c.titulaireId)) || (S.info && S.info.desktop) });
      if (p) rattacher(p);
    };
  });
}

// ====================================================================
// PARAMÈTRES
// ====================================================================
// Catégories (menu de gauche). Ouvrir directement l'une d'elles : go('parametres', { cat: 'synchro' })
const PARAM_CATS = [
  { id: 'agenda', titre: 'Agenda et rappels', desc: 'Horaires, matériel, SMS', icon: 'agenda' },
  { id: 'contrats', titre: 'Contrats', desc: 'Valeurs par défaut, dossiers', icon: 'doc' },
  { id: 'telephones', titre: 'Téléphones', desc: 'Appli mobile, accès à distance', icon: 'phone' },
  { id: 'synchro', titre: 'Synchronisation', desc: 'Les PC du cabinet', icon: 'transfert' },
  { id: 'pc', titre: 'Ce PC', desc: 'Couleurs, démarrage, veille', icon: 'ecran' },
  { id: 'sauvegardes', titre: 'Sauvegardes', desc: 'Automatiques, export', icon: 'history' },
  { id: 'maj', titre: 'Mises à jour', desc: 'Version installée', icon: 'refresh' },
  { id: 'aide', titre: 'Aide et tutoriels', desc: 'Manuels, installation pas à pas', icon: 'aide' },
];
function renderParametres(main) {
  const st = S.data.settings;
  // Les réglages sont modifiés sur une copie, puis enregistrés avec le bouton « Enregistrer »
  const w = S.paramDraft || (S.paramDraft = structuredClone(st));
  const KEYS = ['rootDir', 'ouvrirApres', 'copieDir', 'copieSub', 'departement', 'retro', 'rayon', 'faitA', 'autoUpdate', 'syncDir'];
  const dirty = () => KEYS.some((k) => String(w[k] ?? '') !== String(st[k] ?? ''));
  const exemple = { nom: 'DUPONT', prenom: 'Marie' };
  const cat = PARAM_CATS.some((c) => c.id === S.paramCat) ? S.paramCat : PARAM_CATS[0].id;
  const COMMUN = '<span class="tag">Tout le cabinet</span>', CEPC = '<span class="tag grey">Ce PC</span>';
  // Une ligne : intitulé et explication à gauche, action à droite
  const ligne = (titre, texte, action) => `<div class="pm-ligne"><div><b>${titre}</b>${texte ? `<div class="muted small aide">${texte}</div>` : ''}</div><div class="pm-act">${action}</div></div>`;
  const coche = (id, on, titre, texte) => `<label class="pm-ligne pm-coche"><div><b>${titre}</b>${texte ? `<div class="muted small aide">${texte}</div>` : ''}</div><input type="checkbox" id="${id}" ${on ? 'checked' : ''}></label>`;
  const contenus = {
    agenda: `
      <section class="card"><h3>Agenda ${COMMUN}</h3>
        ${ligne('Cabinet', 'Horaires d’ouverture, durée des rendez-vous.', '<button class="btn" data-pm-agenda="cabinet">Régler…</button>')}
        ${ligne('Horaires des kinés', '', '<button class="btn" data-pm-agenda="kines">Régler…</button>')}
        ${ligne('Matériel', 'Appareils, piscine et créneaux réservés.', '<button class="btn" data-pm-agenda="materiel">Régler…</button>')}
        ${ligne('Affichage', '', '<button class="btn" data-pm-agenda="affichage">Régler…</button>')}
        ${ligne('Reprise de l’ancien logiciel', 'Patients et rendez-vous de Mon Rendez-vous Kiné ou d’un autre logiciel.', '<button class="btn" data-pm-import>Importer…</button>')}
      </section>
      <section class="card"><h3>Rappels aux patients ${COMMUN}</h3>
        ${ligne('SMS et e-mails de rappel', 'Activation, heure d’envoi, texte des messages, coordonnées du cabinet, compte e-mail.', '<button class="btn" data-pm-rappels>Régler…</button>')}
      </section>`,
    contrats: `
      <section class="card"><h3>Valeurs proposées dans un nouveau contrat ${COMMUN}</h3>
        <p class="muted small pm-intro">Pour un titulaire sans contrat précédent. Ensuite, les conditions de son dernier contrat sont reprises.</p>
        <div class="grid2">
          <label class="field"><span>Rétrocession</span><div class="suffix"><input type="number" id="sRetro" value="${esc(w.retro)}" min="0" max="100" step="0.5"><em>%</em></div></label>
          <label class="field"><span>Rayon de non-installation</span><div class="suffix"><input type="number" id="sRayon" value="${esc(w.rayon)}" min="0" step="0.5"><em>km</em></div></label>
          <label class="field"><span>Lieu de signature</span><input type="text" id="sFaitA" value="${esc(w.faitA)}" placeholder="Ville du cabinet"></label>
          <label class="field"><span>Département <span class="hint">(numéro ou nom)</span></span>
            ${depInput('id="sDep"', w.departement)}</label>
        </div>
      </section>
      <section class="card"><h3>Fichiers PDF ${CEPC}</h3>
        <p class="muted small pm-intro">Les contrats générés et signés sont posés sur le <b>Bureau</b>. Rangez-les où vous voulez : l’Historique les retrouve.</p>
        ${coche('ouvrir', w.ouvrirApres !== false, 'Ouvrir le PDF après sa génération')}
        <div class="field pm-bloc"><span>Dossier de rangement (facultatif)</span>
          <div class="row"><input type="text" readonly value="${esc(w.rootDir)}" placeholder="Non défini" style="flex:1">
            <button class="btn" data-root>Choisir…</button>${w.rootDir ? '<button class="btn" data-openroot>Ouvrir</button>' : ''}</div>
          <span class="hint">Sert seulement à retrouver les contrats que vous y rangez.</span></div>
        <div class="field pm-bloc"><span>Dossier de copie (facultatif)</span>
          <div class="row"><input type="text" readonly value="${esc(w.copieDir)}" placeholder="Aucun : pas de copie" style="flex:1">
            <button class="btn" data-copie>Choisir…</button>
            ${w.copieDir ? '<button class="btn" data-opencopie>Ouvrir</button><button class="btn" data-nocopie>Ne plus copier</button>' : ''}</div>
          <span class="hint">Reçoit une copie de chaque contrat généré.</span></div>
        ${w.copieDir ? `<label class="field pm-bloc"><span>Rangement des copies</span>
          <select name="copieSub" style="width:auto;align-self:flex-start"><option value="aucun" ${w.copieSub === 'aucun' ? 'selected' : ''}>Tous les contrats ensemble</option>
            <option value="remplacant" ${w.copieSub === 'remplacant' ? 'selected' : ''}>Un sous-dossier par remplaçant</option>
            <option value="titulaire" ${w.copieSub === 'titulaire' ? 'selected' : ''}>Un sous-dossier par titulaire</option></select>
          <span class="hint">Exemple : <b>${esc(w.copieDir)}${w.copieSub !== 'aucun' ? `\\${esc(P.folderName(exemple))}` : ''}\\rempla … pour … Mois AA.pdf</b></span></label>` : ''}
        <details class="pm-plus aide"><summary>Comment les fichiers sont nommés et retrouvés</summary>
          <p>Nom des fichiers : <b>rempla Surnom (remplaçant) pour Surnom (titulaire) Mois AA.pdf</b>, par exemple « rempla Nanou pour Mimi Mai 27 » : mois et année du début du remplacement, prénom si pas de surnom.</p>
          <p>Dans le dossier de rangement, chaque titulaire a un sous-dossier « NOM Prénom », sauf si un autre dossier est choisi dans sa fiche.</p></details>
      </section>`,
    telephones: telephoneSectionHTML(),
    aide: aideSectionHTML(),
    synchro: syncSectionHTML(w),
    pc: `
      <section class="card"><h3>Affichage</h3>
        <div class="amb" role="group" aria-label="Ambiance">${AMBIANCES.map(([id, nom, ...c]) => `<button type="button" data-amb="${id}" class="${id === agAmbiance() ? 'on' : ''}" aria-pressed="${id === agAmbiance()}">${c.map((x) => `<i style="background:${x}"></i>`).join('')}${nom}</button>`).join('')}</div>
        ${coche('pcSombre', agSombre(), 'Mode sombre')}
        ${coche('pcAides', aidesVisibles(), 'Afficher les textes d’aide')}
      </section>
      <section class="card"><h3>Démarrage et arrière-plan</h3>
        ${coche('demarrageWindows', st.demarrageWindows !== false, 'Démarrer avec Windows', 'Sans ouvrir la fenêtre : l’application attend près de l’horloge.')}
        ${coche('resterActif', st.resterActif !== false, 'Rester active quand on ferme la fenêtre', 'Nécessaire à la synchronisation et aux téléphones. Pour la fermer vraiment : clic droit sur l’icône près de l’horloge › Quitter.')}
        ${coche('telEveil', st.eveil, 'Empêcher la mise en veille', 'À cocher sur le PC qui reste allumé, pour répondre aux téléphones jour et nuit. L’écran peut s’éteindre.')}
      </section>
      <section class="card"><h3>Passe-plat</h3>
        <div class="field pm-bloc"><span>Dossier du passe-plat</span>
          <div class="row"><input type="text" id="ppDossier" readonly value="${esc(ppDossier())}" placeholder="Bureau" style="flex:1">
            <button class="btn" data-ppdos>Choisir…</button>${ppDossier() ? '<button class="btn" data-ppouvrir>Ouvrir</button><button class="btn" data-ppbureau>Bureau</button>' : ''}</div>
          <span class="hint">Reçoit les documents scannés avec un téléphone et les fichiers des autres PC. S’il est introuvable, ils vont sur le Bureau. Les contrats signés restent sur le Bureau.</span></div>
      </section>
      <section class="card"><h3>Raccourcis</h3>
        ${ligne('Bureau et menu Démarrer', 'À refaire si le dossier de l’application est déplacé.', '<button class="btn" data-shortcut>Créer les raccourcis</button>')}
      </section>`,
    sauvegardes: `
      <section class="card"><h3>Sauvegarde automatique ${CEPC}</h3>
        <p class="muted small pm-intro">Une copie complète par jour (annuaire, contrats, paramètres, agenda, archives). Les <b>5 derniers jours</b> sont gardés.</p>
        <div id="sauvJour" class="muted small">Lecture…</div>
        <div class="row" style="margin-top:12px"><button class="btn" data-sauv-now>Sauvegarder maintenant</button><button class="btn" data-sauv-dossier>Ouvrir le dossier</button></div>
      </section>
      <section class="card"><h3>Sauvegarde dans un fichier</h3>
        <p class="muted small pm-intro">Annuaire, contrats, planning et paramètres, <b>sans l’agenda ni les patients</b> (ils sont dans la sauvegarde automatique).</p>
        ${ligne('Exporter', 'Pour en garder une copie sur une clé USB, par exemple.', '<button class="btn" data-export>Exporter…</button>')}
        ${ligne('Restaurer', 'Remplace les données actuelles par celles du fichier.', '<button class="btn" data-import>Restaurer…</button>')}
        <details class="pm-plus"><summary>Où sont mes données ?</summary><p>Uniquement sur cet ordinateur :<br><code>${esc(S.info.dataFile)}</code></p></details>
      </section>`,
    maj: `
      <section class="card"><h3>Mises à jour ${CEPC}</h3>
        ${ligne('Version installée : ' + esc(S.info.version), '', '<button class="btn" data-ucheck>Rechercher une mise à jour</button>')}
        ${coche('autoUpdate', w.autoUpdate !== false, 'Vérifier au démarrage', 'Nécessite Internet. Aucune donnée n’est envoyée.')}
      </section>
      <section class="card"><h3>Modèle de contrat</h3>
        <p class="muted small" style="margin:0">Contrat établi d’après le contrat-type de remplacement (remplaçant libéral) du Conseil national de l’ordre des masseurs-kinésithérapeutes, version du 28/03/2023. Vérifiez que ce modèle est toujours celui en vigueur auprès de l’Ordre.</p>
      </section>`,
  };
  main.innerHTML = `
    <div class="page pm-page">
      <div class="page-head"><h1>Paramètres</h1></div>
      <div class="pm-grille">
        <nav class="pm-nav" aria-label="Catégories">${PARAM_CATS.map((c) => `<button type="button" data-pm="${c.id}"><span class="pm-ico">${ICONS[c.icon]}</span><span><b>${c.titre}</b><span class="pm-desc">${c.desc}</span></span></button>`).join('')}</nav>
        <div class="pm-corps">
          ${PARAM_CATS.map((c) => `<div data-pm-cat="${c.id}"><h2 class="pm-titre">${c.titre}</h2>${contenus[c.id]}</div>`).join('')}
          <div class="save-bar" id="pmBarre">
            <span class="state" id="saveState"></span>
            <button class="btn" data-cancel>Annuler les modifications</button>
            <button class="btn primary" data-save>Enregistrer</button>
          </div>
        </div>
      </div>
    </div>`;
  // Une seule catégorie affichée à la fois ; les modifications en attente sont gardées en passant de l'une à l'autre
  const montrer = (id) => {
    S.paramCat = id;
    pageNoter();
    $$('[data-pm-cat]', main).forEach((x) => { x.hidden = x.dataset.pmCat !== id; });
    $$('[data-pm]', main).forEach((b) => { const on = b.dataset.pm === id; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  };
  $$('[data-pm]', main).forEach((b) => b.onclick = () => { montrer(b.dataset.pm); main.scrollTop = 0; });
  montrer(cat);
  $$('[data-pm-agenda]', main).forEach((b) => b.onclick = () => ouvrirReglagesAgenda(b.dataset.pmAgenda));
  const reglagePC = (id, cle) => { $(id, main).onchange = (e) => { try { localStorage.setItem(cle, e.target.checked ? '1' : '0'); } catch {} agPeindre(); document.body.classList.toggle('aides', aidesVisibles()); }; };
  $$('[data-amb]', main).forEach((b) => b.onclick = () => { try { localStorage.setItem('lbk-ambiance', b.dataset.amb); } catch {} agPeindre(); $$('[data-amb]', main).forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); });
  reglagePC('#pcSombre', 'lbk-sombre'); reglagePC('#pcAides', 'lbk-aides');
  $('[data-pm-import]', main).onclick = () => ouvrirImportAgenda();
  $('[data-pm-rappels]', main).onclick = () => ouvrirRappels('reglages');

  const refresh = () => {
    const d = dirty();
    const el = $('#saveState', main);
    $('#pmBarre', main).hidden = !d; // seulement s'il y a quelque chose à enregistrer
    el.className = 'state' + (d ? ' dirty' : '');
    el.textContent = d ? 'Modifications non enregistrées' : 'Paramètres enregistrés';
    $('[data-save]', main).disabled = !d;
    $('[data-cancel]', main).disabled = !d;
  };
  const enregistrer = async () => {
    w.faitA = CAP.ville(w.faitA);
    w.departement = DEP.canon(w.departement) || DEP.DEFAUT;
    const syncChange = w.syncDir !== st.syncDir;
    KEYS.forEach((k) => { st[k] = w[k]; });
    await persist();
    S.paramDraft = null;
    renderSyncBadge();
    if (syncChange && st.syncDir) synchroniser({ manuel: true });
    toast('Paramètres enregistrés.', 'ok');
  };
  // Quitter l'écran avec des modifications en attente : enregistrer, abandonner ou rester
  S.leaveGuard = async () => {
    if (!dirty()) { S.paramDraft = null; return true; }
    const r = await choice({
      title: 'Modifications non enregistrées',
      message: 'Voulez-vous enregistrer les modifications des paramètres ?',
      options: [['', 'Rester'], ['non', 'Ne pas enregistrer'], ['oui', 'Enregistrer', true]],
    });
    if (!r) return false;
    if (r === 'oui') await enregistrer(); else S.paramDraft = null;
    return true;
  };

  $('[data-save]', main).onclick = async () => { await enregistrer(); render(); };
  $('[data-cancel]', main).onclick = () => { S.paramDraft = null; render(); };
  $('[data-root]', main).onclick = async () => {
    const d = await api.chooseDir({ title: 'Dossier principal des contrats', defaultPath: w.rootDir || S.info.documents });
    if (d) { w.rootDir = d; render(); }
  };
  if ($('[data-openroot]', main)) $('[data-openroot]', main).onclick = () => api.openPath(w.rootDir);
  $('[data-copie]', main).onclick = async () => {
    const d = await api.chooseDir({ title: 'Dossier doublon des contrats', defaultPath: w.copieDir || w.rootDir || S.info.documents });
    if (d) { w.copieDir = d; render(); }
  };
  if ($('[data-opencopie]', main)) $('[data-opencopie]', main).onclick = () => api.openPath(w.copieDir);
  if ($('[data-nocopie]', main)) $('[data-nocopie]', main).onclick = () => { w.copieDir = ''; render(); };
  $('[data-sync]', main).onclick = async () => {
    const d = await api.chooseDir({ title: 'Dossier partagé pour la synchronisation', defaultPath: w.syncDir || undefined });
    if (d) { w.syncDir = d; render(); }
  };
  $('[data-ppdos]', main).onclick = async () => {
    const d = await api.chooseDir({ title: 'Dossier du passe-plat', defaultPath: ppDossier() || bureauPC() || undefined });
    if (d) { await ppReglerDossier(memeChemin(d.replace(/[\\/]+$/, ''), bureauPC().replace(/[\\/]+$/, '')) ? '' : d); render(); }
  };
  if ($('[data-ppouvrir]', main)) $('[data-ppouvrir]', main).onclick = async () => { if (await api.openPath(ppDossier())) toast('Dossier introuvable : les documents vont sur le Bureau.', 'err'); };
  if ($('[data-ppbureau]', main)) $('[data-ppbureau]', main).onclick = async () => { await ppReglerDossier(''); render(); };
  if ($('[data-nosync]', main)) $('[data-nosync]', main).onclick = () => { w.syncDir = ''; render(); };
  bindSyncSection(main);
  bindTelephoneSection(main);
  bindAideSection(main);
  $$('[name="copieSub"]', main).forEach((r) => r.onchange = () => { w.copieSub = r.value; render(); });
  $('#ouvrir').onchange = (e) => { w.ouvrirApres = e.target.checked; refresh(); };
  $('#autoUpdate').onchange = (e) => { w.autoUpdate = e.target.checked; refresh(); };
  // Appliqué tout de suite (sans « Enregistrer ») : réglage propre à ce PC
  $('#resterActif').onchange = async (e) => {
    st.resterActif = w.resterActif = e.target.checked;
    api.setTray(st.resterActif);
    await persist();
    toast(st.resterActif ? 'La croix gardera l’application active en arrière-plan.' : 'La croix fermera l’application.', 'ok');
  };
  $('#demarrageWindows').onchange = async (e) => {
    st.demarrageWindows = w.demarrageWindows = e.target.checked;
    try { await api.autostart(st.demarrageWindows); } catch (err) { toast('Réglage du démarrage impossible : ' + err.message, 'err'); }
    await persist();
    toast(st.demarrageWindows ? 'L’application démarrera avec Windows, dans la zone de notification.' : 'L’application ne démarrera plus avec Windows.', 'ok');
  };
  bindDep($('#sDep'));
  bindCaps($('#sFaitA'), 'ville');
  $('#sRetro').oninput = (e) => { w.retro = e.target.value; refresh(); };
  $('#sRayon').oninput = (e) => { w.rayon = e.target.value; refresh(); };
  $('#sFaitA').oninput = (e) => { w.faitA = e.target.value.trim(); refresh(); };
  $('#sDep').oninput = (e) => { w.departement = e.target.value.trim(); refresh(); };
  $('[data-ucheck]', main).onclick = async (e) => {
    const b = e.currentTarget; b.disabled = true; b.textContent = 'Recherche…';
    await checkForUpdate(true);
    b.disabled = false; b.textContent = 'Rechercher une mise à jour';
  };
  $('[data-shortcut]', main).onclick = async () => {
    try { await api.createShortcut(); toast('Raccourcis « Les Baux Kinés » créés sur le Bureau et dans le menu Démarrer.', 'ok'); }
    catch (e) { toast('Impossible de créer les raccourcis : ' + e.message, 'err'); }
  };
  const dessinerSauv = async () => {
    const box = $('#sauvJour', main); if (!box) return;
    let r; try { r = await api.backupList(); } catch (e) { box.textContent = 'Sauvegardes illisibles : ' + e.message; return; }
    S.sauvDossier = r.dossier;
    if (!r.liste.length) { box.textContent = 'Aucune sauvegarde pour l’instant.'; return; }
    box.innerHTML = `<table class="list"><tbody>${r.liste.map((x, i) => `<tr><td>${i === 0 ? '<b>' : ''}${esc(capitaliser(D.long(x.nom)))}${i === 0 ? '</b>' : ''}</td><td class="muted small">faite à ${esc(x.le.slice(11, 16))} · ${Math.max(1, Math.round(x.taille / 1024))} Ko</td><td style="text-align:right"><button class="btn sm" data-sauv-rest="${esc(x.nom)}">Restaurer</button></td></tr>`).join('')}</tbody></table>`;
    $$('[data-sauv-rest]', box).forEach((b) => b.onclick = async () => {
      if (!await ask({ title: 'Restaurer cette sauvegarde ?', message: `Les données de ce PC (annuaire, contrats, paramètres, agenda) reviennent à leur état du <b>${esc(b.dataset.sauvRest.split('-').reverse().join('/'))}</b>.<br><br>L’état actuel est d’abord mis de côté dans « Sauvegardes ». L’application se recharge ensuite.`, ok: 'Restaurer', danger: true })) return;
      try { await api.backupRestore(b.dataset.sauvRest); toast('Sauvegarde restaurée : rechargement…', 'ok'); setTimeout(() => location.reload(), 600); }
      catch (e) { toast('Restauration impossible : ' + e.message, 'err'); }
    });
  };
  dessinerSauv();
  $('[data-sauv-now]', main).onclick = async () => { await api.backupNow(); toast('Sauvegarde du jour faite.', 'ok'); dessinerSauv(); };
  $('[data-sauv-dossier]', main).onclick = async () => { if (!S.sauvDossier) await dessinerSauv(); if (S.sauvDossier) api.showItem(S.sauvDossier); };
  $('[data-export]', main).onclick = async () => { const p = await api.exportData(S.data); if (p) toast('Sauvegarde exportée.', 'ok', [['Dossier', () => api.showItem(p)]]); };
  $('[data-import]', main).onclick = async () => {
    let d;
    try { d = await api.importData(); } catch (e) { return toast('Fichier illisible.', 'err'); }
    if (!d) return;
    if (!Array.isArray(d.personnes) || !Array.isArray(d.contrats)) return toast('Ce fichier n’est pas une sauvegarde Les Baux Kinés.', 'err');
    if (!await ask({ title: 'Restaurer cette sauvegarde ?', message: `Elle contient ${d.personnes.length} fiche(s) et ${d.contrats.length} contrat(s).<br><br>Les données actuelles seront <b>remplacées</b>.`, ok: 'Restaurer', danger: true })) return;
    S.data = normalize(d); S.draft = null; S.paramDraft = null;
    syncSnapshot(); // une restauration ne supprime rien sur l'autre PC
    await persist(); render(); toast('Sauvegarde restaurée.', 'ok');
  };
  refresh();
}

// ====================================================================
// Démarrage
// ====================================================================
function normalize(d) {
  const base = DEFAULT_DATA();
  if (!d || typeof d !== 'object') return base;
  const personnes = (d.personnes || []).map((p) => (p.cdo ? { ...p, cdo: DEP.canon(p.cdo) } : p));
  return {
    ...base, ...d, settings: { ...base.settings, ...(d.settings || {}) }, personnes, contrats: d.contrats || [], memo: d.memo || {},
    absences: d.absences || [], domiciles: d.domiciles || [], supprimes: d.supprimes || {}, contratsArchives: d.contratsArchives || [], telephones: d.telephones || [],
  };
}

// ====================================================================
// MISES À JOUR (dépôt GitHub)
// ====================================================================
async function checkForUpdate(manual) {
  let r;
  try { r = await api.checkUpdate(); } catch (e) {
    if (manual) toast('Impossible de vérifier les mises à jour (pas de connexion Internet ?).', 'err');
    return null;
  }
  S.update = r;
  if (!r.available) {
    if (manual) toast(r.enAttente ? `La version ${r.latest} est en cours de publication : réessayez dans quelques minutes.` : `Vous avez la dernière version (${r.current}).`, 'ok');
    $('#updateBar').innerHTML = '';
    return r;
  }
  if (manual || r.latest !== S.data.settings.skipVersion) showUpdateBar(r);
  return r;
}

function showUpdateBar(r) {
  const bar = $('#updateBar');
  bar.innerHTML = `<div class="update-bar">
      <span>Nouvelle version <b>${esc(r.latest)}</b> disponible (vous avez la ${esc(r.current)}).</span>
      <button class="link-btn" data-unotes>Voir les nouveautés</button>
      <span class="sp"></span>
      <button class="btn primary" data-ugo>${r.installed ? 'Mettre à jour maintenant' : 'Télécharger'}</button>
      <button class="btn" data-ulater>Plus tard</button>
      <button class="link-btn" data-uskip>Ignorer cette version</button></div>`;
  $('[data-unotes]', bar).onclick = () => {
    const m = modal({
      title: `Nouveautés de la version ${r.latest}`,
      body: `<div class="notes">${esc(r.notes || 'Pas de description.')}</div>`,
      footer: '<button class="btn" data-c>Fermer</button><button class="btn primary" data-g>Mettre à jour</button>',
    });
    $('[data-c]', m.el).onclick = () => m.close();
    $('[data-g]', m.el).onclick = () => { m.close(); installUpdate(r); };
  };
  $('[data-ugo]', bar).onclick = () => installUpdate(r);
  $('[data-ulater]', bar).onclick = () => { bar.innerHTML = ''; };
  $('[data-uskip]', bar).onclick = async () => {
    S.data.settings.skipVersion = r.latest; await persist();
    bar.innerHTML = ''; toast(`La version ${r.latest} ne sera plus proposée automatiquement (Paramètres → Rechercher).`);
  };
}

async function installUpdate(r) {
  if (!r.installed) {
    // Version portable : on ouvre la page de téléchargement
    api.openUrl(r.pageUrl);
    return toast('Version portable : téléchargez le nouveau fichier sur la page qui vient de s’ouvrir.');
  }
  if (!r.assetUrl && !r.zipUrl) return toast('Cette version ne contient pas de fichier de mise à jour. Réessayez plus tard.', 'err');
  const draftEnCours = S.draft && !S.draft.done && (S.draft.titulaireId || S.draft.debut);
  const ok = await ask({
    title: `Mettre à jour vers la version ${r.latest} ?`,
    message: `L’application va se fermer, installer la nouvelle version puis se rouvrir (quelques secondes).<br><br>
      Vos données (annuaire, historique, conditions, paramètres) sont conservées, et une copie de sauvegarde est faite juste avant.
      ${draftEnCours ? '<br><br><b>Le contrat en cours de saisie, pas encore généré, sera perdu.</b>' : ''}`,
    ok: 'Mettre à jour',
  });
  if (!ok) return;
  const screen = document.createElement('div');
  screen.className = 'busy-screen';
  screen.innerHTML = `<div class="spinner"></div><div>Téléchargement de la version ${esc(r.latest)}…</div><div class="muted small">L’application va redémarrer automatiquement.</div>`;
  document.body.appendChild(screen);
  try {
    await api.installUpdate(r);
    screen.children[1].textContent = 'Redémarrage…';
  } catch (e) {
    screen.remove();
    toast('Mise à jour impossible : ' + e.message, 'err');
  }
}

(async function init() {
  S.info = await api.info();
  S.data = normalize(await api.loadData());
  const doublons = dedoublonner(S.data); // fiches et contrats en double (saisis sur deux PC avant l'association)
  syncSnapshot();
  if (doublons) { await api.saveData(S.data); setTimeout(() => toast(`${doublons} doublon(s) fusionné(s) dans l’annuaire et l’historique.`, 'ok'), 1500); }
  $('#brand').onclick = () => go('home');
  $('#pagePrec').innerHTML = $('#pageSuiv').innerHTML = ico('retour', 17);
  $('#pagePrec').onclick = () => pageAller(-1); $('#pageSuiv').onclick = () => pageAller(1);
  document.body.insertAdjacentHTML('beforeend', `<datalist id="dep-list">${DEP.suggestions().map((x) => `<option value="${esc(x)}">`).join('')}</datalist>`);
  // Barre du haut : icônes des tuiles (nom en info-bulle)
  const NAV_ICONES = {
    agenda: [ICONS.agenda, 'Agenda des rendez-vous'], patients: [ICONS.patient, 'Patients'], messages: [ICONS.message, 'Messagerie interne'],
    annuaire: [ICONS.people, 'Annuaire (titulaires, remplaçants, secrétariat)'], historique: [ICONS.history, 'Contrats (historique)'],
    planning: [ICONS.calendar, 'Planning des absences'], domicile: [ICONS.house, 'Soins à domicile'], parametres: [ICONS.gear, 'Paramètres'],
    transfert: [ICONS.transfert, 'Passe-plat : envoyer des fichiers à un autre PC'],
  };
  $$('#topnav [data-nav]').forEach((b) => {
    const x = NAV_ICONES[b.dataset.nav];
    if (!x) return;
    b.innerHTML = x[0] + (x[2] ? `<span class="nav-lettre">${x[2]}</span>` : '');
    b.title = x[1]; b.setAttribute('aria-label', x[1]);
    b.classList.add('nav-icone');
  });
  $$('#topnav [data-nav]').forEach((b) => b.onclick = () => {
    const n = b.dataset.nav;
    if (n === 'titulaire' || n === 'remplacant') go('annuaire', { tab: n });
    else if (n === 'patients' || n === 'agenda') { AGV.onglet = n === 'patients' ? 'patients' : 'agenda'; go('agenda'); }
    else go(n);
  });
  // Remplaçants : plus de signature ni de paraphe enregistrés (ils signent eux-mêmes chaque contrat)
  let sigRetirees = 0;
  for (const p of S.data.personnes) if (p.role !== 'titulaire' && (p.signature || p.paraphe)) { delete p.signature; delete p.paraphe; sigRetirees++; }
  if (sigRetirees) await persist();
  await agCharger();
  render();
  icDemarrer(); // calendriers partagés
  setTimeout(() => chDemarrer().catch(() => {}), 3000); // patients chroniques : prolonge les rendez-vous de chaque semaine
  surveillerMenus();
  majBadgeMessages();
  ppPastille();
  if (typeof rpDemarrer === 'function') rpDemarrer();
  initTelephones();
  mjDemarrer();
  demarrerSync();
  setTimeout(annoncerAnniversaires, 800);
  // Vacances scolaires : calendrier officiel actualisé en arrière-plan (au plus une fois par semaine)
  VACANCES.actualiser().then((nouveau) => { if (nouveau && ['planning', 'contrat'].includes(S.view)) render(); });
  // Vérification au démarrage ; en cas d'échec réseau, nouvelles tentatives après 20 s, 1 min, 5 min
  const delays = [20000, 60000, 300000];
  const autoCheck = async (attempt) => {
    const r = await checkForUpdate(false);
    if (!r && attempt < delays.length) setTimeout(() => autoCheck(attempt + 1), delays[attempt]);
  };
  if (ppDossier()) api.dossierPP(ppDossier()).catch(() => {});
  Promise.resolve().then(() => api.setTray(S.data.settings.resterActif !== false)).catch(() => {});
  // Serveur des téléphones 24 h/24 : pas de mise en veille de ce PC (réglage propre à chaque PC)
  if (S.data.settings.eveil) api.eveil(true).catch(() => {});
  // Démarrage avec Windows (activé par défaut) : inscription remise à jour à chaque lancement (chemin de l'exe)
  Promise.resolve().then(() => api.autostart(S.data.settings.demarrageWindows !== false)).catch(() => {});
  if (S.data.settings.autoUpdate !== false) setTimeout(() => autoCheck(0), 2000);
})();
