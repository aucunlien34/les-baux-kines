// Recherche de créneaux libres : un ou plusieurs kinés, plusieurs disponibilités du patient (jour + horaire),
// nombre de séances par semaine et de semaines. Propose les solutions exactes, puis des solutions approchantes
// (horaire voisin, autre jour, autre kiné, semaines manquantes, début plus tard, séance en moins).
//
// Critères : { patientId, prats: [idKiné] (vide = tous), dispos: [{ jours: [0…6] (vide = tous), type: '' | 'avant' | 'apres' | 'entre', a, b }],
//              nb (séances par semaine), semaines, duree, de 'AAAA-MM-JJ', materiels: [id] }
//              pris: [dates déjà choisies dans la saisie] (comptées dans « nb »), sauf: id d'un rendez-vous à ignorer (celui que l'on déplace)
//              indispos: [{ jours, tous, type, a, b }] : jamais proposé, même en solution approchante (sans jour coché : ignorée)
// Une disponibilité « avant 10h » veut dire : séance terminée à 10h. Plusieurs disponibilités = l'une OU l'autre.
'use strict';

const CR_ECART = 90; // horaire voisin : au plus 1 h 30 en dehors de la disponibilité

// Écart (en minutes) entre un créneau et les disponibilités : { ecart, autreJour }
function crEcart(dispos, dow, m, duree) {
  let ici = Infinity, ailleurs = Infinity;
  for (const x of dispos.length ? dispos : [{ jours: [], type: '' }]) {
    const a = x.type === 'apres' || x.type === 'entre' ? agMin(x.a) : 0, b = x.type === 'avant' || x.type === 'entre' ? agMin(x.b) : 1440;
    const e = Math.max(0, a - m) + Math.max(0, m + duree - b);
    if (!x.jours.length || x.jours.includes(dow)) ici = Math.min(ici, e); else ailleurs = Math.min(ailleurs, e);
  }
  return ici <= CR_ECART ? { ecart: ici, autreJour: false } : { ecart: ailleurs, autreJour: true };
}

// Le patient ne peut pas : séance (m, durée) qui touche une de ses indisponibilités ce jour de la semaine
function crIndispo(l, dow, m, duree) {
  return (l || []).some((x) => (x.tous || x.jours.includes(dow)) && m < (x.type === 'avant' || x.type === 'entre' ? agMin(x.b) : 1440) && m + duree > (x.type === 'apres' || x.type === 'entre' ? agMin(x.a) : 0));
}

// Taux de remplissage d'un kiné (jamais affiché : sert à l'ordre des propositions) sur les deux semaines à venir : rendez-vous pris / rendez-vous possibles (durée habituelle),
// sans ses absences non remplacées ni son temps personnel. Dépasse 1 avec plusieurs patients à la même heure.
// Deux semaines strictes, sans report ; Infinity (en dernier) : absent ou sans horaires pendant ces deux semaines
function crTaux(t) {
  const duree = Number(agReglages().duree) || 30, auj = D.today();
  let pris = 0, minutes = 0;
  for (let i = 0; i < 14; i++) {
    const d = D.addDays(auj, i), abs = agOuvert(d) ? agAbsence(t, d) : null;
    if (!agOuvert(d) || (abs && !abs.remplace)) continue;
    const pl = agPlages(t, d), rdv = agRdvDuJour(d, t);
    pris += rdv.filter((r) => r.type !== 'perso').length;
    const perso = agUnir(rdv.filter((r) => r.type === 'perso').map((r) => [agMin(r.heure), agMin(r.heure) + (Number(r.duree) || 0)]));
    for (const [a, b] of pl) minutes += b - a - perso.reduce((s, [x, y]) => s + Math.max(0, Math.min(b, y) - Math.max(a, x)), 0);
  }
  return minutes >= duree ? pris / Math.floor(minutes / duree) : Infinity;
}

// Disponibilité des kinés, avec mémoire pendant une recherche
function crMoteur(c) {
  const jours = new Map(), rg = agReglages(), n = new Date(), auj = D.today(), maintenant = n.getHours() * 60 + n.getMinutes();
  const patientPris = new Set(c.patientId ? agRdvPatient(c.patientId).filter((r) => agActif(r) && r.id !== c.sauf).map((r) => r.date) : []);
  for (const d of c.pris || []) patientPris.add(d);
  const groupes = c.materiels.filter((id) => (agMateriel(id) || {}).groupe);
  const jour = (t, date) => {
    const k = t + date;
    if (jours.has(k)) return jours.get(k);
    let j;
    const ferie = D.holidayName(date), abs = ferie ? null : agAbsence(t, date);
    if (ferie) j = { non: 'férié', ferie: true };
    else if (!agOuvert(date)) j = { non: 'cabinet fermé', ferie: true };
    else if (abs && !abs.remplace) j = { non: 'kiné absent' };
    else if (patientPris.has(date)) j = { non: 'patient déjà pris ce jour-là', deja: true };
    else j = { plages: agPlages(t, date), abs, rdv: agRdvDuJour(date, t).filter((r) => r.id !== c.sauf).map((r) => ({ a: agMin(r.heure), b: agMin(r.heure) + (Number(r.duree) || 0), mats: r.materiels || [], perso: r.type === 'perso' })), multi: agOuvertures(t, date), seances: agSeancesGroupe(t, date) };
    jours.set(k, j);
    return j;
  };
  // '' si le créneau est libre, sinon la raison
  const non = (t, date, m) => {
    const j = jour(t, date), f = m + c.duree;
    if (j.non) return j.non;
    if (crIndispo(c.indispos, D.parse(date).getDay(), m, c.duree)) return 'patient indisponible';
    if (date === auj && m < maintenant) return 'passé';
    if (c.actuel === t + date + agHm(m)) return 'créneau actuel';
    if (!j.plages.some(([a, b]) => m >= a && f <= b)) return 'hors horaires';
    if (agTrop(j.rdv.filter((r) => r.a < f && m < r.b && !groupes.some((g) => r.mats.includes(g))), j.multi, m, f).length) return 'créneau pris';
    // Créneaux étiquetés (piscine, onde de choc…) : réservés à ce matériel ; en groupe : ce matériel seulement pendant ses séances
    if (j.seances.some((s) => !c.materiels.includes(s.mat.id) && s.a < f && m < s.b)) return 'réservé à un matériel';
    if (groupes.some((g) => ((agMateriel(g) || {}).seances || []).length && !j.seances.some((s) => s.mat.id === g && m >= s.a && f <= s.b))) return 'pas de séance en groupe';
    if (c.materiels.length && agConflitsMateriel({ id: c.sauf || '', praticienId: t, date, heure: agHm(m), duree: c.duree, materiels: c.materiels }).length) return 'matériel pris';
    if (c.jusque && date > c.jusque) return 'après la fin';
    return '';
  };
  // Un créneau collé à un autre rendez-vous (ou au début / à la fin de la plage) évite les trous dans l'agenda
  const colle = (t, date, m) => { const j = jour(t, date), f = m + c.duree; return !j.non && (j.plages.some(([a, b]) => a === m || b === f) || j.rdv.some((r) => r.b === m || r.a === f)); };
  // Semaine où l'horaire habituel est pris : autre horaire le même jour, dans les disponibilités du patient.
  // Même kiné à l'heure la plus proche ; à défaut (ou si c'est bien plus proche), un autre kiné parmi ceux choisis.
  const libres = new Map(), [g0, g1] = agBornes();
  const remplacant = (t, date, m, prats) => {
    const cle = date + '|' + prats.join();
    if (!libres.has(cle)) {
      const l = [], dow = D.parse(date).getDay();
      for (const p of prats) { if (jour(p, date).non) continue; for (let x = g0; x + c.duree <= g1; x += rg.pas) { const e = crEcart(c.dispos, dow, x, c.duree); if (!e.ecart && !e.autreJour && !non(p, date, x)) l.push({ prat: p, m: x }); } }
      libres.set(cle, l);
    }
    let mieux = null, cout = Infinity;
    for (const x of libres.get(cle)) { const k = Math.abs(x.m - m) / 60 + (x.prat === t ? 0 : 2); if (k < cout) { cout = k; mieux = x; } }
    return mieux && { date, prat: mieux.prat, m: mieux.m, cout };
  };
  // Kinés du moins rempli au plus rempli (à égalité : ordre alphabétique de la liste reçue)
  // Réglage décoché : ordre alphabétique
  const tauxVus = new Map(), taux = (t) => { if (rg.remplissage === false) return null; if (!tauxVus.has(t)) tauxVus.set(t, crTaux(t)); return tauxVus.get(t); };
  // Kinés que le patient connaît, avant le remplissage : ceux de ses rendez-vous à venir (le plus proche d'abord : continuité des soins), puis le plus récemment vu
  const siens = c.patientId ? agRdvPatient(c.patientId).filter((r) => agActif(r)) : [], vu = (r) => r.date < auj;
  const connus = [...new Set([...siens.filter((r) => !vu(r)), ...siens.filter(vu).reverse()].map((r) => r.praticienId))];
  const rang = (t) => { const i = connus.indexOf(t); return i < 0 ? connus.length : i; };
  const classer = (l) => [...l].sort((a, b) => rang(a) - rang(b) || (taux(a) === taux(b) ? 0 : taux(a) - taux(b)));
  // Même ordre, en coût : assez faible pour ne départager que des solutions équivalentes
  const poids = (t) => 0.0005 * rang(t) + 0.0002 * Math.min(2, taux(t) || 0);
  return { rg, jour, non, colle, remplacant, classer, poids };
}

