// Patients chroniques : rendez-vous qui se reportent chaque semaine, sans fin, jusqu'à ce qu'on les arrête.
//
// AG.chroniques (agenda.json, synchronisé) contient :
//   créneaux : { id, patientId, praticienId, jour (0 = dimanche … 6), heure, duree, materiels[], motif, note, domicile,
//                debut 'AAAA-MM-JJ', fin ('' = sans fin, sinon dernier jour), creePar, maj }
//   avancement : { id 'cg' + id du créneau, gen: id du créneau, jusqua: dernier jour déjà reporté, sautes: { date: raison }, maj }
//     (à part du créneau : un PC resté longtemps éteint prolonge les reports sans effacer un arrêt décidé ailleurs)
// Les rendez-vous reportés sont des rendez-vous ordinaires de AG.rdv, avec chroniqueId et chDate (date d'origine) :
// les déplacer, annuler ou supprimer un par un ne touche pas aux autres semaines.
'use strict';

const CH_SEMAINES = 26; // rendez-vous créés d'avance (prolongés tout seuls chaque semaine)
const CH_FERIE = 'jour férié';

const chListe = () => AG.chroniques.filter((c) => c.patientId);
const chTrouver = (id) => (id ? AG.chroniques.find((c) => c.id === id && c.patientId) || null : null);
const chJusque = (id) => { const c = chTrouver(id); return c && c.fin ? 'jusqu’au ' + D.fr(c.fin) : 'sans fin'; };
const chEnCours = (c) => !c.fin || c.fin >= D.today();
const chDuPatient = (pId) => chListe().filter((c) => c.patientId === pId && chEnCours(c)).sort((a, b) => (a.jour + 6) % 7 - (b.jour + 6) % 7 || a.heure.localeCompare(b.heure));
const chGen = (id) => AG.chroniques.find((c) => c.gen === id) || null;
const chLundi = (iso) => D.addDays(iso, -((D.parse(iso).getDay() + 6) % 7));
// Premier « jour de la semaine » à partir d'une date
const chProchainJour = (jour, de) => D.addDays(de, (jour - D.parse(de).getDay() + 7) % 7);
const chMaintenant = () => { const n = new Date(); return agHm(n.getHours() * 60 + n.getMinutes()); };
const chTexte = (c) => `chaque ${JOURS[c.jour]} à ${c.heure} avec ${agNomPrat(c.praticienId)}`;
const chRdv = (c, date) => ({ id: `rvch-${c.id}-${date}`, praticienId: c.praticienId, patientId: c.patientId, type: '', libelle: '', date, heure: c.heure, duree: c.duree,
  materiels: [...(c.materiels || [])], motif: c.motif || '', note: c.note || '', domicile: !!c.domicile, statut: '', chroniqueId: c.id, chDate: date });

// Pourquoi ce rendez-vous ne peut pas être reporté à cette date ('' = possible)
function chRaison(c, date, forcer = false) {
  const x = chRdv(c, date), f = D.holidayName(date);
  if (f) return CH_FERIE + ' (' + f + ')';
  if (!agOuvert(date)) return 'cabinet fermé';
  const ab = agAbsence(c.praticienId, date);
  if (ab && !ab.remplace) return ab.texte.toLowerCase();
  if (forcer) return '';
  const conf = agConflits(x);
  if (conf.length) return 'créneau pris par ' + conf.map((y) => agLibelleRdv(y)).join(', ');
  const cm = agConflitsMateriel(x);
  if (cm.length) return cm.map((y) => (y.groupe ? y.nom + ' complet' : y.nom + ' déjà utilisé')).join(', ');
  const mj = agMemeJour(c.patientId, date, x.id).filter((y) => !y.chroniqueId);
  return mj.length ? 'a déjà un rendez-vous ce jour-là (' + mj.map((y) => y.heure).join(', ') + ')' : '';
}
// Rendez-vous déjà pris au même horaire pour ce patient : il devient l'un des rendez-vous reportés
const chExistant = (c, date) => (AGX.jour.get(date) || []).find((r) => agActif(r) && r.patientId === c.patientId && r.praticienId === c.praticienId && r.heure === c.heure && (!r.chroniqueId || r.chroniqueId === c.id));

// Reporte un créneau jusqu'à l'horizon (semaines déjà traitées : jamais refaites, même si le rendez-vous a été supprimé)
function chReporter(c, forcer = false) {
  if (!P.get(c.praticienId) || !agPatient(c.patientId)) return 0;
  const now = agNow(), horizon = D.addDays(D.today(), 7 * CH_SEMAINES);
  let g = chGen(c.id), n = 0;
  let de = g && g.jusqua ? D.addDays(g.jusqua, 1) : c.debut;
  if (de < c.debut) de = c.debut;
  if (de < D.today()) de = D.today();
  const a = c.fin && c.fin < horizon ? c.fin : horizon;
  if (g && g.jusqua >= a) return 0;
  if (!g) { g = { id: 'cg' + c.id, gen: c.id, jusqua: '', sautes: {}, maj: now }; AG.chroniques.push(g); }
  const faits = new Set(AG.rdv.filter((r) => r.chroniqueId === c.id && r.chDate).map((r) => r.chDate)); // semaines déjà reportées, même déplacées
  for (let d = chProchainJour(c.jour, de); d <= a; d = D.addDays(d, 7)) {
    if (faits.has(d)) continue;
    const deja = chExistant(c, d);
    if (deja) { if (!deja.chroniqueId) { deja.chroniqueId = c.id; deja.chDate = d; deja.maj = now; n++; } continue; }
    const raison = chRaison(c, d, forcer);
    if (raison) { g.sautes = { ...g.sautes, [d]: raison }; continue; }
    const r = { ...chRdv(c, d), creePar: 'Report automatique', creeLe: now, maj: now };
    delete AG.supprimes[r.id]; // retiré puis remis (fin repoussée)
    AG.rdv.push(r);
    if (!AGX.jour.has(d)) AGX.jour.set(d, []);
    AGX.jour.get(d).push(r);
    AGX.parPatient = null;
    n++;
  }
  g.jusqua = a; g.maj = now;
  return n;
}
// Rendez-vous reportés après l'arrêt de leur créneau (arrêt décidé sur un autre PC) : retirés
function chNettoyer() {
  const now = agNow(), par = new Map(chListe().map((c) => [c.id, c])), retirer = new Set();
  for (const r of AG.rdv) {
    if (!r.chroniqueId || r.statut || r.date < D.today()) continue;
    const c = par.get(r.chroniqueId);
    if (c ? c.fin && (r.chDate || r.date) > c.fin : AG.supprimes[r.chroniqueId]) retirer.add(r.id);
  }
  chRetirer(retirer, now);
  return retirer.size;
}
function chRetirer(ids, now = agNow()) {
  if (!ids.size) return;
  AG.rdv = AG.rdv.filter((r) => !ids.has(r.id));
  ids.forEach((id) => { AG.supprimes[id] = now; });
  agIndex();
}
// Au démarrage puis toutes les 6 heures : prolonge les reports quand il manque au moins une semaine
async function chProlonger() {
  if (!AG) return 0;
  let n = chNettoyer();
  // Toutes ses chroniques sont arrivées à leur fin : le patient n'est plus chronique
  { const siennes = new Map(); for (const c of chListe()) siennes.set(c.patientId, (siennes.get(c.patientId) || false) || chEnCours(c)); for (const p of AG.patients) if (p.chronique && siennes.get(p.id) === false) { p.chronique = false; p.maj = agNow(); n++; } }
  const seuil = D.addDays(D.today(), 7 * CH_SEMAINES - 6);
  for (const c of chListe()) {
    const g = chGen(c.id);
    if (!chEnCours(c) || (g && (g.jusqua >= seuil || (c.fin && g.jusqua >= c.fin)))) continue;
    n += chReporter(c) + 1;
  }
  if (n) { await agEnregistrer({ auto: true }); if (S.view === 'agenda' && !$('.overlay:not([hidden])')) { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); } }
  return n;
}
// Séances de piscine (matériel en groupe) d'une heure prises avant la 2.2.0 : une demi-heure, comme les autres. Une seule fois.
async function chPiscine30() {
  const a = S.data.settings.agenda;
  if (!a || a.piscine30) return 0;
  const groupes = new Set((a.materiels || []).filter((m) => m.groupe).map((m) => m.id));
  if (!groupes.size) return 0;
  const l = AG.rdv.filter((r) => r.type !== 'perso' && Number(r.duree) === 60 && (r.materiels || []).some((id) => groupes.has(id)));
  l.forEach((r) => { r.duree = 30; r.maj = agNow(); });
  S.data.settings.agenda = { ...a, piscine30: true };
  if (l.length) await agEnregistrer({ auto: true });
  await persist();
  if (l.length) toast(`${l.length} rendez-vous de piscine d’une heure passés à 30 minutes.`, 'ok');
  return l.length;
}
async function chDemarrer() {
  await chPiscine30().catch(() => {});
  // Après les premiers échanges avec les autres PC (un arrêt décidé ailleurs est alors connu)
  setTimeout(() => chProlonger().catch(() => {}), 20000);
  setInterval(() => chProlonger().catch(() => {}), 6 * 3600000);
}

