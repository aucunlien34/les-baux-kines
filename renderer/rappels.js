// Les Baux Kinés — rappels de rendez-vous
// • E-mails : envoyés par le PC lui-même (serveur SMTP de la messagerie du cabinet), automatiquement chaque jour.
// • SMS : envoyés par le téléphone du cabinet, depuis l'appli mobile (écran « Rappels SMS »).
// Réglages communs : settings.rappels (partagés entre les PC) ; compte d'envoi : settings.rappelsMail (propre au PC,
// le mot de passe est chiffré par Windows côté hôte et ne repasse jamais par l'interface).
// Rendez-vous : rappelMail / rappelSms = date de l'envoi (synchronisée, donc jamais envoyé deux fois).

const RP_SMS = 'Bonjour {civilite} {nom}, rappel de votre rendez-vous de kinésithérapie {jour} à {heure} avec {kine}. En cas d\'imprévu, merci de prévenir au {tel}. {cabinet}';
// Ancien texte proposé : « ê » et « ’ » n'existent pas dans l'alphabet des SMS, le message comptait pour 3 SMS au lieu de 2
const RP_SMS_ANCIEN = 'Bonjour {civilite} {nom}, rappel de votre rendez-vous de kinésithérapie {jour} à {heure} avec {kine}. En cas d’empêchement, merci de prévenir au {tel}. {cabinet}';
const RP_ORDO = 'Bonjour {civilite} {nom}, vos séances de kinésithérapie touchent à leur fin. Pour continuer, pensez à faire renouveler votre ordonnance. {cabinet}';
// Mots remplacés dans les messages ; réglables dans « Envoi » (id du champ), les autres viennent du rendez-vous
const RP_CODES = [['cabinet', 'Nom du cabinet', 'rpCab'], ['tel', 'Téléphone du cabinet', 'rpTel'], ['adresse', 'Adresse du cabinet', 'rpAdr'], ['civilite', 'Civilité'], ['nom', 'Nom du patient'], ['prenom', 'Prénom du patient'], ['jour', 'Jour du rendez-vous'], ['date', 'Date courte'], ['heure', 'Heure'], ['kine', 'Kiné']];
const rpCode = (k) => `<code class="rp-code">{${k}}</code>`;
const RP_SUJET = 'Rappel : rendez-vous de kinésithérapie {jour} à {heure}';
const RP_MAIL = 'Bonjour {civilite} {nom},\n\nNous vous rappelons votre rendez-vous de kinésithérapie :\n\n    {jour} à {heure}\n    avec {kine}\n\nEn cas d’empêchement, merci de nous prévenir au plus tôt au {tel}.\n\nÀ bientôt,\n{cabinet}\n{adresse}';

function rpReglages() {
  const s = S.data.settings.rappels && typeof S.data.settings.rappels === 'object' ? S.data.settings.rappels : {};
  return { cabinet: 'Les Baux Kinés', tel: '', adresse: '', delai: 1, heure: '10:00', mail: false, sms: false, smsHeure: '10:00', smsLimite: 25, smsSoir: '20:30', sujet: RP_SUJET, modeleMail: RP_MAIL, modeleSms: RP_SMS, modeleOrdo: RP_ORDO, ...s, ...(s.modeleSms === RP_SMS_ANCIEN ? { modeleSms: RP_SMS } : {}) };
}
function rpCompte() {
  const c = S.data.settings.rappelsMail && typeof S.data.settings.rappelsMail === 'object' ? S.data.settings.rappelsMail : {};
  return { actif: false, host: '', port: 587, ssl: true, user: '', from: '', fromNom: '', noreply: true, ...c };
}

// Téléphone portable du patient (06, 07 ou +33 6/7) : le seul qui reçoit les SMS
// Numéro de portable (06 / 07) normalisé, '' sinon
function rpMobileNum(t) {
  const n = String(t || '').replace(/[^\d+]/g, '').replace(/^\+33/, '0').replace(/^0033/, '0');
  return /^0[67]\d{8}$/.test(n) ? n : '';
}
function rpMobile(p) {
  for (const t of [p && p.tel, p && p.tel2]) {
    const n = String(t || '').replace(/[^\d+]/g, '').replace(/^\+33/, '0').replace(/^0033/, '0');
    if (/^0[67]\d{8}$/.test(n)) return n;
  }
  return '';
}
const rpMailOk = (m) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(m || '').trim());

// Formats au choix des mots remplis d'après le rendez-vous ; jamais de surnom dans un message au patient
const RP_FORMATS = {
  civilite: [['court', 'M., Mme'], ['long', 'Monsieur, Madame']],
  nom: [['maj', 'NOM'], ['min', 'Nom']],
  jour: [['long', 'jeudi 31 décembre 2026'], ['sansannee', 'jeudi 31 décembre'], ['court', 'jeu. 31/12']],
  date: [['long', '31/12/2026'], ['court', '31/12'], ['lettres', '31 décembre']],
  heure: [['h', '10 h 15'], ['colle', '10h15'], ['points', '10:15']],
  kine: [['complet', 'Prénom NOM'], ['prenom', 'Prénom'], ['nom', 'NOM']],
};
function rpFormat(k, r, f) {
  const p = agPatient(r.patientId) || {}, t = P.get(r.praticienId), long = D.long(r.date), sans = long.replace(/ \d{4}$/, ''), h = Number(r.heure.slice(0, 2)), mn = r.heure.slice(3, 5);
  if (k === 'civilite') return f === 'long' ? ({ 'M.': 'Monsieur', Mme: 'Madame' }[p.civilite] || p.civilite || '') : p.civilite || '';
  if (k === 'nom') return f === 'min' ? (p.nom || '').toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (x, a, b) => a + b.toUpperCase()) : (p.nom || '').toUpperCase();
  if (k === 'jour') return f === 'court' ? `${long.slice(0, 3)}. ${D.fr(r.date).slice(0, 5)}` : f === 'sansannee' ? sans : long;
  if (k === 'date') return f === 'court' ? D.fr(r.date).slice(0, 5) : f === 'lettres' ? sans.replace(/^\S+ /, '') : D.fr(r.date);
  if (k === 'heure') return f === 'points' ? r.heure : f === 'colle' ? h + 'h' + (mn === '00' ? '' : mn) : (h + ' h ' + mn).replace(/ h 00$/, ' h');
  if (k === 'kine') return !t ? '' : (f === 'prenom' ? t.prenom : f === 'nom' ? (t.nom || '').toUpperCase() : '') || P.display(t);
  return '';
}
function rpTexte(modele, r, rg = rpReglages()) {
  const vals = { prenom: (agPatient(r.patientId) || {}).prenom || '', cabinet: rg.cabinet || '', tel: rg.tel || '', adresse: rg.adresse || '' };
  for (const k of Object.keys(RP_FORMATS)) vals[k] = rpFormat(k, r, (rg.formats || {})[k] || RP_FORMATS[k][0][0]);
  return String(modele || '').replace(/\{(\w+)\}/g, (x, k) => (k in vals ? vals[k] : x)).replace(/[ \t]{2,}/g, ' ').replace(/ ,/g, ',').trim();
}

// Rendez-vous à rappeler : patients, non annulés, du lendemain au délai choisi (on rattrape un jour manqué)
// Un rappel envoyé à la main (clic droit sur le rendez-vous) dans la période des rappels vaut le rappel automatique
function rpEnvoiManuel(r, canal) {
  const debut = D.addDays(r.date, -Math.max(1, Number(rpReglages().delai) || 1));
  const e = AG.envois.find((x) => ((x.rdvId === r.id && x.rdvQuand === r.date + r.heure) || (x.rdvs || []).includes(r.id + '|' + r.date + r.heure)) && x.type === canal && agLocal(x.le) >= debut && !x.erreur && x.rappelSmsEtat !== 'nonrecu' && (Number(x.rappelSmsEssais) || 0) < 3);
  return e ? e.rappelSms || e.rappelMail || e.le : '';
}
// Rattrapage du soir (20 h 30 par défaut, heure vide = aucun) : les rendez-vous du lendemain dont le SMS n'est pas parti
// sont envoyés, y compris ceux abandonnés après 3 échecs (3 nouveaux essais)
const rpMinutes = (d) => d.getHours() * 60 + d.getMinutes();
function rpSoir(maintenant = new Date()) { const h = rpReglages().smsSoir; return !!h && rpMinutes(maintenant) >= agMin(h); }
function rpAEnvoyer(canal, maintenant = new Date()) {
  const rg = rpReglages(), auj = D.today(), fin = D.addDays(auj, Math.max(1, Number(rg.delai) || 1));
  const out = [];
  for (let d = D.addDays(auj, 1); d <= fin; d = D.addDays(d, 1)) {
    for (const r of agRdvDuJour(d)) {
      if (r.type === 'perso' || !agActif(r) || r.statut || rpRetire(r)) continue;
      const p = agPatient(r.patientId);
      if (!p || p.sansRappel) continue;
      if (canal === 'sms' && (Number(r.rappelSmsEssais) || 0) >= (d === D.addDays(auj, 1) && rpSoir(maintenant) ? 6 : 3) && !r.rappelSms) continue;
      const contact = canal === 'mail' ? (rpMailOk(p.email) ? p.email.trim() : '') : rpMobile(p);
      out.push({ r, p, contact, fait: (canal === 'mail' ? r.rappelMail : r.rappelSms) || rpEnvoiManuel(r, canal) });
    }
  }
  return out.sort((a, b) => (a.r.date + a.r.heure).localeCompare(b.r.date + b.r.heure));
}

// Rappels SMS du jour, premiers rendez-vous d'abord : libérés à smsHeure (ou à smsSoir pour le lendemain, si c'est plus tôt).
// La cadence ne vient que de la limite glissante (rpPlanSms). « paquet » : groupe affiché, 1 = rappels, 0 = envois demandés.
function rpPaquetsSms(maintenant = new Date()) {
  const rg = rpReglages(), h0 = agMin(rg.smsHeure || '10:00'), t = rpMinutes(maintenant), demain = D.addDays(D.today(), 1), soir = rg.smsSoir ? agMin(rg.smsSoir) : Infinity;
  const items = rpAEnvoyer('sms', maintenant).filter((x) => x.contact).map((x) => { const h = x.r.date === demain ? Math.min(h0, soir) : h0; return { ...x, paquet: 1, heurePaquet: agHm(h), libere: t >= h }; });
  const restants = items.filter((x) => !x.fait), prochain = restants.find((x) => !x.libere);
  return { items, aEnvoyer: restants.filter((x) => x.libere), prochain: prochain ? prochain.heurePaquet : '', nbPaquets: items.length ? 1 : 0 };
}
// Départ prévu de chaque rappel pas encore parti : { id → instant }
function rpPrevus(t = Date.now()) {
  const l = rpPaquetsSms(new Date(t)).items.filter((x) => !x.fait);
  if (!l.length) return new Map();
  return rpPlanSms(Math.max(t, Math.min(...l.map((x) => new Date(`${D.today()}T${x.heurePaquet}`).getTime()))), l);
}

// ---------------- Compteur de SMS : limite glissante sur 30 minutes ----------------
// À tout moment, au plus rpMax() SMS partis dans les 30 dernières minutes (réglage, 25 par défaut) ; chaque place libérée laisse partir le suivant.
// Android compte chaque partie d'un message long comme un SMS (AOSP, SMSDispatcher : check(appli, nombre de parties)). Au-delà de sa
// limite, il affiche une confirmation par message, sans choix à retenir, et refuse s'il y en a plus de 5 en attente. Sa période est de
// 1 ou 30 minutes selon la version et la marque : 30 SMS au plus sur 30 minutes conviennent partout.
const RP_LIMITE = 30, RP_FENETRE = 30 * 60000;
const rpMax = () => Math.min(RP_LIMITE, Math.max(1, Math.round(Number(rpReglages().smsLimite)) || 25));
const RP_GSM = /^[\n\r @£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-.\/0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[\]~|€]*$/;
// Texte envoyé : apostrophes et tirets typographiques remplacés (sans perte), sinon le message double de taille
const rpSmsPropre = (s) => String(s || '').replace(/[’‘]/g, '\'').replace(/[“”«»]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/œ/g, 'oe').replace(/[\u00a0\u202f]/g, ' ').replace(/août/g, 'aout');
function rpNbSms(texte) {
  const t = rpSmsPropre(texte), gsm = RP_GSM.test(t), n = t.length + (gsm ? (t.match(/[\^{}\\[\]~|€]/g) || []).length : 0);
  return Math.max(1, gsm ? (n <= 160 ? 1 : Math.ceil(n / 153)) : n <= 70 ? 1 : Math.ceil(n / 67));
}
const rpNbTxt = (texte) => { const k = rpNbSms(texte); return `${texte.length} caractères, ${k} SMS`; };
// SMS partis du téléphone du cabinet dans les 30 dernières minutes : [[instant, nombre], …]
function rpPartis(t = Date.now()) {
  const out = [], voir = (x) => { const le = x.rappelSms ? Date.parse(x.rappelSms) : 0, n = x.rappelSmsNb === undefined ? 1 : Number(x.rappelSmsNb) || 0; if (n && le && le <= t + 60000 && t - le < RP_FENETRE) out.push([le, n]); };
  AG.envois.forEach(voir);
  for (let i = 0; i <= 3; i++) (AGX.jour.get(D.addDays(D.today(), i)) || []).forEach(voir);
  return out.sort((a, b) => a[0] - b[0]);
}
const rpCompteur = () => rpPartis().reduce((s, x) => s + x[1], 0);
// Heure de départ de chaque SMS prêt : { id → instant }. « Envoyer maintenant » (smsForce) passe devant, sans attendre.
function rpPlanSms(t = Date.now(), prets = null) {
  const partis = rpPartis(t), plan = new Map(), rg = rpReglages(), max = rpMax();
  const l = [...rpEnvoisSms().map((e) => ({ id: e.id, nb: rpNbSms(e.texte), force: (rpObjet(e.id) || {}).smsForce })),
    ...(prets || (rg.sms ? rpPaquetsSms(new Date(t)).aEnvoyer : [])).map((x) => ({ id: x.r.id, nb: rpNbSms(rpTexte(rg.modeleSms, x.r)), force: x.r.smsForce === x.r.date + x.r.heure }))];
  for (const x of l.filter((y) => y.force)) { plan.set(x.id, t); partis.push([t, x.nb]); }
  let de = t;
  for (const x of l.filter((y) => !y.force)) {
    const nb = Math.min(x.nb, max), somme = (h) => partis.reduce((s, [le, n]) => s + (le <= h && h - le < RP_FENETRE ? n : 0), 0);
    if (somme(de) + nb > max) for (const h of [...new Set(partis.map(([le]) => le + RP_FENETRE))].filter((h) => h > de).sort((a, b) => a - b)) { de = h; if (somme(h) + nb <= max) break; }
    plan.set(x.id, de); partis.push([de, nb]);
  }
  return plan;
}
// Heure affichée : arrondie à la minute suivante
const rpHeureDe = (ms) => { const d = new Date(Math.ceil(ms / 60000) * 60000); return agHm(d.getHours() * 60 + d.getMinutes()); };
// SMS prêts mais retenus par la limite
function rpRetenus() { const t = Date.now(); return [...rpPlanSms(t)].filter(([, h]) => h > t); }
async function rpForcer(ids) {
  const now = agNow();
  for (const id of ids) { const x = rpObjet(id); if (x && !x.rappelSms) { x.smsForce = x.type === 'sms' ? true : x.date + x.heure; x.maj = now; } }
  await agEnregistrer();
}
// Message d'un dépassement ; null si tout part tout de suite. ids : SMS concernés
function rpDepasse(ids) {
  const l = rpRetenus().filter(([id]) => ids.includes(id)).sort((a, b) => a[1] - b[1]);
  return l.length ? { ids: l.map(([id]) => id), n: l.length, heure: rpHeureDe(l[0][1]), fin: rpHeureDe(l[l.length - 1][1]), pris: rpCompteur(), max: rpMax() } : null;
}
// Au-delà de la limite : attendre, ou envoyer maintenant. Chaque SMS demandé n'est proposé qu'une fois.
async function rpLimite(ids = rpEnvoisSms().map((e) => e.id).filter((id) => !RPX.limiteVue.has(id))) {
  ids.forEach((id) => RPX.limiteVue.add(id));
  const d = rpDepasse(ids);
  if (!d) return;
  const v = await choice({ title: 'Limite de SMS atteinte', message: `Compteur : <b>${d.pris} / ${d.max} SMS</b> sur les 30 dernières minutes. ${d.n > 1 ? `<b>${d.n} messages</b> dépassent la limite (derniers départs à ${d.fin}).` : 'Ce message dépasse la limite.'}<br><br>Envoyer maintenant : Android peut demander une confirmation <b>sur le téléphone du cabinet</b>, une par message. Il sonnera.`,
    options: [['attendre', 'Attendre ' + d.heure, true], ['maintenant', 'Envoyer maintenant']] });
  if (v === 'maintenant') { await rpForcer(d.ids); toast(d.n > 1 ? `${d.n} SMS envoyés maintenant : gardez le téléphone du cabinet à portée.` : 'SMS envoyé maintenant : gardez le téléphone du cabinet à portée.', 'ok'); }
}

