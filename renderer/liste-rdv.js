// Les Baux Kinés — liste des rendez-vous d'un patient (fiche du patient et fiche du rendez-vous), et impressions
// « À venir » et « Passés » se cochent séparément (choix retenu sur ce PC) ; les annulés y figurent, avec qui a annulé.

const LR_CLE = 'lbk-liste-rdv';
const lrFiltre = () => { try { const f = JSON.parse(localStorage.getItem(LR_CLE)); if (f && (f.avenir || f.passes)) return { avenir: !!f.avenir, passes: !!f.passes }; } catch {} return { avenir: true, passes: false }; };
const lrDate = (iso) => capitaliser(D.dayShort(iso)) + (iso.slice(0, 4) !== D.today().slice(0, 4) ? '/' + iso.slice(0, 4) : '');
const lrMats = (r) => (r.materiels || []).map(agMateriel).filter(Boolean).map((x) => x.nom).join(', ');
// Annulation : par qui, et quand
function lrEtat(r) {
  if (!r.statut) return '';
  if (r.statut !== 'annule') return esc(agStatutTexte(r));
  const e = aiEtatRdv(r), le = r.annuleLe ? agLocal(r.annuleLe) : '';
  return `<span class="lr-ann">${esc(agStatutTexte(r))}</span>${le ? ` <span class="muted small">le ${esc(D.fr(le.slice(0, 10)).slice(0, 5))}</span>` : ''}${e ? ` <span class="rp-h-et ${e.genre}">${esc(e.texte)}</span>` : ''}`;
}