// ---------------- Actions : créer, modifier, arrêter (toutes annulables) ----------------
// Annulation : garde les créneaux et rendez-vous d'avant, et remet tout en place
function chAvant() { return { ch: JSON.parse(JSON.stringify(AG.chroniques)), rdv: new Map(AG.rdv.filter((r) => r.date >= D.today()).map((r) => [r.id, JSON.stringify(r)])), pat: new Map(AG.patients.map((p) => [p.id, !!p.chronique])) }; }
async function chRestaurer(av, patientId) {
  const now = agNow(), avantIds = new Set(av.ch.map((c) => c.id));
  for (const c of AG.chroniques) if (!avantIds.has(c.id)) AG.supprimes[c.id] = now;
  const mien = (c) => c.patientId === patientId || (c.gen && (av.ch.find((x) => x.id === c.gen) || {}).patientId === patientId);
  const autres = AG.chroniques.filter((c) => avantIds.has(c.id) && !mien(c));
  const siens = av.ch.filter(mien).map((c) => ({ ...c, maj: now }));
  siens.forEach((c) => { delete AG.supprimes[c.id]; });
  AG.chroniques = [...autres, ...siens];
  const garde = AG.rdv.filter((r) => r.patientId !== patientId || r.date < D.today());
  for (const r of AG.rdv) if (r.patientId === patientId && r.date >= D.today() && !av.rdv.has(r.id)) AG.supprimes[r.id] = now;
  for (const [id, s] of av.rdv) { const r = JSON.parse(s); if (r.patientId === patientId) { garde.push({ ...r, maj: now }); delete AG.supprimes[id]; } }
  AG.rdv = garde;
  const p = agPatient(patientId);
  if (p && av.pat.has(p.id)) { p.chronique = av.pat.get(p.id); p.maj = now; }
  await agEnregistrer();
  chRendre();
  fenVerifier();
  toast('Annulé : tout est remis comme avant.', 'ok');
}
function chRendre() { if (S.view === 'agenda') { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); } }

// Crée un créneau chaque semaine ; renvoie { c, n: rendez-vous reportés, sautes }
function chCreer(champs, forcer = false) {
  const now = agNow();
  const c = { id: 'ch' + uid(), fin: '', creePar: agMoiNom(), ...champs, materiels: [...(champs.materiels || [])], maj: now };
  AG.chroniques.push(c);
  const p = agPatient(c.patientId);
  if (p && !p.chronique) { p.chronique = true; p.maj = now; }
  const n = chReporter(c, forcer);
  return { c, n, sautes: (chGen(c.id) || {}).sautes || {} };
}
// Créneau de chaque semaine à partir d'un rendez-vous existant (qui en devient le premier)
const chDepuisRdv = (r) => ({ patientId: r.patientId, praticienId: r.praticienId, jour: D.parse(r.date).getDay(), heure: r.heure, duree: Number(r.duree) || agReglages().duree, materiels: [...(r.materiels || [])], motif: r.motif || '', note: r.note || '', domicile: !!r.domicile, debut: r.date });
// Rendez-vous déjà reportés (non pointés) d'un créneau à partir d'un jour
const chFuturs = (c, de) => AG.rdv.filter((r) => r.chroniqueId === c.id && !r.statut && r.date >= D.today() && (r.chDate || r.date) >= de);
// Premier jour remplacé quand un créneau change à partir de « debut » : toute la semaine du changement, jamais le passé
function chCoupe(c, debut) {
  let coupe = chLundi(debut);
  if (coupe <= D.today()) coupe = AG.rdv.some((r) => r.chroniqueId === c.id && r.date === D.today() && (r.statut || r.heure <= chMaintenant())) ? D.addDays(D.today(), 1) : D.today();
  return coupe;
}
// L'horaire change-t-il ? (sinon : note, motif, matériel ou fin, sans refaire les rendez-vous)
const chChange = (c, x) => !!c && (['praticienId', 'jour', 'heure'].some((k) => c[k] !== x[k]) || Number(c.duree) !== Number(x.duree) || (c.debut > D.today() && c.debut !== x.debut));
// Enregistre les réglages d'une chronique, en ne refaisant ses rendez-vous que si l'horaire change
function chAppliquer(c, x, forcer = false, tout = false) {
  const avant = chNbRetires([c], x.fin);
  if (chChange(c, x) || forcer) return { ...chModifier(c, x, forcer, tout), retires: avant };
  const now = agNow(), k = { motif: x.motif, note: x.note, materiels: [...x.materiels], domicile: x.domicile };
  if (Object.keys(k).some((y) => JSON.stringify(c[y] || (y === 'materiels' ? [] : y === 'domicile' ? false : '')) !== JSON.stringify(k[y]))) {
    Object.assign(c, k, { maj: now });
    for (const r of chFuturs(c, D.today())) Object.assign(r, k, { materiels: [...x.materiels], maj: now });
  }
  return chFinir(c, x.fin);
}
// Change le dernier jour d'une chronique ('' : sans fin) : retire les rendez-vous d'après, ou reprend les reports
function chFinir(c, fin) {
  if ((c.fin || '') === (fin || '')) return { n: 0, retires: 0, sautes: {} };
  if (fin && (!c.fin || fin < c.fin)) return { n: 0, retires: chArreter(c, fin), sautes: {} };
  c.fin = fin || ''; c.maj = agNow();
  return { n: chReporter(c), retires: 0, sautes: (chGen(c.id) || {}).sautes || {} };
}
// Change un créneau à partir d'une date : l'ancien s'arrête la semaine d'avant, le nouveau prend la suite
// tout : la chronique entière est réglée à nouveau (pas encore commencée : ses premiers rendez-vous aussi)
const chCoupeDe = (c, debut, tout) => chCoupe(c, tout && c.debut > D.today() && c.debut < debut ? c.debut : debut);
function chModifier(c, champs, forcer = false, tout = false) {
  const now = agNow(), coupe = chCoupeDe(c, champs.debut, tout), fin = 'fin' in champs ? champs.fin : c.fin && c.fin >= champs.debut ? c.fin : '';
  chRetirer(new Set(chFuturs(c, coupe).map((r) => r.id)), now);
  c.fin = D.addDays(coupe, -1); c.maj = now;
  if (c.fin < c.debut) chOublier(c, now);
  const r = chCreer({ ...champs, fin }, forcer);
  agIndex();
  return r;
}
function chOublier(c, now = agNow()) {
  const ids = [c.id, 'cg' + c.id];
  AG.chroniques = AG.chroniques.filter((x) => !ids.includes(x.id));
  ids.forEach((id) => { AG.supprimes[id] = now; });
}
// Arrête un créneau après un jour (rendez-vous gardé : garderId) ; renvoie le nombre de rendez-vous retirés
function chArreter(c, fin, garderId = '') {
  const now = agNow();
  const l = AG.rdv.filter((r) => r.chroniqueId === c.id && !r.statut && r.id !== garderId && r.date >= D.today() && (r.date > fin || (r.chDate || r.date) > fin));
  chRetirer(new Set(l.map((r) => r.id)), now);
  if (fin < c.debut) chOublier(c, now);
  else {
    c.fin = fin; c.maj = now;
    // Une fin repoussée plus tard reprendra les reports à partir d'ici
    const g = chGen(c.id);
    if (g && g.jusqua > fin) { g.jusqua = fin; g.sautes = Object.fromEntries(Object.entries(g.sautes || {}).filter(([d]) => d <= fin)); g.maj = now; }
  }
  return l.length;
}

