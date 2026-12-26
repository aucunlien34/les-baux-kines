// Les Baux Kinés — absence imprévue (maladie…) : annuler une période de soins et prévenir les patients
// • Le même traitement sert au PC (fenêtre) et au téléphone (actions « abs… » de l'agenda).
// • Rendez-vous annulés : annulationId (l'opération) ; absPrevenu : patient prévenu de vive voix ; absSans : à ne pas prévenir (choix).
// • Messages : AG.envois avec annulation (l'opération) et nb ; SMS par le téléphone du cabinet, e-mails par ce PC.
// • Absence au planning (jours entiers) ou plage « Absence » dans l'agenda (partie de journée), même annulationId.

const AI_MODELE = 'Bonjour {patient}, en raison d\'une absence imprévue, {annulation}. {suite} {reprise} Merci de votre compréhension. {cabinet}';
// Annulation d'un rendez-vous par le cabinet, un patient à la fois : sans motif
const AI_MODELE_UN = 'Bonjour {patient}, {annulation}. {suite} {reprise} Merci de votre compréhension. {cabinet}';
const AI_SUJET = 'Annulation de votre rendez-vous de kinésithérapie';
const AI_CANAUX = { sms: 'SMS', mail: 'E-mail', appel: 'À appeler', aucun: 'Ne pas prévenir' };
const aiEcrit = (c) => c === 'sms' || c === 'mail';
const AI_FILE = 'lbk-abs-mails'; // e-mails confiés à ce PC, repris au démarrage si l'appli a été fermée
const aiS = (n) => (n > 1 ? 's' : '');
const aiH = (h) => (Number(h.slice(0, 2)) + ' h ' + h.slice(3, 5)).replace(/ h 00$/, ' h');
const aiJour = (iso) => D.long(iso).replace(/ \d{4}$/, '');
const aiQuand = (r) => aiJour(r.date) + ' à ' + aiH(r.heure);
const aiMaintenant = () => { const n = new Date(); return D.today() + agHm(n.getHours() * 60 + n.getMinutes()); };
const aiTri = (a, b) => (a.date + a.heure).localeCompare(b.date + b.heure);
const aiMotifs = () => ['Maladie', ...MOTIFS_ABSENCE.filter((x) => x !== 'Maladie')];
function aiHeures() { const [a, b] = agBornes(), l = []; for (let m = a; m <= b; m += 30) l.push(agHm(m)); return l; }

// ---------------- Période, rendez-vous touchés, message ----------------
// o : { prat, du, hd ('' = début de journée), au, hf ('' = fin de journée) } ; '' si la période est bonne
function aiVerifier(o) {
  const iso = /^\d{4}-\d{2}-\d{2}$/, h = /^(\d{2}:\d{2})?$/;
  if (!P.get(o.prat)) return 'Choisissez le kiné absent.';
  if (!iso.test(o.du || '') || !iso.test(o.au || '')) return 'Choisissez le début et la fin de l’absence.';
  if (!h.test(o.hd || '') || !h.test(o.hf || '')) return 'Heure invalide.';
  if (o.au < o.du || (o.au === o.du && o.hd && o.hf && o.hf <= o.hd)) return 'La fin doit être après le début.';
  if (o.au < D.today()) return 'Cette période est déjà passée.';
  if (o.au > D.addDays(o.du, 366)) return 'Période trop longue (un an au plus).';
  return '';
}
// Rendez-vous de patients à venir dans la période (ni venus, ni absents, ni déjà annulés)
function aiRdv(o) {
  const mnt = aiMaintenant(), a = o.du + (o.hd || '00:00'), b = o.au + (o.hf || '99:99');
  return AG.rdv.filter((r) => r.praticienId === o.prat && r.type !== 'perso' && !r.statut && r.patientId && r.date + r.heure >= a && r.date + r.heure < b && r.date + r.heure >= mnt).sort(aiTri);
}
function aiCanaux(p) {
  const c = rpCompte(), l = [];
  if (rpMobile(p)) l.push('sms');
  if (p && rpMailOk(p.email) && c.host && c.from) l.push('mail');
  l.push('appel', 'aucun');
  return l;
}
// Un patient qui refuse les rappels est à appeler, sauf choix contraire
const aiCanalDefaut = (p) => (!p || p.sansRappel ? 'appel' : aiCanaux(p)[0]);
function aiParPatient(rdvs) {
  const g = new Map();
  for (const r of rdvs) { if (!g.has(r.patientId)) g.set(r.patientId, []); g.get(r.patientId).push(r); }
  return [...g].map(([id, l]) => ({ id, p: agPatient(id), rdvs: l.sort(aiTri) })).sort((x, y) => aiTri(x.rdvs[0], y.rdvs[0]));
}
const aiListe = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' et ' + l[l.length - 1]);
// Un seul message par patient, avec tous ses rendez-vous annulés ; annules : ids de toute l'opération
function aiTexte(modele, p, rdvs, annules, rg = rpReglages()) {
  const t = P.get(rdvs[0].praticienId), avec = t ? ' avec ' + P.display(t) : '', mnt = aiMaintenant();
  const apres = agRdvPatient(p.id).filter((r) => !r.statut && r.type !== 'perso' && r.date + r.heure >= mnt && !annules.has(r.id)).sort(aiTri)[0];
  const autre = apres && apres.praticienId !== rdvs[0].praticienId && P.get(apres.praticienId);
  const vals = {
    patient: rpQui(p), civilite: p.civilite || '', nom: (p.nom || '').toUpperCase(), prenom: p.prenom || '', kine: t ? P.display(t) : '', cabinet: rg.cabinet || '', tel: rg.tel || '', adresse: rg.adresse || '',
    annulation: rdvs.length > 1 ? `vos rendez-vous${avec} sont annulés : ${aiListe(rdvs.map(aiQuand))}` : `votre rendez-vous du ${aiQuand(rdvs[0])}${avec} est annulé`,
    suite: apres ? `Votre prochain rendez-vous, le ${aiQuand(apres)}${autre ? ' avec ' + P.display(autre) : ''}, est maintenu.` : '',
    reprise: rg.tel ? `Pour convenir d'un autre rendez-vous : ${rg.tel}.` : 'Nous vous recontacterons pour convenir d\'un autre rendez-vous.',
  };
  return aiPropre(String(modele || '').replace(/\{(\w+)\}/g, (x, k) => (k in vals ? vals[k] : x)));
}
// Apostrophes droites : un SMS avec « ’ » passe de 160 à 70 caractères
const aiPropre = (s) => s.replace(/’/g, '\'').replace(/[ \t]{2,}/g, ' ').replace(/ +([,.])/g, '$1').trim();
const aiNbSms = (t) => (t.length <= 160 ? 1 : Math.ceil(t.length / 153));

function aiAvertissements(o, groupes) {
  const l = [], c = rpCompte(), nSms = groupes.filter((g) => g.canal === 'sms').length;
  const vu = RPX.reliee || (RPX.smsApp && Date.now() - Date.parse(RPX.smsApp.vu) < 20 * 60000);
  if (nSms && !vu) l.push('Le téléphone SMS du cabinet n’est pas relié à ce PC : les SMS partiront dès son retour.');
  if (nSms > 30) l.push(`${nSms} SMS à envoyer : ils partent par groupes de 15, et Android peut demander une confirmation sur le téléphone du cabinet.`);
  if (groupes.some((g) => g.p && !rpMobile(g.p) && rpMailOk(g.p.email)) && !(c.host && c.from)) l.push('L’envoi d’e-mails n’est pas réglé sur ce PC (Rappels › Réglages) : les patients sans portable sont à appeler.');
  const jour = [...new Set(groupes.flatMap((g) => g.rdvs.map((r) => r.date)))].sort().find((d) => (agAbsence(o.prat, d) || {}).remplace);
  if (jour) l.push(`${agAbsence(o.prat, jour).texte} ${D.range(jour, jour)} : décochez les rendez-vous qui sont assurés.`);
  return l;
}

