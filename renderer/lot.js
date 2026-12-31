// Les Baux Kinés — plusieurs rendez-vous à la fois sur le planning
// • Rectangle tracé à la souris depuis un endroit sans rendez-vous (ou Ctrl + glisser n'importe où) ; Ctrl + clic : ajouter, retirer un rendez-vous.
// • Barre d'actions, clic droit, et glisser-déposer de tout le groupe : chacun garde son écart avec les autres.
// • Patients différents : chaque message ne parle que des rendez-vous de son patient.
'use strict';

const LOT = new Set();
const lotRdvs = () => [...LOT].map((id) => AG.rdv.find((r) => r.id === id)).filter((r) => r && agActif(r)).sort(aiTri);
const lotBox = () => $('#agContenu') || $('#main');
const lotS = (n) => `${n} rendez-vous`;

function lotPeindre(box = lotBox()) {
  $$('.ag-ev[data-rdv]', box).forEach((e) => e.classList.toggle('choisi', LOT.has(e.dataset.rdv)));
  let b = $('.ag-lot');
  if (!LOT.size) { if (b) b.remove(); return; }
  if (!b || !box.contains(b)) {
    if (b) b.remove();
    b = document.createElement('div');
    b.className = 'ag-lot'; b.setAttribute('role', 'toolbar'); b.setAttribute('aria-label', 'Rendez-vous sélectionnés');
    b.innerHTML = `<b aria-live="polite"></b>${[['deplacer', 'calplus', 'Déplacer…'], ['duree', 'history', 'Durée…'], ['annuler', 'calx', 'Annuler…'], ['supprimer', 'corbeille', 'Supprimer…']].map(([k, ic, t]) => `<button type="button" class="btn sm ${k === 'supprimer' ? 'danger' : ''}" data-lot="${k}">${ico(ic, 16)}${t}</button>`).join('')}<button type="button" class="icon-btn" data-lot="fin" title="Ne plus sélectionner (Échap)" aria-label="Ne plus sélectionner">×</button>`;
    b.onclick = (e) => { const x = e.target.closest('[data-lot]'); if (x) lotAction(x.dataset.lot); };
    box.appendChild(b);
  }
  $('b', b).textContent = lotS(LOT.size);
}
function lotVider() { if (!LOT.size) return; LOT.clear(); lotPeindre(); }
function lotBasculer(id) { const r = AG.rdv.find((x) => x.id === id); if (!r || !agActif(r)) return; if (!LOT.delete(id)) LOT.add(id); masquerSurvol(); lotPeindre(); }
async function lotAction(k) {
  const l = lotRdvs();
  if (k === 'fin' || !l.length) return lotVider();
  if (k === 'deplacer') return lotOuvrirDeplacer(l);
  if (k === 'annuler') return lotAnnuler(l);
  AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
  await agActionGroupee(l.map((r) => r.id), k, () => { if (k === 'supprimer') LOT.clear(); if (S.view === 'agenda') render(); });
}
function lotMenu(e) {
  const b = menuEntree;
  ouvrirMenuAgenda(e, 'menu-rdv', `<div class="menu-tel-tete">${lotS(LOT.size)} sélectionnés</div>${b('deplacer', 'calplus', 'Déplacer…')}${b('duree', 'history', 'Changer la durée…')}<hr>${b('annuler', 'calx', 'Annuler…')}${b('supprimer', 'corbeille', 'Supprimer…', { cl: 'danger' })}`, lotAction);
}