// Fenêtre « Arrêter le report » : après un rendez-vous précis (r), ou après une date choisie
function chOuvrirArret(c, r = null, apres = null) {
  const p = agPatient(c.patientId), autres = chDuPatient(c.patientId).filter((x) => x.id !== c.id);
  const dates = AG.rdv.filter((x) => x.chroniqueId === c.id && agActif(x) && x.date >= D.today()).sort((a, b) => a.date.localeCompare(b.date));
  const m = modal({
    title: 'Arrêter le report chaque semaine', boite: true,
    body: `<p style="margin-top:0">${agNomLien(p)}, ${esc(chTexte(c))}</p>
      ${r ? `<p>Dernier rendez-vous : <b>${esc(D.long(r.date))} à ${esc(r.heure)}</b>. Les suivants sont retirés de l’agenda.</p>`
        : `<label class="field"><span>Dernier rendez-vous</span><select id="chFin"><option value="">aucun : arrêter dès maintenant</option>${dates.map((x) => `<option value="${esc(x.id)}">${esc(capitaliser(D.long(x.date)))} à ${esc(x.heure)}</option>`).join('')}</select></label>`}
      ${autres.length ? `<div class="ag-ch-choix" style="margin-top:12px"><label class="check"><input type="radio" name="chQuoi" value="tous" checked> <span><b>Tous ses rendez-vous de chaque semaine</b> (déménagement, fin des soins)<br><span class="muted small">aussi : ${esc(autres.map((x) => `${JOURS[x.jour]} ${x.heure}`).join(', '))}</span></span></label>
        <label class="check"><input type="radio" name="chQuoi" value="un"> <span>Seulement celui du ${esc(JOURS[c.jour])} à ${esc(c.heure)}</span></label></div>` : ''}
      <p class="hint">Les rendez-vous ponctuels pris en dehors du report ne sont pas touchés.</p>`,
    footer: '<span style="flex:1"></span><button class="btn" data-c>Revenir</button><button class="btn primary" data-ok>Arrêter le report</button>',
  });
  $('[data-c]', m.el).onclick = () => m.close();
  $('[data-ok]', m.el).onclick = async () => {
    const der = r || dates.find((x) => x.id === $('#chFin', m.el).value) || null;
    const tous = autres.length && $('[name=chQuoi]:checked', m.el).value === 'tous';
    const av = chAvant(), hier = D.addDays(D.today(), -1);
    const fin = der ? [der.date, der.chDate || der.date].sort()[1] : hier;
    let n = chArreter(c, fin, der ? der.id : '');
    for (const x of tous ? autres : []) n += chArreter(x, der ? der.date : hier);
    if (!chDuPatient(c.patientId).some((x) => !x.fin) && p) { p.chronique = false; p.maj = agNow(); }
    await agEnregistrer();
    m.close();
    if (apres) apres();
    chRendre();
    fenVerifier();
    toast(`Report arrêté pour ${agNomPatient(p)}${der ? ` après le ${D.fr(der.date)}` : ''} : ${n} rendez-vous retiré${n > 1 ? 's' : ''}.`, 'ok', [['Annuler', () => chRestaurer(av, c.patientId)]]);
  };
}

// ---------------- Réglages d'une chronique : même formulaire dans sa fenêtre et dans la fiche du rendez-vous ----------------
const chOuvreFin = (x) => D.addDays(D.today(), 7 * CH_SEMAINES) < (x.fin || '9999') ? D.addDays(D.today(), 7 * CH_SEMAINES) : x.fin;
// Semaines impossibles d'ici 6 mois ; sans : rendez-vous à ne pas compter (ceux qui vont être remplacés)
function chExaminer(x, { sans = new Set(), forcer = false } = {}) {
  const jour = AGX.jour, out = [], essai = { ...x, id: '~' }, garde = AGX.parPatient;
  agRdvPatient(x.patientId);
  const parPatient = AGX.parPatient;
  if (sans.size) {
    AGX.jour = new Map([...jour].map(([d, l]) => [d, l.some((r) => sans.has(r.id)) ? l.filter((r) => !sans.has(r.id)) : l]));
    AGX.parPatient = new Map(parPatient).set(x.patientId, (parPatient.get(x.patientId) || []).filter((r) => !sans.has(r.id)));
  }
  let n = 0;
  for (let d = chProchainJour(x.jour, x.debut > D.today() ? x.debut : D.today()), a = chOuvreFin(x); d <= a; d = D.addDays(d, 7)) {
    if (d === D.today() && x.heure <= chMaintenant() && d !== x.debut) continue;
    if (chExistant(essai, d)) { n++; continue; }
    const raison = chRaison(essai, d, forcer);
    if (raison) out.push([d, raison]); else n++;
  }
  AGX.jour = jour; AGX.parPatient = garde || parPatient;
  return { n, sautes: out };
}
// Résultat de l'examen : conflits à placer à la main, ou « Pas de conflit »
function chConflitsHTML(x, { n, sautes }, { forcer = false, retires = 0 } = {}) {
  const ferie = sautes.filter(([, r]) => r.startsWith(CH_FERIE)), autres = sautes.filter(([, r]) => !r.startsWith(CH_FERIE));
  const a0 = agMin(x.heure), hors = !agDansPlages(x.praticienId, x.debut > D.today() ? x.debut : chProchainJour(x.jour, D.today()), a0, a0 + x.duree), pris = autres.some(([, r]) => !/absent|fermé/.test(r));
  return `${hors ? `<div class="notice warn">En dehors des horaires de ${esc(agNomPrat(x.praticienId))} le ${JOURS[x.jour]}.</div>` : ''}
    ${autres.length ? `<div class="notice alerte ch-conflits"><b>${autres.length} semaine${autres.length > 1 ? 's' : ''} en conflit d’ici 6 mois</b> (à placer à la main ensuite) :<br>${autres.slice(0, 6).map(([d, r]) => `${esc(capitaliser(D.dayShort(d)))} : ${esc(r)}`).join('<br>')}${autres.length > 6 ? `<br>… et ${autres.length - 6} autres` : ''}</div>` : hors ? '' : '<div class="notice ok-notice ch-ok">Pas de conflit</div>'}
    ${pris || forcer ? `<label class="check" style="margin-top:6px"><input type="checkbox" id="chForcer" ${forcer ? 'checked' : ''}> <span>Prendre quand même les semaines où le créneau est déjà occupé</span></label>` : ''}
    ${retires ? `<div class="notice warn" id="chRetires"><b>${retires} rendez-vous ser${retires > 1 ? 'ont' : 'a'} retiré${retires > 1 ? 's' : ''}</b> après le ${esc(D.fr(x.fin))}.</div>` : ''}
    <p class="muted small" style="margin:8px 0 0">${n} rendez-vous d’ici 6 mois${ferie.length ? `, rien les jours fériés (${esc(ferie.map(([d]) => D.fr(d).slice(0, 5)).join(', '))})` : ''}.</p>`;
}
// Rendez-vous retirés si les chroniques finissent ce jour-là
const chNbRetires = (l, fin) => (fin ? l.reduce((n, c) => n + chFuturs(c, D.today()).filter((r) => r.date > fin || (r.chDate || r.date) > fin).length, 0) : 0);