// ---------------- Annuler et prévenir ----------------
// o : période + { motif, bloquer, ids: [rendez-vous cochés], canaux: { patientId: canal }, modele }
async function aiAnnuler(o, qui) {
  const err = aiVerifier(o);
  if (err) throw new Error(err);
  const choisis = new Set(o.ids || []), rdvs = aiRdv(o).filter((r) => choisis.has(r.id));
  if (choisis.size && !rdvs.length) throw new Error('Ces rendez-vous sont déjà annulés ou ont changé : relancez la recherche.');
  if (!rdvs.length && !o.bloquer) throw new Error('Aucun rendez-vous coché.');
  return aiAnnulerRdvs(rdvs, o, qui, (op) => { if (o.bloquer) aiBloquer(o, op, qui); return !!o.bloquer; });
}
// Annulation par le cabinet : un message par patient (canal « appel » : à prévenir plus tard)
// o.genre : 'absence' (par défaut) ou 'annulation' ; o.modele : texte écrit pour l'occasion, sinon ceux des réglages ; o.motif : cause, jamais envoyée
const aiMessage = (genre, canal, modele, p, rdvs, annules) => msTexte(genre, canal, p, { rdvs, annules, ...(modele && modele.trim() !== msModele(genre, 'sms').trim() ? { modele } : {}) });
async function aiAnnulerRdvs(rdvs, o, qui, avant) {
  const op = 'ab' + uid(), now = agNow(), annules = new Set(rdvs.map((r) => r.id));
  const n = { rdv: rdvs.length, sms: 0, mail: 0, appel: 0, aucun: 0 }, mails = [], sans = new Set();
  for (const g of aiParPatient(rdvs)) {
    const voulu = (o.canaux || {})[g.id], canal = voulu === 'aucun' || (g.p && aiCanaux(g.p).includes(voulu)) ? voulu : aiCanalDefaut(g.p);
    n[canal]++;
    if (canal === 'aucun') sans.add(g.id);
    if (!aiEcrit(canal)) continue;
    const e = aiEnvoi(canal, g.p, (o.textes || {})[g.id] || aiMessage(o.genre || 'absence', canal, o.modele, g.p, g.rdvs, annules), qui, { annulation: op, nb: g.rdvs.length, sujet: msTexte(o.genre || 'absence', 'sujet', g.p, { rdvs: g.rdvs, annules }) });
    if (canal === 'mail') mails.push(e.id);
  }
  for (const r of rdvs) Object.assign(r, { statut: 'annule', annulePar: 'cabinet', annuleLe: now, annulationId: op, modifiePar: qui, maj: now, ...(o.motif ? { annuleCause: String(o.motif).slice(0, 120) } : {}), ...(sans.has(r.patientId) ? { absSans: now } : {}) });
  agIndex();
  const reglages = avant ? avant(op) : false;
  aiFile(mails);
  await agEnregistrer();
  if (reglages) await persist();
  aiEnvoyerMails().catch(() => {});
  return { op, ...n };
}
function aiEnvoi(canal, p, texte, qui, plus) {
  const now = agNow(), e = { id: 'en' + uid(), type: canal, patientId: p.id, patientNom: agNomPatient(p), ...(canal === 'sms' ? { tel: rpMobile(p) } : { email: p.email.trim() }), texte, par: qui, le: now, maj: now, ...plus };
  AG.envois.push(e);
  return e;
}
// Patients pas encore prévenus (à appeler, message en échec) : SMS ou e-mail, au choix ; canal '' = le premier possible
// tous : aussi ceux déjà prévenus (nouvel envoi demandé) ; enPlus : un message en attente par l'autre moyen est gardé
async function aiRelancer(op, pids, canal, qui, tous = false, enPlus = false) {
  const x = aiOperations().find((y) => y.op === op), mails = [];
  let n = 0;
  if (!x) return 0;
  const annules = new Set(x.rdvs.map((r) => r.id)), genre = x.patients.length > 1 ? 'absence' : 'annulation';
  for (const g of x.patients) {
    if (!pids.includes(g.id) || !g.p || !(g.etat.appel || tous)) continue;
    const l = aiCanaux(g.p).filter(aiEcrit), c = canal ? (l.includes(canal) ? canal : '') : l[0];
    if (!c) continue;
    // Un premier SMS resté dans la file ne doit pas partir en plus de celui-ci
    for (const e of AG.envois.filter((e) => !enPlus && e.annulation === op && e.patientId === g.id && !e.rappelSms && !e.rappelMail && !e.erreur)) AG.supprimes[e.id] = agNow();
    AG.envois = AG.envois.filter((e) => !AG.supprimes[e.id]);
    const e = aiEnvoi(c, g.p, msTexte(genre, c, g.p, { rdvs: g.rdvs, annules }), qui, { annulation: op, nb: g.rdvs.length, sujet: msTexte(genre, 'sujet', g.p, { rdvs: g.rdvs, annules }) });
    for (const r of g.rdvs) if (r.absSans) { delete r.absSans; r.maj = agNow(); }
    if (c === 'mail') mails.push(e.id);
    n++;
  }
  aiFile(mails);
  if (n) await agEnregistrer();
  aiEnvoyerMails().catch(() => {});
  return n;
}
// Rendez-vous annulé remis en place à la main : son message pas encore parti est retiré. true = le patient a déjà été prévenu de l'annulation
function aiOublier(r) {
  const op = r.annulationId, now = agNow();
  const autres = op ? AG.rdv.some((x) => x.id !== r.id && x.annulationId === op && x.patientId === r.patientId && x.statut === 'annule') : false;
  const siens = op ? AG.envois.filter((e) => e.annulation === op && e.patientId === r.patientId && !e.maintien) : [], partis = siens.some((e) => e.rappelSms || e.rappelMail);
  if (!autres && !partis) { siens.forEach((e) => { AG.supprimes[e.id] = now; }); AG.envois = AG.envois.filter((e) => !siens.includes(e)); }
  const prevenu = partis || !!r.absPrevenu;
  for (const k of AI_CHAMPS) delete r[k];
  return prevenu;
}
const AI_CHAMPS = ['annuleLe', 'annulePar', 'annuleEfface', 'annulationId', 'absPrevenu', 'absSans', 'annuleMotif', 'annuleCause'];
// État du patient pour un rendez-vous annulé par le cabinet (null : annulé par le patient, ou trop ancien)
function aiEtatRdv(r) {
  if (r.statut !== 'annule' || !r.annulationId || (r.annuleLe || '') < new Date(Date.now() - 29 * 86400000).toISOString()) return null;
  return aiEtat(r.annulationId, r.patientId, agRdvPatient(r.patientId).filter((x) => x.annulationId === r.annulationId));
}
// Jours entiers : absence au planning (seulement les jours pas déjà notés) ; partie de journée : plage « Absence » dans l'agenda
function aiBloquer(o, op, qui) {
  const a = o.hd ? D.addDays(o.du, 1) : o.du, b = o.hf ? D.addDays(o.au, -1) : o.au, now = agNow();
  const deja = S.data.absences.filter((x) => x.titulaireId === o.prat), note = (d) => deja.some((x) => x.debut <= d && d <= x.fin);
  let deb = '';
  for (let d = a; d <= D.addDays(b, 1); d = D.addDays(d, 1)) {
    const libre = d <= b && !note(d);
    if (libre && !deb) deb = d;
    // Pas de remplacement demandé : les soins sont annulés (modifiable dans le planning des absences)
    if (!libre && deb) { S.data.absences.push({ id: uid(), titulaireId: o.prat, debut: deb, fin: D.addDays(d, -1), motif: o.motif || 'Maladie', note: 'Absence imprévue : soins annulés', sansRemplacement: true, annulationId: op }); deb = ''; }
  }
  const partiel = (date, de, jusque) => {
    if (!agOuvert(date)) return;
    const pris = agRdvDuJour(date, o.prat).map((r) => [agMin(r.heure), agMin(r.heure) + (Number(r.duree) || 0)]);
    const ajoute = (u, v) => { if (v > u) AG.rdv.push({ id: 'rv' + uid(), praticienId: o.prat, patientId: '', type: 'perso', libelle: 'Absence', date, heure: agHm(u), duree: v - u, motif: '', note: '', domicile: false, statut: '', annulationId: op, creePar: qui, creeLe: now, maj: now }); };
    for (const [x, y] of agPlages(o.prat, date)) {
      let t = Math.max(x, de);
      const f = Math.min(y, jusque);
      for (const [u, v] of pris) { if (v <= t || u >= f) continue; ajoute(t, u); t = v; }
      ajoute(t, f);
    }
  };
  if (o.hd) partiel(o.du, agMin(o.hd), o.au === o.du && o.hf ? agMin(o.hf) : 1440);
  if (o.hf && !(o.au === o.du && o.hd)) partiel(o.au, 0, agMin(o.hf));
  agIndex();
}

