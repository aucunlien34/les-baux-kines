// Fin de traitement : un seul traitement en cours par patient, patient.traitement = { debut, nb (séances) ou fin (date butoir), rappelLe }.
// Les 3 dernières séances portent une note automatique, avec une cloche pour proposer le renouvellement d'ordonnance par SMS.
'use strict';

const TR_DERNIERES = 3;
// Séance comptée : venue, prévue ou manquée ; annulée par le patient le jour même aussi.
// Non comptée : annulée par le cabinet, ou patient ayant prévenu (excusé, ou annulée avant le jour même)
function trCompte(r) {
  if (r.type === 'perso') return false;
  if (!agActif(r)) return agAnnulePar(r) === 'patient' && !!r.annuleLe && agLocal(r.annuleLe).slice(0, 10) >= r.date;
  return r.statut !== 'excuse';
}
function trSeances(p, t = p && p.traitement) {
  if (!t || !(t.nb || t.fin)) return [];
  return agRdvPatient(p.id).filter((x) => x.date >= (t.debut || '') && (!t.fin || x.date <= t.fin) && trCompte(x)).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
}
// Note d'un rendez-vous parmi les dernières séances : { reste, texte } ou null
function trNote(r) {
  const p = r.type === 'perso' || !agActif(r) ? null : agPatient(r.patientId), t = p && p.traitement;
  if (!t || !(t.nb || t.fin)) return null;
  const l = trSeances(p), i = l.findIndex((x) => x.id === r.id);
  if (i < 0) return null;
  const reste = (Number(t.nb) || l.length) - i;
  if (reste < 1 || reste > TR_DERNIERES) return null;
  return { reste, texte: (reste === 1 ? 'Dernière séance' : `Plus que ${reste} séances`) + (t.fin ? ` (fin le ${D.fr(t.fin).slice(0, 5)})` : ''), rappelLe: t.rappelLe || '' };
}
// En haut du rendez-vous sur le planning
function trNoteHTML(r, court) {
  const n = trNote(r);
  if (!n) return '';
  const titre = n.texte + ' : ' + (n.rappelLe ? 'renouvellement déjà demandé le ' + D.fr(agLocal(n.rappelLe).slice(0, 10)) : 'proposer le renouvellement d’ordonnance par SMS');
  const cloche = `<button type="button" class="tr-cloche ${n.rappelLe ? 'fait' : ''}" data-ordo="${esc(r.id)}" title="${esc(titre)}" aria-label="${esc(titre)}">${ico('bell', 13)}</button>`;
  return court ? `<span class="tr-court ${n.reste === 1 ? 'der' : ''}">${cloche}${n.reste === 1 ? 'fin' : n.reste}</span> ` : `<div class="tr-note ${n.reste === 1 ? 'der' : ''}">${cloche}<span>${esc(n.texte)}</span></div>`;
}
// Dans la fiche du rendez-vous
function trBandeau(box, r) {
  const n = r && trNote(r);
  box.hidden = !n;
  if (!n) return;
  box.className = 'tr-bandeau' + (n.reste === 1 ? ' der' : '');
  box.innerHTML = `<b>${esc(n.texte)}</b><span class="small">${n.rappelLe ? 'Renouvellement demandé le ' + esc(D.fr(agLocal(n.rappelLe).slice(0, 10))) : ''}</span><button type="button" class="btn sm">${ico('bell', 15)}SMS : renouveler l’ordonnance</button>`;
  box.querySelector('button').onclick = () => trSmsOrdo(r);
}
function trSmsOrdo(r) {
  const p = agPatient(r.patientId);
  if (!p) return;
  if (!rpMobile(p)) return toast(`${agNomPatient(p)} n’a pas de portable${p.tel ? ' : à appeler au ' + agTel(p.tel) : ''}.`, 'alerte');
  ouvrirSmsLibre(p, rpMobile(p), { titre: 'Renouvellement d’ordonnance · ' + agNomPatient(p), texte: rpTexte(rpReglages().modeleOrdo, r), envoye: () => trDemandee(p) });
}
// Renouvellement demandé au patient : noté dans son traitement
async function trDemandee(p) {
  const x = agPatient(p.id);
  if (!x || !x.traitement) return;
  x.traitement = { ...x.traitement, rappelLe: agNow() }; x.maj = agNow();
  await agEnregistrer();
  if (S.view === 'agenda') { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); }
  fenVerifier();
}
document.addEventListener('click', (e) => {
  const b = e.target.closest && e.target.closest('[data-ordo]');
  if (!b) return;
  e.preventDefault(); e.stopPropagation();
  const r = AG.rdv.find((x) => x.id === b.dataset.ordo);
  masquerSurvol();
  if (r) trSmsOrdo(r);
}, true);

// ---------------- Réglage, dans la fiche du patient et dans celle du rendez-vous ----------------
const trChampsHTML = (p) => {
  const t = p.traitement || {};
  return `<div class="tr-champs" id="ptTr" data-pid="${esc(p.id || '')}" data-t="${esc(JSON.stringify(p.traitement || null))}"><h4 class="ag-rg-t">Traitement en cours</h4><div class="grid3">
      <label class="field"><span>À partir du</span><input type="date" id="ptTrDe" value="${esc(t.debut || '')}"></label>
      <label class="field"><span>Nombre de séances</span><input type="number" id="ptTrNb" min="1" max="300" value="${esc(String(t.nb || ''))}"></label>
      <label class="field"><span>ou jusqu’au</span><input type="date" id="ptTrFin" value="${esc(t.fin || '')}"></label></div><p class="small" id="ptTrInfo" aria-live="polite"></p></div>`;
};
function trLire(el) {
  const b = $('#ptTr', el), avant = JSON.parse(b.dataset.t), nb = Math.max(0, Math.min(300, Math.round(Number($('#ptTrNb', b).value) || 0))), fin = nb ? '' : $('#ptTrFin', b).value;
  if (!nb && !fin) return null;
  const n = { debut: $('#ptTrDe', b).value || D.today(), nb, fin };
  return avant && ['debut', 'nb', 'fin'].every((k) => (avant[k] || '') === (n[k] || '')) ? avant : n;
}
function trLier(el) {
  const b = $('#ptTr', el), de = $('#ptTrDe', b), nb = $('#ptTrNb', b), fin = $('#ptTrFin', b);
  const info = () => {
    const t = trLire(el), p = agPatient(b.dataset.pid);
    const l = t && p ? trSeances(p, t) : [], faites = l.filter((x) => x.date < D.today()).length;
    $('#ptTrInfo', b).textContent = !t || !p ? '' : `${faites} séance${faites > 1 ? 's' : ''} faite${faites > 1 ? 's' : ''}, ${l.length - faites} prévue${l.length - faites > 1 ? 's' : ''}${t.nb ? (l.length >= t.nb ? ` ; la ${t.nb}e est le ${D.fr(l[t.nb - 1].date)}` : ` ; ${t.nb - l.length} à prendre`) : ''}.`;
  };
  nb.addEventListener('input', () => { if (nb.value) { fin.value = ''; if (!de.value) de.value = D.today(); } info(); });
  fin.addEventListener('change', () => { if (fin.value) { nb.value = ''; if (!de.value) de.value = D.today(); } info(); });
  de.addEventListener('change', info);
  info();
}