// Séances restant à trouver, une fois comptées les dates déjà choisies (c.pris) : null si aucune, sinon
// { reste: séances par semaine au plus, deja: au plus déjà choisies dans une semaine, parts: [{ n, sem: [n° de semaine] }] }
// Une semaine déjà servie n'a plus besoin de rien ; une autre peut en demander davantage : une part par groupe de semaines.
function crParts(c) {
  const pris = c.pris || [], lundi = (d) => D.addDays(d, -((D.parse(d).getDay() + 6) % 7));
  if (!pris.length) return null;
  const compte = (a) => { const b = D.addDays(a, 6); return pris.filter((d) => d >= a && d <= b).length; };
  const faits = Array.from({ length: c.semaines }, (_, w) => { const a = D.addDays(c.de, 7 * w); return Math.max(compte(a), compte(lundi(a))); });
  const besoin = faits.map((n) => Math.max(0, c.nb - n)), reste = Math.max(...besoin), parts = [];
  for (let r = 0; r < reste; r++) {
    const sem = besoin.map((n, w) => (n > r ? w : -1)).filter((w) => w >= 0), p = parts[parts.length - 1];
    if (p && p.sem.length === sem.length) p.n++; else parts.push({ n: 1, sem });
  }
  return { reste, deja: Math.max(...faits), parts };
}
// Combinaisons : au plus « caps[k] » séances de la part k
const crParPart = (P, f) => (P ? P.parts.flatMap((p, k) => f(p.sem).map((x) => ({ ...x, part: k }))) : f(null));
const crVoisin = (c, d) => (c.pris || []).some((x) => Math.abs(D.diffDays(x, d)) === 1);

// Créneaux hebdomadaires d'un kiné à partir d'une date : [{ prat, dow, m, seances, dates, change, deja, manque, exact, cout, raisons }]
// seances : [{ date, prat, m }] ; change : celles dont l'horaire ou le kiné diffère de l'habituel ; deja : jours où le patient a déjà un rendez-vous
// sems : semaines voulues seulement (part) ; un jour déjà choisi dans la saisie n'est pas reproposé
function crCases(M, c, prat, debut, prats = [prat], sems = null) {
  const out = [], [g0, g1] = agBornes(), semaines = sems ? sems.length : c.semaines;
  for (let i = 0; i < 7; i++) {
    const d0 = D.addDays(debut, i), dow = D.parse(d0).getDay();
    if (!M.rg.jours.includes(dow)) continue;
    const dates = (sems || Array.from({ length: c.semaines }, (_, w) => w)).map((w) => (w ? D.addDays(d0, 7 * w) : d0)).filter((d) => !c.jusque || d <= c.jusque);
    if (!dates.length || dates.some((d) => (c.pris || []).includes(d))) continue;
    for (let m = g0; m + c.duree <= g1; m += M.rg.pas) {
      const { ecart, autreJour } = crEcart(c.dispos, dow, m, c.duree);
      if (ecart > CR_ECART || (autreJour && ecart)) continue;
      const seances = [], pris = [], feries = [], deja = [], bloque = [];
      for (const d of dates) {
        const r = M.non(prat, d, m);
        const j = M.jour(prat, d);
        if (!r) seances.push({ date: d, prat, m }); else if (j.ferie) feries.push(d); else if (j.deja) deja.push(d); else { pris.push(d); bloque.push({ date: d, raison: r }); }
        if (pris.length > semaines / 2) break;
      }
      // L'horaire doit être libre au moins une semaine sur deux ; les autres semaines : horaire de remplacement
      if (!seances.length || pris.length > seances.length) continue;
      const change = [], manque = [];
      for (const d of pris) { const x = ecart || autreJour ? null : M.remplacant(prat, d, m, prats); if (x) change.push(x); else manque.push(d); }
      const libres = seances.map((x) => x.date);
      if (!libres.length || manque.length > libres.length || (manque.length && (ecart || autreJour))) continue;
      const raisons = [];
      let cout = 0;
      if (ecart) { cout += 1 + ecart / 20; raisons.push('horaire voisin'); }
      if (autreJour) { cout += 4; raisons.push('autre jour'); }
      if (manque.length) { cout += 2 + 6 * manque.length / semaines; raisons.push(`pas libre ${manque.length} semaine${manque.length > 1 ? 's' : ''} sur ${semaines}`); }
      if (crVoisin(c, dates[0])) cout += 0.6;
      cout += change.reduce((s, x) => s + 0.8 + Math.min(3, x.cout) / 2, 0) / Math.max(1, semaines / 5) + deja.length / semaines;
      const toutes = [...seances, ...change].sort((a, b) => a.date.localeCompare(b.date));
      out.push({ prat, dow, m, i, seances: toutes, dates: toutes.map((x) => x.date), partiel: semaines < c.semaines, change, deja, manque, feries, bloque, exact: !raisons.length, raisons, cout: cout + M.poids(prat) + (M.colle(prat, libres[0], m) ? 0 : 0.3) });
    }
  }
  return out;
}

// Combine des créneaux en semaines de « nb » séances, un seul par jour ; les meilleures d'abord
function crCombiner(cases, nb, plus = 0, caps = null, parJourMax = 0) {
  const parJour = new Map();
  for (const x of [...cases].sort((a, b) => a.cout - b.cout || a.m - b.m)) {
    const l = parJour.get(x.i) || parJour.set(x.i, []).get(x.i);
    if (l.filter((y) => y.part === x.part).length < (parJourMax || (nb === 1 ? 10 : nb <= 3 ? 4 : 2)) && !l.some((y) => y.part === x.part && y.prat === x.prat && Math.abs(y.m - x.m) < 60)) l.push(x);
  }
  const jours = [...parJour.keys()].sort((a, b) => a - b), out = [];
  const suite = (k, l) => {
    if (l.length === nb) {
      let cout = plus + l.reduce((s, x) => s + x.cout, 0) + 0.02 * l[0].i;
      for (let i = 1; i < nb; i++) if (l[i].i - l[i - 1].i === 1) cout += 0.6; // séances espacées de préférence
      if (nb > 1 && l[0].i + 7 - l[nb - 1].i === 1) cout += 0.6;
      const h = l.map((x) => x.m); cout += 0.1 * (Math.max(...h) - Math.min(...h)) / 60;
      cout += 1.5 * (new Set(l.map((x) => x.prat)).size - 1); // le même kiné de préférence
      out.push({ l, cout, exact: l.every((x) => x.exact) });
      return;
    }
    for (let j = k; j <= jours.length - (nb - l.length); j++) for (const x of parJour.get(jours[j])) if (!caps || l.filter((y) => y.part === x.part).length < caps[x.part]) suite(j + 1, [...l, x]);
  };
  suite(0, []);
  return out.sort((a, b) => a.cout - b.cout);
}
// Garde des propositions vraiment différentes (kiné, jour, ou au moins une heure d'écart)
function crVarier(liste, max, parKine) {
  const out = [], n = {}, cle = (p) => [...new Set(p.l.map((x) => x.prat))].sort().join();
  for (const p of [...liste].sort((a, b) => a.cout - b.cout)) {
    if (out.length >= max) break;
    const k = cle(p);
    if ((n[k] || 0) >= parKine) continue;
    // À partir de 3 séances par semaine, ne changer qu'une séance n'est pas une vraie autre proposition
    const pareil = (q) => p.l.filter((x) => q.l.some((y) => y.prat === x.prat && y.dow === x.dow && Math.abs(y.m - x.m) < 60)).length;
    if (out.some((q) => q.l.length >= p.l.length && pareil(q) >= (p.l.length >= 3 ? p.l.length - 1 : p.l.length))) continue;
    n[k] = (n[k] || 0) + 1; out.push(p);
  }
  return out;
}

