// Les Baux Kinés — patient prévenu d'un changement de rendez-vous : par quels moyens, et où en est le message
// • Changement : annulation, déplacement, ou rendez-vous ajouté puis envoyé au patient. Les rappels de la veille n'en font pas partie :
//   un patient prévenu est la norme, seul un rappel qui n'est pas parti est signalé (pvRappelRouge).
// • Moyens : 'sms', 'mail', et le secrétariat : 'tel' (par téléphone) ou 'pers' (en personne). États : 'att' | 'env' | 'recu' | 'ko'.
'use strict';

const PV_LIB = { sms: 'SMS', mail: 'E-mail', tel: 'Secrétariat, par téléphone', pers: 'Secrétariat, en personne' };
const PV_ETATS = { att: 'en attente', env: 'envoyé', recu: 'reçu', ko: 'en échec' };
const pvEtatEnvoi = (e) => (e.erreur || e.rappelSmsEtat === 'nonrecu' || (!e.rappelSms && !e.rappelMail && (Number(e.rappelSmsEssais) || 0) >= 3) ? 'ko' : !(e.rappelSms || e.rappelMail) ? 'att' : e.rappelSmsEtat === 'recu' ? 'recu' : 'env');
// Dernier changement du rendez-vous : { quoi: 'annule' | 'deplace' | 'ajoute', le }
function pvChangement(r) {
  const h = (r.histo || []).filter((x) => x.q === 'dep' || x.q === 'ann' || x.q === 'ret').pop();
  if (!agActif(r)) return { quoi: 'annule', le: r.annuleLe || (h && h.le) || '' };
  return h && h.q === 'dep' ? { quoi: 'deplace', le: h.le } : { quoi: 'ajoute', le: h ? h.le : r.creeLe || '' };
}
// Messages qui annoncent ce dernier changement
function pvEnvois(r) {
  const q = r.date + r.heure;
  if (!agActif(r)) return AG.envois.filter((e) => !e.maintien && !e.sans && e.patientId === r.patientId && ((r.annulationId && e.annulation === r.annulationId) || (e.genre === 'annulation' && e.pourRdv === r.id)) && e.le >= (r.annuleLe || ''));
  return AG.envois.filter((e) => !e.annulation && !e.sans && e.genre !== 'rappel' && e.patientId === r.patientId && ((e.rdvs || []).includes(r.id + '|' + q) || (e.genre === 'deplacement' && (e.rdvId === r.id || e.pourRdv === r.id) && (!e.rdvQuand || e.rdvQuand === q) && e.le >= pvChangement(r).le)));
}
// [{ canal, etat, le }], un par moyen (le meilleur état)
function pvMoyens(r) {
  if (!r || r.type === 'perso') return [];
  const rang = { ko: 0, att: 1, env: 2, recu: 3 }, m = new Map();
  for (const e of pvEnvois(r)) { const x = { canal: e.type, etat: pvEtatEnvoi(e), le: e.rappelSms || e.rappelMail || e.le }, a = m.get(e.type); if (!a || rang[x.etat] >= rang[a.etat]) m.set(e.type, x); }
  if (!agActif(r)) for (const c of aiVoix(r)) m.set(c, { canal: c, etat: '', le: r.absPrevenu });
  const v = !agActif(r) ? null : r.depPrevenu && r.depPrevenu.quand === r.date + r.heure ? r.depPrevenu : null;
  if (v) { const c = v.moyen === 'pers' ? 'pers' : 'tel'; m.set(c, { canal: c, etat: '', le: v.le }); }
  return ['sms', 'mail', 'pers', 'tel'].map((k) => m.get(k)).filter(Boolean);
}
const pvDit = (l) => l.map((x) => PV_LIB[x.canal] + (x.etat ? ' ' + PV_ETATS[x.etat] + (x.canal === 'sms' && x.etat === 'env' ? ', remise pas confirmée' : '') : '')).join(', ');
const pvPrevenu = (r) => pvMoyens(r).some((x) => x.etat !== 'ko');

