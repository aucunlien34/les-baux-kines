// Les Baux Kinés — heures de travail d'un kiné : un jour (« Modifier la journée… », clic droit en tête de colonne) ou un créneau
// (« Modifier les heures de travail… », clic droit sur le planning)
// • Ce jour seulement : settings.agenda.journees [{ id, prat, date, plages, multi }] remplace, ce jour-là, les heures de chaque semaine.
//   Chaque semaine : settings.agenda.horaires et multiples. Le matériel n'est jamais touché ici (ouvrirAjoutCreneau, agenda.js).
// • Rendez-vous déjà pris hors des nouvelles heures : gardés et montrés, jamais effacés.
'use strict';

const htTrier = (l) => agUnir(l.map(([a, b]) => [agMin(a), agMin(b)]).filter(([a, b]) => b > a)).map(([a, b]) => [agHm(a), agHm(b)]);
const htMulti = (l) => l.map((x) => ({ a: x.a, b: x.b, places: Number(x.places) || 2 })).filter((x) => agMin(x.b) > agMin(x.a)).sort((x, y) => agMin(x.a) - agMin(y.a));

// Heures d'un jour : { plages: [['08:00','12:00']…], multi: [{ a, b, places }] }
function htLire(prat, date, hebdo) {
  const dow = D.parse(date).getDay(), rg = agReglages(), semaine = (rg.multiples || []).filter((x) => x.prat === prat && x.jour === dow);
  if (hebdo) return { plages: htTrier(agPlagesSemaine(prat, dow)), multi: htMulti(semaine) };
  const jo = agJournee(prat, date);
  return { plages: agPlages(prat, date).sort((x, y) => x[0] - y[0]).map(([a, b]) => [agHm(a), agHm(b)]), multi: htMulti(jo ? jo.multi || [] : [...agCreneaux(prat, date).filter((x) => !x.mat && x.places > 1), ...semaine]) };
}
// Réglages de l'agenda (copie) avec ces heures
function htAvec(base, prat, date, hebdo, plages, multi) {
  const dow = D.parse(date).getDay(), vieux = D.addMonths(D.today(), -12), p = htTrier(plages), m = htMulti(multi);
  const out = { ...base, creneaux: (base.creneaux || []).filter((x) => !(x.prat === prat && x.date === date && !x.mat && !x.remplace)), journees: (base.journees || []).filter((x) => x.date >= vieux && !(x.prat === prat && x.date === date)) };
  if (hebdo) {
    out.horaires = { ...(base.horaires || {}), [prat]: { ...agHorairesDe(base, prat), [dow]: p } };
    out.multiples = [...(base.multiples || []).filter((x) => !(x.prat === prat && x.jour === dow)), ...m.map((x) => ({ id: 'mu' + uid(), prat, jour: dow, ...x }))];
    return out;
  }
  // Mêmes heures que d'habitude : rien de particulier à garder pour ce jour
  const sem = htLire(prat, date, true);
  if (JSON.stringify([sem.plages, sem.multi]) !== JSON.stringify([p, m])) out.journees.push({ id: `jo-${prat}-${date}`, prat, date, plages: p, multi: m });
  return out;
}