// E-mails : un par un, par ce PC
function aiFile(ajout) {
  let l = [];
  try { l = JSON.parse(localStorage.getItem(AI_FILE) || '[]'); } catch {}
  if (ajout && ajout.length) { l = [...new Set([...l, ...ajout])]; localStorage.setItem(AI_FILE, JSON.stringify(l)); }
  return l;
}
const AIX = { mails: false };
async function aiEnvoyerMails() {
  if (AIX.mails || !AG) return;
  AIX.mails = true;
  try {
    for (let id; (id = aiFile()[0]);) {
      const e = AG.envois.find((x) => x.id === id);
      if (e && !e.rappelMail && !e.erreur && !e.sans) {
        const res = await rpEnvoyerMail(e.email, e.sujet || AI_SUJET, e.texte).catch((x) => ({ ok: false, error: x.message }));
        const f = AG.envois.find((x) => x.id === id); // la liste a pu être remplacée par une synchronisation
        if (f) { if (res && res.ok) f.rappelMail = agNow(); else f.erreur = (res && res.error) || 'échec'; f.maj = agNow(); await agEnregistrer(); }
      }
      localStorage.setItem(AI_FILE, JSON.stringify(aiFile().filter((x) => x !== id)));
    }
  } finally { AIX.mails = false; }
}
setTimeout(() => aiEnvoyerMails().catch(() => {}), 20000);

// ---------------- Suivi : qui est prévenu, qui reste à appeler ----------------
function aiEtat(op, pid, rdvs) {
  const l = AG.envois.filter((e) => e.annulation === op && e.patientId === pid && !e.maintien), e = l[l.length - 1];
  const le = (s) => new Date(s).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(/,? /, ' à ');
  if (rdvs.some((r) => r.absPrevenu)) return { genre: 'envoye', texte: 'Prévenu par téléphone', main: true };
  if (rdvs.some((r) => r.absSans)) return { genre: 'efface', texte: 'Non prévenu (choix du cabinet)', sans: true };
  if (!e) return { genre: 'non', texte: 'À appeler', appel: true };
  const canal = e.type === 'mail' ? 'E-mail' : 'SMS', fait = e.type === 'mail' ? e.rappelMail : e.rappelSms;
  if (e.erreur || e.rappelSmsEtat === 'nonrecu' || (!fait && (Number(e.rappelSmsEssais) || 0) >= 3)) return { genre: 'echec', texte: canal + ' en échec : à appeler', appel: true, detail: e.erreur || e.rappelSmsErreur || '' };
  if (!fait) return { genre: 'cours', texte: canal + ' en attente d’envoi' };
  if (e.parMain) return { genre: 'envoye', texte: 'SMS envoyé depuis ' + e.parMain, detail: 'le ' + le(fait), parMain: true };
  return { genre: 'envoye', recu: e.type === 'sms' && e.rappelSmsEtat === 'recu', texte: canal + (e.rappelSmsEtat === 'recu' ? ' reçu' : ' envoyé'), detail: 'le ' + le(fait) };
}
// Annulations des 29 derniers jours (les messages sont gardés 30 jours), la plus récente d'abord
function aiOperations() {
  const lim = new Date(Date.now() - 29 * 86400000).toISOString(), g = new Map();
  for (const r of AG.rdv) if (r.annulationId && r.statut === 'annule' && r.type !== 'perso' && (r.annuleLe || '') >= lim) { if (!g.has(r.annulationId)) g.set(r.annulationId, []); g.get(r.annulationId).push(r); }
  return [...g].map(([op, l]) => {
    l.sort(aiTri);
    const patients = aiParPatient(l).map((x) => ({ ...x, etat: aiEtat(op, x.id, x.rdvs) }));
    return { op, rdvs: l, patients, prat: l[0].praticienId, le: l[0].annuleLe, par: l[0].modifiePar || '', du: l[0].date, au: l[l.length - 1].date, appels: patients.filter((x) => x.etat.appel).length, attente: patients.filter((x) => x.etat.genre === 'cours').length, sans: patients.filter((x) => x.etat.sans).length };
  }).sort((a, b) => b.le.localeCompare(a.le));
}
const aiTitre = (x) => `${agNomPrat(x.prat)}, ${D.range(x.du, x.au)}`;
const aiAAppeler = () => aiOperations().reduce((n, x) => n + x.appels, 0);
async function aiPrevenu(op, pid, oui, qui) {
  const now = agNow();
  for (const r of AG.rdv) if (r.annulationId === op && r.patientId === pid) { if (oui) { r.absPrevenu = now; delete r.absSans; } else delete r.absPrevenu; r.modifiePar = qui; r.maj = now; }
  const fini = agEnregistrer();
  rpCompteurs(); // sans attendre l'écriture du fichier
  await fini;
}

