// Les Baux Kinés — SIM du téléphone des SMS et heure de départ de chaque SMS
// • Chaque numéro a sa SIM, toujours la même : le patient reconnaît l'expéditeur. Jamais encore contacté : la SIM qui a le moins de contacts
//   sur RP_CT_JOURS jours, notée dans sa fiche au départ du SMS (p.smsSim). Déjà contacté avant la 2.34.0 : dernier chiffre du numéro.
//   Il n'en change que si la SIM n'envoie plus (retour ensuite), ou après deux SMS de suite non remis ; jamais pour rééquilibrer.
// • Contacts (numéros différents) de chaque SIM sur 30 jours glissants : prévenir à RP_CT_ALERTE, sans jamais bloquer.
// • Limite glissante sur 30 minutes, comptée par SIM. SMS demandés à la main : tout de suite, devant les rappels, dont RP_RESERVE places
//   leur sont gardées sur l'ensemble des SIM. Au-delà de ce qu'Android accepte sans confirmation, l'autre SIM, sinon la première place libre.
'use strict';

const RP_CARTES = 'lbk-sms-cartes', RP_RESERVE = 5, RP_CT_JOURS = 30, RP_CT_MAX = 250, RP_CT_ALERTE = 230;
// SIM annoncées par l'appli SMS (dès la 1.11) : [{ p: emplacement (1, 2…), nom, ok }] ; [] : appli plus ancienne, qui choisit elle-même
function rpNoterCartes(l) {
  const c = (Array.isArray(l) ? l : []).filter((x) => x && Number(x.p) >= 1).slice(0, 4).map((x) => ({ p: Number(x.p), nom: String(x.nom || '').slice(0, 30), ok: x.ok !== false })).sort((a, b) => a.p - b.p);
  localStorage.setItem(RP_CARTES, JSON.stringify(c));
}
function rpCartes() { try { const l = JSON.parse(localStorage.getItem(RP_CARTES) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } }
const rpCartesOk = (l = rpCartes()) => { const ok = l.filter((x) => x.ok); return ok.length ? ok : l; };
const rpNomSim = (p) => { const c = rpCartes().find((x) => x.p === p); return c ? `SIM ${p}${c.nom ? ' ' + c.nom : ''}` : ''; };

// Numéros dont la SIM a été changée : { numéro → SIM }
function rpSimsChangees() {
  const m = new Map();
  for (const p of AG.patients) if (p.smsSim) for (const t of [p.tel, p.tel2]) { const n = rpMobileNum(t); if (n) m.set(n, Number(p.smsSim)); }
  return m;
}
// SIM qui écrit à ce numéro ; 0 : laissée au choix de l'appli
function rpSimDe(tel, changees = rpSimsChangees(), cartes = rpCartes()) {
  if (!cartes.length) return 0;
  const n = rpMobileNum(tel) || '0', rang = Number(n.slice(-1)), ok = rpCartesOk(cartes);
  const voulue = cartes.some((x) => x.p === changees.get(n)) ? changees.get(n) : cartes[rang % cartes.length].p;
  return ok.some((x) => x.p === voulue) ? voulue : ok[rang % ok.length].p;
}
// ---------------- Contacts de chaque SIM ----------------
// Numéros différents à qui chaque SIM a écrit depuis 30 jours : SIM → ensemble de numéros (SMS partis des Baux Kinés seulement)
function rpContacts(t = Date.now()) {
  const m = new Map(rpCartes().map((c) => [c.p, new Set()])), auj = D.today();
  const voir = (x) => {
    const s = x.rappelSms ? Number(x.rappelSmsSim) || 0 : 0, le = s ? Date.parse(x.rappelSms) : 0;
    if (!s || x.test || t - le >= RP_CT_JOURS * 86400000) return;
    const n = rpMobileNum(x.tel || x.rappelSmsTel || rpMobile(agPatient(x.patientId)));
    if (n) (m.get(s) || m.set(s, new Set()).get(s)).add(n);
  };
  AG.envois.forEach(voir);
  for (let i = -RP_CT_JOURS; i <= 10; i++) agRdvDuJour(D.addDays(auj, i)).forEach(voir); // un rappel part quelques jours au plus avant son rendez-vous
  return m;
}
// Numéros à qui le cabinet n'a encore jamais écrit : chacun sa SIM, la moins chargée d'abord (à égalité, le dernier chiffre). Complète changees
function rpRepartir(tels, changees, cartes) {
  const ok = rpCartesOk(cartes);
  if (ok.length < 2) return changees;
  let nb = null, ecrits = null;
  for (const tel of tels) {
    const n = rpMobileNum(tel);
    if (!n || changees.has(n) || (ecrits || (ecrits = rpEcrits())).has(n)) continue;
    if (!nb) { const c = rpContacts(); nb = new Map(ok.map((x) => [x.p, (c.get(x.p) || new Set()).size])); }
    const sienne = rpSimDe(n, changees, cartes), p = ok.map((x) => x.p).sort((a, b) => nb.get(a) - nb.get(b) || (b === sienne) - (a === sienne) || a - b)[0];
    changees.set(n, p); nb.set(p, nb.get(p) + 1);
  }
  return changees;
}
// Numéros déjà contactés
function rpEcrits() {
  const s = new Set();
  for (const e of AG.envois) if (e.rappelSms && e.type === 'sms') s.add(rpMobileNum(e.tel));
  for (const p of AG.patients) if (agRdvPatient(p.id).some((r) => r.rappelSms)) for (const t of [p.tel, p.tel2]) s.add(rpMobileNum(t));
  return s;
}
// SMS parti par cette SIM : le patient jamais contacté la garde
function rpRetenirSim(r, sim) {
  const p = agPatient(r.patientId), n = p && rpMobileNum(r.tel || rpMobile(p));
  if (!n || !sim || p.smsSim || r.test || rpCartes().length < 2 || rpEcrits().has(n)) return;
  p.smsSim = sim; p.maj = agNow();
}
// SIM qui approchent de la limite : [{ sim, n }]
const rpCtHauts = () => [...rpContacts()].map(([sim, s]) => ({ sim, n: s.size })).filter((x) => x.n >= RP_CT_ALERTE).sort((a, b) => a.sim - b.sim);
// Une notification par SIM au passage du seuil, sur le PC relié au téléphone ; de nouveau possible si elle est redescendue nettement
const RP_CT_VU = 'lbk-sms-contacts';
function rpCtNotifs() {
  if (!AG || !RPX.smsApp || rpAilleurs()) return [];
  let vu; try { vu = JSON.parse(localStorage.getItem(RP_CT_VU) || '[]'); } catch { vu = []; }
  if (!Array.isArray(vu)) vu = [];
  const c = rpContacts(), nb = (s) => (c.get(s) || new Set()).size, garde = vu.filter((s) => nb(s) >= RP_CT_ALERTE - 15), l = rpCtHauts().filter((x) => !garde.includes(x.sim));
  const neuf = JSON.stringify([...garde, ...l.map((x) => x.sim)]);
  if (neuf !== JSON.stringify(vu)) localStorage.setItem(RP_CT_VU, neuf);
  return l.map((x) => ({ titre: `${rpNomSim(x.sim) || 'SIM ' + x.sim} : ${x.n} contacts en 30 jours`, texte: `Limite conseillée : ${RP_CT_MAX}. Les SMS partent toujours ; les nouveaux patients passent par la SIM la moins chargée.`, erreur: true }));
}

// Accusés de réception : deux SMS de suite non remis par une SIM, le patient passe sur l'autre
function rpNoterRemise(r, statut) {
  const p = agPatient(r.patientId), sim = Number(r.rappelSmsSim) || 0;
  if (!p || !sim) return;
  if (statut === 'recu') { if (p.smsKo) { delete p.smsKo; p.maj = agNow(); } return; }
  if (statut !== 'nonrecu') return;
  const autre = rpCartesOk().find((x) => x.p !== sim), n = p.smsKo && p.smsKo.sim === sim ? p.smsKo.n + 1 : 1;
  if (n >= 2 && autre) { p.smsSim = autre.p; delete p.smsKo; } else p.smsKo = { sim, n };
  p.maj = agNow();
}

// ---------------- SIM utilisée, dans les rappels ----------------
// Petit numéro encadré ; rien tant que le SMS n'est pas parti, ou si l'appli SMS n'a pas dit par quelle SIM
const rpPuceSim = (x) => { const s = x && x.rappelSms ? Number(x.rappelSmsSim) || 0 : 0; return s ? `<span class="rp-sim" title="${esc('Envoyé par ' + (rpNomSim(s) || 'SIM ' + s))}">${s}</span>` : ''; };
// SMS partis aujourd'hui, et depuis 30 jours, par SIM : [{ sim, jour, rappels, mois }]
function rpParSim() {
  const auj = D.today(), debut = D.addDays(auj, -29), m = new Map(rpCartes().map((c) => [c.p, { sim: c.p, jour: 0, rappels: 0, mois: 0 }]));
  const voir = (x, rappel) => {
    const s = x.rappelSms ? Number(x.rappelSmsSim) || 0 : 0, d = s ? agLocal(x.rappelSms).slice(0, 10) : '';
    if (!s || d < debut || d > auj) return;
    const o = m.get(s) || m.set(s, { sim: s, jour: 0, rappels: 0, mois: 0 }).get(s);
    o.mois++; if (d === auj) { o.jour++; if (rappel) o.rappels++; }
  };
  for (const r of AG.rdv) voir(r, true);
  for (const e of AG.envois) if (e.type === 'sms') voir(e, !!e.rdvQuand);
  return [...m.values()].sort((a, b) => a.sim - b.sim);
}
// Compteur discret, dans le titre de la fenêtre Rappels
function rpSimsTitre(el) {
  const h = $('header h2', el), l = rpParSim(), ct = rpContacts(), nb = (s) => (ct.get(s) || new Set()).size;
  if (!h) return;
  let s = $('.rp-sims', el);
  if (!s) h.after(s = Object.assign(document.createElement('span'), { className: 'rp-sims' }));
  s.innerHTML = l.length ? '<span class="muted small">SMS aujourd’hui</span>' + l.map((x) => `<span title="${esc(`${rpNomSim(x.sim) || 'SIM ' + x.sim}\nAujourd’hui : ${x.rappels} rappel${x.rappels > 1 ? 's' : ''}, ${x.jour - x.rappels} autre${x.jour - x.rappels > 1 ? 's' : ''} SMS\n30 derniers jours : ${x.mois} SMS, ${nb(x.sim)} contacts différents (limite conseillée : ${RP_CT_MAX})`)}"><span class="rp-sim">${x.sim}</span><b>${x.jour}</b><span class="rp-ct ${nb(x.sim) >= RP_CT_ALERTE ? 'haut' : 'muted'}">${nb(x.sim)} contact${nb(x.sim) > 1 ? 's' : ''}</span></span>`).join('') : '';
}

// ---------------- Limite glissante ----------------
// Une file par SIM : max (réglage), auto (part des rappels, réserve déduite), dur (ce qu'Android accepte sans confirmation)
function rpFiles() {
  const l = rpCartesOk(), file = (p, max, dur, res) => ({ p, dur, max, auto: Math.max(Math.ceil(max / 2), max - res) });
  if (!l.length) return [file(0, rpMax(), RP_LIMITE * rpSims(), RP_RESERVE)];
  return l.map((x, i) => file(x.p, rpMaxSim(), RP_LIMITE, Math.floor(RP_RESERVE / l.length) + (i < RP_RESERVE % l.length ? 1 : 0)));
}
// SMS partis du téléphone du cabinet dans les 30 dernières minutes : [[instant, nombre, SIM, rappel automatique], …]
function rpPartis(t = Date.now()) {
  const out = [], changees = rpSimsChangees(), cartes = rpCartes();
  const voir = (x) => {
    const le = x.rappelSms ? Date.parse(x.rappelSms) : 0, n = x.rappelSmsNb === undefined ? 1 : Number(x.rappelSmsNb) || 0;
    if (n && le && le <= t + 60000 && t - le < RP_FENETRE) out.push([le, n, cartes.length ? Number(x.rappelSmsSim) || rpSimDe(x.tel || x.rappelSmsTel || rpMobile(agPatient(x.patientId)), changees, cartes) : 0, x.type !== 'sms' && !x.rappelSmsMain]);
  };
  AG.envois.forEach(voir);
  for (let i = 0; i <= 3; i++) (AGX.jour.get(D.addDays(D.today(), i)) || []).forEach(voir);
  return out.sort((a, b) => a[0] - b[0]);
}
const rpCompteur = () => rpPartis().reduce((s, x) => s + x[1], 0);
const rpCompteurSims = () => { const l = rpPartis(), c = rpCartes(); return c.length < 2 ? '' : c.map((x) => `${rpNomSim(x.p)} : ${l.reduce((s, y) => s + (y[2] === x.p ? y[1] : 0), 0)}`).join(' · '); };

// Heure de départ de chaque SMS prêt : { id → instant }, et sa SIM dans plan.sims. À la main (SMS demandés, rappels passés devant) d'abord.
function rpPlanSms(t = Date.now(), prets = null) {
  const partis = rpPartis(t), plan = new Map(), rg = rpReglages(), files = rpFiles(), cartes = rpCartes(), changees = rpSimsChangees(), demandes = rpEnvoisSms(), attente = prets || (rg.sms ? rpPaquetsSms(new Date(t)).aEnvoyer : []);
  rpRepartir([...demandes.map((e) => e.tel), ...attente.map((x) => x.contact)], changees, cartes);
  plan.sims = new Map();
  const de = (id, tel, nb, main) => { const o = rpObjet(id) || {}; return { id, nb, main, sim: files.some((f) => f.p === o.sim) ? o.sim : rpSimDe(tel, changees, cartes), fixe: !!o.sim, des: Math.max(t, Date.parse(o.smsApres || '') || 0) }; };
  const l = [...demandes.map((e) => de(e.id, e.tel, rpNbSms(e.texte), true)),
    ...attente.map((x) => de(x.r.id, x.contact, rpNbSms(rpTexte(rg.modeleSms, x.r)), x.r.smsForce === x.r.date + x.r.heure))];
  const libre = (f, h, nb, main) => {
    // Le téléphone part un peu après l'heure notée ici : 30 s de marge pour ne jamais dépasser la limite d'Android
    let tout = 0, auto = 0;
    for (const [le, n, sim, a] of partis) if ((sim === f.p || !f.p) && le <= h && h - le < RP_FENETRE + (main ? 30000 : 0)) { tout += n; if (a) auto += n; }
    return main ? tout + nb <= f.dur : tout + nb <= f.max && auto + nb <= f.auto;
  };
  const premiere = (f, h0, nb0, main) => {
    const nb = Math.min(nb0, main ? f.dur : f.auto);
    if (libre(f, h0, nb, main)) return h0;
    for (const h of [...new Set(partis.filter((x) => x[2] === f.p || !f.p).map(([le]) => le + RP_FENETRE + (main ? 30000 : 0)))].filter((h) => h > h0).sort((a, b) => a - b)) if (libre(f, h, nb, main)) return h;
    return h0 + RP_FENETRE;
  };
  const poser = (x, f, h) => { plan.set(x.id, h); plan.sims.set(x.id, f.p); partis.push([h, x.nb, f.p, !x.main]); };
  for (const x of l.filter((y) => y.main)) {
    const sienne = files.find((f) => f.p === x.sim) || files[0];
    let f = sienne, h = premiere(f, x.des, x.nb, true);
    if (h > x.des && !x.fixe) for (const g of files) if (g !== sienne) { const k = premiere(g, x.des, x.nb, true); if (k < h) { f = g; h = k; } }
    poser(x, f, h);
  }
  const suite = new Map(files.map((f) => [f.p, t])); // les rappels d'une SIM partent dans l'ordre
  for (const x of l.filter((y) => !y.main)) {
    const f = files.find((g) => g.p === x.sim) || files[0], h = premiere(f, Math.max(suite.get(f.p), x.des), x.nb, false);
    suite.set(f.p, h);
    poser(x, f, h);
  }
  return plan;
}
// Heure affichée : arrondie à la minute suivante
const rpHeureDe = (ms) => { const d = new Date(Math.ceil(ms / 60000) * 60000); return agHm(d.getHours() * 60 + d.getMinutes()); };
// SMS prêts mais retenus par la limite
function rpRetenus() { const t = Date.now(); return [...rpPlanSms(t)].filter(([, h]) => h > t); }
// Rappels passés devant les autres, comme un SMS demandé à la main
async function rpForcer(ids) {
  const now = agNow();
  for (const id of ids) { const x = rpObjet(id); if (x && !x.rappelSms) { x.smsForce = x.type === 'sms' ? true : x.date + x.heure; x.maj = now; } }
  await agEnregistrer();
}
// SMS demandés qui attendent une place (très gros envoi) ; null si tout part tout de suite
function rpDepasse(ids) {
  const l = rpRetenus().filter(([id]) => ids.includes(id)).sort((a, b) => a[1] - b[1]);
  return l.length ? { ids: l.map(([id]) => id), n: l.length, heure: rpHeureDe(l[0][1]), fin: rpHeureDe(l[l.length - 1][1]) } : null;
}
// Rien à demander : les suivants partent seuls, l'heure est indiquée. Chaque SMS n'est annoncé qu'une fois.
function rpLimite(ids = rpEnvoisSms().map((e) => e.id).filter((id) => !RPX.limiteVue.has(id))) {
  ids.forEach((id) => RPX.limiteVue.add(id));
  const d = rpDepasse(ids);
  if (d) toast(d.n > 1 ? `${d.n} SMS partiront d’eux-mêmes ${d.heure === d.fin ? 'à ' + d.heure : `entre ${d.heure} et ${d.fin}`}.` : `Le SMS partira de lui-même à ${d.heure}.`, 'ok');
}
