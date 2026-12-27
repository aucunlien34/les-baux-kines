// Planning des absences des titulaires : saisie, agenda (écran et PDF), liste chronologique par mois.
// Une absence saisie ici est proposée comme période quand on fait le contrat de remplacement.
// Les contrats générés comptent aussi comme absences (titulaire remplacé).
'use strict';

const PLAN_COULEURS = ['#2f6f73', '#b8673d', '#5b4e9c', '#3f7d4e', '#a63d6a', '#1f5f99', '#8a6d1d', '#c0392b', '#556b2f', '#7a4a2a'];
const MOTIFS_ABSENCE = ['Congés', 'Formation', 'Congrès', 'Maladie', 'Congé maternité', 'Congé paternité', 'Autre'];

// Couleur de chaque titulaire : celle choisie dans sa fiche, sinon la première couleur libre de la palette
function couleursTitulaires() {
  const titus = P.list('titulaire'), map = {}, prises = new Set();
  for (const t of titus) if (t.couleur) { map[t.id] = t.couleur.toLowerCase(); prises.add(map[t.id]); }
  let k = 0;
  for (const t of titus) {
    if (map[t.id]) continue;
    // Plus de titulaires que de couleurs : la palette recommence
    map[t.id] = PLAN_COULEURS.find((c) => !prises.has(c)) || PLAN_COULEURS[k % PLAN_COULEURS.length];
    prises.add(map[t.id]); k++;
  }
  return map;
}
function couleurTitulaire(id) { const p = P.get(id); return couleursTitulaires()[id] || (p && p.couleur) || PLAN_COULEURS[0]; }

// Menus déroulants : une barre de la couleur du kiné sur le côté de chaque titulaire proposé,
// et sur le côté du menu pour le titulaire choisi. Appliqué automatiquement à tous les menus.
function teinterMenus(root = document) {
  for (const sel of root.querySelectorAll('select')) {
    let n = 0;
    for (const o of sel.options) {
      const p = o.value && P.get(o.value);
      if (p && p.role === 'titulaire') { o.classList.add('opt-kine'); o.style.setProperty('--c', couleurTitulaire(p.id)); n++; }
      else if (o.classList.contains('opt-kine')) { o.classList.remove('opt-kine'); o.style.removeProperty('--c'); }
    }
    sel.classList.toggle('sel-kine', n > 0);
    const choisi = n && sel.value && P.get(sel.value);
    if (choisi && choisi.role === 'titulaire') { sel.classList.add('sel-choisi'); sel.style.setProperty('--c', couleurTitulaire(choisi.id)); }
    else { sel.classList.remove('sel-choisi'); sel.style.removeProperty('--c'); }
  }
}
function surveillerMenus() {
  let prevu = false;
  const planifier = () => { if (prevu) return; prevu = true; queueMicrotask(() => { prevu = false; try { teinterMenus(); } catch {} }); };
  new MutationObserver(planifier).observe(document.body, { childList: true, subtree: true });
  document.addEventListener('change', (e) => { if (e.target.tagName === 'SELECT') planifier(); }, true);
  planifier();
}
// « DUPONT A. »
// Affichage court (calendrier) : le surnom (titulaire ou remplaçant) s'il y en a un, sinon le prénom puis l'initiale du nom : « Paul M. »
const nomCourt = (p) => (p ? (p.surnom && p.surnom.trim()) || [p.prenom, p.nom ? p.nom.trim()[0].toUpperCase() + '.' : ''].filter(Boolean).join(' ') || '?' : '?');
// Dans un menu : deux personnes au même nom court sont distinguées par leur nom complet
const nomMenu = (p, l) => nomCourt(p) + (l.some((x) => x !== p && norm(nomCourt(x)) === norm(nomCourt(p))) ? ` (${P.label(p)})` : '');
// Personne d'un contrat enregistré : nom court de sa fiche, sinon le nom gardé dans le contrat
const nomCtr = (id, nom) => (P.get(id) ? nomCourt(P.get(id)) : nom || '');
const nomsCtr = (c) => `${nomCtr(c.titulaireId, c.titulaireNom)} / ${nomCtr(c.remplacantId, c.remplacantNom)}`;
const capFirst = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const estOuvre = (iso) => { const j = D.parse(iso).getDay(); return j >= 1 && j <= 5 && !D.holidayName(iso); };

function joursOuvres(a, b) {
  let n = 0;
  for (let d = a; d <= b; d = D.addDays(d, 1)) if (estOuvre(d)) n++;
  return n;
}

// 'total' : tous les jours ouvrés sont couverts par un contrat ; 'partiel' ; 'aucun'
// ('sans' : absence marquée « Pas de remplacement », voir periodesAbsence)
function couverture(a, contrats) {
  if (!contrats.length) return 'aucun';
  for (let d = a.debut; d <= a.fin; d = D.addDays(d, 1)) {
    if (estOuvre(d) && !contrats.some((c) => d >= c.debut && d <= c.fin)) return 'partiel';
  }
  return 'total';
}

// Périodes d'absence : absences saisies (avec les contrats qui les couvrent) + contrats sans absence saisie
function periodesAbsence(tIds, from, to) {
  const garde = (tId) => P.get(tId) && (!tIds || !tIds.length || tIds.includes(tId));
  const croise = (a, b) => a.debut <= b.fin && a.fin >= b.debut;
  const contrats = S.data.contrats.filter((c) => garde(c.titulaireId));
  const utilises = new Set();
  const out = [];
  for (const a of S.data.absences.filter((x) => garde(x.titulaireId) && x.debut && x.fin)) {
    const cs = contrats.filter((c) => c.titulaireId === a.titulaireId && croise(a, c));
    cs.forEach((c) => utilises.add(c.id));
    // pourvu : remplacement assuré par un contrat fait hors de l'application (coché dans la fiche de l'absence)
    out.push({ key: 'a' + a.id, absenceId: a.id, titulaireId: a.titulaireId, debut: a.debut, fin: a.fin, motif: a.motif || '', note: a.note || '', contrats: cs,
      // sansRemplacement : période volontairement non remplacée (ni « à remplacer », ni remplaçant affiché)
      couvert: a.sansRemplacement ? (cs.length ? 'total' : 'sans') : a.pourvu ? 'total' : couverture(a, cs), pourvu: !!a.pourvu, remplacantHors: a.pourvu ? a.remplacantHors || '' : '',
      sans: !!a.sansRemplacement });
  }
  for (const c of contrats.filter((x) => !utilises.has(x.id))) {
    out.push({ key: 'c' + c.id, contratId: c.id, titulaireId: c.titulaireId, debut: c.debut, fin: c.fin, motif: '', note: '', contrats: [c], couvert: 'total' });
  }
  const nomT = (p) => norm(nomCourt(P.get(p.titulaireId)));
  return out.filter((x) => (!from || x.fin >= from) && (!to || x.debut <= to))
    .sort((a, b) => a.debut.localeCompare(b.debut) || nomT(a).localeCompare(nomT(b)));
}