// ---------------- Icônes ----------------
const PV_TRACES = {
  sms: '<path d="M4 4.5h16a1 1 0 0 1 1 1V16a1 1 0 0 1-1 1h-8.5L7 21v-4H4a1 1 0 0 1-1-1V5.5a1 1 0 0 1 1-1z"/><path d="M8 10.8h.01M12 10.8h.01M16 10.8h.01" stroke-width="3"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 7l8.5 6.5L20.5 7"/>',
  tel: '<path d="M6.5 3.5h3l1.5 4.5-2 1.5a12 12 0 0 0 5.5 5.5l1.5-2 4.5 1.5v3a2 2 0 0 1-2.2 2A17 17 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z"/>',
  pers: '<circle cx="12" cy="7.5" r="4"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/>',
};
const PV_FOND = { sms: '#1f8a4c', mail: '#1f6fd0', tel: '#6b4fa0', pers: '#6b4fa0' }, PV_PASTILLE = { att: '#f08c00', env: '#f5c400', recu: '#22a447', ko: '#d0342c' };
const pvTrace = (k, t, w) => `<g transform="${t}" fill="none" stroke="#fff" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round">${PV_TRACES[k]}</g>`;
const pvPastille = (etat) => (PV_PASTILLE[etat] ? `<circle cx="36" cy="36" r="7" fill="${PV_PASTILLE[etat]}" stroke="#fff" stroke-width="2"/>` : '');
// Un moyen : son pictogramme. SMS et e-mail : une seule icône partagée par un trait oblique
const pvSvg = (dessin, etat, taille) => `<svg class="pv-ico" width="${taille}" height="${taille}" viewBox="0 0 44 44" aria-hidden="true">${dessin}${pvPastille(etat)}</svg>`;
const pvIcone = (canal, etat = '', taille = 20) => pvSvg(`<rect x="1" y="1" width="38" height="38" rx="8" fill="${PV_FOND[canal]}"/>${pvTrace(canal, 'translate(5 5) scale(1.25)', 2.2)}`, etat, taille);
const pvIconeDouble = (etat = '', taille = 20) => pvSvg(`<path d="M9 1H39L1 39V9a8 8 0 0 1 8-8z" fill="${PV_FOND.sms}"/><path d="M39 1V31a8 8 0 0 1-8 8H1z" fill="${PV_FOND.mail}"/><path d="M39.5 .5L.5 39.5" stroke="#fff" stroke-width="2.4"/>${pvTrace('sms', 'translate(2.5 2) scale(.74)', 2.9)}${pvTrace('mail', 'translate(19.5 19.5) scale(.74)', 2.9)}`, etat, taille);
// Icônes d'un rendez-vous (planning, listes) ; '' si rien à montrer
function pvIcones(l, taille = 20) {
  if (!l.length) return '';
  const s = l.find((x) => x.canal === 'sms'), m = l.find((x) => x.canal === 'mail'), v = l.filter((x) => x.canal === 'tel' || x.canal === 'pers'), rang = ['ko', 'att', 'env', 'recu'];
  const deux = s && m ? pvIconeDouble(rang[Math.max(rang.indexOf(s.etat), rang.indexOf(m.etat))], taille) : [s, m].filter(Boolean).map((x) => pvIcone(x.canal, x.etat, taille)).join('');
  return `<span class="pv-icos" role="img" title="Prévenu : ${esc(pvDit(l))}" aria-label="Prévenu : ${esc(pvDit(l))}">${deux}${v.map((x) => pvIcone(x.canal, '', taille)).join('')}</span>`;
}

