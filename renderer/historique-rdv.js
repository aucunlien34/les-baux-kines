// Les Baux Kinés — historique d'un rendez-vous
// • Prise, déplacements, annulations (avec la cause), rétablissements, rappels et messages : quand, par qui, et avec quel outil.
// • r.histo : [{ q, le, par, … }], complété à chaque enregistrement de l'agenda en comparant avec l'état précédent (hiNoter) :
//   aucun écran n'a donc à y penser. Les changements reçus d'un autre PC y sont déjà notés par lui (hiPrendre).
//   q : 'dep' (de, a : [date, heure, kiné, durée]) | 'ann' (qui, motif, op) | 'ret' | 'pre' (présence : de, a) | 'rap' (rappel de l'ancien horaire)
// • La prise vient de creeLe / creePar ; les messages, des rappels du rendez-vous et de AG.envois.
'use strict';

const HI = { vu: new Map() };
const hiEtat = (r) => [r.date, r.heure, r.praticienId, Number(r.duree) || 0, r.statut === 'venu' ? '' : r.statut || ''];
function hiPrendre() { HI.vu = new Map(AG.rdv.filter((r) => r.type !== 'perso').map((r) => [r.id, hiEtat(r)])); }
function hiAjouter(r, x) { r.histo = [...(r.histo || []), { le: agNow(), par: r.modifiePar || agMoiNom(), ...x }].slice(-80); }
function hiNoter() {
  const vu = new Map();
  for (const r of AG.rdv) {
    if (r.type === 'perso') continue;
    const b = hiEtat(r), a = HI.vu.get(r.id);
    vu.set(r.id, b);
    if (!a || a.every((x, i) => x === b[i])) continue;
    if (a.slice(0, 4).some((x, i) => x !== b[i])) {
      // Déplacement aussitôt annulé (« Annuler » de la notification) : rien à retenir
      const l = r.histo || [], d = l[l.length - 1];
      if (d && d.q === 'dep' && Date.now() - Date.parse(d.le) < 60000 && d.de.every((x, i) => x === b[i])) r.histo = l.slice(0, -1).filter((x) => !(x.q === 'rap' && (x.le === r.rappelSms || x.le === r.rappelMail)));
      else hiAjouter(r, { q: 'dep', de: a.slice(0, 4), a: b.slice(0, 4) });
    }
    if (a[4] === b[4]) continue;
    if (b[4] === 'annule') hiAjouter(r, { q: 'ann', ...(r.annuleLe ? { le: r.annuleLe } : {}), qui: agAnnulePar(r), motif: r.annuleMotif || r.annuleCause || '', op: r.annulationId || '' });
    else if (a[4] === 'annule') hiAjouter(r, { q: 'ret' });
    else if ([a[4], b[4]].some((s) => s === 'absent' || s === 'excuse')) hiAjouter(r, { q: 'pre', de: a[4], a: b[4] });
  }
  HI.vu = vu;
}
// Rendez-vous déplacé : son rappel déjà parti est remis à zéro, mais reste dans l'historique
function hiGarderRappels(r, avant) {
  if (r.rappelSms) hiAjouter(r, { q: 'rap', canal: 'sms', le: r.rappelSms, par: '', pour: avant, etat: r.rappelSmsEtat || '' });
  if (r.rappelMail) hiAjouter(r, { q: 'rap', canal: 'mail', le: r.rappelMail, par: '', pour: avant });
}
// Ancien horaire du dernier déplacement ([date, heure, kiné, durée]), ou null
function hiAncien(r) { const d = (r.histo || []).filter((x) => x.q === 'dep' && x.de.slice(0, 3).some((v, i) => v !== x.a[i])).pop(); return d ? d.de : null; }