// box : où dessiner. o : { patient() → fiche ou null, ici : rendez-vous affiché, ouvrir(r), stats(liste) → HTML,
//   avant() : enregistre la fiche avant un envoi, false pour ne pas envoyer }
function lrMonter(box, o) {
  const f = lrFiltre(), coches = new Set();
  let archives = null, tout = false, lignes = [];
  const parId = (id) => lignes.find((r) => r.id === id);
  const trier = (l) => l.sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  const groupables = () => [...coches].map((id) => AG.rdv.find((r) => r.id === id)).filter((r) => r && agActif(r) && r.date >= D.today());

  const dessiner = () => {
    const p = o.patient();
    if (!p) { box.innerHTML = ''; lignes = []; return; }
    const auj = D.today(), tous = trier(agRdvPatient(p.id).filter((r) => r.type !== 'perso')), avenir = tous.filter((r) => r.date >= auj), passes = tous.filter((r) => r.date < auj).reverse();
    const vus = new Set(tous.map((r) => r.id)), anciens = (archives || []).filter((r) => !vus.has(r.id)).map((r) => ({ ...r, archive: true }));
    const blocs = [...(f.avenir ? [['À venir', avenir]] : []), ...(f.passes ? [['Passés', [...passes, ...anciens]]] : [])], motif = agReglages().motif;
    lignes = blocs.flatMap((b) => b[1]);
    [...coches].forEach((id) => { if (!parId(id)) coches.delete(id); });
    const ligne = (r) => `<tr class="clic ${agActif(r) ? '' : 'annule'} ${o.ici && r.id === o.ici ? 'ici' : ''}" data-r="${esc(r.id)}"><td class="ag-ck"><input type="checkbox" data-ck="${esc(r.id)}" ${coches.has(r.id) ? 'checked' : ''} aria-label="Cocher ce rendez-vous"></td>
      <td>${esc(lrDate(r.date))}</td><td><b>${esc(r.heure)}</b></td><td><i class="pl-dot" style="--c:${couleurTitulaire(r.praticienId)}"></i>${esc(nomCourt(P.get(r.praticienId)))}</td><td>${esc([lrMats(r), motif ? r.motif : ''].filter(Boolean).join(' · '))}</td>
      <td class="lr-etat">${lrEtat(r)}${o.ici && r.id === o.ici ? ' <span class="muted small">ce rendez-vous</span>' : ''}${r.date >= auj && agDouble(r) ? ' <span class="ag-meme-h">même heure</span>' : ''}</td>
      <td class="ag-plus">${r.date >= auj && !r.archive ? icoBtn(`data-avm="${esc(r.id)}"`, 'calplus', agActif(r) ? 'Déplacer ou annuler' : 'Rétablir', 'sm') : ''}</td></tr>`;
    const max = tout ? Infinity : 80;
    box.innerHTML = `<div class="lr-barre">
        <label class="chip lr-f ${f.avenir ? 'on' : ''}"><input type="checkbox" data-lrf="avenir" ${f.avenir ? 'checked' : ''}> À venir <b>${avenir.filter(agActif).length}</b></label>
        <label class="chip lr-f ${f.passes ? 'on' : ''}"><input type="checkbox" data-lrf="passes" ${f.passes ? 'checked' : ''}> Passés <b>${passes.filter(agActif).length}</b></label>
        <span style="flex:1"></span>${icoBtn('data-lrenv="sms"', 'sms', 'Envoyer par SMS les rendez-vous cochés, sinon les prochains', 'sm')}${icoBtn('data-lrenv="mail"', 'mail', 'Envoyer par e-mail les rendez-vous cochés, sinon les prochains', 'sm')}${icoBtn('data-lrimp', 'imprimer', 'Imprimer la liste, ou les rendez-vous cochés', 'sm')}</div>
      <div class="ag-actions-ck" data-lract hidden><span data-lrnb></span><button type="button" class="btn sm" data-ga="kine">Changer de kiné</button><button type="button" class="btn sm" data-ga="heure">Changer l’heure</button><button type="button" class="btn sm" data-ga="duree">Changer la durée</button><button type="button" class="btn sm" data-ga="annuler">Annuler</button><button type="button" class="btn sm danger" data-ga="supprimer">Supprimer</button></div>
      ${f.passes && o.stats ? o.stats([...tous, ...anciens]) : ''}
      ${blocs.map(([t, l], i) => `<table class="list ag-hist lr-table"><thead><tr><th class="ag-ck"><input type="checkbox" data-ck-tout="${i}" title="Tout cocher, sauf les annulés" aria-label="Tout cocher, sauf les annulés" ${l.some(agActif) ? '' : 'disabled'}></th><th colspan="6">${t}${l.some((r) => !agActif(r)) ? ` <span class="muted small">(dont ${l.filter((r) => !agActif(r)).length} annulé${l.filter((r) => !agActif(r)).length > 1 ? 's' : ''})</span>` : ''}</th></tr></thead>
        <tbody>${l.slice(0, max).map(ligne).join('') || '<tr><td></td><td colspan="6" class="muted">Aucun rendez-vous.</td></tr>'}</tbody></table>${l.length > max ? `<button type="button" class="link-btn small" data-lrtout>Afficher les ${l.length - max} autres</button>` : ''}`).join('')}
      ${f.passes && !archives ? '<button type="button" class="link-btn small" data-lrarch>Voir aussi les rendez-vous archivés (plus d’un an)</button>' : ''}`;
    // Cases : la ligne ne s'ouvre pas
    $$('.ag-ck', box).forEach((td) => td.onclick = (e) => e.stopPropagation());
    $$('[data-ck]', box).forEach((c) => c.onchange = () => { if (c.checked) coches.add(c.dataset.ck); else coches.delete(c.dataset.ck); majCk(); });
    $$('[data-ck-tout]', box).forEach((c) => c.onchange = () => { blocs[Number(c.dataset.ckTout)][1].forEach((r) => { if (!c.checked) coches.delete(r.id); else if (agActif(r)) coches.add(r.id); }); $$('[data-ck]', box).forEach((x) => { x.checked = coches.has(x.dataset.ck); }); majCk(); });
    // Au moins une des deux listes reste affichée
    $$('[data-lrf]', box).forEach((c) => c.onchange = () => {
      f[c.dataset.lrf] = c.checked;
      if (!f.avenir && !f.passes) f[c.dataset.lrf === 'avenir' ? 'passes' : 'avenir'] = true;
      try { localStorage.setItem(LR_CLE, JSON.stringify(f)); } catch {}
      dessiner();
    });
    $$('[data-r]', box).forEach((tr) => {
      const r = AG.rdv.find((x) => x.id === tr.dataset.r);
      if (!r) { tr.classList.remove('clic'); return; }
      tr.onclick = () => o.ouvrir(r);
      if (r.date >= auj) tr.oncontextmenu = (e) => menuAvenir(e, r, () => o.ouvrir(r));
    });
    $$('[data-avm]', box).forEach((b) => b.onclick = (e) => { e.stopPropagation(); const r = AG.rdv.find((x) => x.id === b.dataset.avm); if (r) menuAvenir(e, r, () => o.ouvrir(r)); });
    $$('[data-ga]', box).forEach((b) => b.onclick = () => agActionGroupee(groupables().map((r) => r.id), b.dataset.ga, () => { chRendre(); fenVerifier(); if (box.isConnected) dessiner(); }));
    $('[data-lrimp]', box).onclick = imprimer;
    $$('[data-lrenv]', box).forEach((b) => b.onclick = () => envoyer(b.dataset.lrenv));
    $$('[data-lrtout]', box).forEach((b) => b.onclick = () => { tout = true; dessiner(); });
    const arch = $('[data-lrarch]', box);
    if (arch) arch.onclick = async () => { arch.textContent = 'Lecture des archives…'; archives = await agRdvArchives(p.id).catch(() => []); if (!archives.length) toast('Aucun rendez-vous archivé.'); if (box.isConnected) dessiner(); };
    majCk();
  };
  const majCk = () => {
    const n = groupables().length, b = $('[data-lract]', box);
    b.hidden = !n;
    $('[data-lrnb]', box).textContent = `${n} à venir coché${n > 1 ? 's' : ''} :`;
    $$('[data-ck-tout]', box).forEach((c) => { const l = $$('tr:not(.annule) [data-ck]', c.closest('table')), k = l.filter((x) => x.checked).length; c.checked = k > 0 && k === l.length; c.indeterminate = k > 0 && k < l.length; });
  };
  // Rendez-vous cochés, sinon ceux affichés (sans les annulés)
  const imprimer = () => { const p = o.patient(); if (p) imprimerRdvPatient(p, coches.size ? lignes.filter((r) => coches.has(r.id)) : lignes.filter(agActif), coches.size > 0); };
  // SMS ou e-mail : rendez-vous cochés (annulés compris si cochés), sinon les prochains
  const envoyer = async (canal) => {
    if (o.avant && !await o.avant()) return;
    const p = o.patient();
    if (p) ouvrirEnvoiRdv(p, { canal, ...(coches.size ? { rdvs: trier(lignes.filter((r) => coches.has(r.id))) } : {}) });
  };
  dessiner();
  return { dessiner, imprimer, envoyer };
}