// SMS envoyé à la main depuis l'appli mobile (téléphone du cabinet indisponible) : réservé avant l'ouverture des SMS,
// le téléphone du cabinet ne l'enverra donc pas une deuxième fois. oui = false : pas envoyé, il revient dans la file.
async function aiSmsMain(op, pid, oui, qui) {
  const e = AG.envois.filter((x) => x.annulation === op && x.patientId === pid && !x.maintien && x.type === 'sms').pop();
  if (!e) throw new Error('Pas de SMS pour ce patient.');
  if (oui && e.rappelSms && e.rappelSmsEtat !== 'nonrecu') throw new Error('Ce SMS est déjà parti.');
  if (!oui && !e.parMain) throw new Error('Ce SMS a été envoyé par le téléphone du cabinet.');
  for (const k of ['rappelSms', 'rappelSmsEtat', 'rappelSmsEtatLe', 'rappelSmsErreur', 'rappelSmsEssais', 'parMain']) delete e[k];
  if (oui) { e.rappelSms = agNow(); e.parMain = qui; }
  e.maj = agNow();
  await agEnregistrer();
  return { tel: e.tel, texte: e.texte };
}

// Le kiné est finalement là : rendez-vous à venir remis en place, messages pas encore partis retirés.
// Un patient dont l'un des créneaux a été repris reste annulé en entier (son message reste juste).
async function aiRetablir(op, prevenir, qui) {
  const now = agNow(), mnt = aiMaintenant(), res = { rdv: 0, conflits: [], prevenus: 0, rappeler: [] }, mails = [];
  for (const r of AG.rdv) if (r.annulationId === op && r.type === 'perso') AG.supprimes[r.id] = now;
  AG.rdv = AG.rdv.filter((r) => !(r.annulationId === op && r.type === 'perso'));
  agIndex();
  for (const g of aiParPatient(AG.rdv.filter((r) => r.annulationId === op && r.statut === 'annule'))) {
    const l = g.rdvs.filter((r) => r.date + r.heure >= mnt), etat = aiEtat(op, g.id, g.rdvs);
    if (!l.length) continue;
    if (l.some((r) => agConflits(r).length || agConflitsMateriel(r).length)) { res.conflits.push(agNomPatient(g.p)); continue; }
    for (const r of l) { r.statut = ''; for (const k of AI_CHAMPS) delete r[k]; r.modifiePar = qui; r.maj = now; res.rdv++; }
    agIndex();
    const siens = AG.envois.filter((e) => e.annulation === op && e.patientId === g.id), partis = siens.filter((e) => e.rappelSms || e.rappelMail);
    for (const e of siens) if (!partis.includes(e)) AG.supprimes[e.id] = now;
    AG.envois = AG.envois.filter((e) => !siens.includes(e) || partis.includes(e));
    if (!partis.length && !etat.main) continue; // jamais prévenu : rien à lui dire
    const canal = partis.length ? partis[partis.length - 1].type : '';
    if (prevenir && g.p && canal && aiCanaux(g.p).includes(canal)) {
      const e = aiEnvoi(canal, g.p, msTexte('maintien', canal, g.p, { rdvs: l }), qui, { annulation: op, maintien: true, nb: l.length, sujet: msTexte('maintien', 'sujet', g.p, { rdvs: l }) });
      if (canal === 'mail') mails.push(e.id);
      res.prevenus++;
    } else res.rappeler.push(agNomPatient(g.p));
  }
  S.data.absences = S.data.absences.filter((x) => x.annulationId !== op);
  aiFile(mails);
  await agEnregistrer();
  await persist();
  aiEnvoyerMails().catch(() => {});
  return res;
}
const aiBilan = (r) => [`${r.rdv} rendez-vous rétabli${aiS(r.rdv)}.`,
  r.prevenus ? `${r.prevenus} patient${aiS(r.prevenus)} prévenu${aiS(r.prevenus)} que c’est maintenu.` : '',
  r.rappeler.length ? `Déjà prévenu${aiS(r.rappeler.length)} de l’annulation, à rappeler : ${r.rappeler.join(', ')}.` : '',
  r.conflits.length ? `Créneau repris entre-temps, resté${aiS(r.conflits.length)} annulé${aiS(r.conflits.length)} : ${r.conflits.join(', ')}.` : ''].filter(Boolean);