// File d'attente des SMS (fenêtre Rappels) : envois demandés, puis rappels
function rpFileSms() {
  const rg = rpReglages(), groupes = [];
  const dem = rpEnvoisSms();
  if (dem.length) groupes.push({ paquet: 0, titre: 'Envois demandés', heure: 'au plus tôt', total: dem.length, envoyes: 0, libere: true,
    patients: dem.map((e) => ({ nom: e.patient, quand: 'demandé à ' + e.heure, fait: false })) });
  if (rg.sms) {
    const prevus = rpPrevus(), fin = prevus.size ? rpHeureDe(Math.max(...prevus.values())) : '';
    for (const x of rpPaquetsSms().items) {
      let g = groupes.find((y) => y.paquet === x.paquet);
      if (!g) groupes.push(g = { paquet: x.paquet, titre: 'Rappels', heure: 'dès ' + x.heurePaquet + (fin && fin !== x.heurePaquet ? ', fin vers ' + fin : ''), total: 0, envoyes: 0, libere: x.libere, patients: [] });
      g.total++; if (x.fait) g.envoyes++;
      g.patients.push({ nom: agNomPatient(x.p), quand: capitaliser(D.dayShort(x.r.date)) + ' ' + x.r.heure + (prevus.has(x.r.id) ? ', départ vers ' + rpHeureDe(prevus.get(x.r.id)) : ''), fait: !!x.fait });
    }
  }
  return groupes;
}
function rpCompteurHTML() {
  const n = rpCompteur(), l = rpRetenus(), h = l.length ? rpHeureDe(Math.min(...l.map((x) => x[1]))) : '';
  return `<div class="rp-compteur ${n >= rpMax() || l.length ? 'plein' : ''}" id="rpCompteur"><b>${n} / ${rpMax()} SMS</b><span class="rp-jauge"><i style="width:${Math.min(100, 100 * n / rpMax())}%"></i></span><span title="Chaque SMS libère sa place 30 minutes après son départ">sur les 30 dernières minutes${l.length ? ` · ${l.length} en attente, reprise à <b>${h}</b>` : ''}</span>${l.length ? '<button type="button" class="btn sm" data-smsforcer>Envoyer maintenant</button>' : ''}</div>`;
}
function rpFileHTML() {
  const gs = rpFileSms();
  if (!gs.length) return `<div class="rp-file">${rpCompteurHTML()}</div>`;
  return `<div class="rp-file"><h4>File d’attente des SMS</h4>${rpCompteurHTML()}<div class="rp-paquets">${gs.map((g) => {
    const fini = g.envoyes >= g.total, et = fini ? 'fini' : g.libere ? 'cours' : 'attente';
    return `<div class="rp-paquet ${et}" tabindex="0"><b>${esc(g.titre)}</b><span>${esc(g.heure)}</span><span>${g.envoyes} / ${g.total} envoyé${g.envoyes > 1 ? 's' : ''}</span>
      <span class="rp-et">${fini ? 'terminé ✓' : g.libere ? 'en cours' : 'en attente'}</span>
      <div class="rp-pop">${g.patients.map((p) => `<div class="${p.fait ? 'fait' : ''}">${p.fait ? '✓' : '•'} <b>${esc(p.nom)}</b> <span class="muted">— ${esc(p.quand)}</span></div>`).join('')}</div></div>`;
  }).join('')}</div></div>`;
}

const rpObjet = (id) => AG.rdv.find((x) => x.id === id) || AG.envois.find((x) => x.id === id) || null;
async function rpMarquer(ids, canal, compte = true) {
  const now = agNow(), champ = canal === 'mail' ? 'rappelMail' : 'rappelSms';
  let n = 0;
  for (const id of ids) { const r = rpObjet(id); if (r && !r[champ]) { r[champ] = now; r.maj = now; n++; if (canal === 'sms') { r.rappelSmsNb = compte ? rpNbSms(r.texte || rpTexte(rpReglages().modeleSms, r)) : 0; delete r.smsForce; } } }
  if (n) await agEnregistrer();
  return n;
}

async function rpEnvoyerMail(to, sujet, corps) {
  const c = rpCompte();
  if (!c.host || !c.from) return { ok: false, error: 'Compte d’envoi non réglé (serveur et adresse d’expédition).' };
  return api.mailSend({ host: c.host, port: Number(c.port) || 587, ssl: !!c.ssl, user: c.user, from: c.from, fromNom: c.fromNom || rpReglages().cabinet, to, sujet, corps: c.noreply ? corps.trimEnd() + '\n\n' + rpNoReply() : corps });
}
// Adresse d'envoi jamais relevée : le patient doit savoir où répondre
const rpNoReply = () => { const t = rpReglages().tel; return `Message automatique : merci de ne pas répondre à cet e-mail, il ne sera pas lu.${t ? ` Pour nous joindre : ${t}.` : ''}`; };
const RP_GMAIL = 'smtp.gmail.com';

// Envoi automatique des e-mails (seulement sur le PC choisi pour l'envoi)
const RPX = { enCours: false, derniereErreur: '', dernierEnvoi: '', smsApp: null, reliee: false, reveilles: new Set(), notifs: [], limiteVue: new Set(), alerte: 0 };
async function rpTournee({ force = false } = {}) {
  const rg = rpReglages(), c = rpCompte();
  if (RPX.enCours || !rg.mail || !c.actif) return { envoyes: 0, erreurs: 0 };
  const n = new Date(), hm = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
  if (!force && hm < (rg.heure || '10:00')) return { envoyes: 0, erreurs: 0 };
  RPX.enCours = true;
  let envoyes = 0, erreurs = 0;
  try {
    for (const x of rpAEnvoyer('mail')) {
      if (x.fait || !x.contact) continue;
      const res = await rpEnvoyerMail(x.contact, rpTexte(rg.sujet, x.r), rpTexte(rg.modeleMail, x.r)).catch((e) => ({ ok: false, error: e.message }));
      if (res && res.ok) { await rpMarquer([x.r.id], 'mail'); envoyes++; }
      else { erreurs++; RPX.derniereErreur = (res && res.error) || 'erreur inconnue'; if (erreurs >= 3) break; }
    }
  } finally { RPX.enCours = false; }
  if (envoyes) RPX.dernierEnvoi = agNow();
  if (erreurs && !force) toast(`Rappels par e-mail : ${erreurs} envoi${erreurs > 1 ? 's' : ''} en échec (${RPX.derniereErreur}).`, 'err');
  return { envoyes, erreurs };
}
function rpDemarrer() {
  setTimeout(() => rpTournee().catch(() => {}), 20000);
  setInterval(() => rpTournee().catch(() => {}), 5 * 60000);
  setInterval(() => rpSurveiller().catch(() => {}), 15000);
}

// ---------------- Fenêtre « Rappels » (PC) ----------------
// Patients à prévenir : rappels impossibles et annulations pas encore annoncées
const rpAPrevenir = () => rpNonAvertis().length + aiAAppeler();
// SMS reçu (accusé de réception) pour ce rendez-vous
function rpSmsRecu(r) {
  if (r.type === 'perso') return false;
  if (r.rappelSms) return r.rappelSmsEtat === 'recu';
  const q = r.date + r.heure;
  return AG.envois.some((e) => e.patientId === r.patientId && e.type === 'sms' && e.rappelSmsEtat === 'recu' && !e.annulation && ((e.rdvId === r.id && e.rdvQuand === q) || (e.rdvs || []).includes(r.id + '|' + q)));
}

// ---------------- Liaison directe avec l'appli SMS : prévenue dès qu'un SMS est prêt ----------------
let rpReveilT = 0;
function rpReveil() {
  clearTimeout(rpReveilT);
  rpReveilT = setTimeout(async () => {
    if (!AG) return;
    const t = Date.now(), l = [...rpPlanSms(t)].filter(([, h]) => h <= t).map(([id]) => id).map((id) => id + '|' + (Number((rpObjet(id) || {}).rappelSmsEssais) || 0));
    const neuf = l.some((k) => !RPX.reveilles.has(k));
    RPX.reveilles = new Set(l);
    if (neuf) await api.mobileReveil().catch(() => {});
  }, 300);
}

// ---------------- Notification Windows à chaque vague de SMS planifiée ----------------
// Sur le PC qui sert le téléphone du cabinet. « Envoi SMS : 20/20 ✓ », ou ce qui n'est pas parti et pourquoi.
const RP_VAGUES = 'lbk-sms-vagues', RP_PC = 'lbk-sms-pc';
function rpVagues(maintenant = new Date()) {
  const rg = rpReglages(), lire = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  if (!AG || !rg.sms || Date.now() - (Number(lire(RP_PC)) || 0) > 3 * 86400000) return [];
  let st = lire(RP_VAGUES);
  if (!st || st.jour !== D.today()) st = { jour: D.today(), v: {} };
  const t = maintenant.getTime(), items = rpPaquetsSms(maintenant).items, out = [];
  // La vague compte aussi les SMS partis avant ce premier passage
  const ouvrir = (k, heure, l) => { const de = new Date(`${D.today()}T${heure}`).toISOString(); if (!st.v[k]) st.v[k] = { heure, max: k === 'soir' ? 6 : 3, ids: l.filter((x) => !x.fait || x.fait >= de).map((x) => x.r.id), n: 0, le: t }; };
  for (const h of new Set(items.filter((x) => x.libere).map((x) => x.heurePaquet))) ouvrir(h, h, items.filter((x) => x.heurePaquet === h));
  if (rpSoir(maintenant)) ouvrir('soir', rg.smsSoir, items.filter((x) => x.libere && x.r.date === D.addDays(D.today(), 1)));
  const reste = items.filter((x) => !x.fait).length + rpEnvoisSms().length;
  for (const v of Object.values(st.v)) {
    if (v.fini) continue;
    const l = v.ids.map((id) => AG.rdv.find((r) => r.id === id)).filter((r) => r && agActif(r) && (r.rappelSms || !rpRetire(r)));
    if (!l.length) { v.fini = true; continue; }
    const ok = l.filter((r) => r.rappelSms && r.rappelSmsEtat !== 'nonrecu' && (r.rappelSmsEtat || t - Date.parse(r.rappelSms) > 120000)), ko = l.filter((r) => r.rappelSmsEtat === 'nonrecu' || (!r.rappelSms && (Number(r.rappelSmsEssais) || 0) >= (v.max || 3)));
    if (ok.length + ko.length !== v.n) { v.n = ok.length + ko.length; v.le = t; }
    const tout = v.n === l.length, bloque = !tout && !v.alerte && t - v.le > 5 * 60000 && !rpRetenus().length;
    if (!tout && !bloque) continue;
    if (tout) v.fini = true; else v.alerte = true;
    const err = l.map((r) => (ok.includes(r) ? '' : r.rappelSmsErreur || '')).find(Boolean);
    const noms = l.filter((r) => !ok.includes(r)).map((r) => agNomPatient(agPatient(r.patientId)));
    out.push({ titre: `Envoi SMS : ${ok.length}/${l.length}${ok.length === l.length ? ' ✓' : ''}`, erreur: ok.length < l.length,
      texte: (ok.length === l.length ? `Rappels de ${v.heure} envoyés.` : `${err ? 'Erreur : ' + err : RPX.reliee ? 'SMS non partis' : 'Le téléphone du cabinet ne répond pas'}. ${noms.slice(0, 3).join(', ')}${noms.length > 3 ? ` et ${noms.length - 3} autre${noms.length > 4 ? 's' : ''}` : ''}.`) + `\nReste ${reste} SMS à envoyer.` });
  }
  localStorage.setItem(RP_VAGUES, JSON.stringify(st));
  return out;
}
async function rpSurveiller() {
  RPX.reliee = await api.mobileReliee().catch(() => false);
  rpReveil();
  for (const n of rpVagues()) { RPX.notifs.push(n); await api.notifier(n.titre, n.texte, n.erreur).catch(() => {}); }
  if (S.view === 'agenda' && AG) { const b = $('[data-rappels]'), n = rpAPrevenir(); if (b && b.classList.contains('brille') !== n > 0 && !$('.overlay:not([hidden])') && !$('.menu-tel') && !AGV.selection) { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); } }
}
const rpDelaiSms = () => (RPX.reliee ? 'il part tout de suite' : 'le téléphone n’est pas relié, il partira à son retour');