// ---------------- Rendez-vous hors des heures ----------------
const htConcernes = (prat, date, hebdo) => (hebdo ? AG.rdv.filter((r) => r.praticienId === prat && r.date >= D.today() && D.parse(r.date).getDay() === D.parse(date).getDay()) : agRdvDuJour(date, prat)).filter((r) => agActif(r) && r.type !== 'perso' && r.patientId);
const htDedans = (r) => { const a = agMin(r.heure); return agDansPlages(r.praticienId, r.date, a, a + (Number(r.duree) || 0)); };
const htHors = (prat, date) => htConcernes(prat, date, false).filter((r) => !htDedans(r)).sort((x, y) => x.heure.localeCompare(y.heure));
function ouvrirHorsHeures(ids) {
  const lire = () => ids.map((id) => AG.rdv.find((r) => r.id === id)).filter((r) => r && agActif(r) && !htDedans(r)).sort((x, y) => (x.date + x.heure).localeCompare(y.date + y.heure));
  if (!lire().length) return;
  const m = modal({ title: 'Rendez-vous hors des heures de travail', body: '<div id="htHors"></div>', footer: '<button class="btn" data-tout hidden>Tout annuler…</button><span style="flex:1"></span><button class="btn primary" data-c>Les garder</button>' }), el = m.el;
  const dessiner = () => {
    const l = lire(), max = 60;
    if (!l.length) return m.close();
    $('#htHors', el).innerHTML = `<div class="ht-hors">${l.slice(0, max).map((r) => `<div class="ht-h"><b>${esc(capitaliser(D.dayShort(r.date)))} ${esc(r.heure)}</b><span>${esc(agLibelleRdv(r))}</span><button type="button" class="btn sm" data-hd="${esc(r.id)}">Déplacer</button><button type="button" class="btn sm" data-ha="${esc(r.id)}">Annuler…</button></div>`).join('')}</div>${l.length > max ? `<p class="muted small">… et ${l.length - max} autres.</p>` : ''}`;
    // Tous le même jour, à la suite : la fenêtre des annulations les prend ensemble, messages compris
    const a = l[0], fin = agHm(Math.max(...l.map((r) => agMin(r.heure) + (Number(r.duree) || 0)))), suite = l.every((r) => r.date === a.date) && a.date >= D.today() && htConcernes(a.praticienId, a.date, false).filter((r) => r.heure >= a.heure && r.heure < fin).length === l.length;
    $('[data-tout]', el).hidden = l.length < 2 || !suite;
    $('[data-tout]', el).onclick = () => { m.close(); ouvrirAbsenceImprevue({ praticienId: a.praticienId, date: a.date, au: a.date, hd: a.heure, hf: fin, mode: 'periode' }); };
    $$('[data-hd]', el).forEach((b) => b.onclick = () => { const r = l.find((x) => x.id === b.dataset.hd); m.close(); agDeplacerSurPlanning(r); });
    $$('[data-ha]', el).forEach((b) => b.onclick = async () => { if (await annulerRdv(l.find((x) => x.id === b.dataset.ha)) && el.isConnected) dessiner(); });
  };
  $('[data-c]', el).onclick = () => m.close();
  dessiner();
}

// ---------------- Enregistrer ----------------
async function htEnregistrer(prat, date, hebdo, plages, multi) {
  const dedans = htConcernes(prat, date, hebdo).filter(htDedans), avant = S.data.settings.agenda;
  await agEnregistrerCreneaux(htAvec({ ...(avant || {}) }, prat, date, hebdo, plages, multi));
  const apres = S.data.settings.agenda, sortis = dedans.filter((r) => !htDedans(r)), l = htLire(prat, date, hebdo).plages;
  toast(`${agNomPrat(prat)}, ${hebdo ? 'tous les ' + JOURS[D.parse(date).getDay()] + 's' : D.dayShort(date)} : ${l.length ? agTextePlages(l) : 'ne travaille pas'}.`, 'ok', [['Annuler', async () => {
    if (S.data.settings.agenda !== apres) return toast('Modifié entre-temps : laissé tel quel.', 'alerte');
    await agEnregistrerCreneaux(avant);
  }]]);
  if (sortis.length) ouvrirHorsHeures(sortis.map((r) => r.id));
}