// ---------------- Fenêtres du PC ----------------
function aiRafraichir() { if (S.view === 'agenda') { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); } }
const AI_MODES = [['maintenant', 'À partir de maintenant'], ['jour', 'La journée'], ['jusqua', 'Jusqu’à'], ['apartir', 'À partir de'], ['periode', 'Une période']];
function ouvrirAbsenceImprevue(pre = {}) {
  const pr = agPraticiens(), auj = D.today(), dep = pre.date && pre.date >= auj ? pre.date : auj;
  const heures = aiHeures();
  const pres = heures.includes('13:00') ? '13:00' : heures[Math.floor(heures.length / 2)];
  const o = { prat: pre.praticienId || '', du: dep, hd: pre.hd || '', au: pre.au && pre.au >= dep ? pre.au : dep, hf: pre.hf || '', motif: 'Maladie', bloquer: true };
  let mode = pre.mode || 'periode';
  if (mode === 'maintenant') { o.du = o.au = auj; o.hd = aiMaintenant().slice(10); }
  if (mode === 'jusqua' && !o.hf) o.hf = pres;
  if (mode === 'apartir' && !o.hd) o.hd = pres;
  const decoches = new Set(), canaux = {};
  let modele = msModele('absence', 'sms'), groupes = [];
  const m = modal({
    title: 'Annuler des rendez-vous',
    wide: true, lieu: () => ouvrirAbsenceImprevue({ ...pre, praticienId: o.prat, date: o.du, au: o.au, hd: o.hd, hf: o.hf, mode }),
    body: `<div id="aiOps"></div>
      <div class="seg ai-modes" id="aiMode">${AI_MODES.map(([k, t]) => `<button type="button" data-aim="${k}">${t}</button>`).join('')}</div>
      <div class="grid2">
        <label class="field"><span>Kiné absent</span><select id="aiPrat"><option value="">— Choisir —</option>${pr.map((t) => `<option value="${esc(t.id)}" ${t.id === o.prat ? 'selected' : ''}>${esc(nomCourt(t))}</option>`).join('')}</select></label>
        <label class="field"><span>Motif <span class="hint">(jamais indiqué aux patients)</span></span><select id="aiMotif">${aiMotifs().map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
        <div class="field"><span id="aiDuL">Du</span><div class="ai-dh"><b id="aiMnt" hidden></b><input type="date" id="aiDu" aria-label="Premier jour" value="${o.du}" min="${auj}"><select id="aiHd" aria-label="À partir de"><option value="">dès le début de la journée</option>${heures.slice(0, -1).map((h) => `<option value="${h}">à partir de ${h}</option>`).join('')}</select></div></div>
        <div class="field" id="aiAuBloc"><span>Au</span><div class="ai-dh"><input type="date" id="aiAu" aria-label="Dernier jour" value="${o.au}" min="${auj}"><select id="aiHf" aria-label="Jusqu’à"><option value="">jusqu’à la fin de la journée</option>${heures.slice(1).map((h) => `<option value="${h}">jusqu’à ${h}</option>`).join('')}</select></div></div>
      </div>
      <div id="aiInfos"></div>
      <div id="aiListe"></div>
      <label class="check" style="margin-top:10px"><input type="checkbox" id="aiBloquer" checked><span><b>Noter l’absence</b> au planning<span class="aide"> : cette période n’est plus proposée pour de nouveaux rendez-vous</span></span></label>
      <div id="aiMsg" hidden><label class="field" style="margin-top:10px"><span>Message <span class="hint">(les mots entre accolades sont remplacés pour chaque patient)</span></span><textarea id="aiModele" rows="3">${esc(modele)}</textarea></label>
        <div class="ai-apercu" id="aiApercu"></div></div>`,
    footer: '<span style="flex:1"></span><button class="btn" data-c>Fermer</button><button class="btn danger" data-ok disabled><span></span></button>',
  });
  const el = m.el;
  // Journée, jusqu'à, à partir de, période : seuls les champs utiles sont montrés
  const choisirMode = (k) => {
    if (k !== mode) {
      if (mode === 'maintenant') o.hd = '';
      if (k === 'maintenant') { o.du = auj; o.hd = aiMaintenant().slice(10); o.hf = ''; }
      if (k === 'jour') o.hd = o.hf = '';
      if (k === 'jusqua') { o.hd = ''; o.hf = o.hf || pres; }
      if (k === 'apartir') { o.hf = ''; o.hd = o.hd || pres; }
      mode = k;
    }
    if (k !== 'periode') o.au = o.du;
    $$('[data-aim]', el).forEach((b) => b.classList.toggle('on', b.dataset.aim === k));
    $('#aiDuL', el).textContent = k === 'periode' ? 'Du' : k === 'maintenant' ? 'Quand' : 'Le';
    $('#aiDu', el).value = o.du;
    $('#aiDu', el).hidden = k === 'maintenant'; $('#aiMnt', el).hidden = k !== 'maintenant';
    $('#aiMnt', el).textContent = k === 'maintenant' ? `Aujourd’hui, à partir de ${aiH(o.hd)}` : '';
    $('#aiHd', el).hidden = k === 'jour' || k === 'jusqua' || k === 'maintenant';
    $('#aiAu', el).hidden = k !== 'periode';
    $('#aiHf', el).hidden = $('#aiAuBloc', el).hidden = !['jusqua', 'periode'].includes(k);
    $('#aiAuBloc > span', el).textContent = k === 'periode' ? 'Au' : 'Jusqu’à';
    $('option', $('#aiHd', el)).hidden = k === 'apartir'; $('option', $('#aiHf', el)).hidden = k === 'jusqua';
    $('#aiHd', el).value = o.hd; $('#aiHf', el).value = o.hf; $('#aiAu', el).value = o.au;
  };
  choisirMode(mode);
  $$('[data-aim]', el).forEach((b) => b.onclick = () => { choisirMode(b.dataset.aim); chercher(); });
  const actifs = () => groupes.map((g) => ({ ...g, rdvs: g.rdvs.filter((r) => !decoches.has(r.id)) })).filter((g) => g.rdvs.length);
  const idsDe = (l) => l.flatMap((g) => g.rdvs.map((r) => r.id));
  const compte = () => {
    const l = actifs(), n = idsDe(l).length, k = (c) => l.filter((g) => g.canal === c).length, err = aiVerifier(o), t = $('#aiTous', el);
    if (t) {
      const tot = idsDe(groupes).length;
      t.checked = n === tot; t.indeterminate = n > 0 && n < tot;
      $('#aiCompte', el).innerHTML = `<b>${n} rendez-vous à annuler, ${l.length} patient${aiS(l.length)}</b> : ${k('sms')} par SMS, ${k('mail')} par e-mail, ${k('appel')} à appeler${k('aucun') ? `, ${k('aucun')} sans prévenir` : ''}`;
    }
    $('#aiInfos', el).innerHTML = err ? (o.prat ? `<div class="notice warn">${esc(err)}</div>` : '') : aiAvertissements(o, l).map((x) => `<div class="notice warn">${esc(x)}</div>`).join('');
    const ok = $('[data-ok]', el);
    ok.disabled = !!err || (!n && !o.bloquer);
    $('span', ok).textContent = n ? `Annuler ${n} rendez-vous${l.some((g) => g.canal !== 'aucun') ? ' et prévenir' : ''}` : 'Noter l’absence';
    const ex = l.find((g) => g.p && aiEcrit(g.canal));
    $('#aiMsg', el).hidden = !ex;
    if (ex) { const txt = aiMessage('absence', ex.canal, modele, ex.p, ex.rdvs, new Set(idsDe(l))); $('#aiApercu', el).innerHTML = `<div class="muted small">Aperçu pour ${esc(agNomPatient(ex.p))} (${ex.canal === 'sms' ? `${txt.length} caractères, ${aiNbSms(txt)} SMS` : 'e-mail'})</div>${esc(txt)}`; }
  };
  const chercher = () => {
    const err = aiVerifier(o), limite = Date.now() + 2 * 3600000;
    groupes = err ? [] : aiParPatient(aiRdv(o)).map((g) => ({ ...g, canal: canaux[g.id] || aiCanalDefaut(g.p) }));
    $('#aiListe', el).innerHTML = err ? '' : !groupes.length ? '<p class="muted">Aucun rendez-vous à venir sur cette période.</p>' : `
      <label class="check ai-tete"><input type="checkbox" id="aiTous"><span id="aiCompte"></span></label>
      <div class="ai-liste">${groupes.map((g) => `<div class="ai-l"><div class="ai-p"><b>${esc(agNomPatient(g.p))}</b>${new Date(g.rdvs[0].date + 'T' + g.rdvs[0].heure) < limite ? ' <span class="rp-h-et non">dans moins de 2 h : appelez aussi</span>' : ''}${g.p && g.p.sansRappel ? ' <span class="muted small">refuse les rappels</span>' : ''}
          <div class="ai-r">${g.rdvs.map((r) => `<label><input type="checkbox" data-air="${esc(r.id)}" ${decoches.has(r.id) ? '' : 'checked'}> ${esc(capitaliser(D.dayShort(r.date)))} ${esc(r.heure)}</label>`).join('')}</div></div>
        <select data-aic="${esc(g.id)}" aria-label="Prévenir ${esc(agNomPatient(g.p))} par">${aiCanaux(g.p).map((c) => `<option value="${c}" ${c === g.canal ? 'selected' : ''}>${AI_CANAUX[c]}${c === 'sms' ? ' ' + esc(agTel(rpMobile(g.p))) : ''}</option>`).join('')}</select></div>`).join('')}</div>`;
    $$('[data-air]', el).forEach((c) => c.onchange = () => { if (c.checked) decoches.delete(c.dataset.air); else decoches.add(c.dataset.air); compte(); });
    $$('[data-aic]', el).forEach((s) => s.onchange = () => { canaux[s.dataset.aic] = s.value; groupes.find((g) => g.id === s.dataset.aic).canal = s.value; compte(); });
    if ($('#aiTous', el)) $('#aiTous', el).onchange = (e) => {
      const oui = e.target.checked;
      idsDe(groupes).forEach((id) => { if (oui) decoches.delete(id); else decoches.add(id); });
      $$('[data-air]', el).forEach((c) => { c.checked = oui; }); compte();
    };
    compte();
  };
  for (const [id, k] of [['#aiPrat', 'prat'], ['#aiDu', 'du'], ['#aiHd', 'hd'], ['#aiAu', 'au'], ['#aiHf', 'hf'], ['#aiMotif', 'motif']]) $(id, el).onchange = (e) => {
    o[k] = e.target.value;
    if (k === 'du' && (o.au < o.du || mode !== 'periode')) { o.au = o.du; $('#aiAu', el).value = o.au; }
    chercher();
  };
  $('#aiBloquer', el).onchange = (e) => { o.bloquer = e.target.checked; compte(); };
  $('#aiModele', el).oninput = (e) => { modele = e.target.value; compte(); };
  const dessinerOps = () => {
    const ops = aiOperations().filter((x) => x.patients.length > 1 || x.appels);
    $('#aiOps', el).innerHTML = ops.length ? `<div class="ai-ops"><b>Annulations récentes</b>${ops.map((x) => `<button type="button" class="btn sm" data-aiop="${esc(x.op)}">${esc(aiTitre(x))}${x.appels ? ` <span class="rp-h-et non">${x.appels} à appeler</span>` : ''}</button>`).join('')}</div>` : '';
    $$('[data-aiop]', el).forEach((b) => b.onclick = () => ouvrirSuiviAbsence(b.dataset.aiop));
  };
  dessinerOps();
  m.fen.auRetour = dessinerOps;
  $('[data-c]', el).onclick = () => m.close();
  chercher();
  $('[data-ok]', el).onclick = async () => {
    const l = actifs(), ids = idsDe(l), k = (c) => l.filter((g) => g.canal === c).length;
    if (l.some((g) => aiEcrit(g.canal)) && !modele.trim()) return toast('Écrivez le message à envoyer.', 'err');
    if (ids.length && !await ask({ title: `Annuler ${ids.length} rendez-vous ?`, ok: l.some((g) => g.canal !== 'aucun') ? 'Annuler et prévenir' : 'Annuler', cancel: 'Revenir', danger: true,
      message: `${esc(agNomPrat(o.prat))}, ${esc(D.range(o.du, o.au))}.<br>Patients à prévenir : ${[k('sms') ? `<b>${k('sms')}</b> par SMS` : '', k('mail') ? `<b>${k('mail')}</b> par e-mail` : '', k('appel') ? `<b>${k('appel')}</b> à appeler vous-même` : ''].filter(Boolean).join(', ') || 'aucun'}.${k('aucun') ? `<br><b>${k('aucun')}</b> patient${aiS(k('aucun'))} <b>pas prévenu${aiS(k('aucun'))}</b>.` : ''}${k('sms') + k('mail') ? '<br>Les messages partent aussitôt.' : ''}` })) return;
    const b = $('[data-ok]', el); b.disabled = true;
    try {
      const r = await aiAnnuler({ ...o, ids, canaux: Object.fromEntries(l.map((g) => [g.id, g.canal])), modele }, agMoiNom());
      m.close(); aiRafraichir();
      if (r.rdv) ouvrirSuiviAbsence(r.op); else toast('Absence notée.', 'ok');
      rpLimite();
    } catch (e) { toast(e.message, 'err'); b.disabled = false; }
  };
}

