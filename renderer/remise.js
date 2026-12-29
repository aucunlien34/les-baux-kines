// Les Baux Kinés — remise des SMS : seul l'accusé de réception prouve que le patient a eu son SMS
// • « Envoyé » (accepté par le réseau) ne suffit pas : le SMS reste dans « À prévenir » jusqu'à l'accusé, puis va dans l'archive.
// • Sans accusé après RM_DELAI : « remise inconnue » (téléphone éteint, réseau…). Jamais renvoyé tout seul ; à la main, ou patient prévenu autrement.
// • Il quitte aussi la liste quand il n'a plus d'objet : rendez-vous passé, ou message sans rendez-vous parti depuis RM_GARDE jours.
// • Plusieurs SMS de suite sans accusé par la même SIM : alerte (bandeau, et notification sur le PC relié au téléphone).
'use strict';

const RM_DELAI = 2 * 3600000, RM_GARDE = 7, RM_PANNE = 5, RM_PANNE_DELAI = 15 * 60000;

// '' (pas parti) | 'recu' | 'nonrecu' | 'main' (parti d'un autre téléphone : jamais d'accusé) | 'attente' | 'inconnue'
function rmEtat(x, t = Date.now()) {
  if (!x || !x.rappelSms) return '';
  if (x.rappelSmsEtat === 'recu' || x.rappelSmsEtat === 'nonrecu') return x.rappelSmsEtat;
  if (x.parMain || x.rappelSmsNb === 0) return 'main';
  return t - Date.parse(x.rappelSms) < RM_DELAI ? 'attente' : 'inconnue';
}
const RM_LIB = { recu: 'reçu', nonrecu: 'non reçu', main: 'envoyé', attente: 'envoyé, remise en attente', inconnue: 'envoyé, remise inconnue' };
const rmLib = (x) => RM_LIB[rmEtat(x)] || '';
const rmSans = (x) => ['attente', 'inconnue'].includes(rmEtat(x));

// Dernier rendez-vous dont parle le message (date + heure) ; '' : aucun
function rmPour(e) {
  if (e.rdvQuand) return e.rdvQuand;
  if (e.rdvs && e.rdvs.length) return e.rdvs.map((x) => x.split('|')[1] || '').sort().pop();
  const l = AG.rdv.filter((r) => (e.annulation && r.annulationId === e.annulation && r.patientId === e.patientId) || (e.maintienId && (r.maintenu || {}).id === e.maintienId) || r.id === (e.rdvId || e.pourRdv));
  return l.map((r) => r.date + r.heure).sort().pop() || '';
}
const rmMaintenant = () => aiMaintenant();
// Rappel automatique parti, sans accusé, encore utile à suivre
function rmRappel(r) {
  if (!rmSans(r) || r.type === 'perso' || !agActif(r) || r.statut || r.date + r.heure < rmMaintenant() || r.remiseClasse === r.date + r.heure) return false;
  return !!agPatient(r.patientId) && !rpEfface(r) && !rpTraite(r) && !rpRetire(r, 'sms') && !rpSmsRecu({ ...r, rappelSms: '' });
}
// Le message ne dit plus vrai (rendez-vous rétabli, annulé ou déplacé depuis), ou le patient a été prévenu autrement
function rmPerime(e) {
  if (e.annulation && !e.maintien) { const l = AG.rdv.filter((r) => r.annulationId === e.annulation && r.patientId === e.patientId); return !l.length || l.some((r) => r.absPrevenu); }
  if (e.maintienId) return !AG.rdv.some((r) => (r.maintenu || {}).id === e.maintienId && agActif(r));
  const id = e.rdvId || e.pourRdv, r = id && AG.rdv.find((x) => x.id === id);
  if (!id) return false;
  return !r || agActif(r) === (e.genre === 'annulation') || (!!e.rdvQuand && e.rdvQuand !== r.date + r.heure);
}
// Message envoyé à la main (déplacement, annulation, liste…), sans accusé
function rmEnvoi(e) {
  if (e.type !== 'sms' || !rmSans(e) || e.test || e.sans || e.remiseClasse) return false;
  if (rmPerime(e)) return false;
  const q = rmPour(e);
  return q ? q >= rmMaintenant() : Date.now() - Date.parse(e.rappelSms) < RM_GARDE * 86400000;
}
// SMS sans accusé à garder dans « À prévenir »
function rmListe() {
  const out = [], auj = D.today();
  for (let i = 0; i <= 4; i++) for (const r of agRdvDuJour(D.addDays(auj, i))) if (rmRappel(r)) out.push(r);
  return out.concat(AG.envois.filter(rmEnvoi));
}
function rmQuand(x) { const l = agLocal(x.rappelSms); return (l.slice(0, 10) === D.today() ? '' : `le ${D.fr(l.slice(0, 10)).slice(0, 5)} `) + `à ${l.slice(11, 16)}`; }
const rmTexte = (x) => (rmEtat(x) === 'inconnue' ? `remise inconnue (envoyé ${rmQuand(x)})` : `envoyé ${rmQuand(x)}, remise en attente`);
// Réglé à la main, ou renvoyé : cet envoi n'est plus suivi (un accusé tardif est quand même noté)
function rmClasser(x) { x.remiseClasse = x.type === 'sms' ? agNow() : x.date + x.heure; x.maj = agNow(); }