// Appli SMS du téléphone du cabinet : liaison ouverte, ou contact récent
const rpAppliRepond = () => !!RPX.smsApp && (RPX.reliee || Date.now() - Date.parse(RPX.smsApp.vu) < 6 * 60000);
// Tester d'abord ; installer ou connecter seulement si l'appli ne répond pas (toujours possible, en discret, dans « Envoi »)
const rpBoutonsAppli = (discret) => `<button type="button" class="btn sm primary" data-testappli>Tester l’appli</button>${discret ? '<button type="button" class="link-btn small" data-qrsms>Installer ou connecter l’appli SMS</button>' : `<button type="button" class="btn sm" data-qrsms ${rpAppliRepond() ? 'hidden' : ''}>Installer ou connecter l’appli SMS</button>`}`;
// Le PC frappe « toc toc », le téléphone répond par le même son ; une coche confirme
async function rpTestAppli(b) {
  if (b.disabled) return;
  const id = uid(), debut = Date.now(), depart = new Date(debut).toISOString();
  RPX.test = { id, le: debut, fait: 0 };
  agToc();
  b.disabled = true; b.textContent = 'Test en cours…';
  await api.mobileReveil().catch(() => {});
  while (!RPX.test.fait && Date.now() - debut < 20000 && RPX.test.id === id) await new Promise((r) => setTimeout(r, 250));
  const ok = !!RPX.test.fait, vu = RPX.smsApp && RPX.smsApp.vu >= depart;
  RPX.test.fini = true;
  if (!ok && !vu) { const q = b.parentElement.querySelector('[data-qrsms]'); if (q) q.hidden = false; }
  if (ok) { b.classList.add('rp-test-ok'); b.textContent = '✓ L’appli répond'; }
  else if (vu) { b.textContent = 'L’appli répond, sans son'; toast('L’appli répond. Le son demande la version 1.6 de l’appli SMS.', 'alerte'); }
  else { b.textContent = 'Pas de réponse'; toast('Le téléphone n’a pas répondu : vérifiez qu’il est allumé et connecté, et que l’envoi automatique est activé dans l’appli.', 'err'); }
  setTimeout(() => { if (!b.isConnected) return; b.disabled = false; b.classList.remove('rp-test-ok'); b.textContent = 'Tester l’appli'; }, 6000);
}
const rpTestDemande = () => (RPX.test && !RPX.test.fait && !RPX.test.fini && Date.now() - RPX.test.le < 30000 ? RPX.test.id : '');
// Patients encore à prévenir d'une annulation, avec leur numéro
function rpTelsAPrevenir(x) {
  const l = x.patients.filter((g) => g.etat.appel && g.p);
  if (!l.length) return '';
  const tels = (g) => [g.p.tel, g.p.tel2].filter(Boolean).map((t) => agTelLien(g.p, t)).join(' ') || '<span class="muted">pas de téléphone</span>';
  return `<div class="rp-aprev small">${l.slice(0, 8).map((g) => `<span>${x.patients.length > 1 ? `<b>${esc(agNomPatient(g.p))}</b> ` : ''}${tels(g)}</span>`).join('')}${l.length > 8 ? `<span class="muted">et ${l.length - 8} autres</span>` : ''}</div>`;
}