// ---------------- Annuler un ou plusieurs rendez-vous d'un même patient : par lui, ou par le cabinet ----------------
// l : rendez-vous à annuler ; suite : séances suivantes de la série (proposées). Rend le nombre de rendez-vous annulés (0 = rien fait)
const AI_MOTIFS_PATIENT = ['Malade', 'Empêchement professionnel', 'Empêchement familial', 'Rendez-vous médical', 'Transport', 'Oubli'];
function demanderAnnulation(l, suite = []) {
  return new Promise((fini) => {
    const p = agPatient(l[0].patientId), mnt = aiMaintenant(), canaux = p ? aiCanaux(p) : ['appel'];
    let par = 'patient', canal = aiCanalDefaut(p), ecrit = false, n = 0;
    const m = modal({
      title: `Annuler — ${agNomPatient(p)}`, boite: true,
      onClose: () => fini(n),
      body: `<p style="margin-top:0">${l.slice(0, 8).map((r) => `<b>${esc(capitaliser(D.long(r.date)))} à ${esc(r.heure)}</b>, ${esc(agNomPrat(r.praticienId))}`).join('<br>')}${l.length > 8 ? `<br>… et ${l.length - 8} autres` : ''}</p>
        ${suite.length ? `<label class="field"><span>Série</span><select id="anSuite"><option value="">Ce rendez-vous seulement</option><option value="1">Celui-ci et ${suite.length > 1 ? 'les ' + suite.length + ' suivants' : 'le suivant'}</option></select></label>` : ''}
        <div class="field" style="margin-top:12px"><span>Annulé par</span><div class="seg" id="anPar"><button type="button" data-anp="patient" class="on">Le patient</button><button type="button" data-anp="cabinet">Le cabinet</button></div></div>
        <label class="field" id="anMotifBloc" style="margin-top:12px"><span>Motif <span class="muted small" id="anMotifAide">(facultatif)</span></span><input type="text" id="anMotif" list="anMotifs" maxlength="120" autocomplete="off"><datalist id="anMotifs">${AI_MOTIFS_PATIENT.map((x) => `<option value="${esc(x)}"></option>`).join('')}</datalist></label>
        <div id="anMsg" hidden><label class="field" style="margin-top:12px"><span>Prévenir le patient par</span><select id="anCanal">${canaux.map((c) => `<option value="${c}" ${c === canal ? 'selected' : ''}>${c === 'appel' ? 'Plus tard (à appeler)' : c === 'aucun' ? 'Ne pas prévenir' : AI_CANAUX[c] + ' ' + esc(c === 'sms' ? agTel(rpMobile(p)) : p.email)}</option>`).join('')}</select></label>
          <label class="field" id="anTxtBloc" style="margin-top:12px"><span>Message</span><textarea id="anTxt" rows="4"></textarea></label></div>`,
      footer: '<span style="flex:1"></span><button class="btn" data-c>Ne pas annuler</button><button class="btn danger" data-ok><span></span></button>',
    });
    const el = m.el, choisis = () => ($('#anSuite', el) && $('#anSuite', el).value ? [...l, ...suite] : l), futurs = () => choisis().filter((r) => r.date + r.heure >= mnt);
    const maj = () => {
      const cab = par === 'cabinet' && !!p && futurs().length > 0, k = choisis().length;
      $('#anMsg', el).hidden = !cab;
      $('#anMotifs', el).innerHTML = (par === 'patient' ? AI_MOTIFS_PATIENT : aiMotifs()).map((x) => `<option value="${esc(x)}"></option>`).join('');
      $('#anMotifAide', el).textContent = cab ? '(facultatif, jamais dans le message)' : '(facultatif)';
      $('#anTxtBloc', el).hidden = !aiEcrit(canal);
      $('#anTxt', el).rows = canal === 'mail' ? 10 : 4;
      if (cab && !ecrit) $('#anTxt', el).value = msTexte('annulation', canal === 'mail' ? 'mail' : 'sms', p, { rdvs: futurs(), annules: new Set(choisis().map((r) => r.id)) });
      $('[data-ok] span', el).textContent = (k > 1 ? `Annuler ${k} rendez-vous` : 'Annuler le rendez-vous') + (cab && aiEcrit(canal) ? ' et prévenir' : '');
    };
    $$('[data-anp]', el).forEach((b) => b.onclick = () => { par = b.dataset.anp; $$('[data-anp]', el).forEach((x) => x.classList.toggle('on', x === b)); maj(); });
    if ($('#anSuite', el)) $('#anSuite', el).onchange = maj;
    $('#anCanal', el).onchange = (e) => { canal = e.target.value; maj(); };
    $('#anTxt', el).oninput = () => { ecrit = true; };
    $('[data-c]', el).onclick = () => m.close();
    maj();
    $('[data-ok]', el).onclick = async () => {
      const ids = new Set(choisis().map((r) => r.id)), txt = $('#anTxt', el).value.trim(), cible = AG.rdv.filter((r) => ids.has(r.id) && agActif(r)), avertir = par === 'cabinet' && p ? cible.filter((r) => r.date + r.heure >= mnt) : [];
      if (avertir.length && aiEcrit(canal) && !txt) return toast('Écrivez le message à envoyer.', 'err');
      $('[data-ok]', el).disabled = true;
      const motif = $('#anMotif', el).value.trim();
      agMarquerAnnules(cible.filter((r) => !avertir.includes(r)), par, undefined, motif);
      if (avertir.length) await aiAnnulerRdvs(avertir, { genre: 'annulation', motif, canaux: { [p.id]: canal }, textes: aiEcrit(canal) ? { [p.id]: txt } : {} }, agMoiNom());
      else await agEnregistrer();
      n = cible.length;
      m.close();
      toast(`${n > 1 ? n + ' rendez-vous annulés' : 'Rendez-vous annulé'}${avertir.length ? (canal === 'appel' ? ' : patient à appeler' : canal === 'aucun' ? ', patient non prévenu' : ` : ${AI_CANAUX[canal]} en cours d’envoi`) : ''}.`, 'ok');
      if (avertir.length && canal === 'sms') rpLimite();
    };
  });
}