function crChercher(c, { plus = false } = {}) {
  const M = crMoteur(c), tous = agPraticiens().map((t) => t.id), prats = c.prats.length ? c.prats : tous, autres = tous.filter((t) => !prats.includes(t));
  const P = crParts(c), nb0 = P ? P.reste : c.nb, caps = P && P.parts.map((p) => p.n), cas = (t, de, pr) => crParPart(P, (sems) => crCases(M, c, t, de, pr, sems));
  if (!nb0) return { exact: [], proche: [] };
  const max = plus ? 16 : 5, parKine = prats.length === 1 ? max : plus ? 5 : 2;
  const solutions = (cases, ids, nb, cout) => [...ids.flatMap((t) => crCombiner(cases.filter((x) => x.prat === t), nb, cout, caps)),
    ...(nb > 1 && ids.length > 1 ? crCombiner(cases, nb, cout, caps).filter((p) => new Set(p.l.map((x) => x.prat)).size > 1).slice(0, 400) : [])];
  const cases0 = prats.flatMap((t) => cas(t, c.de, prats));
  let exact = solutions(cases0.filter((x) => x.exact), prats, nb0, 0);
  let proche = [];
  // Semaines suivantes : pour une semaine unique, ce sont des réponses normales ; pour une série, un début plus tard
  // (pas quand des dates sont déjà choisies : les semaines comptées ne seraient plus les mêmes)
  if (!P && crVarier(exact, max, parKine).length < (c.semaines === 1 ? max : 3)) for (let s = 1; s <= (c.semaines === 1 ? 12 : 4); s++) {
    const l = solutions(prats.flatMap((t) => crCases(M, c, t, D.addDays(c.de, 7 * s), prats)).filter((x) => x.exact), prats, c.nb, c.semaines === 1 ? s : 2 * s);
    if (c.semaines === 1) { exact = exact.concat(l); if (crVarier(exact, max, parKine).length >= max) break; }
    else proche = proche.concat(l.map((p) => ({ ...p, note: `commence ${s === 1 ? 'une semaine' : s + ' semaines'} plus tard` })));
  }
  exact = crVarier(exact, max, parKine);
  if (exact.length < 3 || plus) {
    proche = proche.concat(solutions(cases0, prats, nb0, 0).filter((p) => !p.exact));
    for (const t of autres) proche = proche.concat(crCombiner(cas(t, c.de, [t]).filter((x) => x.exact), nb0, 2.5, caps).map((p) => ({ ...p, note: 'autre kiné' })));
    if (!exact.length) for (let nb = nb0 - 1; nb > 0; nb--) {
      const l = solutions(cases0.filter((x) => x.exact), prats, nb, 4 * (nb0 - nb)).map((p) => ({ ...p, note: `${nb} séance${nb > 1 ? 's' : ''} par semaine au lieu de ${nb0}` }));
      if (l.length) { proche = proche.concat(l); break; }
    }
    // Toujours rien : n'importe quel kiné, avec un autre jour ou un horaire voisin, au besoin avec moins de séances
    if (!exact.length && !proche.length) {
      const toutes = tous.flatMap((t) => cas(t, c.de, tous));
      for (let nb = nb0; nb > 0 && !proche.length; nb--) proche = solutions(toutes, tous, nb, 0).map((p) => {
        const notes = [...(p.l.some((x) => !prats.includes(x.prat)) ? ['autre kiné'] : []), ...(nb < nb0 ? [`${nb} séance${nb > 1 ? 's' : ''} par semaine au lieu de ${nb0}`] : [])];
        return { ...p, cout: p.cout + 2.5 * p.l.filter((x) => !prats.includes(x.prat)).length, ...(notes.length ? { note: notes.join(', ') } : {}) };
      });
    }
    // Au plus deux propositions par type d'approche, pour montrer des pistes variées
    const type = (p) => (/^commence/.test(p.note || '') ? 'plus tard' : p.note) || [...new Set(p.l.flatMap((x) => x.raisons.map((r) => r.replace(/\d.*/, ''))))].sort().join();
    const groupes = new Map(); for (const p of proche) { const k = type(p); if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(p); }
    proche = [...groupes.values()].flatMap((l) => crVarier(l, plus ? 4 : 2, plus ? 2 : 1)).sort((a, b) => a.cout - b.cout).slice(0, plus ? 16 : 6);
  } else proche = [];
  return { exact, proche };
}

// Plusieurs séances par semaine, ou plusieurs semaines : horaires libres de chaque jour, à choisir séparément.
// → { sem (nombre de semaines), jours: [{ i, dow, date, kines: [{ prat, l: [créneau], tous: [créneau] }] }], autres (idem : horaire voisin, autre jour, autre kiné) }
// l : horaires qui ne se chevauchent pas, ceux libres toutes les semaines d'abord ; tous : tous les quarts d'heure possibles
function crJours(c) {
  const M = crMoteur(c), tous = agPraticiens().map((t) => t.id), prats = c.prats.length ? c.prats : tous, P = crParts(c), sems = P && P.parts.length ? P.parts[0].sem : null;
  const plein = (x) => !x.change.length && !x.manque.length;
  const ranger = (cases) => {
    const out = new Map();
    for (const x of cases) {
      const jr = out.get(x.i) || out.set(x.i, { i: x.i, dow: x.dow, date: D.addDays(c.de, x.i), kines: [] }).get(x.i);
      let k = jr.kines.find((y) => y.prat === x.prat);
      if (!k) jr.kines.push(k = { prat: x.prat, tous: [], l: [] });
      k.tous.push(x);
    }
    // Kinés demandés d'abord ; puis début des soins le plus proche, le plus de semaines libres au même horaire, les kinés du patient (à venir, puis déjà vus) et, en dernier, le moins rempli
    const ordre = [...M.classer(tous.filter((t) => prats.includes(t))), ...M.classer(tous.filter((t) => !prats.includes(t)))];
    for (const jr of out.values()) {
      for (const k of jr.kines) {
        const siennes = k.tous.map((x) => x.seances.filter((y) => y.prat === x.prat && y.m === x.m).map((y) => y.date));
        k.debut = siennes.map((l) => l[0]).sort()[0]; k.libre = Math.max(...siennes.map((l) => l.length)); k.rang = ordre.indexOf(k.prat);
      }
      jr.kines.sort((a, b) => prats.includes(b.prat) - prats.includes(a.prat) || a.debut.localeCompare(b.debut) || b.libre - a.libre || ordre.indexOf(a.prat) - ordre.indexOf(b.prat));
    }
    for (const jr of out.values()) for (const k of jr.kines) {
      k.tous.sort((a, b) => a.m - b.m);
      for (const x of [...k.tous.filter(plein), ...k.tous.filter((y) => !plein(y))]) if (!k.l.some((y) => Math.abs(y.m - x.m) < c.duree)) k.l.push(x);
      k.l.sort((a, b) => a.m - b.m);
    }
    return [...out.values()].sort((a, b) => (a.dow + 6) % 7 - (b.dow + 6) % 7);
  };
  const voisin = (x) => x.raisons.some((y) => y === 'horaire voisin' || y === 'autre jour');
  const cases = prats.flatMap((t) => crCases(M, c, t, c.de, prats, sems)), jours = ranger(cases.filter((x) => !voisin(x)));
  // Pas assez de jours : horaires voisins et autres jours, puis les autres kinés
  let autres = [];
  if (jours.length < (P ? P.reste : c.nb)) autres = ranger([...cases.filter(voisin), ...tous.filter((t) => !prats.includes(t)).flatMap((t) => crCases(M, c, t, c.de, [t], sems).filter((x) => !voisin(x)))]);
  return { sem: sems ? sems.length : c.semaines, jours, autres };
}

// Le moins de kinés possible (2.32.0) : kinés qui, à k, ont assez de jours libres pour toutes les séances de la semaine.
// jours : ceux de crJours ; → [{ nb: k, l: [[id des kinés]], plus: [les associations suivantes] }], du plus petit k possible à 3. Les horaires se choisissent ensuite, jour par jour
const CR_KINES = 3;
// Horaire bloqué quelques semaines seulement (au plus une sur trois) : ces dates se déplacent ensuite sur le planning
const crTient = (x) => crNbSem(x) - crNbLibre(x) <= Math.floor(crNbSem(x) / 3);
function crGroupes(jours, nb) {
  const K = new Map(), res = []; // kiné → { rang, j: Map(jour → semaines bloquées, au mieux) }
  for (const j of jours) for (const k of j.kines) for (const x of k.tous.filter(crTient)) {
    const o = K.get(k.prat) || K.set(k.prat, { rang: k.rang, j: new Map() }).get(k.prat);
    o.j.set(j.i, Math.min(o.j.has(j.i) ? o.j.get(j.i) : Infinity, crNbSem(x) - crNbLibre(x)));
  }
  const ids = [...K.keys()].sort((a, b) => K.get(a).rang - K.get(b).rang);
  const cout = (g) => { const m = new Map(); for (const t of g) for (const [i, n] of K.get(t).j) m.set(i, Math.min(m.has(i) ? m.get(i) : Infinity, n)); return m.size < nb ? Infinity : [...m.values()].sort((a, b) => a - b).slice(0, nb).reduce((s, n) => s + n, 0); };
  const groupes = (k, de = 0) => (k ? ids.slice(de).flatMap((t, i) => groupes(k - 1, de + i + 1).map((g) => [t, ...g])) : [[]]);
  // D'abord les groupes libres toutes les semaines ; à égalité, ceux où chacun est nécessaire, puis ceux où chacun a le plus de jours libres toutes les semaines
  const trop = (g) => (g.length > 1 && g.some((t) => cout(g.filter((y) => y !== t)) < Infinity) ? 1 : 0), rangs = (g) => g.reduce((s, t) => s + K.get(t).rang, 0), pleins = (g) => Math.min(...g.map((t) => [...K.get(t).j.values()].filter((n) => !n).length));
  for (let k = 1; k <= Math.min(CR_KINES, nb, ids.length); k++) {
    const l = groupes(k).map((g) => ({ g, n: cout(g) })).filter((x) => x.n < Infinity).map((x) => { const t = trop(x.g); return { ...x, t, u: t ? pleins(x.g) : 0, r: rangs(x.g) }; }).sort((a, b) => a.n - b.n || a.t - b.t || b.u - a.u || a.r - b.r);
    // ideal : les premiers de la liste, quand un seul kiné assure toutes les séances toutes les semaines
    if (l.length) res.push({ nb: k, l: (k === 1 ? l : l.slice(0, 5)).map((x) => x.g), plus: k === 1 ? [] : l.slice(5).map((x) => x.g), ideal: k === 1 ? l.filter((x) => !x.n).length : 0 });
  }
  return res;
}
const crTitreNb = (n) => (n === 1 ? 'Avec un seul kiné' : `Avec ${n} kinés`);