// ---------------- Panne probable ----------------
// Par SIM : les RM_PANNE derniers SMS partis depuis 15 minutes au moins, sans un seul accusé → [{ sim, n, depuis }]
function rmPannes(t = Date.now()) {
  const l = [], sims = new Map(), voir = (x) => { const e = rmEtat(x, t), le = Date.parse(x.rappelSms || ''); if (e && e !== 'main' && t - le < 86400000) l.push({ e, le, sim: Number(x.rappelSmsSim) || 0 }); };
  AG.envois.forEach(voir);
  for (let i = 0; i <= 4; i++) agRdvDuJour(D.addDays(D.today(), i)).forEach(voir);
  for (const x of l.sort((a, b) => b.le - a.le)) { if (!sims.has(x.sim)) sims.set(x.sim, []); sims.get(x.sim).push(x); }
  const out = [];
  for (const [sim, s] of sims) {
    const i = s.findIndex((x) => x.e === 'recu'), suite = (i < 0 ? s : s.slice(0, i)).filter((x) => t - x.le >= RM_PANNE_DELAI);
    if (suite.length >= RM_PANNE) out.push({ sim, n: suite.length, depuis: suite[suite.length - 1].le });
  }
  return out.sort((a, b) => a.sim - b.sim);
}
const rmPanneTexte = (x) => `${x.sim ? (rpNomSim(x.sim) || 'SIM ' + x.sim) + ' : ' : ''}aucun accusé pour les ${x.n} derniers SMS, depuis ${agLocal(new Date(x.depuis).toISOString()).slice(11, 16)}`;
const rmPanneHTML = () => { const l = rmPannes(); return l.length ? `<div class="notice alerte" id="rmPanne" style="margin-bottom:12px"><b>Les SMS n’arrivent peut-être plus.</b> ${l.map((x) => esc(capitaliser(rmPanneTexte(x)))).join('<br>')}. <button type="button" class="btn sm" data-rmtest>Envoyer un SMS de test…</button></div>` : ''; };
// Une notification par SIM et par jour, sur le PC relié au téléphone
const RM_VU = 'lbk-sms-panne';
function rmNotifs() {
  if (!AG || !RPX.smsApp || rpAilleurs()) return [];
  let vu; try { vu = JSON.parse(localStorage.getItem(RM_VU) || '{}'); } catch { vu = {}; }
  if (!vu || vu.jour !== D.today()) vu = { jour: D.today(), sims: [] };
  const l = rmPannes().filter((x) => !vu.sims.includes(x.sim));
  if (!l.length) return [];
  localStorage.setItem(RM_VU, JSON.stringify({ jour: vu.jour, sims: [...vu.sims, ...l.map((x) => x.sim)] }));
  return l.map((x) => ({ titre: 'Les SMS n’arrivent peut-être plus', texte: capitaliser(rmPanneTexte(x)) + '.', erreur: true }));
}
