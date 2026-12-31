// Les Baux Kinés — rappels de rendez-vous
// • E-mails : envoyés par le PC (serveur SMTP de la messagerie du cabinet, ou API de Brevo, Resend, Mailjet), automatiquement chaque jour.
// • SMS : envoyés par le téléphone du cabinet, depuis l'appli mobile (écran « Rappels SMS »).
// Réglages communs : settings.rappels (partagés entre les PC) ; compte d'envoi : settings.rappelsMail (propre au PC,
// le mot de passe est chiffré par Windows côté hôte et ne repasse jamais par l'interface).
// Rendez-vous : rappelMail / rappelSms = date de l'envoi (synchronisée, donc jamais envoyé deux fois).

// Un seul SMS (160 caractères) ; s'il dépasse (noms longs), la formule d'appel est retirée
const RP_SMS = 'Bonjour {civilite} {nom}, rappel : RDV kiné {jour} à {heure} avec {kine}. En cas d\'imprévu : {tel}. {cabinet}', RP_SMS_COURT = 'Rappel : RDV kiné {jour} à {heure} avec {kine}. Imprévu : {tel}. {cabinet}';
// Plusieurs rendez-vous le même jour sur le même numéro (famille) : un seul message. {rdv} : « Léa à 14 h, Tom à 14 h 30 »
const RP_SMS_GROUPE = 'Bonjour, rappel de vos RDV kiné du {jour} : {rdv}. Imprévu : {tel}. {cabinet}', RP_SMS_GROUPE_COURT = 'Rappel RDV kiné {date} : {rdv}. Imprévu : {tel}. {cabinet}';
// Anciens textes proposés (2 ou 3 SMS), remplacés s'ils n'ont pas été modifiés
const RP_SMS_ANCIENS = ['Bonjour {civilite} {nom}, rappel de votre rendez-vous de kinésithérapie {jour} à {heure} avec {kine}. En cas d\'imprévu, merci de prévenir au {tel}. {cabinet}', 'Bonjour {civilite} {nom}, rappel de votre rendez-vous de kinésithérapie {jour} à {heure} avec {kine}. En cas d’empêchement, merci de prévenir au {tel}. {cabinet}'];
const RP_ORDO = 'Bonjour {civilite} {nom}, vos séances de kinésithérapie touchent à leur fin. Pour continuer, pensez à faire renouveler votre ordonnance. {cabinet}';
// Mots remplacés dans les messages ; réglables dans « Messages › {Mots clés} » (id du champ), les autres viennent du rendez-vous
const RP_CODES = [['cabinet', 'Nom du cabinet', 'rpCab'], ['tel', 'Téléphone du cabinet', 'rpTel'], ['adresse', 'Adresse du cabinet', 'rpAdr'], ['civilite', 'Civilité'], ['nom', 'Nom du patient'], ['prenom', 'Prénom du patient'], ['jour', 'Jour du rendez-vous'], ['date', 'Date courte'], ['heure', 'Heure'], ['kine', 'Kiné']];
const rpCode = (k) => `<code class="rp-code">${esc(msJoli(`{${k}}`))}</code>`;
const RP_SUJET = 'Rappel : rendez-vous de kinésithérapie {jour} à {heure}';
const RP_MAIL = 'Bonjour {civilite} {nom},\n\nNous vous rappelons votre rendez-vous de kinésithérapie :\n\n    {jour} à {heure}\n    avec {kine}\n\nEn cas d’empêchement, merci de nous prévenir au plus tôt au {tel}.\n\nÀ bientôt,\n{cabinet}\n{adresse}';

function rpReglages() {
  const s = S.data.settings.rappels && typeof S.data.settings.rappels === 'object' ? S.data.settings.rappels : {};
  return { cabinet: 'Les Baux Kinés', tel: '', adresse: '', delai: 1, heure: '10:00', mail: false, sms: false, smsHeure: '10:00', smsLimite: 25, smsSoir: '20:30', sujet: RP_SUJET, modeleMail: RP_MAIL, modeleSms: RP_SMS, modeleOrdo: RP_ORDO, ...s, ...(!s.modeleSms || RP_SMS_ANCIENS.includes(s.modeleSms) ? { modeleSms: RP_SMS } : {}) };
}
function rpCompte() {
  const c = S.data.settings.rappelsMail && typeof S.data.settings.rappelsMail === 'object' ? S.data.settings.rappelsMail : {};
  return { actif: false, service: '', host: '', port: 587, ssl: true, user: '', from: '', fromNom: '', noreply: true, ...c };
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
  const p = r._p || agPatient(r.patientId) || {}, t = P.get(r.praticienId), long = D.long(r.date), sans = long.replace(/ \d{4}$/, ''), h = Number(r.heure.slice(0, 2)), mn = r.heure.slice(3, 5);
  if (k === 'civilite') return f === 'long' ? ({ 'M.': 'Monsieur', Mme: 'Madame' }[p.civilite] || p.civilite || '') : p.civilite || '';
  if (k === 'nom') return f === 'min' ? (p.nom || '').toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (x, a, b) => a + b.toUpperCase()) : (p.nom || '').toUpperCase();
  if (k === 'jour') return f === 'court' ? `${long.slice(0, 3)}. ${D.fr(r.date).slice(0, 5)}` : f === 'sansannee' ? sans : long;
  if (k === 'date') return f === 'court' ? D.fr(r.date).slice(0, 5) : f === 'lettres' ? sans.replace(/^\S+ /, '') : D.fr(r.date);
  if (k === 'heure') return f === 'points' ? r.heure : f === 'colle' ? h + 'h' + (mn === '00' ? '' : mn) : (h + ' h ' + mn).replace(/ h 00$/, ' h');
  if (k === 'kine') return !t ? '' : (f === 'prenom' ? t.prenom : f === 'nom' ? (t.nom || '').toUpperCase() : '') || P.display(t);
  return '';
}
function rpTexte(modele, r, rg = rpReglages(), plus = {}) {
  if (modele === RP_SMS) {
    const court = (m) => rpGsm(rpRemplir(rg.tel ? m : m.replace(/ [^.\n:]* : \{tel\}\./, ''), r, rg, plus)), s = court(RP_SMS);
    return rpNbSms(s) > 1 ? court(RP_SMS_COURT) : s;
  }
  return rpRemplir(modele, r, rg, plus);
}
// ---------------- Rappels groupés : même contact, même jour ----------------
// l : rappels à envoyer, dans l'ordre. Le premier de chaque groupe porte x.groupe (tous), les autres x.avec (identifiant du premier)
function rpGrouper(l) {
  const g = new Map();
  for (const x of l) { const k = x.contact.toLowerCase() + '|' + x.r.date; if (g.has(k)) g.get(k).push(x); else g.set(k, [x]); }
  for (const s of g.values()) if (s.length > 1) { s[0].groupe = s; for (const x of s.slice(1)) { x.avec = s[0].r.id; x.tete = s[0]; } }
  return l;
}
const rpGroupeDe = (x) => x.groupe || (x.tete && x.tete.groupe) || [x];
const rpForce = (x) => rpGroupeDe(x).some((y) => y.r.smsForce === y.r.date + y.r.heure);
// Autres personnes du même SMS, pour l'affichage
const rpAvecQui = (x) => { const l = rpGroupeDe(x).filter((y) => y !== x); return l.length ? ', même SMS que ' + [...new Set(l.map((y) => (y.r.patientId === x.r.patientId ? y.r.heure : y.p.prenom || agNomPatient(y.p))))].join(', ') : ''; };
// rdvs : ceux du même jour. E-mail : une ligne par rendez-vous, avec le kiné
function rpTexteGroupe(rdvs, canal = 'sms', modele = null, rg = rpReglages()) {
  const qui = (r) => r._p || agPatient(r.patientId) || {}, noms = rdvs.map((r) => qui(r).prenom || ''), un = rdvs.every((r) => qui(r) === qui(rdvs[0]));
  const nom = (r, i) => { const p = qui(r), seul = noms[i] && !rdvs.some((y, j) => j !== i && noms[j] === noms[i] && qui(y) !== p); return seul ? noms[i] : [noms[i], (p.nom || '').toUpperCase()].filter(Boolean).join(' '); };
  const h = (r) => rpFormat('heure', r, (rg.formats || {}).heure || RP_FORMATS.heure[0][0]), k = (r) => rpFormat('kine', r, (rg.formats || {}).kine || RP_FORMATS.kine[0][0]);
  const rdv = rdvs.map((r, i) => (canal === 'mail' ? '    ' : '') + (un ? h(r) : nom(r, i) + ' à ' + h(r)) + (canal === 'mail' && k(r) ? ' avec ' + k(r) : '')).join(canal === 'mail' ? '\n' : ', ');
  const m = modele === null ? msModele('groupe', canal, rg) : modele, plein = (t) => rpRemplir(msSansTel(t, rg), rdvs[0], rg, { rdv: rdv.trim() === rdv ? rdv : rdv.replace(/^ +/, '') });
  if (m !== RP_SMS_GROUPE) return plein(m);
  const s = rpGsm(plein(m));
  return rpNbSms(s) > 1 ? rpGsm(plein(RP_SMS_GROUPE_COURT)) : s;
}
const rpTexteSms = (x, rg = rpReglages()) => (x.groupe ? rpTexteGroupe(x.groupe.map((y) => y.r), 'sms', null, rg) : rpTexte(rg.modeleSms, x.r));
// Contenu du SMS annoncé au téléphone : s'il change avant le départ (rendez-vous déplacé, ajouté…), il est redemandé
const rpContenu = (l) => l.map((y) => y.r.id + y.r.date + y.r.heure).join('|');
const rpTour = (r) => Number(r.rappelTour) || 0;
// « id|tour|date heure », et pour un groupe « |id:tour,… » : l'accusé de réception vaut pour tous, même sur un PC qui n'a pas encore l'envoi
const rpCleSms = (x) => [x.r.id, rpTour(x.r), x.r.date + x.r.heure, ...(x.groupe ? [x.groupe.slice(1).map((y) => y.r.id + ':' + rpTour(y.r)).join()] : [])].join('|');
// Rendez-vous (ou envoi) dont parle un retour du téléphone ; ceux déplacés depuis sont laissés de côté. null : inconnu ici
function rpMemeSms(id, cle = '') {
  const k = String(cle).split('|'), o = rpObjet(id), avec = AG.rdv.filter((r) => r.rappelSmsAvec && (cle ? r.rappelSmsAvec === id + '|' + (Number(k[1]) || 0) : r.rappelSmsAvec.startsWith(id + '|')));
  for (const s of (k[3] || '').split(',').filter(Boolean)) { const [i, t] = s.split(':'), r = AG.rdv.find((x) => x.id === i); if (r && rpTour(r) === (Number(t) || 0) && !avec.includes(r)) avec.push(r); }
  if (!o && !avec.length) return null;
  return [...(o && (!cle || (Number(k[1]) || 0) === rpTour(o)) ? [o] : []), ...avec];
}
function rpRemplir(modele, r, rg, plus) {
  const p = r._p || agPatient(r.patientId) || {}, vals = { ...plus, patient: rpQui(p), prenom: p.prenom || '', cabinet: rg.cabinet || '', tel: rg.tel || '', adresse: rg.adresse || '' };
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
// Tirage entre 0 et 1, le même sur tous les PC et après un redémarrage : il ne dépend que de sa clé
function rpHasard(cle) { let h = 2166136261; for (const c of String(cle)) h = Math.imul(h ^ c.codePointAt(0), 16777619); h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
// Départ du jour : l'heure réglée, à un quart d'heure près. Le soir : dans la demi-heure qui précède l'heure réglée, jamais après.
let RP_VAR = 1; // 0 : heures exactes (essais)
const rpDebut = () => { const h = agMin(rpReglages().smsHeure || '10:00'); return Math.min(1439, Math.max(0, h + RP_VAR * (Math.floor(rpHasard('debut|' + D.today()) * 31) - 15))); };
const rpFinJour = () => { const h = rpReglages().smsSoir; return h ? Math.max(0, agMin(h) - RP_VAR * Math.floor(rpHasard('soir|' + D.today()) * 31)) : Infinity; };
function rpSoir(maintenant = new Date()) { return rpMinutes(maintenant) >= rpFinJour(); }
function rpAEnvoyer(canal, maintenant = new Date()) {
  const rg = rpReglages(), auj = D.today(), fin = D.addDays(auj, Math.max(1, Number(rg.delai) || 1));
  const out = [];
  for (let d = D.addDays(auj, 1); d <= fin; d = D.addDays(d, 1)) {
    for (const r of agRdvDuJour(d)) {
      if (r.type === 'perso' || !agActif(r) || r.statut || icSansRappel(r) || rpRetire(r, canal)) continue;
      const p = agPatient(r.patientId);
      if (!p || p.sansRappel) continue;
      if (canal === 'sms' && (Number(r.rappelSmsEssais) || 0) >= (d === D.addDays(auj, 1) && rpSoir(maintenant) ? 6 : 3) && !r.rappelSms) continue;
      const contact = canal === 'mail' ? (rpMailOk(p.email) ? p.email.trim() : '') : rpMobile(p);
      out.push({ r, p, contact, fait: (canal === 'mail' ? r.rappelMail : r.rappelSms) || rpEnvoiManuel(r, canal) });
    }
  }
  return out.sort((a, b) => (a.r.date + a.r.heure).localeCompare(b.r.date + b.r.heure));
}

// Rappels SMS du jour, premiers rendez-vous d'abord : libérés à l'heure tirée pour ce jour (ou à celle du soir pour le lendemain, si c'est plus tôt).
// La cadence ne vient que de la limite glissante (rpPlanSms, dans sims.js). « paquet » : groupe affiché, 1 = rappels, 0 = envois demandés.
function rpPaquetsSms(maintenant = new Date()) {
  const h0 = rpDebut(), t = rpMinutes(maintenant), demain = D.addDays(D.today(), 1), soir = rpFinJour();
  const items = rpAEnvoyer('sms', maintenant).filter((x) => x.contact).map((x) => { const h = x.r.date === demain ? Math.min(h0, soir) : h0; return { ...x, paquet: 1, heurePaquet: agHm(h), libere: t >= h || x.r.smsForce === x.r.date + x.r.heure }; });
  const restants = rpGrouper(items.filter((x) => !x.fait)), prochain = restants.find((x) => !x.libere);
  for (const x of restants) if (x.groupe && x.groupe.some((y) => y.libere)) for (const y of x.groupe) y.libere = true;
  return { items, aEnvoyer: restants.filter((x) => x.libere && !x.avec), prochain: prochain ? prochain.heurePaquet : '', nbPaquets: items.length ? 1 : 0 };
}
// Rappels d'un même groupe : le même départ
// Départ prévu de chaque rappel pas encore parti : { id → instant }
function rpPrevus(t = Date.now()) {
  const l = rpPaquetsSms(new Date(t)).items.filter((x) => !x.fait);
  if (!l.length) return new Map();
  const plan = rpPlanSms(Math.max(t, Math.min(...l.map((x) => new Date(`${D.today()}T${x.heurePaquet}`).getTime()))), l);
  for (const x of l) if (x.avec && plan.has(x.avec)) plan.set(x.r.id, plan.get(x.avec));
  return plan;
}

// ---------------- Compteur de SMS : limite glissante sur 30 minutes ----------------
// À tout moment, au plus rpMax() SMS partis dans les 30 dernières minutes (réglage, 25 par défaut) ; chaque place libérée laisse partir le suivant.
// Android compte chaque partie d'un message long comme un SMS (AOSP, SMSDispatcher : check(appli, nombre de parties)). Au-delà de sa
// limite, il affiche une confirmation par message, sans choix à retenir, et refuse s'il y en a plus de 5 en attente. Sa période est de
// 1 ou 30 minutes selon la version et la marque : 30 SMS au plus sur 30 minutes conviennent partout.
const RP_LIMITE = 30, RP_FENETRE = 30 * 60000;
// Cette limite est comptée par SIM (AOSP : un SmsUsageMonitor par Phone). L'appli SMS annonce combien fonctionnent ; répartition et départs : sims.js.
const RP_SIMS = 'lbk-sms-sims';
const rpNoterSims = (n) => localStorage.setItem(RP_SIMS, String(Math.min(4, Math.max(1, Math.round(Number(n)) || 1))));
const rpSims = () => Math.min(4, Math.max(1, Number(localStorage.getItem(RP_SIMS)) || 1));
const rpMaxSim = () => Math.min(RP_LIMITE, Math.max(1, Math.round(Number(rpReglages().smsLimite)) || 25));
const rpMax = () => rpMaxSim() * rpSims();
const RP_GSM = /^[\n\r @£$¥èéùìòÇØøÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ!"#¤%&'()*+,\-.\/0-9:;<=>?¡A-ZÄÖÑÜ§¿a-zäöñüà^{}\\[\]~|€]*$/;
// Texte envoyé : apostrophes et tirets typographiques remplacés (sans perte), sinon le message double de taille
const rpSmsPropre = (s) => String(s || '').replace(/[’‘]/g, '\'').replace(/[“”«»]/g, '"').replace(/[–—]/g, '-').replace(/…/g, '...').replace(/œ/g, 'oe').replace(/[\u00a0\u202f]/g, ' ').replace(/août/g, 'aout');
// Lettres absentes de l'alphabet des SMS (ç, ê, ï…) : sans leur accent, sinon le message passe de 160 à 70 caractères
const rpGsm = (s) => [...rpSmsPropre(s)].map((c) => (RP_GSM.test(c) ? c : c.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))).join('');
function rpNbSms(texte) {
  const t = rpSmsPropre(texte), gsm = RP_GSM.test(t), n = t.length + (gsm ? (t.match(/[\^{}\\[\]~|€]/g) || []).length : 0);
  return Math.max(1, gsm ? (n <= 160 ? 1 : Math.ceil(n / 153)) : n <= 70 ? 1 : Math.ceil(n / 67));
}
const rpNbTxt = (texte) => { const k = rpNbSms(texte); return `${texte.length} caractères, ${k} SMS`; };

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
      g.total++; if (x.fait) g.envoyes++; if (rmEtat(x.r) === 'recu') g.remis = (g.remis || 0) + 1;
      g.patients.push({ nom: agNomPatient(x.p), quand: capitaliser(D.dayShort(x.r.date)) + ' ' + x.r.heure + (prevus.has(x.r.id) ? ', départ vers ' + rpHeureDe(prevus.get(x.r.id)) : ''), fait: !!x.fait });
    }
  }
  return groupes;
}
function rpCompteurHTML() {
  const n = rpCompteur(), l = rpRetenus(), rappels = l.filter(([id]) => !/^en/.test(id) && !(rpObjet(id) || {}).smsForce && (rpObjet(id) || {}).type !== 'sms'), h = l.length ? rpHeureDe(Math.min(...l.map((x) => x[1]))) : '';
  return `<div class="rp-compteur ${n >= rpMax() || (l.length && l.every((x) => x[1] > Date.now() + 2 * RP_PAS + 5000)) ? 'plein' : ''}" id="rpCompteur"><b>${n} / ${rpMax()} SMS</b><span class="rp-jauge"><i style="width:${Math.min(100, 100 * n / rpMax())}%"></i></span><span title="${esc([rpCompteurSims(), RP_PAS ? `Un rappel toutes les ${RP_PAS / 1000} secondes environ, une SIM puis l’autre` : '', 'Chaque SMS libère sa place 30 minutes après son départ'].filter(Boolean).join('\n'))}">sur les 30 dernières minutes${l.length ? ` · ${l.length} en attente, prochain à <b>${h}</b>` : ''}</span>${rappels.length ? '<button type="button" class="btn sm" data-smsforcer>Envoyer maintenant</button>' : ''}</div>`;
}
function rpFileHTML() {
  const gs = rpFileSms();
  if (!gs.length) return `<div class="rp-file">${rpCompteurHTML()}</div>`;
  return `<div class="rp-file"><h4>File d’attente des SMS</h4>${rpCompteurHTML()}<div class="rp-paquets">${gs.map((g) => {
    const fini = g.envoyes >= g.total, et = fini ? 'fini' : g.libere ? 'cours' : 'attente';
    return `<div class="rp-paquet ${et}" tabindex="0"><b>${esc(g.titre)}</b><span>${esc(g.heure)}</span><span>${g.envoyes} / ${g.total} envoyé${g.envoyes > 1 ? 's' : ''}${g.paquet && g.envoyes ? ` · ${g.remis || 0} remis` : ''}</span>
      <span class="rp-et">${fini ? 'terminé ✓' : g.libere ? 'en cours' : 'en attente'}</span>
      <div class="rp-pop">${g.patients.map((p) => `<div class="${p.fait ? 'fait' : ''}">${p.fait ? '✓' : '•'} <b>${esc(p.nom)}</b> <span class="muted">— ${esc(p.quand)}</span></div>`).join('')}</div></div>`;
  }).join('')}</div></div>`;
}

