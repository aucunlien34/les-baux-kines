// Recherche de créneaux libres : un ou plusieurs kinés, plusieurs disponibilités du patient (jour + horaire),
// nombre de séances par semaine et de semaines. Propose les solutions exactes, puis des solutions approchantes
// (horaire voisin, autre jour, autre kiné, semaines manquantes, début plus tard, séance en moins).
//
// Critères : { patientId, prats: [idKiné] (vide = tous), dispos: [{ jour: '' | 0…6, type: '' | 'avant' | 'apres' | 'entre', a, b }],
//              nb (séances par semaine), semaines, duree, de 'AAAA-MM-JJ', materiels: [id] }
//              pris: [dates déjà choisies dans la saisie] (comptées dans « nb »), sauf: id d'un rendez-vous à ignorer (celui que l'on déplace)
// Une disponibilité « avant 10h » veut dire : séance terminée à 10h. Plusieurs disponibilités = l'une OU l'autre.
'use strict';

const CR_ECART = 90; // horaire voisin : au plus 1 h 30 en dehors de la disponibilité

// Écart (en minutes) entre un créneau et les disponibilités : { ecart, autreJour }
function crEcart(dispos, dow, m, duree) {
  let ici = Infinity, ailleurs = Infinity;
  for (const x of dispos.length ? dispos : [{ jour: '', type: '' }]) {
    const a = x.type === 'apres' || x.type === 'entre' ? agMin(x.a) : 0, b = x.type === 'avant' || x.type === 'entre' ? agMin(x.b) : 1440;
    const e = Math.max(0, a - m) + Math.max(0, m + duree - b);
    if (x.jour === '' || Number(x.jour) === dow) ici = Math.min(ici, e); else ailleurs = Math.min(ailleurs, e);
  }
  return ici <= CR_ECART ? { ecart: ici, autreJour: false } : { ecart: ailleurs, autreJour: true };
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
  return { rg, jour, non, colle, remplacant };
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
      const seances = [], pris = [], feries = [], deja = [];
      for (const d of dates) {
        const r = M.non(prat, d, m);
        const j = M.jour(prat, d);
        if (!r) seances.push({ date: d, prat, m }); else if (j.ferie) feries.push(d); else if (j.deja) deja.push(d); else pris.push(d);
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
      out.push({ prat, dow, m, i, seances: toutes, dates: toutes.map((x) => x.date), partiel: semaines < c.semaines, change, deja, manque, feries, exact: !raisons.length, raisons, cout: cout + (M.colle(prat, libres[0], m) ? 0 : 0.3) });
    }
  }
  return out;
}

