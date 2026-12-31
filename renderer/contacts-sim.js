// Les Baux Kinés — contacts de chaque SIM, toutes applis confondues, comptés par le Tel SMS (dès la 1.15)
// • Le Tel SMS lit les sauvegardes de SMS du téléphone et n'envoie que des totaux par SIM et par jour, sans aucun numéro.
// • Sans ces totaux (appli plus ancienne, sauvegarde pas reliée) : compte des SMS partis d'ici (rpContacts), comme avant.
'use strict';

const CS_CLE = 'lbk-sms-comptes', CS_VIEUX = 3 * 86400000;
// { le, sims: [{ p, mois: { '2027-01': { n, plein, jours: [[jour, nouveaux, total, sms, remis, rcs]] } } }] }
function csNoter(c) {
  if (!c || !Number(c.le) || !Array.isArray(c.sims)) return;
  const nb = (v) => Math.max(0, Math.floor(Number(v)) || 0), sims = c.sims.slice(0, 5).map((s) => ({ p: nb(s.p), mois: Object.fromEntries(Object.entries(s.mois || {}).filter(([m]) => /^\d{4}-\d{2}$/.test(m)).slice(-3)
    .map(([m, x]) => [m, { n: nb(x.n), plein: /^\d{4}-\d{2}-\d{2}$/.test(x.plein || '') ? x.plein : '', jours: (Array.isArray(x.jours) ? x.jours : []).slice(0, 31).map((j) => [0, 1, 2, 3, 4, 5].map((i) => nb((j || [])[i]))) }])) }));
  const txt = JSON.stringify({ le: Number(c.le), sims });
  if (txt !== localStorage.getItem(CS_CLE)) localStorage.setItem(CS_CLE, txt);
}
function csComptes() { try { const c = JSON.parse(localStorage.getItem(CS_CLE) || 'null'); return c && Array.isArray(c.sims) ? c : null; } catch { return null; } }
// Contacts du mois par SIM : SIM → nombre. Le téléphone fait foi s'il a compté ce mois-ci
function csContacts() {
  const mois = D.today().slice(0, 7), m = new Map([...rpContacts()].map(([p, s]) => [p, s.size])), c = csComptes();
  if (c && c.sims.some((s) => s.p && s.mois[mois])) for (const p of new Set([...m.keys(), ...c.sims.map((s) => s.p)])) if (p) m.set(p, (((c.sims.find((s) => s.p === p) || {}).mois || {})[mois] || { n: 0 }).n);
  return m;
}
const csVieux = (c = csComptes()) => !!c && Date.now() - c.le > CS_VIEUX;

// ---------------- Détail par jour ----------------
function ouvrirContactsSim() {
  const c = csComptes(), mois = c ? [...new Set(c.sims.flatMap((s) => Object.keys(s.mois)))].sort().reverse() : [];
  let vu = mois[0];
  const nomMois = (m) => { const l = D.long(m + '-01').split(' '); return capitaliser(l.slice(2).join(' ')); };
  const corps = () => {
    if (!mois.length) {
      return `<p>Le compte ne porte que sur les SMS partis des Baux Kinés.</p><p class="muted">Pour compter aussi ceux des autres applications : sur le Tel SMS, <b>Réglages › Comptage des contacts</b> (version 1.15).</p>`;
    }
    return `${csVieux(c) ? `<div class="notice warn" style="margin:0 0 14px">Dernière sauvegarde lue sur le téléphone : <b>${esc(D.fr(agLocal(new Date(c.le).toISOString()).slice(0, 10)))}</b>. Les SMS des autres applications envoyés depuis ne sont pas comptés.</div>` : ''}
      ${mois.length > 1 ? `<div class="seg" style="margin-bottom:14px">${mois.map((m) => `<button type="button" class="${m === vu ? 'on' : ''}" data-csm="${m}">${esc(nomMois(m))}</button>`).join('')}</div>` : ''}
      <div class="cs-sims">${c.sims.filter((s) => s.mois[vu]).map((s) => {
    const x = s.mois[vu], haut = x.n >= RP_CT_ALERTE ? ' haut' : '';
    return `<section class="card" style="margin:0"><div class="cs-n"><strong>${esc(s.p ? rpNomSim(s.p) || 'SIM ' + s.p : 'Autre SIM')}</strong><b class="${haut}">${x.n}</b><span class="muted">/ ${RP_CT_MAX} contacts</span></div>
        <div class="cs-barre"><i class="${haut}" style="width:${Math.min(100, x.n / RP_CT_MAX * 100)}%"></i></div>
        ${x.plein ? `<p style="margin:8px 0 0"><b>250<sup>e</sup> contact : ${esc(D.dayShort(x.plein))}</b></p>` : ''}
        <table class="cs-t"><tr><th>Jour</th><th>Nouveaux</th><th>Total</th><th>SMS</th><th>Remis</th><th>RCS</th></tr>
        ${x.jours.slice().reverse().map((j) => { const d = `${vu}-${String(j[0]).padStart(2, '0')}`; return `<tr class="${x.plein && d >= x.plein ? 'plein' : ''}"><td>${esc(capitaliser(D.dayShort(d)))}</td><td><b>${j[1]}</b></td><td>${j[2]}</td><td>${j[3]}</td><td>${j[4]}</td><td>${j[5]}</td></tr>`; }).join('')}</table></section>`;
  }).join('')}</div>`;
  };
  const m = modal({ title: 'Contacts par SIM', wide: true, body: `<div id="csCorps">${corps()}</div>` });
  m.el.addEventListener('click', (e) => { const b = e.target.closest('[data-csm]'); if (b) { vu = b.dataset.csm; $('#csCorps', m.el).innerHTML = corps(); } });
}
document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('[data-contacts-sim]')) ouvrirContactsSim(); });

// ---------------- Historique du Tel SMS : patients des numéros qu'il a contactés ----------------
// Seuls les numéros demandés et connus d'ici ; une famille qui partage un portable : tous ses membres
function csNoms(tels) {
  const m = new Map();
  for (const p of AG.patients) for (const t of [p.tel, p.tel2]) { const n = rpMobileNum(t); if (n) (m.get(n) || m.set(n, []).get(n)).push(agNomPatient(p)); }
  const noms = {};
  for (const t of (Array.isArray(tels) ? tels : []).slice(0, 2000)) { const l = m.get(rpMobileNum(t)); if (l) noms[String(t)] = [...new Set(l)].slice(0, 5).join(', '); }
  return { noms };
}