const rpObjet = (id) => AG.rdv.find((x) => x.id === id) || AG.envois.find((x) => x.id === id) || null;
// ref : réservation de l'appli SMS (la même, redemandée après une coupure, est accordée) ; le : SMS déjà parti par un autre PC
// groupe : un seul SMS pour tous ces rendez-vous ; compté une fois, sur le premier. texte : celui du SMS groupé
async function rpMarquer(ids, canal, compte = true, { ref = '', le = '', sim = 0, groupe = false, texte = '' } = {}) {
  const now = agNow(), champ = canal === 'mail' ? 'rappelMail' : 'rappelSms';
  let n = 0;
  for (const id of ids) { const r = rpObjet(id); if (r && !r[champ]) { if (canal === 'sms' && !le) { delete r.rappelSmsEtat; delete r.rappelSmsEtatLe; } if (canal === 'sms') rpRetenirSim(r, sim); r[champ] = le || now; r.maj = now; n++; if (ref) r.rappelSmsRef = ref; if (r.patientId && !r.type) { const p = agPatient(r.patientId); if (canal === 'sms') r.rappelSmsTel = rpMobile(p); else if (p) r.rappelMailA = p.email; } if (canal === 'sms') { if (groupe && id !== ids[0]) r.rappelSmsAvec = ids[0] + '|' + rpTour(rpObjet(ids[0]) || {}); else delete r.rappelSmsAvec; r.rappelSmsNb = compte ? rpNbSms(texte || r.texte || rpTexte(rpReglages().modeleSms, r)) : 0; if (r.smsForce) r.rappelSmsMain = true; else delete r.rappelSmsMain; if (sim) r.rappelSmsSim = sim; else delete r.rappelSmsSim; delete r.smsForce; delete r.smsApres; } } }
  if (n) await agEnregistrer();
  return n;
}

// ici : par ce PC, même si un autre est chargé des e-mails (essai du compte)
async function rpEnvoyerMail(to, sujet, corps, { ici = false, telephone = false } = {}) {
  const c = rpCompte();
  if (!c.host || !c.from) return { ok: false, error: 'Compte d’envoi non réglé (serveur et adresse d’expédition).' };
  const o = { service: c.service, host: c.host, port: Number(c.port) || 587, ssl: !!c.ssl, user: c.user, from: c.from, fromNom: c.fromNom || rpReglages().cabinet, to, sujet, corps: c.noreply ? corps.trimEnd() + '\n\n' + rpNoReply() : corps };
  return ici ? api.mailSend(o) : mpcEnvoyer(o, { telephone });
}
// Adresse d'envoi jamais relevée : le patient doit savoir où répondre
const rpNoReply = () => { const t = rpReglages().tel; return `Message automatique : merci de ne pas répondre à cet e-mail, il ne sera pas lu.${t ? ` Pour nous joindre : ${t}.` : ''}`; };
const RP_GMAIL = 'smtp.gmail.com';
// Services par API ; host : dit seulement que le compte est réglé. etapes : adresse d'expédition, puis clé
const RP_SERVICES = {
  brevo: { nom: 'Brevo', host: 'api.brevo.com', etapes: [['Valider l’adresse', 'https://app.brevo.com/senders/list'], ['Créer la clé API', 'https://app.brevo.com/settings/keys/api']], aide: 'Brevo : l’adresse d’expédition doit d’abord être validée dans Brevo.' },
  resend: { nom: 'Resend', host: 'api.resend.com', etapes: [['Valider le domaine', 'https://resend.com/domains'], ['Créer la clé API', 'https://resend.com/api-keys']], aide: 'Resend : l’adresse d’expédition doit appartenir à un nom de domaine du cabinet, validé dans Resend (pas une adresse Gmail).' },
  mailjet: { nom: 'Mailjet', host: 'api.mailjet.com', etapes: [['Valider l’adresse', 'https://app.mailjet.com/account/sender'], ['Créer les clés', 'https://app.mailjet.com/account/apikeys']], aide: 'Mailjet : l’adresse d’expédition doit d’abord être validée dans Mailjet. Il faut la clé API et la clé secrète.' },
};
const RP_GMAIL_ETAPES = [['Créer l’adresse', 'https://accounts.google.com/signup'], ['Créer le mot de passe d’application', 'https://myaccount.google.com/apppasswords']];