// Une seule séance : kiné par kiné, ses prochains jours libres. Le premier disponible d'abord, puis ceux que le patient connaît, puis le moins rempli
// → [{ prat, jours: [{ d, l: [{ h, abs }] }] }]
function crParKine(c) {
  const M = crMoteur(c), prats = M.classer(agPraticiens().map((t) => t.id).filter((t) => !c.prats.length || c.prats.includes(t))), seul = prats.length === 1, [g0, g1] = agBornes(), res = [];
  for (const t of prats) {
    const jours = [];
    for (let d = c.de, i = 0; i < (seul ? 120 : 60) && jours.length < (seul ? 12 : 4); d = D.addDays(d, 1), i++) {
      if (!agOuvert(d) || M.jour(t, d).non) continue;
      const dow = D.parse(d).getDay(), l = [];
      for (let m = g0; m + c.duree <= g1 && l.length < (seul ? 24 : 8); m += M.rg.pas) {
        if (l.length && m - l[l.length - 1].m < c.duree) continue;
        const e = crEcart(c.dispos, dow, m, c.duree);
        if (!e.ecart && !e.autreJour && !M.non(t, d, m)) l.push({ m, h: agHm(m), abs: M.jour(t, d).abs });
      }
      if (l.length) jours.push({ d, l });
    }
    if (jours.length) res.push({ prat: t, jours });
  }
  return res.sort((a, b) => a.jours[0].d.localeCompare(b.jours[0].d));
}

// Une seule séance : tous les créneaux libres, jour après jour
function crListe(c) {
  const M = crMoteur(c), prats = M.classer(agPraticiens().map((t) => t.id).filter((t) => !c.prats.length || c.prats.includes(t))), res = [], [g0, g1] = agBornes();
  for (let d = c.de, i = 0; i < 120 && res.length < 40; d = D.addDays(d, 1), i++) {
    if (!agOuvert(d)) continue;
    const dow = D.parse(d).getDay();
    for (const t of prats) for (let m = g0, n = 0; m + c.duree <= g1 && n < 6; m += M.rg.pas) {
      const e = crEcart(c.dispos, dow, m, c.duree);
      if (e.ecart || e.autreJour || M.non(t, d, m)) continue;
      res.push({ d, t, h: agHm(m), abs: M.jour(t, d).abs }); n++;
    }
  }
  return res;
}

// Un horaire répété (case) : semaines où il est libre, sur combien, ce qui change les autres semaines
const crHeure = (h) => h.replace(/^0/, '').replace(':00', ' h').replace(':', ' h ');
const crNbLibre = (x) => x.seances.filter((y) => y.m === x.m && y.prat === x.prat).length, crNbSem = (x) => crNbLibre(x) + x.change.length + x.manque.length;
const crDetail = (x) => { const jm = (d) => D.fr(d).slice(0, 5); return [...x.change.map((y) => `${jm(y.date)} : ${y.m !== x.m ? crHeure(agHm(y.m)) : 'même heure'}${y.prat !== x.prat ? ' avec ' + nomCourt(P.get(y.prat)) : ''}`), ...x.manque.map((d) => `${jm(d)} : pas de séance`)].join(' ; '); };
// Ses séances ; fixe : même heure toutes les semaines, même prise
const crSeances = (x, fixe) => (fixe ? [...new Set([...x.dates, ...x.manque])].map((date) => ({ date, prat: x.prat, heure: agHm(x.m) })) : x.seances.map((y) => ({ date: y.date, prat: y.prat, heure: agHm(y.m) })));