// base : réglages affichés ; c : chronique existante (ou null) ; patient() : patient choisi ; des : appliquer à partir de ce jour (glisser, « et les suivants »)
function chForm(el, { base, c = null, patient, des = '', arretRdv = null }) {
  const rg = agReglages(), [g0, g1] = agBornes(), commence = !!c && c.debut <= D.today();
  const heures = [];
  for (let m = g0; m < g1; m += rg.pas) heures.push(agHm(m));
  if (!heures.includes(base.heure)) { heures.push(base.heure); heures.sort(); }
  const durees = [...new Set([...AG_DUREES, Number(base.duree)])].sort((a, b) => a - b), prats = agPraticiens();
  let praticienId = base.praticienId;
  if (!prats.some((t) => t.id === praticienId)) { const t = P.get(praticienId); if (t) prats.push(t); else if (prats[0]) praticienId = prats[0].id; }
  const jours = [1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j) || j === base.jour);
  const prochain = (j, h, de) => { let d = chProchainJour(j, de > D.today() ? de : D.today()); if (d === D.today() && h <= chMaintenant()) d = D.addDays(d, 7); return d; };
  const debut0 = c ? c.debut : base.debut && base.debut >= D.today() ? base.debut : prochain(base.jour, base.heure, D.today());
  const autres = c ? chDuPatient(c.patientId).filter((x) => x.id !== c.id) : [];
  el.innerHTML = `<div id="chMemeJour" class="ag-meme-jour" role="alert" hidden></div>
      <div class="grid3">
        <label class="field"><span>Kiné</span><select id="chPrat">${prats.map((t) => `<option value="${esc(t.id)}" ${t.id === praticienId ? 'selected' : ''}>${esc(nomCourt(t))}</option>`).join('')}</select></label>
        <label class="field"><span>Chaque</span><select id="chJour">${jours.map((j) => `<option value="${j}" ${j === base.jour ? 'selected' : ''}>${JOURS[j]}</option>`).join('')}</select></label>
        <div class="grid2 hr-duree"><div class="field"><span>Heure</span>${agPasHeure(`<select id="chHeure" aria-label="Heure">${heures.map((h) => `<option ${h === base.heure ? 'selected' : ''}>${h}</option>`).join('')}</select>`)}</div>
          <label class="field"><span>Durée</span><select id="chDuree">${durees.map((d) => `<option value="${d}" ${d === Number(base.duree) ? 'selected' : ''}>${d} min</option>`).join('')}</select></label></div>
        <label class="field"><span>Du</span><input type="date" id="chDebut" value="${esc(debut0)}" ${commence || des ? 'disabled' : `min="${D.today()}"`}></label>
        <label class="field"><span>Au <span class="muted small">(facultatif)</span></span><input type="date" id="chFin" value="${esc(base.fin || '')}"></label>
        ${arretRdv ? '<div class="field"><span>&nbsp;</span><button type="button" class="btn" data-chro="arret">Finir après ce rendez-vous</button></div>' : ''}
        <label class="field" ${rg.motif ? '' : 'hidden'}><span>Motif (facultatif)</span><input type="text" id="chMotif" value="${esc(base.motif || '')}"></label>
        <label class="field"><span>Note</span><input type="text" id="chNote" value="${esc(base.note || '')}" placeholder="facultatif"></label>
      </div>
      ${autres.length ? `<label class="check" id="chFinTousBox" style="margin-top:8px" hidden><input type="checkbox" id="chFinTous"> <span>Appliquer cette fin à toutes ses chroniques <span class="muted small">(${esc(autres.map((x) => `${JOURS[x.jour]} ${x.heure}`).join(', '))})</span></span></label>` : ''}
      ${des ? `<div class="notice info" id="chDes">Changement à partir du ${esc(D.long(des))}.</div>` : ''}
      <div class="row" style="margin-top:10px;gap:18px;align-items:flex-start"><label class="check"><input type="checkbox" id="chDom" ${base.domicile ? 'checked' : ''}> <span>Soin à domicile</span></label>
        ${rg.materiels.length ? `<div class="field"><span>Matériel</span><div class="ag-jours">${agChoixMat('data-chmat', base.materiels || [])}</div><span class="hint" id="chMatAuto"></span></div>` : ''}</div>
      <div id="chInfo" aria-live="polite"></div>`;
  const val = (s) => $(s, el).value;
  let forcer = false, sonPour = null, matChoisi = Array.isArray(base.materiels) && base.materiels.length > 0;
  // Premier jour des nouveaux réglages
  const effet = () => {
    const j = Number(val('#chJour')), h = val('#chHeure');
    if (des) return prochain(j, h, chLundi(des));
    return commence ? prochain(j, h, D.today()) : prochain(j, h, val('#chDebut') || D.today());
  };
  const lire = () => ({ patientId: patient() ? patient().id : '', praticienId: val('#chPrat'), jour: Number(val('#chJour')), heure: val('#chHeure'), duree: Number(val('#chDuree')), debut: effet(), fin: val('#chFin'),
    materiels: $$('[data-chmat]', el).filter((x) => x.checked).map((x) => x.dataset.chmat), motif: val('#chMotif').trim(), note: val('#chNote').trim(), domicile: $('#chDom', el).checked });
  const autoMat = () => {
    if (matChoisi) return;
    const auto = agMatsCreneau(val('#chPrat'), effet(), val('#chHeure'), val('#chDuree'));
    $$('[data-chmat]', el).forEach((x) => { x.checked = auto.includes(x.dataset.chmat); });
    agMajMat(el);
    if ($('#chMatAuto', el)) $('#chMatAuto', el).textContent = auto.length ? 'd’après le créneau' : '';
  };
  const finTous = () => !!($('#chFinTous', el) || {}).checked && !!val('#chFin');
  const verifier = () => {
    autoMat();
    const x = lire(), box = $('#chMemeJour', el), pt = patient();
    if (!commence && !des && x.debut) $('#chDebut', el).value = x.debut;
    if ($('#chFinTousBox', el)) $('#chFinTousBox', el).hidden = !x.fin;
    const mj = pt ? chDuPatient(pt.id).filter((y) => (!c || y.id !== c.id) && y.jour === x.jour && (!y.fin || y.fin >= x.debut) && (!x.fin || y.debut <= x.fin)) : [];
    box.hidden = !mj.length;
    if (mj.length) {
      const meme = mj.some((y) => agChevauche({ ...y, date: '' }, { ...x, date: '' }));
      box.classList.toggle('rouge', meme);
      box.innerHTML = `${ico('bell', 26)}<div><b>${agNomLien(pt)} a déjà un rendez-vous chaque ${JOURS[x.jour]}${meme ? ' à la même heure' : ''}</b><span>${esc(mj.map((y) => `${y.heure} avec ${agNomPrat(y.praticienId)}`).join(', '))}</span></div>`;
    }
    const cle = mj.map((y) => y.id).join();
    if (cle && cle !== sonPour && !(c && sonPour === null)) { agSon(); box.classList.remove('neuf'); void box.offsetWidth; box.classList.add('neuf'); }
    sonPour = cle;
    if (!pt) { $('#chInfo', el).innerHTML = ''; return; }
    const change = chChange(c, x), sans = c ? new Set(chFuturs(c, change ? chCoupeDe(c, x.debut, !des) : D.today()).map((r) => r.id)) : new Set(arretRdv ? [arretRdv.id] : []);
    $('#chInfo', el).innerHTML = chConflitsHTML(x, chExaminer(x, { sans, forcer }), { forcer, retires: c ? chNbRetires([c, ...(finTous() ? autres : [])], x.fin) : 0 });
    const f = $('#chForcer', el);
    if (f) f.onchange = () => { forcer = f.checked; verifier(); };
  };
  ['#chPrat', '#chHeure', '#chDuree', '#chJour', '#chDebut'].forEach((s) => { $(s, el).onchange = verifier; });
  $('#chFin', el).onchange = () => { if (val('#chFin') && val('#chFin') < D.today() && !(c && c.fin === val('#chFin'))) { $('#chFin', el).value = ''; toast('La fin est déjà passée.', 'err'); } verifier(); };
  if ($('#chFinTous', el)) $('#chFinTous', el).onchange = verifier;
  if ($('[data-chro=arret]', el)) $('[data-chro=arret]', el).onclick = () => { $('#chFin', el).value = [arretRdv.date, arretRdv.chDate || arretRdv.date].sort()[1]; m0(); verifier(); };
  const m0 = () => { const f = fenVisibles().find((y) => y.ov.contains(el)); if (f) f.sale = true; };
  $$('[data-chmat]', el).forEach((x) => x.onchange = () => { matChoisi = true; if (x.checked) agMatDuree(el, 'data-chmat', '#chDuree'); $('#chMatAuto', el).textContent = ''; verifier(); });
  verifier();
  let depart = JSON.stringify(lire());
  // Enregistre ; renvoie { x, n, sautes, retires } ou null si refusé
  const appliquer = () => {
    const x = lire();
    if (x.fin && x.fin < x.debut && (!c || chChange(c, x))) { toast('La fin est avant le premier rendez-vous.', 'err'); return null; }
    let res;
    if (!c) res = chCreer(x, forcer);
    else {
      const cur = chTrouver(c.id);
      if (!cur) { toast('Cette chronique n’existe plus.', 'err'); return null; }
      res = chAppliquer(cur, x, forcer, !des);
      if (finTous()) for (const y of autres) { const z = chTrouver(y.id); if (z) res.retires = (res.retires || 0) + chFinir(z, x.fin).retires; }
    }
    agIndex();
    const pt = agPatient(x.patientId), l = pt ? chDuPatient(pt.id) : [];
    if (pt && !!pt.chronique !== l.length > 0) { pt.chronique = l.length > 0; pt.maj = agNow(); }
    return { x, ...res };
  };
  return { lire, verifier, appliquer, modifie: () => JSON.stringify(lire()) !== depart || forcer || finTous() };
}
const chTexteFait = (p, res) => {
  const ns = Object.values(res.sautes || {}).filter((r) => !r.startsWith(CH_FERIE)).length;
  return `${agNomPatient(p)} : ${chTexte(res.x)}${res.x.fin ? ` jusqu’au ${D.fr(res.x.fin)}` : ''}.${res.n ? ` ${res.n} rendez-vous reporté${res.n > 1 ? 's' : ''}.` : ''}${res.retires ? ` ${res.retires} retiré${res.retires > 1 ? 's' : ''}.` : ''}${ns ? ` ${ns} semaine${ns > 1 ? 's' : ''} à placer à la main.` : ''}`;
};