// ---------------- Rectangle ----------------
// Appelé à chaque dessin du planning : ne garde que les rendez-vous encore affichés
function lotLier(box) {
  const vus = new Set($$('.ag-ev[data-rdv]', box).map((e) => e.dataset.rdv));
  for (const id of [...LOT]) if (!vus.has(id) || AGV.selection || AGX.deplacer || !AG.rdv.some((r) => r.id === id && agActif(r))) LOT.delete(id);
  lotPeindre(box);
  const corps = $('#agCorps', box);
  if (!corps || AGV.selection || AGX.deplacer) return;
  corps.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || e.pointerType === 'touch' || !e.target.closest('.ag-col') || (e.target.closest('.ag-ev') && !e.ctrlKey)) return;
    const x0 = e.clientX, h0 = e.clientY + corps.scrollTop, avant = e.ctrlKey ? new Set(LOT) : new Set();
    let cadre = null, defile = null, dernier = e;
    const tracer = (m) => {
      dernier = m;
      const c = corps.getBoundingClientRect(), y0 = h0 - corps.scrollTop;
      const g = Math.min(x0, m.clientX), d = Math.max(x0, m.clientX), h = Math.min(y0, m.clientY), b = Math.max(y0, m.clientY);
      const hv = Math.max(h, c.top), bv = Math.min(b, c.bottom), gv = Math.max(g, c.left), dv = Math.min(d, c.right);
      Object.assign(cadre.style, { left: gv + 'px', top: hv + 'px', width: Math.max(0, dv - gv) + 'px', height: Math.max(0, bv - hv) + 'px' });
      LOT.clear(); avant.forEach((id) => LOT.add(id));
      $$('.ag-ev[data-rdv]:not(.st-annule)', corps).forEach((ev) => { const r = ev.getBoundingClientRect(); if (r.left < d && r.right > g && r.top < b && r.bottom > h) LOT.add(ev.dataset.rdv); });
      lotPeindre(box);
    };
    const bouge = (m) => {
      if (!cadre) {
        if (Math.hypot(m.clientX - x0, m.clientY + corps.scrollTop - h0) < 6) return;
        masquerSurvol(); $$('.ag-vise', box).forEach((f) => f.remove());
        cadre = document.createElement('div'); cadre.className = 'ag-cadre'; document.body.appendChild(cadre);
        document.body.classList.add('ag-trace');
      }
      m.preventDefault();
      tracer(m);
      clearInterval(defile);
      const c = corps.getBoundingClientRect(), v = m.clientY < c.top + 24 ? -12 : m.clientY > c.bottom - 24 ? 12 : 0;
      if (v) defile = setInterval(() => { corps.scrollTop += v; tracer(dernier); }, 30);
    };
    const fin = () => {
      window.removeEventListener('pointermove', bouge); window.removeEventListener('pointerup', fin); window.removeEventListener('pointercancel', fin); window.removeEventListener('blur', fin);
      clearInterval(defile);
      if (!cadre) return;
      cadre.remove(); document.body.classList.remove('ag-trace');
      AGX.apresGlisser = true; setTimeout(() => { AGX.apresGlisser = false; }, 80);
    };
    window.addEventListener('pointermove', bouge); window.addEventListener('pointerup', fin); window.addEventListener('pointercancel', fin); window.addEventListener('blur', fin);
  });
}
// Échap : la sélection d'abord (le plein écran et la recherche ensuite)
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !LOT.size || S.view !== 'agenda' || $('.overlay:not([hidden])') || $('.menu-tel')) return;
  e.preventDefault(); e.stopPropagation(); lotVider();
}, true);