// Absence encore à remplacer (ni remplacée en entier, ni marquée « Pas de remplacement »)
const aRemplacer = (p) => p.couvert === 'aucun' || p.couvert === 'partiel';
// Absences à venir d'un titulaire qui ne sont pas encore entièrement remplacées (pour le contrat)
function absencesAVenir(tId) {
  const today = D.today();
  return periodesAbsence([tId], today, null).filter((p) => p.absenceId && aRemplacer(p));
}

function nomRemplacant(c) {
  const R = P.get(c.remplacantId);
  return R ? nomCourt(R) : c.remplacantNom || '';
}

// Liste des mois [année, mois] à partir de 'AAAA-MM'
function listeMois(debut, nb) {
  const [y, m] = debut.split('-').map(Number);
  return Array.from({ length: nb }, (_, i) => { const d = new Date(y, m - 1 + i, 1); return [d.getFullYear(), d.getMonth()]; });
}
const bornesMois = (mois) => {
  const [y0, m0] = mois[0], [y1, m1] = mois[mois.length - 1];
  return [D.iso(new Date(y0, m0, 1)), D.iso(new Date(y1, m1 + 1, 0))];
};

// Nombre maximal d'absences le même jour ouvré (choix automatique de la mise en page PDF)
function maxSimultane(periodes, from, to) {
  let max = 0;
  for (let d = from; d <= to; d = D.addDays(d, 1)) {
    if (!estOuvre(d)) continue;
    const n = periodes.filter((p) => d >= p.debut && d <= p.fin).length;
    if (n > max) max = n;
  }
  return max;
}

// --------------------------------------------------------------------
// Rendu HTML commun à l'écran et au PDF
// --------------------------------------------------------------------
const PLAN_CSS = `
.pl-mois { display: flex; flex-direction: column; min-height: 0; }
.pl-titre { font-family: Georgia, serif; font-size: 17px; font-weight: 600; margin: 0 0 6px; }
.pl-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)) repeat(2, minmax(0, .32fr)); border-top: 1px solid #d9d2c6; border-left: 1px solid #d9d2c6; }
.pl-h { font-size: 11px; font-weight: 600; color: #6b655c; text-align: center; padding: 3px 0; background: #f3efe8; border-right: 1px solid #d9d2c6; border-bottom: 1px solid #d9d2c6; }
.pl-c { border-right: 1px solid #d9d2c6; border-bottom: 1px solid #d9d2c6; padding: 2px 3px; overflow: hidden; min-height: 0; display: flex; flex-direction: column; gap: 2px; }
.pl-c.pl-we { background: #f1ede6; padding: 2px; }
.pl-c.pl-we .pl-n { font-weight: 400; color: #8a8378; flex-direction: column; gap: 0; }
.pl-c.pl-we .pl-f { font-size: 8px; line-height: 1.1; white-space: normal; }
.pl-h.pl-hwe { font-weight: 400; }
.pl-c.pl-hol { background: #f9ece3; }
.pl-c.pl-out { background: #fbfaf8; }
.pl-c.pl-vac { box-shadow: inset 0 3px 0 #6fa8cf; }
.pl-v { font-size: 9px; font-weight: 400; color: #3d7ea6; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pl-leg i.pl-vacleg { background: #fff; border: 1px solid #d9d2c6; border-top: 3px solid #6fa8cf; height: 7px; }
.pl-n { font-size: 11px; font-weight: 600; color: #4a453f; display: flex; gap: 4px; align-items: baseline; white-space: nowrap; overflow: hidden; }
.pl-f { font-size: 9px; font-weight: 400; color: #b8673d; overflow: hidden; text-overflow: ellipsis; }
.pl-ev { --c: #2f6f73; background: var(--c); color: #fff; border: 1px solid var(--c); border-radius: 3px; font-size: 10px; line-height: 1.25; padding: 0 3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pl-ev span { opacity: .9; font-weight: 400; }
.pl-ev.pl-nr { background: color-mix(in srgb, var(--c) 13%, white); color: var(--c); border-style: dashed; }
.pl-ev.pl-sans { background: #fff; color: var(--c); border-left-width: 4px; }
.pl-leg i.pl-sans { background: #fff; border-left-width: 4px; }
.pl-more { font-size: 9px; color: #6b655c; }
.pl-leg { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 11px; color: #4a453f; align-items: center; }
.pl-leg i { display: inline-block; width: 12px; height: 10px; border-radius: 2px; background: var(--c); border: 1px solid var(--c); vertical-align: -1px; margin-right: 4px; }
.pl-leg i.pl-nr { background: color-mix(in srgb, var(--c) 13%, white); border-style: dashed; }
.pl-lm h2 { font-family: Georgia, serif; font-size: 17px; margin: 16px 0 6px; }
.pl-lt { width: 100%; border-collapse: collapse; font-size: 12px; }
.pl-lt th { text-align: left; font-size: 11px; color: #6b655c; font-weight: 600; border-bottom: 1px solid #d9d2c6; padding: 4px 6px; }
.pl-lt td { border-bottom: 1px solid #ebe5db; padding: 5px 6px; vertical-align: top; }
.pl-lt tr { break-inside: avoid; }
.pl-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: var(--c); margin-right: 6px; }
.pl-nonr { color: #a63d32; font-weight: 600; }
.pl-part { color: #a86a12; font-weight: 600; }
.pl-vide { color: #6b655c; font-style: italic; margin: 4px 0; font-size: 12px; }
`;
(function () { const s = document.createElement('style'); s.textContent = PLAN_CSS; document.head.appendChild(s); })();