// ---------------- Lecture ----------------
// Outil : le nom noté se termine par « (téléphone) » quand le geste vient de l'appli mobile
function hiOutil(par) {
  const n = String(par || '');
  if (/ \(téléphone\)$/.test(n) || /^Téléphone\b/.test(n)) return ['phone', 'Téléphone', n.replace(/ \(téléphone\)$/, '').replace(/^Téléphone ?/, '')];
  if (n === 'Report automatique' || n === 'Import') return ['ecran', 'PC', n];
  return ['ecran', 'PC', n];
}
const hiSlot = ([d, h, k], avecKine = true) => `${lrDate(d)} à ${h}${avecKine ? ' avec ' + agNomPrat(k) : ''}`;
// Messages liés à ce rendez-vous (rappel, déplacement, annulation, liste, message libre)
function hiEnvois(r) {
  const ops = new Set([r.annulationId, ...(r.histo || []).map((x) => x.op)].filter(Boolean));
  return AG.envois.filter((e) => e.rdvId === r.id || e.pourRdv === r.id || (e.rdvs || []).some((x) => x.startsWith(r.id + '|')) || (e.annulation && ops.has(e.annulation) && e.patientId === r.patientId));
}
const hiMoyen = (m) => (m === 'pers' ? 'en personne' : 'par téléphone'); // prévenu par le secrétariat
// Du plus ancien au plus récent : [{ le, ic, titre, detail, par, outil: [icône, texte], genre }]
function hiLignes(r) {
  const out = [], h = r.histo || [], premier = h.find((x) => x.q === 'dep');
  const ligne = (le, ic, titre, detail, par, plus = {}) => { const [oi, ot, qui] = hiOutil(par); out.push({ le: le || '', ic, titre, detail, par: qui, outil: [oi, ot], genre: '', ...plus }); };
  ligne(r.creeLe, r.importe ? 'transfert' : 'calplus', r.importe ? 'Importé' : 'Pris', hiSlot(premier ? premier.de : hiEtat(r)), r.creePar);
  const annule = (x) => ligne(x.le, 'calx', 'Annulé' + ({ patient: ' par le patient', cabinet: ' par le cabinet' }[x.qui] || ''), x.motif || 'cause non précisée', x.par, { genre: 'non' });
  for (const x of h) {
    if (x.q === 'dep') {
      const [d0, h0, k0, n0] = x.de, [d1, h1, k1, n1] = x.a, bouge = d0 !== d1 || h0 !== h1;
      ligne(x.le, bouge ? 'agenda' : 'crayon', bouge ? 'Déplacé' : k0 !== k1 ? 'Changement de kiné' : 'Durée modifiée', !bouge && k0 === k1 ? `${n0} → ${n1} min` : bouge ? `${hiSlot(x.de, k0 !== k1)} → ${hiSlot(x.a, k0 !== k1)}` : `${agNomPrat(k0)} → ${agNomPrat(k1)}`, x.par);
    } else if (x.q === 'ann') annule(x);
    else if (x.q === 'ret') ligne(x.le, 'refresh', 'Rétabli', '', x.par);
    else if (x.q === 'pre') ligne(x.le, 'patient', x.a === 'absent' || x.a === 'excuse' ? AG_STATUTS[x.a] : 'Absence retirée', '', x.par);
    else if (x.q === 'rap') rappel(x.canal, x.le, x.etat, x.pour, '');
  }
  function rappel(canal, le, etat, pour, erreur, lib = '') {
    out.push({ le, ic: canal === 'mail' ? 'mail' : 'sms', titre: `Rappel par ${canal === 'mail' ? 'e-mail' : 'SMS'}`, detail: [canal === 'mail' ? 'envoyé' : lib || RM_LIB[etat] || 'envoyé', pour !== r.date + r.heure ? `pour le ${lrDate(pour.slice(0, 10))} à ${pour.slice(10)}` : '', erreur].filter(Boolean).join(', '),
      par: 'Automatique', outil: canal === 'mail' ? ['ecran', 'PC'] : ['phone', 'Téléphone du cabinet'], genre: etat === 'nonrecu' ? 'non' : 'ok' });
  }
  // Annulé avant l'existence de l'historique
  if (r.statut === 'annule' && !h.some((x) => x.q === 'ann')) annule({ le: r.annuleLe || r.maj, qui: agAnnulePar(r), motif: r.annuleMotif || r.annuleCause || '', par: r.modifiePar });
  if (r.rappelSms) rappel('sms', r.rappelSms, r.rappelSmsEtat || '', r.date + r.heure, r.rappelSmsEtat === 'nonrecu' ? r.rappelSmsErreur || '' : '', rmLib(r));
  else if (r.rappelSmsErreur) out.push({ le: r.maj, ic: 'sms', titre: 'Rappel par SMS', detail: 'en échec, ' + r.rappelSmsErreur, par: 'Automatique', outil: ['phone', 'Téléphone du cabinet'], genre: 'non' });
  if (r.rappelMail) rappel('mail', r.rappelMail, '', r.date + r.heure, '');
  if (rpTraite(r) && r.rappelClasseLe) ligne(r.rappelClasseLe, r.rappelTraiteMoyen === 'pers' ? 'patient' : 'appel', 'Rappel : déjà prévenu', r.rappelTraiteMoyen ? hiMoyen(r.rappelTraiteMoyen) : '', r.rappelTraitePar, { genre: 'ok' });
  else if ((rpRetire(r) || rpEfface(r)) && r.rappelClasseLe) ligne(r.rappelClasseLe, 'corbeille', 'Rappel retiré', '', r.rappelTraitePar);
  if (r.depPrevenu) ligne(r.depPrevenu.le, r.depPrevenu.moyen === 'pers' ? 'patient' : 'appel', h.some((x) => x.q === 'dep' && x.le <= r.depPrevenu.le) ? 'Prévenu du déplacement' : 'Prévenu du rendez-vous', hiMoyen(r.depPrevenu.moyen) + (r.depPrevenu.quand !== r.date + r.heure ? `, pour le ${lrDate(r.depPrevenu.quand.slice(0, 10))} à ${r.depPrevenu.quand.slice(10)}` : ''), r.depPrevenu.par, { genre: 'ok' });
  for (const v of aiVoix(r)) ligne(r.absPrevenu, v === 'pers' ? 'patient' : 'appel', 'Prévenu de l’annulation', hiMoyen(v), r.modifiePar, { genre: 'ok' });
  if (r.maintenu && r.maintenu.fait) ligne(r.maintenu.faitLe, r.maintenu.fait === 'sans' ? 'corbeille' : r.maintenu.fait === 'pers' ? 'patient' : 'appel', r.maintenu.fait === 'sans' ? 'Patient non prévenu du maintien' : 'Prévenu du maintien', r.maintenu.fait === 'sans' ? 'choix du cabinet' : hiMoyen(r.maintenu.fait), r.maintenu.par, { genre: r.maintenu.fait === 'sans' ? '' : 'ok' });
  if (r.absSans) ligne(r.absSans, 'calx', 'Patient non prévenu', 'choix du cabinet', r.modifiePar);
  for (const e of hiEnvois(r)) {
    const mail = e.type === 'mail', fait = mail ? e.rappelMail : e.rappelSms, echec = e.erreur || e.rappelSmsEtat === 'nonrecu' || (!fait && (Number(e.rappelSmsEssais) || 0) >= 3);
    const quoi = e.maintien ? 'Maintien annoncé' : e.annulation ? 'Annulation annoncée' : { deplacement: 'Déplacement annoncé', ce: 'Rendez-vous annoncé', annulation: 'Annulation annoncée', ordo: 'Ordonnance à renouveler', libre: 'Message' }[e.genre] || (e.rdvs ? 'Rendez-vous envoyés' : 'Rappel');
    const etat = e.sans ? (e.traite ? 'non envoyé, patient prévenu ' + (e.traiteMoyen ? hiMoyen(e.traiteMoyen) : 'autrement') : 'non envoyé') : echec ? 'en échec' + (e.erreur || e.rappelSmsErreur ? ' : ' + (e.erreur || e.rappelSmsErreur) : '') : !fait ? 'en attente d’envoi' : mail ? 'envoyé' : rmLib(e);
    ligne(fait || e.le, mail ? 'mail' : 'sms', `${quoi} par ${mail ? 'e-mail' : 'SMS'}`, etat, e.par, { genre: echec ? 'non' : fait ? 'ok' : '', texte: e.texte || '' });
  }
  return out.sort((a, b) => a.le.localeCompare(b.le));
}
const hiQuand = (le) => { const l = agLocal(le); return l ? `${D.fr(l.slice(0, 10))} à ${l.slice(11, 16)}` : '—'; };
function hiHTML(r) {
  return `<table class="list hi-table"><thead><tr><th>Date</th><th>Événement</th><th>Par</th><th>Outil</th></tr></thead><tbody>${hiLignes(r).map((x) => `<tr class="${x.genre}">
      <td class="nw">${esc(hiQuand(x.le))}</td><td><span class="hi-ic">${ico(x.ic, 17)}</span><span><b>${esc(x.titre)}</b>${x.detail ? `<span class="hi-d">${esc(x.detail)}</span>` : ''}${x.texte ? `<details class="hi-msg"><summary>Message</summary>${esc(x.texte)}</details>` : ''}</span></td>
      <td>${esc(agQui(x.par) || '—')}</td><td class="nw">${ico(x.outil[0], 15)} ${esc(x.outil[1])}</td></tr>`).join('')}</tbody></table>`;
}