// Clic droit › « Rendre chronique… ▸ » : aussitôt et sans fin, ou avec une date de fin (fenêtre)
function chMenuRdv(e, r) {
  const p = agPatient(r.patientId);
  ouvrirMenuAgenda(e, 'menu-rdv menu-chro', `<div class="menu-tel-tete">${esc(agNomPatient(p))} · chaque ${JOURS[D.parse(r.date).getDay()]} à ${esc(r.heure)}</div>
    ${menuEntree('infini', 'repeter', 'Chaque semaine, sans fin')}${menuEntree('fin', 'calendar', 'Chaque semaine, jusqu’au…')}`, async (k) => {
    const x = AG.rdv.find((y) => y.id === r.id);
    if (!x || chTrouver(x.chroniqueId)) return toast(x ? 'Ce rendez-vous est déjà chronique.' : 'Ce rendez-vous n’existe plus.', 'err');
    if (k === 'fin') { ouvrirChronique(null, chDepuisRdv(x)); return setTimeout(() => { const f = fenHaut(), i = f && $('#chFin', f.ov); if (i) i.focus(); }, 60); }
    const av = chAvant(), champs = { ...chDepuisRdv(x), fin: '' }, res = { x: champs, ...chCreer(champs) };
    agIndex();
    await agEnregistrer();
    chRendre();
    toast(chTexteFait(p, res), 'ok', [['Annuler', () => chRestaurer(av, x.patientId)]]);
  });
}

// Fenêtre d'une chronique : nouvelle (c = null) ou existante
function ouvrirChronique(c = null, defaut = {}, { apres } = {}) {
  if (c && !Object.keys(defaut).length && fenReprendre('ch:' + c.id)) return;
  const rg = agReglages(), [g0] = agBornes(), base = { patientId: '', praticienId: AGV.prat || '', jour: 1, heure: agHm(g0), duree: rg.duree, materiels: null, motif: '', note: '', domicile: false, fin: '', ...(c || {}), ...defaut };
  let patient = agPatient(base.patientId), form = null;
  const des = c && defaut.debut && defaut.debut > D.today() && defaut.debut > c.debut ? defaut.debut : '';
  const m = modal({
    title: 'Chronique / report auto' + (c ? ' — ' + agNomPatient(patient) : ''),
    wide: true, saisie: true,
    nav: { cle: c ? 'ch:' + c.id : '', nom: () => 'Chronique' + (patient ? ' · ' + agNomPatient(patient) : ''), patient: () => (patient ? patient.id : ''), vide: () => !patient,
      signature: () => (c ? (chTrouver(c.id) ? JSON.stringify([chTrouver(c.id), agPatient(c.patientId)]) : null) : ''), rouvrir: () => ouvrirChronique(chTrouver(c.id), {}, { apres }), lieu: c ? () => { const x = chTrouver(c.id); return x ? ouvrirChronique(x, {}, { apres }) : false; } : null },
    body: '<div class="field" style="margin-bottom:12px"><span>Patient</span><div id="chPatient"></div></div><div id="chForm"></div>',
    footer: `<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>${c ? 'Enregistrer' : 'Reporter chaque semaine'}</button>`,
  });
  const el = m.el;
  const blocPatient = () => {
    const b = $('#chPatient', el);
    if (patient) {
      b.innerHTML = `<div class="ag-patient-carte"><div>${agNomLien(patient)} <span class="small">${agTelLien(patient, patient.tel)}</span></div>${c ? '' : '<button class="btn sm" data-chg>Changer</button>'}</div>`;
      if ($('[data-chg]', b)) $('[data-chg]', b).onclick = () => { patient = null; blocPatient(); form.verifier(); };
      return;
    }
    b.innerHTML = '<div class="ag-cherche"><input type="search" id="chCherche" placeholder="Nom, prénom ou téléphone du patient" autocomplete="off"><div class="ag-resultats" id="chRes" hidden></div></div>';
    const choisir = (p) => { patient = p; if (!$('#chMotif', el).value) { const d = agRdvPatient(p.id).filter(agActif).pop(); if (d) $('#chMotif', el).value = d.motif || ''; } blocPatient(); form.verifier(); };
    bindRecherchePatient($('#chCherche', b), $('#chRes', b), choisir, { nouveau: (txt) => ouvrirPatient({ ...devinerNouveau(txt), id: undefined }, { apres: (f) => choisir(agPatient(f.id)) }) });
    setTimeout(() => { const i = $('#chCherche', el); if (i) i.focus(); }, 30);
  };
  form = chForm($('#chForm', el), { base, c, patient: () => patient, des });
  blocPatient();
  $('[data-c]', el).onclick = () => fenQuitter(m.fen);
  $('[data-ok]', el).onclick = async () => {
    if (!patient) return toast('Choisissez le patient.', 'err');
    const av = chAvant(), res = form.appliquer();
    if (!res) return;
    await agEnregistrer();
    m.close();
    AGV.prat = res.x.praticienId;
    if (apres) apres();
    chRendre();
    toast(chTexteFait(patient, res), 'ok', [['Annuler', () => chRestaurer(av, res.x.patientId)]]);
  };
}

// ====================================================================
// Onglet « Chroniques » : la semaine type d'un kiné, avec seulement ses patients chroniques
// ====================================================================
// Semaines sans report (kiné absent, créneau pris) : à placer à la main
const chAPlacer = (prat) => chListe().filter((c) => c.praticienId === prat && chEnCours(c)).flatMap((c) => Object.entries((chGen(c.id) || {}).sautes || {})
  .filter(([d, r]) => d >= D.today() && !r.startsWith(CH_FERIE) && (!c.fin || d <= c.fin)).map(([date, raison]) => ({ c, date, raison }))).sort((a, b) => a.date.localeCompare(b.date));
async function chOublierSaut(c, date) { const g = chGen(c.id); if (!g || !g.sautes[date]) return; g.sautes = { ...g.sautes }; delete g.sautes[date]; g.maj = agNow(); await agEnregistrer(); chRendre(); }