function moisHTML(y, m, periodes, { maxParJour = 4, ecran = false } = {}) {
  // Semaine complète : lundi → vendredi en colonnes normales, samedi et dimanche en colonnes étroites
  // (numéro du jour et férié seulement : ni absences, ni remplacements, ni vacances, pas de clic).
  // Une semaine dont seul le week-end appartient au mois (ex. sam. 1er et dim. 2 mai 2027) est réduite.
  const nbJ = new Date(y, m + 1, 0).getDate();
  const jours = [];
  for (let d = 1; d <= nbJ; d++) jours.push([d, (new Date(y, m, d).getDay() + 6) % 7]);
  const decal = jours[0][1];
  const semaines = Math.ceil((decal + nbJ) / 7);
  const ouvre = (s) => jours.some(([d, col]) => col < 5 && Math.floor((decal + d - 1) / 7) === s);
  const rangs = Array.from({ length: semaines }, (_, s) => (ouvre(s) ? 'minmax(0, 1fr)' : ecran ? 'auto' : 'minmax(0, .3fr)'));
  const premierOuvre = (jours.find(([, col]) => col < 5) || [0])[0];
  const today = D.today(), feries = D.holidays(y);
  const mini = (i) => (ouvre(Math.floor(i / 7)) ? '' : ' pl-mini');
  const vide = (i) => `<div class="pl-c pl-out${i % 7 >= 5 ? ' pl-we' : ''}${mini(i)}"></div>`;
  let cells = '';
  for (let i = 0; i < decal; i++) cells += vide(i);
  for (const [d, col] of jours) {
    const iso = D.iso(new Date(y, m, d));
    if (col >= 5) {
      cells += `<div class="pl-c pl-we${mini(decal + d - 1)}"${feries[iso] ? ` title="${esc(feries[iso])}"` : ''}><div class="pl-n">${d}${feries[iso] ? `<span class="pl-f">${esc(feries[iso])}</span>` : ''}</div></div>`;
      continue;
    }
    const premierAffiche = d === premierOuvre;
    const evs = periodes.filter((p) => iso >= p.debut && iso <= p.fin);
    const vac = D.vacance(iso);
    // Nom des vacances : premier jour affiché du mois, chaque lundi, ou début en semaine
    const vacNom = vac && (iso === vac.debut || premierAffiche || col === 0) ? (vac.nom.startsWith('Pont') ? vac.nom : 'Vacances : ' + vac.nom) : '';
    const montres = evs.length > maxParJour ? evs.slice(0, maxParJour - 1) : evs;
    cells += `<div class="pl-c ${feries[iso] ? 'pl-hol' : ''} ${vac ? 'pl-vac' : ''} ${ecran && iso === today ? 'pl-today' : ''}" data-day="${iso}"${vac ? ` title="Vacances scolaires zone C : ${esc(vac.nom)} (${esc(D.range(vac.debut, vac.fin))})"` : ''}>
      <div class="pl-n">${d}${feries[iso] ? `<span class="pl-f">${esc(feries[iso])}</span>` : vacNom ? `<span class="pl-v">${esc(vacNom)}</span>` : ''}</div>
      ${montres.map((p) => {
        const T = P.get(p.titulaireId);
        const c = p.contrats.find((x) => iso >= x.debut && iso <= x.fin);
        const hors = !c && p.pourvu; // pourvu hors application
        const sans = !c && p.sans; // pas de remplacement prévu : le nom seul, sans « non remplacé »
        const etat = c ? 'remplacé par ' + nomRemplacant(c) : sans ? 'pas de remplacement' : hors ? 'remplacé' + (p.remplacantHors ? ' par ' + p.remplacantHors : '') + ' (contrat hors application)' : 'non remplacé';
        const titre = `${nomCourt(T)}${p.motif ? ' — ' + p.motif : ''} — ${D.range(p.debut, p.fin)} — ${etat}`;
        const qui = c ? nomRemplacant(c) : hors ? p.remplacantHors : '';
        return `<div class="pl-ev ${c || hors ? '' : sans ? 'pl-sans' : 'pl-nr'}" style="--c:${couleurTitulaire(p.titulaireId)}" data-key="${p.key}" title="${esc(titre)}"><b>${esc(nomCourt(T))}</b>${qui ? ` <span>› ${esc(qui)}</span>` : hors ? ' <span>✓</span>' : ''}</div>`;
      }).join('')}
      ${evs.length > montres.length ? `<div class="pl-more">+ ${evs.length - montres.length} autre${evs.length - montres.length > 1 ? 's' : ''}</div>` : ''}
    </div>`;
  }
  for (let i = decal + nbJ; i < semaines * 7; i++) cells += vide(i);
  return `<div class="pl-mois">
      <div class="pl-titre">${capFirst(MOIS[m])} ${y}</div>
      <div class="pl-grid" style="grid-template-rows:auto ${rangs.join(' ')}">
        ${['Lun', 'Mar', 'Mer', 'Jeu', 'Ven'].map((j) => `<div class="pl-h">${j}</div>`).join('')}<div class="pl-h pl-hwe">Sam</div><div class="pl-h pl-hwe">Dim</div>
        ${cells}
      </div></div>`;
}

function legendeHTML(tIds) {
  const titus = P.list('titulaire', { court: true }).filter((t) => !tIds.length || tIds.includes(t.id));
  return `<div class="pl-leg">
    ${titus.map((t) => `<span><i style="--c:${couleurTitulaire(t.id)}"></i>${esc(nomCourt(t))}</span>`).join('')}
    <span><i style="--c:#6b655c"></i>remplacé (› remplaçant)</span>
    <span><i class="pl-nr" style="--c:#6b655c"></i>non remplacé</span>
    <span><i class="pl-sans" style="--c:#6b655c"></i>pas de remplacement</span>
    <span><i class="pl-vacleg"></i>vacances scolaires (zone C)</span></div>`;
}

