// Recherche de créneaux libres : un ou plusieurs kinés, plusieurs disponibilités du patient (jour + horaire),
// nombre de séances par semaine et de semaines. Propose les solutions exactes, puis des solutions approchantes
// (horaire voisin, autre jour, autre kiné, semaines manquantes, début plus tard, séance en moins).
//
// Critères : { patientId, prats: [idKiné] (vide = tous), dispos: [{ jour: '' | 0…6, type: '' | 'avant' | 'apres' | 'entre', a, b }],
//              nb (séances par semaine), semaines, duree, de 'AAAA-MM-JJ', materiels: [id] }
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
  const patientPris = new Set(c.patientId ? agRdvPatient(c.patientId).filter(agActif).map((r) => r.date) : []);
  const groupes = c.materiels.filter((id) => (agMateriel(id) || {}).groupe);
  const jour = (t, date) => {
    const k = t + date;
    if (jours.has(k)) return jours.get(k);
    let j;
    const ferie = D.holidayName(date), abs = ferie ? null : agAbsence(t, date);
    if (ferie) j = { non: 'férié', ferie: true };
    else if (!agOuvert(date)) j = { non: 'cabinet fermé', ferie: true };
    else if (abs && !abs.remplace) j = { non: 'kiné absent' };
    else if (patientPris.has(date)) j = { non: 'patient déjà pris ce jour-là' };
    else j = { plages: agPlages(t, date), abs, rdv: agRdvDuJour(date, t).map((r) => ({ a: agMin(r.heure), b: agMin(r.heure) + (Number(r.duree) || 0), mats: r.materiels || [] })), seances: agSeancesGroupe(t, date) };
    jours.set(k, j);
    return j;
  };
  // '' si le créneau est libre, sinon la raison
  const non = (t, date, m) => {
    const j = jour(t, date), f = m + c.duree;
    if (j.non) return j.non;
    if (date === auj && m < maintenant) return 'passé';
    if (!j.plages.some(([a, b]) => m >= a && f <= b)) return 'hors horaires';
    if (j.rdv.some((r) => r.a < f && m < r.b && !groupes.some((g) => r.mats.includes(g)))) return 'créneau pris';
    // Séances en groupe (piscine…) : réservées à ce matériel, et ce matériel seulement pendant ses séances
    if (j.seances.some((s) => !groupes.includes(s.mat.id) && s.a < f && m < s.b)) return 'séance en groupe';
    if (groupes.some((g) => ((agMateriel(g) || {}).seances || []).length && !j.seances.some((s) => s.mat.id === g && m >= s.a && f <= s.b))) return 'pas de séance en groupe';
    if (c.materiels.length && agConflitsMateriel({ id: '', praticienId: t, date, heure: agHm(m), duree: c.duree, materiels: c.materiels }).length) return 'matériel pris';
    return '';
  };
  // Un créneau collé à un autre rendez-vous (ou au début / à la fin de la plage) évite les trous dans l'agenda
  const colle = (t, date, m) => { const j = jour(t, date), f = m + c.duree; return !j.non && (j.plages.some(([a, b]) => a === m || b === f) || j.rdv.some((r) => r.b === m || r.a === f)); };
  return { rg, jour, non, colle };
}

// Créneaux hebdomadaires d'un kiné à partir d'une date : [{ prat, dow, m, dates, manque, exact, cout, raison }]
function crCases(M, c, prat, debut) {
  const out = [], [g0, g1] = agBornes();
  for (let i = 0; i < 7; i++) {
    const d0 = D.addDays(debut, i), dow = D.parse(d0).getDay();
    if (!M.rg.jours.includes(dow)) continue;
    const dates = Array.from({ length: c.semaines }, (_, w) => (w ? D.addDays(d0, 7 * w) : d0));
    for (let m = g0; m + c.duree <= g1; m += M.rg.pas) {
      const { ecart, autreJour } = crEcart(c.dispos, dow, m, c.duree);
      if (ecart > CR_ECART || (autreJour && ecart)) continue;
      const libres = [], manque = [], feries = [];
      for (const d of dates) {
        const r = M.non(prat, d, m);
        if (!r) libres.push(d); else if (M.jour(prat, d).ferie) feries.push(d); else manque.push(d);
        if (manque.length > c.semaines / 2) break;
      }
      if (!libres.length || manque.length > libres.length || (manque.length && (ecart || autreJour))) continue;
      const raisons = [];
      let cout = 0;
      if (ecart) { cout += 1 + ecart / 20; raisons.push('horaire voisin'); }
      if (autreJour) { cout += 4; raisons.push('autre jour'); }
      if (manque.length) { cout += 2 + 6 * manque.length / c.semaines; raisons.push(`pas libre ${manque.length} semaine${manque.length > 1 ? 's' : ''} sur ${c.semaines}`); }
      out.push({ prat, dow, m, i, dates: libres, manque, feries, exact: !raisons.length, raisons, cout: cout + (M.colle(prat, libres[0], m) ? 0 : 0.3) });
    }
  }
  return out;
}