// ---------------- Rappel de la veille pas parti ----------------
// Raison, ou '' : rpNonAverti (échec, ni portable ni e-mail), ou heure d'envoi passée d'une heure sans départ ni place dans la file
function pvRappelRouge(r) {
  const na = rpNonAverti(r);
  if (na) return na;
  const rg = rpReglages(), auj = D.today(), delai = Math.max(1, Number(rg.delai) || 1), p = agPatient(r.patientId);
  if (r.type === 'perso' || !agActif(r) || r.statut || !p || p.sansRappel || icSansRappel(r) || r.date <= auj || r.date > D.addDays(auj, delai) || (!rg.sms && !rg.mail)) return '';
  if (rmEtat(r) === 'inconnue' && rmRappel(r) && !r.rappelMail && !rpEnvoiManuel(r, 'mail') && !rpEnvoiManuel(r, 'sms')) return 'remise du SMS de rappel inconnue';
  if (r.rappelMail || (r.rappelSms && r.rappelSmsEtat !== 'nonrecu') || rpEfface(r) || rpTraite(r) || rpRetire(r) || rpEnvoiManuel(r, 'sms') || rpEnvoiManuel(r, 'mail')) return '';
  if (r.creeLe && agLocal(r.creeLe).slice(0, 10) >= D.addDays(r.date, -delai)) return ''; // pris après le moment du rappel
  const n = rpMinutes(new Date()), sms = rg.sms && rpMobile(p), mail = rg.mail && rpMailOk(p.email), tard = (h) => r.date < D.addDays(auj, delai) || n > agMin(h || '10:00') + 60;
  if (sms ? !tard(rg.smsHeure) || (rpPlanCache().get(r.id) || 0) > Date.now() : !mail || !tard(rg.heure)) return '';
  return sms ? 'SMS de rappel pas encore parti' : 'e-mail de rappel pas encore parti';
}
// Plan d'envoi des SMS : relu au plus toutes les 5 secondes (le planning l'interroge pour chaque rendez-vous)
const PVX = { t: 0, plan: new Map() };
function rpPlanCache() { if (Date.now() - PVX.t > 5000) { PVX.t = Date.now(); PVX.plan = rpPrevus(Date.now()); } return PVX.plan; }

// ---------------- Déjà prévenu par le secrétariat ----------------
// moyen : 'tel' | 'pers' ; '' : à nouveau pas prévenu. Annulation : tous les rendez-vous de ce patient dans la même annulation
async function pvSecretariat(r0, moyen, qui = agMoiNom()) {
  const r = AG.rdv.find((x) => x.id === r0.id), now = agNow();
  if (!r) return;
  if (!agActif(r) && r.annulationId) return aiPrevenu(r.annulationId, r.patientId, !!moyen, qui, moyen);
  if (!agActif(r)) { delete r.absMoyen2; if (moyen) Object.assign(r, { absPrevenu: now, absMoyen: moyen }); else { delete r.absPrevenu; delete r.absMoyen; } }
  else if (moyen) r.depPrevenu = { quand: r.date + r.heure, le: now, moyen, par: qui }; else delete r.depPrevenu;
  // Rétabli après une annulation annoncée : c'est réglé (ou de nouveau à dire)
  const m = agActif(r) && r.maintenu;
  if (m) for (const x of AG.rdv) if (x.maintenu && x.maintenu.id === m.id) { const { fait, faitLe, par, ...nu } = x.maintenu; x.maintenu = moyen ? { ...nu, fait: moyen, faitLe: now, par: qui } : nu; x.maj = now; }
  r.maj = now; r.modifiePar = qui;
  await agEnregistrer();
}
// Boutons SMS, e-mail et secrétariat (en personne, téléphone). attr : (moyen) → attribut du bouton ; canaux : moyens d'écrire possibles
// saisir : moyens dont le contact manque, demandé au clic
const pvBoutons = (attr, canaux, actif = '', saisir = []) => `<span class="pv-btns">${['sms', 'mail'].map((c) => `<button type="button" class="pv-b" ${attr(c)} ${canaux.includes(c) || saisir.includes(c) ? '' : 'disabled'} title="${canaux.includes(c) ? (c === 'sms' ? 'Envoyer un SMS' : 'Envoyer un e-mail') : saisir.includes(c) ? (c === 'sms' ? 'Pas de portable : le saisir' : 'Pas d’e-mail : le saisir') : c === 'sms' ? 'Pas de portable' : 'Pas d’e-mail, ou envoi non réglé'}" aria-label="${c === 'sms' ? 'SMS' : 'E-mail'}">${pvIcone(c, '', 24)}</button>`).join('')}<span class="pv-sec"><span>Secrétariat</span>${['pers', 'tel'].map((c) => `<button type="button" class="pv-b ${actif.includes(c) ? 'on' : ''}" ${attr(c)} aria-pressed="${actif.includes(c)}" title="Déjà prévenu ${c === 'pers' ? 'en personne' : 'par téléphone'}" aria-label="Déjà prévenu ${c === 'pers' ? 'en personne' : 'par téléphone'}">${pvIcone(c, '', 24)}</button>`).join('')}</span></span>`;
