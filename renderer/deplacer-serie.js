// Les Baux Kinés — déplacer un rendez-vous répété : proposer de déplacer aussi les autres semaines
// • dsChoisir : fenêtre à cocher, seulement si le jour de la semaine, l'heure ou le kiné change et que le patient a d'autres
//   rendez-vous à venir au même horaire. Renvoie les identifiants choisis, ou null (« Annuler », croix, Échap : rien ne bouge).
// • dsAppliquer : déplace les autres rendez-vous choisis ; quand tous les suivants d'une chronique le sont, son report suit (dsSuivre).
'use strict';

const dsJour = (iso) => D.parse(iso).getDay();
// Même jour de la semaine que « vers », dans la semaine de « iso »
const dsDate = (iso, vers) => D.addDays(chLundi(iso), (dsJour(vers) + 6) % 7);
// Autres rendez-vous à venir du patient, même jour de la semaine, même heure, même kiné. de : [date, heure, kiné]
function dsSemblables(patientId, sauf, de) {
  const mnt = aiMaintenant(), j = dsJour(de[0]);
  return agRdvPatient(patientId).filter((x) => x.id !== sauf && x.type !== 'perso' && agActif(x) && !x.statut && x.date + x.heure >= mnt && x.heure === de[1] && x.praticienId === de[2] && dsJour(x.date) === j)
    .sort((a, b) => a.date.localeCompare(b.date));
}
// Nouvel horaire d'un autre rendez-vous : dans sa propre semaine, avec son matériel
function dsCible(x, r, c) {
  const n = { date: dsDate(x.date, c.date), heure: c.heure, praticienId: c.praticienId };
  if (c.duree && Number(c.duree) !== Number(r.duree)) n.duree = c.duree;
  return { ...n, materiels: agMatsDeplace(x, n) };
}
// r : rendez-vous avant le déplacement ; c : { date, heure, praticienId, duree, materiels }
async function dsChoisir(r, c) {
  const seul = [r.id], auj = D.today(), chro = chTrouver(r.chroniqueId);
  if (r.type === 'perso' || !agActif(r) || r.statut || r.date < auj || c.date < auj) return seul;
  const dureeCh = !!c.duree && Number(c.duree) !== Number(r.duree);
  // Durée seule : proposée uniquement pour une chronique
  if (dsJour(c.date) === dsJour(r.date) && c.heure === r.heure && c.praticienId === r.praticienId && !(dureeCh && chro && chEnCours(chro))) return seul;
  const autres = dsSemblables(r.patientId, r.id, [r.date, r.heure, r.praticienId]);
  if (!autres.length) return seul;
  const mnt = aiMaintenant(), kine = c.praticienId !== r.praticienId ? ' avec ' + agNomPrat(c.praticienId) : '', duree = dureeCh ? `, ${c.duree} min` : '';
  const ligne = (x) => {
    const ici = x.id === r.id, n = ici ? c : dsCible(x, r, c), pb = agProblemes({ ...x, ...n });
    if (!ici && n.date === c.date && n.heure === c.heure) pb.unshift('même horaire que le rendez-vous choisi');
    if (n.date + n.heure < mnt) pb.unshift('cette date est passée');
    return `<label class="check ds-l ${ici ? 'ds-ici' : ''}"><input type="checkbox" data-ds="${esc(x.id)}" ${ici ? 'checked disabled' : ''}><span><span class="ds-h">${esc(capitaliser(D.dayShort(x.date)))} à ${esc(x.heure)} <i aria-hidden="true">→</i> <b>${esc(capitaliser(D.dayShort(n.date)))} à ${esc(n.heure)}${esc(kine + duree)}</b></span>${pb.length ? `<span class="ds-pb">⚠ ${esc(pb.join(' ; '))}</span>` : ''}</span></label>`;
  };
  return new Promise((resolve) => {
    let val = null;
    const m = modal({
      title: 'Déplacer aussi les autres semaines ?', boite: true,
      body: `<p class="ds-qui"><b>${esc(agNomPatient(agPatient(r.patientId)))}</b>, chaque ${esc(JOURS[dsJour(r.date)])} à ${esc(r.heure)}</p>
        <label class="check ds-tout"><input type="checkbox" id="dsTout"> <span>Tout cocher</span></label>
        <div class="ds-liste">${[r, ...autres].sort((a, b) => a.date.localeCompare(b.date)).map(ligne).join('')}</div>
        <p class="aide">Un clic en dehors de cette fenêtre déplace seulement le rendez-vous choisi.</p>`,
      footer: '<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Déplacer les rdv choisis</button>',
      onClose: () => resolve(val),
    });
    const cases = $$('[data-ds]:not(:disabled)', m.el), tout = $('#dsTout', m.el);
    const maj = () => { const n = cases.filter((x) => x.checked).length; tout.checked = n === cases.length; tout.indeterminate = n > 0 && n < cases.length; };
    tout.onchange = () => cases.forEach((x) => { x.checked = tout.checked; });
    cases.forEach((x) => { x.onchange = maj; });
    m.el.addEventListener('mousedown', (e) => { if (e.target === m.el) val = seul; }, true); // à côté : seulement celui-ci
    $('[data-c]', m.el).onclick = () => m.close();
    $('[data-ok]', m.el).onclick = () => { val = [...seul, ...cases.filter((x) => x.checked).map((x) => x.dataset.ds)]; m.close(); };
    $('[data-ok]', m.el).focus({ preventScroll: true });
    const ici = $('.ds-ici', m.el);
    if (ici) ici.scrollIntoView({ block: 'nearest' });
  });
}