function etatRemplacement(p) {
  if (p.couvert === 'sans') return '<span class="muted">Pas de remplacement</span>';
  if (p.pourvu) {
    const noms = [...new Set([...p.contrats.map(nomRemplacant), p.remplacantHors].filter(Boolean))].map(esc).join(', ');
    return `${noms || 'Pourvu'} <span class="muted small">(contrat hors application)</span>`;
  }
  if (p.couvert === 'aucun') return '<span class="pl-nonr">Non remplacé</span>';
  const noms = [...new Set(p.contrats.map(nomRemplacant))].map(esc).join(', ');
  return p.couvert === 'partiel' ? `<span class="pl-part">En partie</span> : ${noms}` : noms;
}

function listeHTML(mois, periodes, { ecran = false } = {}) {
  return mois.map(([y, m]) => {
    const a = D.iso(new Date(y, m, 1)), b = D.iso(new Date(y, m + 1, 0));
    const ps = periodes.filter((p) => p.debut <= b && p.fin >= a);
    return `<div class="pl-lm"><h2>${capFirst(MOIS[m])} ${y}</h2>
      ${ps.length ? `<table class="pl-lt"><thead><tr><th>Titulaire</th><th>Période</th><th>Durée</th><th>Motif</th><th>Remplacement</th>${ecran ? '<th></th>' : ''}</tr></thead><tbody>
        ${ps.map((p) => {
          const T = P.get(p.titulaireId), n = joursOuvres(p.debut, p.fin);
          return `<tr>
            <td><i class="pl-dot" style="--c:${couleurTitulaire(p.titulaireId)}"></i><b>${esc(nomCourt(T))}</b></td>
            <td>${esc(D.range(p.debut, p.fin))}${p.debut < a ? ' <i class="muted">(suite)</i>' : ''}</td>
            <td>${n} jour${n > 1 ? 's' : ''} ouvré${n > 1 ? 's' : ''}</td>
            <td>${esc(p.motif || '—')}${p.note ? `<div class="muted small">${esc(p.note)}</div>` : ''}</td>
            <td>${etatRemplacement(p)}</td>
            ${ecran ? `<td><div class="acts">
              ${p.absenceId ? `<button class="btn sm" data-absedit="${p.absenceId}">Modifier</button>` : ''}
              ${p.absenceId && aRemplacer(p) ? `<button class="btn sm" data-abscontrat="${p.absenceId}">Faire le contrat</button>` : ''}
              ${p.contrats.length === 1 ? `<button class="btn sm" data-abspdf="${p.contrats[0].id}">Contrat PDF</button>` : ''}
            </div></td>` : ''}</tr>`;
        }).join('')}</tbody></table>` : '<p class="pl-vide">Aucune absence.</p>'}</div>`;
  }).join('');
}