// Combine des créneaux en semaines de « nb » séances, un seul par jour ; les meilleures d'abord
function crCombiner(cases, nb, plus = 0) {
  const parJour = new Map();
  for (const x of [...cases].sort((a, b) => a.cout - b.cout || a.m - b.m)) {
    const l = parJour.get(x.i) || parJour.set(x.i, []).get(x.i);
    if (l.length < (nb === 1 ? 10 : nb <= 3 ? 4 : 2) && !l.some((y) => y.prat === x.prat && Math.abs(y.m - x.m) < 60)) l.push(x);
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
    for (let j = k; j <= jours.length - (nb - l.length); j++) for (const x of parJour.get(jours[j])) suite(j + 1, [...l, x]);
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
    if (out.some((q) => q.l.length >= p.l.length && p.l.every((x) => q.l.some((y) => y.prat === x.prat && y.dow === x.dow && Math.abs(y.m - x.m) < 60)))) continue;
    n[k] = (n[k] || 0) + 1; out.push(p);
  }
  return out;
}

function crChercher(c, { plus = false } = {}) {
  const M = crMoteur(c), tous = agPraticiens().map((t) => t.id), prats = c.prats.length ? c.prats : tous, autres = tous.filter((t) => !prats.includes(t));
  const max = plus ? 16 : 5, parKine = prats.length === 1 ? max : plus ? 5 : 2;
  const solutions = (cases, ids, nb, cout) => [...ids.flatMap((t) => crCombiner(cases.filter((x) => x.prat === t), nb, cout)),
    ...(nb > 1 && ids.length > 1 ? crCombiner(cases, nb, cout).filter((p) => new Set(p.l.map((x) => x.prat)).size > 1).slice(0, 400) : [])];
  const cases0 = prats.flatMap((t) => crCases(M, c, t, c.de));
  let exact = solutions(cases0.filter((x) => x.exact), prats, c.nb, 0);
  let proche = [];
  // Semaines suivantes : pour une semaine unique, ce sont des réponses normales ; pour une série, un début plus tard
  if (crVarier(exact, max, parKine).length < (c.semaines === 1 ? max : 3)) for (let s = 1; s <= (c.semaines === 1 ? 12 : 4); s++) {
    const l = solutions(prats.flatMap((t) => crCases(M, c, t, D.addDays(c.de, 7 * s))).filter((x) => x.exact), prats, c.nb, c.semaines === 1 ? s : 2 * s);
    if (c.semaines === 1) { exact = exact.concat(l); if (crVarier(exact, max, parKine).length >= max) break; }
    else proche = proche.concat(l.map((p) => ({ ...p, note: `commence ${s === 1 ? 'une semaine' : s + ' semaines'} plus tard` })));
  }
  exact = crVarier(exact, max, parKine);
  if (exact.length < 3 || plus) {
    proche = proche.concat(solutions(cases0, prats, c.nb, 0).filter((p) => !p.exact));
    for (const t of autres) proche = proche.concat(crCombiner(crCases(M, c, t, c.de).filter((x) => x.exact), c.nb, 2.5).map((p) => ({ ...p, note: 'autre kiné' })));
    if (!exact.length) for (let nb = c.nb - 1; nb > 0; nb--) {
      const l = solutions(cases0.filter((x) => x.exact), prats, nb, 4 * (c.nb - nb)).map((p) => ({ ...p, note: `${nb} séance${nb > 1 ? 's' : ''} par semaine au lieu de ${c.nb}` }));
      if (l.length) { proche = proche.concat(l); break; }
    }
    // Toujours rien : n'importe quel kiné, avec un autre jour ou un horaire voisin, au besoin avec moins de séances
    if (!exact.length && !proche.length) {
      const toutes = tous.flatMap((t) => crCases(M, c, t, c.de));
      for (let nb = c.nb; nb > 0 && !proche.length; nb--) proche = solutions(toutes, tous, nb, 0).map((p) => {
        const notes = [...(p.l.some((x) => !prats.includes(x.prat)) ? ['autre kiné'] : []), ...(nb < c.nb ? [`${nb} séance${nb > 1 ? 's' : ''} par semaine au lieu de ${c.nb}`] : [])];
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
// Fenêtre « Trouver un créneau »
// ====================================================================
function ouvrirCreneauLibre(pre = {}) {
  const rg = agReglages(), pr = agPraticiens(), [g0, g1] = agBornes();
  const jours = [1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j));
  const heures = []; for (let m = g0; m <= g1; m += 30) heures.push(agHm(m));
  const c = { patientId: pre.patientId || '', prats: pre.praticienId ? [pre.praticienId] : [], dispos: [{ jour: '', type: '', a: '17:00', b: '10:00' }], nb: 1, semaines: 1, duree: rg.duree, de: D.today(), materiels: [] };
  let plus = false;
  const opt = (l, v) => l.map(([k, t]) => `<option value="${esc(String(k))}" ${String(k) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  const hTxt = (h) => h.replace(/^0/, '').replace(':00', ' h').replace(':', ' h ');
  const m = modal({
    title: 'Trouver un créneau',
    wide: true,
    body: `
      <div class="field"><span>Patient <span class="hint">(facultatif : évite les jours où il a déjà un rendez-vous)</span></span><div id="clPatient"></div></div>
      <div class="field" style="margin-top:12px"><span>Kinés <span class="hint">(un ou plusieurs)</span></span>
        <div class="chips" id="clPrats"><button type="button" class="chip" data-clp="">Tous</button>${pr.map((t) => `<button type="button" class="chip" data-clp="${esc(t.id)}"><i class="pl-dot" style="--c:${couleurTitulaire(t.id)}"></i>${esc(P.display(t))}</button>`).join('')}</div></div>
      <div class="field" style="margin-top:12px"><span>Disponibilités du patient <span class="hint">(l’une ou l’autre ; « avant 10 h » : séance terminée à 10 h)</span></span>
        <div id="clDispos"></div><div><button type="button" class="link-btn" data-cldplus>+ Ajouter une possibilité</button></div></div>
      <div class="cr-ligne">
        <label class="field"><span>Séances par semaine</span><select id="clNb">${opt([1, 2, 3, 4, 5].filter((n) => n <= jours.length).map((n) => [n, n]), 1)}</select></label>
        <label class="field"><span>Pendant</span><select id="clSem">${opt([1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20].map((n) => [n, n === 1 ? 'une seule semaine' : n + ' semaines']), 1)}</select></label>
        <label class="field"><span>Durée</span><select id="clDuree">${opt([...new Set([...AG_DUREES, rg.duree])].sort((a, b) => a - b).map((d) => [d, d + ' min']), rg.duree)}</select></label>
        <label class="field"><span>À partir du</span><input type="date" id="clDe" value="${esc(c.de)}"></label>
      </div>
      ${rg.materiels.length ? `<div class="field" style="margin-top:12px"><span>Avec le matériel</span><div class="ag-jours">${rg.materiels.map((mt) => `<label><input type="checkbox" data-clm="${esc(mt.id)}"> ${esc(mt.nom)}</label>`).join('')}</div></div>` : ''}
      <div id="clRes" class="cr-res" aria-live="polite"></div>`,
    footer: '<button class="btn" data-c>Fermer</button>',
  });
  const el = m.el;
  let att = 0;
  const relancer = () => { plus = false; clearTimeout(att); att = setTimeout(chercher, 60); };

  const dessinerPatient = () => {
    const b = $('#clPatient', el), p = agPatient(c.patientId);
    if (p) {
      b.innerHTML = `<div class="ag-patient-carte"><b>${esc(agNomPatient(p))}</b><button type="button" class="btn sm" data-chg>Changer</button></div>`;
      $('[data-chg]', b).onclick = () => { c.patientId = ''; dessinerPatient(); relancer(); };
    } else {
      b.innerHTML = '<div class="ag-cherche"><input type="search" id="clCherche" placeholder="Nom, prénom ou téléphone du patient" autocomplete="off"><div class="ag-resultats" id="clPatRes" hidden></div></div>';
      bindRecherchePatient($('#clCherche', b), $('#clPatRes', b), (x) => { c.patientId = x.id; dessinerPatient(); relancer(); });
    }
  };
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
  const carte = (p, i, genre) => {
    const prats = [...new Set(p.l.map((x) => x.prat))], toutes = p.l.flatMap((x) => x.dates).sort();
    const notes = p.note ? [p.note] : [];
    const feries = [...new Set(p.l.flatMap((x) => x.feries))].sort();
    return `<div class="cr-carte ${genre}" style="--c:${couleurTitulaire(prats[0])}">
      <div class="cr-corps"><div class="cr-kine">${prats.map((t) => esc(agNomPrat(t))).join(' + ')}${notes.map((n) => ` <span class="tag terre">${esc(n)}</span>`).join('')}</div>
        ${p.l.map((x) => `<div class="cr-seance"><b>${esc(capitaliser(c.semaines === 1 ? D.dayShort(x.dates[0]) : JOURS[x.dow]))} à ${esc(hTxt(agHm(x.m)))}</b>${prats.length > 1 ? ` <span class="muted">${esc(agNomPrat(x.prat))}</span>` : ''}${x.raisons.map((r) => ` <span class="tag terre">${esc(r)}</span>`).join('')}${x.manque.length ? ` <span class="muted small">(sauf ${esc(x.manque.slice(0, 4).map(jourMois).join(', '))}${x.manque.length > 4 ? '…' : ''})</span>` : ''}</div>`).join('')}
        ${c.semaines > 1 ? `<div class="muted small">${toutes.length} séances, du ${esc(D.fr(toutes[0]))} au ${esc(D.fr(toutes[toutes.length - 1]))}${feries.length ? ` ; rien le ${esc(feries.map(jourMois).join(', '))} (férié)` : ''}</div>` : ''}</div>
      <button type="button" class="btn ${genre === 'exact' ? 'primary' : ''}" data-cr="${genre}|${i}">Choisir</button></div>`;
  };
  const prendre = (slots) => {
    const l = slots.sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
    m.close();
    AGV.date = l[0].date;
    if (l.length === 1) return ouvrirRdv({ date: l[0].date, praticienId: l[0].prat, heure: l[0].heure, duree: c.duree, patientId: c.patientId, materiels: [...c.materiels] });
    AGV.onglet = 'agenda';
    AGV.selection = { slots: l, patientId: c.patientId, duree: c.duree, materiels: [...c.materiels] };
    render();
    validerSelection();
  };
  const chercher = () => {
    const box = $('#clRes', el);
    if (!box || !el.isConnected) return;
    const simple = c.nb === 1 && c.semaines === 1;
    const liste = simple ? crListe(c) : [];
    // Une seule séance : la liste suffit, sauf si elle est presque vide dans les deux semaines à venir
    const limite = D.addDays(c.de, 14), peu = simple && liste.filter((x) => x.d < limite).length < 3;
    const r = simple && !peu ? { exact: [], proche: [] } : crChercher(c, { plus });
    const jl = [...new Set(liste.map((x) => x.d))].slice(0, 12);
    const exactHTML = simple
      ? jl.map((d) => `<div class="ag-cl-jour"><b>${esc(capitaliser(D.dayShort(d)))}</b><div class="chips">${liste.filter((x) => x.d === d).map((x) => `<button type="button" class="chip" data-cl="${esc(x.d + '|' + x.t + '|' + x.h)}" style="border-left:4px solid ${couleurTitulaire(x.t)}">${esc(x.h)}${c.prats.length === 1 ? '' : ' · ' + esc(nomCourt(P.get(x.t)))}${x.abs ? ' <span class="muted">(rempl.)</span>' : ''}</button>`).join('')}</div></div>`).join('')
      : r.exact.map((p, i) => carte(p, i, 'exact')).join('');
    box.innerHTML = `<h3>${exactHTML ? (simple ? 'Créneaux libres' : 'Correspond à la demande') : 'Aucun créneau ne correspond exactement'}</h3>${exactHTML}
      ${r.proche.length ? `<h3>Solutions approchantes</h3>${r.proche.map((p, i) => carte(p, i, 'proche')).join('')}` : exactHTML ? '' : '<p class="muted">Rien d’approchant non plus : élargissez les horaires, ajoutez une possibilité ou un kiné, ou changez la date de départ.</p>'}
      ${!simple && !plus && (r.exact.length || r.proche.length) ? '<button type="button" class="link-btn" data-crplus>Voir plus de propositions</button>' : ''}`;
    $$('[data-cl]', box).forEach((b) => b.onclick = () => { const [date, prat, heure] = b.dataset.cl.split('|'); prendre([{ date, prat, heure }]); });
    $$('[data-cr]', box).forEach((b) => b.onclick = () => { const [g, i] = b.dataset.cr.split('|'); prendre(r[g][Number(i)].l.flatMap((x) => x.dates.map((date) => ({ date, prat: x.prat, heure: agHm(x.m) })))); });
    const v = $('[data-crplus]', box);
    if (v) v.onclick = () => { plus = true; chercher(); };
  };
  $('#clNb', el).onchange = (e) => { c.nb = Number(e.target.value); relancer(); };
  $('#clSem', el).onchange = (e) => { c.semaines = Number(e.target.value); relancer(); };
  $('#clDuree', el).onchange = (e) => { c.duree = Number(e.target.value); relancer(); };
  $('#clDe', el).onchange = (e) => { c.de = e.target.value && e.target.value > D.today() ? e.target.value : D.today(); relancer(); };
  $$('[data-clm]', el).forEach((x) => x.onchange = () => { c.materiels = $$('[data-clm]', el).filter((y) => y.checked).map((y) => y.dataset.clm); relancer(); });
  $('[data-c]', el).onclick = () => m.close();
  dessinerPatient(); dessinerPrats(); dessinerDispos(); chercher();
}