function ouvrirSuiviAbsence(op) {
  let minuteur = null, vu = '';
  const coches = new Set();
  const m = modal({ title: 'Soins annulés : patients prévenus', wide: true, lieu: () => (trouver() ? ouvrirSuiviAbsence(op) : false), body: '<div id="asCorps"></div>', onClose: () => { clearInterval(minuteur); aiRafraichir(); },
    footer: icoBtn('data-asenv="sms"', 'sms', 'Envoyer un SMS aux patients cochés') + icoBtn('data-asenv="mail"', 'mail', 'Envoyer un e-mail aux patients cochés') + icoBtn('data-asimp', 'imprimer', 'Imprimer la liste, ou les patients cochés') + '<button class="btn" data-ret>Rétablir les rendez-vous…</button><span style="flex:1"></span><button class="btn primary" data-c>Fermer</button>' });
  const el = m.el, trouver = () => aiOperations().find((y) => y.op === op);
  const dessiner = () => {
    const x = trouver();
    $('[data-ret]', el).hidden = !x;
    const joindre = x ? x.patients.filter((g) => g.etat.appel && g.p && aiCanaux(g.p).some(aiEcrit)) : [];
    if (!x) { $('#asCorps', el).innerHTML = '<p class="muted">Plus aucun rendez-vous annulé ici.</p>'; return; }
    const ordre = { non: 0, echec: 0, cours: 1, envoye: 2, efface: 3 };
    const html = `<p><b>${esc(aiTitre(x))}</b> : ${x.rdvs.length} rendez-vous annulé${aiS(x.rdvs.length)}${x.par ? ', par ' + esc(x.par) : ''}.</p>
      ${x.appels ? `<div class="notice warn"><span><b>${x.appels} patient${aiS(x.appels)} à appeler.</b> Cochez « Prévenu » après l’appel.</span>${joindre.length ? ` <button type="button" class="btn sm primary" data-astous>${ico('sms', 14)}Écrire à ${joindre.length > 1 ? 'ces ' + joindre.length + ' patients' : 'ce patient'}</button>` : ''}</div>` : x.attente ? '<div class="notice info">Personne à appeler pour l’instant. Les SMS partent par le téléphone du cabinet.</div>' : `<div class="notice info">${x.sans ? `Plus personne à prévenir (${x.sans} non prévenu${aiS(x.sans)}, par choix).` : 'Tous les patients ont été prévenus.'}</div>`}
      <label class="check ai-tete"><input type="checkbox" data-lptout><span>Tout sélectionner <span class="muted small">pour les boutons SMS, e-mail et imprimer du bas</span></span></label>
      <div class="ai-liste suivi">${[...x.patients].sort((a, b) => ordre[a.etat.genre] - ordre[b.etat.genre]).map((g) => `<div class="ai-l"><input type="checkbox" data-lp="${esc(g.id)}" title="Sélectionner, pour les boutons du bas" aria-label="Sélectionner ce patient"><div class="ai-p"><b>${esc(agNomPatient(g.p))}</b> <span class="small">${g.p ? [g.p.tel, g.p.tel2].filter(Boolean).map((t) => agTelLien(g.p, t)).join(' ') : ''}</span>
          <div class="muted small">${g.rdvs.map((r) => esc(capitaliser(D.dayShort(r.date)) + ' ' + r.heure)).join(', ')}</div></div>
        <div class="ai-e"><span class="rp-h-et ${g.etat.genre}">${esc(g.etat.texte)}</span>${g.etat.detail ? `<div class="muted small">${esc(g.etat.detail)}</div>` : ''}</div>
        ${g.etat.appel || g.etat.main || g.etat.sans ? `<label class="check"><input type="checkbox" data-asp="${esc(g.id)}" ${g.etat.main ? 'checked' : ''}><span>Prévenu</span></label>` : ''}
        ${g.etat.appel && g.p ? aiCanaux(g.p).filter(aiEcrit).map((c) => `<button type="button" class="btn sm" data-asc="${c}|${esc(g.id)}">${c === 'sms' ? 'SMS' : 'E-mail'}</button>`).join('') : ''}
        ${g.p ? `<button type="button" class="btn sm" data-asn="${esc(g.id)}">Nouveau rendez-vous</button>` : ''}</div>`).join('')}</div>`;
    if (html === vu) return;
    vu = html;
    const haut = ($('.ai-liste', el) || {}).scrollTop || 0;
    $('#asCorps', el).innerHTML = html;
    $('.ai-liste', el).scrollTop = haut;
    const cases = $$('[data-lp]', el), tout = $('[data-lptout]', el), majTout = () => { const n = cases.filter((c) => c.checked).length; tout.checked = n > 0 && n === cases.length; tout.indeterminate = n > 0 && n < cases.length; };
    cases.forEach((c) => { c.checked = coches.has(c.dataset.lp); c.onchange = () => { if (c.checked) coches.add(c.dataset.lp); else coches.delete(c.dataset.lp); majTout(); }; });
    tout.onchange = () => { cases.forEach((c) => { c.checked = tout.checked; if (c.checked) coches.add(c.dataset.lp); else coches.delete(c.dataset.lp); }); };
    majTout();
    $$('[data-asp]', el).forEach((c) => c.onchange = async () => { const fini = aiPrevenu(op, c.dataset.asp, c.checked, agMoiNom()); dessiner(); await fini; });
    $$('[data-asc]', el).forEach((b) => b.onclick = async () => { b.disabled = true; const [c, id] = b.dataset.asc.split('|'); await aiRelancer(op, [id], c, agMoiNom()); dessiner(); rpLimite(); });
    if ($('[data-astous]', el)) $('[data-astous]', el).onclick = async (e) => { e.currentTarget.disabled = true; const n = await aiRelancer(op, joindre.map((g) => g.id), '', agMoiNom()); toast(`${n} message${aiS(n)} en cours d’envoi.`, 'ok'); dessiner(); rpLimite(); };
    $$('[data-asn]', el).forEach((b) => b.onclick = () => ouvrirCreneauLibre({ patientId: b.dataset.asn, praticienId: x.prat }));
  };
  dessiner();
  minuteur = setInterval(dessiner, 3000);
  $$('[data-asenv]', el).forEach((b) => b.onclick = async () => {
    const x = trouver(), c = b.dataset.asenv, l = x ? x.patients.filter((g) => coches.has(g.id)) : [], bon = l.filter((g) => g.p && aiCanaux(g.p).includes(c)), sans = l.filter((g) => !bon.includes(g)), quoi = c === 'sms' ? 'SMS' : 'e-mail';
    if (!l.length) return toast('Cochez les patients à prévenir.', 'alerte');
    if (!bon.length) return toast(c === 'sms' ? 'Pas de portable pour ces patients.' : 'Pas d’e-mail pour ces patients.', 'err');
    if (!await ask({ title: `Envoyer ${bon.length} ${quoi}${c === 'mail' ? aiS(bon.length) : ''} ?`, message: ['Message d’annulation, avec les rendez-vous concernés.', sans.length ? `<b>Sans ${c === 'sms' ? 'portable' : 'e-mail'} :</b> ${esc(sans.map((g) => agNomPatient(g.p)).join(', '))}` : ''].filter(Boolean).join('<br>'), ok: 'Envoyer' })) return;
    const n = await aiRelancer(op, bon.map((g) => g.id), c, agMoiNom(), true);
    toast(`${n} message${aiS(n)} en cours d’envoi.`, 'ok'); dessiner(); rpLimite();
  });
  $('[data-asimp]', el).onclick = () => { const x = trouver(); if (x) imprimerRdvCabinet('Rendez-vous annulés', x.patients.filter((g) => !coches.size || coches.has(g.id)).flatMap((g) => g.rdvs.map((r) => ({ r, p: g.p, etat: g.etat.texte }))).sort((a, b) => (a.r.date + a.r.heure).localeCompare(b.r.date + b.r.heure))); };
  $('[data-c]', el).onclick = () => m.close();
  $('[data-ret]', el).onclick = async () => {
    const x = trouver();
    if (!x) return;
    const n = x.patients.filter((g) => g.etat.genre === 'envoye' && !g.etat.main).length;
    const c = await choice({ title: 'Rétablir les rendez-vous ?', message: `Les rendez-vous à venir reprennent leur place, l’absence est retirée, et les messages pas encore partis ne partiront pas.${n ? `<br><b>${n} patient${aiS(n)}</b> ${n > 1 ? 'ont' : 'a'} déjà reçu l’annulation.` : ''}`,
      options: n ? [['oui', 'Rétablir et leur écrire que c’est maintenu', true], ['non', 'Rétablir sans leur écrire'], ['', 'Ne rien changer']] : [['non', 'Rétablir', true], ['', 'Ne rien changer']] });
    if (!c) return;
    const l = aiBilan(await aiRetablir(op, c === 'oui', agMoiNom()));
    m.close();
    rpLimite();
    if (l.length > 1) modal({ title: 'Rendez-vous rétablis', body: l.map((t) => `<p>${esc(t)}</p>`).join('') }); else toast(l[0], 'ok');
  };
}