// ---------------- Déplacer ----------------
// Glisser un rendez-vous de la sélection : tout le groupe suit
function lotGlisser(e, ev, box, { d0, d1, pas }) {
  const corps = $('#agCorps', box), cols = $$('.ag-col', box), y0 = e.clientY + corps.scrollTop, x0 = e.clientX, i0 = cols.indexOf(ev.closest('.ag-col'));
  const l = lotRdvs().map((r) => { const el = $$('.ag-ev[data-rdv]', box).find((x) => x.dataset.rdv === r.id); return el && { r, el, i: cols.indexOf(el.closest('.ag-col')), a: agMin(r.heure), d: Number(r.duree) || 15 }; }).filter(Boolean);
  const mini = Math.min(...l.map((x) => x.i)), maxi = Math.max(...l.map((x) => x.i)), tot = Math.min(...l.map((x) => x.a)), tard = Math.max(...l.map((x) => x.a + x.d));
  let actif = false, defile = null, dc = 0, dm = 0, dernier = e;
  const placer = (m) => {
    dernier = m;
    let i = cols.findIndex((c) => { const r = c.getBoundingClientRect(); return m.clientX >= r.left && m.clientX < r.right; });
    if (i < 0) i = i0 + dc;
    dc = Math.max(-mini, Math.min(cols.length - 1 - maxi, i - i0));
    dm = Math.max(Math.min(0, d0 - tot), Math.min(Math.max(0, d1 - tard), Math.round((m.clientY + corps.scrollTop - y0) / AG_PX / pas) * pas));
    for (const x of l) {
      const col = cols[x.i + dc];
      if (x.f.parentNode !== col) col.appendChild(x.f);
      x.f.style.top = (x.a + dm - d0) * AG_PX + 'px';
      const h = $('.ag-ev-h', x.f); if (h) h.textContent = agHm(x.a + dm);
    }
  };
  const bouge = (m) => {
    if (!actif) {
      if (Math.hypot(m.clientX - x0, m.clientY + corps.scrollTop - y0) < 6) return;
      actif = true; masquerSurvol();
      for (const x of l) { x.f = x.el.cloneNode(true); x.f.removeAttribute('data-rdv'); x.f.classList.add('ag-ev-fantome', 'ag-lot-f'); x.el.classList.add('ag-ev-place'); }
    }
    placer(m);
    clearInterval(defile);
    const c = corps.getBoundingClientRect(), v = m.clientY < c.top + 30 ? -12 : m.clientY > c.bottom - 30 ? 12 : 0;
    if (v) defile = setInterval(() => { corps.scrollTop += v; placer(dernier); }, 30);
  };
  const fin = async (m) => {
    window.removeEventListener('pointermove', bouge); window.removeEventListener('pointerup', fin); window.removeEventListener('pointercancel', fin);
    clearInterval(defile);
    if (!actif) return;
    for (const x of l) { x.f.remove(); x.el.classList.remove('ag-ev-place'); }
    AGX.apresGlisser = true; setTimeout(() => { AGX.apresGlisser = false; }, 80);
    if (m.type === 'pointercancel' || (!dc && !dm)) return;
    AGX.scrollGarde = corps.scrollTop;
    if (!await lotDeplacer(l.map((x) => [x.r.id, { date: cols[x.i + dc].dataset.date, praticienId: cols[x.i + dc].dataset.prat, heure: agHm(x.a + dm) }]))) AGX.scrollGarde = null;
  };
  window.addEventListener('pointermove', bouge); window.addEventListener('pointerup', fin); window.addEventListener('pointercancel', fin);
}
// Fenêtre : date et heure du premier, les autres suivent
function lotOuvrirDeplacer(l) {
  const r0 = l[0], rg = agReglages(), heures = [], m0 = agMin(r0.heure), jours = (a, b) => Math.round((D.parse(b) - D.parse(a)) / 864e5);
  for (let m = 0; m < 1440; m += rg.pas) heures.push(agHm(m));
  if (!heures.includes(r0.heure)) { heures.push(r0.heure); heures.sort(); }
  const m = modal({ title: `Déplacer ${lotS(l.length)}`, saisie: true, body: `<div class="grid3"><label class="field"><span>${l.length > 1 ? 'Date du premier' : 'Date'}</span><input type="date" id="ltDate" value="${esc(r0.date)}"></label>
      <div class="field"><span>${l.length > 1 ? 'Heure du premier' : 'Heure'}</span>${agPasHeure(`<select id="ltHeure" aria-label="Heure du premier">${heures.map((h) => `<option ${h === r0.heure ? 'selected' : ''}>${h}</option>`).join('')}</select>`)}</div>
      <label class="field"><span>Kiné</span><select id="ltKine"><option value="">Ne pas changer</option>${agPraticiens().map((t) => `<option value="${esc(t.id)}">${esc(nomCourt(t))}</option>`).join('')}</select></label></div><div class="an-liste" id="ltListe"></div>`,
    footer: '<span style="flex:1"></span><button class="btn" data-c>Fermer</button><button class="btn primary" data-ok>Déplacer</button>' });
  const el = m.el;
  const vers = () => { const dj = jours(r0.date, $('#ltDate', el).value || r0.date), dm = agMin($('#ltHeure', el).value) - m0, k = $('#ltKine', el).value; return l.map((r) => { const mn = agMin(r.heure) + dm; return [r.id, { date: D.addDays(r.date, dj), heure: mn >= 0 && mn + (Number(r.duree) || 0) <= 1440 ? agHm(mn) : '', praticienId: k || r.praticienId }]; }); };
  const dessiner = () => { $('#ltListe', el).innerHTML = vers().map(([, c], i) => `<div>${esc(agLibelleRdv(l[i]))} : ${esc(D.dayShort(l[i].date))} ${esc(l[i].heure)} → <b>${esc(D.dayShort(c.date))} ${esc(c.heure || 'heure impossible')}</b>${c.praticienId !== l[i].praticienId ? ', ' + esc(agNomPrat(c.praticienId)) : ''}</div>`).join(''); };
  for (const id of ['#ltDate', '#ltHeure', '#ltKine']) $(id, el).addEventListener('change', dessiner);
  dessiner();
  $('[data-c]', el).onclick = () => fenQuitter(m.fen);
  $('[data-ok]', el).onclick = async () => {
    const v = vers();
    if (v.some(([, c]) => !c.heure)) return toast('Un rendez-vous sortirait de la journée.', 'err');
    if (v.every(([, c], i) => c.date === l[i].date && c.heure === l[i].heure && c.praticienId === l[i].praticienId)) return m.close();
    AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
    if (await lotDeplacer(v)) m.close(); else AGX.scrollGarde = null;
  };
}
// vers : [[id, { date, heure, praticienId }], …]. Conflits cherchés une fois tout le groupe en place : ses membres ne se gênent pas entre eux
async function lotDeplacer(vers) {
  const lire = () => vers.map(([id, c]) => { const r = AG.rdv.find((x) => x.id === id && agActif(x)); return r && [r, c]; }).filter(Boolean);
  const pose = (r, c) => ({ ...c, materiels: agMatsDeplace(r, c) });
  const essai = lire(), vieux = essai.map(([r]) => ({ date: r.date, heure: r.heure, praticienId: r.praticienId, materiels: r.materiels })), pb = [];
  const neufs = essai.map(([r, c]) => pose(r, c));
  try {
    essai.forEach(([r], i) => Object.assign(r, neufs[i])); agIndex();
    essai.forEach(([r]) => { const p = agProblemes(r); if (p.length) pb.push(`<b>${esc(agLibelleRdv(r))}</b>, ${esc(D.dayShort(r.date))} à ${esc(r.heure)} : ${esc(p.join(' ; '))}`); });
  } finally { essai.forEach(([r], i) => { Object.assign(r, vieux[i]); if (vieux[i].materiels === undefined) delete r.materiels; }); agIndex(); }
  if (pb.length && !await ask({ title: 'Déplacer quand même ?', message: pb.slice(0, 12).map((x) => '• ' + x).join('<br>') + (pb.length > 12 ? `<br>… et ${pb.length - 12} autres` : ''), ok: 'Déplacer quand même', cancel: 'Revenir' })) return false;
  const l = lire(), now = agNow(), qui = agMoiNom(), anciens = [];
  if (!l.length) { toast('Ces rendez-vous n’existent plus.', 'err'); return false; }
  for (const [r, c] of l) {
    const de = [r.date, r.heure, r.praticienId, r.duree];
    Object.assign(r, pose(r, c), { modifiePar: qui, maj: now });
    agRappelAZero(r, de[0] + de[1]);
    anciens.push([r, de]);
  }
  await agEnregistrer();
  const fait = AN.faits[AN.faits.length - 1];
  if (S.view === 'agenda') render();
  const suite = await lotPrevenir(anciens);
  toast(`${lotS(l.length)} déplacé${l.length > 1 ? 's' : ''}.${suite.texte}`, 'ok', [...suite.boutons, ['Annuler', () => (AN.faits[AN.faits.length - 1] === fait || suite.auto ? anAppliquer('av') : toast('D’autres changements ont suivi : utilisez la flèche « Annuler » du planning.', 'alerte'))]]);
  return true;
}
// Un message par patient, avec ses seuls rendez-vous. l : [[rendez-vous, ancien horaire]]
async function lotPrevenir(l, qui = agMoiNom()) {
  const g = new Map();
  for (const x of l) if (x[0].patientId && depAnnoncer(x[0], x[1], true)) { if (!g.has(x[0].patientId)) g.set(x[0].patientId, []); g.get(x[0].patientId).push(x); }
  if (g.size < 2) return depSuite(l, qui);
  const mode = depMode(), rien = { texte: '', boutons: [], auto: false };
  if (mode === 'non') return rien;
  if (mode === 'propose') return { ...rien, boutons: [['Prévenir les patients…', () => lotOuvrirPrevenir([...g.values()])]] };
  const n = await lotEnvoyer([...g.values()], qui);
  return { ...rien, auto: n > 0, texte: n ? ` ${n} patient${aiS(n)} prévenu${aiS(n)} dans une minute.` : '' };
}
async function lotEnvoyer(groupes, qui) {
  let n = 0;
  for (const g of groupes) {
    const bons = g.map(([r, de]) => [AG.rdv.find((x) => x.id === r.id), de]).filter(([r, de]) => r && agActif(r) && depAnnoncer(r, de));
    if (!bons.length) continue;
    const p = agPatient(bons[0][0].patientId), c = bons.length === 1 ? await depEnvoyer(bons[0][0], bons[0][1], '', qui, true) : (await depGrouper(p, bons.map((x) => x[0]), qui))[0];
    if (c) n++;
  }
  return n;
}
function lotOuvrirPrevenir(groupes) {
  const l = groupes.map((g) => { const p = agPatient(g[0][0].patientId); return { g, p, c: aiCanaux(p).filter(aiEcrit)[0] || '' }; });
  const m = modal({ title: 'Prévenir du déplacement', body: `<div class="ds-liste">${l.map((x, i) => `<label class="check ds-l"><input type="checkbox" data-lp="${i}" ${x.c ? 'checked' : 'disabled'}><span><b>${esc(agNomPatient(x.p))}</b> · ${x.c ? esc(AI_CANAUX[x.c]) : '<span class="ds-pb">ni portable ni e-mail</span>'}<br><span class="muted small">${x.g.map(([r]) => esc(`${D.dayShort(r.date)} à ${r.heure}`)).join(', ')}</span></span></label>`).join('')}</div>`,
    footer: '<span style="flex:1"></span><button class="btn" data-c>Ne pas prévenir</button><button class="btn primary" data-ok>Envoyer</button>' });
  $('[data-c]', m.el).onclick = () => m.close();
  $('[data-ok]', m.el).onclick = async (e) => {
    const choisis = $$('[data-lp]:checked', m.el).map((c) => l[Number(c.dataset.lp)].g);
    if (!choisis.length) return m.close();
    e.currentTarget.disabled = true;
    const n = await lotEnvoyer(choisis, agMoiNom());
    m.close(); rpCompteurs();
    toast(n ? `${n} patient${aiS(n)} prévenu${aiS(n)} dans une minute.` : 'Aucun message à envoyer.', n ? 'ok' : 'alerte');
  };
}

