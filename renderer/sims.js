// Les Baux Kinés — SIM du téléphone des SMS et heure de départ de chaque SMS
// • Chaque numéro a sa SIM, toujours la même : le patient reconnaît l'expéditeur. Jamais encore contacté : la SIM qui a le moins de contacts
//   depuis le début du mois, notée dans sa fiche au départ du SMS (p.smsSim). Déjà contacté avant la 2.34.0 : dernier chiffre du numéro.
//   Il n'en change que si la SIM n'envoie plus (retour ensuite), ou après deux SMS de suite non remis ; jamais pour rééquilibrer.
//   Tout se décide par numéro : les membres d'une famille qui partagent un portable ont toujours la même SIM.
// • Contacts (numéros différents) de chaque SIM par mois civil, remis à zéro le 1er : prévenir à RP_CT_ALERTE, sans jamais bloquer.
// • Rappels étalés : un toutes les RP_PAS ms, en alternant les SIM ; les SMS demandés à la main n'attendent pas.
// • Limite glissante sur 30 minutes, comptée par SIM. SMS demandés à la main : tout de suite, devant les rappels, dont RP_RESERVE places
//   leur sont gardées sur l'ensemble des SIM. Au-delà de ce qu'Android accepte sans confirmation, l'autre SIM, sinon la première place libre.
'use strict';