// ---------------- Appli mobile : mêmes étapes ----------------
async function absencesMobile(d) {
  const qui = telQui(d);
  const court = (x) => ({ op: x.op, titre: aiTitre(x), couleur: couleurTitulaire(x.prat), nb: x.rdvs.length, par: x.par, appels: x.appels, attente: x.attente, sans: x.sans });
  const quand = (r) => capitaliser(D.dayShort(r.date)) + ' ' + r.heure;
  const rafraichir = () => { if (!document.querySelector('.overlay:not([hidden])')) aiRafraichir(); };
  if (d.action === 'absListe') return { ops: aiOperations().map(court), praticiens: agPraticiens().map((t) => ({ id: t.id, nom: nomCourt(t) })), motifs: aiMotifs(), heures: aiHeures(), modele: msModele('absence', 'sms'), today: D.today() };
  if (d.action === 'absPrevoir') {
    const o = d.periode || {}, err = aiVerifier(o);
    if (err) throw new Error(err);
    const groupes = aiParPatient(aiRdv(o)).map((g) => ({ ...g, canal: (d.canaux || {})[g.id] || aiCanalDefaut(g.p) })), exclus = new Set(d.exclus || []);
    const actifs = groupes.map((g) => ({ ...g, rdvs: g.rdvs.filter((r) => !exclus.has(r.id)) })).filter((g) => g.rdvs.length), ex = actifs.find((g) => g.p && aiEcrit(g.canal));
    return { titre: `${agNomPrat(o.prat)}, ${D.range(o.du, o.au)}`, avertissements: aiAvertissements(o, actifs),
      exemple: ex ? { nom: agNomPatient(ex.p), texte: aiMessage('absence', ex.canal, d.modele, ex.p, ex.rdvs, new Set(actifs.flatMap((g) => g.rdvs.map((r) => r.id)))) } : null,
      patients: groupes.map((g) => ({ id: g.id, nom: agNomPatient(g.p), canal: g.canal, canaux: aiCanaux(g.p).map((c) => [c, AI_CANAUX[c]]), rdvs: g.rdvs.map((r) => ({ id: r.id, txt: quand(r) })) })) };
  }
  if (d.action === 'absValider') {
    const o = d.periode || {};
    const r = await aiAnnuler({ ...o, bloquer: !!o.bloquer, motif: String(o.motif || '').slice(0, 60), ids: Array.isArray(d.ids) ? d.ids : [], canaux: d.canaux || {}, modele: String(d.modele || '') }, qui);
    toast(`📱 ${qui} : absence de ${agNomPrat(o.prat)}, ${r.rdv} rendez-vous annulé${aiS(r.rdv)}.`, 'ok');
    rafraichir();
    return rpReponse({ ok: true, ...r }, AG.envois.filter((e) => e.annulation === r.op && e.type === 'sms').map((e) => e.id));
  }
  const x = aiOperations().find((y) => y.op === d.op);
  if (d.action === 'absSuivi') return !x ? { fini: true } : { ...court(x), patients: x.patients.map((g) => ({ id: g.id, nom: agNomPatient(g.p), tels: g.p ? [g.p.tel, g.p.tel2].filter(Boolean) : [], rdvs: g.rdvs.map(quand), genre: g.etat.genre, etat: g.etat.texte, detail: g.etat.detail || '', appel: !!g.etat.appel, main: !!g.etat.main, parMain: !!g.etat.parMain, sms: ['cours', 'echec'].includes(g.etat.genre) && AG.envois.some((e) => e.annulation === x.op && e.patientId === g.id && e.type === 'sms' && !e.maintien) })) };
  if (!x) throw new Error('Annulation introuvable (déjà rétablie ?).');
  if (d.action === 'absPrevenu') { await aiPrevenu(d.op, d.patientId, !!d.oui, qui); return { ok: true }; }
  if (d.action === 'absSms') return aiSmsMain(d.op, d.patientId, d.oui !== false, qui);
  if (d.action === 'absRetablir') {
    const r = await aiRetablir(d.op, !!d.prevenir, qui);
    toast(`📱 ${qui} : ${r.rdv} rendez-vous rétabli${aiS(r.rdv)} (${agNomPrat(x.prat)}).`, 'ok');
    rafraichir();
    return { ok: true, bilan: aiBilan(r) };
  }
  throw new Error('Requête inconnue.');
}