// ---------------- Annuler ----------------
async function lotAnnuler(tous) {
  const l = tous.filter((r) => !r.statut), pats = l.filter((r) => r.type !== 'perso'), persos = l.filter((r) => r.type === 'perso');
  const fini = () => { LOT.clear(); AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; if (S.view === 'agenda') render(); };
  if (!l.length) return toast('Déjà notés absents ou excusés.', 'alerte');
  if (!persos.length && new Set(pats.map((r) => r.patientId)).size === 1) { if (await demanderAnnulation(pats)) fini(); return; }
  const mnt = aiMaintenant(), futurs = pats.filter((r) => r.date + r.heure >= mnt), groupes = aiParPatient(futurs).map((g) => ({ ...g, canal: aiCanalDefaut(g.p) }));
  let par = 'cabinet';
  const m = modal({ title: `Annuler ${lotS(l.length)}`, saisie: true, body: `<div class="field"><span>Annulés par</span><div class="seg" id="ltPar"><button type="button" data-lpar="cabinet" class="on">Le cabinet</button><button type="button" data-lpar="patient">Les patients</button></div></div>
      <label class="field" style="margin-top:12px"><span>Motif <span class="muted small">(facultatif, jamais dans le message)</span></span><input type="text" id="ltMotif" maxlength="120" autocomplete="off"></label>
      <div class="lt-pats" id="ltPats">${groupes.map((g, i) => `<div><span><b>${esc(agNomPatient(g.p))}</b> <span class="muted small">${g.rdvs.map((r) => esc(`${D.dayShort(r.date)} ${r.heure}`)).join(', ')}</span></span><select data-lc="${i}" aria-label="Prévenir ${esc(agNomPatient(g.p))}">${aiCanaux(g.p).map((c) => `<option value="${c}" ${c === g.canal ? 'selected' : ''}>${{ sms: 'SMS', mail: 'E-mail', appel: 'À appeler', aucun: 'Ne pas prévenir' }[c]}</option>`).join('')}</select></div>`).join('')}</div>
      ${persos.length ? `<p class="muted small">Et ${persos.length} rendez-vous personnel${aiS(persos.length)}.</p>` : ''}`,
    footer: '<span style="flex:1"></span><button class="btn" data-c>Ne pas annuler</button><button class="btn danger" data-ok><span></span></button>' });
  const el = m.el;
  const maj = () => { $('#ltPats', el).hidden = par !== 'cabinet'; $('[data-ok] span', el).textContent = `Annuler ${lotS(l.length)}${par === 'cabinet' && groupes.some((g) => aiEcrit(g.canal)) ? ' et prévenir' : ''}`; };
  $$('[data-lpar]', el).forEach((b) => b.onclick = () => { par = b.dataset.lpar; $$('[data-lpar]', el).forEach((x) => x.classList.toggle('on', x === b)); maj(); });
  $$('[data-lc]', el).forEach((s) => s.onchange = () => { groupes[Number(s.dataset.lc)].canal = s.value; maj(); });
  maj();
  $('[data-c]', el).onclick = () => fenQuitter(m.fen);
  $('[data-ok]', el).onclick = async (e) => {
    e.currentTarget.disabled = true;
    const la = (x) => x.map((r) => AG.rdv.find((y) => y.id === r.id)).filter((r) => r && agActif(r) && !r.statut), motif = $('#ltMotif', el).value.trim(), now = agNow(), cab = par === 'cabinet';
    const avertir = cab ? la(futurs) : [], reste = la(pats).filter((r) => !avertir.includes(r));
    for (const r of la(persos)) Object.assign(r, { statut: 'annule', annuleLe: now, modifiePar: agMoiNom(), maj: now });
    agMarquerAnnules(reste, par, undefined, motif);
    let sms = 0;
    if (avertir.length) sms = (await aiAnnulerRdvs(avertir, { genre: 'annulation', motif, canaux: Object.fromEntries(groupes.map((g) => [g.id, g.canal])) }, agMoiNom())).sms;
    else await agEnregistrer();
    const appels = cab ? groupes.filter((g) => g.canal === 'appel').length : 0;
    m.close(); fini(); rpCompteurs();
    toast(`${lotS(l.length)} annulés.${appels ? ` ${appels} patient${aiS(appels)} à appeler.` : ''}`, 'ok');
    if (sms) rpLimite();
  };
}