// ====================================================================
// Chercher un créneau : dans la fenêtre « Nouveau rendez-vous » (option « Trouver un créneau »),
// ou dans sa propre fenêtre pour déplacer un rendez-vous (pre.deplacer).
// ====================================================================
function ouvrirCreneauLibre(pre = {}) {
  const dep = pre.deplacer || null;
  if (!dep) return ouvrirRdv({ patientId: pre.patientId || '', praticienId: pre.praticienId || '', ...(pre.de && pre.de > D.today() ? { date: pre.de } : { date: D.today() }) }, { option: 'cher' });
  const c = crCriteres({ patientId: dep.patientId, praticienId: dep.praticienId, etat: pre.etat }, dep);
  let pan = null;
  const m = modal({
    title: 'Déplacer le rendez-vous',
    wide: true,
    nav: { cle: '', lieu: () => { const x = AG.rdv.find((y) => y.id === dep.id); return x ? ouvrirCreneauLibre({ deplacer: x, etat: c }) : false; }, nom: () => 'Déplacer · ' + agLibelleRdv(dep), patient: () => c.patientId, vide: () => false, signature: () => (AG.rdv.some((x) => x.id === dep.id) ? '' : null), rafraichir: () => pan.relancer() },
    body: `<div class="notice info" style="margin-top:0"><b>${esc(agLibelleRdv(dep))}</b> : actuellement ${esc(D.long(dep.date))} à ${esc(dep.heure)} avec ${esc(agNomPrat(dep.praticienId))}. Choisissez le nouveau créneau.</div><div id="clPanneau"></div>`,
    footer: '<button class="btn" data-c>Fermer</button>',
  });
  $('[data-c]', m.el).onclick = () => m.close();
  pan = crPanneau($('#clPanneau', m.el), c, { dep, choisir: async (l) => {
    const x = AG.rdv.find((y) => y.id === dep.id) || dep, n = { date: l[0].date, praticienId: l[0].prat, heure: l[0].heure, duree: c.duree, materiels: [...c.materiels] };
    const ids = await dsChoisir(x, n); // annulé : la recherche reste ouverte
    if (!ids) return false;
    fenRetirer(m.fen); fenMaj();
    AGV.date = l[0].date;
    return deplacerRdv(dep, n, ids);
  } });
}
function crCriteres(pre, dep = null) {
  const rg = agReglages();
  return { patientId: pre.patientId || '', prats: pre.praticienId ? [pre.praticienId] : [], dispos: [{ jours: [], type: '', a: '17:00', b: '10:00' }], indispos: [], nb: 1, semaines: 1, duree: dep ? Number(dep.duree) || rg.duree : Number(pre.duree) || rg.duree, de: dep && dep.date > D.today() ? dep.date : pre.de && pre.de > D.today() ? pre.de : D.today(), jusque: '', materiels: dep ? [...(dep.materiels || [])] : [...(pre.materiels || [])], ...(dep ? { sauf: dep.id, actuel: dep.praticienId + dep.date + dep.heure } : {}), ...(pre.etat || {}) };
}
// Présentation choisie, gardée d'une fois sur l'autre : 'kine' (créneaux réguliers avec le moins de kinés possible) ou 'jour' (chaque jour, tous les kinés libres)
const crVue = (v) => { try { if (v) localStorage.setItem('lbk-cr-vue', v); return localStorage.getItem('lbk-cr-vue') === 'jour' ? 'jour' : 'kine'; } catch { return v || 'kine'; } };
// Critères et propositions, dessinés dans « el ». choisir(créneaux) : [{ date, prat, heure }], dans l'ordre
function crPanneau(el, c, { dep = null, choisir }) {
  const rg = agReglages(), pr = agPraticiens(), [g0, g1] = agBornes();
  const jours = [1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j));
  const heures = []; for (let m = g0; m <= g1; m += 30) heures.push(agHm(m));
  const opt = (l, v) => l.map(([k, t]) => `<option value="${esc(String(k))}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const hTxt = crHeure;
  el.innerHTML = `
      <div class="field bloc"><span class="bloc-t">${ico('people', 16)}Kinés</span>
        <div class="chips" id="clPrats"><button type="button" class="chip" data-clp="">Tous</button>${pr.map((t) => `<button type="button" class="chip" data-clp="${esc(t.id)}"><i class="pl-dot" style="--c:${couleurTitulaire(t.id)}"></i>${esc(nomCourt(t))}</button>`).join('')}</div></div>
      <div class="field bloc"><span class="bloc-t">${ico('history', 16)}Disponibilités du patient</span>
        <div id="clDispos"></div><div><button type="button" class="link-btn cr-oui" data-cldplus>+ Ajouter une disponibilité</button><button type="button" class="link-btn cr-non" data-clnplus>+ Ajouter une indisponibilité</button></div></div>
      <div class="field bloc"><span class="bloc-t">${ico('repeter', 16)}Séances</span><div class="cr-ligne ${dep ? 'cr-dep' : ''}">
        <label class="field"><span>Séances par semaine <b id="clDeja"></b></span><select id="clNb">${opt([1, 2, 3, 4, 5, 6].filter((n) => n <= jours.length).map((n) => [n, n]), 1)}</select></label>
        <label class="field"><span>Pendant</span><select id="clSem">${opt([1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map((n) => [n, n === 1 ? 'une seule semaine' : n + ' semaines']), 1)}</select></label>
        <label class="field"><span>Jusqu’au</span><input type="date" id="clJusque" min="${esc(c.de)}"></label>
        <label class="field"><span>Durée</span><select id="clDuree">${opt([...new Set([...AG_DUREES, rg.duree, c.duree])].sort((a, b) => a - b).map((d) => [d, d + ' min']), c.duree)}</select></label>
        <label class="field"><span>À partir du</span><input type="date" id="clDe" value="${esc(c.de)}"></label>
      </div></div>
      ${rg.materiels.length ? `<div class="field bloc"><span class="bloc-t">${ico('eclair', 16)}Matériel</span><div class="ag-jours">${agChoixMat('data-clm', c.materiels)}</div></div>` : ''}
      <div class="seg cr-vue" role="group" aria-label="Présentation"><button type="button" data-crv="kine">Par kiné</button><button type="button" data-crv="jour">Par jour</button></div>
      <div id="clRes" class="cr-res" aria-live="polite"></div>`;
  let att = 0;
  const relancer = () => { clearTimeout(att); att = setTimeout(chercher, 60); };

  const dessinerVue = () => $$('[data-crv]', el).forEach((b) => { const on = b.dataset.crv === crVue(); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('[data-crv]', el).forEach((b) => b.onclick = () => { crVue(b.dataset.crv); dessinerVue(); chercher(); });
  const dessinerPrats = () => $$('[data-clp]', el).forEach((b) => { const on = b.dataset.clp ? c.prats.includes(b.dataset.clp) : !c.prats.length; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('[data-clp]', el).forEach((b) => b.onclick = () => {
    const id = b.dataset.clp;
    c.prats = !id ? [] : c.prats.includes(id) ? c.prats.filter((x) => x !== id) : [...c.prats, id];
    c.prats = pr.map((t) => t.id).filter((x) => c.prats.includes(x)); // même ordre que les boutons
    dessinerPrats(); relancer();
  });
  const regle = (k) => (k[0] === 'n' ? c.indispos[Number(k.slice(1))] : c.dispos[Number(k)]);
  const journeeNon = (j) => c.indispos.some((x) => !x.type && (x.tous || x.jours.includes(j)));
  const dessinerDispos = () => {
    const box = $('#clDispos', el);
    // Indisponibilités : mêmes lignes, clé « n0 », « n1 »…
    // Ligne validée (x.ok) : résumée ; « Modifier » rouvre la saisie. Les propositions suivent la saisie sans attendre
    const resume = (x, non) => { const l = jours.filter((j) => x.jours.includes(j)).map((j) => JOURS[j]); return `<b>${esc(l.length ? capitaliser(l.join(', ')) : 'Tous les jours')}</b> ${esc(x.type === 'avant' ? 'avant ' + hTxt(x.b) : x.type === 'apres' ? 'après ' + hTxt(x.a) : x.type === 'entre' ? `entre ${hTxt(x.a)} et ${hTxt(x.b)}` : non ? 'toute la journée' : 'à toute heure')}`; };
    const ligne = (x, i, non) => { const vide = non && !x.tous && !x.jours.length; return `<div class="cr-dispo ${non ? 'non' : 'oui'}"><b class="cr-etat">${non ? 'Indisponible' : 'Disponible'}</b><div class="cr-saisie">${x.ok ? `<span class="cr-resume">${resume(x, non)}</span>` : `
        <div class="ag-jours cr-dj" role="group" aria-label="${non ? 'Jours où le patient ne peut pas' : 'Jours'}"><label><input type="checkbox" data-djt="${i}" ${(non ? x.tous : !x.jours.length) ? 'checked' : ''}> Tous les jours</label>${jours.map((j) => `<label title="${esc(capitaliser(JOURS[j]))}"><input type="checkbox" data-dj="${i}" value="${j}" aria-label="${esc(capitaliser(JOURS[j]))}" ${x.jours.includes(j) ? 'checked' : ''}> ${esc(capitaliser(JOURS[j].slice(0, 3)))}</label>`).join('')}</div>
        <span class="cr-hor"><select data-dt="${i}" aria-label="Horaire">${opt([['', non ? 'toute la journée' : 'à toute heure'], ['avant', 'avant'], ['apres', 'après'], ['entre', 'entre']], x.type)}</select>
        ${x.type === 'apres' || x.type === 'entre' ? `<select data-da="${i}" aria-label="Heure de début">${opt(heures.map((h) => [h, hTxt(h)]), x.a)}</select>` : ''}
        ${x.type === 'entre' ? '<span>et</span>' : ''}
        ${x.type === 'avant' || x.type === 'entre' ? `<select data-db="${i}" aria-label="Heure de fin">${opt(heures.map((h) => [h, hTxt(h)]), x.b)}</select>` : ''}
        ${vide ? '<span class="small cr-rouge">cochez au moins un jour</span>' : ''}</span>`}</div>
        <div class="cr-bts"><button type="button" class="btn sm ${x.ok ? '' : 'primary'}" data-dok="${i}" ${vide ? 'disabled' : ''}>${x.ok ? 'Modifier' : 'Valider'}</button><button type="button" class="icon-btn cr-suppr" data-dx="${i}" title="Supprimer cette ligne" aria-label="Supprimer cette ligne">×</button></div></div>`; };
    // Jours sans aucune condition alors que d'autres en ont : dit ce qu'il en sera
    const oublies = !c.dispos.length || c.dispos.some((x) => !x.jours.length) ? [] : jours.filter((j) => !c.dispos.some((x) => x.jours.includes(j)) && !journeeNon(j));
    box.innerHTML = c.dispos.map((x, i) => ligne(x, i, false)).join('') + c.indispos.map((x, i) => ligne(x, 'n' + i, true)).join('')
      + (oublies.length ? `<div class="small muted cr-oublies">${esc(capitaliser(oublies.map((j) => JOURS[j]).join(', ')))} : proposé${oublies.length > 1 ? 's' : ''} seulement s’il n’y a pas assez de jours libres. Si le patient ne peut jamais, ajoutez une indisponibilité.</div>` : '');
    const lier = (att2, f) => $$(`[data-${att2}]`, box).forEach((s) => { s.onchange = () => { f(regle(s.getAttribute('data-' + att2)), s.value); dessinerDispos(); relancer(); }; });
    // Jours cochés ; aucun : « Tous les jours »
    const cocher = (sl) => { dessinerDispos(); relancer(); const n = $(sl, box); if (n) n.focus(); };
    $$('[data-dj]', box).forEach((k) => k.onchange = () => { const x = regle(k.dataset.dj), l = $$(`[data-dj="${k.dataset.dj}"]`, box).filter((y) => y.checked).map((y) => Number(y.value)); x.jours = l; x.tous = false; cocher(`[data-dj="${k.dataset.dj}"][value="${k.value}"]`); });
    $$('[data-djt]', box).forEach((k) => k.onchange = () => { const x = regle(k.dataset.djt); x.jours = []; x.tous = k.checked; cocher(`[data-djt="${k.dataset.djt}"]`); });
    lier('dt', (x, v) => { x.type = v; if (v === 'entre' && agMin(x.b) <= agMin(x.a)) { x.a = heures[0]; x.b = agHm(Math.min(g1, agMin(heures[0]) + 240)); } });
    lier('da', (x, v) => { x.a = v; if (x.type === 'entre' && agMin(x.b) <= agMin(v)) x.b = agHm(Math.min(g1, agMin(v) + 120)); });
    lier('db', (x, v) => { x.b = v; if (x.type === 'entre' && agMin(x.a) >= agMin(v)) x.a = agHm(Math.max(g0, agMin(v) - 120)); });
    $$('[data-dok]', box).forEach((b) => b.onclick = () => { const k = b.dataset.dok, x = regle(k); x.ok = !x.ok; dessinerDispos(); const n = $(x.ok ? `[data-dok="${k}"]` : `[data-djt="${k}"]`, box); if (n) n.focus(); });
    $$('[data-dx]', box).forEach((b) => b.onclick = () => { const k = b.dataset.dx; if (k[0] === 'n') c.indispos.splice(Number(k.slice(1)), 1); else c.dispos.splice(Number(k), 1); dessinerDispos(); relancer(); });
  };
  // Ajouter une ligne valide celles en cours (sauf une indisponibilité sans jour, encore à remplir)
  const validerLignes = () => { for (const x of c.dispos) x.ok = true; for (const x of c.indispos) x.ok = x.tous || x.jours.length > 0; };
  $('[data-cldplus]', el).onclick = () => { validerLignes(); const vus = new Set(c.dispos.flatMap((x) => x.jours)), libres = jours.filter((j) => !vus.has(j) && !journeeNon(j)); c.dispos.push({ jours: vus.size ? libres : [], type: 'apres', a: '17:00', b: '10:00' }); dessinerDispos(); relancer(); };
  $('[data-clnplus]', el).onclick = () => { validerLignes(); c.indispos.push({ jours: [], tous: false, type: '', a: '12:00', b: '14:00' }); dessinerDispos(); const n = $(`[data-dj="n${c.indispos.length - 1}"]`, el); if (n) n.focus(); };

  const jourMois = (d) => D.fr(d).slice(0, 5);
  const periode = (l) => (l.length > 1 ? `du ${jourMois(l[0])} au ${jourMois(l[l.length - 1])}` : 'le ' + jourMois(l[0]));
  const carte = (p, i, genre) => {
    const prats = [...new Set(p.l.map((x) => x.prat))], toutes = p.l.flatMap((x) => x.dates).sort();
    const deja = [...new Set(p.l.flatMap((x) => x.deja))].sort();
    const autre = (x, s) => `${jourMois(s.date)} ${s.m !== x.m ? 'à ' + hTxt(agHm(s.m)) : ''}${s.prat !== x.prat ? (s.m !== x.m ? ' ' : '') + 'avec ' + nomCourt(P.get(s.prat)) : ''}`;
    const notes = p.note ? [p.note] : [];
    const feries = [...new Set(p.l.flatMap((x) => x.feries))].sort();
    return `<div class="cr-carte ${genre}" style="--c:${couleurTitulaire(prats[0])}">
      <div class="cr-corps"><div class="cr-kine">${prats.map((t) => esc(agNomPrat(t))).sort((a, b) => norm(a).localeCompare(norm(b))).join(' + ')}${notes.map((n) => ` <span class="tag terre">${esc(n)}</span>`).join('')}</div>
        ${[...p.l].sort((a, b) => (c.semaines > 1 ? (a.dow + 6) % 7 - (b.dow + 6) % 7 : 0)).map((x) => `<div class="cr-seance"><b>${esc(capitaliser(c.semaines === 1 ? D.dayShort(x.dates[0]) : JOURS[x.dow]))} à ${esc(hTxt(agHm(x.m)))}</b>${prats.length > 1 ? ` <span class="muted">${esc(agNomPrat(x.prat))}</span>` : ''}${x.partiel ? ` <span class="muted small">${esc(periode(x.dates))}</span>` : ''}${x.raisons.map((r) => ` <span class="tag terre">${esc(r)}</span>`).join('')}${x.manque.length ? ` <span class="muted small">(sauf ${esc(x.manque.slice(0, 4).map(jourMois).join(', '))}${x.manque.length > 4 ? '…' : ''})</span>` : ''}${x.change.length ? `<div class="cr-change">sauf le ${x.change.map((s) => esc(autre(x, s))).join(', le ')}</div>` : ''}</div>`).join('')}
        ${c.semaines > 1 ? `<div class="muted small">${toutes.length} séances, du ${esc(D.fr(toutes[0]))} au ${esc(D.fr(toutes[toutes.length - 1]))}${feries.length ? ` ; rien le ${esc(feries.map(jourMois).join(', '))} (férié)` : ''}${deja.length ? ` ; déjà un rendez-vous le ${esc(deja.map(jourMois).join(', '))}` : ''}</div>` : ''}</div>
      <button type="button" class="btn ${genre === 'exact' ? 'primary' : ''}" data-cr="${genre}|${i}">Choisir</button></div>`;
  };
  const prendre = (slots) => choisir(slots.sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure)));
  // --- Horaires jour par jour : un horaire par jour, chacun choisi séparément
  let choix = new Map(), deplies = new Set(), groupe = '', niveau = 1, enPlus = {}; // enPlus : associations montrées au-delà des premières ; choix : n° du jour → créneau ; groupe : carte (kinés) où l'on choisit ; niveau : rubriques montrées (1 kiné, puis 2…)
  const nbLibre = crNbLibre, nbSem = crNbSem, detail = (x) => x.bloque.map((y) => `${jourMois(y.date)} : ${y.raison}`).join(' ; ');
  const puce = (x, cle, g = '') => { const n = nbLibre(x), t = nbSem(x); return `<button type="button" class="chip cr-h ${n < t ? 'partiel' : t > 1 ? 'plein' : ''}" data-crh="${cle}" data-crg="${g}" aria-pressed="false" title="${esc(n < t ? `Libre ${n} semaine${n > 1 ? 's' : ''} sur ${t}. ${detail(x)}` : t > 1 ? 'Libre toutes les semaines' : 'Libre')}">${esc(hTxt(agHm(x.m)))}${n < t ? ` <small>${n}/${t} sem.</small>` : ''}</button>`; };
  const blocJours = (l, g) => l.map((j, a) => `<div class="cr-jour"><div class="cr-jour-t"><b>${esc(capitaliser(c.semaines === 1 ? D.dayShort(j.date) : JOURS[j.dow]))}</b>${c.semaines > 1 ? `<span class="muted small">dès le ${esc(jourMois(j.kines.flatMap((k) => k.tous.map((x) => x.dates[0])).sort()[0]))}</span>` : ''}</div>
      <div class="cr-jour-k">${j.kines.map((k, b) => { const cle = `${g}|${a}|${b}`, ouvert = deplies.has(cle), max = j.kines.length > 2 ? 8 : 24, l2 = ouvert ? k.tous : k.l.slice(0, max), r2 = [...new Set(k.tous.flatMap((x) => x.raisons.filter((y) => !/^pas libre/.test(y))))];
        return `<div class="cr-k"><span class="cr-k-n"><i class="pl-dot" style="--c:${couleurTitulaire(k.prat)}"></i>${esc(nomCourt(P.get(k.prat)))}${g === 'autres' ? (r2.length ? r2 : ['autre kiné']).map((y) => ` <span class="tag terre">${esc(y)}</span>`).join('') : ''}</span><div class="chips">${l2.map((x) => puce(x, `${cle}|${k.tous.indexOf(x)}`)).join('')}${!ouvert && k.tous.length > l2.length ? `<button type="button" class="link-btn small" data-crtous="${cle}">tous les horaires</button>` : ''}</div></div>`; }).join('')}</div></div>`).join('');
  // Le kiné d'abord, puis ses jours et ses heures ; à deux ou trois, une carte par groupe de kinés
  const blocGroupe = (l, ids, g, ideal) => { const lignes = (t) => l.flatMap((j, a) => j.kines.flatMap((k, b) => {
      if (k.prat !== t) return [];
      const cle = `jours|${a}|${b}`, ouvert = deplies.has(cle + g), tient = ids.length > 1 || reste0 > 1 ? crTient : () => true, tous = k.tous.filter(tient), l2 = ouvert ? tous : k.l.filter(tient).slice(0, 8);
      return l2.length ? [`<div class="cr-k"><span class="cr-k-n">${esc(capitaliser(c.semaines === 1 ? D.dayShort(j.date) : JOURS[j.dow]))}</span><div class="chips">${l2.map((x) => puce(x, `${cle}|${k.tous.indexOf(x)}`, g)).join('')}${!ouvert && tous.length > l2.length ? `<button type="button" class="link-btn small" data-crtous="${cle + g}">tous les horaires</button>` : ''}</div></div>`] : [];
    })).join('');
    return `<div class="cr-jour cr-par-kine ${ideal ? 'ideal' : ''}" data-crcarte="${g}" style="--c:${couleurTitulaire(ids[0])}"><div class="cr-jour-t"><b>${ids.map((t) => esc(nomCourt(P.get(t)))).join(' + ')}</b>${ideal ? `<span class="cr-ideal" title="${c.semaines > 1 ? 'Toutes les séances, toutes les semaines' : 'Toutes les séances'}">✓ Solution idéale</span>` : ''}</div><div class="cr-jour-k">${ids.map((t) => (ids.length > 1 ? `<div class="cr-g-k"><i class="pl-dot" style="--c:${couleurTitulaire(t)}"></i>${esc(nomCourt(P.get(t)))}</div>` : '') + lignes(t)).join('')}</div></div>`; };
  let reste0 = 1;
  const blocGroupes = (res) => { const l = res.groupes.slice(0, niveau), suite = res.groupes[niveau];
    return l.map((s) => `<h3>${crTitreNb(s.nb)}</h3>${[...s.l, ...s.plus.slice(0, enPlus[s.nb] || 0)].map((ids, i) => blocGroupe(res.jours, ids, `${s.nb}-${i}`, i < s.ideal)).join('')}${s.plus.length > (enPlus[s.nb] || 0) ? `<button type="button" class="link-btn" data-crautres="${s.nb}">Voir les autres associations (${s.plus.length - (enPlus[s.nb] || 0)})</button>` : ''}`).join('') + (suite ? `<button type="button" class="link-btn" data-crplus>Voir aussi avec ${suite.nb} kinés</button>` : ''); };
  const dessinerJours = (box, res, reste) => {
    const lire = (cle) => { const [g, a, b, n] = cle.split('|'); return res[g][Number(a)].kines[Number(b)].tous[Number(n)]; };
    // Par kiné : ceux qui suffisent, avec leurs jours et leurs heures ; à défaut, les jours un par un
    reste0 = reste;
    const parKine = crVue() === 'kine', complet = parKine && res.groupes.length > 0;
    box.innerHTML = `${complet ? blocGroupes(res) : res.jours.length ? `<h3>${parKine ? 'Même à trois kinés, pas assez de jours libres : jour par jour' : 'Horaires libres, jour par jour'}</h3>${blocJours(res.jours, 'jours')}` : '<h3>Aucun créneau ne correspond exactement</h3>'}
      ${complet ? '' : res.autres.length ? `<h3>Autres possibilités</h3>${blocJours(res.autres, 'autres')}` : res.jours.length ? '' : '<p class="muted">Rien d’approchant non plus : élargissez les horaires, ajoutez une disponibilité ou un kiné, ou changez la date de départ.</p>'}
      <button type="button" class="link-btn" data-crsuiv>${c.semaines === 1 ? 'Voir la semaine suivante' : 'Commencer une semaine plus tard'}</button>
      <div class="cr-choix" hidden></div>`;
    const maj = () => {
      $$('[data-crh]', box).forEach((b) => { const x = lire(b.dataset.crh), on = choix.get(x.i) === x && b.dataset.crg === groupe; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      const barre = $('.cr-choix', box), l = [...choix.values()].sort((a, b) => (a.dow + 6) % 7 - (b.dow + 6) % 7), bloques = l.filter((x) => x.bloque.length), encore = reste - l.length;
      barre.hidden = !l.length;
      if (!l.length) return;
      barre.innerHTML = `<div class="cr-choix-l">${l.map((x) => `<span class="chip on">${esc(capitaliser(JOURS[x.dow]))} à ${esc(hTxt(agHm(x.m)))} · ${esc(nomCourt(P.get(x.prat)))}<button type="button" data-crx="${x.i}" title="Retirer" aria-label="Retirer">×</button></span>`).join('')}${encore > 0 ? `<span class="muted small">encore ${encore} jour${encore > 1 ? 's' : ''} pour ${c.nb} séances par semaine</span>` : encore < 0 ? `<span class="muted small">${-encore} de plus que demandé</span>` : ''}</div>
        <button type="button" class="btn primary" data-crok>Ajouter ${l.length > 1 ? `ces ${l.length} jours` : 'ce jour'}</button>
        ${bloques.length ? (() => { const n = bloques.reduce((s, x) => s + x.bloque.length, 0); return `<div class="cr-choix-s small"><b>${n} date${n > 1 ? 's' : ''} à déplacer ensuite sur le planning</b>${bloques.map((x) => `<div>${esc(capitaliser(JOURS[x.dow]))} à ${esc(hTxt(agHm(x.m)))} : ${esc(detail(x))}</div>`).join('')}</div>`; })() : ''}`;
      $$('[data-crx]', barre).forEach((b) => b.onclick = () => { choix.delete(Number(b.dataset.crx)); maj(); });
      $('[data-crok]', barre).onclick = () => prendre(l.flatMap((x) => crSeances(x, true)));
    };
    $$('[data-crautres]', box).forEach((b) => b.onclick = () => { enPlus[b.dataset.crautres] = (enPlus[b.dataset.crautres] || 0) + 10; dessinerJours(box, res, reste); });
    if ($('[data-crplus]', box)) $('[data-crplus]', box).onclick = () => { niveau++; dessinerJours(box, res, reste); };
    $$('[data-crh]', box).forEach((b) => b.onclick = () => { const x = lire(b.dataset.crh); if (b.dataset.crg !== groupe) { choix = new Map(); groupe = b.dataset.crg; } if (choix.get(x.i) === x) choix.delete(x.i); else choix.set(x.i, x); maj(); });
    $$('[data-crtous]', box).forEach((b) => b.onclick = () => { deplies.add(b.dataset.crtous); dessinerJours(box, res, reste); });
    $('[data-crsuiv]', box).onclick = () => { const d = $('#clDe', el); d.value = D.addDays(c.de, 7); d.onchange({ target: d }); };
    maj();
  };
  const chercher = () => {
    const box = $('#clRes', el);
    if (!box || !el.isConnected) return;
    // Dates déjà choisies : une séance de plus par semaine, tant que le nombre n'a pas été choisi
    if (!dep && !c.nbTouche && crParts(c)) { c.nb = Math.min(jours.length, 6, crParts(c).deja + 1); $('#clNb', el).value = String(c.nb); }
    else if (!dep && !c.nbTouche && c.nbAuto) { c.nb = 1; $('#clNb', el).value = '1'; }
    c.nbAuto = !!(c.pris || []).length;
    const parts = crParts(c), reste = parts ? parts.reste : c.nb;
    $('#clDeja', el).textContent = parts && parts.deja ? `dont ${parts.deja} déjà choisie${parts.deja > 1 ? 's' : ''}` : '';
    if (!reste) { box.innerHTML = '<h3>Ces séances sont déjà choisies</h3>'; return; }
    const simple = reste === 1 && c.semaines === 1;
    const parJour = crVue() === 'jour', liste = simple && parJour ? crListe(c) : [], kines = simple && !parJour ? crParKine(c) : [];
    // Une seule séance : la liste suffit, sauf si elle est presque vide dans les deux semaines à venir
    const limite = D.addDays(c.de, 14), peu = simple && (parJour ? liste.filter((x) => x.d < limite) : kines.flatMap((k) => k.jours.filter((x) => x.d < limite).flatMap((x) => x.l))).length < 3;
    choix = new Map(); deplies = new Set(); groupe = ''; niveau = 1;
    if (!simple) { const r = crJours(c); return dessinerJours(box, { ...r, groupes: crVue() === 'kine' ? crGroupes(r.jours, reste) : [] }, reste); }
    const r = peu ? crChercher(c) : { exact: [], proche: [] };
    const jl = [...new Set(liste.map((x) => x.d))].slice(0, 12);
    const exactHTML = parJour ? jl.map((d) => `<div class="ag-cl-jour"><b>${esc(capitaliser(D.dayShort(d)))}</b><div class="chips">${liste.filter((x) => x.d === d).map((x) => `<button type="button" class="chip" data-cl="${esc(x.d + '|' + x.t + '|' + x.h)}" style="border-left:4px solid ${couleurTitulaire(x.t)}">${esc(x.h)}${c.prats.length === 1 ? '' : ' · ' + esc(nomCourt(P.get(x.t)))}${x.abs ? ' <span class="muted">(rempl.)</span>' : ''}</button>`).join('')}</div></div>`).join('') : kines.map((k) => `<div class="cr-jour cr-par-kine" style="--c:${couleurTitulaire(k.prat)}"><div class="cr-jour-t"><b>${esc(nomCourt(P.get(k.prat)))}</b></div><div class="cr-jour-k">${k.jours.map((j) => `<div class="cr-k"><span class="cr-k-n">${esc(capitaliser(D.dayShort(j.d)))}</span><div class="chips">${j.l.map((x) => `<button type="button" class="chip cr-h" data-cl="${esc(j.d + '|' + k.prat + '|' + x.h)}">${esc(hTxt(x.h))}${x.abs ? ' <small>rempl.</small>' : ''}</button>`).join('')}</div></div>`).join('')}</div></div>`).join('');
    box.innerHTML = `<h3>${exactHTML ? 'Créneaux libres' : 'Aucun créneau ne correspond exactement'}</h3>${exactHTML}
      ${r.proche.length ? `<h3>Solutions approchantes</h3>${r.proche.map((p, i) => carte(p, i, 'proche')).join('')}` : exactHTML ? '' : '<p class="muted">Rien d’approchant non plus : élargissez les horaires, ajoutez une disponibilité ou un kiné, ou changez la date de départ.</p>'}`;
    $$('[data-cl]', box).forEach((b) => b.onclick = () => { const [date, prat, heure] = b.dataset.cl.split('|'); prendre([{ date, prat, heure }]); });
    $$('[data-cr]', box).forEach((b) => b.onclick = () => { const [g, i] = b.dataset.cr.split('|'); prendre(r[g][Number(i)].l.flatMap((x) => x.seances.map((s) => ({ date: s.date, prat: s.prat, heure: agHm(s.m) })))); });
  };
  $('#clNb', el).onchange = (e) => { c.nb = Number(e.target.value); c.nbTouche = true; relancer(); };
  // « Pendant N semaines » ou « jusqu'au » : l'un règle l'autre
  const semainesJusque = () => {
    const s = $('#clSem', el), n = c.jusque ? Math.min(52, Math.floor(D.diffDays(c.de, c.jusque) / 7) + 1) : c.semaines;
    $$('[data-auto]', s).forEach((o) => o.remove());
    if (![...s.options].some((o) => o.value === String(n))) s.insertAdjacentHTML('beforeend', `<option value="${n}" data-auto>${n} semaines</option>`);
    s.value = String(n); c.semaines = n;
  };
  $('#clSem', el).onchange = (e) => { c.semaines = Number(e.target.value); c.jusque = ''; $('#clJusque', el).value = ''; semainesJusque(); relancer(); };
  $('#clJusque', el).onchange = (e) => {
    if (e.target.value && e.target.value < c.de) { e.target.value = ''; toast('La fin doit être après le début.', 'err'); }
    c.jusque = e.target.value; if (!c.jusque) c.semaines = 1;
    semainesJusque(); relancer();
  };
  $('#clDuree', el).onchange = (e) => { c.duree = Number(e.target.value); relancer(); };
  $('#clDe', el).onchange = (e) => { c.de = e.target.value && e.target.value > D.today() ? e.target.value : D.today(); $('#clJusque', el).min = c.de; if (c.jusque && c.jusque < c.de) c.jusque = $('#clJusque', el).value = ''; semainesJusque(); relancer(); };
  $$('[data-clm]', el).forEach((x) => x.onchange = () => { c.materiels = $$('[data-clm]', el).filter((y) => y.checked).map((y) => y.dataset.clm); if (x.checked) { agMatDuree(el, 'data-clm', '#clDuree'); c.duree = Number($('#clDuree', el).value); } relancer(); });
  if (c.nb > 1 || c.semaines > 1 || c.jusque) { $('#clNb', el).value = String(c.nb); $('#clJusque', el).value = c.jusque; semainesJusque(); }
  dessinerVue(); dessinerPrats(); dessinerDispos(); chercher();
  return { relancer: (patientId, { duree, materiels, pris, neuf } = {}) => {
    if (pris) c.pris = pris;
    // Saisie changée : la recherche repart de ses dates
    if (neuf) { c.nbTouche = false; c.de = neuf.de > D.today() ? neuf.de : D.today(); $('#clDe', el).value = $('#clJusque', el).min = c.de; c.jusque = $('#clJusque', el).value = ''; c.semaines = neuf.semaines; semainesJusque(); }
    if (patientId !== undefined) c.patientId = patientId;
    if (duree) { const s = $('#clDuree', el); c.duree = duree; if (![...s.options].some((o) => o.value === String(duree))) s.add(new Option(duree + ' min', duree)); s.value = String(duree); }
    if (materiels) { c.materiels = [...materiels]; $$('[data-clm]', el).forEach((x) => { x.checked = materiels.includes(x.dataset.clm); }); }
    relancer();
  } };
}

// ====================================================================
// « Trouver un créneau » dans l'application mobile : le téléphone envoie les critères et affiche, ce PC cherche et enregistre
// ====================================================================
function crCriteresMobile(d) {
  const x = d.c || {}, rg = agReglages(), date = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || ''), heure = (v, s) => (/^\d{1,2}:\d{2}$/.test(v || '') ? v : s);
  const dep = x.sauf ? AG.rdv.find((r) => r.id === x.sauf) : null;
  if (x.sauf && !dep) throw new Error('Rendez-vous introuvable (supprimé sur le PC ?).');
  const c = crCriteres({ patientId: agPatient(x.patientId) ? x.patientId : '' }, dep);
  const lignes = (l) => (l || []).slice(0, 20).map((y) => ({ jours: (y.jours || []).map(Number), type: ['avant', 'apres', 'entre'].includes(y.type) ? y.type : '', a: heure(y.a, '17:00'), b: heure(y.b, '10:00') }));
  return { ...c, prats: agPraticiens().map((t) => t.id).filter((t) => (x.prats || []).includes(t)), dispos: lignes(x.dispos),
    nb: dep ? 1 : Math.max(1, Math.min(6, rg.jours.length, Number(x.nb) || 1)), semaines: dep ? 1 : Math.max(1, Math.min(52, Number(x.semaines) || 1)),
    duree: Math.max(5, Math.min(480, Number(x.duree) || rg.duree)), de: date(x.de) && x.de > D.today() ? x.de : D.today() };
}
// Horaire répété, tel qu'envoyé au téléphone. Le choix revient avec les mêmes valeurs : s'il a changé entre-temps, il est refusé
const crCaseMobile = (x) => { const n = crNbLibre(x), t = crNbSem(x); return { i: x.i, m: x.m, prat: x.prat, h: agHm(x.m), n, t, ...(n < t ? { d: crDetail(x) } : {}) }; };

async function creneauxMobile(d) {
  const rg = agReglages(), qui = telQui(d);
  if (d.action === 'creneauxInit') {
    const [g0, g1] = agBornes(), heures = []; for (let m = g0; m <= g1; m += 30) heures.push(agHm(m));
    return { today: D.today(), praticiens: agPraticiens().map((t) => ({ id: t.id, nom: nomCourt(t), couleur: couleurTitulaire(t.id) })), jours: [1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j)), heures, duree: rg.duree, vues: true };
  }
  const c = crCriteresMobile(d), simple = c.nb === 1 && c.semaines === 1, parKine = (d.c || {}).vue === 'kine'; // vue : absente d'un ancien téléphone, qui affiche jour par jour
  if (d.action === 'creneaux') {
    const titre = (x) => capitaliser(D.dayShort(x));
    const approchants = (peu) => (peu ? crChercher(c).proche : []).flatMap((p) => p.l.map((x) => ({ date: x.seances[0].date, titre: titre(x.seances[0].date), prat: x.seances[0].prat, h: agHm(x.seances[0].m), tags: [...(p.note ? [p.note] : []), ...x.raisons] })));
    if (!simple) {
      const r = crJours(c);
      const jours = (l, autres) => l.map((j) => ({ i: j.i, titre: c.semaines === 1 ? titre(j.date) : capitaliser(JOURS[j.dow]), des: c.semaines > 1 ? D.fr(j.kines.flatMap((k) => k.tous.map((x) => x.dates[0])).sort()[0]).slice(0, 5) : '',
        kines: j.kines.map((k) => { const tags = [...new Set(k.tous.flatMap((x) => x.raisons.filter((y) => !/^pas libre/.test(y))))];
          return { prat: k.prat, r: k.rang, tags: autres ? (tags.length ? tags : ['autre kiné']) : [], l: k.tous.map((x) => ({ ...crCaseMobile(x), ...(k.l.includes(x) ? { k: 1 } : {}) })) }; }) }));
      return { simple, parKine, groupes: parKine ? crGroupes(r.jours, c.nb) : [], jours: jours(r.jours), autres: jours(r.autres, true) };
    }
    if (!parKine) {
      const liste = crListe(c), limite = D.addDays(c.de, 14), dates = [...new Set(liste.map((x) => x.d))].slice(0, 12);
      return { simple, jours: dates.map((q) => ({ date: q, titre: titre(q), l: liste.filter((x) => x.d === q).map((x) => ({ prat: x.t, h: x.h, ...(x.abs ? { rempl: 1 } : {}) })) })), proche: approchants(liste.filter((x) => x.d < limite).length < 3) };
    }
    const kines = crParKine(c), limite = D.addDays(c.de, 14);
    return { simple, parKine: true, jours: kines.flatMap((k) => k.jours.map((j) => ({ date: j.d, titre: titre(j.d), prat: k.prat, l: j.l.map((x) => ({ prat: k.prat, h: x.h, ...(x.abs ? { rempl: 1 } : {}) })) }))),
      proche: approchants(kines.flatMap((k) => k.jours.filter((x) => x.d < limite).flatMap((x) => x.l)).length < 3) };
  }
  if (d.action !== 'creneauxPrendre' || c.sauf) throw new Error('Requête inconnue.');
  // Prise des rendez-vous choisis
  let slots;
  if (simple) slots = (d.choix || []).slice(0, 1).map((x) => ({ date: x.date, prat: x.prat, heure: x.h }));
  else {
    const r = crJours(c), cases = [...r.jours, ...r.autres].flatMap((j) => j.kines.flatMap((k) => k.tous));
    slots = (d.choix || []).flatMap((y) => {
      const x = cases.find((z) => z.i === y.i && z.prat === y.prat && z.m === y.m), e = x && crCaseMobile(x);
      if (!x || e.n !== y.n || e.t !== y.t || (e.d || '') !== (y.d || '')) return [null];
      return crSeances(x, false);
    });
    if (slots.includes(null)) return { perime: true };
  }
  if (!slots.length || slots.some((s) => !/^\d{4}-\d{2}-\d{2}$/.test(s.date || '') || !/^\d{1,2}:\d{2}$/.test(s.heure || '') || !P.get(s.prat))) throw new Error('Créneau invalide.');
  slots.sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  let patient = agPatient((d.c || {}).patientId);
  if (!patient && !d.patient) throw new Error('Choisissez le patient.');
  const now = agNow(), serieId = slots.length > 1 ? 'se' + uid() : undefined;
  const l = slots.map((s) => ({ id: 'rv' + uid(), praticienId: s.prat, patientId: patient ? patient.id : '', type: '', libelle: '', date: s.date, heure: s.heure, duree: c.duree, materiels: [...new Set([...c.materiels, ...agMatsCreneau(s.prat, s.date, s.heure, c.duree)])],
    motif: String(d.motif || '').trim(), note: String(d.note || '').trim(), domicile: false, statut: '', ...(serieId ? { serieId } : {}), creePar: qui, creeLe: now, maj: now }));
  if (!d.force) {
    const pb = l.map((r) => ({ r, p: agProblemes({ ...r, id: '' }) })).filter((x) => x.p.length), mj = patient ? l.filter((r) => !pb.some((x) => x.r === r) && agMemeJour(patient.id, r.date, '').length) : [];
    const msgs = [...pb.map((x) => `${D.dayShort(x.r.date)} ${x.r.heure} : ${x.p.join(' ; ')}`), ...mj.map((r) => `${D.dayShort(r.date)} : ce patient a déjà un rendez-vous, ${agTexteMemeJour(agMemeJour(patient.id, r.date, ''))}`)];
    if (msgs.length) return { aConfirmer: msgs.slice(0, 6).join('\n') + (msgs.length > 6 ? `\n… et ${msgs.length - 6} autres` : '') };
  }
  if (!patient) { patient = agNouveauPatientMobile(d.patient, l[0].praticienId, qui); for (const r of l) r.patientId = patient.id; }
  AG.rdv.push(...l);
  await agEnregistrer();
  toast(`📱 ${qui} : ${l.length > 1 ? l.length + ' rendez-vous pris' : 'rendez-vous pris'} — ${agNomPatient(patient)}, ${l.length > 1 ? 'à partir du ' : ''}${D.dayShort(l[0].date)} à ${l[0].heure} (${[...new Set(l.map((r) => nomCourt(P.get(r.praticienId))))].join(', ')}).`, 'ok');
  if (S.view === 'agenda' && !document.querySelector('.overlay:not([hidden])')) render();
  return { ok: true, nb: l.length, date: l[0].date, praticienId: l[0].praticienId };
}