// Horaires habituels d'un kiné un jour de la semaine : [[début, fin]] en minutes
function chPlagesJour(prat, j) {
  const rg = agReglages();
  return (rg.horaires[prat] ? rg.horaires[prat][j] || [] : agPlagesCabinet()).map(([a, b]) => [agMin(a), agMin(b)]).filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
}
// Places d'une journée type : une par durée habituelle de séance, davantage avec plusieurs patients au même horaire ou un matériel en groupe (comme agOuvertures)
function chPlaces(prat, j) {
  const rg = agReglages(), duree = Number(rg.duree) || 30;
  const multi = (rg.multiples || []).filter((x) => x.prat === prat && x.jour === j).map((x) => ({ a: agMin(x.a), b: agMin(x.b), places: Number(x.places) || 1 }));
  const sc = rg.materiels.flatMap((mt) => (mt.seances || []).filter((s) => (!s.prat || s.prat === prat) && (s.jours || []).includes(j)).flatMap((s) => (agLirePlages(s.horaires || '') || []).map(([h0, h1]) => ({ mt, a: agMin(h0), b: agMin(h1), places: agPlacesMat(mt, s) }))));
  let n = 0;
  for (const [a, b] of chPlagesJour(prat, j)) for (let t = a; t + duree <= b; t += duree) {
    const ici = (l) => l.filter((x) => x.a <= t && t < x.b), s = ici(sc);
    n += Math.max(1, Math.max(0, ...ici(multi).map((x) => x.places), new Set(s.filter((g) => !g.mt.groupe).map((g) => g.mt.id)).size) + s.filter((g) => g.mt.groupe).reduce((k, g) => k + g.places, 0));
  }
  return n;
}
// Taux de remplissage par les chroniques : rendez-vous de chaque semaine / places totales. { n, places, pc }
const chTaux = (n, places) => ({ n, places, pc: places ? Math.round(n / places * 100) + ' %' : '' });

