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

window.D = D;
window.JOURS = JOURS;
window.MOIS = MOIS;
