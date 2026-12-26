// Base fictive (patients, kinés et numéros inventés) : node fictif.mjs <dossier>
import fs from 'node:fs'; import path from 'node:path';
const BASE = path.resolve(process.argv[2]);
let g = 20261224; const R = () => { g = (g + 0x6D2B79F5) | 0; let t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = (n) => Math.floor(R() * n), un = (l) => l[ri(l.length)], mel = (l) => { l = [...l]; for (let i = l.length - 1; i > 0; i--) { const j = ri(i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l; };
const p2 = (n) => String(n).padStart(2, '0'), hm = (m) => p2(Math.floor(m / 60)) + ':' + p2(m % 60), iso = (d) => d.toLocaleDateString('sv');
const NOW = new Date(Date.now() + Number(process.env.LBK_DECALAGE || 0)), now = NOW.toISOString(), AUJ = iso(NOW), MAINT = AUJ + hm(NOW.getHours() * 60 + NOW.getMinutes());
const K = [['gaudry', 'Marius', 'GAUDRY', '06 39 98 90 01'], ['arnal', 'Odilon', 'ARNAL', '06 39 98 90 02'], ['delort', 'Jude', 'DELORT', '06 39 98 90 03'], ['grasset', 'Mila', 'GRASSET', '06 39 98 90 04'], ['hebrard', 'Jonas', 'HEBRARD', '06 39 98 90 05'], ['zerbib', 'Gaspard', 'ZERBIB', '06 39 98 90 06'], ['kerjean', 'Octavie', 'KERJEAN', '06 39 98 90 07'], ['lestang', 'Samuel', 'LESTANG', '06 39 98 90 08'], ['cabrol', 'Justin', 'CABROL', '06 39 98 90 09'], ['fictif', 'Camille', 'FICTIF', '06 39 98 99 99']];
const kid = K.map((k) => 'k-' + k[0]);
const personne = (id, role, prenom, nom, tel, plus = {}) => ({ id, role, civilite: '', nom, prenom, surnom: '', telephone: tel, email: '', adresse: '', cdo: 'l’Hérault', numeroOrdre: '', naissanceDate: '', naissanceLieu: '', notes: '', maj: now, ...plus });

// ---------- Planning : 5 kinés par créneau ; 3 matins + 5 après-midi/soirs = 31 h ----------
const SH = { M: [480, 750], A: [780, 990], S: [990, 1200] };
const slots = []; for (let j = 1; j <= 6; j++) for (const s of j === 6 ? ['M'] : ['M', 'A', 'S']) slots.push([j, s]);
const occ = slots.map(() => mel([...Array(10).keys()]).slice(0, 5));
const cout = (k) => { let M = 0, A = 0, S = 0, c = 0, jours = 0; for (let j = 1; j <= 6; j++) { const f = (s) => { const i = slots.findIndex((x) => x[0] === j && x[1] === s); return i >= 0 && occ[i].includes(k) ? 1 : 0; }; const m = f('M'), a = f('A'), s = f('S'); M += m; A += a; S += s; if (m + a + s) jours++; if (m + a + s === 3) c += 30; if (m && s && !a) c += 1; }
  return c + 20 * Math.abs(M - 3) + 20 * Math.abs(A + S - 5) + 25 * Math.max(0, 2 - S) + 5 * Math.max(0, S - 3) + 4 * Math.max(0, jours - 5); };
let tot = kid.reduce((s, _, k) => s + cout(k), 0), best = tot, bo = JSON.stringify(occ);
for (let n = 0; n < 400000; n++) { const T = 6 * (1 - n / 400000) + 0.05, i = ri(slots.length), x = ri(5), nk = ri(10); if (occ[i].includes(nk)) continue; const i2 = ri(slots.length), o = occ[i][x];
  // échange entre deux créneaux (garde 5 kinés partout)
  if (R() < 0.5) { const av = cout(o) + cout(nk); occ[i][x] = nk; const d = cout(o) + cout(nk) - av; if (d <= 0 || R() < Math.exp(-d / T)) { tot += d; if (tot < best) { best = tot; bo = JSON.stringify(occ); } } else occ[i][x] = o; continue; }
  const y = occ[i2].indexOf(nk); if (i2 !== i && (y < 0 || occ[i2].includes(o))) continue; if (i2 === i) continue;
  const av = cout(o) + cout(nk); occ[i][x] = nk; occ[i2][y] = o; const d = cout(o) + cout(nk) - av;
  if (d <= 0 || R() < Math.exp(-d / T)) { tot += d; if (tot < best) { best = tot; bo = JSON.stringify(occ); } } else { occ[i][x] = o; occ[i2][y] = nk; } }
const O = JSON.parse(bo); const horaires = {}; const cell = kid.map(() => ({}));
kid.forEach((id, k) => { horaires[id] = {}; for (let j = 1; j <= 6; j++) { const l = []; slots.forEach(([a, s], i) => { if (a === j && O[i].includes(k)) l.push(SH[s]); }); if (!l.length) continue;
  const f = l.reduce((r, [a, b]) => { const d = r[r.length - 1]; if (d && d[1] === a) d[1] = b; else r.push([a, b]); return r; }, []); horaires[id][j] = f.map(([a, b]) => [hm(a), hm(b)]);
  cell[k][j] = {}; for (const [a, b] of f) for (let m = a; m + 30 <= b; m += 30) cell[k][j][m] = null; } });

// ---------- Patients ----------
const PF = 'Marie Jeanne Françoise Monique Catherine Nathalie Isabelle Sylvie Martine Sophie Christine Valérie Sandrine Céline Julie Camille Léa Manon Chloé Emma Inès Louise Jade Zoé Lucie Pauline Élodie Aurélie Brigitte Danielle Nicole Odette Simone Yvette Fatima Rosa Carmen Hélène Agnès Florence'.split(' ');
const PH = 'Jean Pierre Michel André Philippe Alain Bernard Patrick Daniel Christophe Laurent Éric Stéphane Nicolas Thierry Pascal David Thomas Antoine Maxime Hugo Lucas Théo Nathan Louis Gabriel Raphaël Arthur Paul Marcel Roger Robert René Gérard Karim Manuel Antonio Benoît Vincent Romain'.split(' ');
const NOMS = 'ABADIE ALBERT ARNAUD AUBERT AZÉMA BARTHEZ BASTIDE BENOIT BLANC BONNET BOUSQUET BOYER BRUN CABANEL CALMETTE CARRIÈRE CAUSSE CAZALS CHABERT COMBES COSTE COULET CROS DAUDÉ DELMAS DUMAS ESPINASSE ESTÈVE FABRE FAURE FERRER FONTAINE FOURNIER GALZIN GARCIA GAUBERT GELY GINESTE GRANIER GUIRAUD HÉRAL ICARD JOURDAN LACOMBE LAFON LAURENS LOPEZ MARTIN MARTINEZ MAS MAURIN MAZEL MEUNIER MOLINIER MONTAGNE MOREL NAVARRO NOUGARET OLIVE PAGÈS PASTOR PÉREZ PEYRE PONS POUJOL PRADEL PUECH RAYNAUD RICARD RIGAL ROCHE ROQUES ROUQUETTE ROUSSEL SABATIER SALLES SANCHEZ SERRE SICARD SOULIER TEISSIER TERRAL THOMAS TORRES VALETTE VERDIER VERGNES VIALA VIDAL VIGUIER'.split(' ');
const VILLES = [['34560', 'Poussan'], ['34540', 'Balaruc-le-Vieux'], ['34540', 'Balaruc-les-Bains'], ['34770', 'Gigean'], ['34560', 'Montbazin'], ['34140', 'Loupian'], ['34140', 'Mèze'], ['34110', 'Frontignan'], ['34200', 'Sète'], ['34560', 'Villeveyrac']];
const RUES = 'rue des Exemples,avenue du Modèle,chemin de la Fiction,impasse des Essais,place du Test,rue de l’Échantillon'.split(',');
const MOT = 'Lombalgie|Cervicalgie|Rééducation épaule|Prothèse totale de genou|Prothèse totale de hanche|Entorse de cheville|Ligamentoplastie LCA|Tendinopathie d’Achille|Épicondylite|Sciatique|Capsulite|Canal carpien opéré|Fracture du poignet|Syndrome rotulien|Rééducation de la marche|Scoliose|Drainage lymphatique|Kiné vestibulaire|Fibromyalgie|Coiffe des rotateurs opérée'.split('|');
const sans = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
const patients = [], vus = new Set();
while (patients.length < 150) { const i = patients.length, f = R() < 0.55, nom = i < 92 ? NOMS[i % NOMS.length] : un(NOMS), prenom = un(f ? PF : PH); if (vus.has(nom + prenom)) continue; vus.add(nom + prenom);
  const v = un(VILLES), fixe = R() < 0.12, an = 1936 + ri(80);
  patients.push({ id: 'pt-f' + String(i + 1).padStart(3, '0'), civilite: f ? 'Mme' : 'M.', nom, prenom, naissance: `${an}-${p2(1 + ri(12))}-${p2(1 + ri(28))}`,
    tel: fixe ? `04 65 71 ${p2(ri(100))} ${p2(i % 100)}` : `06 39 98 ${p2(Math.floor(i / 100))} ${p2(i % 100)}`, tel2: !fixe && R() < 0.15 ? `04 65 71 ${p2(ri(100))} ${p2(ri(100))}` : '',
    email: R() < 0.6 ? `${sans(prenom)}.${sans(nom)}@example.com` : '', adresse: `${1 + ri(60)} ${un(RUES)}, ${v[0]} ${v[1]}`, kineId: kid[i % 10],
    note: R() < 0.15 ? un(['Préfère les rendez-vous en fin de journée', 'Ordonnance à renouveler', 'Vient avec un accompagnant', 'Allergie au latex (fictif)', 'Prévenir par téléphone']) : '', ...(R() < 0.05 ? { sansRappel: true } : {}), creeLe: now, maj: now, _v: v, _m: un(MOT) }); }

// ---------- Semaine type ----------
const materiels = [{ id: 'mt-onde', nom: 'Onde de choc', quantite: 1 }, { id: 'mt-presso', nom: 'Pressothérapie', quantite: 2 }, { id: 'mt-piscine', nom: 'Piscine', quantite: 5, groupe: true, seances: [] }];
const serie = []; // { p, k, j, m, n(cellules), mat, dom, sid }
const prisPat = {}; const matOcc = {};
const poser = (p, k, j, m, n, x = {}) => { serie.push({ p, k, j, m, n, ...x }); (prisPat[p.id] = prisPat[p.id] || new Set()).add(j); };
// Piscine : deux séances d'une heure par semaine (kinés 0 et 3), 4 à 5 patients
for (const k of [0, 3]) { const js = Object.keys(cell[k]).map(Number).filter((j) => j < 6 && 600 in cell[k][j]), j = js[k % js.length]; const pl = patients.filter((p) => p.kineId === kid[k]).slice(0, k ? 4 : 5);
  cell[k][j][600] = cell[k][j][630] = 'piscine'; materiels[2].seances.push({ prat: kid[k], jours: [j], horaires: '10h-11h' }); pl.forEach((p) => poser(p, k, j, 600, 2, { mat: 'mt-piscine' })); }
const domiciles = []; let nd = 0;
patients.forEach((p, i) => { const k = i % 10; let f = un([1, 2, 2, 2, 3, 3, 3]); const dom = i >= 20 && i < 30; const joursDom = {};
  f -= prisPat[p.id] ? 1 : 0;
  const soir = R() < 0.35;
  for (const j of mel(Object.keys(cell[k]).map(Number))) { if (f <= 0) break; if (prisPat[p.id]?.has(j) || (dom && j === 6)) continue; const n = R() < 0.08 ? 2 : 1;
    const libres = Object.keys(cell[k][j]).map(Number).filter((m) => { for (let q = 0; q < n; q++) if (cell[k][j][m + 30 * q] !== null) return false; return true; }); if (!libres.length) continue;
    const pref = libres.filter((m) => (soir ? m >= 990 : m < 990)); const m = un(pref.length ? pref : libres); for (let q = 0; q < n; q++) cell[k][j][m + 30 * q] = p.id;
    let mat = ''; if (!dom && R() < 0.14) { const c = un(['mt-onde', 'mt-presso']), max = c === 'mt-onde' ? 1 : 2; const cl = [...Array(n).keys()].map((q) => c + j + '|' + (m + 30 * q)); if (cl.every((z) => (matOcc[z] || 0) < max)) { cl.forEach((z) => { matOcc[z] = (matOcc[z] || 0) + 1; }); mat = c; } }
    poser(p, k, j, m, n, { mat, dom }); if (dom) joursDom[j] = kid[k]; f--; }
  if (dom) { nd++; const pris = Object.keys(joursDom).length; domiciles.push({ id: 'dom-f' + nd, patient: `${p.nom} ${p.prenom}`, telephone: p.tel, adresse: p.adresse.split(',')[0], ville: `${p._v[0]} ${p._v[1]}`, dateAppel: '2026-11-20', dateDebut: '2026-11-24', motif: p._m, postOp: /Proth|opér|Fract/.test(p._m), frequence: Math.min(5, Math.max(1, pris) + (nd % 4 === 0 ? 1 : 0)), jours: joursDom, termine: '', notes: '', patientId: p.id, maj: now }); } });

// ---------- Rendez-vous datés ----------
const FER = new Set(['2026-12-25', '2027-01-01']);
const absences = [{ id: 'abs-f1', titulaireId: 'k-fictif', debut: '2026-12-28', fin: '2027-01-02', motif: 'Congés', note: 'Rendez-vous laissés exprès : à reporter' }, { id: 'abs-f2', titulaireId: 'k-lestang', debut: '2027-01-11', fin: '2027-01-16', motif: 'Formation', note: '', pourvu: true, remplacantHors: 'Alex REMPLAÇANT' }, { id: 'abs-f3', titulaireId: 'k-kerjean', debut: '2027-02-01', fin: '2027-02-06', motif: 'Congés', note: '' }];
const rdv = [], span = {}; patients.forEach((p) => { span[p.id] = R() < 0.7 ? [0, 11] : (() => { const a = ri(7); return [a, Math.min(11, a + 4 + ri(5))]; })(); if (domiciles.some((d) => d.patientId === p.id)) span[p.id] = [0, 11]; });
const lundi = new Date(2026, 10, 23, 12); let nr = 0;
for (let w = 0; w < 12; w++) serie.forEach((s, si) => { const [a, b] = span[s.p.id]; if (w < a || w > b) return; const d = new Date(lundi); d.setDate(d.getDate() + w * 7 + s.j - 1); const date = iso(d); if (FER.has(date)) return;
  if (kid[s.k] === 'k-kerjean' && date >= '2027-02-01' && date <= '2027-02-06') return;
  const heure = hm(s.m), passe = date + hm(s.m + 30 * s.n) <= MAINT, x = R();
  rdv.push({ id: 'rv-f' + ++nr, praticienId: kid[s.k], patientId: s.p.id, date, heure, duree: 30 * s.n, motif: s.p._m, note: !passe && R() < 0.03 ? 'Apporter les radios' : '', domicile: !!s.dom, statut: passe ? (x < 0.9 ? 'venu' : x < 0.95 ? 'excuse' : x < 0.98 ? 'absent' : 'annule') : x < 0.015 ? 'annule' : '', serieId: 'se-f' + si, creePar: 'Secrétariat', creeLe: now, modifiePar: '', maj: now, materiels: s.mat ? [s.mat] : [] }); });
// Rendez-vous personnels : une demi-heure de dossiers par semaine
kid.forEach((id, k) => { for (const j of Object.keys(cell[k]).map(Number)) { const m = Object.keys(cell[k][j]).map(Number).find((q) => cell[k][j][q] === null); if (m === undefined || j === 6) continue; cell[k][j][m] = 'perso';
  for (let w = 0; w < 12; w++) { const d = new Date(lundi); d.setDate(d.getDate() + w * 7 + j - 1); const date = iso(d); if (!FER.has(date)) rdv.push({ id: 'rv-f' + ++nr, type: 'perso', libelle: 'Dossiers / bilans', praticienId: id, patientId: '', date, heure: hm(m), duree: 30, motif: '', note: '', domicile: false, statut: '', serieId: 'sp-f' + k, creePar: 'Secrétariat', creeLe: now, modifiePar: '', maj: now, materiels: [] }); } break; } });
const note = (date, prat, texte) => ({ id: `no|${date}|${prat || '*'}`, date, praticienId: prat, texte, par: 'Secrétariat', cree: now, maj: now });
const notes = [note(AUJ, '', 'Base de test : tout est fictif'), note('2026-12-28', '', 'Livraison de matériel le matin'), note('2027-01-04', 'k-gaudry', 'Penser aux bilans de début d’année'), note('2027-01-07', '', 'Réunion du cabinet à 12h30')];
const msg = (i, conv, de, texte) => ({ id: 'ms-f' + i, conv, de, texte, le: new Date(NOW - (10 - i) * 36e5).toISOString(), maj: now });
const messages = [msg(1, 'tous', 'secretariat', 'Bonjour à tous, ceci est la base de test.'), msg(2, 'tous', 'k-gaudry', 'Bien reçu !'), msg(3, ['k-gaudry', 'secretariat'].sort().join('~'), 'secretariat', 'Un patient demande à avancer son rendez-vous.')];
patients.forEach((p) => { delete p._v; delete p._m; });
const data = { version: 1, settings: { rootDir: path.join(BASE, 'Documents'), retro: '', rayon: '', faitA: 'Poussan', ouvrirApres: true, autoUpdate: false, demarrageWindows: false, skipVersion: '', departement: 'l’Hérault', copieDir: '', copieSub: 'aucun', syncDir: '', moi: 'k-gaudry',
  agenda: { plages: [['08:00', '12:30'], ['13:00', '20:00']], debut: '08:00', fin: '20:00', pas: 15, duree: 30, jours: [1, 2, 3, 4, 5, 6], masques: [], horaires, materiels },
  rappels: { mail: false, sms: false, delai: 1, heure: '10:00', cabinet: 'Les Baux Kinés (TEST)', tel: '04 65 71 00 00', adresse: '1 rue des Exemples, 34560 Poussan', smsHeure: '10:00', smsPaquet: 20, smsIntervalle: 30 } },
  personnes: [...K.map((k) => personne('k-' + k[0], 'titulaire', k[1], k[2], k[3], k[0] === 'fictif' ? { civilite: 'Madame', email: 'camille.fictif@example.com', adresse: '1 rue des Exemples, 34560 Poussan', numeroOrdre: '000000' } : {})),
    personne('r-1', 'remplacant', 'Alex', 'REMPLAÇANT', '06 39 98 99 01', { civilite: 'Monsieur', email: 'alex@example.com', adresse: '2 place du Test, 34200 Sète', numeroOrdre: '000001', naissanceDate: '1995-05-12', naissanceLieu: 'Montpellier' }), personne('r-2', 'remplacant', 'Lou', 'ESSAI', '06 39 98 99 02', { civilite: 'Madame', email: 'lou@example.com', adresse: '3 chemin de la Fiction, 34140 Mèze', numeroOrdre: '000002', naissanceDate: '1998-09-03', naissanceLieu: 'Béziers' })],
  contrats: [], contratsArchives: [], memo: {}, absences, domiciles, telephones: [], supprimes: {}, settingsMaj: '' };
const agenda = { format: 'lbk-agenda', version: 1, patients, rdv, notes, messages, lus: [], envois: [], supprimes: {} };
const M = path.join(BASE, 'Modèle'); for (const d of [M, path.join(BASE, 'Documents'), path.join(BASE, 'Bureau')]) fs.mkdirSync(d, { recursive: true });
for (const d of [BASE, M]) { fs.writeFileSync(path.join(d, 'les-baux-kines-data.json'), JSON.stringify(data, null, 1)); fs.writeFileSync(path.join(d, 'agenda.json'), JSON.stringify(agenda)); }

// ---------- Contrôles, relus depuis les fichiers ----------
const D = JSON.parse(fs.readFileSync(path.join(BASE, 'les-baux-kines-data.json'))), A = JSON.parse(fs.readFileSync(path.join(BASE, 'agenda.json'))); const mn = (h) => +h.slice(0, 2) * 60 + +h.slice(3); let bad = 0; const v = (c, t) => { if (!c) bad++; console.log((c ? 'OK    ' : 'ÉCHEC ') + t); };
const H = D.settings.agenda.horaires, nj = ' Lu Ma Me Je Ve Sa'.split(' '); let maxi = 0; for (let j = 1; j <= 6; j++) for (let t = 480; t < 1200; t += 15) maxi = Math.max(maxi, kid.filter((k) => (H[k][j] || []).some(([a, b]) => mn(a) <= t && t < mn(b))).length);
v(maxi === 5, `au plus 5 kinés en même temps (max ${maxi})`);
for (const k of D.personnes.filter((p) => p.role === 'titulaire')) { let h = 0, s = 0, l = 0; for (const pl of Object.values(H[k.id])) { const du = pl.reduce((x, [a, b]) => x + mn(b) - mn(a), 0) / 60; h += du; l = Math.max(l, du); if (pl.some((x) => x[1] === '20:00')) s++; } v(h >= 30 && h <= 35 && s >= 2 && l <= 8, `${k.prenom} ${k.nom} : ${h} h, ${s} soirs, ` + Object.entries(H[k.id]).map(([j, pl]) => nj[j] + ' ' + pl.map((x) => x.join('-')).join('+')).join(' | ')); }
v(A.patients.length === 150 && new Set(A.patients.map((p) => p.id)).size === 150, '150 patients'); v(A.patients.every((p) => A.rdv.some((r) => r.patientId === p.id)), 'chaque patient a des rendez-vous');
v(A.patients.every((p) => /^(06 39 98|04 65 71)/.test(p.tel)), 'numéros patients réservés à la fiction');
let hors = 0, chK = 0, chP = 0; const parJ = {}; for (const r of A.rdv) { const j = new Date(r.date + 'T12:00').getDay(); if (!(H[r.praticienId][j] || []).some(([a, b]) => mn(a) <= mn(r.heure) && mn(r.heure) + r.duree <= mn(b))) hors++; (parJ[r.date] = parJ[r.date] || []).push(r); }
for (const l of Object.values(parJ)) l.forEach((r, i) => l.slice(i + 1).forEach((q) => { if (mn(r.heure) < mn(q.heure) + q.duree && mn(q.heure) < mn(r.heure) + r.duree) { if (r.praticienId === q.praticienId && !(r.materiels.includes('mt-piscine') && q.materiels.includes('mt-piscine'))) chK++; if (r.patientId && r.patientId === q.patientId) chP++; } }));
v(!hors, 'rendez-vous dans les horaires (hors : ' + hors + ')'); v(!chK && !chP, `aucun chevauchement (kiné ${chK}, patient ${chP})`);
console.log(`rdv ${A.rdv.length}, dont passés ${A.rdv.filter((r) => r.date < AUJ).length}, aujourd'hui ${(parJ[AUJ] || []).length} ; domiciles ${D.domiciles.length} ; piscine ${JSON.stringify(D.settings.agenda.materiels[2].seances)} ; coût planning ${best}`); process.exit(bad ? 1 : 0);