async function ouvrirRappels(ongletInitial) {
  if (fenReprendre('rappels', ongletInitial)) return;
  const rg = rpReglages(), c = rpCompte();
  RPX.reliee = await api.mobileReliee().catch(() => false);
  const aMdp = await api.secretHas('smtp').catch(() => false);
  const cats = [['liste', 'À envoyer', 'sms', rpNonAvertis().length], ['annulations', 'Annulations', 'calx', aiAAppeler()], ['historique', 'Historique', 'history'], ['reglages', 'Envoi', 'gear'], ['messages', 'Messages', 'crayon'], ['compte', 'Compte e-mail', 'mail']];
  const m = modal({
    title: 'Rappels de rendez-vous',
    wide: 'xl',
    nav: { cle: 'rappels', nom: () => 'Rappels', vide: () => true, lieu: (o) => ouvrirRappels(o), aller: (o) => montrer(o), rafraichir: () => { if (!$('[data-rg-cat="annulations"]', el).hidden) renderAnnul(); else if (!$('[data-rg-cat="liste"]', el).hidden) renderListe(); } },
    body: `
${agMenuHTML(cats, `<section data-rg-cat="liste"><div id="rpListe"></div></section><section data-rg-cat="annulations"><div id="rpAnnul"></div></section><section data-rg-cat="historique"><div id="rpHisto"></div></section>
      <section data-rg-cat="reglages"><h4 class="ag-rg-t">Envoi</h4>
        <label class="field" style="max-width:280px"><span>Rappeler</span><select id="rpDelai">${[1, 2, 3].map((d) => `<option value="${d}" ${Number(rg.delai) === d ? 'selected' : ''}>${d === 1 ? 'la veille du rendez-vous' : d + ' jours avant'}</option>`).join('')}</select></label>
        <div class="rp-canal" id="rpBlocSms"><div class="rp-canal-t">${ico('sms', 20)}<label class="check"><input type="checkbox" id="rpSms" ${rg.sms ? 'checked' : ''}> <b>SMS</b></label><span class="muted small">par le téléphone du cabinet</span><span style="flex:1"></span><span id="rpEtatAppli"></span></div>
          <div class="row rp-canal-b">${rpBoutonsAppli(true)}<button type="button" class="btn sm" data-testsms>Envoyer un SMS de test…</button></div>
          <div class="grid2">
            <label class="field"><span>Début des envois</span><input type="time" id="rpSmsHeure" value="${esc(rg.smsHeure)}" step="900"></label>
            <label class="field"><span>SMS par 30 minutes glissantes</span><input type="number" id="rpSmsLimite" min="1" max="${RP_LIMITE}" value="${rpMax()}" title="Un SMS part dès qu’une place se libère. Android bloque au-delà de ${RP_LIMITE}."></label>
            <label class="field"><span>Non partis pour le lendemain : envoi à</span><input type="time" id="rpSmsSoir" value="${esc(rg.smsSoir)}" step="900"></label>
          </div></div>
        <div class="rp-canal" id="rpBlocMail"><div class="rp-canal-t">${ico('mail', 20)}<label class="check"><input type="checkbox" id="rpMail" ${rg.mail ? 'checked' : ''}> <b>E-mail</b></label><span class="muted small">par un PC du cabinet</span></div>
          <div class="grid2"><label class="field"><span>Heure d’envoi</span><input type="time" id="rpHeure" value="${esc(rg.heure)}" step="900"></label>
            <div class="field"><span>Compte d’envoi</span><button type="button" class="btn" data-compte>${c.host && c.from ? esc(c.from) : 'À régler…'}</button></div></div></div>
        <h4 class="ag-rg-t" style="margin-top:18px">Mots des messages</h4>
        <table class="list rp-codes"><thead><tr><th>Mot</th><th></th><th>Valeur</th><th>Exemple</th></tr></thead><tbody>${RP_CODES.map(([k, l, champ]) => `<tr><td>${rpCode(k)}</td><td>${esc(l)}</td><td>${champ ? `<input type="${k === 'tel' ? 'tel' : 'text'}" id="${champ}" value="${esc(rg[k])}" aria-label="${esc(l)}">` : RP_FORMATS[k] ? `<select data-fmt="${k}" aria-label="${esc(l)}">${RP_FORMATS[k].map(([v, t]) => `<option value="${v}" ${(rg.formats || {})[k] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : '<span class="muted">fiche du patient</span>'}</td><td class="muted" data-ex="${k}"></td></tr>`).join('')}</tbody></table>
      </section><section data-rg-cat="messages"><h4 class="ag-rg-t">Messages</h4>
        <div class="rp-mots" aria-label="Insérer un mot dans le message">${RP_CODES.map(([k, l]) => `<button type="button" class="chip" data-code="${k}" title="Insérer : ${esc(l)}">{${k}} <span class="muted">${esc(l)}</span></button>`).join('')}</div>
        <label class="field"><span>SMS <span class="muted small" id="rpSmsNb"></span></span><textarea id="rpModSms" rows="3">${esc(rg.modeleSms)}</textarea></label>
        <label class="field" style="margin-top:8px"><span>SMS de renouvellement d’ordonnance</span><textarea id="rpModOrdo" rows="3">${esc(rg.modeleOrdo)}</textarea></label>
        <label class="field" style="margin-top:8px"><span>Objet de l’e-mail</span><input type="text" id="rpSujet" value="${esc(rg.sujet)}"></label>
        <label class="field" style="margin-top:8px"><span>E-mail</span><textarea id="rpModMail" rows="9">${esc(rg.modeleMail)}</textarea></label>
        <button class="link-btn small" data-defaut>Revenir aux messages proposés</button>
      </section><section data-rg-cat="compte"><h4 class="ag-rg-t">Compte d’envoi des e-mails <span class="muted small">(propre à ce PC)</span></h4>
        <label class="check"><input type="checkbox" id="rpActif" ${c.actif ? 'checked' : ''}> <span>Ce PC envoie les rappels par e-mail <span class="muted small">(un seul PC du cabinet : celui qui reste allumé)</span></span></label>
        <div class="grid3" style="margin-top:8px">
          <label class="field"><span>Hébergeur</span><select id="rpFourn"><option value="gmail" ${!c.host || c.host === RP_GMAIL ? 'selected' : ''}>Gmail</option><option value="" ${c.host && c.host !== RP_GMAIL ? 'selected' : ''}>Autre</option></select></label>
          <div class="field" data-gmail><span>&nbsp;</span><button class="btn sm" type="button" data-lien="https://accounts.google.com/signup">1. Créer l’adresse</button></div>
          <div class="field" data-gmail><span>&nbsp;</span><button class="btn sm" type="button" data-lien="https://myaccount.google.com/apppasswords">2. Créer le mot de passe d’application</button></div>
          <label class="field" data-autre><span>Serveur SMTP</span><input type="text" id="rpHost" value="${esc(c.host)}" placeholder="ssl0.ovh.net…"></label>
          <label class="field" data-autre><span>Port</span><input type="number" id="rpPort" value="${esc(String(c.port))}"></label>
          <label class="check" style="align-self:end" data-autre><input type="checkbox" id="rpSsl" ${c.ssl ? 'checked' : ''}> <span>Connexion chiffrée (STARTTLS)</span></label>
          <label class="field" data-autre><span>Identifiant</span><input type="text" id="rpUser" value="${esc(c.user)}" autocomplete="off"></label>
          <label class="field"><span>Adresse d’expédition</span><input type="email" id="rpFrom" value="${esc(c.from)}" placeholder="…@gmail.com"></label>
          <label class="field"><span id="rpPassT">Mot de passe</span><input type="password" id="rpPass" placeholder="${aMdp ? '•••••• (enregistré)' : ''}" autocomplete="new-password"></label>
          <label class="field"><span>Nom affiché</span><input type="text" id="rpFromNom" value="${esc(c.fromNom)}" placeholder="${esc(rg.cabinet)}"></label>
          <div class="field"><span>&nbsp;</span><button class="btn sm" data-test type="button">Envoyer un e-mail de test…</button></div>
        </div>
        <label class="check" style="margin-top:10px"><input type="checkbox" id="rpNoReply" ${c.noreply ? 'checked' : ''}> <span>Adresse non lue : ajouter « merci de ne pas répondre » <span class="muted small">(avec le téléphone du cabinet)</span></span></label>
        <p class="hint">Gmail : le mot de passe d’application (16 lettres) demande d’activer d’abord la validation en deux étapes. Autre : port 587 avec STARTTLS. Le mot de passe est chiffré par Windows sur ce PC.</p>
      </section>`, 'Rappels')}`,
    footer: '<span style="flex:1"></span><button class="btn" data-c>Fermer</button><button class="btn primary" data-ok hidden>Enregistrer</button>',
  });
  m.el.addEventListener('click', (e) => { if (e.target.closest('[data-qrsms]')) rpQrAppliSms(); if (e.target.closest('[data-testappli]')) rpTestAppli(e.target.closest('[data-testappli]')); if (e.target.closest('[data-testsms]')) rpTestSms(); });
  const el = m.el;
  const montrer = agMenuLier(el, 'reglages', (o) => {
    $('[data-ok]', el).hidden = !['reglages', 'messages', 'compte'].includes(o);
    if (o === 'liste') renderListe();
    if (o === 'reglages') dessinerCodes();
    if (o === 'historique') rpRenderHisto($('#rpHisto', el));
    if (o === 'annulations') renderAnnul();
  });
  const onglet = (o) => montrer(o);
  // Mots {…} : exemple avec le prochain rendez-vous, et insertion dans le message en cours
  function exempleRdv() { return AG.rdv.find((r) => r.type !== 'perso' && agActif(r) && r.date > D.today() && agPatient(r.patientId)); }
  // Réglages en cours de saisie, pas encore enregistrés
  function enCours() { return { ...rpReglages(), cabinet: $('#rpCab', el).value.trim(), tel: $('#rpTel', el).value.trim(), adresse: $('#rpAdr', el).value.trim(), formats: Object.fromEntries($$('[data-fmt]', el).map((s) => [s.dataset.fmt, s.value])) }; }
  function dessinerCodes() {
    const x = exempleRdv() || { patientId: '', praticienId: (agPraticiens()[0] || {}).id || '', date: D.addDays(D.today(), 1), heure: '10:15' }, rg1 = enCours();
    $$('[data-ex]', el).forEach((td) => { td.textContent = rpTexte(`{${td.dataset.ex}}`, x, rg1) || '—'; });
    $('#rpEtatAppli', el).innerHTML = RPX.smsApp ? `<span class="rp-h-et ${rpAppliRepond() ? 'envoye' : 'non'}">${rpAppliRepond() ? 'connectée' : 'ne répond pas'}</span>` : '';
  }
  ['#rpCab', '#rpTel', '#rpAdr'].forEach((s) => $(s, el).addEventListener('input', () => { dessinerCodes(); compteSms(); }));
  $$('[data-fmt]', el).forEach((s) => s.addEventListener('change', () => { dessinerCodes(); compteSms(); }));
  $('[data-compte]', el).onclick = () => montrer('compte');
  let champMsg = $('#rpModSms', el);
  ['#rpModSms', '#rpModOrdo', '#rpSujet', '#rpModMail'].forEach((s) => $(s, el).addEventListener('focus', (e) => { champMsg = e.target; }));
  $$('[data-code]', el).forEach((b) => b.onclick = () => { champMsg.focus(); champMsg.setRangeText(`{${b.dataset.code}}`, champMsg.selectionStart, champMsg.selectionEnd, 'end'); m.fen.sale = true; compteSms(); });
  // Annulations par le cabinet : qui est prévenu, qui ne l'est pas
  function renderAnnul() {
    const ops = aiOperations(), box = $('#rpAnnul', el);
    box.innerHTML = '<h4 class="ag-rg-t">Annulations</h4>' + (ops.length ? `<div class="ai-liste suivi">${ops.map((x) => `<div class="ai-l kine" style="--c:${couleurTitulaire(x.prat)}"><div class="ai-p"><span class="rp-kine" style="color:${agEncre(couleurTitulaire(x.prat))}">${esc(nomCourt(P.get(x.prat)))}</span> <b>${x.patients.length > 1 ? esc(D.range(x.du, x.au)) : esc(agNomPatient(x.patients[0].p))}</b><div class="muted small">${x.patients.length > 1 ? `${x.rdvs.length} rendez-vous, ${x.patients.length} patients` : esc(x.rdvs.map((r) => capitaliser(D.dayShort(r.date)) + ' ' + r.heure).join(', '))}</div>${rpTelsAPrevenir(x)}</div>
      <span class="rp-h-et ${x.appels ? 'non' : x.attente ? 'cours' : 'envoye'}">${x.appels ? `${x.appels} à prévenir` : x.attente ? 'envoi en cours' : x.patients.length > 1 ? 'tous prévenus' : esc(x.patients[0].etat.texte)}</span><button type="button" class="btn sm" data-aop="${esc(x.op)}">Voir</button></div>`).join('')}</div>` : '<p class="muted">Aucune annulation par le cabinet ces 29 derniers jours.</p>');
    $$('[data-aop]', box).forEach((b) => b.onclick = () => ouvrirSuiviAbsence(b.dataset.aop));
  }
  const compteSms = () => { const x = AG.rdv.find((r) => r.type !== 'perso' && r.date > D.today() && agPatient(r.patientId)); $('#rpSmsNb', el).textContent = `(environ ${rpNbTxt(x ? rpTexte($('#rpModSms', el).value, x, enCours()) : $('#rpModSms', el).value)} par patient)`; };
  $('#rpModSms', el).oninput = compteSms; compteSms();
  $('[data-defaut]', el).onclick = () => { $('#rpModSms', el).value = RP_SMS; $('#rpModOrdo', el).value = RP_ORDO; $('#rpSujet', el).value = RP_SUJET; $('#rpModMail', el).value = RP_MAIL; compteSms(); };

  // Liste, nombre du menu et écran en dessous (cloche de l'agenda, accueil)
  function apresEffacer() {
    if (el.isConnected) {
      renderListe();
      const nb = $('[data-rgnb="liste"]', el);
      if (nb) nb.textContent = rpNonAvertis().length || '';
    }
    if (['agenda', 'home'].includes(S.view)) render();
  }
  function renderListe() {
    const r0 = rpReglages(), c0 = rpCompte();
    const box = $('#rpListe', el);
    if (!r0.mail && !r0.sms) { box.innerHTML = '<div class="notice info">Les rappels ne sont pas activés : voir <b>Envoi</b>. <b>Historique</b> montre les patients non prévenus et les messages déjà envoyés.</div>'; return; }
    const mails = rpAEnvoyer('mail'), smss = rpAEnvoyer('sms');
    const heureSms = new Map(), parId = new Map(), prets = new Set();
    const prevus = rpPrevus(), bientot = Date.now() + 5000;
    for (const x of rpPaquetsSms().items) { const h = prevus.get(x.r.id); heureSms.set(x.r.id, h ? rpHeureDe(h) : x.heurePaquet); if (x.libere && !(h > bientot)) prets.add(x.r.id); }
    for (const x of [...mails, ...smss]) parId.set(x.r.id, { ...x, libere: prets.has(x.r.id) });
    const lignes = [...parId.values()].sort((a, b) => (a.r.date + a.r.heure).localeCompare(b.r.date + b.r.heure));
    const etat = (x, canal) => {
      const actif = canal === 'mail' ? r0.mail : r0.sms;
      if (!actif) return '';
      const fait = (canal === 'mail' ? x.r.rappelMail : x.r.rappelSms) || rpEnvoiManuel(x.r, canal);
      const contact = canal === 'mail' ? rpMailOk(x.p.email) : rpMobile(x.p);
      if (canal === 'sms' && !fait && x.r.rappelSmsErreur) return `<span style="color:var(--danger)" title="${esc(x.r.rappelSmsErreur)}">échec${(Number(x.r.rappelSmsEssais) || 0) >= 3 ? ' (abandonné)' : ', nouvel essai'}</span>`;
      if (canal === 'sms' && fait && x.r.rappelSmsEtat === 'recu') return '<span class="rp-ok" title="Accusé de réception du téléphone du patient">✓✓ reçu</span>';
      if (canal === 'sms' && fait && x.r.rappelSmsEtat === 'nonrecu') return `<span style="color:var(--danger)" title="${esc(x.r.rappelSmsErreur || '')}">✗ non reçu</span>`;
      return fait ? `<span class="rp-ok" title="Envoyé le ${esc(D.fr(agLocal(fait).slice(0, 10)))} à ${esc(agLocal(fait).slice(11, 16))}">✓ envoyé à ${esc(agLocal(fait).slice(11, 16))}</span>` : contact ? `<span class="rp-att">${canal === 'sms' ? (x.libere ? 'en cours d’envoi' : 'vers ' + esc(heureSms.get(x.r.id) || r0.smsHeure)) : rpMinutes(new Date()) >= agMin(r0.heure) ? 'en cours d’envoi' : 'à ' + esc(r0.heure)}</span>` : `<span class="muted">${canal === 'mail' ? 'pas d’e-mail' : 'pas de portable'}</span>${canal === 'sms' ? ' ' + [x.p.tel, x.p.tel2].filter(Boolean).map((t) => agTelLien(x.p, t)).join(' ') : ''}`;
    };
    const demandes = rpEnvoisSms();
    const nbMail = mails.filter((x) => !x.fait && x.contact).length, nbSms = smss.filter((x) => !x.fait && x.contact).length;
    box.innerHTML = `
      ${r0.mail ? `<div class="notice ${c0.actif ? 'info' : 'warn'}">${c0.actif ? `E-mails envoyés automatiquement par ce PC chaque jour à partir de ${esc(r0.heure)}.` : 'Les e-mails sont envoyés par le PC du cabinet choisi dans les réglages (pas par celui-ci).'}
        ${RPX.derniereErreur ? `<br><b style="color:var(--danger)">Dernière erreur : ${esc(RPX.derniereErreur)}</b>` : ''}
        ${c0.actif && nbMail ? ` <button class="btn sm primary" data-envoyer>Envoyer les ${nbMail} e-mail${nbMail > 1 ? 's' : ''} maintenant</button>` : ''}</div>` : ''}
      ${r0.sms ? (() => { const pk = rpPaquetsSms(); return `<div class="notice info">SMS : ${pk.nbPaquets ? `dès ${esc(r0.smsHeure)}, premiers rendez-vous d’abord, ${rpMax()} au plus sur 30 minutes glissantes. ` : ''}${pk.aEnvoyer.length ? `<b>${pk.aEnvoyer.length} SMS prêt${pk.aEnvoyer.length > 1 ? 's' : ''}</b> à envoyer depuis <b>Rappels SMS</b> sur le téléphone du cabinet.` : `${nbSms} à envoyer.`}${pk.prochain ? ` Début à ${esc(pk.prochain)}.` : ''}<br>${RPX.smsApp ? `<b>Appli Android du cabinet</b>${RPX.smsApp.version ? ' (version ' + esc(RPX.smsApp.version) + ')' : ' (version 1.2 ou plus ancienne)'} : ${rpAppliRepond() ? 'connectée' : 'ne répond pas'}, dernier contact à ${esc(agLocal(RPX.smsApp.vu).slice(11, 16))}${RPX.smsApp.telephone ? ' (' + esc(RPX.smsApp.telephone) + ')' : ''}.${smsAppliEnRetard(RPX.smsApp.version || '1.2') ? ` <b>Version ${esc(S.info.smsAppli)} à installer</b> : ${RPX.smsApp.version ? 'touchez la notification sur le téléphone' : 'une fois par le QR code, puis elle se mettra à jour seule'}.` : ''}` : 'Appli Android du cabinet pas encore connectée à ce PC.'} ${rpBoutonsAppli(false)}</div>`; })() : ''}
      ${r0.sms ? rpFileHTML() : ''}
      ${(() => { const na = rpNonAvertis(); return na.length ? `<div class="rp-appeler"><table class="list"><thead><tr><th>Rendez-vous</th><th>${na.length} patient${na.length > 1 ? 's' : ''} à appeler</th><th>Téléphone</th><th>Raison</th><th><button type="button" class="btn sm" data-purger title="Vider la liste">Purger</button></th></tr></thead><tbody>
        ${na.map((x) => `<tr><td>${esc(capitaliser(D.dayShort(x.r.date)))} ${esc(x.r.heure)}</td><td><b>${esc(agNomPatient(x.p))}</b></td><td>${[x.p.tel, x.p.tel2].filter(Boolean).map((t) => agTelLien(x.p, t)).join(' ')}</td><td class="small">${esc(x.raison)}</td>
          <td><button type="button" class="rp-x" data-efface="${esc(x.r.id)}" title="Retirer de la liste" aria-label="Retirer ${esc(agNomPatient(x.p))} de la liste">✕</button></td></tr>`).join('')}</tbody></table></div>` : ''; })()}
      ${demandes.length ? `<table class="list rp-dem"><thead><tr><th>${demandes.length} SMS demandé${demandes.length > 1 ? 's' : ''}, pas encore parti${demandes.length > 1 ? 's' : ''}</th><th>Demandé</th><th></th></tr></thead><tbody>${demandes.map((e) => `<tr><td><b>${esc(e.patient)}</b> <span class="muted small">${esc(e.texte.replace(/\s+/g, ' ').slice(0, 70))}…</span></td><td>${esc(D.fr(agLocal((rpObjet(e.id) || {}).le || agNow()).slice(0, 10)).slice(0, 5))} à ${esc(e.heure)}</td><td><button type="button" class="rp-x" data-rete="${esc(e.id)}" title="Ne pas envoyer" aria-label="Ne pas envoyer à ${esc(e.patient)}">✕</button></td></tr>`).join('')}</tbody></table>` : ''}
      ${lignes.length || demandes.length ? `<div class="row" style="justify-content:flex-end;margin:0 0 6px"><button type="button" class="btn sm" data-vider>${ico('corbeille', 15)}Purger la liste</button>${lignes.length ? icoBtn('data-lpenv="sms"', 'sms', 'Envoyer un SMS de rappel aux patients cochés', 'sm') + icoBtn('data-lpenv="mail"', 'mail', 'Envoyer un e-mail de rappel aux patients cochés', 'sm') + icoBtn('data-lpimp', 'imprimer', 'Imprimer la liste, ou les rendez-vous cochés', 'sm') : ''}</div>` : ''}
      ${lignes.length ? `<table class="list rp-liste"><thead><tr><th class="ag-ck"><input type="checkbox" data-lp-tout aria-label="Tout cocher"></th><th>Rendez-vous</th><th>Patient</th>${r0.mail ? '<th>E-mail</th>' : ''}${r0.sms ? '<th>SMS</th>' : ''}<th></th></tr></thead><tbody>
        ${lignes.map((x) => `<tr><td class="ag-ck"><input type="checkbox" data-lp="${esc(x.r.id)}" aria-label="Cocher ce rendez-vous"></td><td>${esc(capitaliser(D.dayShort(x.r.date)))} ${esc(x.r.heure)} <span class="muted small">${esc(nomCourt(P.get(x.r.praticienId)))}</span></td><td>${esc(agNomPatient(x.p))}</td>${r0.mail ? `<td>${etat(x, 'mail')}</td>` : ''}${r0.sms ? `<td>${etat(x, 'sms')}</td>` : ''}<td><button type="button" class="rp-x" data-retire="${esc(x.r.id)}" title="Retirer de la liste" aria-label="Retirer ${esc(agNomPatient(x.p))} de la liste">✕</button></td></tr>`).join('')}
      </tbody></table>` : '<p class="muted">Aucun rendez-vous à rappeler pour l’instant.</p>'}
      <p class="hint">Un patient peut refuser les rappels (case dans sa fiche). Les rendez-vous annulés ou déjà notés (venu, absent…) ne sont pas rappelés.</p>`;
    // Croix en bout de ligne, ou toute la liste ; « Annuler » remet les patients
    const effacer = async (ids) => {
      await rpEffacer(ids, true);
      apresEffacer();
      toast(ids.length > 1 ? `${ids.length} patients retirés de la liste.` : 'Patient retiré de la liste.', 'ok', [['Annuler', async () => { await rpEffacer(ids, false); apresEffacer(); }]]);
    };
    // « À envoyer » : un rappel retiré ne part pas
    const retirer = async (ids, envois) => {
      await rpRetirer(ids, true);
      const l = envois.length ? await rpRetirerEnvois(envois) : [], n = ids.length + l.length;
      apresEffacer();
      toast(n > 1 ? `${n} lignes retirées de la liste.` : 'Retiré de la liste.', 'ok', [['Annuler', async () => { await rpRetirer(ids, false); if (l.length) await rpRemettreEnvois(l); apresEffacer(); }]]);
    };
    $$('[data-retire]', box).forEach((b) => b.onclick = () => retirer([b.dataset.retire], []));
    $$('[data-rete]', box).forEach((b) => b.onclick = () => retirer([], [b.dataset.rete]));
    if ($('[data-vider]', box)) $('[data-vider]', box).onclick = async () => {
      const n = lignes.filter((x) => (r0.sms && rpMobile(x.p) && !x.r.rappelSms && !rpEnvoiManuel(x.r, 'sms')) || (r0.mail && rpMailOk(x.p.email) && !x.r.rappelMail && !rpEnvoiManuel(x.r, 'mail'))).length + demandes.length;
      if (n && !await ask({ title: 'Purger la liste ?', message: `<b>${n} message${n > 1 ? 's' : ''}</b> pas encore envoyé${n > 1 ? 's' : ''} ne partir${n > 1 ? 'ont' : 'a'} pas.`, ok: 'Purger', danger: true })) return;
      retirer(lignes.map((x) => x.r.id), demandes.map((e) => e.id));
    };
    if ($('[data-lpimp]', box)) {
      const cs = $$('[data-lp]', box);
      $$('[data-lpenv]', box).forEach((b) => b.onclick = async () => { const s = new Set(cs.filter((c) => c.checked).map((c) => c.dataset.lp)); if (await rpEnvoyerRappels(lignes.filter((x) => s.has(x.r.id)), b.dataset.lpenv) && el.isConnected) renderListe(); });
      $('[data-lp-tout]', box).onchange = (e) => cs.forEach((c) => { c.checked = e.target.checked; });
      $('[data-lpimp]', box).onclick = () => { const s = new Set(cs.filter((c) => c.checked).map((c) => c.dataset.lp)); imprimerRdvCabinet('Rappels de rendez-vous', lignes.filter((x) => !s.size || s.has(x.r.id)).map((x) => ({ r: x.r, p: x.p, etat: x.fait ? 'prévenu' : 'pas encore prévenu' }))); };
    }
    if ($('[data-smsforcer]', box)) $('[data-smsforcer]', box).onclick = async () => { await rpLimite(rpRetenus().map(([id]) => id)); if (el.isConnected) renderListe(); };
    $$('[data-efface]', box).forEach((b) => b.onclick = () => effacer([b.dataset.efface]));
    if ($('[data-purger]', box)) $('[data-purger]', box).onclick = () => effacer(rpNonAvertis().map((x) => x.r.id));
    const be = $('[data-envoyer]', box);
    if (be) be.onclick = async () => {
      be.disabled = true; be.textContent = 'Envoi en cours…';
      const res = await rpTournee({ force: true });
      toast(res.erreurs ? `${res.envoyes} envoyé${res.envoyes > 1 ? 's' : ''}, ${res.erreurs} en échec : ${RPX.derniereErreur}` : `${res.envoyes} e-mail${res.envoyes > 1 ? 's' : ''} envoyé${res.envoyes > 1 ? 's' : ''}.`, res.erreurs ? 'err' : 'ok');
      renderListe();
    };
  }
  const lireCompte = () => {
    const gmail = $('#rpFourn', el).value === 'gmail', from = $('#rpFrom', el).value.trim(), fixe = { actif: $('#rpActif', el).checked, from, fromNom: $('#rpFromNom', el).value.trim(), noreply: $('#rpNoReply', el).checked };
    return gmail ? { ...fixe, host: from ? RP_GMAIL : '', port: 587, ssl: true, user: from } : { ...fixe, host: $('#rpHost', el).value.trim(), port: Number($('#rpPort', el).value) || 587, ssl: $('#rpSsl', el).checked, user: $('#rpUser', el).value.trim() };
  };
  const majFourn = () => { const g = $('#rpFourn', el).value === 'gmail'; $$('[data-gmail]', el).forEach((x) => { x.hidden = !g; }); $$('[data-autre]', el).forEach((x) => { x.hidden = g; }); $('#rpPassT', el).textContent = g ? 'Mot de passe d’application' : 'Mot de passe'; if (!g && $('#rpHost', el).value === RP_GMAIL) $('#rpHost', el).value = ''; };
  $('#rpFourn', el).onchange = majFourn; majFourn();
  $$('[data-lien]', el).forEach((b) => b.onclick = () => api.openUrl(b.dataset.lien));
  const enregistrer = async () => {
    S.data.settings.rappels = { ...rpReglages(), mail: $('#rpMail', el).checked, sms: $('#rpSms', el).checked, delai: Number($('#rpDelai', el).value), heure: $('#rpHeure', el).value || '10:00',
      smsHeure: $('#rpSmsHeure', el).value || '10:00', smsSoir: $('#rpSmsSoir', el).value, smsLimite: Math.min(RP_LIMITE, Math.max(1, Math.round(Number($('#rpSmsLimite', el).value)) || 25)),
      cabinet: $('#rpCab', el).value.trim(), tel: $('#rpTel', el).value.trim(), adresse: $('#rpAdr', el).value.trim(), formats: enCours().formats,
      modeleSms: $('#rpModSms', el).value.trim() || RP_SMS, modeleOrdo: $('#rpModOrdo', el).value.trim() || RP_ORDO, sujet: $('#rpSujet', el).value.trim() || RP_SUJET, modeleMail: $('#rpModMail', el).value.trim() || RP_MAIL };
    S.data.settings.rappelsMail = lireCompte();
    const mdp0 = $('#rpPass', el).value, mdp = $('#rpFourn', el).value === 'gmail' ? mdp0.replace(/\s/g, '') : mdp0; // Google l'affiche en 4 groupes
    if (mdp) await api.secretSet('smtp', mdp);
    await persist();
  };
  $('[data-test]', el).onclick = async () => {
    const to = await rpDemander('E-mail de test', 'Envoyer un rappel d’exemple à', lireCompte().from);
    if (!to) return;
    await enregistrer();
    const exemple = { date: D.addDays(D.today(), 1), heure: '10:30', praticienId: (agPraticiens()[0] || {}).id || '', patientId: '' };
    const rg1 = rpReglages();
    const res = await rpEnvoyerMail(to, '[Test] ' + rpTexte(rg1.sujet, exemple), rpTexte(rg1.modeleMail, exemple)).catch((e) => ({ ok: false, error: e.message }));
    if (res && res.ok) toast('E-mail de test envoyé.', 'ok'); else toast('Échec : ' + ((res && res.error) || 'erreur inconnue'), 'err');
  };
  $('[data-c]', el).onclick = () => m.close();
  $('[data-ok]', el).onclick = async () => { await enregistrer(); toast('Réglages des rappels enregistrés.', 'ok'); onglet('liste'); };
  onglet(cats.some((x) => x[0] === ongletInitial) ? ongletInitial : 'liste');
}

// ---------------- Téléphone du cabinet : SMS ----------------
function rappelsMobile(d) {
  const rg = rpReglages();
  if (d.action === 'rappelsSms') {
    if (d.client === 'android') telNoterSms(d);
    if (d.client === 'android') localStorage.setItem(RP_PC, String(Date.now()));
    if (d.client === 'android') RPX.smsApp = { vu: agNow(), telephone: d.telephone || '', version: String(d.version || '') };
    const demandes = rpEnvoisSms();
    if (!rg.sms && !demandes.length) return { actif: false, liste: [], test: d.client === 'android' ? rpTestDemande() : '', adresses: String(d.pcAdresses || '') };
    const pk = rg.sms ? rpPaquetsSms() : { items: [], aEnvoyer: [], prochain: '', nbPaquets: 0 };
    // Limite glissante : ce qui dépasse n'est pas encore libéré ; « Envoyer maintenant » passe devant
    const t = Date.now(), plan = rpPlanSms(t, pk.aEnvoyer), tot = [...plan.values()].filter((h) => h > t), suite = tot.length ? rpHeureDe(Math.min(...tot)) : '';
    const regler = (x) => { const h = plan.get(x.id), o = rpObjet(x.id) || {}; return { ...x, texte: rpSmsPropre(x.texte), force: !!o.smsForce && !x.fait, ...(d.client === 'android' && h > t ? { libere: false, heurePaquet: rpHeureDe(h) } : {}) }; };
    return { actif: true, test: d.client === 'android' ? rpTestDemande() : '', prochain: [d.client === 'android' ? suite : '', pk.prochain].filter(Boolean).sort()[0] || '', nbPaquets: pk.nbPaquets, aEnvoyer: d.client === 'android' ? plan.size - tot.length : plan.size, compteur: rpCompteur(), limite: rpMax(), adresses: String(d.pcAdresses || ''),
      liste: demandes.concat(pk.items.map((x) => ({ id: x.r.id, date: x.r.date, jour: D.dayShort(x.r.date), heure: x.r.heure, patient: agNomPatient(x.p), tel: x.contact, kine: nomCourt(P.get(x.r.praticienId)), texte: rpTexte(rg.modeleSms, x.r), fait: x.fait || '', paquet: x.paquet, heurePaquet: x.heurePaquet, libere: x.libere }))).map(regler).sort((a, b) => b.force - a.force) };
  }
  if (d.action === 'rappelsHistorique') return { jours: RP_HJ, liste: rpHistoSms(RP_HJ) };
  // Envoi depuis un autre téléphone (navigateur) : ne compte pas dans la limite de celui du cabinet
  if (d.action === 'rappelSmsFait') return rpMarquer([d.id], 'sms', d.client === 'android').then((n) => ({ ok: true, n }));
  if (d.action === 'rappelsTest') { if (RPX.test && RPX.test.id === d.id) RPX.test.fait = Date.now(); return { ok: true }; }
  if (d.action === 'rappelsAlerte') {
    // Android attend une confirmation sur le téléphone du cabinet
    if (Date.now() - RPX.alerte > 60000) {
      RPX.alerte = Date.now();
      api.notifier('Action requise sur le téléphone du cabinet', 'Un SMS attend une confirmation d’Android : touchez « Envoyer » ou « Autoriser » sur le téléphone.', true).catch(() => {});
      toast('Action requise sur le téléphone du cabinet : un SMS attend une confirmation.', 'alerte');
    }
    return { ok: true };
  }
  if (d.action === 'listeForcer') return rpForcer((d.ids || []).map(String)).then(() => ({ ok: true }));
  if (d.action === 'rappelSmsStatut') {
    // Suivi de l'appli Android : « envoye » (accepté par le réseau), « recu » (accusé de réception), « nonrecu »
    const r = rpObjet(d.id);
    if (!r) return { ok: false };
    if (d.statut === 'envoye' && r.rappelSmsEtat === 'recu') return { ok: true };
    r.rappelSmsEtat = ['envoye', 'recu', 'nonrecu'].includes(d.statut) ? d.statut : 'envoye';
    r.rappelSmsEtatLe = agNow();
    if (r.rappelSmsEtat === 'nonrecu') r.rappelSmsErreur = String(d.erreur || 'non reçu').slice(0, 120); else delete r.rappelSmsErreur;
    r.maj = agNow();
    return agEnregistrer().then(() => ({ ok: true }));
  }
  if (d.action === 'listeTexte') {
    const p = agPatient(d.patientId);
    if (!p) throw new Error('Patient introuvable.');
    const o = { prat: d.prat !== false, mat: !!d.mat };
    return { sms: rpTexteListe(p, o, 'sms'), mail: rpTexteListe(p, o, 'mail'), sujet: RP_SUJET_LISTE, tel: rpMobile(p), tels: [p.tel, p.tel2].map(rpMobileNum).filter(Boolean), libre: rpTexteLibre(p), email: rpMailOk(p.email) ? p.email.trim() : '', nb: rpListeRdv(p).length,
      cabinetSms: true, cabinetMail: !!(rpCompte().host && rpCompte().from) };
  }
  if (d.action === 'listeEnvoyer') {
    const p = agPatient(d.patientId);
    if (!p) throw new Error('Patient introuvable.');
    return rpEnvoyerListe(p, d.canal, String(d.texte || ''), d.telephone ? 'Téléphone ' + d.telephone : 'Téléphone', d.tel).then((r) => rpReponse(r, r.id ? [r.id] : []));
  }
  if (d.action === 'rappelSmsEchec') {
    // L'appli Android n'a pas pu envoyer : le rendez-vous repasse « à envoyer » (3 essais au plus)
    const r = rpObjet(d.id);
    if (!r) return { ok: false };
    delete r.rappelSms; delete r.rappelSmsNb;
    r.rappelSmsEssais = (Number(r.rappelSmsEssais) || 0) + 1;
    r.rappelSmsErreur = String(d.erreur || 'échec').slice(0, 120);
    if (/limite/i.test(r.rappelSmsErreur)) { delete r.smsForce; r.rappelSmsEssais--; } // refusé par Android : attend la fin des 30 minutes
    r.maj = agNow();
    return agEnregistrer().then(() => ({ ok: true, essais: r.rappelSmsEssais }));
  }
  return null;
}

// Réponse au téléphone qui a demandé l'envoi : dépassement éventuel de la limite (il propose d'attendre ou d'envoyer)
function rpReponse(r, ids) {
  ids.forEach((id) => RPX.limiteVue.add(id));
  const limite = rpDepasse(ids);
  return limite ? { ...r, limite, ...(r.message ? { message: `SMS en attente : départ à ${limite.heure} (limite de ${limite.max} SMS par 30 minutes glissantes).` } : {}) } : r;
}

// Petite saisie (adresse de test)
function rpDemander(titre, libelle, valeur) {
  return new Promise((ok) => {
    const m = modal({ title: titre, body: `<label class="field"><span>${esc(libelle)}</span><input type="email" id="rpQ" value="${esc(valeur || '')}"></label>`,
      footer: '<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Envoyer</button>' });
    const fin = (v) => { m.close(); ok(v); };
    $('[data-c]', m.el).onclick = () => fin('');
    $('[data-ok]', m.el).onclick = () => fin($('#rpQ', m.el).value.trim());
    $('#rpQ', m.el).onkeydown = (e) => { if (e.key === 'Enter') fin(e.target.value.trim()); };
    setTimeout(() => $('#rpQ', m.el).focus(), 30);
  });
}

// ---------------- Historique : patients non prévenus, messages envoyés, échecs ----------------
// Une ligne par rappel de rendez-vous et par message envoyé à la main : { tri, r?, p, nom, genre 'non'|'envoye'|'echec'|'cours', etat, detail }
function rpHistorique(jours) {
  const rg = rpReglages(), actifs = rg.mail || rg.sms, auj = D.today(), debut = D.addDays(auj, -jours), delai = Math.max(1, Number(rg.delai) || 1), out = [];
  const le = (s0) => { const s = agLocal(s0); return `${D.fr(s.slice(0, 10)).slice(0, 5)} à ${s.slice(11, 16)}`; };
  for (let d = debut; d <= D.addDays(auj, delai); d = D.addDays(d, 1)) for (const r of agRdvDuJour(d)) {
    if (r.type === 'perso' || !agActif(r)) continue;
    const p = agPatient(r.patientId);
    if (!p) continue;
    const x = { tri: r.date + 'T' + r.heure, r, p, nom: agNomPatient(p) };
    if (r.rappelSms) {
      const nr = r.rappelSmsEtat === 'nonrecu';
      out.push({ ...x, genre: nr ? 'echec' : 'envoye', etat: nr ? 'SMS non reçu' : r.rappelSmsEtat === 'recu' ? 'SMS reçu' : 'SMS envoyé', detail: (nr && r.rappelSmsErreur ? r.rappelSmsErreur + ', ' : '') + 'envoyé le ' + le(r.rappelSms) });
    } else if (r.rappelSmsErreur) out.push({ ...x, genre: 'echec', etat: 'SMS en échec', detail: r.rappelSmsErreur });
    if (r.rappelMail) out.push({ ...x, genre: 'envoye', etat: 'E-mail envoyé', detail: 'le ' + le(r.rappelMail) });
    // Non prévenu : ni rappel automatique ni rappel envoyé à la main
    if (p.sansRappel || r.rappelMail || (r.rappelSms && r.rappelSmsEtat !== 'nonrecu') || rpEnvoiManuel(r, 'sms') || rpEnvoiManuel(r, 'mail')) continue;
    const cree = (r.creeLe || '').slice(0, 10);
    if (cree >= D.addDays(r.date, -delai) && (cree <= r.date || r.importe)) continue; // pris la veille ou le jour même : prévenu de vive voix
    if (rpEfface(r)) { out.push({ ...x, genre: 'efface', etat: 'Retiré de la liste', detail: 'patient à appeler, retiré à la main' }); continue; }
    if (rpRetire(r)) { out.push({ ...x, genre: 'efface', etat: 'Retiré de la liste', detail: 'rappel retiré à la main' }); continue; }
    const raison = !rpMobile(p) && !rpMailOk(p.email) ? 'ni portable ni e-mail' : !actifs ? 'rappels non activés' : r.date >= auj ? rpNonAverti(r) : 'aucun rappel envoyé';
    if (raison) out.push({ ...x, genre: 'non', etat: 'Non prévenu', detail: raison });
  }
  for (const e of AG.envois) {
    if ((e.le || '').slice(0, 10) < debut) continue;
    const p = agPatient(e.patientId), fait = e.type === 'mail' ? e.rappelMail : e.rappelSms, echec = e.erreur || e.rappelSmsEtat === 'nonrecu' || (!fait && (Number(e.rappelSmsEssais) || 0) >= 3), canal = e.type === 'mail' ? 'E-mail' : 'SMS';
    out.push({ tri: (e.le || '').slice(0, 16), envoi: e, p, nom: p ? agNomPatient(p) : e.patientNom || '', genre: echec ? 'echec' : fait ? 'envoye' : 'cours', etat: canal + (echec ? ' en échec' : e.rappelSmsEtat === 'recu' ? ' reçu' : fait ? ' envoyé' : ' en attente d’envoi'),
      detail: [e.annulation ? (e.maintien ? `${e.nb} rendez-vous finalement maintenu${e.nb > 1 ? 's' : ''}` : `annulation de ${e.nb} rendez-vous`) : e.rdvQuand ? `rappel du ${D.fr(e.rdvQuand.slice(0, 10)).slice(0, 5)} à ${e.rdvQuand.slice(10)}` : e.rdvs ? `liste de ${e.nbRdv || e.rdvs.length} rendez-vous` : e.test ? 'test' : 'message envoyé à la main', e.par ? 'par ' + e.par : '', echec ? e.erreur || e.rappelSmsErreur || '' : ''].filter(Boolean).join(', ') });
  }
  // Soins annulés (absence imprévue) : patients qui restent à appeler, ou prévenus par téléphone
  for (const o of aiOperations()) if (o.le.slice(0, 10) >= debut) for (const g of o.patients) if (g.etat.genre === 'non' || g.etat.main)
    out.push({ tri: o.le.slice(0, 16), p: g.p, nom: agNomPatient(g.p), genre: g.etat.genre, etat: g.etat.texte, detail: `annulation de ${g.rdvs.length} rendez-vous (${agNomPrat(o.prat)})` });
  return out.sort((a, b) => b.tri.localeCompare(a.tri));
}
// SMS partis ou en échec, du plus récent au plus ancien, à l'heure de l'envoi (appli mobile)
const RP_HJ = 7;
function rpHistoSms(jours) {
  const debut = D.addDays(D.today(), -jours);
  return rpHistorique(jours).filter((x) => /^SMS/.test(x.etat) && (x.r || x.envoi) && (x.genre === 'envoye' || x.genre === 'echec')).map((x) => {
    const o = x.r || x.envoi, l = agLocal(o.rappelSms || (x.r ? o.maj : o.le) || '');
    return { date: l.slice(0, 10), jour: l ? capitaliser(D.dayShort(l.slice(0, 10))) : '', heure: l.slice(11, 16), patient: x.nom, echec: x.genre === 'echec', etat: x.etat.replace(/^SMS (en )?/, ''),
      detail: x.r ? `Rendez-vous ${D.dayShort(o.date)} ${o.heure} · ${nomCourt(P.get(o.praticienId))}${x.genre === 'echec' && o.rappelSmsErreur ? ' · ' + o.rappelSmsErreur : ''}` : capitaliser(x.detail) };
  }).filter((x) => x.date >= debut).sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure)).slice(0, 400);
}
const RPH = { genre: 'non', jours: 7, q: '' };
function rpRenderHisto(box) {
  const tous = rpHistorique(RPH.jours), nb = (g) => tous.filter((x) => x.genre === g).length, q = norm(RPH.q).trim(), auj = D.today();
  const l = tous.filter((x) => (RPH.genre === 'tous' || x.genre === RPH.genre || (RPH.genre === 'envoye' && x.genre === 'cours')) && (!q || norm(x.nom).includes(q)));
  const onglets = [['non', 'Non prévenus', nb('non')], ['echec', 'Échecs', nb('echec')], ['envoye', 'Envoyés', nb('envoye') + nb('cours')], ['tous', 'Tout', tous.length]];
  const max = 200, rg = rpReglages();
  box.innerHTML = `
    ${!rg.mail && !rg.sms ? '<div class="notice info">Les rappels automatiques ne sont pas activés (menu <b>Envoi</b>) : tous les patients sont donc « non prévenus », sauf rappel envoyé à la main.</div>' : ''}
    <div class="row rp-h-barre"><div class="seg">${onglets.map(([g, t, n]) => `<button type="button" data-hg="${g}" class="${RPH.genre === g ? 'on' : ''}">${t} <span class="small">${n}</span></button>`).join('')}</div>
      <select id="rpHJours" aria-label="Période">${[[1, 'Depuis hier'], [7, '7 derniers jours'], [30, '30 derniers jours']].map(([n, t]) => `<option value="${n}" ${RPH.jours === n ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <input type="search" id="rpHQ" placeholder="Nom du patient" value="${esc(RPH.q)}"></div>
    ${l.length ? `<table class="list rp-histo"><thead><tr><th>Date</th><th>Patient</th><th>État</th><th>Détail</th><th></th></tr></thead><tbody>${l.slice(0, max).map((x, i) => `<tr>
      <td class="nw">${esc(capitaliser(D.dayShort(agLocal(x.tri).slice(0, 10))))} ${esc(agLocal(x.tri).slice(11, 16))}${x.r ? `<div class="muted small">rendez-vous, ${esc(nomCourt(P.get(x.r.praticienId)))}</div>` : '<div class="muted small">message</div>'}</td>
      <td><b>${esc(x.nom)}</b>${x.p && (x.p.tel || x.p.tel2) ? `<div class="small">${[x.p.tel, x.p.tel2].filter(Boolean).map((t) => agTelLien(x.p, t)).join(' ')}</div>` : ''}</td>
      <td><span class="rp-h-et ${x.genre}">${esc(x.etat)}</span></td><td class="small">${esc(x.detail)}</td>
      <td>${x.r && x.r.date >= auj && x.genre !== 'envoye' && (rpMobile(x.p) || rpMailOk(x.p.email)) ? `<button type="button" class="btn sm" data-hr="${i}">${ico('sms', 14)}Rappeler</button>` : ''}</td></tr>`).join('')}</tbody></table>
      ${l.length > max ? `<p class="muted small">… et ${l.length - max} autres : cherchez un nom ou réduisez la période.</p>` : ''}`
      : `<p class="muted">${q ? 'Aucun résultat pour ce nom.' : RPH.genre === 'non' ? 'Tous les patients ont été prévenus sur cette période.' : 'Rien sur cette période.'}</p>`}
    <p class="hint">Un rendez-vous pris la veille ou le jour même n’est pas compté comme « non prévenu », ni un patient qui refuse les rappels. Les messages envoyés à la main sont gardés 30 jours.</p>`;
  $$('[data-hg]', box).forEach((b) => b.onclick = () => { RPH.genre = b.dataset.hg; rpRenderHisto(box); });
  $('#rpHJours', box).onchange = (e) => { RPH.jours = Number(e.target.value); rpRenderHisto(box); };
  $('#rpHQ', box).oninput = (e) => { RPH.q = e.target.value; const pos = e.target.selectionStart; rpRenderHisto(box); const i = $('#rpHQ', box); i.focus(); i.setSelectionRange(pos, pos); };
  $$('[data-hr]', box).forEach((b) => b.onclick = () => { const x = l[Number(b.dataset.hr)]; ouvrirEnvoiRdv(x.p, { rdv: x.r, apres: () => rpRenderHisto(box) }); });
}

// ---------------- Suivi : patient averti ou non ----------------
// Texte d'état du rappel (survol d'un rendez-vous)
function rpEtatRappel(r) {
  const rg = rpReglages();
  if (r.type === 'perso' || (!rg.mail && !rg.sms)) return '';
  const l = [];
  if (r.rappelMail) l.push('e-mail envoyé');
  if (r.rappelSms) l.push(r.rappelSmsEtat === 'recu' ? 'SMS reçu' : r.rappelSmsEtat === 'nonrecu' ? 'SMS non reçu' : 'SMS envoyé');
  else if (r.rappelSmsErreur) l.push('SMS en échec (' + r.rappelSmsErreur + ')');
  else if (rpRetire(r)) l.push('retiré de la liste');
  const na = rpNonAverti(r);
  return l.length || na ? `<span class="${na ? 'ag-nonav-t' : 'muted'}">Rappel : ${esc(l.join(', ') || 'aucun')}${na ? ' — <b>non averti</b>' : ''}</span>` : '';
}
// Retiré à la main de la liste « à appeler » ; un rendez-vous déplacé ensuite y revient
// Retiré à la main de « À envoyer » : pas de rappel ; un rendez-vous déplacé ensuite y revient
const rpRetire = (r) => !!r.rappelRetire && r.rappelRetire === r.date + r.heure;
async function rpRetirer(ids, oui) {
  const now = agNow();
  for (const id of ids) { const r = AG.rdv.find((x) => x.id === id); if (r) { r.rappelRetire = oui ? r.date + r.heure : ''; r.maj = now; } }
  await agEnregistrer();
}
// SMS demandés, pas encore partis : retirés de la file ; rend ceux retirés
async function rpRetirerEnvois(ids) {
  const now = agNow(), l = AG.envois.filter((e) => ids.includes(e.id) && !e.rappelSms);
  l.forEach((e) => { AG.supprimes[e.id] = now; });
  AG.envois = AG.envois.filter((e) => !l.includes(e));
  await agEnregistrer();
  return l;
}
async function rpRemettreEnvois(l) { const now = agNow(); l.forEach((e) => AG.envois.push({ ...e, id: 'en' + uid(), maj: now })); await agEnregistrer(); }
const rpEfface = (r) => !!r.rappelEfface && r.rappelEfface === r.date + r.heure;
async function rpEffacer(ids, oui) {
  const now = agNow();
  for (const id of ids) {
    const r = AG.rdv.find((x) => x.id === id);
    if (r) { r.rappelEfface = oui ? r.date + r.heure : ''; r.maj = now; }
  }
  await agEnregistrer();
}
// Raison pour laquelle le patient n'a pas pu être prévenu ('' si averti, en attente, ou rappels refusés)
function rpNonAverti(r) {
  const rg = rpReglages();
  if ((!rg.mail && !rg.sms) || r.type === 'perso' || !agActif(r) || r.statut) return '';
  const auj = D.today(), fin = D.addDays(auj, Math.max(1, Number(rg.delai) || 1));
  if (r.date < auj || r.date > fin) return '';
  const p = agPatient(r.patientId);
  if (!p || p.sansRappel) return '';
  // Rendez-vous pris après le moment du rappel : le patient vient d'être prévenu de vive voix
  if (r.creeLe && r.creeLe.slice(0, 10) >= D.addDays(r.date, -Math.max(1, Number(rg.delai) || 1))) return '';
  if (rpEfface(r) || rpRetire(r) || rpEnvoiManuel(r, 'sms') || rpEnvoiManuel(r, 'mail')) return '';
  if (rg.mail && r.rappelMail) return '';
  if (rg.sms && r.rappelSms && r.rappelSmsEtat !== 'nonrecu') return '';
  const essais = Number(r.rappelSmsEssais) || 0;
  const smsPossible = rg.sms && !!rpMobile(p) && r.rappelSmsEtat !== 'nonrecu' && essais < 3;
  const mailPossible = rg.mail && rpMailOk(p.email);
  // Un envoi reste possible (SMS pas encore parti, nouvel essai…) : pas encore « non averti »
  if ((smsPossible && r.date > auj) || (mailPossible && r.date > auj)) return '';
  const raisons = [];
  if (rg.sms) raisons.push(r.rappelSmsEtat === 'nonrecu' ? 'SMS non reçu' : essais >= 3 ? 'SMS non envoyé (' + (r.rappelSmsErreur || 'échec') + ')' : !rpMobile(p) ? 'pas de portable' : 'SMS non envoyé');
  if (rg.mail) raisons.push(rpMailOk(p.email) ? 'e-mail non envoyé' : 'pas d’e-mail');
  return raisons.join(', ');
}
function rpNonAvertis() {
  const rg = rpReglages(), out = [];
  if (!rg.mail && !rg.sms) return out;
  const auj = D.today(), fin = D.addDays(auj, Math.max(1, Number(rg.delai) || 1));
  for (let d = auj; d <= fin; d = D.addDays(d, 1)) for (const r of agRdvDuJour(d)) { const raison = rpNonAverti(r); if (raison) out.push({ r, p: agPatient(r.patientId), raison }); }
  return out.sort((a, b) => (a.r.date + a.r.heure).localeCompare(b.r.date + b.r.heure));
}

// ---------------- Liste des rendez-vous à venir envoyée au patient ----------------
const RP_SUJET_LISTE = 'Vos prochains rendez-vous de kinésithérapie';
function rpListeRdv(p) {
  const n = new Date(), hm = agHm(n.getHours() * 60 + n.getMinutes()), auj = D.today();
  return agRdvPatient(p.id).filter((r) => agActif(r) && r.type !== 'perso' && (r.date > auj || (r.date === auj && r.heure >= hm)));
}
// Rendez-vous reportés chaque semaine sans fin (patients chroniques) : la liste s'arrête à 5 semaines, sauf choix contraire
const rpProche = (r) => !r.chroniqueId || r.date <= D.addDays(D.today(), 35);
// Liste choisie : des rendez-vous passés ou annulés peuvent y figurer
const rpQueProchains = (l) => !l || l.every((r) => agActif(r) && r.date >= D.today());
const rpSujetListe = (l) => (rpQueProchains(l) ? RP_SUJET_LISTE : 'Vos rendez-vous de kinésithérapie');
function rpTexteListe(p, { prat = true, mat = false, rdvs = null } = {}, canal = 'sms') {
  const rp = rpReglages(), rg = agReglages();
  const h = (x) => (Number(x.slice(0, 2)) + ' h ' + x.slice(3, 5)).replace(/ h 00$/, ' h');
  const lignes = (rdvs || rpListeRdv(p).filter(rpProche)).map((r) => {
    const t = P.get(r.praticienId), mats = mat ? (r.materiels || []).map((id) => (rg.materiels.find((m) => m.id === id) || {}).nom).filter(Boolean) : [];
    return (canal === 'mail' ? '    ' : '- ') + capitaliser(D.dayShort(r.date)) + (r.date.slice(0, 4) < D.today().slice(0, 4) ? '/' + r.date.slice(0, 4) : '') + ' à ' + h(r.heure) + (prat && t ? ' avec ' + P.display(t) : '') + (mats.length ? ' (' + mats.join(', ') + ')' : '') + (agActif(r) ? '' : ' : ANNULÉ');
  });
  const qui = rpQui(p), vos = rpQueProchains(rdvs) ? 'vos prochains rendez-vous' : 'vos rendez-vous';
  if (!lignes.length) return '';
  if (canal === 'mail') return `Bonjour ${qui},\n\nVoici ${vos} de kinésithérapie :\n\n${lignes.join('\n')}\n\nEn cas d’empêchement, merci de nous prévenir au plus tôt${rp.tel ? ' au ' + rp.tel : ''}.\n\nÀ bientôt,\n${rp.cabinet || ''}\n${rp.adresse || ''}`.trim();
  return `Bonjour ${qui}, ${vos} :\n${lignes.join('\n')}\n${rp.tel ? 'Empêchement : ' + rp.tel + '. ' : ''}${rp.cabinet || ''}`.trim();
}
// Formule d'appel du patient (jamais de surnom : ils ne servent qu'au cabinet)
const rpQui = (p) => [p.civilite, (p.nom || '').toUpperCase()].filter(Boolean).join(' ');
// SMS « à compléter » : formule d'appel + signature du cabinet, la ligne du milieu est à écrire
function rpTexteLibre(p) {
  const rp = rpReglages();
  return `Bonjour ${rpQui(p)},\n\n\n${rp.cabinet || ''}`;
}
// SMS demandés (liste de rendez-vous) en attente du téléphone du cabinet
function rpEnvoisSms() {
  return AG.envois.filter((e) => e.type === 'sms' && !e.rappelSms && (Number(e.rappelSmsEssais) || 0) < 3)
    .map((e) => ({ id: e.id, date: '', jour: 'envoi demandé', heure: agLocal(e.le).slice(11, 16), patient: e.patientNom || '', tel: e.tel, kine: e.par || '', texte: e.texte, fait: '', paquet: 0, heurePaquet: '', libere: true, envoi: true }));
}
// canal : cabinetSms (téléphone du cabinet), cabinetMail (e-mail envoyé par ce PC)
// rdv : le message rappelle ce rendez-vous précis (sinon : liste des prochains, ou message libre)
// liste : rendez-vous cochés, contenus dans le message
async function rpEnvoyerListe(p, canal, texte, par, telChoisi, rdv, liste) {
  const now = agNow(), lien = rdv ? { rdvId: rdv.id, rdvQuand: rdv.date + rdv.heure } : liste ? { nbRdv: liste.length, rdvs: liste.filter((r) => rpQueProchains([r])).map((r) => r.id + '|' + r.date + r.heure) } : {};
  if (!texte.trim()) throw new Error('Aucun rendez-vous à venir pour ce patient.');
  if (canal === 'cabinetSms') {
    const choisi = rpMobileNum(telChoisi);
    const tel = choisi && [p.tel, p.tel2].some((x) => rpMobileNum(x) === choisi) ? choisi : rpMobile(p);
    if (!tel) throw new Error('Pas de numéro de portable pour ce patient.');
    const id = 'en' + uid();
    AG.envois.push({ id, type: 'sms', patientId: p.id, patientNom: agNomPatient(p), tel, texte: texte.trim(), par, le: now, maj: now, ...lien });
    await agEnregistrer();
    return { ok: true, id, message: `SMS confié au téléphone du cabinet : ${rpDelaiSms()}.` };
  }
  if (canal === 'cabinetMail') {
    if (!rpMailOk(p.email)) throw new Error('Pas d’adresse e-mail pour ce patient.');
    const res = await rpEnvoyerMail(p.email.trim(), rdv ? rpTexte(rpReglages().sujet, rdv) : rpSujetListe(liste), texte.trim()).catch((e) => ({ ok: false, error: e.message }));
    AG.envois.push({ id: 'en' + uid(), type: 'mail', patientId: p.id, patientNom: agNomPatient(p), email: p.email.trim(), par, le: now, maj: now, ...lien, ...(res && res.ok ? { rappelMail: now } : { erreur: (res && res.error) || 'échec' }) });
    await agEnregistrer();
    if (!res || !res.ok) throw new Error('E-mail non envoyé : ' + ((res && res.error) || 'erreur inconnue'));
    return { ok: true, message: 'E-mail envoyé à ' + p.email.trim() + '.' };
  }
  throw new Error('Mode d’envoi inconnu.');
}

// Fenêtre « Envoyer ses rendez-vous » (fiche patient, PC) ; opts.rdv : rappel de ce seul rendez-vous ;
// sinon : rendez-vous à cocher, par kiné, par matériel ou un par un ; opts.rdvs : ceux cochés dans la liste ;
// opts.canal : 'sms' ou 'mail' (icônes des listes)
function ouvrirEnvoiRdv(p, opts = {}) {
  const tousRdv = opts.rdvs || rpListeRdv(p), choisis = new Set((opts.rdvs || tousRdv.filter(rpProche)).map((r) => r.id));
  const nb = tousRdv.length, rdv = opts.rdv || null, garde = () => tousRdv.filter((r) => choisis.has(r.id));
  if (opts.canal === 'sms' && !rpMobile(p)) return toast('Pas de portable dans la fiche de ' + agNomPatient(p) + '.', 'err');
  if (opts.canal === 'mail' && !rpMailOk(p.email)) return toast('Pas d’e-mail dans la fiche de ' + agNomPatient(p) + '.', 'err');
  if (!nb && !rdv) return toast('Aucun rendez-vous à venir pour ce patient.', 'err');
  const tel = rpMobileNum(opts.tel) || rpMobile(p), mail = rpMailOk(p.email) ? p.email.trim() : '', compte = rpCompte();
  const canaux = [
    ['cabinetSms', 'SMS par le téléphone du cabinet', tel ? tel : 'pas de portable', !!tel],
    ['cabinetMail', 'E-mail envoyé par ce PC', mail ? (compte.host && compte.from ? mail : 'compte d’envoi non réglé sur ce PC (Rappels → Réglages)') : 'pas d’e-mail', !!(mail && compte.host && compte.from)],
    ['mailto', 'E-mail avec ma messagerie', mail || 'pas d’e-mail', !!mail],
  ];
  const premier = ((opts.canal && canaux.find((c) => (c[0] === opts.canal || (opts.canal === 'mail' && c[0] !== 'cabinetSms')) && c[3])) || canaux.find((c) => c[3]) || [''])[0];
  const pref = (() => { try { return JSON.parse(localStorage.getItem('lbk-impr-rdv') || '{}'); } catch { return {}; } })();
  const m = modal({
    title: rdv ? 'Rappel de rendez-vous à ' + agNomPatient(p) : opts.rdvs ? 'Envoyer ses rendez-vous à ' + agNomPatient(p) : 'Rappel de plusieurs rendez-vous à ' + agNomPatient(p),
    wide: true,
    body: `<p>${rdv ? `${esc(capitaliser(D.long(rdv.date)))} à ${esc(rdv.heure)}, avec ${esc(agNomPrat(rdv.praticienId))}.` : 'Cochez les rendez-vous à envoyer :'}</p>${rdv ? '' : rpChoixHTML(tousRdv)}
      <label class="field"><span>Envoyer par</span><select id="evCanal">${canaux.map(([v, lib, info, ok]) => `<option value="${v}" ${v === premier ? 'selected' : ''} ${ok ? '' : 'disabled'}>${esc(lib)} — ${esc(info)}</option>`).join('')}</select></label>
      <div class="ag-jours" style="margin-top:8px" ${rdv ? 'hidden' : ''}><span>Indiquer dans le message :</span><label><input type="checkbox" id="evPrat" ${pref.prat !== false ? 'checked' : ''}> Praticien</label><label><input type="checkbox" id="evMat" ${pref.mat !== false ? 'checked' : ''}> Matériel</label></div>
      <label class="field" style="margin-top:8px"><span>Message <span class="muted small" id="evNb"></span></span><textarea id="evTxt" rows="9"></textarea></label>`,
    footer: (rdv ? '' : icoBtn('data-evimp', 'imprimer', 'Imprimer les rendez-vous cochés')) + '<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Envoyer</button>',
  });
  const el = m.el;
  if (!rdv) $('[data-evimp]', el).onclick = () => imprimerRdvPatient(p, garde(), true);
  const canal = () => { const s = $('#evCanal', el); return s && !s.options[s.selectedIndex].disabled ? s.value : ''; };
  const maj = () => {
    const c = canal(), o = { prat: $('#evPrat', el).checked, mat: $('#evMat', el).checked, rdvs: garde() };
    $('#evTxt', el).value = rdv ? rpTexte(c === 'cabinetSms' ? rpReglages().modeleSms : rpReglages().modeleMail, rdv) : rpTexteListe(p, o, c === 'cabinetSms' ? 'sms' : 'mail');
    majNb();
  };
  const majNb = () => { $('#evNb', el).textContent = canal() === 'cabinetSms' ? `(${rpNbTxt($('#evTxt', el).value)} · compteur : ${rpCompteur()} / ${rpMax()} sur les 30 dernières min)` : ''; };
  $$('#evCanal, #evPrat, #evMat', el).forEach((i) => i.onchange = maj);
  $('#evTxt', el).oninput = majNb;
  // Cases : un rendez-vous, ou tous ceux d'un kiné / d'un matériel
  const membres = (g) => { const [k, id] = g.split('|'); return tousRdv.filter((r) => k === 'tous' || (k === 'prat' ? r.praticienId === id : id ? (r.materiels || []).includes(id) : !(r.materiels || []).length)); };
  const majCases = () => {
    $$('[data-evr]', el).forEach((c) => { c.checked = choisis.has(c.dataset.evr); });
    $$('[data-evg]', el).forEach((c) => { const l = membres(c.dataset.evg), n = l.filter((r) => choisis.has(r.id)).length; c.checked = n > 0 && n === l.length; c.indeterminate = n > 0 && n < l.length; });
    if (!rdv) { $('#evCompte', el).textContent = `${choisis.size} sur ${tousRdv.length} coché${choisis.size > 1 ? 's' : ''}`; $('[data-ok]', el).disabled = !choisis.size; }
  };
  $$('[data-evr]', el).forEach((c) => c.onchange = () => { if (c.checked) choisis.add(c.dataset.evr); else choisis.delete(c.dataset.evr); majCases(); maj(); });
  $$('[data-evg]', el).forEach((c) => c.onchange = () => { membres(c.dataset.evg).forEach((r) => { if (c.checked) choisis.add(r.id); else choisis.delete(r.id); }); majCases(); maj(); });
  majCases();
  maj();
  $('[data-c]', el).onclick = () => m.close();
  $('[data-ok]', el).onclick = async () => {
    const c = canal(), txt = $('#evTxt', el).value;
    if (!c) return toast('Aucun moyen d’envoi pour ce patient (portable ou e-mail).', 'err');
    if (c === 'mailto') { api.openUrl('mailto:' + encodeURIComponent(mail) + '?subject=' + encodeURIComponent(rdv ? rpTexte(rpReglages().sujet, rdv) : rpSujetListe(garde())) + '&body=' + encodeURIComponent(txt)); m.close(); return; }
    const b = $('[data-ok]', el); b.disabled = true;
    try { const r = await rpEnvoyerListe(p, c, txt, agMoiNom(), tel, rdv, rdv ? null : garde()); m.close(); if (opts.apres) opts.apres(); if (r.id && rpDepasse([r.id])) await rpLimite(); else toast(r.message, 'ok'); }
    catch (e) { toast(e.message, 'err'); b.disabled = false; }
  };
}

// Rappels de plusieurs patients (liste « À envoyer ») : un message par rendez-vous coché
async function rpEnvoyerRappels(l, canal) {
  const sms = canal === 'sms', c = rpCompte(), rg = rpReglages(), bon = l.filter((x) => (sms ? rpMobile(x.p) : rpMailOk(x.p.email))), sans = l.filter((x) => !bon.includes(x)), quoi = sms ? 'SMS' : 'e-mail', s = (n) => (n > 1 ? 's' : '');
  const deja = bon.filter((x) => (sms ? x.r.rappelSms : x.r.rappelMail) || rpEnvoiManuel(x.r, canal)).length;
  if (!l.length) { toast('Cochez les rendez-vous à envoyer.', 'alerte'); return false; }
  if (!sms && !(c.host && c.from)) { toast('Compte d’envoi non réglé sur ce PC : voir « Compte e-mail ».', 'err'); return false; }
  if (!bon.length) { toast(sms ? 'Pas de portable pour ces patients.' : 'Pas d’e-mail pour ces patients.', 'err'); return false; }
  if (!await ask({ title: `Envoyer ${bon.length} ${quoi}${sms ? '' : s(bon.length)} ?`, message: [`Un rappel par rendez-vous coché.`, deja ? `<b>${deja}</b> déjà envoyé${s(deja)} : nouvel envoi.` : '', sans.length ? `<b>Sans ${sms ? 'portable' : 'e-mail'}, pas envoyé${s(sans.length)} :</b> ${esc([...new Set(sans.map((x) => agNomPatient(x.p)))].join(', '))}` : ''].filter(Boolean).join('<br>'), ok: 'Envoyer' })) return false;
  if (sms) {
    const now = agNow(), par = agMoiNom();
    for (const { r, p } of bon) AG.envois.push({ id: 'en' + uid(), type: 'sms', patientId: p.id, patientNom: agNomPatient(p), tel: rpMobile(p), texte: rpTexte(rg.modeleSms, r).trim(), par, le: now, maj: now, rdvId: r.id, rdvQuand: r.date + r.heure });
    await agEnregistrer();
    toast(`${bon.length} SMS confié${s(bon.length)} au téléphone du cabinet.`, 'ok');
    rpLimite();
    return true;
  }
  let ok = 0, err = '';
  for (const { r, p } of bon) { try { await rpEnvoyerListe(p, 'cabinetMail', rpTexte(rg.modeleMail, r), agMoiNom(), '', r); ok++; } catch (e) { err = e.message; } }
  toast(`${ok} e-mail${s(ok)} envoyé${s(ok)}${err ? `, ${bon.length - ok} en échec : ${err}` : '.'}`, err ? 'err' : 'ok');
  return true;
}

function rpChoixHTML(l) {
  const prats = [...new Set(l.map((r) => r.praticienId))].sort((a, b) => norm(agNomPrat(a)).localeCompare(norm(agNomPrat(b)))), mats = [...new Set(l.flatMap((r) => r.materiels || []))].filter(agMateriel), sans = l.some((r) => !(r.materiels || []).length);
  const g = (cle, lib) => `<label><input type="checkbox" data-evg="${esc(cle)}"> ${lib}</label>`;
  return `<div class="ev-choix"><div class="ag-jours ev-groupes">${g('tous|', '<b>Tous</b>')}<span class="muted small" id="evCompte"></span></div>
    ${prats.length > 1 ? `<div class="ag-jours ev-groupes"><span>Par kiné :</span>${prats.map((t) => g('prat|' + t, `<i class="pl-dot" style="--c:${couleurTitulaire(t)}"></i>${esc(agNomPrat(t))}`)).join('')}</div>` : ''}
    ${mats.length ? `<div class="ag-jours ev-groupes"><span>Par matériel :</span>${mats.map((id) => g('mat|' + id, `<i class="pl-dot" style="--c:${agCouleurMat(agMateriel(id))}"></i>${esc(agMateriel(id).nom)}`)).join('')}${sans ? g('mat|', 'Sans matériel') : ''}</div>` : ''}
    <div class="ev-liste">${l.map((r) => `<label><input type="checkbox" data-evr="${esc(r.id)}"> <b>${esc(capitaliser(D.dayShort(r.date)))} à ${esc(r.heure)}</b>${agActif(r) ? '' : ' <span class="lr-ann">annulé</span>'} <span class="muted">${esc(agNomPrat(r.praticienId))}${(r.materiels || []).map(agMateriel).filter(Boolean).map((x) => ' · ' + esc(x.nom)).join('')}</span></label>`).join('')}</div></div>`;
}

// SMS « à compléter » envoyé par le téléphone du cabinet (clic sur le numéro du patient)
// pret : { titre, texte, envoye() } → message proposé, à envoyer tel quel ou à modifier
function ouvrirSmsLibre(p, tel0, pret = null) {
  const tel = rpMobileNum(tel0) || rpMobile(p);
  if (!tel) return toast('Pas de numéro de portable pour ce patient.', 'err');
  const modele = pret ? pret.texte : rpTexteLibre(p);
  const m = modal({
    title: pret ? pret.titre : 'SMS à ' + agNomPatient(p),
    body: `<p class="muted small" style="margin-top:0">Envoyé par le téléphone du cabinet au <b>${esc(agTel(tel))}</b>.${pret ? '' : ' Complétez le message :'}</p>
      <textarea id="slTxt" rows="7" style="width:100%"></textarea><div class="muted small" id="slNb"></div>`,
    footer: '<button class="btn" data-copie>📋 Copier</button><span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Envoyer</button>',
  });
  const el = m.el, ta = $('#slTxt', el);
  ta.value = modele;
  const pos = pret ? modele.length : modele.indexOf('\n\n') + 2;
  setTimeout(() => { ta.focus(); ta.setSelectionRange(pos, pos); }, 30);
  const nb = () => { $('#slNb', el).textContent = `${rpNbTxt(ta.value)} · compteur : ${rpCompteur()} / ${rpMax()} sur les 30 dernières min`; };
  ta.oninput = nb; nb();
  $('[data-c]', el).onclick = () => m.close();
  $('[data-copie]', el).onclick = async () => { try { await api.copyText(ta.value); toast('Message copié.', 'ok'); } catch {} };
  $('[data-ok]', el).onclick = async () => {
    if (!ta.value.trim()) return toast('Le message est vide.', 'err');
    if (!pret && ta.value.replace(/\s+/g, ' ').trim() === modele.replace(/\s+/g, ' ').trim()) return toast('Complétez le message avant de l’envoyer.', 'err');
    const b = $('[data-ok]', el); b.disabled = true;
    try { const r = await rpEnvoyerListe(p, 'cabinetSms', ta.value, agMoiNom(), tel); m.close(); if (pret && pret.envoye) await pret.envoye(); if (r.id && rpDepasse([r.id])) await rpLimite(); else toast(r.message, 'ok'); }
    catch (e) { toast(e.message, 'err'); b.disabled = false; }
  };
}

// Clic sur le numéro d'un patient : appeler, SMS de rappel des prochains rendez-vous, SMS à compléter
document.addEventListener('click', (e) => {
  const a = e.target.closest && e.target.closest('[data-tel-p]');
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  rpMenuTel(a);
}, true);
async function rpAppeler(num) {
  try { await api.openUrl('tel:' + String(num).replace(/[^\d+]/g, '')); toast(`Appel du ${agTel(num)} : si rien ne s’ouvre (pas d’appli d’appel sur ce PC), composez-le sur le téléphone.`, 'ok'); }
  catch { toast(`Pas d’appli d’appel sur ce PC : composez le ${agTel(num)}.`); }
}
function rpMenuTel(a) {
  const p = agPatient(a.dataset.telP);
  if (!p) return;
  const num = a.dataset.tel, mob = rpMobileNum(num), nbRdv = rpListeRdv(p).length;
  $$('.menu-tel').forEach((x) => x.remove());
  const menu = document.createElement('div');
  menu.className = 'menu-tel';
  menu.innerHTML = `<div class="menu-tel-tete">${esc(agNomPatient(p))} · ${esc(agTel(num))}</div>
    <button data-mt="appel">📞 Appeler</button>
    <button data-mt="rappel" ${mob && nbRdv ? '' : 'disabled'}>💬 SMS : rappel des prochains rendez-vous<span>${!mob ? 'pas un portable' : nbRdv ? nbRdv + ' à venir' : 'aucun rendez-vous à venir'}</span></button>
    <button data-mt="libre" ${mob ? '' : 'disabled'}>✏️ SMS à compléter<span>${mob ? 'bonjour + signature du cabinet' : 'pas un portable'}</span></button>
    <button data-mt="copie">📋 Copier le numéro</button>`;
  document.body.appendChild(menu);
  const r = a.getBoundingClientRect(), w = menu.offsetWidth, h = menu.offsetHeight;
  menu.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
  menu.style.top = (r.bottom + h + 8 > innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';
  const fermer = () => { menu.remove(); document.removeEventListener('mousedown', dehors, true); window.removeEventListener('blur', fermer); };
  const dehors = (e) => { if (!menu.contains(e.target)) fermer(); };
  setTimeout(() => { document.addEventListener('mousedown', dehors, true); window.addEventListener('blur', fermer); }, 0);
  menu.onclick = async (e) => {
    const b = e.target.closest('[data-mt]');
    if (!b || b.disabled) return;
    fermer();
    const k = b.dataset.mt;
    if (k === 'appel') {
      await rpAppeler(num);
    } else if (k === 'rappel') ouvrirEnvoiRdv(p, { canal: 'cabinetSms', tel: mob });
    else if (k === 'libre') ouvrirSmsLibre(p, mob);
    else { try { await api.copyText(agTel(num)); toast('Numéro copié : ' + agTel(num), 'ok'); } catch { toast(agTel(num)); } }
  };
}

// SMS de test : le téléphone du cabinet s'envoie un SMS à lui-même (ou à un autre portable) ; suivi en direct
function rpTestSms() {
  const rg = rpReglages(), m = modal({
    title: 'SMS de test',
    body: `<label class="field"><span>Numéro du téléphone du cabinet</span><input type="tel" id="tsNum" value="${esc(agTel(rpMobileNum(rg.telSms) || rpMobileNum(rg.tel)))}" placeholder="06 12 34 56 78"></label><div id="tsEtat" aria-live="polite"></div>`,
    footer: '<button class="btn primary" data-ok>Envoyer</button>', onClose: () => clearInterval(suivi),
  });
  const el = m.el, ok = $('[data-ok]', el);
  let suivi = 0;
  const etat = (id) => {
    const e = AG.envois.find((x) => x.id === id), box = $('#tsEtat', el);
    if (!e) return;
    const s = Math.round((Date.now() - Date.parse(e.le)) / 1000), vu = RPX.smsApp && RPX.smsApp.vu;
    const echec = e.rappelSmsEtat === 'nonrecu' || (!e.rappelSms && Number(e.rappelSmsEssais) >= 3);
    const [cl, txt] = echec ? ['alerte', '<b>Échec</b> : ' + esc(e.rappelSmsErreur || 'SMS non reçu')]
      : e.rappelSmsEtat === 'recu' ? ['ok-notice', '<b>✓ SMS reçu.</b> Le téléphone du cabinet fonctionne.']
      : e.rappelSmsEtat === 'envoye' ? ['ok-notice', '<b>✓ SMS envoyé.</b> Attente de l’accusé de réception…']
      : e.rappelSms ? ['info', 'Pris en charge par le téléphone, envoi en cours…']
      : s > 420 ? ['alerte', `<b>Le téléphone du cabinet ne répond pas.</b> ${vu ? 'Dernier contact : ' + esc(new Date(vu).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })) + '.' : 'Aucun contact depuis l’ouverture du logiciel.'}`]
      : ['info', `En attente du téléphone (${s} s).${RPX.reliee ? '' : ' Il n’est pas relié à ce PC : ouvrez l’appli SMS.'}`];
    box.innerHTML = `<div class="notice ${cl}" style="margin-top:12px">${txt}</div>`;
    if (echec || e.rappelSmsEtat === 'recu') { clearInterval(suivi); ok.disabled = false; }
  };
  ok.onclick = async () => {
    const tel = rpMobileNum($('#tsNum', el).value);
    if (!tel) return toast('Indiquez un numéro de portable (06 ou 07).', 'err');
    ok.disabled = true;
    if (S.data.settings.rappels && S.data.settings.rappels.telSms !== tel || !S.data.settings.rappels) { S.data.settings.rappels = { ...rpReglages(), telSms: tel }; await persist(); }
    const now = agNow(), id = 'en' + uid(), n = new Date();
    // Un test précédent encore en attente est remplacé
    for (const x of AG.envois.filter((y) => y.test && !y.rappelSms)) AG.supprimes[x.id] = now;
    AG.envois = AG.envois.filter((y) => !y.test || y.rappelSms);
    AG.envois.push({ id, type: 'sms', test: true, patientId: '', patientNom: 'SMS de test', tel, texte: aiPropre(`Test du ${D.fr(D.today())} à ${agHm(n.getHours() * 60 + n.getMinutes())} : les SMS du cabinet fonctionnent. ${rpReglages().cabinet || ''}`), par: agMoiNom(), le: now, maj: now });
    await agEnregistrer();
    clearInterval(suivi); suivi = setInterval(() => etat(id), 1000); etat(id);
    rpLimite();
  };
}

// QR code de connexion de l'appli Android « LBK Rappels SMS » : adresses du PC + code d'association à usage unique
async function rpQrAppliSms() {
  let r;
  try { r = await api.mobileStartPairing(); } catch (e) { return toast('Association impossible : ' + e.message, 'err'); }
  let hotes = (r.hotes || []).filter((h) => !r.nom || !h.startsWith(r.nom)); // adresses IP : le nom .local n'est pas résolu par Android
  try { const ts = await api.tailscale(); if (ts && ts.connecte && ts.ip) hotes.push(ts.ip + ':' + r.port); } catch {}
  if (!hotes.length) hotes = r.hotes || [];
  const lien = `lbksms://config?pc=${encodeURIComponent(hotes.join(','))}&code=${r.code}`;
  const q = qrcode(0, 'M'); q.addData(lien); q.make();
  let fini = false;
  const onPaired = (e) => { if (fini) return; mm.close(); toast(`Appli SMS connectée (${(e.detail && e.detail.name) || 'téléphone'}).`, 'ok'); };
  let avert = '';
  try { avert = avertEcouteHTML(await majLanStatus()); } catch {}
  const mm = modal({
    title: 'Appli SMS du cabinet',
    wide: true,
    body: (avert ? `<div style="margin-bottom:12px">${avert}</div>` : '') + (hotes.length ? `<div class="sms-qr">
        <figure><figcaption><b>1. Installer</b></figcaption><div class="tel-qr">${qrTel(`http://${hotes[0]}/sms.html`)}</div><p class="small">Avec l’<b>appareil photo</b> du téléphone Android, au Wi-Fi du cabinet, puis <b>« Installer »</b>.</p></figure>
        <figure><figcaption><b>2. Connecter</b></figcaption><div class="tel-qr">${q.createSvgTag({ cellSize: 4, margin: 2, scalable: true })}</div><p class="small">Dans l’appli <b>LBK Rappels SMS</b>, au Wi-Fi du cabinet : <b>« Scanner le QR code du PC »</b>.</p></figure>
      </div>
      <p class="muted small" style="margin-top:12px">Code valable 10 minutes, utilisable une seule fois. <br>Code à saisir à la main si besoin : <b>${esc(r.code)}</b> — adresse : <code>${esc(hotes[0])}</code></p>`
      : '<div class="notice warn">Ce PC n’est connecté à aucun réseau.</div>'),
    footer: '<span style="flex:1"></span><button class="btn" data-c>Fermer</button>',
    onClose: () => { fini = true; window.removeEventListener('lbk:mobile:paired', onPaired); api.mobileStopPairing().catch(() => {}); },
  });
  window.addEventListener('lbk:mobile:paired', onPaired);
  $('[data-c]', mm.el).onclick = () => mm.close();
}