// ---------------- Fenêtre ----------------
// heure : minute cliquée ou « HH:MM » → un seul créneau ; sans heure → toute la journée. semaine : chaque semaine d'office (planning Chroniques)
function ouvrirHeures({ prat, date, heure = '', semaine = false }) {
  const rg = agReglages(), dow = D.parse(date).getDay(), seul = !!heure, m0 = seul ? agMin(heure) : 0;
  let hebdo = semaine, touche = false, l = [], multi = [], ici = null; // ici : créneau montré quand on n'en règle qu'un
  const charger = () => {
    const h = htLire(prat, date, hebdo);
    l = h.plages.map(([a, b]) => ({ a, b })); multi = h.multi.map((x) => ({ ...x }));
    ici = seul ? l.find((x) => agMin(x.a) <= m0 && m0 < agMin(x.b)) || null : null;
    if (seul && !ici) { // hors des heures : un créneau de plus, d'une heure au plus
      const suivant = l.map((x) => agMin(x.a)).filter((a) => a > m0)[0];
      l.push(ici = { a: agHm(m0), b: agHm(Math.min(m0 + 60, suivant || 1440)), neuf: true });
    }
  };
  charger();
  const neuf = seul && ici.neuf;
  const m = modal({
    title: !seul ? 'Modifier la journée' : neuf ? 'Ouvrir des heures de travail' : 'Modifier les heures de travail', saisie: true,
    body: `<p style="margin-top:0"><b>${esc(agNomPrat(prat))}</b>, ${esc(semaine ? 'tous les ' + JOURS[dow] + 's' : D.long(date))}</p>
      <section class="bloc"><div class="bloc-t">${ico('calendar', 16)}Heures de travail</div><div id="htL"></div></section>
      <section class="bloc"><div class="bloc-t">${ico('people', 16)}Plusieurs patients en même temps</div><div id="htM"></div></section>
      <div class="row" style="margin-top:12px;align-items:end;gap:12px" ${semaine ? 'hidden' : ''}><label class="field"><span>Répétition</span><select id="htRep"><option value="">Ce jour seulement</option><option value="1">Tous les ${JOURS[dow]}s</option></select></label>
        ${agJournee(prat, date) ? '<button type="button" class="btn" data-habituel>Revenir aux heures habituelles</button>' : ''}</div>
      <div id="htAvis"></div>
      ${agOuvert(date) ? '' : '<div class="notice warn" style="margin-top:12px">Le cabinet est fermé ce jour-là.</div>'}`,
    footer: `${neuf ? '' : `<button class="btn danger" data-fermer>${seul ? 'Fermer ce créneau' : 'Fermer la journée'}</button>`}<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Enregistrer</button>`,
  }), el = m.el;
  const heures = () => { const s = new Set([...l, ...multi].flatMap((x) => [x.a, x.b])); for (let t = 360; t <= 1320; t += rg.pas) s.add(agHm(t)); return [...s].sort(); };
  const choix = (attr, v, nom) => agPasHeure(`<select ${attr} aria-label="${nom}">${heures().map((h) => `<option ${h === v ? 'selected' : ''}>${h}</option>`).join('')}</select>`);
  const vus = () => (seul ? l.filter((x) => x === ici) : l), multiVus = () => (seul ? multi.filter((x) => x.vu || (agMin(x.a) < agMin(ici.b) && agMin(ici.a) < agMin(x.b))) : multi);
  const avis = () => {
    const p = htTrier(l.map((x) => [x.a, x.b])).map(([a, b]) => [agMin(a), agMin(b)]), n = htConcernes(prat, date, hebdo).filter((r) => { const a = agMin(r.heure), b = a + (Number(r.duree) || 0); return htDedans(r) && !p.some(([x, y]) => a >= x && b <= y); }).length;
    $('#htAvis', el).innerHTML = n ? `<div class="notice warn" style="margin-top:12px"><b>${n} rendez-vous</b> hors de ces heures : ${n > 1 ? 'ils restent' : 'il reste'} sur le planning, à déplacer ou à annuler ensuite.</div>` : '';
  };
  const dessiner = () => {
    const croix = (attr, titre) => `<button type="button" class="icon-btn" ${attr} title="${titre}" aria-label="${titre}">×</button>`;
    $('#htL', el).innerHTML = `${vus().map((x) => { const i = l.indexOf(x); return `<div class="ht-l">${choix(`data-hta="${i}"`, x.a, 'De')}<span>à</span>${choix(`data-htb="${i}"`, x.b, 'À')}${seul ? '' : croix(`data-htx="${i}"`, 'Fermer ce créneau')}</div>`; }).join('') || '<p class="muted" style="margin:4px 0">Ne travaille pas</p>'}${seul ? '' : `<button type="button" class="link-btn" data-htplus>+ Ajouter un créneau</button>`}`;
    $('#htM', el).innerHTML = `${multiVus().map((x) => { const i = multi.indexOf(x); return `<div class="ht-l">${choix(`data-hma="${i}"`, x.a, 'De')}<span>à</span>${choix(`data-hmb="${i}"`, x.b, 'À')}<select data-hmn="${i}" aria-label="Patients en même temps">${Array.from({ length: Math.max(AG_PLACES_MAX, x.places) - 1 }, (_, k) => k + 2).map((k) => `<option value="${k}" ${k === x.places ? 'selected' : ''}>${k} patients</option>`).join('')}</select>${croix(`data-hmx="${i}"`, 'Un seul patient à la fois')}</div>`; }).join('')}<button type="button" class="link-btn" data-hmplus>+ Ajouter</button>`;
    const change = (sel, liste, k, f = (v) => v) => $$(`[data-${sel}]`, el).forEach((s) => s.onchange = () => { liste[Number(s.getAttribute('data-' + sel))][k] = f(s.value); touche = true; avis(); });
    change('hta', l, 'a'); change('htb', l, 'b'); change('hma', multi, 'a'); change('hmb', multi, 'b'); change('hmn', multi, 'places', Number);
    const faire = (sel, f) => $$(`[data-${sel}]`, el).forEach((b) => b.onclick = () => { f(Number(b.getAttribute('data-' + sel))); touche = true; dessiner(); });
    faire('htx', (i) => l.splice(i, 1)); faire('hmx', (i) => multi.splice(i, 1));
    faire('htplus', () => { const f = l.length ? Math.max(...l.map((x) => agMin(x.b))) : 420, a = Math.min(f + 60, 1320); l.push({ a: agHm(a), b: agHm(Math.min(a + 120, 1425)) }); });
    faire('hmplus', () => { const x = seul ? ici : l[0] || { a: '08:00', b: '12:00' }; multi.push({ a: x.a, b: x.b, places: 2, vu: true }); });
    avis();
  };
  dessiner();
  const garder = async (plages) => {
    m.close();
    await htEnregistrer(prat, date, hebdo, plages.map((x) => [x.a, x.b]), multi.filter((x) => plages.some((y) => agMin(x.a) < agMin(y.b) && agMin(y.a) < agMin(x.b))));
  };
  $('#htRep', el).onchange = (e) => { hebdo = !!e.target.value; if (!touche) charger(); dessiner(); };
  $('[data-c]', el).onclick = () => m.close();
  if ($('[data-habituel]', el)) $('[data-habituel]', el).onclick = () => { const h = htLire(prat, date, true); hebdo = false; multi = h.multi; garder(h.plages.map(([a, b]) => ({ a, b }))); };
  if (!neuf) $('[data-fermer]', el).onclick = async () => {
    if (hebdo && !await ask({ title: seul ? 'Fermer ce créneau ?' : 'Fermer la journée ?', message: `<b>Tous les ${JOURS[dow]}s</b>, pour ${esc(agNomPrat(prat))}.`, ok: 'Fermer' })) return;
    garder(seul ? l.filter((x) => x !== ici) : []);
  };
  $('[data-ok]', el).onclick = () => {
    if ([...vus(), ...multiVus()].some((x) => agMin(x.b) <= agMin(x.a))) return toast('L’heure de fin doit être après l’heure de début.', 'err');
    garder(l);
  };
}