// Envoi automatique des e-mails (seulement sur le PC choisi pour l'envoi)
const RPX = { enCours: false, derniereErreur: '', dernierEnvoi: '', smsApp: null, reliee: false, reveilles: new Set(), notifs: [], limiteVue: new Set(), contenus: new Map(), alerte: 0, suivre: new Set() };
// Fenêtre Rappels et cloche de l'agenda : nombres à jour sans attendre
function rpCompteurs() {
  for (const f of [...RPX.suivre]) f();
  const b = $('[data-rappels]'), n = AG ? rpAPrevenir() : 0;
  if (b) { b.classList.toggle('brille', n > 0); b.innerHTML = `Rappels${n ? ` <span class="nav-nb">${n}</span>` : ''}`; b.title = n ? `${n} patient${n > 1 ? 's' : ''} à appeler` : 'Rappels de rendez-vous par SMS et e-mail'; }
}
async function rpTournee({ force = false } = {}) {
  const rg = rpReglages(), c = rpCompte();
  if (!c.actif) { mpcCampagne().catch(() => {}); return { envoyes: 0, erreurs: 0 }; }
  if (RPX.enCours || !rg.mail) return { envoyes: 0, erreurs: 0 };
  const n = new Date(), hm = `${String(n.getHours()).padStart(2, '0')}:${String(n.getMinutes()).padStart(2, '0')}`;
  if (!force && hm < (rg.heure || '10:00')) return { envoyes: 0, erreurs: 0 };
  RPX.enCours = true;
  let envoyes = 0, erreurs = 0;
  try {
    // Dernières nouvelles des autres PC d'abord : ce qu'ils ont envoyé, ou l'envoi repris par l'un d'eux
    if (rpAEnvoyer('mail').some((x) => !x.fait && x.contact) && lanPeers().some((p) => !p.absent)) await synchroniser().catch(() => {});
    for (const x of rpGrouper(rpAEnvoyer('mail').filter((y) => !y.fait && y.contact))) {
      if (!rpCompte().actif) break;
      if (x.avec || x.r.rappelMail) continue;
      const l = rpGroupeDe(x).map((y) => y.r);
      const res = await (l.length > 1 ? rpEnvoyerMail(x.contact, rpTexteGroupe(l, 'sujet'), rpTexteGroupe(l, 'mail')) : rpEnvoyerMail(x.contact, rpTexte(rg.sujet, x.r), rpTexte(rg.modeleMail, x.r))).catch((e) => ({ ok: false, error: e.message }));
      if (res && res.ok) { await rpMarquer(l.map((r) => r.id), 'mail'); envoyes++; }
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
  setInterval(() => aiEnvoyerMails({ auto: true }).catch(() => {}), 60000);
  window.addEventListener('lbk:lan:presence', () => setTimeout(() => { if (!rpCompte().actif) mpcCampagne().catch(() => {}); }, 1000));
  setInterval(() => rpSurveiller().catch(() => {}), 15000);
  setInterval(() => { for (const f of [...RPX.suivre]) f(); }, 3000);
}

// ---------------- Fenêtre « Rappels » (PC) ----------------
// Patients à prévenir : rappels impossibles et annulations pas encore annoncées
const rpAPrevenir = () => rpNonAvertis().length + aiAAppeler() + aiMaintiens().length;
// SMS reçu (accusé de réception) pour ce rendez-vous
function rpSmsRecu(r) {
  if (r.type === 'perso') return false;
  if (r.rappelSms) return r.rappelSmsEtat === 'recu';
  const q = r.date + r.heure;
  return AG.envois.some((e) => e.patientId === r.patientId && e.type === 'sms' && e.rappelSmsEtat === 'recu' && !e.annulation && ((e.rdvId === r.id && e.rdvQuand === q) || (e.rdvs || []).includes(r.id + '|' + q)));
}

// ---------------- Liaison directe avec l'appli SMS : prévenue dès qu'un SMS est prêt ----------------
let rpReveilT = 0, rpSuiteT = 0;
function rpReveil() {
  clearTimeout(rpReveilT);
  rpReveilT = setTimeout(async () => {
    if (!AG) return;
    const t = Date.now(), plan = [...rpPlanSms(t)], apres = plan.map(([, h]) => h).filter((h) => h > t), l = plan.filter(([, h]) => h <= t).map(([id]) => id + '|' + (Number((rpObjet(id) || {}).rappelSmsEssais) || 0));
    // Rappel suivant : juste à son heure
    clearTimeout(rpSuiteT);
    if (apres.length) rpSuiteT = setTimeout(rpReveil, Math.min(60000, Math.min(...apres) - t + 50));
    const neufs = l.filter((k) => !RPX.reveilles.has(k)), neuf = neufs.length > 0, presse = neufs.some((k) => { const o = rpObjet(k.split('|')[0]) || {}; return o.type === 'sms' || o.smsForce; });
    RPX.reveilles = new Set(l);
    if (!neuf) return;
    await api.mobileReveil().catch(() => {});
    if (presse && !RPX.reliee && rpAilleurs()) synchroniser().catch(() => {}); // téléphone relié à l'autre PC : il reçoit le SMS tout de suite
  }, 300);
}

// ---------------- Notification Windows à chaque vague de SMS planifiée ----------------
// Sur le PC qui sert le téléphone du cabinet. « SMS remis : 20/20 ✓ », ou ce qui n'est pas arrivé et pourquoi.
const RP_VAGUES = 'lbk-sms-vagues', RP_PC = 'lbk-sms-pc';
function rpVagues(maintenant = new Date()) {
  const rg = rpReglages(), lire = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
  if (!AG || !rg.sms || Date.now() - (Number(lire(RP_PC)) || 0) > 3 * 86400000 || rpAilleurs()) return []; // relié à l'autre PC : c'est lui qui prévient
  let st = lire(RP_VAGUES);
  if (!st || st.jour !== D.today()) st = { jour: D.today(), v: {} };
  const t = maintenant.getTime(), items = rpPaquetsSms(maintenant).items, out = [];
  // La vague compte aussi les SMS partis avant ce premier passage
  const ouvrir = (k, heure, l) => { const de = new Date(`${D.today()}T${heure}`).toISOString(); if (!st.v[k]) st.v[k] = { heure, max: k === 'soir' ? 6 : 3, ids: l.filter((x) => !x.fait || x.fait >= de).map((x) => x.r.id), n: 0, le: t }; };
  for (const h of new Set(items.filter((x) => x.libere).map((x) => x.heurePaquet))) ouvrir(h, h, items.filter((x) => x.heurePaquet === h));
  if (rpSoir(maintenant)) ouvrir('soir', agHm(rpFinJour()), items.filter((x) => x.libere && x.r.date === D.addDays(D.today(), 1)));
  const reste = items.filter((x) => !x.fait && !x.avec).length + rpEnvoisSms().length;
  for (const v of Object.values(st.v)) {
    if (v.fini) continue;
    const l = v.ids.map((id) => AG.rdv.find((r) => r.id === id)).filter((r) => r && agActif(r) && !(r.rappelSms && r.rappelSmsAvec) && (r.rappelSms || !rpRetire(r))); // SMS groupé : une fois
    if (!l.length) { v.fini = true; continue; }
    // Remis : accusé reçu. Sans accusé un quart d'heure après le départ : la vague est annoncée sans l'attendre
    const ok = l.filter((r) => ['recu', 'main'].includes(rmEtat(r))), ko = l.filter((r) => rmEtat(r) === 'nonrecu' || (!r.rappelSms && (Number(r.rappelSmsEssais) || 0) >= (v.max || 3))), sans = l.filter((r) => rmSans(r)), muets = sans.filter((r) => t - Date.parse(r.rappelSms) > RM_PANNE_DELAI);
    if (ok.length + ko.length + sans.length !== v.n) { v.n = ok.length + ko.length + sans.length; v.le = t; }
    const tout = ok.length + ko.length + muets.length === l.length, bloque = !tout && v.n < l.length && !v.alerte && t - v.le > 5 * 60000 && !rpRetenus().length;
    if (!tout && !bloque) continue;
    if (tout) v.fini = true; else v.alerte = true;
    const err = l.map((r) => (ok.includes(r) ? '' : r.rappelSmsErreur || '')).find(Boolean);
    const noms = l.filter((r) => !ok.includes(r)).map((r) => agNomPatient(agPatient(r.patientId)));
    out.push({ titre: `SMS remis : ${ok.length}/${l.length}${ok.length === l.length ? ' ✓' : ''}`, erreur: ok.length < l.length,
      texte: (ok.length === l.length ? `Rappels de ${v.heure} remis.` : `${err ? 'Erreur : ' + err : tout && !ko.length ? 'Remise pas confirmée' : rpReliee() ? 'SMS non partis' : 'Le Tel SMS ne répond pas'}. ${noms.slice(0, 3).join(', ')}${noms.length > 3 ? ` et ${noms.length - 3} autre${noms.length > 4 ? 's' : ''}` : ''}.`) + `\nReste ${reste} SMS à envoyer.` });
  }
  localStorage.setItem(RP_VAGUES, JSON.stringify(st));
  return out;
}
async function rpSurveiller() {
  RPX.reliee = await api.mobileReliee().catch(() => false);
  await spcActualiser();
  rpReveil();
  spcRelancer();
  for (const n of [...rpVagues(), ...rmNotifs(), ...rpCtNotifs()]) { RPX.notifs.push(n); await api.notifier(n.titre, n.texte, n.erreur).catch(() => {}); }
  if (S.view === 'agenda' && AG) { const b = $('[data-rappels]'), n = rpAPrevenir(); if (b && b.classList.contains('brille') !== n > 0 && !$('.overlay:not([hidden])') && !$('.menu-tel') && !AGV.selection) { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); } }
}
const rpDelaiSms = () => (rpReliee() ? 'il part tout de suite' : 'le téléphone n’est pas relié, il partira à son retour');

// Appli SMS du téléphone du cabinet : liaison ouverte, ou contact récent
const rpAppliRepond = () => rpAppliRepond0() || !!rpAilleurs();
// Tester d'abord ; installer ou connecter seulement si l'appli ne répond pas (toujours possible, en discret, dans « Envoi »)
const rpBoutonsAppli = (discret) => `<button type="button" class="btn sm primary" data-testappli>Tester l’appli</button>${discret ? '<button type="button" class="link-btn small" data-qrsms>Installer ou connecter l’appli SMS</button>' : `<button type="button" class="btn sm" data-qrsms ${rpAppliRepond() ? 'hidden' : ''}>Installer ou connecter l’appli SMS</button>`}`;
async function rpTester() {
  const id = uid(), debut = Date.now(), depart = new Date(debut).toISOString();
  RPX.test = { id, le: debut, fait: 0 };
  await api.mobileReveil().catch(() => {});
  while (RPX.test.id === id && !RPX.test.fait && Date.now() - debut < 20000) await new Promise((r) => setTimeout(r, 250));
  const ok = RPX.test.id === id && !!RPX.test.fait;
  if (RPX.test.id === id) RPX.test.fini = true;
  return { ok, vu: !!RPX.smsApp && RPX.smsApp.vu >= depart };
}
// Le PC frappe « toc toc », le téléphone répond par le même son ; une coche confirme
async function rpTestAppli(b) {
  if (b.disabled) return;
  agToc();
  b.disabled = true; b.textContent = 'Test en cours…';
  RPX.reliee = await api.mobileReliee().catch(() => false);
  await spcActualiser();
  // Téléphone relié à l'autre PC : c'est lui qui frappe
  const la = !RPX.reliee && rpAilleurs(), { ok, vu } = (la && await spcDire(la.id, { op: 'test' })) || await rpTester();
  if (!ok && !vu) { const q = b.parentElement.querySelector('[data-qrsms]'); if (q) q.hidden = false; }
  if (ok) { b.classList.add('rp-test-ok'); b.textContent = '✓ L’appli répond'; }
  else if (vu) { b.textContent = 'L’appli répond, sans son'; toast('L’appli répond. Le son demande la version 1.6 de l’appli SMS.', 'alerte'); }
  else { b.textContent = 'Pas de réponse'; toast('Le téléphone n’a pas répondu : vérifiez qu’il est allumé et connecté, et que l’envoi automatique est activé dans l’appli.', 'err'); }
  setTimeout(() => { if (!b.isConnected) return; b.disabled = false; b.classList.remove('rp-test-ok'); b.textContent = 'Tester l’appli'; }, 6000);
}
// Téléphone des SMS relié à un autre PC du cabinet : { nom, vu, version… }, ou null
function rpAilleurs() {
  const t = pcConnus();
  for (const p of lanPeers()) {
    const x = !p.absent && t[p.id];
    if (x && x.sms && x.sms.reliee && Date.now() - x.le < 5 * 60000 && !(RPX.smsApp && Date.parse(RPX.smsApp.vu) > (x.sms.age === undefined ? Date.parse(x.sms.vu) : x.le - x.sms.age))) return { ...x.sms, nom: p.name, id: p.id };
  }
  return null;
}
const rpReliee = () => RPX.reliee || !!rpAilleurs();
// age : ancienneté du dernier contact, juste même si les horloges des deux PC diffèrent
const rpEtatPartage = () => (RPX.smsApp ? { reliee: rpAppliRepond0(), vu: RPX.smsApp.vu, age: Date.now() - Date.parse(RPX.smsApp.vu), version: RPX.smsApp.version, sims: RPX.smsApp.sims, cartes: RPX.smsApp.cartes, contacts: csComptes() } : null);
const rpAppliRepond0 = () => !!RPX.smsApp && (RPX.reliee || Date.now() - Date.parse(RPX.smsApp.vu) < 6 * 60000);

const rpTestDemande = () => (RPX.test && !RPX.test.fait && !RPX.test.fini && Date.now() - RPX.test.le < 30000 ? RPX.test.id : '');
async function ouvrirRappels(ongletInitial) {
  if (ongletInitial === 'annulations') ongletInitial = 'liste';
  if (fenReprendre('rappels', ongletInitial)) return;
  const rg = rpReglages(), c = rpCompte();
  RPX.reliee = await api.mobileReliee().catch(() => false);
  let aMdp = await api.secretHas('smtp').catch(() => false);
  Object.assign(RPT, { cat: '', raison: '' }); RPT.coches.clear(); RPT.plis.clear(); RPH.plis.clear();
  const cats = [['liste', 'À prévenir', 'sms', rpAPrevenir()], ['historique', 'Archive rappels', 'history'], ['reglages', 'Envoi', 'gear'], ['messages', 'Messages', 'crayon'], ['compte', 'Compte e-mail', 'mail']];
  const m = modal({
    title: 'Rappels de rendez-vous',
    wide: 'xl',
    nav: { cle: 'rappels', nom: () => 'Rappels', vide: () => true, lieu: (o) => ouvrirRappels(o), aller: (o) => montrer(o), rafraichir: () => { if (!$('[data-rg-cat="historique"]', el).hidden) rpRenderHisto($('#rpHisto', el)); else if (!$('[data-rg-cat="liste"]', el).hidden) renderListe(); } },
    body: `
${agMenuHTML(cats, `<section data-rg-cat="liste"><div id="rpListe"></div></section><section data-rg-cat="historique"><div id="rpHisto"></div></section>
      <section data-rg-cat="reglages"><h4 class="ag-rg-t">Envoi</h4>
        <label class="field" style="max-width:280px"><span>Rappeler</span><select id="rpDelai">${[1, 2, 3].map((d) => `<option value="${d}" ${Number(rg.delai) === d ? 'selected' : ''}>${d === 1 ? 'la veille du rendez-vous' : d + ' jours avant'}</option>`).join('')}</select></label>
        <div class="rp-canal" id="rpBlocSms"><div class="rp-canal-t">${ico('sms', 20)}<label class="check"><input type="checkbox" id="rpSms" ${rg.sms ? 'checked' : ''}> <b>SMS</b></label><span class="muted small">par le Tel SMS</span><span style="flex:1"></span><span id="rpEtatAppli"></span></div>
          <div class="row rp-canal-b">${rpBoutonsAppli(true)}<button type="button" class="btn sm" data-testsms>Envoyer un SMS de test…</button></div>
          <div class="grid2">
            <label class="field"><span>Début des envois, à 15 min près</span><input type="time" id="rpSmsHeure" title="L’heure change chaque jour, jusqu’à un quart d’heure avant ou après. Aujourd’hui : ${agHm(rpDebut())}." value="${esc(rg.smsHeure)}" step="900"></label>
            <label class="field"><span>SMS par 30 minutes et par SIM</span><input type="number" id="rpSmsLimite" min="1" max="${RP_LIMITE}" value="${rpMaxSim()}" title="Un SMS part dès qu’une place se libère. Android bloque au-delà de ${RP_LIMITE} par SIM. ${RP_RESERVE} places en tout restent libres pour les SMS demandés à la main, qui partent tout de suite. Avec deux SIM, chaque patient reçoit toujours ses SMS du même numéro."></label>
            <label class="field"><span>Non partis pour le lendemain : au plus tard à</span><input type="time" id="rpSmsSoir" title="L’envoi commence dans la demi-heure qui précède.${rg.smsSoir ? ` Aujourd’hui : ${agHm(rpFinJour())}.` : ''}" value="${esc(rg.smsSoir)}" step="900"></label>
          </div></div>
        <div class="rp-canal" id="rpBlocMail"><div class="rp-canal-t">${ico('mail', 20)}<label class="check"><input type="checkbox" id="rpMail" ${rg.mail ? 'checked' : ''}> <b>E-mail</b></label><span class="muted small">par un PC du cabinet</span></div>
          <div class="grid2"><label class="field"><span>Heure d’envoi</span><input type="time" id="rpHeure" value="${esc(rg.heure)}" step="900"></label>
            <div class="field"><span>Compte d’envoi</span><button type="button" class="btn" data-compte>${c.host && c.from ? esc(c.from) : 'À régler…'}</button></div></div></div>
      </section><section data-rg-cat="messages"><div class="ms-titre"><h4 class="ag-rg-t">Messages</h4><button type="button" class="btn sm" data-motscles aria-expanded="false" title="Valeurs et formats. Dans un message, tapez { pour les proposer">{Mots clés}</button></div>
        <div id="rpMotsCles" hidden>
        <table class="list rp-codes"><thead><tr><th>Mot clé</th><th></th><th>Valeur</th><th>Exemple</th></tr></thead><tbody>${RP_CODES.map(([k, l, champ]) => `<tr><td>${rpCode(k)}</td><td>${esc(l)}</td><td>${champ ? `<input type="${k === 'tel' ? 'tel' : 'text'}" id="${champ}" value="${esc(rg[k])}" aria-label="${esc(l)}">` : RP_FORMATS[k] ? `<select data-fmt="${k}" aria-label="${esc(l)}">${RP_FORMATS[k].map(([v, t]) => `<option value="${v}" ${(rg.formats || {})[k] === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : '<span class="muted">fiche du patient</span>'}</td><td class="muted" data-ex="${k}"></td></tr>`).join('')}</tbody></table>
        </div>
        <div id="rpMsgs"></div>
      </section><section data-rg-cat="compte"><h4 class="ag-rg-t">Compte d’envoi des e-mails </h4>
        <label class="check"><input type="checkbox" id="rpActif" ${c.actif ? 'checked' : ''}> <span>Envoyer les e-mails depuis cet ordinateur${mpcAutre() ? ` <span class="muted small">(actuellement : ${esc(mpcAutre().name)})</span>` : ''}</span></label>
        <div class="grid3" style="margin-top:8px">
          <label class="field"><span>Hébergeur</span><select id="rpFourn"><option value="gmail">Gmail</option>${Object.entries(RP_SERVICES).map(([k, s]) => `<option value="${k}" ${c.service === k ? 'selected' : ''}>${s.nom}</option>`).join('')}<option value="" ${!c.service && c.host && c.host !== RP_GMAIL ? 'selected' : ''}>Autre</option></select></label>
          <div class="field" data-etape><span>&nbsp;</span><button class="btn sm" type="button" data-lien></button></div>
          <div class="field" data-etape><span>&nbsp;</span><button class="btn sm" type="button" data-lien></button></div>
          <label class="field" data-autre><span>Serveur SMTP</span><input type="text" id="rpHost" value="${esc(c.host)}" placeholder="ssl0.ovh.net…"></label>
          <label class="field" data-autre><span>Port</span><input type="number" id="rpPort" value="${esc(String(c.port))}"></label>
          <label class="check" style="align-self:end" data-autre><input type="checkbox" id="rpSsl" ${c.ssl ? 'checked' : ''}> <span>Connexion chiffrée (STARTTLS)</span></label>
          <label class="field"><span>Adresse d’expédition</span><input type="email" id="rpFrom" value="${esc(c.from)}" placeholder="…@gmail.com"></label>
          <label class="field" data-util><span>Identifiant</span><input type="text" id="rpUser" value="${esc(c.user)}" autocomplete="off"></label>
          <label class="field"><span id="rpPassT">Mot de passe</span><input type="password" id="rpPass" placeholder="${aMdp ? '•••••• (enregistré)' : ''}" autocomplete="new-password"></label>
          <label class="field"><span>Nom affiché</span><input type="text" id="rpFromNom" value="${esc(c.fromNom)}" placeholder="${esc(rg.cabinet)}"></label>
          <div class="field"><span>&nbsp;</span><button class="btn sm" data-test type="button">Envoyer un e-mail de test…</button></div>
        </div>
        <label class="check" style="margin-top:10px"><input type="checkbox" id="rpNoReply" ${c.noreply ? 'checked' : ''}> <span>Adresse non lue : ajouter « merci de ne pas répondre » <span class="muted small">(avec le téléphone du cabinet)</span></span></label>
        <p class="hint"><span id="rpAideCompte"></span> <span id="rpAideMdp"></span></p>
      </section>`, 'Rappels')}`,
    footer: '<span style="flex:1"></span><button class="btn" data-c>Fermer</button><button class="btn primary" data-ok hidden>Enregistrer</button>',
  });
  m.el.addEventListener('click', (e) => { if (e.target.closest('[data-mailici]')) mpcPrendre().then((ok) => { if (ok && el.isConnected) { $('#rpActif', el).checked = actif0 = true; renderListe(); } }); if (e.target.closest('[data-qrsms]')) rpQrAppliSms(); if (e.target.closest('[data-testappli]')) rpTestAppli(e.target.closest('[data-testappli]')); if (e.target.closest('[data-testsms]')) rpTestSms(); });
  const el = m.el;
  rpSimsTitre(el);
  // Réglages touchés : fermer sans enregistrer le signale
  for (const t of ['input', 'change']) el.addEventListener(t, (e) => { if (e.isTrusted && e.target.closest('[data-rg-cat="reglages"], [data-rg-cat="messages"], [data-rg-cat="compte"]')) m.fen.saisie = true; });
  const msgs = msMonter($('#rpMsgs', el), enCours);
  const montrer = agMenuLier(el, 'reglages', (o) => {
    $('[data-ok]', el).hidden = !['reglages', 'messages', 'compte'].includes(o);
    if (o === 'liste') renderListe();
    if (o === 'reglages') dessinerCodes();
    if (o === 'messages') { dessinerCodes(); msgs.apercus(); }
    if (o === 'historique') rpRenderHisto($('#rpHisto', el));
  });
  const onglet = (o) => montrer(o);
  // Mots {…} : exemple avec le prochain rendez-vous, et insertion dans le message en cours
  function exempleRdv() { return AG.rdv.find((r) => r.type !== 'perso' && agActif(r) && r.date > D.today() && agPatient(r.patientId)); }
  // Réglages en cours de saisie, pas encore enregistrés
  function enCours() { return { ...rpReglages(), cabinet: $('#rpCab', el).value.trim(), tel: $('#rpTel', el).value.trim(), adresse: $('#rpAdr', el).value.trim(), formats: Object.fromEntries($$('[data-fmt]', el).map((s) => [s.dataset.fmt, s.value])) }; }
  function dessinerCodes() {
    const x = exempleRdv() || { patientId: '', praticienId: (agPraticiens()[0] || {}).id || '', date: D.addDays(D.today(), 1), heure: '10:15' }, rg1 = enCours();
    $$('[data-ex]', el).forEach((td) => { td.textContent = rpTexte(`{${td.dataset.ex}}`, x, rg1) || '—'; });
    $('#rpEtatAppli', el).innerHTML = RPX.smsApp || rpAilleurs() ? `<span class="rp-h-et ${rpAppliRepond() ? 'envoye' : 'non'}">${rpAppliRepond() ? 'connectée' + (rpSims() > 1 ? `, ${rpSims()} SIM` : '') : 'ne répond pas'}</span>` : '';
  }
  ['#rpCab', '#rpTel', '#rpAdr'].forEach((s) => $(s, el).addEventListener('input', () => { dessinerCodes(); msgs.apercus(); }));
  $$('[data-fmt]', el).forEach((s) => s.addEventListener('change', () => { dessinerCodes(); msgs.apercus(); }));
  $('[data-motscles]', el).onclick = (e) => { const b = e.currentTarget, o = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', o); b.classList.toggle('primary', o); $('#rpMotsCles', el).hidden = !o; };
  $('[data-compte]', el).onclick = () => montrer('compte');
  // Liste, nombres du menu et écran en dessous (cloche de l'agenda, accueil)
  const renderListe = () => rpRenderPrevenir($('#rpListe', el), majNombres);
  function majNombres() {
    const nb = $('[data-rgnb="liste"]', el); if (nb) nb.textContent = rpAPrevenir() || '';
  }
  // Un message part, une case « Prévenu » est cochée ailleurs : listes et nombres suivent aussitôt
  const suivre = () => {
    if (!el.isConnected) { RPX.suivre.delete(suivre); return; }
    majNombres();
    if (!$('[data-rg-cat="liste"]', el).hidden && RPT.signe !== rpSigne()) renderListe();
  };
  RPX.suivre.add(suivre);
  const lireCompte = () => {
    const fourn = $('#rpFourn', el).value, gmail = fourn === 'gmail', sv = RP_SERVICES[fourn], from = $('#rpFrom', el).value.trim(), fixe = { actif: $('#rpActif', el).checked, from, fromNom: $('#rpFromNom', el).value.trim(), noreply: $('#rpNoReply', el).checked, service: sv ? fourn : '' };
    if (sv) return { ...fixe, host: from ? sv.host : '', port: 443, ssl: true, user: fourn === 'mailjet' ? $('#rpUser', el).value.trim() : '' };
    return gmail ? { ...fixe, host: from ? RP_GMAIL : '', port: 587, ssl: true, user: from } : { ...fixe, host: $('#rpHost', el).value.trim(), port: Number($('#rpPort', el).value) || 587, ssl: $('#rpSsl', el).checked, user: $('#rpUser', el).value.trim() };
  };
  const fournDe = (x) => x.service || (!x.host || x.host === RP_GMAIL ? 'gmail' : '');
  let fournEnr = fournDe(c);
  const majFourn = () => {
    const k = $('#rpFourn', el).value, g = k === 'gmail', sv = RP_SERVICES[k], etapes = g ? RP_GMAIL_ETAPES : sv ? sv.etapes : [];
    $$('[data-autre]', el).forEach((x) => { x.hidden = !!(g || sv); });
    $$('[data-etape]', el).forEach((x, i) => { x.hidden = !etapes.length; const b = $('button', x), [t, lien] = etapes[i] || ['', '']; b.textContent = t ? `${i + 1}. ${t}` : ''; b.dataset.lien = lien; });
    const u = $('[data-util]', el); u.hidden = g || (!!sv && k !== 'mailjet'); $('span', u).textContent = sv ? 'Clé API' : 'Identifiant';
    $('#rpPassT', el).textContent = g ? 'Mot de passe d’application' : k === 'mailjet' ? 'Clé secrète' : sv ? 'Clé API' : 'Mot de passe';
    $('#rpPass', el).placeholder = aMdp && k === fournEnr ? '•••••• (enregistré)' : '';
    $('#rpAideCompte', el).textContent = g ? 'Gmail : le mot de passe d’application (16 lettres) demande d’activer d’abord la validation en deux étapes.' : sv ? sv.aide : 'Port 587 avec STARTTLS.';
    $('#rpAideMdp', el).textContent = `${sv ? 'La clé est chiffrée' : 'Le mot de passe est chiffré'} par Windows, et recopié${sv ? 'e' : ''} sur les PC associés.`;
    if (!g && !sv && [RP_GMAIL, ...Object.values(RP_SERVICES).map((x) => x.host)].includes($('#rpHost', el).value)) { $('#rpHost', el).value = ''; $('#rpPort', el).value = 587; }
  };
  $('#rpFourn', el).onchange = () => { $('#rpUser', el).value = $('#rpFourn', el).value === fournEnr ? rpCompte().user : ''; $('#rpPass', el).value = ''; majFourn(); }; majFourn();
  $$('[data-lien]', el).forEach((b) => b.onclick = () => api.openUrl(b.dataset.lien));
  let actif0 = c.actif;
  // false : clé ou mot de passe manquant. Celui d'un autre hébergeur n'est jamais envoyé au nouveau
  const enregistrer = async () => {
    { const n = lireCompte(), k = $('#rpFourn', el).value; if (n.host && k !== fournEnr && (n.service || n.user) && !$('#rpPass', el).value.trim()) { montrer('compte'); $('#rpPass', el).focus(); toast(`${$('#rpPassT', el).textContent} à saisir.`, 'err'); return false; } }
    S.data.settings.rappels = { ...rpReglages(), mail: $('#rpMail', el).checked, sms: $('#rpSms', el).checked, delai: Number($('#rpDelai', el).value), heure: $('#rpHeure', el).value || '10:00',
      smsHeure: $('#rpSmsHeure', el).value || '10:00', smsSoir: $('#rpSmsSoir', el).value, smsLimite: Math.min(RP_LIMITE, Math.max(1, Math.round(Number($('#rpSmsLimite', el).value)) || 25)),
      cabinet: $('#rpCab', el).value.trim(), tel: $('#rpTel', el).value.trim(), adresse: $('#rpAdr', el).value.trim(), formats: enCours().formats, ...msgs.lire() };
    const c0 = rpCompte(), n = lireCompte();
    const mdp0 = $('#rpPass', el).value, mdp = $('#rpFourn', el).value ? mdp0.replace(/\s/g, '') : mdp0; // Google l'affiche en 4 groupes
    if (mdp) { await api.secretSet('smtp', mdp); aMdp = true; $('#rpPass', el).value = ''; }
    fournEnr = n.host ? fournDe(n) : fournEnr;
    majFourn();
    // Compte modifié : le plus récent est recopié sur les autres PC. Case touchée : elle se décoche ailleurs
    const change = mdp || ['service', 'host', 'port', 'ssl', 'user', 'from', 'fromNom', 'noreply'].some((k) => String(n[k]) !== String(c0[k]));
    S.data.settings.rappelsMail = { ...n, actif: c0.actif, ...(change ? { maj: agNow() } : c0.maj ? { maj: c0.maj } : {}) };
    if (n.actif !== actif0) { if (mpcMoi()) mpcPoser(mpcIci(n.actif)); else S.data.settings.rappelsMail.actif = n.actif; actif0 = n.actif; }
    await persist();
  };
  $('[data-test]', el).onclick = async () => {
    const to = await rpDemander('E-mail de test', 'Envoyer un rappel d’exemple à', lireCompte().from);
    if (!to) return;
    if (await enregistrer() === false) return;
    const exemple = { date: D.addDays(D.today(), 1), heure: '10:30', praticienId: (agPraticiens()[0] || {}).id || '', patientId: '' };
    const rg1 = rpReglages();
    const res = await rpEnvoyerMail(to, '[Test] ' + rpTexte(rg1.sujet, exemple), rpTexte(rg1.modeleMail, exemple), { ici: true }).catch((e) => ({ ok: false, error: e.message }));
    if (res && res.ok) toast('E-mail de test envoyé.', 'ok'); else toast('Échec : ' + ((res && res.error) || 'erreur inconnue'), 'err');
  };
  $('[data-c]', el).onclick = () => m.close();
  $('[data-ok]', el).onclick = async () => { if (await enregistrer() === false) return; m.fen.sale = m.fen.saisie = false; toast('Réglages des rappels enregistrés.', 'ok'); onglet('liste'); };
  onglet(cats.some((x) => x[0] === ongletInitial) ? ongletInitial : 'liste');
}

// ---------------- Téléphone du cabinet : SMS ----------------
function rappelsMobile(d) {
  const rg = rpReglages();
  if (d.action === 'rappelsSms') {
    const avant = RPX.smsApp ? Date.parse(RPX.smsApp.vu) : Date.now();
    if (d.client === 'android') telNoterSms(d);
    if (d.client === 'android') { localStorage.setItem(RP_PC, String(Date.now())); rpNoterSims(d.sims); rpNoterCartes(d.cartes); csNoter(d.contacts); }
    if (d.client === 'android' && (!RPX.smsApp || Date.now() - Date.parse(RPX.smsApp.vu) > 10 * 60000 || rpAilleurs())) setTimeout(planSync, 0); // l'autre PC sait que le téléphone est ici
    const pcAdresses = [...new Set([...String(d.pcAdresses || '').split(','), ...pcHotes()])].filter(Boolean).join(',');
    if (d.client === 'android') RPX.smsApp = { vu: agNow(), telephone: d.telephone || '', version: String(d.version || ''), sims: rpSims(), cartes: rpCartes() };
    const demandes = rpEnvoisSms();
    if (!rg.sms && !demandes.length) return { actif: false, liste: [], nettoyage: d.client === 'android' ? nsPourAppli() : null, test: d.client === 'android' ? rpTestDemande() : '', adresses: pcAdresses };
    const pk = rg.sms ? rpPaquetsSms() : { items: [], aEnvoyer: [], prochain: '', nbPaquets: 0 };
    // Limite glissante : ce qui dépasse n'est pas encore libéré ; les SMS demandés à la main passent devant
    // Téléphone sans liaison directe : il ne passe que toutes les 5 minutes, il prend ce qui serait parti entre-temps (10 rappels au plus)
    const t = Date.now(), tard = RPX.reliee || !RP_PAS ? t : t + Math.min(9, Math.max(0, Math.floor((t - avant) / RP_PAS) - 1)) * RP_PAS;
    const plan = rpPlanSms(t, pk.aEnvoyer), tot = [...plan].filter(([id, h]) => h > tard || h > t && Date.parse((rpObjet(id) || {}).smsApres || '') > t).map((x) => x[1]), suite = tot.length ? rpHeureDe(Math.min(...tot)) : '';
    for (const x of pk.items) if (!x.fait && !x.avec) RPX.contenus.set(x.r.id, rpContenu(rpGroupeDe(x)));
    const regler = (x) => { const h = plan.get(x.id), o = rpObjet(x.id) || {}; return { ...x, cle: x.cle || [x.id, Number(o.rappelTour) || 0, x.date + x.heure].join('|'), texte: rpSmsPropre(x.texte), ...(plan.sims.get(x.id) ? { sim: plan.sims.get(x.id) } : {}), force: !!o.smsForce && !x.fait, ...(d.client === 'android' && (h > tard || h > t && Date.parse(o.smsApres || '') > t) ? { libere: false, heurePaquet: rpHeureDe(h) } : {}) }; };
    return { actif: true, nettoyage: d.client === 'android' ? nsPourAppli() : null, test: d.client === 'android' ? rpTestDemande() : '', prochain: [d.client === 'android' ? suite : '', pk.prochain].filter(Boolean).sort()[0] || '', nbPaquets: pk.nbPaquets, aEnvoyer: d.client === 'android' ? plan.size - tot.length : plan.size, compteur: rpCompteur(), limite: rpMax(), adresses: pcAdresses, ...(d.client === 'android' ? {} : { remises: rmPourMobile() }),
      liste: demandes.concat(pk.items.filter((x) => !x.avec).map((x) => ({ id: x.r.id, cle: rpCleSms(x), date: x.r.date, jour: D.dayShort(x.r.date), heure: x.r.heure, patient: [...new Set(rpGroupeDe(x).map((y) => agNomPatient(y.p)))].join(', '), tel: x.contact, kine: [...new Set(rpGroupeDe(x).map((y) => nomCourt(P.get(y.r.praticienId))))].join(', '), texte: rpTexteSms(x, rg), fait: x.fait || '', paquet: x.paquet, heurePaquet: x.heurePaquet, libere: x.libere }))).map(regler).sort((a, b) => b.force - a.force) };
  }
  if (d.action === 'nomsNumeros') return csNoms(d.tels);
  if (d.action === 'rappelsHistorique') return { jours: RP_HJ, liste: rpHistoSms(RP_HJ) };
  // Envoi depuis un autre téléphone (navigateur) : ne compte pas dans la limite de celui du cabinet
  if (d.action === 'rappelSmsFait') {
    const r = rpObjet(d.id), ref = String(d.ref || '').slice(0, 60);
    if (!r || (r.date && !agActif(r) && !d.deja)) return { ok: true, n: 0 }; // annulé entre-temps
    // Tous les rendez-vous de ce SMS
    const x = r.type === 'sms' || r.rappelSms ? null : rpPaquetsSms().items.find((y) => y.r.id === r.id && !y.fait), l = x ? rpGroupeDe(x) : [], g = l.length > 1 ? { groupe: true, texte: rpTexteGroupe(l.map((y) => y.r)) } : {}, ids = [d.id, ...l.map((y) => y.r.id).filter((id) => id !== d.id)];
    // Déjà parti, noté par un PC tombé en panne avant d'avoir prévenu celui-ci : marqué à son heure, pas renvoyé
    if (d.deja) {
      const t = Number(d.deja);
      if (r.rappelSms || !(t > Date.now() - 8 * 86400000 && t < Date.now() + 60000)) return { ok: true, n: 0 };
      for (const o of ids.map(rpObjet)) if (!o.rappelSmsEtat) { o.rappelSmsEtat = 'envoye'; o.rappelSmsEtatLe = agNow(); }
      return rpMarquer(ids, 'sms', true, { ...g, le: new Date(t).toISOString() }).then(() => ({ ok: true, n: 0 }));
    }
    if (ref && r.rappelSms && r.rappelSmsRef === ref) return { ok: true, n: 1 };
    if (r.type !== 'sms' && !r.rappelSms && RPX.contenus.has(d.id) && RPX.contenus.get(d.id) !== rpContenu(l.length ? l : [{ r }])) return { ok: true, n: 0 }; // contenu changé depuis : le téléphone redemande la liste
    return rpMarquer(ids, 'sms', d.client === 'android', { ...g, ref, sim: Number(d.sim) || 0 }).then((n) => ({ ok: true, n }));
  }
  if (d.action === 'rappelNettoyage') return nsRetour(d);
  if (d.action === 'rappelsTest') { if (RPX.test && RPX.test.id === d.id) RPX.test.fait = Date.now(); return { ok: true }; }
  if (d.action === 'rappelsAlerte') {
    // Android attend une confirmation sur le téléphone du cabinet
    if (Date.now() - RPX.alerte > 60000) {
      RPX.alerte = Date.now();
      api.notifier('Action requise sur le Tel SMS', 'Un SMS attend une confirmation d’Android : touchez « Envoyer » ou « Autoriser » sur le téléphone.', true).catch(() => {});
      toast('Action requise sur le Tel SMS : un SMS attend une confirmation.', 'alerte');
    }
    return { ok: true };
  }
  if (d.action === 'listeForcer') return rpForcer((d.ids || []).map(String)).then(() => ({ ok: true }));
  if (d.action === 'rappelSmsStatut') {
    // Suivi de l'appli Android : « envoye » (accepté par le réseau), « recu » (accusé de réception), « nonrecu »
    const tous = rpMemeSms(d.id, d.cle); // sans les rendez-vous déplacés depuis : ce SMS ne dit rien du nouvel horaire
    if (!tous) { rmNoterTard(d); return { ok: false }; }
    const l = tous.filter((r) => r.rappelSmsEtat !== 'recu'); // remis une fois pour toutes
    if (!l.length) return { ok: true };
    const etat = ['envoye', 'recu', 'nonrecu'].includes(d.statut) ? d.statut : 'envoye', change = l.find((r) => r.rappelSmsEtat !== etat);
    if (Number(d.sim)) for (const r of l) r.rappelSmsSim = Number(d.sim); // partie par l'autre SIM si la première a échoué
    if (change) rpNoterRemise(change, etat);
    for (const r of l) {
      r.rappelSmsEtat = etat;
      r.rappelSmsEtatLe = agNow();
      if (etat === 'nonrecu') r.rappelSmsErreur = String(d.erreur || 'non reçu').slice(0, 120); else delete r.rappelSmsErreur;
      r.maj = agNow();
    }
    return agEnregistrer().then(() => ({ ok: true }));
  }
  if (d.action === 'rappelDeplacement') {
    const r = AG.rdv.find((x) => x.id === d.id), de = Array.isArray(d.ancien) ? d.ancien.map((x, i) => (i < 3 ? String(x) : Number(x) || 0)) : null;
    if (!r || !agPatient(r.patientId) || !de || !/^\d{4}-\d{2}-\d{2}$/.test(de[0]) || !/^\d{2}:\d{2}$/.test(de[1])) throw new Error('Rendez-vous introuvable.');
    return depEnvoyer(r, de, aiCanaux(agPatient(r.patientId)).includes(d.canal) ? d.canal : '', telQui(d)).then((c) => rpReponse({ ok: !!c, canal: c }, AG.envois.filter((e) => e.rdvId === r.id && e.genre === 'deplacement' && e.type === 'sms' && !e.rappelSms).map((e) => e.id)));
  }
  if (d.action === 'listeTexte') {
    const p = agPatient(d.patientId);
    if (!p) throw new Error('Patient introuvable.');
    const o = { prat: d.prat !== false, mat: !!d.mat };
    return { sms: rpTexteListe(p, o, 'sms'), mail: rpTexteListe(p, o, 'mail'), sujet: rpSujetListe(), tel: rpMobile(p), tels: [p.tel, p.tel2].map(rpMobileNum).filter(Boolean), libre: rpTexteLibre(p), email: rpMailOk(p.email) ? p.email.trim() : '', nb: rpListeRdv(p).length,
      cabinetSms: true, cabinetMail: !!(rpCompte().host && rpCompte().from) };
  }
  if (d.action === 'listeEnvoyer') {
    const p = agPatient(d.patientId);
    if (!p) throw new Error('Patient introuvable.');
    return rpEnvoyerListe(p, d.canal, String(d.texte || ''), d.telephone ? 'Téléphone ' + d.telephone : 'Téléphone', d.tel, null, null, { telephone: true }).then((r) => rpReponse(r, r.id ? [r.id] : []));
  }
  if (d.action === 'rappelSmsEchec') {
    // L'appli Android n'a pas pu envoyer : le rendez-vous repasse « à envoyer » (3 essais au plus)
    const l = rpMemeSms(d.id);
    if (!l) return { ok: false };
    for (const r of l) {
      delete r.rappelSms; delete r.rappelSmsNb; delete r.rappelSmsRef; delete r.rappelSmsSim; delete r.rappelSmsAvec;
      r.rappelSmsEssais = (Number(r.rappelSmsEssais) || 0) + 1;
      r.rappelSmsErreur = String(d.erreur || 'échec').slice(0, 120);
      if (/limite/i.test(r.rappelSmsErreur)) { delete r.smsForce; r.rappelSmsEssais--; r.smsApres = new Date(Date.now() + 10 * 60000).toISOString(); } // refusé par Android : nouvel essai dix minutes plus tard
      r.maj = agNow();
    }
    return agEnregistrer().then(() => ({ ok: true, essais: l[0].rappelSmsEssais }));
  }
  return null;
}

// Partis, sans accusé : gardés dans « En attente » sur le téléphone
const rmPourMobile = () => rmListe().map((x) => { const p = agPatient(x.patientId); return { id: x.id, patient: p ? agNomPatient(p) : x.patientNom || '', detail: x.date ? `${capitaliser(D.dayShort(x.date))} à ${x.heure}` : rpRaisonEnvoi(x), etat: rmTexte(x), inconnue: rmEtat(x) === 'inconnue' }; });

// Réponse au téléphone qui a demandé l'envoi : rien à choisir ; l'heure de départ si le SMS attend une place
function rpReponse(r, ids) {
  ids.forEach((id) => RPX.limiteVue.add(id));
  const d = rpDepasse(ids);
  return d && r.message ? { ...r, message: `SMS confié au Tel SMS : départ à ${d.heure}.` } : r;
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

// ---------------- Archive rappels : prévenus (SMS, e-mail, téléphone, en personne), non envoyés, échecs, non prévenus ----------------
// x.moyens : filtres où la ligne apparaît ('sms', 'mail', 'tel', 'pers', 'corb', 'echec', 'non')
// Une ligne par rappel de rendez-vous et par message envoyé à la main : { tri, r?, p, nom, genre 'non'|'envoye'|'echec'|'cours', etat, detail }
function rpHistorique(jours) {
  const rg = rpReglages(), actifs = rg.mail || rg.sms, auj = D.today(), debut = D.addDays(auj, -jours), delai = Math.max(1, Number(rg.delai) || 1), out = [];
  const le = (s0) => { const s = agLocal(s0); return `${D.fr(s.slice(0, 10)).slice(0, 5)} à ${s.slice(11, 16)}`; };
  const attente = new Set(rpNonAvertis().map((x) => x.r.id)); // encore dans « À prévenir »
  for (let d = debut; d <= D.addDays(auj, delai); d = D.addDays(d, 1)) for (const r of agRdvDuJour(d)) {
    if (r.type === 'perso' || !agActif(r)) continue;
    const p = agPatient(r.patientId);
    if (!p) continue;
    const x = { tri: r.date + 'T' + r.heure, r, p, nom: agNomPatient(p) };
    const q = r.date + r.heure, sans = r.rappelSans || {}, traite = rpTraite(r), retire = r.rappelRetire === q || rpEfface(r);
    if (traite) out.push({ ...x, cle: 'traite', genre: 'traite', moyens: [r.rappelTraiteMoyen === 'pers' ? 'pers' : 'tel'], etat: 'Traité', detail: 'prévenu' + (r.rappelTraiteMoyen ? ' ' + hiMoyen(r.rappelTraiteMoyen) : '') + (r.rappelTraitePar ? ' par ' + r.rappelTraitePar : '') });
    else if (retire) out.push({ ...x, cle: 'retire', genre: 'efface', etat: 'Non envoyé', detail: 'rappel retiré à la main' });
    else for (const k of ['sms', 'mail']) if (sans[k] === q) out.push({ ...x, cle: 'sans-' + k, genre: 'efface', etat: (k === 'sms' ? 'SMS' : 'E-mail') + ' non envoyé', detail: 'rappel retiré à la main' });
    if (r.rappelSms && rmRappel(r)) { /* archivé à la remise seulement */ } else if (r.rappelSms) {
      const nr = r.rappelSmsEtat === 'nonrecu';
      out.push({ ...x, cle: 'sms', genre: nr ? 'echec' : 'envoye', etat: 'SMS ' + rmLib(r), detail: (nr && r.rappelSmsErreur ? r.rappelSmsErreur + ', ' : '') + 'envoyé le ' + le(r.rappelSms) });
    } else if (r.rappelSmsErreur) out.push({ ...x, cle: 'sms', genre: 'echec', etat: 'SMS en échec', detail: r.rappelSmsErreur });
    if (r.rappelMail) out.push({ ...x, cle: 'mail', genre: 'envoye', etat: 'E-mail envoyé', detail: 'le ' + le(r.rappelMail) });
    // Non prévenu : ni rappel automatique ni rappel envoyé à la main
    if (traite || retire || attente.has(r.id) || p.sansRappel || icSansRappel(r) || r.rappelMail || (r.rappelSms && r.rappelSmsEtat !== 'nonrecu') || rpEnvoiManuel(r, 'sms') || rpEnvoiManuel(r, 'mail')) continue;
    const cree = (r.creeLe || '').slice(0, 10);
    if (cree >= D.addDays(r.date, -delai) && (cree <= r.date || r.importe)) continue; // pris la veille ou le jour même : prévenu de vive voix
    const raison = !rpMobile(p) && !rpMailOk(p.email) ? 'ni portable ni e-mail' : !actifs ? 'rappels non activés' : r.date >= auj ? rpNonAverti(r) : 'aucun rappel envoyé';
    if (raison) out.push({ ...x, cle: 'non', genre: 'non', etat: 'Non prévenu', detail: raison });
  }
  const voix = (g) => [...new Set(g.rdvs.flatMap(aiVoix))];
  for (const e of AG.envois) {
    if ((e.le || '').slice(0, 10) < debut) continue;
    const p = agPatient(e.patientId), fait = e.type === 'mail' ? e.rappelMail : e.rappelSms, echec = e.erreur || e.rappelSmsEtat === 'nonrecu' || (!fait && (Number(e.rappelSmsEssais) || 0) >= 3), canal = e.type === 'mail' ? 'E-mail' : 'SMS';
    if ((!echec && !fait && !e.sans) || rmEnvoi(e)) continue; // encore dans « À prévenir »
    out.push({ tri: agLocal(e.le).slice(0, 16), envoi: e, p, nom: p ? agNomPatient(p) : e.patientNom || '', ...(e.traite ? { moyens: [e.traiteMoyen === 'pers' ? 'pers' : 'tel'] } : {}), genre: e.sans ? (e.traite ? 'traite' : 'efface') : echec ? 'echec' : 'envoye', etat: e.sans ? (e.traite ? 'Traité' : canal + ' non envoyé') : canal + (echec ? ' en échec' : e.type === 'sms' && fait ? ' ' + rmLib(e) : fait ? ' envoyé' : ' en attente d’envoi'),
      detail: [e.annulation ? (e.maintien ? `${e.nb} rendez-vous finalement maintenu${e.nb > 1 ? 's' : ''}` : `annulation de ${e.nb} rendez-vous`) : e.rdvQuand ? `rappel du ${D.fr(e.rdvQuand.slice(0, 10)).slice(0, 5)} à ${e.rdvQuand.slice(10)}` : e.rdvs ? `liste de ${e.nbRdv || e.rdvs.length} rendez-vous` : e.test ? 'test' : 'message envoyé à la main', e.par ? 'par ' + agQui(e.par) : '', echec ? e.erreur || e.rappelSmsErreur || '' : ''].filter(Boolean).join(', ') });
  }
  // Soins annulés (absence imprévue) : patients qui restent à appeler, ou prévenus par téléphone
  for (const o of aiOperations()) if (o.le.slice(0, 10) >= debut) for (const g of o.patients) if (g.etat.sans || g.etat.main)
    out.push({ tri: agLocal(o.le).slice(0, 16), op: o.op, annules: g.rdvs, p: g.p, nom: agNomPatient(g.p), ...(g.etat.main ? { moyens: voix(g) } : {}), genre: g.etat.main ? 'traite' : 'efface', etat: g.etat.texte, detail: `annulation de ${g.rdvs.length} rendez-vous (${agNomPrat(o.prat)})` });
  // Rendez-vous rétabli : patient prévenu à la main que c'est maintenu, ou laissé sans nouvelle
  for (const r of AG.rdv) { const m = r.maintenu, p = m && m.fait && agLocal(m.faitLe).slice(0, 10) >= debut && agPatient(r.patientId); if (p) out.push({ tri: agLocal(m.faitLe).slice(0, 16), r, p, nom: agNomPatient(p), cle: 'maintien', maintien: true, genre: m.fait === 'sans' ? 'efface' : 'traite', ...(m.fait === 'sans' ? {} : { moyens: [m.fait] }), etat: m.fait === 'sans' ? 'Non prévenu (choix du cabinet)' : 'Prévenu ' + hiMoyen(m.fait), detail: `rendez-vous maintenu, ${D.dayShort(r.date)} ${r.heure}${m.par ? ', par ' + agQui(m.par) : ''}` }); }
  for (const x of out) if (!x.moyens) x.moyens = [{ efface: 'corb', echec: 'echec', non: 'non' }[x.genre] || (x.envoi ? x.envoi.type : x.cle)];
  return out.filter((x) => !rpPurge(x)).sort((a, b) => b.tri.localeCompare(a.tri));
}
// Ligne effacée de l'historique : seul l'affichage change (rendez-vous, compteur et suivi des SMS restent)
const rpPurge = (x) => (x.envoi ? !!x.envoi.histoPurge : x.annules ? x.annules.every((r) => (r.histoPurge || {}).annul === r.annulationId) : (x.r.histoPurge || {})[x.cle] === x.r.date + x.r.heure);
async function rpPurger(l) {
  const now = agNow();
  for (const x of l) {
    if (x.envoi) { x.envoi.histoPurge = true; x.envoi.maj = now; continue; }
    for (const r of x.annules || [x.r]) { r.histoPurge = { ...(r.histoPurge || {}), ...(x.annules ? { annul: r.annulationId } : { [x.cle]: r.date + r.heure }) }; r.maj = now; }
  }
  await agEnregistrer();
}
// SMS partis ou en échec, du plus récent au plus ancien, à l'heure de l'envoi (appli mobile)
const RP_HJ = 7;
function rpHistoSms(jours) {
  const debut = D.addDays(D.today(), -jours);
  return rpHistorique(jours).filter((x) => /^SMS/.test(x.etat) && (x.r || x.envoi) && (x.genre === 'envoye' || x.genre === 'echec')).map((x) => {
    const o = x.r || x.envoi, l = agLocal(o.rappelSms || (x.r ? o.maj : o.le) || '');
    return { ...(Number(o.rappelSmsSim) ? { sim: Number(o.rappelSmsSim) } : {}), date: l.slice(0, 10), jour: l ? capitaliser(D.dayShort(l.slice(0, 10))) : '', heure: l.slice(11, 16), patient: x.nom, echec: x.genre === 'echec', etat: x.etat.replace(/^SMS (en )?/, ''),
      detail: x.r ? `Rendez-vous ${D.dayShort(o.date)} ${o.heure} · ${nomCourt(P.get(o.praticienId))}${x.genre === 'echec' && o.rappelSmsErreur ? ' · ' + o.rappelSmsErreur : ''}` : capitaliser(x.detail) };
  }).filter((x) => x.date >= debut).sort((a, b) => (b.date + b.heure).localeCompare(a.date + a.heure)).slice(0, 400);
}
const RPH = { genre: 'tous', jours: 7, q: '', coches: new Set(), plis: new Map() };
const RPH_FILTRES = [['tous', 'Tout', ''], ['sms', 'SMS', 'sms'], ['mail', 'E-mail', 'mail'], ['tel', 'Téléphone', 'tel'], ['pers', 'En personne', 'pers'], ['corb', 'Non envoyés', 'corb'], ['echec', 'Échecs', ''], ['non', 'Non prévenus', '']];
const rpCleHisto = (x) => (x.envoi ? 'e|' + x.envoi.id : x.annules ? 'a|' + x.op + '|' + x.annules[0].patientId : x.cle + '|' + x.r.id);
function rpRenderHisto(box) {
  // Un échec encore à régler est dans « À prévenir », pas ici
  const reste = new Set(rpTaches().map((x) => (x.type === 'rappel' ? 'r|' + x.r.id : x.type === 'maintien' ? x.cle : x.op ? 'a|' + x.op + '|' + (x.p || {}).id : 'e|' + x.e.id)));
  const attend = (x) => x.genre === 'echec' && reste.has(x.r ? 'r|' + x.r.id : x.envoi && x.envoi.annulation && !x.envoi.maintien ? 'a|' + x.envoi.annulation + '|' + x.envoi.patientId : 'e|' + (x.envoi || {}).id);
  const tous = rpHistorique(RPH.jours).filter((x) => !attend(x)), q = norm(RPH.q).trim(), auj = D.today(), ops = rpOps();
  const du = (x, g) => g === 'tous' || x.moyens.includes(g), nb = (g) => tous.filter((x) => du(x, g)).length;
  const l = tous.filter((x) => du(x, RPH.genre) && (!q || norm(x.nom).includes(q)));
  const icone = (c) => (c === 'corb' ? ico('corbeille', 16) : c ? pvIcone(c, '', 16) : '');
  const max = 600, rg = rpReglages(), groupes = new Map();
  l.forEach((x, i) => { const g = rpGroupe({ op: x.op || (x.envoi || {}).annulation, e: x.maintien ? { maintien: true } : x.envoi, r: x.r }, ops); if (!groupes.has(g.cle)) groupes.set(g.cle, { ...g, l: [] }); groupes.get(g.cle).l.push([x, i]); });
  const compte = (g) => { const n = new Set(g.l.map(([x]) => (x.p || {}).id || x.nom)).size; return g.o ? `${n} sur ${g.o.patients.length} patient${g.o.patients.length > 1 ? 's' : ''}` : `${n} patient${n > 1 ? 's' : ''}`; };
  box.innerHTML = `
    ${!rg.mail && !rg.sms ? '<div class="notice info">Les rappels automatiques ne sont pas activés (menu <b>Envoi</b>) : tous les patients sont donc « non prévenus », sauf rappel envoyé à la main.</div>' : ''}
    <div class="row rp-h-barre"><div class="seg rp-h-seg">${RPH_FILTRES.map(([g, t, c]) => `<button type="button" data-hg="${g}" class="${RPH.genre === g ? 'on' : ''}">${icone(c)}${t} <span class="small">${nb(g)}</span></button>`).join('')}</div>
      <select id="rpHJours" aria-label="Période">${[[1, 'Depuis hier'], [7, '7 derniers jours'], [30, '30 derniers jours']].map(([n, t]) => `<option value="${n}" ${RPH.jours === n ? 'selected' : ''}>${t}</option>`).join('')}</select>
      <input type="search" id="rpHQ" placeholder="Nom du patient" value="${esc(RPH.q)}">${tous.length ? `<button type="button" class="btn sm" data-hpurge title="Effacer les lignes cochées, ou toute l’archive">${ico('corbeille', 15)}Purger</button>` : ''}</div>
    ${l.length ? `<table class="list rp-histo"><thead><tr><th class="ag-ck"><input type="checkbox" data-htout aria-label="Tout cocher"></th><th>Date</th><th>Patient</th><th>État</th><th>Détail</th><th></th></tr></thead><tbody>${[...groupes.values()].map((g) => { const ouvert = !!q || rpOuvert(RPH.plis, g.cle, l.length); return `<tr class="rp-g"><td class="ag-ck"><input type="checkbox" data-hgc="${esc(g.cle)}" aria-label="Cocher tout le groupe ${esc(g.titre)}"></td><td colspan="5"><div class="rp-g-t">${rpTeteGroupe(g, 'data-hplier', ouvert, compte(g))}</div></td></tr>${g.l.filter(([, i]) => i < max).map(([x, i]) => `<tr class="rp-l" data-gr="${esc(g.cle)}" ${ouvert ? '' : 'hidden'}>
      <td class="ag-ck"><input type="checkbox" data-hc="${esc(rpCleHisto(x))}" aria-label="Cocher cette ligne"></td><td class="nw">${agRdvLien(rpRdvDe(x), capitaliser(D.dayShort(agLocal(x.tri).slice(0, 10))) + ' ' + agLocal(x.tri).slice(11, 16), x.p)}${x.r ? `<div class="muted small">rendez-vous, ${esc(nomCourt(P.get(x.r.praticienId)))}</div>` : `<div class="muted small">${x.annules ? 'annulation' : 'message'}</div>`}</td>
      <td>${agNomLien(x.p, x.nom)}${x.p && (x.p.tel || x.p.tel2) ? `<div class="small">${[x.p.tel, x.p.tel2].filter(Boolean).map((t) => agTelLien(x.p, t)).join(' ')}</div>` : ''}</td>
      <td><span class="rp-h-et ${x.genre}">${esc(x.etat)}</span>${/^SMS/.test(x.etat) ? rpPuceSim(x.r || x.envoi) : ''}</td><td class="small">${esc(x.detail)}</td>
      <td>${x.r && !x.maintien && x.r.date >= auj && !['envoye', 'traite'].includes(x.genre) && (rpMobile(x.p) || rpMailOk(x.p.email)) ? `<button type="button" class="btn sm" data-hr="${i}">${ico('sms', 14)}Rappeler</button>` : ''}</td></tr>`).join('')}`; }).join('')}</tbody></table>
      ${l.length > max ? `<p class="muted small">… et ${l.length - max} autres : cherchez un nom ou réduisez la période.</p>` : ''}`
      : `<p class="muted">${q ? 'Aucun résultat pour ce nom.' : RPH.genre === 'non' ? 'Tous les patients ont été prévenus sur cette période.' : 'Rien sur cette période.'}</p>`}
    <p class="hint">Un rendez-vous pris la veille ou le jour même n’est pas compté comme « non prévenu », ni un patient qui refuse les rappels. Les messages envoyés à la main sont gardés 30 jours.</p>`;
  if (box.closest('.modal')) rpSimsTitre(box.closest('.modal'));
  $$('[data-hg]', box).forEach((b) => b.onclick = () => { RPH.genre = b.dataset.hg; rpRenderHisto(box); });
  $('#rpHJours', box).onchange = (e) => { RPH.jours = Number(e.target.value); rpRenderHisto(box); };
  $('#rpHQ', box).oninput = (e) => { RPH.q = e.target.value; const pos = e.target.selectionStart; rpRenderHisto(box); const i = $('#rpHQ', box); i.focus(); i.setSelectionRange(pos, pos); };
  const cases = $$('[data-hc]', box), tout = $('[data-htout]', box);
  const deGroupe = (k) => cases.filter((c) => c.closest('tr').dataset.gr === k), etat = (c, l1) => { const n = l1.filter((x) => x.checked).length; c.checked = n > 0 && n === l1.length; c.indeterminate = n > 0 && n < l1.length; };
  const majTout = () => { if (!tout) return; etat(tout, cases); $$('[data-hgc]', box).forEach((c) => etat(c, deGroupe(c.dataset.hgc))); };
  const cocher = (l1, oui) => { l1.forEach((c) => { c.checked = oui; if (oui) RPH.coches.add(c.dataset.hc); else RPH.coches.delete(c.dataset.hc); }); majTout(); };
  const visibles = new Set(cases.map((c) => c.dataset.hc));
  for (const k of [...RPH.coches]) if (!visibles.has(k)) RPH.coches.delete(k); // jamais de ligne effacée sans la voir
  cases.forEach((c) => { c.checked = RPH.coches.has(c.dataset.hc); c.onchange = () => { if (c.checked) RPH.coches.add(c.dataset.hc); else RPH.coches.delete(c.dataset.hc); majTout(); }; });
  if (tout) tout.onchange = () => cocher(cases, tout.checked);
  $$('[data-hgc]', box).forEach((c) => c.onchange = () => cocher(deGroupe(c.dataset.hgc), c.checked));
  $$('[data-hplier]', box).forEach((b) => b.onclick = () => { const k = b.dataset.hplier, o = b.getAttribute('aria-expanded') !== 'true'; RPH.plis.set(k, o); b.setAttribute('aria-expanded', o); $$('.rp-l', box).forEach((t) => { if (t.dataset.gr === k) t.hidden = !o; }); });
  $$('[data-rpop]', box).forEach((b) => b.onclick = () => ouvrirSuiviAbsence(b.dataset.rpop));
  majTout();
  if ($('[data-hpurge]', box)) $('[data-hpurge]', box).onclick = async () => {
    const choix = l.filter((x) => RPH.coches.has(rpCleHisto(x))), n = choix.length;
    if (!await ask({ title: n ? `Purger ${n > 1 ? 'ces ' + n + ' lignes' : 'cette ligne'} ?` : 'Purger toute l’archive ?', message: n ? 'Les rendez-vous ne changent pas.' : 'Toutes les périodes et tous les patients. Les rendez-vous ne changent pas.', ok: 'Purger', danger: true })) return;
    await rpPurger(n ? choix : rpHistorique(400));
    RPH.coches.clear();
    toast('Archive purgée.', 'ok');
    if (box.isConnected) rpRenderHisto(box);
  };
  $$('[data-hr]', box).forEach((b) => b.onclick = () => { const x = l[Number(b.dataset.hr)]; ouvrirEnvoiRdv(x.p, { rdv: x.r, apres: () => rpRenderHisto(box) }); });
}

// ---------------- Suivi : patient averti ou non ----------------
// Texte d'état du rappel (survol d'un rendez-vous)
function rpEtatRappel(r) {
  const rg = rpReglages();
  if (r.type === 'perso' || (!rg.mail && !rg.sms)) return '';
  const l = [];
  if (r.rappelMail) l.push('e-mail envoyé');
  if (r.rappelSms) l.push('SMS ' + rmLib(r));
  else if (r.rappelSmsErreur) l.push('SMS en échec (' + r.rappelSmsErreur + ')');
  else if (rpTraite(r)) l.push('patient prévenu à la main');
  else if (rpRetire(r)) l.push('retiré de la liste');
  const na = rpNonAverti(r);
  return l.length || na ? `<span class="${na ? 'ag-nonav-t' : 'muted'}">Rappel : ${esc(l.join(', ') || 'aucun')}${na ? ' — <b>non averti</b>' : ''}</span>` : '';
}
// Retiré à la main de « À prévenir » : pas de rappel ; un rendez-vous déplacé ensuite y revient
// rappelRetire : aucun rappel ; rappelSans : un seul moyen retiré ({ sms | mail : date + heure }) ; rappelTraite : patient prévenu à la main
const rpRetire = (r, canal) => { const q = r.date + r.heure, s = r.rappelSans || {}; return r.rappelRetire === q || (canal ? s[canal] === q : s.sms === q || s.mail === q); };
const rpTraite = (r) => !!r.rappelTraite && r.rappelTraite === r.date + r.heure;
const rpEfface = (r) => !!r.rappelEfface && r.rappelEfface === r.date + r.heure;
// Raison pour laquelle le patient n'a pas pu être prévenu ('' si averti, en attente, ou rappels refusés)
function rpNonAverti(r) {
  const rg = rpReglages();
  if ((!rg.mail && !rg.sms) || r.type === 'perso' || !agActif(r) || r.statut || icSansRappel(r)) return '';
  const auj = D.today(), fin = D.addDays(auj, Math.max(1, Number(rg.delai) || 1));
  if (r.date < auj || r.date > fin) return '';
  const p = agPatient(r.patientId);
  if (!p || p.sansRappel) return '';
  // Rendez-vous pris après le moment du rappel : le patient vient d'être prévenu de vive voix
  if (r.creeLe && r.creeLe.slice(0, 10) >= D.addDays(r.date, -Math.max(1, Number(rg.delai) || 1))) return '';
  if (rpEfface(r) || rpTraite(r) || rpRetire(r) || rpEnvoiManuel(r, 'sms') || rpEnvoiManuel(r, 'mail')) return '';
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
const rpSujetListe = (l) => (rpQueProchains(l) || msModele('liste', 'sujet') !== RP_SUJET_LISTE ? msModele('liste', 'sujet') : 'Vos rendez-vous de kinésithérapie');
function rpTexteListe(p, { prat = true, mat = false, rdvs = null, modele = null, rg: rp = rpReglages() } = {}, canal = 'sms') {
  const rg = agReglages();
  const h = (x) => (Number(x.slice(0, 2)) + ' h ' + x.slice(3, 5)).replace(/ h 00$/, ' h');
  const lignes = (rdvs || rpListeRdv(p).filter(rpProche)).map((r) => {
    const t = P.get(r.praticienId), mats = mat ? (r.materiels || []).map((id) => (rg.materiels.find((m) => m.id === id) || {}).nom).filter(Boolean) : [];
    return (canal === 'mail' ? '    ' : '- ') + capitaliser(D.dayShort(r.date)) + (r.date.slice(0, 4) < D.today().slice(0, 4) ? '/' + r.date.slice(0, 4) : '') + ' à ' + h(r.heure) + (prat && t ? ' avec ' + P.display(t) : '') + (mats.length ? ' (' + mats.join(', ') + ')' : '') + (agActif(r) ? '' : ' : ANNULÉ');
  });
  const qui = rpQui(p), vos = rpQueProchains(rdvs) ? 'vos prochains rendez-vous' : 'vos rendez-vous';
  if (!lignes.length) return '';
  const vals = { patient: qui, vos, liste: lignes.join('\n'), civilite: p.civilite || '', nom: (p.nom || '').toUpperCase(), prenom: p.prenom || '', tel: rp.tel || '', cabinet: rp.cabinet || '', adresse: rp.adresse || '' };
  return msSansTel(modele === null ? msModele('liste', canal, rp) : modele, rp).replace(/\{(\w+)\}/g, (x, k) => (k in vals ? vals[k] : x)).trim();
}
// Formule d'appel du patient (jamais de surnom : ils ne servent qu'au cabinet)
const rpQui = (p) => [p.civilite, (p.nom || '').toUpperCase()].filter(Boolean).join(' ');
// SMS « à compléter » : formule d'appel + signature du cabinet, la ligne du milieu est à écrire
const rpTexteLibre = (p) => msTexte('libre', 'sms', p);
// SMS demandés (liste de rendez-vous) en attente du téléphone du cabinet
function rpEnvoisSms() {
  return AG.envois.filter((e) => e.type === 'sms' && !e.rappelSms && !e.sans && (Number(e.rappelSmsEssais) || 0) < 3)
    .map((e) => ({ id: e.id, date: '', jour: 'envoi demandé', heure: agLocal(e.le).slice(11, 16), patient: e.patientNom || '', tel: e.tel, kine: agQui(e.par), texte: e.texte, fait: '', paquet: 0, heurePaquet: '', libere: true, envoi: true }));
}
// canal : cabinetSms (téléphone du cabinet), cabinetMail (e-mail envoyé par ce PC)
// rdv : le message rappelle ce rendez-vous précis (sinon : liste des prochains, ou message libre)
// liste : rendez-vous cochés, contenus dans le message
// plus : { sujet, genre, pourRdv, annulation… } gardés avec l'envoi (historique du rendez-vous)
async function rpEnvoyerListe(p, canal, texte, par, telChoisi, rdv, liste, { sujet = '', telephone = false, ...plus } = {}) {
  const now = agNow(), lien = { ...plus, ...(rdv ? { rdvId: rdv.id, rdvQuand: rdv.date + rdv.heure } : liste ? { nbRdv: liste.length, rdvs: liste.filter((r) => rpQueProchains([r])).map((r) => r.id + '|' + r.date + r.heure) } : {}) };
  if (!texte.trim()) throw new Error('Aucun rendez-vous à venir pour ce patient.');
  if (canal === 'cabinetSms') {
    const choisi = rpMobileNum(telChoisi);
    const tel = choisi && [p.tel, p.tel2].some((x) => rpMobileNum(x) === choisi) ? choisi : rpMobile(p);
    if (!tel) throw new Error('Pas de numéro de portable pour ce patient.');
    const id = 'en' + uid();
    AG.envois.push({ id, type: 'sms', patientId: p.id, patientNom: agNomPatient(p), tel, texte: texte.trim(), par, le: now, maj: now, ...lien });
    await agEnregistrer();
    return { ok: true, id, message: `SMS confié au Tel SMS : ${rpDelaiSms()}.` };
  }
  if (canal === 'cabinetMail') {
    if (!rpMailOk(p.email)) throw new Error('Pas d’adresse e-mail pour ce patient.');
    const res = await rpEnvoyerMail(p.email.trim(), sujet || (rdv ? rpTexte(rpReglages().sujet, rdv) : rpSujetListe(liste)), texte.trim(), { telephone }).catch((e) => ({ ok: false, error: e.message }));
    if (res && res.absent) throw new Error('E-mail non envoyé : ' + res.error + '.'); // rien n'est parti : pas d'échec à noter
    AG.envois.push({ id: 'en' + uid(), type: 'mail', patientId: p.id, patientNom: agNomPatient(p), email: p.email.trim(), texte: texte.trim(), par, le: now, maj: now, ...lien, ...(res && res.ok ? { rappelMail: now } : { erreur: (res && res.error) || 'échec' }) });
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
  const tousRdv = opts.rdvs || rpListeRdv(p), choisis = new Set(opts.choisis || (opts.rdvs || tousRdv.filter(rpProche)).map((r) => r.id));
  const nb = tousRdv.length, rdv = opts.rdv || null, garde = () => tousRdv.filter((r) => choisis.has(r.id));
  if (!nb && !rdv) return toast('Aucun rendez-vous à venir pour ce patient.', 'err');
  const manque = !rpMobileNum(opts.tel) && { sms: 'sms', cabinetSms: 'sms', mail: 'mail', cabinetMail: 'mail', mailto: 'mail' }[opts.canal] || '';
  if (!rpMobileNum(opts.tel) && ctManque(p, manque)) return ctSaisir(p, manque).then((x) => { if (x) ouvrirEnvoiRdv(x, opts); });
  const tel = rpMobileNum(opts.tel) || rpMobile(p), mail = rpMailOk(p.email) ? p.email.trim() : '', compte = rpCompte();
  const canaux = [
    ['cabinetSms', 'SMS par le téléphone du cabinet', tel ? tel : 'pas de portable', !!tel],
    ['cabinetMail', mpcAutre() ? 'E-mail envoyé par ' + mpcAutre().name : 'E-mail envoyé par ce PC', mail ? (compte.host && compte.from ? mail : 'compte d’envoi non réglé sur ce PC (Rappels → Réglages)') : 'pas d’e-mail', !!(mail && compte.host && compte.from)],
    ['mailto', 'E-mail avec ma messagerie', mail || 'pas d’e-mail', !!mail],
  ];
  // Contact manquant : choisi, il est demandé
  const aSaisir = (v) => (v === 'cabinetSms' ? !tel : !mail && (v === 'mailto' || !!(compte.host && compte.from)));
  const premier = ((opts.canal && canaux.find((c) => (c[0] === opts.canal || (opts.canal === 'mail' && c[0] !== 'cabinetSms')) && c[3])) || canaux.find((c) => c[3]) || [''])[0];
  const pref = (() => { try { return JSON.parse(localStorage.getItem('lbk-impr-rdv') || '{}'); } catch { return {}; } })();
  const m = modal({
    title: rdv ? 'Rappel de rendez-vous à ' + agNomPatient(p) : opts.rdvs ? 'Envoyer ses rendez-vous à ' + agNomPatient(p) : 'Rappel de plusieurs rendez-vous à ' + agNomPatient(p),
    wide: true,
    body: `<p>${rdv ? `${esc(capitaliser(D.long(rdv.date)))} à ${esc(rdv.heure)}, avec ${esc(agNomPrat(rdv.praticienId))}.` : 'Cochez les rendez-vous à envoyer :'}</p>${rdv ? '' : rpChoixHTML(tousRdv)}
      <label class="field"><span>Envoyer par</span><select id="evCanal">${canaux.map(([v, lib, info, ok]) => `<option value="${v}" ${v === premier ? 'selected' : ''} ${ok || aSaisir(v) ? '' : 'disabled'}>${esc(lib)} — ${esc(info)}</option>`).join('')}</select></label>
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
  $$('#evPrat, #evMat', el).forEach((i) => i.onchange = maj);
  let vuCanal = $('#evCanal', el).value;
  $('#evCanal', el).onchange = async (e) => {
    const v = e.target.value;
    if (!aSaisir(v)) { vuCanal = v; return maj(); }
    e.target.value = vuCanal;
    const x = await ctSaisir(p, v === 'cabinetSms' ? 'sms' : 'mail', 'Enregistrer');
    if (x) { m.close(); ouvrirEnvoiRdv(x, { ...opts, canal: v, choisis: [...choisis] }); }
  };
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
    try { const r = await rpEnvoyerListe(p, c, txt, agMoiNom(), tel, rdv, rdv ? null : garde()); m.close(); if (opts.apres) opts.apres(); if (r.id && rpDepasse([r.id])) rpLimite([r.id]); else toast(r.message, 'ok'); }
    catch (e) { toast(e.message, 'err'); b.disabled = false; }
  };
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
  if (!tel) return ctSaisir(p, 'sms').then((x) => { if (x) ouvrirSmsLibre(x, '', pret); });
  const modele = pret ? pret.texte : rpTexteLibre(p);
  const m = modal({
    title: pret ? pret.titre : 'SMS à ' + agNomPatient(p),
    body: `<p class="muted small" style="margin-top:0">Envoyé par le Tel SMS au <b>${esc(agTel(tel))}</b>.${pret ? '' : ' Complétez le message :'}</p>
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
    try { const r = await rpEnvoyerListe(p, 'cabinetSms', ta.value, agMoiNom(), tel); m.close(); if (pret && pret.envoye) await pret.envoye(); if (r.id && rpDepasse([r.id])) rpLimite([r.id]); else toast(r.message, 'ok'); }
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
  const num = a.dataset.tel, mob = rpMobileNum(num), nbRdv = rpListeRdv(p).length, peut = !!mob || ctManque(p, 'sms'); // fixe seul : le portable est demandé
  $$('.menu-tel').forEach((x) => x.remove());
  const menu = document.createElement('div');
  menu.className = 'menu-tel';
  menu.innerHTML = `<div class="menu-tel-tete">${esc(agNomPatient(p))} · ${esc(agTel(num))}</div>
    <button data-mt="appel">📞 Appeler</button>
    <button data-mt="rappel" ${peut && nbRdv ? '' : 'disabled'}>💬 SMS : rappel des prochains rendez-vous<span>${!mob ? 'pas un portable' : nbRdv ? nbRdv + ' à venir' : 'aucun rendez-vous à venir'}</span></button>
    <button data-mt="libre" ${peut ? '' : 'disabled'}>✏️ SMS à compléter<span>${mob ? 'bonjour + signature du cabinet' : 'pas un portable'}</span></button>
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
    body: `<label class="field"><span>Numéro du Tel SMS</span><input type="tel" id="tsNum" value="${esc(agTel(rpMobileNum(rg.telSms) || rpMobileNum(rg.tel)))}" placeholder="06 12 34 56 78"></label><div id="tsEtat" aria-live="polite"></div>`,
    footer: '<button class="btn primary" data-ok>Envoyer</button>', onClose: () => clearInterval(suivi),
  });
  const el = m.el, ok = $('[data-ok]', el);
  let suivi = 0;
  const etat = (ids) => {
    const box = $('#tsEtat', el), l = ids.map((id) => AG.envois.find((x) => x.id === id)).filter(Boolean).map(ligne);
    if (!l.length) return;
    box.innerHTML = l.map((x) => x.html).join('');
    if (l.every((x) => x.fini)) { clearInterval(suivi); ok.disabled = false; }
  };
  const ligne = (e) => {
    const s = Math.round((Date.now() - Date.parse(e.le)) / 1000), vu = (rpAilleurs() || RPX.smsApp || {}).vu;
    const echec = e.rappelSmsEtat === 'nonrecu' || (!e.rappelSms && Number(e.rappelSmsEssais) >= 3);
    const [cl, txt] = echec ? ['alerte', '<b>Échec</b> : ' + esc(e.rappelSmsErreur || 'SMS non reçu')]
      : e.rappelSmsEtat === 'recu' ? ['ok-notice', '<b>✓ SMS reçu.</b> Le téléphone du cabinet fonctionne.']
      : e.rappelSmsEtat === 'envoye' ? ['info', '<b>SMS envoyé.</b> Attente de l’accusé de réception…']
      : e.rappelSms ? ['info', 'Pris en charge par le téléphone, envoi en cours…']
      : s > 420 ? ['alerte', `<b>Le Tel SMS ne répond pas.</b> ${vu ? 'Dernier contact : ' + esc(new Date(vu).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })) + '.' : 'Aucun contact depuis l’ouverture du logiciel.'}`]
      : ['info', `En attente du téléphone (${s} s).${rpReliee() ? '' : ' Il n’est pas relié : ouvrez l’appli SMS.'}`];
    return { html: `<div class="notice ${cl}" style="margin-top:12px">${e.sim ? `<b>${esc(rpNomSim(e.sim))}</b> : ` : ''}${txt}</div>`, fini: echec || e.rappelSmsEtat === 'recu' };
  };
  ok.onclick = async () => {
    const tel = rpMobileNum($('#tsNum', el).value);
    if (!tel) return toast('Indiquez un numéro de portable (06 ou 07).', 'err');
    ok.disabled = true;
    if (S.data.settings.rappels && S.data.settings.rappels.telSms !== tel || !S.data.settings.rappels) { S.data.settings.rappels = { ...rpReglages(), telSms: tel }; await persist(); }
    const now = agNow(), n = new Date(), cartes = rpCartesOk(), ids = [];
    // Un test précédent encore en attente est remplacé
    for (const x of AG.envois.filter((y) => y.test && !y.rappelSms)) AG.supprimes[x.id] = now;
    AG.envois = AG.envois.filter((y) => !y.test || y.rappelSms);
    // Deux SIM : un SMS par chacune
    for (const c of cartes.length > 1 ? cartes : [null]) { const id = 'en' + uid(); ids.push(id); AG.envois.push({ id, type: 'sms', test: true, patientId: '', patientNom: 'SMS de test', tel, texte: aiPropre(`Test du ${D.fr(D.today())} à ${agHm(n.getHours() * 60 + n.getMinutes())} : les SMS du cabinet fonctionnent${c ? ` (SIM ${c.p})` : ''}. ${rpReglages().cabinet || ''}`), par: agMoiNom(), le: now, maj: now, ...(c ? { sim: c.p } : {}) }); }
    await agEnregistrer();
    clearInterval(suivi); suivi = setInterval(() => etat(ids), 1000); etat(ids);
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
  await majLanStatus();
  hotes = [...new Set([...hotes, ...pcHotes()])].slice(0, 8); // les autres PC aussi : le téléphone bascule seul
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