function renderChroniques(box) {
  const rg = agReglages(), pr = agPraticiens();
  document.body.classList.add('vue-agenda');
  if (!pr.length) { box.innerHTML = '<div class="empty-state">Ajoutez d’abord les kinés du cabinet dans l’Annuaire (onglet Titulaires).</div>'; return; }
  if (!pr.some((t) => t.id === AGV.prat)) AGV.prat = pr[0].id;
  const prat = AGV.prat, jours = [1, 2, 3, 4, 5, 6, 0].filter((j) => rg.jours.includes(j)), auj = D.today();
  const miens = chListe().filter((c) => c.praticienId === prat && chEnCours(c)), placer = chAPlacer(prat);
  const [d0, d1] = agElargir(agBornes(), miens.map((c) => [agMin(c.heure), agMin(c.heure) + (Number(c.duree) || 15)]));
  agBornesDessin(d0);
  const nbPat = new Set(miens.map((c) => c.patientId)).size;
  const lignes = [], heures = [];
  for (let m = d0; m < d1; m += 15) { const q = (m % 60) / 15; lignes.push(`<div class="ag-l q${q}" style="top:${(m - d0) * AG_PX}px"></div>`); if (!q) heures.push(m); }
  const plagesJour = (j) => chPlagesJour(prat, j), places = new Map(jours.map((j) => [j, chPlaces(prat, j)]));
  const taux = chTaux(miens.length, [...places.values()].reduce((a, b) => a + b, 0));
  // Créneaux réservés à un matériel chaque semaine ; en groupe : par ½ heure, avec les places prises par des patients chroniques
  const seances = (j, l) => rg.materiels.flatMap((mt) => (mt.seances || []).filter((s) => (!s.prat || s.prat === prat) && (s.jours || []).includes(j)).flatMap((s) => (agLirePlages(s.horaires || '') || []).map((x) => [...x, agPlacesMat(mt, s)])).flatMap(([h0, h1, places]) => {
    const a = agMin(h0), b = agMin(h1), out = [];
    if (!mt.groupe) return [{ mt, a, b }];
    for (let t = a; t < b; t += rg.duree) out.push({ mt, places, a: t, b: Math.min(t + rg.duree, b), n: l.filter((c) => (c.materiels || []).includes(mt.id) && agMin(c.heure) < t + rg.duree && t < agMin(c.heure) + Number(c.duree)).length });
    return out;
  }));
  const carte = ({ r: c, a, b, lane, n }) => {
    const p = agPatient(c.patientId), top = Math.max(0, (a - d0) * AG_PX), h = Math.max(16, (Math.min(b, d1) - Math.max(a, d0)) * AG_PX - 2), mats = (c.materiels || []).map(agMateriel).filter(Boolean);
    const quand = c.debut > auj && c.fin ? `du ${D.fr(c.debut).slice(0, 5)} au ${D.fr(c.fin).slice(0, 5)}` : c.debut > auj ? `dès le ${D.fr(c.debut).slice(0, 5)}` : c.fin ? `jusqu’au ${D.fr(c.fin).slice(0, 5)}` : '';
    return `<div class="ag-ev ${mats.length ? 'avec-mat' : ''} ${n > 2 ? 'etroit' : ''} ${h < 30 ? 'court' : ''} ${c.fin ? 'ch-fin' : ''}" data-ch="${esc(c.id)}" data-pid="${esc(c.patientId)}" style="${mats.length ? `--m:${agCouleurMat(mats[0])};` : ''}top:${top}px;height:${h}px;left:calc((100% - var(--ag-libre)) * ${lane / n} + 2px);width:calc((100% - var(--ag-libre)) / ${n} - 4px)">
      <span class="ag-ev-h">${esc(c.heure)}</span> <b>${esc(agNomPatient(p))}</b>${c.domicile ? ' 🏠' : ''}${quand ? ` <span class="ch-quand">${esc(quand)}</span>` : ''}${mats.map((x) => ` <span class="ag-mat" style="${agStyleMat(x)}">${esc(x.nom)}</span>`).join('')}
      ${h >= 30 && c.motif && rg.motif ? `<div class="ag-ev-m">${esc(c.motif)}</div>` : ''}</div>`;
  };
  box.innerHTML = `
    <div class="ag-nav ag-nav2 ch-nav"><div class="ag-nav-g">
      <h2 class="ag-titre">Patients chroniques</h2>
      ${avImg(prat, 36)}<select id="chKine" class="ag-prat" style="width:auto;--c:${couleurTitulaire(prat)}">${pr.map((t) => `<option value="${esc(t.id)}" ${t.id === prat ? 'selected' : ''}>${esc(nomCourt(t))}</option>`).join('')}</select>
      <span class="muted small">${nbPat} patient${nbPat > 1 ? 's' : ''}, ${miens.length} rendez-vous par semaine</span>
      ${taux.pc ? `<span class="ch-taux" title="${taux.n} rendez-vous chroniques sur ${taux.places} places par semaine"><b>${taux.pc}</b> rempli <span class="muted">${taux.n}/${taux.places}</span></span>` : ''}
      <span style="flex:1"></span>
      ${icoBtn('data-chimprimer', 'imprimer', 'Imprimer la liste des patients chroniques')}
      <button class="btn" data-chnouveau title="Nouvelle chronique / report auto">${ico('calplus')}Ajouter</button></div>
      ${agOngletsHTML()}
    </div>
    <p class="hint" style="margin:0 0 8px">Semaine type : tout ce qui est placé ici se reporte chaque semaine dans l’agenda, jusqu’à ce que vous l’arrêtiez. Cliquez sur un emplacement pour ajouter, glissez pour déplacer.</p>
    ${placer.length ? `<details class="notice warn ch-placer" ${AGX.chPlacer ? 'open' : ''}><summary><b>${placer.length} rendez-vous non reporté${placer.length > 1 ? 's' : ''}, à placer à la main</b> (kiné absent ou créneau déjà pris)</summary>
      ${placer.map((x, i) => `<div class="ch-saut"><span><b>${esc(capitaliser(D.dayShort(x.date)))} à ${esc(x.c.heure)}</b> · ${agNomLien(agPatient(x.c.patientId))} <span class="small">(${esc(x.raison)})</span></span><button type="button" class="btn sm" data-chplacer="${i}">Placer</button><button type="button" class="btn sm" data-chignorer="${i}" title="Pas de rendez-vous cette semaine-là">Ignorer</button></div>`).join('')}</details>` : ''}
    <div class="ag-grille ch-grille" style="--n:${jours.length}">
      <div class="ag-tete"><div class="ag-coin"></div>${jours.map((j) => { const n = miens.filter((c) => c.jour === j).length, pl = plagesJour(j), tx = chTaux(n, places.get(j)); return `<div class="ag-th" style="--c:${couleurTitulaire(prat)}"><b>${esc(capitaliser(JOURS[j]))}${tx.pc ? ` <span class="ch-taux-j" title="${n} sur ${tx.places} places">${tx.pc}</span>` : ''}</b><span class="ag-th-info muted">${pl.length ? `${n} rdv · ${esc(agTextePlages(pl.map(([a, b]) => [agHm(a), agHm(b)])))}` : 'ne travaille pas'}</span></div>`; }).join('')}</div>
      <div class="ag-corps" id="agCorps"><div class="ag-zone" style="height:${(d1 - d0) * AG_PX}px">
        <div class="ag-lignes">${lignes.join('')}</div>
        <div class="ag-heures">${heures.map((m) => `<span style="top:${(m - d0) * AG_PX}px">${agHm(m)}</span>`).join('')}</div>
        ${jours.map((j) => {
          const l = miens.filter((c) => c.jour === j), off = [], multi = (rg.multiples || []).filter((x) => x.prat === prat && x.jour === j).map((x) => ({ a: agMin(x.a), b: agMin(x.b), places: x.places }));
          let t = d0;
          for (const [a, b] of plagesJour(j)) { if (a > t) off.push([t, a]); t = Math.max(t, b); }
          if (t < d1) off.push([t, d1]);
          const pos = (a, b) => `top:${(a - d0) * AG_PX}px;height:${(b - a) * AG_PX}px`;
          return `<div class="ag-col" data-jour="${j}" style="--c:${couleurTitulaire(prat)}">${off.map(([a, b]) => `<div class="ag-off" style="${pos(a, b)}"></div>`).join('')}
            ${multi.map((z) => `<div class="ag-multi" style="${pos(z.a, z.b)}" title="Jusqu’à ${z.places} patients en même temps"><span>×${z.places}</span></div>`).join('')}
            ${seances(j, l).map((g) => `<div class="ag-grp" style="--m:${agCouleurMat(g.mt)};${pos(g.a, g.b)}" ${g.mt.groupe ? `data-a="${g.a}"` : ''}><span>${esc(g.mt.nom)}${g.mt.groupe ? ` · ${g.n}/${g.places}` : ''}</span></div>`).join('')}
            ${agLanes(l).map((e) => { const z = multi.find((x) => e.a >= x.a && e.a < x.b); return carte(z && e.n < z.places ? { ...e, n: e.n + 1 } : e); }).join('')}</div>`;
        }).join('')}
      </div></div>
    </div>`;
  $('#chKine', box).onchange = (e) => { AGV.prat = e.target.value; renderChroniques(box); };
  agLierOnglets(box);
  $('[data-chnouveau]', box).onclick = () => ouvrirChronique(null, { praticienId: prat });
  $('[data-chimprimer]', box).onclick = async () => {
    const v = await choice({ title: 'Imprimer les patients chroniques', message: 'Liste numérotée, avec les horaires de chaque semaine.', options: [['kine', agNomPrat(prat), true], ['tous', 'Tout le cabinet']] });
    if (v) chImprimer(v === 'kine' ? prat : '');
  };
  const det = $('.ch-placer', box);
  if (det) det.ontoggle = () => { AGX.chPlacer = det.open; ajuster(); };
  $$('[data-chignorer]', box).forEach((b) => b.onclick = () => { const x = placer[Number(b.dataset.chignorer)]; chOublierSaut(x.c, x.date); });
  $$('[data-chplacer]', box).forEach((b) => b.onclick = () => {
    const { c, date } = placer[Number(b.dataset.chplacer)], avant = new Set(agRdvPatient(c.patientId).map((r) => r.id));
    ouvrirRdv({ ...chRdv(c, date), id: '', chroniqueId: undefined, chDate: undefined }, { apres: () => { if (agRdvPatient(c.patientId).some((r) => !avant.has(r.id))) chOublierSaut(c, date); } });
  });
  const caseDe = (col, e, dy = 0) => agHm(Math.max(d0, Math.min(d0 + Math.floor((e.clientY - dy - col.getBoundingClientRect().top) / AG_PX / rg.pas) * rg.pas, d1 - rg.pas)));
  $$('.ag-col', box).forEach((col) => {
    const jour = Number(col.dataset.jour);
    const heureClic = (e) => { const g = e.target.closest('.ag-grp[data-a]'); return g ? agHm(Number(g.dataset.a)) : caseDe(col, e); };
    col.onclick = (e) => {
      if (AGX.apresGlisser) return;
      const ev = e.target.closest('.ag-ev');
      masquerSurvol();
      if (ev) { const c = chTrouver(ev.dataset.ch); if (c) ouvrirChronique(c); return; }
      ouvrirChronique(null, { praticienId: prat, jour, heure: heureClic(e) });
    };
    col.oncontextmenu = (e) => {
      e.preventDefault();
      const ev = e.target.closest('.ag-ev'), c = ev && chTrouver(ev.dataset.ch);
      if (c) return chMenu(e, c);
      chMenuLibre(e, { praticienId: prat, jour, heure: heureClic(e) });
    };
  });
  $$('.ag-ev', box).forEach((ev) => {
    ev.onmouseenter = (e) => { afficherSurvol(ev.dataset.ch, e); agSurvolPatient(ev.dataset.pid); };
    ev.onmousemove = (e) => placerSurvol(e);
    ev.onmouseleave = () => { masquerSurvol(); agSurvolPatient(''); };
    ev.addEventListener('pointerdown', (e) => {
      const c = chTrouver(ev.dataset.ch);
      if (e.button !== 0 || !c) return;
      const x0 = e.clientX, y0 = e.clientY, rr = ev.getBoundingClientRect();
      let fant = null, cible = null;
      const bouge = (m) => {
        if (!fant) {
          if (Math.hypot(m.clientX - x0, m.clientY - y0) < 6) return;
          masquerSurvol();
          fant = ev.cloneNode(true); fant.classList.add('ag-ev-fantome');
          Object.assign(fant.style, { position: 'fixed', height: rr.height + 'px', zIndex: 1000 });
          document.body.appendChild(fant); ev.classList.add('ag-ev-place');
        }
        fant.hidden = true;
        const sous = document.elementFromPoint(m.clientX, m.clientY), col = sous && sous.closest('.ag-col');
        fant.hidden = false;
        if (!col || !box.contains(col)) return;
        const ct = col.getBoundingClientRect(), mn = Math.max(d0, Math.min(d1 - Number(c.duree), d0 + Math.round((m.clientY - (y0 - rr.top) - ct.top) / AG_PX / rg.pas) * rg.pas));
        cible = { jour: Number(col.dataset.jour), heure: agHm(mn) };
        Object.assign(fant.style, { left: (ct.left + 2) + 'px', width: Math.max(80, ct.width - 30) + 'px', top: (ct.top + (mn - d0) * AG_PX) + 'px' });
        $('.ag-ev-h', fant).textContent = cible.heure;
      };
      window.addEventListener('pointermove', bouge);
      window.addEventListener('pointerup', () => {
        window.removeEventListener('pointermove', bouge);
        if (!fant) return;
        fant.remove(); ev.classList.remove('ag-ev-place');
        AGX.apresGlisser = true; setTimeout(() => { AGX.apresGlisser = false; }, 80);
        if (cible && (cible.jour !== c.jour || cible.heure !== c.heure)) ouvrirChronique(c, { ...cible, debut: '' });
      }, { once: true });
    });
  });
  const corps = $('#agCorps', box);
  const debuts = [...miens.map((c) => agMin(c.heure) - 30), ...jours.flatMap((j) => plagesJour(j).map(([a]) => a))];
  corps.scrollTop = AGX.scrollGarde != null ? AGX.scrollGarde : Math.max(0, ((debuts.length ? Math.min(...debuts) : d0) - d0) * AG_PX);
  AGX.scrollGarde = null;
  function ajuster() { if (!document.body.contains(corps)) { window.removeEventListener('resize', ajuster); return; } corps.style.maxHeight = Math.max(260, window.innerHeight - corps.getBoundingClientRect().top - fenBas()) + 'px'; }
  ajuster();
  window.removeEventListener('resize', AGX.ajuster || (() => {}));
  AGX.ajuster = ajuster;
  window.addEventListener('resize', ajuster);
  $('.ag-tete', box).style.setProperty('--sb', (corps.offsetWidth - corps.clientWidth) + 'px');
  agSurligner();
}

