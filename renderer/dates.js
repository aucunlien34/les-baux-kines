// Outils de dates (format interne : 'AAAA-MM-JJ', heure locale)
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const D = {
  parse(iso) {
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  },
  iso(date) {
    const p = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
  },
  today() { return D.iso(new Date()); },
  addDays(iso, n) { const d = D.parse(iso); d.setDate(d.getDate() + n); return D.iso(d); },
  addMonths(iso, n) {
    const d = D.parse(iso);
    const day = d.getDate();
    d.setDate(1); d.setMonth(d.getMonth() + n);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(day, last));
    return D.iso(d);
  },
  endOfNextMonth(iso) { const d = D.parse(iso); return D.iso(new Date(d.getFullYear(), d.getMonth() + 2, 0)); },
  diffDays(a, b) { return Math.round((D.parse(b) - D.parse(a)) / 86400000); },
  // « 10/07 »
  short(iso) { const d = D.parse(iso); return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`; },
  // « 10/07/2026 »
  fr(iso) { return iso ? `${D.short(iso)}/${D.parse(iso).getFullYear()}` : ''; },
  // « lundi 10/07 »
  dayShort(iso) { return `${JOURS[D.parse(iso).getDay()]} ${D.short(iso)}`; },
  // « lundi 10 juillet 2026 »
  long(iso) {
    if (!iso) return '';
    const d = D.parse(iso);
    const n = d.getDate() === 1 ? '1er' : d.getDate();
    return `${JOURS[d.getDay()]} ${n} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
  },
  // « 10 juillet 2026 » (sans jour de semaine)
  longNoDay(iso) {
    if (!iso) return '';
    const d = D.parse(iso);
    const n = d.getDate() === 1 ? '1er' : d.getDate();
    return `${n} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
  },
  // Résumé d'une période : « du lundi 10/07 au vendredi 28/07 »
  range(a, b) {
    if (!a) return '';
    if (!b) return `à partir du ${D.dayShort(a)}`;
    if (a === b) return `le ${D.dayShort(a)}`;
    const ya = D.parse(a).getFullYear(), yb = D.parse(b).getFullYear();
    const thisYear = new Date().getFullYear();
    if (ya !== yb) return `du ${D.dayShort(a)}/${ya} au ${D.dayShort(b)}/${yb}`;
    const suffix = ya !== thisYear ? `/${ya}` : '';
    return `du ${D.dayShort(a)} au ${D.dayShort(b)}${suffix}`;
  },
  // Jours fériés français (métropole)
  holidays(year) {
    const a = year % 19, b = Math.floor(year / 100), c = year % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    const easter = D.iso(new Date(year, month - 1, day));
    const map = {};
    const add = (iso, name) => { map[iso] = name; };
    add(`${year}-01-01`, 'Jour de l’an');
    add(D.addDays(easter, 1), 'Lundi de Pâques');
    add(`${year}-05-01`, 'Fête du travail');
    add(`${year}-05-08`, 'Victoire 1945');
    add(D.addDays(easter, 39), 'Ascension');
    add(D.addDays(easter, 50), 'Lundi de Pentecôte');
    add(`${year}-07-14`, 'Fête nationale');
    add(`${year}-08-15`, 'Assomption');
    add(`${year}-11-01`, 'Toussaint');
    add(`${year}-11-11`, 'Armistice 1918');
    add(`${year}-12-25`, 'Noël');
    return map;
  },
  // Vacances scolaires de la zone C (Hérault, académie de Montpellier) : { nom, debut, fin } ou null
  vacance(iso) { return VACANCES.liste().find((v) => iso >= v.debut && iso <= v.fin) || null; },
  holidayName(iso) { return D.holidays(D.parse(iso).getFullYear())[iso] || null; },
  holidaysBetween(a, b) {
    const out = [];
    if (!a || !b) return out;
    for (let y = D.parse(a).getFullYear(); y <= D.parse(b).getFullYear(); y++) {
      for (const [iso, name] of Object.entries(D.holidays(y))) if (iso >= a && iso <= b) out.push({ iso, name });
    }
    return out.sort((x, y) => x.iso.localeCompare(y.iso));
  },
};

// Vacances scolaires zone C. Dates officielles intégrées (jours de vacances, bornes incluses),
// complétées par le calendrier en ligne de l'Éducation nationale (mis en cache, actualisé au plus chaque semaine).
const VACANCES = {
  ZONE: 'C',
  INTEGREES: [
    ['2025-10-18', '2025-11-02', 'Toussaint'], ['2025-12-20', '2026-01-04', 'Noël'], ['2026-02-21', '2026-03-08', 'Hiver'],
    ['2026-04-18', '2026-05-03', 'Printemps'], ['2026-05-14', '2026-05-17', 'Pont de l’Ascension'], ['2026-07-04', '2026-08-31', 'Été'],
    ['2026-10-17', '2026-11-01', 'Toussaint'], ['2026-12-19', '2027-01-03', 'Noël'], ['2027-02-06', '2027-02-21', 'Hiver'],
    ['2027-04-03', '2027-04-18', 'Printemps'], ['2027-05-07', '2027-05-07', 'Pont de l’Ascension'], ['2027-07-03', '2027-09-01', 'Été'],
    ['2027-10-23', '2027-11-07', 'Toussaint'], ['2027-12-18', '2028-01-02', 'Noël'], ['2028-02-12', '2028-02-27', 'Hiver'],
    ['2028-04-15', '2028-05-01', 'Printemps'], ['2028-05-25', '2028-05-28', 'Pont de l’Ascension'], ['2028-07-04', '2028-08-31', 'Été'],
  ].map(([debut, fin, nom]) => ({ debut, fin, nom })),
  _cache: null,
  liste() {
    if (VACANCES._cache) return VACANCES._cache;
    let enLigne = [];
    try { enLigne = (JSON.parse(localStorage.getItem('lbk-vacances-' + VACANCES.ZONE) || 'null') || {}).liste || []; } catch { enLigne = []; }
    // Les dates en ligne remplacent les dates intégrées sur la période qu'elles couvrent
    const min = enLigne.length ? enLigne[0].debut : '9999', max = enLigne.length ? enLigne[enLigne.length - 1].fin : '0000';
    const garde = VACANCES.INTEGREES.filter((v) => v.fin < min || v.debut > max);
    VACANCES._cache = [...garde, ...enLigne].sort((a, b) => a.debut.localeCompare(b.debut));
    return VACANCES._cache;
  },
  // Réponse de l'open data → liste de jours de vacances (dates locales, bornes incluses)
  depuisOpenData(txt) {
    const jour = (s) => new Date(s).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
    const out = [];
    for (const r of (JSON.parse(txt).results || [])) {
      const desc = String(r.description || '');
      if (/enseignants/i.test(r.population || '') || /enseignants/i.test(desc)) continue;
      if (!r.start_date) continue;
      const debut = jour(r.start_date);
      let fin = r.end_date ? D.addDays(jour(r.end_date), -1) : debut; // end_date = jour de la reprise
      if (/début des vacances d.été/i.test(desc)) fin = debut.slice(0, 4) + '-08-31'; // date de rentrée pas encore publiée
      if (fin < debut) fin = debut; // pont d'un seul jour
      const nom = /toussaint/i.test(desc) ? 'Toussaint' : /no[eë]l/i.test(desc) ? 'Noël' : /hiver/i.test(desc) ? 'Hiver'
        : /printemps/i.test(desc) ? 'Printemps' : /ascension/i.test(desc) ? 'Pont de l’Ascension' : /été/i.test(desc) ? 'Été' : desc.replace(/^Zone C\s*-?\s*/i, '');
      if (!out.some((v) => v.debut === debut && v.nom === nom)) out.push({ debut, fin, nom });
    }
    return out.sort((a, b) => a.debut.localeCompare(b.debut));
  },
  async actualiser(force) {
    const cle = 'lbk-vacances-' + VACANCES.ZONE;
    let c = null;
    try { c = JSON.parse(localStorage.getItem(cle) || 'null'); } catch { c = null; }
    if (!force && c && c.maj && Date.now() - c.maj < 7 * 86400000) return false;
    try {
      const liste = VACANCES.depuisOpenData(await api.vacancesFetch());
      if (!liste.length) return false;
      localStorage.setItem(cle, JSON.stringify({ maj: Date.now(), liste }));
      VACANCES._cache = null;
      return true;
    } catch { return false; } // hors ligne : dates intégrées
  },
};
window.VACANCES = VACANCES;

window.D = D;
window.JOURS = JOURS;
window.MOIS = MOIS;