const RP_CARTES = 'lbk-sms-cartes', RP_RESERVE = 5, RP_CT_MAX = 250, RP_CT_ALERTE = 230;
let RP_PAS = 30000; // écart entre deux rappels (0 : aucun)
const rpMois = () => D.long(D.today()).split(' ')[2]; // « janvier »
const rpDuMois = (le) => agLocal(le).slice(0, 7) === D.today().slice(0, 7);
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
  // Le numéro qui reçoit les SMS l'emporte sur un second numéro
  for (const p of AG.patients) if (p.smsSim) for (const t of [p.tel, p.tel2]) { const n = rpMobileNum(t); if (n && n !== rpMobile(p) && !m.has(n)) m.set(n, Number(p.smsSim)); }
  for (const p of AG.patients) if (p.smsSim) { const n = rpMobile(p); if (n) m.set(n, Number(p.smsSim)); }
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
// Numéros différents à qui chaque SIM a écrit ce mois-ci : SIM → ensemble de numéros (SMS partis des Baux Kinés seulement ; toutes applis : csContacts, contacts-sim.js)
function rpContacts() {
  const m = new Map(rpCartes().map((c) => [c.p, new Set()])), auj = D.today();
  const voir = (x) => {
    const s = x.rappelSms ? Number(x.rappelSmsSim) || 0 : 0;
    if (!s || x.test || !rpDuMois(x.rappelSms)) return;
    const n = rpMobileNum(x.tel || x.rappelSmsTel || rpMobile(agPatient(x.patientId)));
    if (n) (m.get(s) || m.set(s, new Set()).get(s)).add(n);
  };
  AG.envois.forEach(voir);
  for (let d = auj.slice(0, 8) + '01', fin = D.addDays(auj, 10); d <= fin; d = D.addDays(d, 1)) agRdvDuJour(d).forEach(voir); // un rappel part quelques jours au plus avant son rendez-vous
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
    if (!nb) { const c = csContacts(); nb = new Map(ok.map((x) => [x.p, c.get(x.p) || 0])); }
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
// Patients dont les SMS arrivent sur ce numéro
const rpDuNumero = (n) => AG.patients.filter((p) => rpMobile(p) === n);
// SMS parti par cette SIM : le numéro jamais contacté la garde
function rpRetenirSim(r, sim) {
  const p = agPatient(r.patientId), n = p && rpMobileNum(r.tel || rpMobile(p));
  if (!n || !sim || p.smsSim || r.test || rpCartes().length < 2 || rpEcrits().has(n)) return;
  for (const x of new Set([p, ...rpDuNumero(n)])) if (!x.smsSim) { x.smsSim = sim; x.maj = agNow(); }
}
// SIM qui approchent de la limite : [{ sim, n }]
const rpCtHauts = () => [...csContacts()].map(([sim, n]) => ({ sim, n })).filter((x) => x.n >= RP_CT_ALERTE).sort((a, b) => a.sim - b.sim);
// Une notification par SIM et par mois au passage du seuil, sur le PC relié au téléphone
const RP_CT_VU = 'lbk-sms-contacts';
function rpCtNotifs() {
  if (!AG || !RPX.smsApp || rpAilleurs()) return [];
  const mois = D.today().slice(0, 7);
  let vu; try { vu = JSON.parse(localStorage.getItem(RP_CT_VU) || 'null'); } catch { vu = null; }
  if (!vu || vu.mois !== mois || !Array.isArray(vu.sims)) vu = { mois, sims: [] };
  const l = rpCtHauts().filter((x) => !vu.sims.includes(x.sim));
  if (l.length) localStorage.setItem(RP_CT_VU, JSON.stringify({ mois, sims: [...vu.sims, ...l.map((x) => x.sim)] }));
  return l.map((x) => ({ titre: `${rpNomSim(x.sim) || 'SIM ' + x.sim} : ${x.n} contacts en ${rpMois()}`, texte: `Limite conseillée : ${RP_CT_MAX}. Les SMS partent toujours ; les nouveaux patients passent par la SIM la moins chargée.`, erreur: true }));
}

// Accusés de réception : deux SMS de suite non remis par une SIM, le numéro passe sur l'autre, pour tous les patients qui le partagent
function rpNoterRemise(r, statut) {
  const p = agPatient(r.patientId), sim = Number(r.rappelSmsSim) || 0, tel = rpMobileNum(r.tel || r.rappelSmsTel) || rpMobile(p);
  if (!sim || (!p && !tel)) return;
  const l = [...new Set([...(p ? [p] : []), ...(tel ? rpDuNumero(tel) : [])])], now = agNow();
  if (statut === 'recu') { for (const x of l) if (x.smsKo) { delete x.smsKo; x.maj = now; } return; }
  if (statut !== 'nonrecu') return;
  const autre = rpCartesOk().find((x) => x.p !== sim), n = 1 + Math.max(0, ...l.map((x) => (x.smsKo && x.smsKo.sim === sim ? x.smsKo.n : 0)));
  for (const x of l) { if (n >= 2 && autre) { x.smsSim = autre.p; delete x.smsKo; } else x.smsKo = { sim, n }; x.maj = now; }
}

// ---------------- SIM utilisée, dans les rappels ----------------
// Petit numéro encadré ; rien tant que le SMS n'est pas parti, ou si l'appli SMS n'a pas dit par quelle SIM
const rpPuceSim = (x) => { const s = x && x.rappelSms ? Number(x.rappelSmsSim) || 0 : 0; return s ? `<span class="rp-sim" title="${esc('Envoyé par ' + (rpNomSim(s) || 'SIM ' + s))}">${s}</span>` : ''; };
// SMS partis aujourd'hui, et ce mois-ci, par SIM (un SMS groupé compte une fois) : [{ sim, jour, rappels, mois }]
function rpParSim() {
  const auj = D.today(), debut = auj.slice(0, 8) + '01', m = new Map(rpCartes().map((c) => [c.p, { sim: c.p, jour: 0, rappels: 0, mois: 0 }]));
  const voir = (x, rappel) => {
    const s = x.rappelSms && !x.rappelSmsAvec ? Number(x.rappelSmsSim) || 0 : 0, d = s ? agLocal(x.rappelSms).slice(0, 10) : '';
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
  const h = $('header h2', el), l = rpParSim(), ct = csContacts(), nb = (s) => ct.get(s) || 0;
  if (!h) return;
  let s = $('.rp-sims', el);
  if (!s) h.after(s = Object.assign(document.createElement('span'), { className: 'rp-sims' }));
  s.innerHTML = l.length ? '<span class="muted small">SMS aujourd’hui</span>' + l.map((x) => `<button type="button" data-contacts-sim title="${esc(`${rpNomSim(x.sim) || 'SIM ' + x.sim}\nAujourd’hui : ${x.rappels} rappel${x.rappels > 1 ? 's' : ''}, ${x.jour - x.rappels} autre${x.jour - x.rappels > 1 ? 's' : ''} SMS\nEn ${rpMois()} : ${x.mois} SMS, ${nb(x.sim)} contacts différents (limite conseillée : ${RP_CT_MAX})`)}"><span class="rp-sim">${x.sim}</span><b>${x.jour}</b><span class="rp-ct ${nb(x.sim) >= RP_CT_ALERTE ? 'haut' : 'muted'}">${nb(x.sim)} contact${nb(x.sim) > 1 ? 's' : ''}</span></button>`).join('') + `<span class="muted small">en ${rpMois()}</span>` : '';
}

// ---------------- Limite glissante ----------------
// Une file par SIM : max (réglage), auto (part des rappels, réserve déduite), dur (ce qu'Android accepte sans confirmation)
function rpFiles() {
  const l = rpCartesOk(), file = (p, max, dur, res) => ({ p, dur, max, auto: Math.max(Math.ceil(max / 2), max - res) });
  if (!l.length) return [file(0, rpMax(), RP_LIMITE * rpSims(), RP_RESERVE)];
  return l.map((x, i) => file(x.p, rpMaxSim(), RP_LIMITE, Math.floor(RP_RESERVE / l.length) + (i < RP_RESERVE % l.length ? 1 : 0)));
}
// Chaque rappel part jusqu'à 10 secondes avant ou après son heure prévue. L'écart ne dépend que du rappel et du jour : il ne change pas
// d'un calcul à l'autre, et se retire de l'heure de départ pour retrouver l'heure prévue (rien ne s'accumule).
const rpEcart = (id) => Math.round((rpHasard(id + '|' + D.today()) * 2 - 1) * Math.min(10000, RP_PAS / 3));
// SMS partis du téléphone du cabinet dans les 30 dernières minutes : [[instant, nombre, SIM, rappel automatique, heure prévue], …]
function rpPartis(t = Date.now()) {
  const out = [], changees = rpSimsChangees(), cartes = rpCartes();
  const voir = (x) => {
    const le = x.rappelSms ? Date.parse(x.rappelSms) : 0, n = x.rappelSmsNb === undefined ? 1 : Number(x.rappelSmsNb) || 0;
    if (n && !x.rappelSmsAvec && le && le <= t + 60000 && t - le < RP_FENETRE) out.push([le, n, cartes.length ? Number(x.rappelSmsSim) || rpSimDe(x.tel || x.rappelSmsTel || rpMobile(agPatient(x.patientId)), changees, cartes) : 0, x.type !== 'sms' && !x.rappelSmsMain, le - rpEcart(x.id)]);
  };
  AG.envois.forEach(voir);
  for (let i = 0; i <= 3; i++) (AGX.jour.get(D.addDays(D.today(), i)) || []).forEach(voir);
  return out.sort((a, b) => a[0] - b[0]);
}
const rpCompteur = () => rpPartis().reduce((s, x) => s + x[1], 0);
const rpCompteurSims = () => { const l = rpPartis(), c = rpCartes(); return c.length < 2 ? '' : c.map((x) => `${rpNomSim(x.p)} : ${l.reduce((s, y) => s + (y[2] === x.p ? y[1] : 0), 0)}`).join(' · '); };

// Heure de départ de chaque SMS prêt : { id → instant }, et sa SIM dans plan.sims. À la main (SMS demandés, rappels passés devant) d'abord.
function rpPlanSms(t = Date.now(), prets = null) {
  const partis = rpPartis(t), plan = new Map(), rg = rpReglages(), files = rpFiles(), cartes = rpCartes(), changees = rpSimsChangees(), demandes = rpEnvoisSms(), attente = (prets || (rg.sms ? rpPaquetsSms(new Date(t)).aEnvoyer : [])).filter((x) => !x.avec);
  rpRepartir([...demandes.map((e) => e.tel), ...attente.map((x) => x.contact)], changees, cartes);
  plan.sims = new Map();
  const de = (id, tel, nb, main) => { const o = rpObjet(id) || {}; return { id, nb, main, sim: files.some((f) => f.p === o.sim) ? o.sim : rpSimDe(tel, changees, cartes), fixe: !!o.sim, des: Math.max(t, Date.parse(o.smsApres || '') || 0) }; };
  const l = [...demandes.map((e) => de(e.id, e.tel, rpNbSms(e.texte), true)),
    ...attente.map((x) => de(x.r.id, x.contact, rpNbSms(rpTexteSms(x, rg)), rpForce(x)))];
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
  const poser = (x, f, h) => { plan.set(x.id, h); plan.sims.set(x.id, f.p); partis.push([h, x.nb, f.p, !x.main, h - rpEcart(x.id)]); };
  for (const x of l.filter((y) => y.main)) {
    const sienne = files.find((f) => f.p === x.sim) || files[0];
    let f = sienne, h = premiere(f, x.des, x.nb, true);
    if (h > x.des && !x.fixe) for (const g of files) if (g !== sienne) { const k = premiere(g, x.des, x.nb, true); if (k < h) { f = g; h = k; } }
    poser(x, f, h);
  }
  // Rappels : dans l'ordre pour chaque SIM, un toutes les RP_PAS en tout (à rpEcart près), la SIM au repos depuis le plus longtemps d'abord
  const nbSims = files[0].p ? files.length : rpSims(), autos = partis.filter((x) => x[3]), der = (p) => Math.max(0, ...autos.filter((x) => !p || x[2] === p).map((x) => x[4]));
  let global = nbSims > 1 ? der(0) : 0;
  const attend = files.map((f) => ({ f, libre: t, der: der(f.p), l: l.filter((y) => !y.main && (files.find((g) => g.p === y.sim) || files[0]) === f) }));
  const sien = () => (files[0].p ? 2 * RP_PAS : (2 * RP_PAS) / nbSims); // une SIM seule : un par minute
  for (;;) {
    let mieux = null;
    for (const q of attend) if (q.l.length) {
      const x = q.l[0], prevu = Math.max(q.der ? q.der + sien() : 0, global ? global + RP_PAS : 0), h = premiere(q.f, Math.max(q.libre, x.des, prevu ? prevu + rpEcart(x.id) : 0), x.nb, false), rang = Math.max(prevu, prevu ? h - rpEcart(x.id) : h);
      if (!mieux || rang < mieux.rang || (rang === mieux.rang && q.der < mieux.q.der)) mieux = { q, x, h, rang };
    }
    if (!mieux) break;
    const { q, x, h } = mieux;
    q.l.shift(); q.libre = h; q.der = h - rpEcart(x.id); if (nbSims > 1) global = q.der;
    poser(x, q.f, h);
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