// Mise en page commune des listes imprimées
const LR_STYLE = `* { box-sizing: border-box; } body { font-family: 'Segoe UI', Arial, sans-serif; color: #2a2825; margin: 0; padding: 4mm 2mm; font-size: 12.5px; }
      .tete { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #2f6f73; padding-bottom: 8px; margin-bottom: 14px; }
      .cab b { font-family: Georgia, serif; font-size: 18px; color: #2f6f73; } .cab div { color: #6b655c; font-size: 11.5px; }
      h1 { font-family: Georgia, serif; font-size: 17px; margin: 0 0 2px; } .pat { font-size: 14px; margin-bottom: 12px; }
      table { width: 100%; border-collapse: collapse; } tr { break-inside: avoid; } th { text-align: left; font-size: 11px; color: #6b655c; text-transform: uppercase; letter-spacing: .03em; border-bottom: 1px solid #d9d2c6; padding: 5px 6px; }
      td { padding: 6px; border-bottom: 1px solid #ece6dc; } td.h { font-weight: 700; font-variant-numeric: tabular-nums; } tr.passe td { color: #6b655c; } tr.ann td { text-decoration: line-through; } tr.ann td.e { text-decoration: none; }
      .pied { margin-top: 16px; font-size: 11.5px; color: #6b655c; }`;