// r vient d'être déplacé, de : son ancien [date, heure, kiné, durée]. Déplace les autres et fait suivre les chroniques, sans enregistrer
function dsAppliquer(r, de, ids, c) {
  const now = agNow(), qui = agMoiNom();
  const tous = dsSemblables(r.patientId, r.id, de), autres = tous.filter((x) => ids.includes(x.id)), restes = tous.filter((x) => !ids.includes(x.id));
  const cle = new Map([[r.id, r.chDate || de[0]], ...tous.map((x) => [x.id, x.chDate || x.date])]), deplaces = [[r, de]]; // semaine d'origine de chacun
  const cibles = autres.map((x) => [x, dsCible(x, { duree: de[3] }, c)]);
  for (const [x, n] of cibles) {
    deplaces.push([x, [x.date, x.heure, x.praticienId, x.duree]]);
    const quand = x.date + x.heure;
    Object.assign(x, n, { modifiePar: qui, maj: now });
    agRappelAZero(x, quand);
  }
  agIndex();
  const suivies = [];
  for (const id of new Set([r, ...autres].map((x) => x.chroniqueId).filter(Boolean))) {
    const chro = chTrouver(id), der = restes.filter((x) => x.chroniqueId === id).map((x) => cle.get(x.id)).sort().pop() || '';
    const l = [r, ...autres].filter((x) => x.chroniqueId === id && cle.get(x.id) > der).sort((a, b) => cle.get(a.id).localeCompare(cle.get(b.id)));
    if (chro && chEnCours(chro) && l.length > 1) suivies.push(dsSuivre(chro, cle.get(l[0].id), l[0], c.date, cle));
  }
  agIndex();
  return { deplaces: deplaces.sort((a, b) => (a[0].date + a[0].heure).localeCompare(b[0].date + b[0].heure)), suivies };
}
// La chronique change d'horaire à partir de la semaine « des ». Ses rendez-vous de ces semaines (déplacés, annulés, pointés)
// passent à la nouvelle tels quels : rien n'est retiré ni refait, et une semaine supprimée à la main le reste
function dsSuivre(chro, des, modele, vers, cle) {
  const now = agNow(), g = chGen(chro.id), dec = (d) => dsDate(d, vers);
  const n = { ...chro, id: 'ch' + uid(), debut: dec(des), jour: dsJour(vers), heure: modele.heure, praticienId: modele.praticienId, duree: Number(modele.duree) || chro.duree, materiels: [...(modele.materiels || [])], creePar: agMoiNom(), maj: now };
  for (const x of AG.rdv) {
    const d = x.chroniqueId === chro.id ? cle.get(x.id) || x.chDate || x.date : '';
    if (!d || d < des) continue;
    Object.assign(x, { chroniqueId: n.id, chDate: dec(d), maj: now });
    if (n.fin && x.chDate > n.fin) n.fin = x.chDate; // un rendez-vous après la fin serait retiré
  }
  AG.chroniques.push(n);
  if (g && g.jusqua) {
    // Dernière semaine déjà traitée : traitée aussi pour la nouvelle, quel que soit son jour
    const ng = { id: 'cg' + n.id, gen: n.id, jusqua: D.addDays(chLundi(chProchainJour(chro.jour, D.addDays(g.jusqua, -6))), 6), sautes: {}, maj: now };
    AG.chroniques.push(ng);
    // Semaines où l'ancien horaire était impossible : essayées au nouveau
    for (const d of Object.keys(g.sautes || {}).filter((x) => x >= des).map(dec)) {
      if (d < D.today() || (n.fin && d > n.fin) || AG.rdv.some((x) => x.chroniqueId === n.id && x.chDate === d)) continue;
      agIndex();
      const raison = chRaison(n, d);
      if (raison) ng.sautes[d] = raison; else AG.rdv.push({ ...chRdv(n, d), creePar: 'Report automatique', creeLe: now, maj: now });
    }
    g.sautes = Object.fromEntries(Object.entries(g.sautes || {}).filter(([d]) => d < des));
    if (g.jusqua >= des) g.jusqua = D.addDays(des, -1);
    g.maj = now;
  }
  chro.fin = D.addDays(des, -1); chro.maj = now;
  if (chro.fin < chro.debut) chOublier(chro, now);
  agIndex();
  chReporter(n);
  return n;
}
// Après enregistrement : notification, avec « Prévenir le patient… » et « Annuler ». av : chAvant() pris avant le déplacement
async function dsFin(res, av) {
  const p = agPatient(res.deplaces[0][0].patientId), n = res.deplaces.length, ids = res.deplaces.map(([x]) => x.id);
  const suite = await depSuite(res.deplaces), pb = res.deplaces.filter(([x]) => agProblemes(x).length).length;
  toast(`${agNomPatient(p)} : ${n} rendez-vous déplacés.${res.suivies.map((c) => ` Report : ${chTexte(c)}.`).join('')}${pb ? ` ⚠ ${pb} à vérifier.` : ''}${suite.texte}`, pb ? 'alerte' : 'ok', [...suite.boutons, ['Annuler', async () => {
    let deja = false;
    if (suite.envoi) deja = await depRetirerListe(suite.envoi, false);
    else if (suite.auto) for (const id of ids) { const x = AG.rdv.find((y) => y.id === id); if (x && await depRetirer(x, false)) deja = true; }
    // L'historique en cours est gardé : hiNoter y efface un déplacement aussitôt annulé
    for (const x of AG.rdv) if (ids.includes(x.id) && av.rdv.has(x.id)) av.rdv.set(x.id, JSON.stringify({ ...JSON.parse(av.rdv.get(x.id)), histo: x.histo || [] }));
    AG.rdv = AG.rdv.filter((x) => !ids.includes(x.id) || !av.rdv.has(x.id));
    await chRestaurer(av, p.id);
    if (deja) toast('Le patient a déjà été prévenu du déplacement.', 'alerte');
  }]]);
}
// Déplacement de plusieurs rendez-vous choisis, depuis le planning ou la recherche d'un créneau
async function dsDeplacer(r, c, ids) {
  const av = chAvant(), de = [r.date, r.heure, r.praticienId, r.duree];
  Object.assign(r, c, { modifiePar: agMoiNom(), maj: agNow() });
  agRappelAZero(r, de[0] + de[1]);
  const res = dsAppliquer(r, de, ids, c);
  await agEnregistrer();
  if (S.view === 'agenda') render();
  if (!AGX.deplacer) fenVerifier();
  await dsFin(res, av);
}