// Liste imprimable : « 1. DUPOND Jean. Mardi 13h, Jeudi 17h15 … 2x/semaine », une liste par kiné, par ordre alphabétique
function chLignes(prat) {
  const g = new Map(), h = (x) => Number(x.slice(0, 2)) + 'h' + x.slice(3, 5).replace('00', '');
  for (const c of chListe().filter((x) => x.praticienId === prat && chEnCours(x) && agPatient(x.patientId))) { if (!g.has(c.patientId)) g.set(c.patientId, []); g.get(c.patientId).push(c); }
  return [...g].map(([id, l]) => ({ nom: agNomPatient(agPatient(id)), n: l.length, quand: l.sort((a, b) => (a.jour + 6) % 7 - (b.jour + 6) % 7 || a.heure.localeCompare(b.heure)).map((c) => capitaliser(JOURS[c.jour]) + ' ' + h(c.heure)).join(', ') })).sort((a, b) => norm(a.nom).localeCompare(norm(b.nom)));
}
async function chImprimer(prat) {
  const kines = agPraticiens().filter((t) => !prat || t.id === prat).map((t) => ({ t, l: chLignes(t.id) })).filter((x) => x.l.length);
  if (!kines.length) return toast('Aucun patient chronique à imprimer.', 'err');
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; } body { font-family: 'Segoe UI', Arial, sans-serif; color: #2a2825; margin: 0; padding: 4mm 2mm; font-size: 13px; }
    h1 { font-family: Georgia, serif; font-size: 18px; color: #2f6f73; margin: 0 0 10px; border-bottom: 2px solid #2f6f73; padding-bottom: 6px; } h2 { font-size: 14.5px; margin: 18px 0 4px; break-after: avoid; }
    .l { display: flex; gap: 8px; padding: 5px 4px; border-bottom: 1px solid #ece6dc; break-inside: avoid; } .l i { font-style: normal; width: 26px; text-align: right; color: #6b655c; } .l span { flex: 1; } .l em { font-style: normal; font-weight: 700; white-space: nowrap; }
  </style></head><body><h1>Patients chroniques</h1>${kines.map(({ t, l }) => `<h2>${esc(nomCourt(t))} (${l.length} patient${l.length > 1 ? 's' : ''})</h2>${l.map((x, i) => `<div class="l"><i>${i + 1}.</i><span><b>${esc(x.nom)}</b>. ${esc(x.quand)}</span><em>${x.n}x/semaine</em></div>`).join('')}`).join('')}</body></html>`;
  try {
    const res = await agPdfTemp({ html, fileName: cleanName(`Patients chroniques${prat ? ' ' + agNomPrat(prat) : ''} ${D.today()}`) + '.pdf', footer: 'Patients chroniques, ' + D.fr(D.today()) });
    if (!res.ok && !res.canceled) toast(res.error || 'La création du PDF a échoué.', 'err');
  } catch (x) { toast('Erreur : ' + x.message, 'err'); }
}

// Clic droit sur un patient chronique
function chMenu(e, c) {
  const p = agPatient(c.patientId), contact = p && (rpMobile(p) || rpMailOk(p.email)), tel = p ? rpMobile(p) || p.tel || p.tel2 || '' : '';
  const pro = AG.rdv.filter((r) => r.chroniqueId === c.id && agActif(r) && r.date >= D.today()).sort((a, b) => a.date.localeCompare(b.date))[0];
  const b = (k, ic, lib, info = '', off = false, cl = '') => `<button type="button" role="menuitem" class="${cl}" data-mr="${k}" ${off ? 'disabled' : ''}>${ico(ic, 17)}<b>${esc(lib)}</b>${info ? `<span>${esc(info)}</span>` : ''}</button>`;
  ouvrirMenuAgenda(e, 'menu-rdv', `<div class="menu-tel-tete">${esc(agNomPatient(p))} · chaque ${esc(JOURS[c.jour])} à ${esc(c.heure)}</div>
    ${b('modifier', 'crayon', 'Chronique / report auto…')}
    ${b('ajouter', 'calplus', 'Autre rendez-vous chaque semaine…')}
    ${b('voir', 'calplus', 'Voir dans l’agenda', pro ? 'prochain : ' + D.dayShort(pro.date) : 'aucun à venir', !pro)}
    ${b('fiche', 'patient', 'Fiche du patient', '', !p)}
    ${b('liste', 'sms', 'Envoyer ses prochains rendez-vous…', contact ? '' : 'ni portable ni e-mail', !p || !pro)}
    ${b('appel', 'appel', 'Appeler', tel ? agTel(tel) : 'pas de téléphone', !tel)}<hr>
    ${b('arret', 'calx', 'Arrêter le report…', '', false, 'danger')}`, (k) => {
    if (k === 'modifier') return ouvrirChronique(c);
    if (k === 'ajouter') return ouvrirChronique(null, { patientId: c.patientId, praticienId: c.praticienId, duree: c.duree, motif: c.motif });
    if (k === 'voir') { AGV.onglet = 'agenda'; AGV.vue = 'semaine'; AGV.date = pro.date; AGV.prat = pro.praticienId; return render(); }
    if (k === 'fiche') return ouvrirPatient(p);
    if (k === 'liste') return ouvrirEnvoiRdv(p);
    if (k === 'appel') return rpAppeler(tel);
    chOuvrirArret(c);
  });
}
// Clic droit sur un emplacement libre : patient, heures de travail ou matériel de chaque semaine
function chMenuLibre(e, r) {
  const date = chProchainJour(r.jour, D.today()), ici = agCreneauxIci(r.praticienId, date, r.heure).filter((x) => x.hebdo), m0 = agMin(r.heure), pl = chPlagesJour(r.praticienId, r.jour).find(([a, b]) => a <= m0 && m0 < b);
  ouvrirMenuAgenda(e, 'menu-plan', `<div class="menu-tel-tete">Chaque ${esc(JOURS[r.jour])} à ${esc(r.heure)} · ${esc(agNomPrat(r.praticienId))}</div>
    <button type="button" role="menuitem" data-mp="patient"><b>Chronique / report auto</b></button>
    <hr>${menuHeures(pl)}${menuMateriel(ici)}`, (k) => {
    if (k === 'patient') return ouvrirChronique(null, r);
    const lieu = { praticienId: r.praticienId, date, heure: r.heure };
    if (k === 'heures') return ouvrirHeures({ prat: r.praticienId, date, heure: r.heure, semaine: true });
    if (k === 'materiel') return ouvrirAjoutCreneau(lieu, null, true);
    const c = ici[Number(k.split(':')[1])];
    if (k.startsWith('modifier')) ouvrirAjoutCreneau(lieu, c, true); else retirerCreneau(c, true);
  });
}
// Fiche du patient : ses rendez-vous de chaque semaine
function chFicheHTML(p) {
  const l = chDuPatient(p.id);
  return `<h4>Chaque semaine (${l.length})</h4><div class="ag-doms">${l.map((c) => `<button type="button" class="ag-dom" data-chc="${esc(c.id)}" title="Modifier ou arrêter"><b>${ico('repeter', 15)} ${esc(capitaliser(JOURS[c.jour]))} à ${esc(c.heure)}</b><span class="muted small">${esc(agNomPrat(c.praticienId))} · ${[c.debut > D.today() ? 'dès le ' + D.fr(c.debut) : '', c.fin ? 'jusqu’au ' + D.fr(c.fin) : ''].filter(Boolean).map(esc).join(', ') || 'sans fin'}</span></button>`).join('')}<button type="button" class="btn sm" data-chplus>+ Chronique / report auto</button></div>`;
}