// Combine des créneaux en semaines de « nb » séances, un seul par jour ; les meilleures d'abord
function crCombiner(cases, nb, plus = 0, caps = null) {
  const parJour = new Map();
  for (const x of [...cases].sort((a, b) => a.cout - b.cout || a.m - b.m)) {
    const l = parJour.get(x.i) || parJour.set(x.i, []).get(x.i);
    if (l.filter((y) => y.part === x.part).length < (nb === 1 ? 10 : nb <= 3 ? 4 : 2) && !l.some((y) => y.part === x.part && y.prat === x.prat && Math.abs(y.m - x.m) < 60)) l.push(x);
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

// Une seule séance : tous les créneaux libres, jour après jour
function crListe(c) {
  const M = crMoteur(c), prats = c.prats.length ? c.prats : agPraticiens().map((t) => t.id), res = [], [g0, g1] = agBornes();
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
  pan = crPanneau($('#clPanneau', m.el), c, { dep, choisir: (l) => {
    fenRetirer(m.fen); fenMaj();
    AGV.date = l[0].date;
    return deplacerRdv(dep, { date: l[0].date, praticienId: l[0].prat, heure: l[0].heure, duree: c.duree, materiels: [...c.materiels] });
  } });
}
function crCriteres(pre, dep = null) {
  const rg = agReglages();
  return { patientId: pre.patientId || '', prats: pre.praticienId ? [pre.praticienId] : [], dispos: [{ jour: '', type: '', a: '17:00', b: '10:00' }], nb: 1, semaines: 1, duree: dep ? Number(dep.duree) || rg.duree : Number(pre.duree) || rg.duree, de: dep && dep.date > D.today() ? dep.date : pre.de && pre.de > D.today() ? pre.de : D.today(), jusque: '', materiels: dep ? [...(dep.materiels || [])] : [...(pre.materiels || [])], ...(dep ? { sauf: dep.id, actuel: dep.praticienId + dep.date + dep.heure } : {}), ...(pre.etat || {}) };
}
// Critères et propositions, dessinés dans « el ». choisir(créneaux) : [{ date, prat, heure }], dans l'ordre
function crPanneau(el, c, { dep = null, choisir }) {
  const rg = agReglages(), pr = agPraticiens(), [g0, g1] = agBornes();
  const jours = [1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j));
  const heures = []; for (let m = g0; m <= g1; m += 30) heures.push(agHm(m));
  const opt = (l, v) => l.map(([k, t]) => `<option value="${esc(String(k))}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const hTxt = (h) => h.replace(/^0/, '').replace(':00', ' h').replace(':', ' h ');
  el.innerHTML = `
      <div class="field" style="margin-top:12px"><span>Kinés <span class="hint">(un ou plusieurs)</span></span>
        <div class="chips" id="clPrats"><button type="button" class="chip" data-clp="">Tous</button>${pr.map((t) => `<button type="button" class="chip" data-clp="${esc(t.id)}"><i class="pl-dot" style="--c:${couleurTitulaire(t.id)}"></i>${esc(nomCourt(t))}</button>`).join('')}</div></div>
      <div class="field" style="margin-top:12px"><span>Disponibilités du patient <span class="hint">(l’une ou l’autre ; « avant 10 h » : séance terminée à 10 h)</span></span>
        <div id="clDispos"></div><div><button type="button" class="link-btn" data-cldplus>+ Ajouter une possibilité</button></div></div>
      <div class="cr-ligne ${dep ? 'cr-dep' : ''}">
        <label class="field"><span>Séances par semaine <b id="clDeja"></b></span><select id="clNb">${opt([1, 2, 3, 4, 5, 6].filter((n) => n <= jours.length).map((n) => [n, n]), 1)}</select></label>
        <label class="field"><span>Pendant</span><select id="clSem">${opt([1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map((n) => [n, n === 1 ? 'une seule semaine' : n + ' semaines']), 1)}</select></label>
        <label class="field"><span>Jusqu’au</span><input type="date" id="clJusque" min="${esc(c.de)}"></label>
        <label class="field"><span>Durée</span><select id="clDuree">${opt([...new Set([...AG_DUREES, rg.duree, c.duree])].sort((a, b) => a - b).map((d) => [d, d + ' min']), c.duree)}</select></label>
        <label class="field"><span>À partir du</span><input type="date" id="clDe" value="${esc(c.de)}"></label>
      </div>
      ${rg.materiels.length ? `<div class="field" style="margin-top:12px"><span>Avec le matériel</span><div class="ag-jours">${agChoixMat('data-clm', c.materiels)}</div></div>` : ''}
      <div id="clRes" class="cr-res" aria-live="polite"></div>`;
  let att = 0;
  const relancer = () => { clearTimeout(att); att = setTimeout(chercher, 60); };

  const dessinerPrats = () => $$('[data-clp]', el).forEach((b) => { const on = b.dataset.clp ? c.prats.includes(b.dataset.clp) : !c.prats.length; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('[data-clp]', el).forEach((b) => b.onclick = () => {
    const id = b.dataset.clp;
    c.prats = !id ? [] : c.prats.includes(id) ? c.prats.filter((x) => x !== id) : [...c.prats, id];
    dessinerPrats(); relancer();
  });
  const dessinerDispos = () => {
    const box = $('#clDispos', el);
    box.innerHTML = c.dispos.map((x, i) => `<div class="cr-dispo">
        <select data-dj="${i}" aria-label="Jour">${opt([['', 'Tous les jours'], ...jours.map((j) => [j, capitaliser(JOURS[j])])], x.jour)}</select>
        <select data-dt="${i}" aria-label="Horaire">${opt([['', 'à toute heure'], ['avant', 'avant'], ['apres', 'après'], ['entre', 'entre']], x.type)}</select>
        ${x.type === 'apres' || x.type === 'entre' ? `<select data-da="${i}" aria-label="Heure de début">${opt(heures.map((h) => [h, hTxt(h)]), x.a)}</select>` : ''}
        ${x.type === 'entre' ? '<span>et</span>' : ''}
        ${x.type === 'avant' || x.type === 'entre' ? `<select data-db="${i}" aria-label="Heure de fin">${opt(heures.map((h) => [h, hTxt(h)]), x.b)}</select>` : ''}
        ${c.dispos.length > 1 ? `<button type="button" class="icon-btn" data-dx="${i}" title="Retirer cette possibilité" aria-label="Retirer cette possibilité">×</button>` : ''}</div>`).join('');
    const lier = (att2, f) => $$(`[data-${att2}]`, box).forEach((s) => { s.onchange = () => { f(c.dispos[Number(s.getAttribute('data-' + att2))], s.value); dessinerDispos(); relancer(); }; });
    lier('dj', (x, v) => { x.jour = v; });
    lier('dt', (x, v) => { x.type = v; if (v === 'entre' && agMin(x.b) <= agMin(x.a)) { x.a = heures[0]; x.b = agHm(Math.min(g1, agMin(heures[0]) + 240)); } });
    lier('da', (x, v) => { x.a = v; if (x.type === 'entre' && agMin(x.b) <= agMin(v)) x.b = agHm(Math.min(g1, agMin(v) + 120)); });
    lier('db', (x, v) => { x.b = v; if (x.type === 'entre' && agMin(x.a) >= agMin(v)) x.a = agHm(Math.max(g0, agMin(v) - 120)); });
    $$('[data-dx]', box).forEach((b) => b.onclick = () => { c.dispos.splice(Number(b.dataset.dx), 1); dessinerDispos(); relancer(); });
  };
  $('[data-cldplus]', el).onclick = () => { c.dispos.push({ jour: '', type: 'apres', a: '17:00', b: '10:00' }); dessinerDispos(); relancer(); };

  const jourMois = (d) => D.fr(d).slice(0, 5);
  const periode = (l) => (l.length > 1 ? `du ${jourMois(l[0])} au ${jourMois(l[l.length - 1])}` : 'le ' + jourMois(l[0]));
  const carte = (p, i, genre) => {
    const prats = [...new Set(p.l.map((x) => x.prat))], toutes = p.l.flatMap((x) => x.dates).sort();
    const deja = [...new Set(p.l.flatMap((x) => x.deja))].sort();
    const autre = (x, s) => `${jourMois(s.date)} ${s.m !== x.m ? 'à ' + hTxt(agHm(s.m)) : ''}${s.prat !== x.prat ? (s.m !== x.m ? ' ' : '') + 'avec ' + nomCourt(P.get(s.prat)) : ''}`;
    const notes = p.note ? [p.note] : [];
    const feries = [...new Set(p.l.flatMap((x) => x.feries))].sort();
    return `<div class="cr-carte ${genre}" style="--c:${couleurTitulaire(prats[0])}">
      <div class="cr-corps"><div class="cr-kine">${prats.map((t) => esc(agNomPrat(t))).join(' + ')}${notes.map((n) => ` <span class="tag terre">${esc(n)}</span>`).join('')}</div>
        ${[...p.l].sort((a, b) => (c.semaines > 1 ? (a.dow + 6) % 7 - (b.dow + 6) % 7 : 0)).map((x) => `<div class="cr-seance"><b>${esc(capitaliser(c.semaines === 1 ? D.dayShort(x.dates[0]) : JOURS[x.dow]))} à ${esc(hTxt(agHm(x.m)))}</b>${prats.length > 1 ? ` <span class="muted">${esc(agNomPrat(x.prat))}</span>` : ''}${x.partiel ? ` <span class="muted small">${esc(periode(x.dates))}</span>` : ''}${x.raisons.map((r) => ` <span class="tag terre">${esc(r)}</span>`).join('')}${x.manque.length ? ` <span class="muted small">(sauf ${esc(x.manque.slice(0, 4).map(jourMois).join(', '))}${x.manque.length > 4 ? '…' : ''})</span>` : ''}${x.change.length ? `<div class="cr-change">sauf le ${x.change.map((s) => esc(autre(x, s))).join(', le ')}</div>` : ''}</div>`).join('')}
        ${c.semaines > 1 ? `<div class="muted small">${toutes.length} séances, du ${esc(D.fr(toutes[0]))} au ${esc(D.fr(toutes[toutes.length - 1]))}${feries.length ? ` ; rien le ${esc(feries.map(jourMois).join(', '))} (férié)` : ''}${deja.length ? ` ; déjà un rendez-vous le ${esc(deja.map(jourMois).join(', '))}` : ''}</div>` : ''}</div>
      <button type="button" class="btn ${genre === 'exact' ? 'primary' : ''}" data-cr="${genre}|${i}">Choisir</button></div>`;
  };
  const prendre = (slots) => choisir(slots.sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure)));
  // --- Horaires jour par jour : un horaire par jour, chacun choisi séparément
  let choix = new Map(), deplies = new Set(), fixe = false; // choix : n° du jour → créneau ; fixe : garder la même heure les semaines où elle est prise
  const nbLibre = (x) => x.seances.filter((y) => y.m === x.m && y.prat === x.prat).length, nbSem = (x) => nbLibre(x) + x.change.length + x.manque.length;
  const detail = (x) => [...x.change.map((y) => `${jourMois(y.date)} : ${y.m !== x.m ? hTxt(agHm(y.m)) : 'même heure'}${y.prat !== x.prat ? ' avec ' + nomCourt(P.get(y.prat)) : ''}`), ...x.manque.map((d) => `${jourMois(d)} : pas de séance`)];
  const puce = (x, cle) => { const n = nbLibre(x), t = nbSem(x); return `<button type="button" class="chip cr-h ${n < t ? 'partiel' : ''}" data-crh="${cle}" aria-pressed="false" title="${esc(n < t ? `Libre ${n} semaine${n > 1 ? 's' : ''} sur ${t}. ${detail(x).join(' ; ')}` : t > 1 ? 'Libre toutes les semaines' : 'Libre')}">${esc(hTxt(agHm(x.m)))}${n < t ? ` <small>${n}/${t} sem.</small>` : ''}</button>`; };
  const blocJours = (l, g) => l.map((j, a) => `<div class="cr-jour"><div class="cr-jour-t"><b>${esc(capitaliser(c.semaines === 1 ? D.dayShort(j.date) : JOURS[j.dow]))}</b>${c.semaines > 1 ? `<span class="muted small">dès le ${esc(jourMois(j.kines.flatMap((k) => k.tous.map((x) => x.dates[0])).sort()[0]))}</span>` : ''}</div>
      <div class="cr-jour-k">${j.kines.map((k, b) => { const cle = `${g}|${a}|${b}`, ouvert = deplies.has(cle), max = j.kines.length > 2 ? 8 : 24, l2 = ouvert ? k.tous : k.l.slice(0, max), r2 = [...new Set(k.tous.flatMap((x) => x.raisons.filter((y) => !/^pas libre/.test(y))))];
        return `<div class="cr-k"><span class="cr-k-n"><i class="pl-dot" style="--c:${couleurTitulaire(k.prat)}"></i>${esc(nomCourt(P.get(k.prat)))}${g === 'autres' ? (r2.length ? r2 : ['autre kiné']).map((y) => ` <span class="tag terre">${esc(y)}</span>`).join('') : ''}</span><div class="chips">${l2.map((x) => puce(x, `${cle}|${k.tous.indexOf(x)}`)).join('')}${!ouvert && k.tous.length > l2.length ? `<button type="button" class="link-btn small" data-crtous="${cle}">tous les horaires</button>` : ''}</div></div>`; }).join('')}</div></div>`).join('');
  const dessinerJours = (box, res, reste) => {
    const lire = (cle) => { const [g, a, b, n] = cle.split('|'); return res[g][Number(a)].kines[Number(b)].tous[Number(n)]; };
    box.innerHTML = `${res.jours.length ? `<h3>Horaires libres, jour par jour</h3>${blocJours(res.jours, 'jours')}` : '<h3>Aucun créneau ne correspond exactement</h3>'}
      ${res.autres.length ? `<h3>Autres possibilités</h3>${blocJours(res.autres, 'autres')}` : res.jours.length ? '' : '<p class="muted">Rien d’approchant non plus : élargissez les horaires, ajoutez une possibilité ou un kiné, ou changez la date de départ.</p>'}
      <button type="button" class="link-btn" data-crsuiv>${c.semaines === 1 ? 'Voir la semaine suivante' : 'Commencer une semaine plus tard'}</button>
      <div class="cr-choix" hidden></div>`;
    const maj = () => {
      $$('[data-crh]', box).forEach((b) => { const x = lire(b.dataset.crh), on = choix.get(x.i) === x; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      const barre = $('.cr-choix', box), l = [...choix.values()].sort((a, b) => (a.dow + 6) % 7 - (b.dow + 6) % 7), reserve = l.some((x) => nbLibre(x) < nbSem(x)), encore = reste - l.length;
      barre.hidden = !l.length;
      if (!l.length) return;
      barre.innerHTML = `<div class="cr-choix-l">${l.map((x) => `<span class="chip on">${esc(capitaliser(JOURS[x.dow]))} à ${esc(hTxt(agHm(x.m)))} · ${esc(nomCourt(P.get(x.prat)))}<button type="button" data-crx="${x.i}" title="Retirer" aria-label="Retirer">×</button></span>`).join('')}${encore > 0 ? `<span class="muted small">encore ${encore} jour${encore > 1 ? 's' : ''} pour ${c.nb} séances par semaine</span>` : ''}</div>
        <button type="button" class="btn primary" data-crok>Ajouter ${l.length > 1 ? `ces ${l.length} jours` : 'ce jour'}</button>
        ${reserve ? `<div class="cr-choix-s small">${fixe ? '' : l.filter((x) => nbLibre(x) < nbSem(x)).map((x) => `<div>${esc(capitaliser(JOURS[x.dow]))}, semaines où ${esc(hTxt(agHm(x.m)))} est pris : ${esc(detail(x).join(' ; '))}</div>`).join('')}<label class="check"><input type="checkbox" data-crfixe ${fixe ? 'checked' : ''}> <span>Garder la même heure toutes les semaines (conflits signalés, à déplacer ou à forcer)</span></label></div>` : ''}`;
      $$('[data-crx]', barre).forEach((b) => b.onclick = () => { choix.delete(Number(b.dataset.crx)); maj(); });
      if (reserve) $('[data-crfixe]', barre).onchange = (e) => { fixe = e.target.checked; maj(); };
      $('[data-crok]', barre).onclick = () => prendre(l.flatMap((x) => (fixe ? [...new Set([...x.dates, ...x.manque])].map((date) => ({ date, prat: x.prat, heure: agHm(x.m) })) : x.seances.map((y) => ({ date: y.date, prat: y.prat, heure: agHm(y.m) })))));
    };
    $$('[data-crh]', box).forEach((b) => b.onclick = () => { const x = lire(b.dataset.crh); if (choix.get(x.i) === x) choix.delete(x.i); else choix.set(x.i, x); maj(); });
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
    const liste = simple ? crListe(c) : [];
    // Une seule séance : la liste suffit, sauf si elle est presque vide dans les deux semaines à venir
    const limite = D.addDays(c.de, 14), peu = simple && liste.filter((x) => x.d < limite).length < 3;
    choix = new Map(); deplies = new Set(); fixe = false;
    if (!simple) return dessinerJours(box, crJours(c), reste);
    const r = peu ? crChercher(c) : { exact: [], proche: [] };
    const jl = [...new Set(liste.map((x) => x.d))].slice(0, 12);
    const exactHTML = jl.map((d) => `<div class="ag-cl-jour"><b>${esc(capitaliser(D.dayShort(d)))}</b><div class="chips">${liste.filter((x) => x.d === d).map((x) => `<button type="button" class="chip" data-cl="${esc(x.d + '|' + x.t + '|' + x.h)}" style="border-left:4px solid ${couleurTitulaire(x.t)}">${esc(x.h)}${c.prats.length === 1 ? '' : ' · ' + esc(nomCourt(P.get(x.t)))}${x.abs ? ' <span class="muted">(rempl.)</span>' : ''}</button>`).join('')}</div></div>`).join('');
    box.innerHTML = `<h3>${exactHTML ? 'Créneaux libres' : 'Aucun créneau ne correspond exactement'}</h3>${exactHTML}
      ${r.proche.length ? `<h3>Solutions approchantes</h3>${r.proche.map((p, i) => carte(p, i, 'proche')).join('')}` : exactHTML ? '' : '<p class="muted">Rien d’approchant non plus : élargissez les horaires, ajoutez une possibilité ou un kiné, ou changez la date de départ.</p>'}`;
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
  dessinerPrats(); dessinerDispos(); chercher();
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