// --------------------------------------------------------------------
// PDF
// --------------------------------------------------------------------
function docPDF(corps, extraCss = '') {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    html, body { margin: 0; font-family: 'Segoe UI', Arial, sans-serif; color: #2a2825; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    ${PLAN_CSS}
    .pl-entete { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; margin-bottom: 4px; }
    .pl-entete b { font-family: Georgia, serif; font-size: 15px; }
    .pl-entete span { font-size: 10px; color: #6b655c; }
    ${extraCss}
  </style></head><body>${corps}</body></html>`;
}

function agendaPDFHTML({ mois, periodes, parPage, titre, sousTitre, tIds }) {
  // Hauteur utile d'une page A4 (marges réduites) : portrait 2 mois, paysage 1 mois
  const hauteur = parPage === 2 ? 268 : 180;
  const pages = [];
  for (let i = 0; i < mois.length; i += parPage) pages.push(mois.slice(i, i + parPage));
  const corps = pages.map((ms) => `
    <section class="pl-page" style="height:${hauteur}mm">
      <div class="pl-entete"><b>${esc(titre)}</b><span>${esc(sousTitre)}</span></div>
      ${legendeHTML(tIds)}
      ${ms.map(([y, m]) => moisHTML(y, m, periodes, { maxParJour: parPage === 2 ? 4 : 7 })).join('')}
    </section>`).join('');
  return docPDF(corps, `
    .pl-page { display: flex; flex-direction: column; gap: 6px; overflow: hidden; break-after: page; }
    .pl-page:last-child { break-after: auto; }
    .pl-mois { flex: 1 1 0; }
    .pl-grid { flex: 1 1 0; min-height: 0; }
    .pl-titre { font-size: 14px; margin: 4px 0 3px; }
    .pl-ev { font-size: ${parPage === 2 ? 8 : 9.5}px; }
    .pl-n { font-size: 9px; }
    .pl-h { font-size: 9px; padding: 2px 0; }
    .pl-leg { font-size: 9px; }`);
}

function listePDFHTML({ mois, periodes, titre, sousTitre, tIds }) {
  return docPDF(`<div class="pl-entete"><b>${esc(titre)}</b><span>${esc(sousTitre)}</span></div>${legendeHTML(tIds)}${listeHTML(mois, periodes)}`,
    '.pl-lm { break-inside: auto; } .pl-lm h2 { break-after: avoid; } .pl-lt { font-size: 11px; }');
}

// Demande la période du PDF (mois de début et de fin), proposée d'après l'affichage
function demanderPeriodePDF(type) {
  const st = S.plan;
  const fin = listeMois(st.debut, st.nb).pop();
  const finTxt = `${fin[0]}-${String(fin[1] + 1).padStart(2, '0')}`;
  return new Promise((resolve) => {
    let done = false;
    const m = modal({
      title: type === 'agenda' ? 'Agenda PDF : période' : 'Liste PDF : période',
      body: `<div class="grid2">
          <label class="field"><span>Du mois</span><input type="month" id="pdfDu" value="${st.debut}"></label>
          <label class="field"><span>Au mois (inclus)</span><input type="month" id="pdfAu" value="${finTxt}"></label>
        </div>
        ${type === 'agenda' ? `<label class="field" style="margin-top:12px"><span>Mise en page</span>
          <select id="pdfFormat">
            <option value="auto" ${st.format === 'auto' ? 'selected' : ''}>Automatique</option>
            <option value="2" ${st.format === '2' ? 'selected' : ''}>2 mois par page</option>
            <option value="1" ${st.format === '1' ? 'selected' : ''}>1 mois par page</option></select></label>` : ''}
        <p class="hint" id="pdfInfo" style="margin-top:10px"></p>`,
      footer: '<button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Générer le PDF</button>',
      onClose: () => { if (!done) resolve(null); },
    });
    const du = $('#pdfDu', m.el), au = $('#pdfAu', m.el), info = $('#pdfInfo', m.el), okBtn = $('[data-ok]', m.el);
    const nbMois = () => {
      if (!du.value || !au.value) return 0;
      const [y0, m0] = du.value.split('-').map(Number), [y1, m1] = au.value.split('-').map(Number);
      return (y1 - y0) * 12 + (m1 - m0) + 1;
    };
    const maj = () => {
      const n = nbMois();
      okBtn.disabled = n < 1 || n > 36;
      info.textContent = n < 1 ? 'Le mois de fin doit être après le mois de début.' : n > 36 ? 'Au plus 36 mois.' : `${n} mois.`;
    };
    du.oninput = au.oninput = maj; maj();
    $('[data-c]', m.el).onclick = () => m.close();
    okBtn.onclick = () => {
      done = true;
      const r = { debut: du.value, nb: nbMois(), format: type === 'agenda' ? $('#pdfFormat', m.el).value : st.format };
      m.close(); resolve(r);
    };
  });
}

async function planningPDF(type) {
  const choix = await demanderPeriodePDF(type);
  if (!choix) return;
  const st = { ...S.plan, ...choix };
  if (type === 'agenda') S.plan.format = choix.format;
  const mois = listeMois(st.debut, st.nb);
  const [from, to] = bornesMois(mois);
  const periodes = periodesAbsence(st.tIds, from, to);
  const parPage = st.format === 'auto' ? (mois.length > 1 && maxSimultane(periodes, from, to) <= 4 ? 2 : 1) : Number(st.format);
  const [y0, m0] = mois[0], [y1, m1] = mois[mois.length - 1];
  const periodeTxt = mois.length > 1 ? `${MOIS[m0]} ${y0} à ${MOIS[m1]} ${y1}` : `${MOIS[m0]} ${y0}`;
  const qui = st.tIds.length ? st.tIds.map((id) => nomCourt(P.get(id))).join(', ') : 'tous les titulaires';
  const titre = `${type === 'agenda' ? 'Planning des absences' : 'Absences par mois'} — ${periodeTxt}`;
  const sousTitre = `${capFirst(qui)} · édité le ${D.fr(D.today())}`;
  const html = type === 'agenda'
    ? agendaPDFHTML({ mois, periodes, parPage, titre, sousTitre, tIds: st.tIds })
    : listePDFHTML({ mois, periodes, titre, sousTitre, tIds: st.tIds });
  const base = S.data.settings.rootDir || `${S.info.documents}\\Les Baux Kinés`;
  const dir = (await api.resolvePath({ baseDir: base, subDir: 'Planning', fileName: 'x.pdf' })).dir;
  const fileName = cleanName(`${type === 'agenda' ? 'Planning des absences' : 'Absences par mois'} - ${periodeTxt}${st.tIds.length === 1 ? ' - ' + P.label(P.get(st.tIds[0])) : ''}`) + '.pdf';
  try {
    const res = await api.generatePdf({
      html, dir, fileName, mode: 'replace', open: true, compact: true,
      landscape: type === 'agenda' && parPage === 1,
      footer: `Les Baux Kinés — ${titre}`,
    });
    if (!res.ok) { if (!res.canceled) toast(res.error || 'La génération a échoué.', 'err'); return; }
    toast(`PDF enregistré${type === 'agenda' ? ` (${parPage === 2 ? '2 mois' : '1 mois'} par page)` : ''}.`, 'ok', [['Ouvrir', () => api.openPath(res.path)], ['Dossier', () => api.showItem(res.path)]]);
  } catch (e) { toast('Erreur : ' + e.message, 'err'); }
}

// --------------------------------------------------------------------
// Écran
// --------------------------------------------------------------------
function renderPlanning(main) {
  const st = S.plan || (S.plan = { tIds: [], debut: D.today().slice(0, 7), nb: 12, vue: 'agenda', format: 'auto' });
  const titus = P.list('titulaire', { court: true });
  st.tIds = st.tIds.filter((id) => P.get(id)).slice(0, 1); // un seul titulaire (menu déroulant) ou tous
  const mois = listeMois(st.debut, st.nb);
  const [from, to] = bornesMois(mois);
  const periodes = periodesAbsence(st.tIds, from, to);
  main.innerHTML = `
    <div class="page">
      <div class="page-head">
        <div><h1>Planning des absences</h1>
          <div class="muted aide" style="margin-top:4px">Les absences saisies ici sont proposées au moment de faire le contrat de remplacement. Cliquez sur un jour pour ajouter une absence.</div></div>
        <button class="btn primary" data-addabs ${titus.length ? '' : 'disabled'}>+ Nouvelle absence</button>
      </div>
      ${bandeauConflitsHTML()}
      ${titus.length ? '' : '<div class="notice info" style="margin-bottom:14px">Ajoutez d’abord des titulaires dans l’annuaire.</div>'}
      <div class="card" style="margin-bottom:14px">
        <div class="row" style="flex-wrap:wrap"><label class="muted small" for="plTitu">Titulaire :</label>
          <select id="plTitu" style="width:auto;min-width:240px;max-width:380px;flex:0 1 380px">
            <option value="">Tous les titulaires</option>
            ${titus.map((t) => `<option value="${t.id}" ${st.tIds.length === 1 && st.tIds[0] === t.id ? 'selected' : ''}>${esc(nomMenu(t, titus))}</option>`).join('')}
          </select></div>
        <div class="row" style="flex-wrap:wrap;margin-top:12px;gap:10px">
          <div class="row" style="gap:4px"><button class="icon-btn" data-mshift="-1" title="Mois précédent">‹</button>
            <input type="month" id="plDebut" value="${st.debut}" style="width:auto">
            <button class="icon-btn" data-mshift="1" title="Mois suivant">›</button></div>
          <select id="plNb" style="width:auto">${[1, 2, 3, 4, 6, 12].map((n) => `<option value="${n}" ${n === st.nb ? 'selected' : ''}>sur ${n} mois</option>`).join('')}</select>
          <div class="tabs"><button class="${st.vue === 'agenda' ? 'on' : ''}" data-vue="agenda">Agenda</button><button class="${st.vue === 'liste' ? 'on' : ''}" data-vue="liste">Liste par mois</button></div>
          <span style="flex:1"></span>
          <button class="btn" data-pdf="agenda">Agenda PDF</button>
          <button class="btn" data-pdf="liste">Liste PDF</button>
        </div>
      </div>
      ${st.vue === 'agenda' ? `<div style="margin-bottom:10px">${legendeHTML(st.tIds)}</div>
        <div class="pl-ecran">${mois.map(([y, m]) => moisHTML(y, m, periodes, { ecran: true, maxParJour: 6 })).join('')}</div>`
      : `<div class="card pl-ecran-liste">${listeHTML(mois, periodes, { ecran: true })}</div>`}
    </div>`;

  $('#plTitu', main).onchange = (e) => { st.tIds = e.target.value ? [e.target.value] : []; render(); };
  $$('[data-mshift]', main).forEach((b) => b.onclick = () => {
    const [y, m] = st.debut.split('-').map(Number);
    st.debut = D.iso(new Date(y, m - 1 + Number(b.dataset.mshift), 1)).slice(0, 7);
    render();
  });
  $('#plDebut').onchange = (e) => { if (e.target.value) { st.debut = e.target.value; render(); } };
  $('#plNb').onchange = (e) => { st.nb = Number(e.target.value); render(); };
  $$('[data-vue]', main).forEach((b) => b.onclick = () => { st.vue = b.dataset.vue; render(); });
  $$('[data-pdf]', main).forEach((b) => b.onclick = async () => {
    b.disabled = true;
    try { await planningPDF(b.dataset.pdf); } finally { b.disabled = false; }
  });
  $('[data-addabs]', main).onclick = () => openAbsenceEditor(null, { titulaireId: st.tIds.length === 1 ? st.tIds[0] : '' });

  // Agenda : clic sur un jour = nouvelle absence ; clic sur une absence = modifier
  $$('.pl-ecran [data-day]', main).forEach((c) => c.onclick = (e) => {
    if (!titus.length) return;
    const ev = e.target.closest('[data-key]');
    if (ev) {
      const p = periodes.find((x) => x.key === ev.dataset.key);
      if (p && p.absenceId) return openAbsenceEditor(S.data.absences.find((a) => a.id === p.absenceId));
      if (p && p.contratId) return openContratFile(S.data.contrats.find((x) => x.id === p.contratId));
      return;
    }
    openAbsenceEditor(null, { debut: c.dataset.day, titulaireId: st.tIds.length === 1 ? st.tIds[0] : '' });
  });
  $$('[data-absedit]', main).forEach((b) => b.onclick = () => openAbsenceEditor(S.data.absences.find((a) => a.id === b.dataset.absedit)));
  $$('[data-abscontrat]', main).forEach((b) => b.onclick = () => {
    const a = S.data.absences.find((x) => x.id === b.dataset.abscontrat);
    go('contrat', { reset: true, titulaireId: a.titulaireId, debut: a.debut, fin: a.fin });
  });
  $$('[data-abspdf]', main).forEach((b) => b.onclick = () => openContratFile(S.data.contrats.find((x) => x.id === b.dataset.abspdf)));
}

// --------------------------------------------------------------------
// Signalement : un remplaçant qui remplace deux titulaires en même temps (permis, mais toujours signalé).
// Engagements = contrats de l'application + absences « pourvues hors application » dont le remplaçant est nommé.
// Le remplaçant est reconnu par sa fiche, ou par son nom (nom complet, « NOM Prénom », « Prénom N. » ou surnom).
// --------------------------------------------------------------------
function cleRemplacant(id, nom) {
  if (id && P.get(id)) return 'id:' + id;
  const n = norm(nom || '').trim();
  if (!n) return '';
  const r = P.list('remplacant').find((p) => [P.display(p), P.label(p), nomCourt(p), p.surnom].some((x) => x && norm(x).trim() === n));
  return r ? 'id:' + r.id : 'nom:' + n;
}
function nomDeCle(cle, defaut) { const p = cle.startsWith('id:') && P.get(cle.slice(3)); return p ? nomCourt(p) : defaut; }
function engagementsRemplacants() {
  const out = S.data.contrats.filter((c) => c.debut && c.fin).map((c) => ({ cle: cleRemplacant(c.remplacantId, c.remplacantNom), nom: c.remplacantNom, titulaireId: c.titulaireId, debut: c.debut, fin: c.fin, contratId: c.id, quoi: 'contrat' }));
  for (const a of S.data.absences) {
    if (a.pourvu && a.remplacantHors && a.debut && a.fin) out.push({ cle: cleRemplacant('', a.remplacantHors), nom: a.remplacantHors, titulaireId: a.titulaireId, debut: a.debut, fin: a.fin, absenceId: a.id, quoi: 'hors' });
  }
  return out.filter((e) => e.cle);
}
const croiseEng = (x, y) => x.cle === y.cle && x.titulaireId !== y.titulaireId && x.debut <= y.fin && x.fin >= y.debut;
const communes = (x, y) => [x.debut > y.debut ? x.debut : y.debut, x.fin < y.fin ? x.fin : y.fin];
// Conflits d'un engagement (contrat en préparation, absence pourvue) avec tous les autres
function conflitsPour(e) {
  if (!e.cle || !e.debut || !e.fin) return [];
  return engagementsRemplacants().filter((x) => croiseEng(e, x) && !(e.absenceId && x.absenceId === e.absenceId) && !(e.contratId && x.contratId === e.contratId))
    .map((x) => { const [de, a] = communes(e, x); return { ...x, de, a }; });
}
// Tous les conflits qui ne sont pas encore passés (bandeau de l'accueil et du planning)
function conflitsRemplacants(depuis = D.today()) {
  const l = engagementsRemplacants(), out = [];
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const x = l[i], y = l[j];
    if (!croiseEng(x, y)) continue;
    const [de, a] = communes(x, y);
    if (a < depuis) continue;
    const [p, q] = x.debut <= y.debut ? [x, y] : [y, x];
    out.push({ nom: nomDeCle(x.cle, x.nom), x: p, y: q, de, a });
  }
  return out.sort((p, q) => p.de.localeCompare(q.de));
}
const nomTitu = (id) => { const t = P.get(id); return t ? nomCourt(t) : 'un titulaire'; };
const quandCommun = (de, a) => (de === a ? 'le ' + D.fr(de) : 'du ' + D.fr(de) + ' au ' + D.fr(a));
const engTexte = (e) => `<b>${esc(nomTitu(e.titulaireId))}</b> (${esc(D.range(e.debut, e.fin))}${e.quoi === 'hors' ? ', contrat hors application' : ''})`;
function texteConflit(k) {
  return `<b>${esc(k.nom)}</b> remplace à la fois ${engTexte(k.x)} et ${engTexte(k.y)} — en même temps ${esc(quandCommun(k.de, k.a))}`;
}
function bandeauConflitsHTML() {
  const l = conflitsRemplacants();
  if (!l.length) return '';
  return `<div class="notice alerte" style="margin:0 0 14px"><b>⚠ Remplaçant chez deux titulaires en même temps${l.length > 1 ? ' (' + l.length + ' cas)' : ''}</b> <span style="font-weight:400">(à vérifier)</span>
    <ul class="warnlist">${l.map((k) => `<li>${texteConflit(k)}</li>`).join('')}</ul></div>`;
}
// Texte d'alerte pour un engagement en préparation (contrat ou absence pourvue)
function alerteConflitsHTML(nom, conflits) {
  return `<b>⚠ ${esc(nom)} remplace aussi un autre titulaire sur cette période :</b>
    <ul class="warnlist">${conflits.map((k) => `<li>${engTexte(k)} — en même temps ${esc(quandCommun(k.de, k.a))}</li>`).join('')}</ul>`;
}

// Contrat retiré de l'historique (erreur, coquille) : sa période reste au planning des absences.
// Les jours ouvrés qui ne sont couverts par aucune absence saisie deviennent des absences.
function garderAbsence(c) {
  if (!c || !c.titulaireId || !c.debut || !c.fin) return 0;
  const abs = S.data.absences.filter((a) => a.titulaireId === c.titulaireId && a.debut && a.fin);
  const libre = (d) => estOuvre(d) && !abs.some((a) => d >= a.debut && d <= a.fin);
  let n = 0, debut = null, fin = null;
  const ajouter = () => {
    if (!debut) return;
    S.data.absences.push({ id: uid(), titulaireId: c.titulaireId, debut, fin: finVendredi(debut, fin), motif: '', note: '' });
    n++; debut = fin = null;
  };
  for (let d = c.debut; d <= c.fin; d = D.addDays(d, 1)) {
    if (libre(d)) { if (!debut) debut = d; fin = d; }
    else if (estOuvre(d) || abs.some((a) => d >= a.debut && d <= a.fin)) ajouter(); // week-ends et fériés ne coupent pas la période
  }
  ajouter();
  return n;
}

// Absence qui se termine un samedi ou un dimanche : fin ramenée au vendredi
// (sauf si l'absence ne compte que des jours de week-end)
function finVendredi(debut, fin) {
  if (!debut || !fin) return fin;
  const j = D.parse(fin).getDay();
  if (j !== 6 && j !== 0) return fin;
  const v = D.addDays(fin, j === 6 ? -1 : -2);
  return v >= debut ? v : fin;
}

function openAbsenceEditor(abs, defaults = {}) {
  const isNew = !abs;
  const a = abs ? { ...abs } : { id: uid(), titulaireId: defaults.titulaireId || '', debut: defaults.debut || '', fin: defaults.fin || defaults.debut || '', motif: 'Congés', note: '' };
  const titus = P.list('titulaire', { court: true });
  const m = modal({
    title: isNew ? 'Nouvelle absence' : 'Absence', saisie: true,
    body: `
      <div class="grid2">
        <label class="field full"><span>Titulaire absent</span>
          <select id="abT"><option value="">— Choisir —</option>${titus.map((t) => `<option value="${t.id}" ${t.id === a.titulaireId ? 'selected' : ''}>${esc(nomMenu(t, titus))}</option>`).join('')}</select></label>
        <div class="field full"><span>Période</span><div id="abSum" class="muted"></div><div id="abCal"></div></div>
        <label class="field"><span>Début</span><input type="date" id="abDebut" value="${esc(a.debut)}"></label>
        <label class="field"><span>Fin</span><input type="date" id="abFin" value="${esc(a.fin)}"></label>
        <label class="field"><span>Motif</span><input type="text" id="abMotif" list="motifs-abs" value="${esc(a.motif)}"></label>
        <label class="field"><span>Note <span class="hint">(facultative)</span></span><input type="text" id="abNote" value="${esc(a.note)}"></label>
        <label class="check full"><input type="checkbox" id="abSans" ${a.sansRemplacement ? 'checked' : ''}><span><b>Pas de remplacement</b> — cette période ne sera pas remplacée (elle n’apparaît plus « à remplacer »)</span></label>
        <label class="check full"><input type="checkbox" id="abPourvu" ${a.pourvu ? 'checked' : ''}><span><b>Remplacement pourvu</b> — le contrat a été fait en dehors de l’application</span></label>
        <label class="field full" id="abRemplBloc" ${a.pourvu ? '' : 'hidden'}><span>Remplaçant <span class="hint">(facultatif)</span></span>
          <input type="text" id="abRempl" list="rempl-abs" value="${esc(a.remplacantHors || '')}" placeholder="Nom du remplaçant"></label>
        <datalist id="rempl-abs">${P.list('remplacant').map((r) => `<option value="${esc(P.display(r))}">`).join('')}</datalist>
        <datalist id="motifs-abs">${MOTIFS_ABSENCE.map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
      </div>`,
    footer: `${isNew ? '' : '<button class="btn danger" data-del style="margin-right:auto">Supprimer</button><button class="btn" data-contrat>Faire le contrat</button>'}
      <button class="btn" data-cancel>Annuler</button><button class="btn primary" data-save>Enregistrer</button>`,
  });
  const sum = () => { $('#abSum', m.el).textContent = a.debut ? `${capFirst(D.range(a.debut, a.fin || null))}${a.fin ? ` — ${joursOuvres(a.debut, a.fin)} jour(s) ouvré(s)` : ''}` : 'Cliquez sur le premier puis sur le dernier jour d’absence.'; };
  // Depuis 1.8.9 : une absence peut commencer ou finir un samedi ou un dimanche (plus de retour au vendredi)
  const busy = () => (a.titulaireId ? S.data.contrats.filter((c) => c.titulaireId === a.titulaireId).map((c) => ({ debut: c.debut, fin: c.fin, label: nomRemplacant(c) })) : []);
  let enCours = false;
  const cal = new RangeCalendar($('#abCal', m.el), {
    start: a.debut || null, end: a.fin || null, busy: busy(),
    onChange: (d1, d2) => { if (enCours) return; a.debut = d1 || ''; a.fin = d2 || ''; $('#abDebut', m.el).value = a.debut; $('#abFin', m.el).value = a.fin; sum(); },
  });
  sum();
  $('#abT', m.el).onchange = (e) => { a.titulaireId = e.target.value; cal.setBusy(busy()); };
  $('#abDebut', m.el).onchange = (e) => { a.debut = e.target.value; if (a.fin && a.fin < a.debut) a.fin = a.debut; $('#abFin', m.el).value = a.fin; enCours = true; try { cal.set(a.debut || null, a.fin || null); } finally { enCours = false; } sum(); };
  $('#abFin', m.el).onchange = (e) => { a.fin = e.target.value; enCours = true; try { cal.set(a.debut || null, a.fin || null); } finally { enCours = false; } sum(); };
  $('#abPourvu', m.el).onchange = (e) => { $('#abRemplBloc', m.el).hidden = !e.target.checked; if (e.target.checked) { $('#abSans', m.el).checked = false; $('#abRempl', m.el).focus(); } };
  // « Pas de remplacement » et « Remplacement pourvu » s'excluent
  $('#abSans', m.el).onchange = (e) => { if (e.target.checked) { $('#abPourvu', m.el).checked = false; $('#abRemplBloc', m.el).hidden = true; } };
  const lire = () => {
    a.motif = $('#abMotif', m.el).value.trim(); a.note = $('#abNote', m.el).value.trim();
    if ($('#abSans', m.el).checked) a.sansRemplacement = true; else delete a.sansRemplacement;
    if ($('#abPourvu', m.el).checked) { a.pourvu = true; a.remplacantHors = $('#abRempl', m.el).value.trim(); } else { delete a.pourvu; delete a.remplacantHors; }
  };
  const valider = async () => {
    lire();
    if (!a.titulaireId) { toast('Choisissez le titulaire absent.', 'err'); return false; }
    if (!a.debut || !a.fin) { toast('Choisissez le début et la fin de l’absence.', 'err'); return false; }
    if (a.fin < a.debut) { toast('La fin doit être après le début.', 'err'); return false; }
    const chev = S.data.absences.filter((x) => x.id !== a.id && x.titulaireId === a.titulaireId && x.debut <= a.fin && x.fin >= a.debut);
    if (chev.length && !await ask({ title: 'Absences qui se chevauchent', message: `Ce titulaire a déjà une absence ${chev.map((x) => esc(D.range(x.debut, x.fin))).join(', ')}.<br>Enregistrer quand même ?`, ok: 'Enregistrer' })) return false;
    // Remplaçant (hors application) déjà pris chez un autre titulaire sur la même période
    if (a.pourvu && a.remplacantHors) {
      const cle = cleRemplacant('', a.remplacantHors);
      const conf = conflitsPour({ cle, titulaireId: a.titulaireId, debut: a.debut, fin: a.fin, absenceId: a.id });
      if (conf.length && !await ask({ title: 'Remplaçant chez deux titulaires', message: alerteConflitsHTML(nomDeCle(cle, a.remplacantHors), conf) + '<p>C’est possible (par exemple à mi-temps chez chacun), mais vérifiez que c’est bien voulu.</p>', ok: 'Enregistrer', cancel: 'Corriger' })) return false;
    }
    const i = S.data.absences.findIndex((x) => x.id === a.id);
    if (i >= 0) S.data.absences[i] = a; else S.data.absences.push(a);
    await persist();
    return true;
  };
  $('[data-cancel]', m.el).onclick = () => m.close();
  $('[data-save]', m.el).onclick = async () => {
    if (!await valider()) return;
    m.close(); toast(a.pourvu && !(abs && abs.pourvu) ? 'Remplacement marqué comme pourvu.' : a.sansRemplacement && !(abs && abs.sansRemplacement) ? 'Période marquée sans remplacement.' : isNew ? 'Absence ajoutée au planning.' : 'Absence enregistrée.', 'ok'); render();
  };
  if (!isNew) {
    $('[data-contrat]', m.el).onclick = async () => {
      if (!await valider()) return;
      m.close(); go('contrat', { reset: true, titulaireId: a.titulaireId, debut: a.debut, fin: a.fin });
    };
    $('[data-del]', m.el).onclick = async () => {
      if (!await ask({ title: 'Supprimer cette absence ?', message: `Absence ${esc(D.range(a.debut, a.fin))} de ${esc(nomCourt(P.get(a.titulaireId)))}.<br>Les contrats éventuels ne sont pas supprimés.`, ok: 'Supprimer', danger: true })) return;
      S.data.absences = S.data.absences.filter((x) => x.id !== a.id);
      await persist(); m.close(); render();
    };
  }
}