async function lrPdf({ titre, sous, colonnes, lignes, pied = '', fichier }) {
  const rp = rpReglages();
  const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${LR_STYLE}</style></head><body>
      <div class="tete"><div class="cab"><b>${esc(rp.cabinet || 'Cabinet de kinésithérapie')}</b>${rp.adresse ? `<div>${esc(rp.adresse)}</div>` : ''}${rp.tel ? `<div>Tél. ${esc(rp.tel)}</div>` : ''}</div>
        <div style="text-align:right;color:#6b655c;font-size:11px">Édité le ${esc(D.fr(D.today()))}</div></div>
      <h1>${esc(titre)}</h1><div class="pat">${esc(sous)}</div>
      <table><thead><tr>${colonnes.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${lignes.join('')}</tbody></table>
      ${pied ? `<p class="pied">${esc(pied)}</p>` : ''}</body></html>`;
  try {
    const res = await agPdfTemp({ html, fileName: cleanName(fichier) + '.pdf', footer: `${rp.cabinet || ''} — ${fichier}` });
    if (!res.ok && !res.canceled) toast(res.error || 'La création du PDF a échoué.', 'err');
  } catch (e) { toast('Erreur : ' + e.message, 'err'); }
}

// Rendez-vous d'un patient, à lui remettre (PDF ouvert, prêt à imprimer)
function imprimerRdvPatient(p, choix, coches = false) {
  const liste = lrOrdre(choix);
  if (!liste.length) return toast('Aucun rendez-vous à imprimer.', 'err');
  lrImprimer(p, `<p><b>${liste.length} rendez-vous</b>${coches ? ` coché${liste.length > 1 ? 's' : ''}` : ''}, du ${esc(D.fr(liste[0].date))} au ${esc(D.fr(liste[liste.length - 1].date))}.</p>`, () => liste);
}
const lrOrdre = (l) => [...l].sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));

// Après « Enregistrer et imprimer » : nouveaux (ceux qui viennent d'être pris), à venir, passés, ou une période ; sans les annulés
// ce : depuis « Rappel », un rendez-vous précis (coché d'avance)
function imprimerRdvChoix(p, nouveaux, ce = false) {
  const auj = D.today(), ids = new Set(nouveaux.map((r) => r.id)), siens = agRdvPatient(p.id).filter((r) => agActif(r) && r.type !== 'perso');
  let anciens = []; // archives (plus d'un an), lues pour « Passés » et « Sur une période »
  const tous = () => lrOrdre([...siens, ...anciens]), dernier = tous().pop();
  const LISTES = { nouveaux: () => tous().filter((r) => ids.has(r.id)), avenir: () => tous().filter((r) => r.date >= auj), passes: () => tous().filter((r) => r.date < auj),
    periode: () => { const a = $('#ipDu', el).value, b = $('#ipAu', el).value; return !a || !b ? [] : tous().filter((r) => r.date >= a && r.date <= b); } };
  const el = lrImprimer(p, `<div class="ag-jours" role="radiogroup" aria-label="Rendez-vous à imprimer" style="flex-direction:column;align-items:flex-start;gap:8px">
      ${[['nouveaux', ce ? 'Ce rendez-vous' : 'Nouveaux rendez-vous'], ['avenir', 'Rendez-vous à venir'], ['passes', 'Rendez-vous passés'], ['periode', 'Sur une période']].map(([k, t]) => `<label><input type="radio" name="ipQuoi" value="${k}" ${k === (ce ? 'nouveaux' : 'avenir') ? 'checked' : ''}> ${t} <b data-ipn="${k}"></b></label>`).join('')}</div>
    <div class="grid2" id="ipPeriode" style="margin-top:10px" hidden><label class="field"><span>Du</span><input type="date" id="ipDu" value="${esc(auj)}"></label><label class="field"><span>Au</span><input type="date" id="ipAu" value="${esc(dernier && dernier.date > auj ? dernier.date : auj)}"></label></div>
    <hr style="border:0;border-top:1px solid var(--line);margin:14px 0">`, () => LISTES[quoi()]());
  const quoi = () => $('[name="ipQuoi"]:checked', el).value;
  const maj = () => {
    for (const k of Object.keys(LISTES)) $(`[data-ipn="${k}"]`, el).textContent = k === 'periode' && quoi() !== k ? '' : `(${LISTES[k]().length})`;
    $('#ipPeriode', el).hidden = quoi() !== 'periode';
    $('[data-ok]', el).disabled = !LISTES[quoi()]().length;
  };
  $$('[name="ipQuoi"], #ipDu, #ipAu', el).forEach((c) => { c.onchange = maj; });
  maj();
  agRdvArchives(p.id).then((l) => { const vus = new Set(siens.map((r) => r.id)); anciens = l.filter((r) => agActif(r) && r.type !== 'perso' && !vus.has(r.id)); if (anciens.length && el.isConnected) maj(); }).catch(() => {});
}

// Fenêtre d'impression : choix (HTML), puis colonnes ; lire() → rendez-vous à imprimer. Renvoie l'élément de la fenêtre
function lrImprimer(p, choix, lire) {
  const pref = (() => { try { return JSON.parse(localStorage.getItem('lbk-impr-rdv') || '{}'); } catch { return {}; } })();
  const m = modal({
    title: 'Imprimer les rendez-vous de ' + agNomPatient(p), boite: true,
    body: `${choix}
      <div class="ag-jours" style="flex-direction:column;align-items:flex-start;gap:6px">
        <label><input type="checkbox" id="ipPrat" ${pref.prat !== false ? 'checked' : ''}> Praticien</label>
        <label><input type="checkbox" id="ipMat" ${pref.mat !== false ? 'checked' : ''}> Matériel réservé</label>
        <label><input type="checkbox" id="ipMotif" ${pref.motif ? 'checked' : ''}> Motif</label></div>`,
    footer: '<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Imprimer</button>',
  });
  $('[data-c]', m.el).onclick = () => m.close();
  $('[data-ok]', m.el).onclick = async () => {
    const liste = lire();
    if (!liste.length) return toast('Aucun rendez-vous à imprimer.', 'err');
    const o = { prat: $('#ipPrat', m.el).checked, mat: $('#ipMat', m.el).checked, motif: $('#ipMotif', m.el).checked }, tel = rpReglages().tel;
    try { localStorage.setItem('lbk-impr-rdv', JSON.stringify(o)); } catch {}
    m.close();
    const etats = liste.some((r) => r.statut && r.statut !== 'venu');
    await lrPdf({ titre: 'Vos rendez-vous', sous: [p.civilite, agNomPatient(p)].filter(Boolean).join(' '), fichier: `Rendez-vous ${agNomPatient(p)} ${D.today()}`,
      pied: `En cas d’empêchement, merci de prévenir le cabinet au plus tôt${tel ? ' au ' + tel : ''}.`,
      colonnes: ['Date', 'Heure', 'Durée', ...(o.prat ? ['Praticien'] : []), ...(o.mat ? ['Matériel'] : []), ...(o.motif ? ['Motif'] : []), ...(etats ? [''] : [])],
      lignes: liste.map((r) => `<tr class="${r.date < D.today() ? 'passe' : ''} ${agActif(r) ? '' : 'ann'}"><td>${esc(capitaliser(D.long(r.date)))}</td><td class="h">${esc(r.heure)}</td><td>${esc(String(r.duree || ''))} min</td>${o.prat ? `<td>${esc(agNomPratLong(r.praticienId))}</td>` : ''}${o.mat ? `<td>${esc(lrMats(r))}</td>` : ''}${o.motif ? `<td>${esc(r.motif || '')}</td>` : ''}${etats ? `<td class="e">${r.statut && r.statut !== 'venu' ? esc(agStatutTexte(r)) : ''}</td>` : ''}</tr>`) });
  };
  return m.el;
}

// Listes du cabinet (rappels, annulations) : l = [{ r, p, etat }]
function imprimerRdvCabinet(titre, l) {
  if (!l.length) return toast('Aucun rendez-vous à imprimer.', 'err');
  return lrPdf({ titre, sous: `${l.length} rendez-vous`, fichier: `${titre} ${D.today()}`, colonnes: ['Rendez-vous', 'Heure', 'Patient', 'Téléphone', 'Kiné', 'État'],
    lignes: l.map(({ r, p, etat }) => `<tr><td>${esc(capitaliser(D.dayShort(r.date)))}</td><td class="h">${esc(r.heure)}</td><td><b>${esc(agNomPatient(p))}</b></td><td>${esc([p && p.tel, p && p.tel2].filter(Boolean).map(agTel).join(' / '))}</td><td>${esc(agNomPrat(r.praticienId))}</td><td>${esc(etat || '')}</td></tr>`) });
}
