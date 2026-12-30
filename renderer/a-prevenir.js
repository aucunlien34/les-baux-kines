// Les Baux Kinés — Rappels › « À prévenir »
// Tout ce qui attend, en une seule liste rangée par groupes (« Absence Jules le 12/07/27 », « Rappels du… ») ; filtre SMS, e-mails, secrétariat.
// Une ligne par patient : son SMS et son e-mail pour le même rendez-vous sont réunis (séparés si un filtre est choisi).
// • Envoyer maintenant (l'autre moyen est proposé ensuite), ne pas envoyer, ou déjà prévenu par le secrétariat (en personne, par téléphone).
// • Un SMS parti reste ici jusqu'à son accusé de réception (remise.js).
// • Une ligne réglée quitte la liste et se retrouve dans « Archive rappels », sous le même groupe.
'use strict';

const RPT = { cat: '', raison: '', coches: new Set(), signe: '', plis: new Map() }; // plis : groupe -> ouvert ?
const RPT_CATS = [['', 'Tous', 'people'], ['sms', 'SMS', 'sms'], ['mail', 'E-mails', 'mail'], ['tel', 'Secrétariat', 'appel']];

// Raison d'une ligne : filtre en haut de la colonne
const rpRaisonEnvoi = (e) => (e.maintien ? 'Rendez-vous maintenu' : e.annulation ? 'Annulation kiné' : e.genre === 'annulation' ? 'Annulation patient' : e.genre === 'deplacement' ? 'Déplacement' : e.genre === 'ce' ? 'Nouveau rdv' : e.genre === 'rappel' || e.rdvId ? 'Rappel rdv' : e.genre === 'ordo' ? 'Ordonnance' : e.test ? 'Test' : e.rdvs || e.nbRdv ? 'Liste des rdv' : 'Message');
// Groupe d'une ligne, le même dans « À prévenir » et dans l'archive. x : { op, e, r } ; ops : Map des annulations (aiOperations)
const rpJJ = (d) => D.fr(d).replace(/\d\d(\d\d)$/, '$1');
function rpTitreAbsence(o) {
  const abs = S.data.absences.filter((a) => a.annulationId === o.op), du = [o.du, ...abs.map((a) => a.debut)].sort()[0], au = [o.au, ...abs.map((a) => a.fin)].sort().pop();
  return `Absence ${nomCourt(P.get(o.prat))} ${du === au ? 'le ' + rpJJ(du) : 'du ' + rpJJ(du) + ' au ' + rpJJ(au)}`;
}
const rpEstAbsence = (o) => o.patients.length > 1 || S.data.absences.some((a) => a.annulationId === o.op) || AG.rdv.some((r) => r.type === 'perso' && r.annulationId === o.op);
function rpGroupe({ op, e, r }, ops) {
  if (op && !(e && e.maintien)) { const o = ops.get(op); return o && rpEstAbsence(o) ? { cle: 'op|' + op, titre: rpTitreAbsence(o), ordre: '0' + o.du + op, o } : { cle: 'annul', titre: 'Annulations', ordre: '1' }; }
  if (e && e.maintien) return { cle: 'maintien', titre: 'Rendez-vous maintenus', ordre: '2' };
  const date = r ? r.date : e && rpRaisonEnvoi(e) === 'Rappel rdv' && e.rdvQuand ? e.rdvQuand.slice(0, 10) : '';
  return date ? { cle: 'r|' + date, titre: `Rappels du ${D.dayShort(date).split(' ')[0].toLowerCase()} ${rpJJ(date)}`, ordre: '4' + date } : { cle: 'autres', titre: 'Autres messages', ordre: '3' };
}
const rpOps = () => new Map(aiOperations().map((o) => [o.op, o]));
// Peu de lignes : groupes ouverts d'office ; sinon repliés, sauf choix fait d'un clic
const rpOuvert = (plis, cle, nb) => (plis.has(cle) ? plis.get(cle) : nb <= 15);
const rpTeteGroupe = (g, attr, ouvert, compte) => `<button type="button" class="rp-plier" ${attr}="${esc(g.cle)}" aria-expanded="${ouvert}"><span class="rp-fl">▸</span><b>${esc(g.titre)}</b><span class="rp-g-n">${esc(compte)}</span></button>${g.o ? `<button type="button" class="btn sm" data-rpop="${esc(g.o.op)}" title="Tous les patients de cette absence, ou rétablir les rendez-vous">Ouvrir</button>` : ''}`;
// { cle, cat, raison, type 'rappel' | 'annul' | 'envoi', p, nom, quand, sous, etat, tri, r | op + rdvs | e }
function rpTaches() {
  const rg = rpReglages(), out = [], t = Date.now(), ops = rpOps();
  const jour = (r) => `${capitaliser(D.dayShort(r.date))} ${r.heure}`;
  const deRdv = (r, p) => ({ type: 'rappel', r, p, nom: agNomPatient(p), quand: jour(r), raison: 'Rappel rdv', sous: nomCourt(P.get(r.praticienId)), tri: r.date + r.heure });
  const deEnvoi = (e, cat) => ({ cle: cat + '|' + e.id, cat, type: 'envoi', e, p: agPatient(e.patientId), nom: e.patientNom || '', quand: `${D.fr(agLocal(e.le).slice(0, 10)).slice(0, 5)} à ${agLocal(e.le).slice(11, 16)}`,
    raison: rpRaisonEnvoi(e), sous: 'message demandé', texte: e.texte || '', tri: '0' + e.le, op: e.annulation || '', ...duGroupe(e) });
  // Message d'annulation : la ligne montre les rendez-vous annulés
  const quandAnnul = (l) => ({ quand: jour(l[0]) + (l.length > 1 ? ` (+ ${l.length - 1})` : ''), sous: nomCourt(P.get(l[0].praticienId)), tri: '0' + l[0].date + l[0].heure });
  const duGroupe = (e) => { const o = !e.maintien && ops.get(e.annulation), g = o && o.patients.find((y) => y.id === e.patientId); return g ? { ...quandAnnul(g.rdvs), rdvs: g.rdvs } : {}; };
  if (rg.sms) {
    const prevus = rpPrevus(t);
    for (const x of rpPaquetsSms().items) {
      if (x.fait) continue;
      const h = prevus.get(x.r.id), n = Number(x.r.rappelSmsEssais) || 0;
      out.push({ ...deRdv(x.r, x.p), cle: 'sms|' + x.r.id, cat: 'sms', etat: x.r.rappelSmsErreur ? `échec (${x.r.rappelSmsErreur}), nouvel essai` : x.libere && !(h > t + 5000) ? 'en cours d’envoi' : `vers ${h ? rpHeureDe(h) : x.heurePaquet}${rpAvecQui(x)}`, alerte: n > 0 });
    }
  }
  for (const x of rpEnvoisSms()) { const e = rpObjet(x.id); out.push({ ...deEnvoi(e, 'sms'), etat: e.rappelSmsErreur ? `échec (${e.rappelSmsErreur}), nouvel essai` : depAttente(e) && Date.parse(e.smsApres || '') > t ? 'part dans une minute' : 'en attente du téléphone', alerte: !!e.rappelSmsErreur }); }
  // Partis, pas encore remis
  for (const x of rmListe()) { const l = { remise: rmEtat(x), etat: rmTexte(x), alerte: rmEtat(x) === 'inconnue' }; out.push(x.type === 'sms' ? { ...deEnvoi(x, 'sms'), ...l } : { ...deRdv(x, agPatient(x.patientId)), cle: 'sms|' + x.id, cat: 'sms', ...l }); }
  if (rg.mail) for (const x of rpAEnvoyer('mail')) if (!x.fait && x.contact) out.push({ ...deRdv(x.r, x.p), cle: 'mail|' + x.r.id, cat: 'mail', etat: rpMinutes(new Date()) >= agMin(rg.heure || '10:00') ? 'en cours d’envoi' : 'à ' + rg.heure });
  for (const e of AG.envois) if (e.type === 'mail' && !e.rappelMail && !e.erreur && !e.sans) out.push({ ...deEnvoi(e, 'mail'), etat: 'en cours d’envoi' });
  for (const x of rpNonAvertis()) out.push({ ...deRdv(x.r, x.p), cle: 'tel|' + x.r.id, cat: 'tel', etat: x.raison });
  for (const o of ops.values()) for (const g of o.patients) if (g.etat.appel) out.push({ cle: 'tel|' + o.op + '|' + g.id, cat: 'tel', type: 'annul', op: o.op, rdvs: g.rdvs, r: g.rdvs[0], p: g.p, nom: agNomPatient(g.p),
    ...quandAnnul(g.rdvs), raison: 'Annulation kiné', etat: g.etat.genre === 'echec' ? g.etat.texte + (g.etat.detail ? ' (' + g.etat.detail + ')' : '') : 'à annoncer', alerte: g.etat.genre === 'echec' });
  // Rétabli alors que le patient avait été averti de l'annulation
  for (const m of aiMaintiens()) out.push({ ...quandAnnul(m.rdvs), cle: 'tel|' + m.id, cat: 'tel', type: 'maintien', m, rdvs: m.rdvs, r: m.rdvs[0], p: m.p, nom: agNomPatient(m.p), raison: 'Rendez-vous maintenu', etat: m.echec ? 'message en échec : à annoncer' : 'à annoncer', alerte: m.echec });
  for (const x of out) x.groupe = rpGroupe(x.type === 'maintien' ? { e: { maintien: true } } : x, ops);
  return out.sort((a, b) => a.groupe.ordre.localeCompare(b.groupe.ordre) || a.tri.localeCompare(b.tri));
}
// Lignes affichées : une par patient et par rendez-vous. x.taches : ce qui attend pour elle (SMS, e-mail, secrétariat)
function rpLignes(cat, tout = rpTaches()) {
  if (cat) return tout.filter((x) => x.cat === cat).map((x) => ({ ...x, taches: [x] }));
  const l = new Map();
  for (const x of tout) {
    const pid = (x.p || {}).id || x.nom, k = x.type === 'rappel' ? 'r|' + x.r.id : x.type === 'maintien' ? x.cle : x.op && !(x.e && x.e.maintien) ? 'a|' + x.op + '|' + pid : 'e|' + pid + '|' + x.e.texte;
    if (l.has(k)) l.get(k).taches.push(x); else l.set(k, { ...x, taches: [x] });
  }
  return [...l.values()];
}
const rpPourCanal = (x, canal) => (x.taches || []).find((t) => t.cat === canal) || (x.taches || [x])[0];
// Contenu de la liste, sous une forme comparable : elle n'est redessinée que si quelque chose a changé
const rpSigne = () => JSON.stringify([rpTaches().map((x) => x.cle + x.etat), rpCompteur(), rpAppliRepond(), RPX.derniereErreur, rmPannes().map((x) => [x.sim, x.n])]);

// ---------------- Envoyer ----------------
const rpMailPret = () => { const c = rpCompte(); return !!(c.host && c.from); };
const rpPossible = (x, canal) => !!x.p && (canal === 'mail' ? rpMailOk(x.p.email) && rpMailPret() : !!rpMobile(x.p));
// Peut-on écrire à ce patient par ce moyen ? Sinon, pourquoi
const rpPeut = (x, canal) => ((x.type === 'envoi' && x.cat === canal) || rpPossible(x, canal)) && (x.cat === canal || x.cat === 'tel' || !x.p || !rpAutreFait(x, canal));
// Le contact manque : il est demandé au clic, puis le message part
const rpASaisir = (x, canal) => !!x.p && !rpPeut(x, canal) && ctSaisissables(x.p).includes(canal) && (x.cat === canal || x.cat === 'tel' || !rpAutreFait(x, canal));
const rpMeme = (a, b) => a.type === b.type && (a.type === 'envoi' ? a.e.id === b.e.id : a.type === 'annul' ? a.op === b.op && (a.p || {}).id === (b.p || {}).id : a.type === 'maintien' ? a.m.id === b.m.id : a.r.id === b.r.id);
function rpPourquoiPas(x, canal) {
  if (x.p && x.cat !== canal && x.cat !== 'tel' && rpPossible(x, canal)) return (canal === 'sms' ? 'SMS' : 'E-mail') + ' déjà envoyé ou en attente';
  return canal === 'sms' ? 'Pas de portable' : x.p && rpMailOk(x.p.email) ? 'Compte e-mail non réglé sur ce PC' : 'Pas d’e-mail';
}
// Un message par un autre moyen (ou pour un patient à appeler) ; plus : en plus de celui qui attend déjà
async function rpEcrire(x, canal, plus) {
  const qui = agMoiNom(), rg = rpReglages();
  if (x.type === 'annul') { if (!await aiRelancer(x.op, [x.p.id], canal, qui, true, plus)) throw new Error('Message non envoyé.'); return ''; }
  if (x.type === 'maintien') {
    const e = aiEnvoi(canal, x.p, msTexte('maintien', canal, x.p, { rdvs: x.rdvs }), qui, { annulation: x.m.op || x.m.id, maintien: true, maintienId: x.m.id, nb: x.rdvs.length, sujet: msTexte('maintien', 'sujet', x.p, { rdvs: x.rdvs }) });
    if (canal === 'mail') aiFile([e.id]);
    await agEnregistrer();
    aiEnvoyerMails().catch(() => {});
    return canal === 'sms' ? e.id : '';
  }
  if (x.type === 'rappel') return (await rpEnvoyerListe(x.p, canal === 'sms' ? 'cabinetSms' : 'cabinetMail', rpTexte(canal === 'sms' ? rg.modeleSms : rg.modeleMail, x.r), qui, '', x.r)).id || '';
  if (!x.p) throw new Error('Patient introuvable.');
  const e = aiEnvoi(canal, x.p, x.e.texte, qui, { ...(x.e.annulation ? { annulation: x.e.annulation, nb: x.e.nb } : {}), ...(x.e.maintien ? { maintien: true, ...(x.e.maintienId ? { maintienId: x.e.maintienId } : {}) } : {}), ...(x.e.rdvId ? { rdvId: x.e.rdvId, rdvQuand: x.e.rdvQuand } : {}), ...Object.fromEntries(['genre', 'pourRdv', 'rdvs', 'nbRdv', 'ancien'].filter((k) => x.e[k]).map((k) => [k, x.e[k]])), sujet: x.e.sujet || (x.e.annulation ? AI_SUJET : RP_SUJET_LISTE) });
  if (canal === 'mail') aiFile([e.id]);
  await agEnregistrer();
  aiEnvoyerMails().catch(() => {});
  return canal === 'sms' ? e.id : '';
}
// L'autre moyen a-t-il déjà servi (ou va-t-il servir) pour cette ligne ?
function rpAutreFait(x, canal) {
  if (x.type === 'rappel') return !!(canal === 'mail' ? x.r.rappelMail : x.r.rappelSms) || !!rpEnvoiManuel(x.r, canal);
  const op = x.type === 'annul' ? x.op : x.e.annulation;
  return AG.envois.some((e) => e.type === canal && e.patientId === x.p.id && !e.sans && !e.erreur && (op ? e.annulation === op && !!e.maintien === !!(x.e && x.e.maintien) : e.texte === (x.e || {}).texte));
}
const rpPl = (n, mot) => `${n} ${mot}${n > 1 && mot !== 'SMS' ? 's' : ''}`;
async function rpEnvoyerTaches(l0, canal) {
  const l = l0.filter((x) => rpPeut(x, canal)), refus = l0.filter((x) => !l.includes(x)), noms = (y) => esc([...new Set(y.map((x) => x.nom))].join(', '));
  if (!l.length) { toast(rpPourquoiPas(l0[0], canal) + '.', 'err'); return false; }
  if (canal === 'mail' && !await mpcPret()) return false;
  const sms = canal === 'sms' ? l : [], mails = canal === 'mail' ? l : [];
  const encore = sms.filter((x) => x.remise);
  if ((l0.length > 1 || encore.length) && !await ask({ title: encore.length === l.length ? 'Renvoyer le SMS ?' : 'Envoyer maintenant ?', message: `<b>${rpPl(l.length, canal === 'sms' ? 'SMS' : 'e-mail')}</b>.${encore.length ? `<br><b>Déjà parti, remise pas confirmée</b> : ${noms(encore)}. Le patient peut le recevoir deux fois.` : ''}${refus.length ? `<br><b>Envoi impossible, ou déjà fait :</b> ${noms(refus)}` : ''}`, ok: encore.length === l.length ? 'Renvoyer' : 'Envoyer' })) return false;
  // SMS déjà dans la file : passés devant
  const file = sms.filter((x) => x.cat === 'sms' && !x.remise), neufs = [];
  if (file.length) await rpForcer(file.map((x) => (x.e || x.r).id));
  let nMail = 0, err = '';
  const ecrire = async (x, canal, plus) => { try { const id = await rpEcrire(x, canal, plus); if (id) neufs.push(id); if (canal === 'mail') nMail++; } catch (e) { err = e.message; } };
  // Renvoi : un nouveau SMS, suivi à la place du premier
  for (const x of encore) { const n = neufs.length; await ecrire(x, 'sms'); const o = neufs.length > n && rpObjet((x.e || x.r).id); if (o) { rmClasser(o); await agEnregistrer(); } }
  for (const x of sms.filter((y) => y.cat !== 'sms')) await ecrire(x, 'sms', x.cat === 'mail'); // en plus de l’e-mail qui attend
  for (const x of mails) { if (x.type === 'envoi' && x.cat === 'mail') { aiFile([x.e.id]); aiEnvoyerMails().catch(() => {}); nMail++; } else await ecrire(x, 'mail', x.cat === 'sms'); }
  const nSms = file.length + neufs.length + sms.filter((x) => x.type === 'annul').length;
  if (err) toast(err, 'err');
  else if (nSms || nMail) toast([nSms ? `${rpPl(nSms, 'SMS')} confié${nSms > 1 ? 's' : ''} au Tel SMS` : '', nMail ? `${rpPl(nMail, 'e-mail')} envoyé${nMail > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') + '.', 'ok');
  if (neufs.length || sms.some((x) => x.type === 'annul')) rpLimite();
  return true;
}

// ---------------- Ne pas envoyer, ou traité ----------------
// moyen, pour un patient traité : 'pers' (en personne) ou 'tel' (par téléphone). Rend la fonction qui remet tout comme avant
async function rpClasser(l, quoi, moyen = 'tel') {
  const now = agNow(), qui = agMoiNom(), rg = rpReglages(), traite = quoi === 'traite', avant = [], garder = (o, coll) => { if (!avant.some((x) => x.o.id === o.id)) avant.push({ coll, o: JSON.parse(JSON.stringify(o)) }); };
  const annulation = (rdvs) => { for (const r of rdvs) { garder(r, 'rdv'); delete r.absMoyen2; if (traite) { r.absPrevenu = now; r.absMoyen = moyen; delete r.absSans; } else { r.absSans = now; delete r.absPrevenu; delete r.absMoyen; } r.modifiePar = qui; r.maj = now; } };
  // Message lié à un rendez-vous (déplacé, ajouté, annulé) : le rendez-vous aussi est noté prévenu
  const prevenuDe = (e) => {
    const r = ['deplacement', 'ce', 'annulation'].includes(e.genre) && AG.rdv.find((y) => y.id === (e.rdvId || e.pourRdv));
    if (!r || (e.genre === 'annulation') === agActif(r)) return;
    if (!agActif(r)) return annulation([r]);
    garder(r, 'rdv'); r.depPrevenu = { quand: r.date + r.heure, le: now, moyen, par: qui }; r.maj = now;
  };
  const oterEnvois = (es) => { for (const e of es) { garder(e, 'envois'); AG.supprimes[e.id] = now; } AG.envois = AG.envois.filter((e) => !es.includes(e)); };
  for (const x of l) {
    if (x.type === 'maintien') { for (const r of AG.rdv) if (r.maintenu && r.maintenu.id === x.m.id) { garder(r, 'rdv'); r.maintenu = { ...r.maintenu, fait: traite ? moyen : 'sans', faitLe: now, par: qui }; r.maj = now; } continue; }
    if (x.type === 'annul') { oterEnvois(AG.envois.filter((e) => e.annulation === x.op && e.patientId === x.p.id && !e.maintien && !e.rappelSms && !e.rappelMail)); annulation(AG.rdv.filter((r) => r.annulationId === x.op && r.patientId === x.p.id)); continue; }
    if (x.type === 'envoi') {
      const e = rpObjet(x.e.id);
      if (!e) continue;
      // SMS parti sans accusé : il n'est plus suivi ; patient prévenu autrement : noté
      if (rmEnvoi(e)) {
        garder(e, 'envois'); rmClasser(e);
        if (traite) { if (e.annulation && !e.maintien) annulation(AG.rdv.filter((r) => r.annulationId === e.annulation && r.patientId === e.patientId)); else { e.remiseMoyen = moyen; prevenuDe(e); } }
        continue;
      }
      if (e.rappelSms || e.rappelMail) continue; // parti entre-temps
      if (e.annulation && !e.maintien) { oterEnvois([e]); annulation(AG.rdv.filter((r) => r.annulationId === e.annulation && r.patientId === e.patientId)); } else { garder(e, 'envois'); e.sans = now; if (traite) { e.traite = true; e.traiteMoyen = moyen; prevenuDe(e); } e.maj = now; }
      continue;
    }
    const r = AG.rdv.find((y) => y.id === x.r.id);
    if (!r) continue;
    garder(r, 'rdv');
    const q = r.date + r.heure, autre = x.cat === 'sms' ? 'mail' : 'sms';
    if (traite) Object.assign(r, { rappelTraite: q, rappelTraiteMoyen: moyen, rappelTraitePar: qui, rappelRetire: q });
    else if (x.remise && r.rappelSms) rmClasser(r);
    else if (x.cat === 'tel') r.rappelEfface = q;
    else if (rg[autre] && (autre === 'mail' ? rpMailOk(x.p.email) : rpMobile(x.p)) && !rpRetire(r, autre)) r.rappelSans = { ...(r.rappelSans || {}), [x.cat]: q };
    else r.rappelRetire = q;
    r.rappelClasseLe = now; r.rappelTraitePar = qui; // historique du rendez-vous
    delete r.smsForce;
    r.maj = now;
  }
  await agEnregistrer();
  return async () => {
    const n = agNow();
    for (const { coll, o } of avant) {
      const i = AG[coll].findIndex((y) => y.id === o.id), nv = { ...o, maj: n };
      if (i >= 0) AG[coll][i] = nv; else if (coll === 'envois') { nv.id = 'en' + uid(); AG.envois.push(nv); if (nv.type === 'mail') aiFile([nv.id]); } // l'ancien reste supprimé pour les autres PC
    }
    await agEnregistrer();
    rpCompteurs();
    aiEnvoyerMails().catch(() => {});
  };
}

// ---------------- Écran ----------------
const rpNon = (cat) => (cat === 'sms' || cat === 'mail' ? 'Ne pas envoyer' : 'Ne pas prévenir');
// Au survol d'une icône : d'abord le numéro ou l'e-mail du patient
const rpContact = (x, c) => { const p = x && x.p, t = p && (c === 'mail' ? String(p.email || '').trim() : p.tel || p.tel2 ? agContactTitre(p, c) : ''); return t ? t + ' · ' : ''; };
// Rendez-vous d'une ligne (celui du message, sinon) : ouvert d'un clic sur sa date
const rpRdvDe = (x) => { const e = x.e || x.envoi; return x.r || (x.rdvs || x.annules || [])[0] || (e && (AG.rdv.find((r) => r.id === (e.rdvId || e.pourRdv)) || (e.maintienId && AG.rdv.find((r) => (r.maintenu || {}).id === e.maintienId)) || (e.annulation && AG.rdv.find((r) => r.annulationId === e.annulation && r.patientId === e.patientId)))) || null; };
// Une icône par colonne, alignée sous son titre : SMS, e-mail, secrétariat (en personne, par téléphone), corbeille. x : la ligne ; sans x, les lignes cochées
function rpBoutons(cat, x) {
  const attr = (k) => (x ? `data-rpa="${k}|${esc(x.cle)}"` : `data-rpg="${k}"`), qui = x ? '' : 'Patients cochés : ';
  const td = (k, dessin, titre, non = false, plus = '') => `<td class="as-b"><button type="button" class="pv-b ${plus}" ${attr(k)} ${non ? 'disabled' : ''} title="${esc(qui + titre)}" aria-label="${esc(qui + titre)}">${dessin}</button></td>`;
  return ['sms', 'mail'].map((c) => { const y = x && rpPourCanal(x, c), saisir = !!x && rpASaisir(y, c), non = !!x && !saisir && !rpPeut(y, c); return td(c, pvIcone(c, '', 24), saisir ? (c === 'sms' ? 'Pas de portable : le saisir' : 'Pas d’e-mail : le saisir') : non ? rpContact(x, c) + rpPourquoiPas(y, c) : rpContact(x, c) + (c === 'sms' ? (y && y.remise ? 'renvoyer le SMS' : 'envoyer un SMS maintenant') : 'envoyer un e-mail maintenant'), non); }).join('')
    + ['pers', 'tel'].map((c) => td(c, pvIcone(c, '', 24), (c === 'tel' ? rpContact(x, c) : '') + 'déjà prévenu ' + (c === 'pers' ? 'en personne' : 'par téléphone'))).join('')
    + td('sans', ico('corbeille', 22), x ? rpNon(cat) : rpNon(cat) + ' (sans coche : toute la liste)', false, 'as-x');
}
function rpRenderPrevenir(box, apres) {
  const rg = rpReglages(), tout = rpTaches(), cat = RPT.cat, deCat = rpLignes(cat, tout), raisons = [...new Set(deCat.map((x) => x.raison))].sort((x, y) => x.localeCompare(y));
  const nb = (k) => (k ? tout.filter((x) => x.cat === k).length : rpLignes('', tout).length);
  RPT.signe = rpSigne();
  if (RPT.raison && !raisons.includes(RPT.raison)) RPT.raison = '';
  const lignes = () => rpLignes(RPT.cat).filter((x) => !RPT.raison || x.raison === RPT.raison), l = deCat.filter((x) => !RPT.raison || x.raison === RPT.raison), cles = new Set(l.map((x) => x.cle));
  for (const k of [...RPT.coches]) if (!cles.has(k)) RPT.coches.delete(k);
  const groupes = new Map();
  for (const x of l) { if (!groupes.has(x.groupe.cle)) groupes.set(x.groupe.cle, { ...x.groupe, l: [] }); groupes.get(x.groupe.cle).l.push(x); }
  const resteOp = (op) => new Set(tout.filter((x) => x.op === op && !(x.e && x.e.maintien)).map((x) => (x.p || {}).id || x.nom)).size;
  const compte = (g) => (g.o ? `${resteOp(g.o.op)} sur ${g.o.patients.length} à prévenir` : `${g.l.length} à prévenir`);
  const inactif = { '': !rg.sms && !rg.mail, sms: !rg.sms, mail: !rg.mail, tel: !rg.sms && !rg.mail }[cat];
  const la = rpAilleurs();
  const appli = () => `<div class="notice info">${la ? `<b>Appli SMS du cabinet</b> : connectée à ${esc(la.nom)}.` : RPX.smsApp ? `<b>Appli SMS du cabinet</b>${RPX.smsApp.version ? ' (version ' + esc(RPX.smsApp.version) + ')' : ''} : ${rpAppliRepond() ? 'connectée' : 'ne répond pas'}, dernier contact à ${esc(agLocal(RPX.smsApp.vu).slice(11, 16))}.${smsAppliEnRetard(RPX.smsApp.version || '1.2') ? ` <b>Version ${esc(S.info.smsAppli)} à installer</b> : ${RPX.smsApp.version ? 'touchez la notification sur le téléphone' : 'une fois par le QR code, puis elle se mettra à jour seule'}.` : ''}` : 'Appli SMS du cabinet pas encore connectée à ce PC.'} ${rpBoutonsAppli(false)}</div>`;
  const erreur = RPX.derniereErreur ? `<b style="color:var(--danger)">Dernière erreur : ${esc(RPX.derniereErreur)}</b>` : '';
  const infos = cat === 'mail' && rg.mail ? `<div class="notice ${mpcInfoHTML().classe}">${mpcInfoHTML().html}${erreur ? '<br>' + erreur : ''}</div>`
    : cat === 'sms' ? appli() + (rg.sms || nb('sms') ? rpFileHTML() : '')
    : !cat ? (nb('sms') && !rpAppliRepond() ? appli() : '') + (rg.mail && erreur ? `<div class="notice warn">${erreur}</div>` : '') : '';
  const etats = (x) => x.taches.map((t) => `<div class="small rp-et ${t.alerte ? 'rp-alerte' : 'muted'}">${cat ? '' : pvIcone(t.cat, '', 15)}<span>${esc(t.etat)}</span>${t.cat === 'sms' ? rpPuceSim(rpObjet(((t.e || t.r) || {}).id)) : ''}</div>`).join('');
  const haut = (box.closest('.body') || box).scrollTop;
  box.innerHTML = `
    ${cat === '' || cat === 'sms' ? rmPanneHTML() : ''}<div class="seg rp-cats" role="tablist">${RPT_CATS.map(([k, t, ic]) => `<button type="button" role="tab" aria-selected="${k === cat}" data-rpc="${k}" class="${k === cat ? 'on' : ''}">${ico(ic, 17)}${t}<span class="rp-nb ${nb(k) ? '' : 'zero'}">${nb(k)}</span></button>`).join('')}</div>
    ${infos}
    ${l.length ? `<table class="as-t rp-prev"><thead>
      <tr><th></th><th>Rendez-vous</th><th>Patient</th><th>Raison</th><th>SMS</th><th>E-mail</th><th colspan="2">Secrétariat</th><th>${rpNon(cat)}</th></tr>
      <tr class="as-tete"><td><input type="checkbox" data-rptout aria-label="Tout cocher"></td><td><span class="small" data-rpn></span></td><td>${icoBtn('data-rpg="imprimer"', 'imprimer', 'Imprimer la liste, ou les lignes cochées', 'sm')}</td>
        <td><select data-rpraison aria-label="Raison"><option value="">Tous (${deCat.length})</option>${raisons.map((k) => `<option value="${esc(k)}" ${k === RPT.raison ? 'selected' : ''}>${esc(k)} (${deCat.filter((x) => x.raison === k).length})</option>`).join('')}</select></td>${rpBoutons(cat)}</tr></thead><tbody>
      ${[...groupes.values()].map((g) => { const ouvert = rpOuvert(RPT.plis, g.cle, l.length); return `<tr class="rp-g"><td><input type="checkbox" data-rpgc="${esc(g.cle)}" aria-label="Cocher tout le groupe ${esc(g.titre)}"></td><td colspan="8"><div class="rp-g-t">${rpTeteGroupe(g, 'data-rpplier', ouvert, compte(g))}</div></td></tr>
      ${g.l.map((x) => `<tr class="rp-l" data-gr="${esc(g.cle)}" ${ouvert ? '' : 'hidden'}><td><input type="checkbox" data-rpt="${esc(x.cle)}" aria-label="Cocher ${esc(x.nom)}"></td><td class="nw">${agRdvLien(rpRdvDe(x), x.quand, x.p)}<div class="muted small">${esc(x.sous)}</div></td>
        <td>${agNomLien(x.p, x.nom)}${x.p ? `<div class="small">${cat === 'mail' ? esc(x.p.email || '') : [x.p.tel, x.p.tel2].filter(Boolean).map((t) => agTelLien(x.p, t)).join(' ')}</div>` : ''}${x.texte && x.type === 'envoi' && !x.rdvs ? `<div class="muted small rp-txt">${esc(x.texte.replace(/\s+/g, ' '))}</div>` : ''}</td>
        <td><b class="rp-raison">${esc(x.raison)}</b>${etats(x)}</td>${rpBoutons(cat, x)}</tr>`).join('')}`; }).join('')}</tbody></table>`
      : `<p class="muted">${inactif ? `Les rappels ${cat === 'mail' ? 'par e-mail ' : cat === 'sms' ? 'par SMS ' : ''}ne sont pas activés (menu <b>Envoi</b>).` : cat === 'tel' ? 'Personne à appeler.' : 'Rien en attente.'}</p>`}`;
  if (box.closest('.modal')) rpSimsTitre(box.closest('.modal'));
  (box.closest('.body') || box).scrollTop = haut;
  const refaire = () => { if (box.isConnected) rpRenderPrevenir(box, apres); rpCompteurs(); if (['agenda', 'home'].includes(S.view) && !AGV.selection && !AGX.deplacer) { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); } };
  const agir = async (quoi, liste) => {
    if (aiEcrit(quoi)) { if (await rpEnvoyerTaches(liste.map((x) => rpPourCanal(x, quoi)), quoi)) { liste.forEach((x) => RPT.coches.delete(x.cle)); refaire(); } return; }
    const secr = quoi === 'pers' || quoi === 'tel', remettre = await rpClasser(liste.flatMap((x) => x.taches), secr ? 'traite' : 'sans', secr ? quoi : 'tel'), n = liste.length, par = quoi === 'pers' ? 'en personne' : 'par téléphone', ecrit = aiEcrit(cat);
    refaire();
    toast(secr ? (n > 1 ? `${n} patients prévenus ${par}.` : `${liste[0].nom} : prévenu ${par}.`) : n > 1 ? (ecrit ? `${n} lignes ne partiront pas.` : `${n} patients ne seront pas prévenus.`) : `${liste[0].nom} : ${ecrit ? 'pas envoyé' : 'ne sera pas prévenu'}.`, 'ok', [['Annuler', async () => { await remettre(); refaire(); }]]);
  };
  // Une seule ligne : contact manquant demandé d'abord. Une fois saisi, elle a pu passer de « Secrétariat » à « SMS » ou « E-mails »
  const agirUn = async (quoi, x) => {
    if (aiEcrit(quoi) && rpASaisir(rpPourCanal(x, quoi), quoi)) {
      const p = await ctSaisir(x.p, quoi);
      if (!p) return;
      const y = rpLignes('').find((z) => z.taches.some((t) => x.taches.some((u) => rpMeme(t, u))));
      x = y || { ...x, p, taches: x.taches.map((t) => ({ ...t, p })) };
    }
    return agir(quoi, [x]);
  };
  const parti = () => { toast('Cette ligne vient d’être réglée.', 'alerte'); refaire(); };
  $$('[data-rpc]', box).forEach((b) => b.onclick = () => { RPT.cat = b.dataset.rpc; RPT.raison = ''; RPT.coches.clear(); rpRenderPrevenir(box, apres); });
  $$('[data-rpa]', box).forEach((b) => b.onclick = async () => { const i = b.dataset.rpa.indexOf('|'), x = lignes().find((y) => y.cle === b.dataset.rpa.slice(i + 1)); if (!x) return parti(); b.disabled = true; await agirUn(b.dataset.rpa.slice(0, i), x); if (b.isConnected) b.disabled = false; });
  $$('[data-rpplier]', box).forEach((b) => b.onclick = () => { const k = b.dataset.rpplier, o = b.getAttribute('aria-expanded') !== 'true'; RPT.plis.set(k, o); b.setAttribute('aria-expanded', o); $$('.rp-l', box).forEach((t) => { if (t.dataset.gr === k) t.hidden = !o; }); });
  $$('[data-rpop]', box).forEach((b) => b.onclick = () => ouvrirSuiviAbsence(b.dataset.rpop));
  if ($('[data-rpraison]', box)) $('[data-rpraison]', box).onchange = (e) => { RPT.raison = e.target.value; rpRenderPrevenir(box, apres); };
  // Cases : une par ligne, une par groupe, une pour tout
  const cases = $$('[data-rpt]', box), tete = $('[data-rptout]', box), deGroupe = (k) => cases.filter((c) => c.closest('tr').dataset.gr === k);
  const etat = (c, l1) => { const n = l1.filter((x) => x.checked).length; c.checked = n > 0 && n === l1.length; c.indeterminate = n > 0 && n < l1.length; return n; };
  const maj = () => { if (!tete) return; const n = etat(tete, cases); $$('[data-rpgc]', box).forEach((c) => etat(c, deGroupe(c.dataset.rpgc))); $('[data-rpn]', box).textContent = n ? `${n} coché${n > 1 ? 's' : ''}` : ''; };
  const noter = (c) => { if (c.checked) RPT.coches.add(c.dataset.rpt); else RPT.coches.delete(c.dataset.rpt); };
  const cocher = (l1, oui) => { l1.forEach((c) => { c.checked = oui; noter(c); }); maj(); };
  cases.forEach((c) => { c.checked = RPT.coches.has(c.dataset.rpt); c.onchange = () => { noter(c); maj(); }; });
  $$('[data-rpgc]', box).forEach((c) => c.onchange = () => cocher(deGroupe(c.dataset.rpgc), c.checked));
  if (tete) tete.onchange = () => cocher(cases, tete.checked);
  maj();
  $$('[data-rpg]', box).forEach((b) => b.onclick = async () => {
    const quoi = b.dataset.rpg, act = lignes(), choix = act.filter((x) => RPT.coches.has(x.cle));
    if (quoi === 'imprimer') return imprimerRdvCabinet(cat === 'tel' ? 'Patients à appeler' : 'Patients à prévenir', (choix.length ? choix : act).flatMap((x) => (x.rdvs || (x.r ? [x.r] : [])).map((r) => ({ r, p: x.p, etat: x.etat }))));
    if (!choix.length && quoi !== 'sans') return toast('Cochez les patients.', 'alerte');
    const liste = choix.length ? choix : act;
    if (quoi === 'sans' && liste.length > 1 && !await ask({ title: choix.length ? `Ne pas prévenir ces ${liste.length} patients ?` : 'Vider toute la liste ?', message: `<b>${liste.length} ligne${liste.length > 1 ? 's' : ''}</b> : ${aiEcrit(cat) ? 'ces messages ne partiront pas' : 'ces patients ne seront pas prévenus'}.`, ok: rpNon(cat), danger: true })) return;
    agir(quoi, liste);
  });
  if ($('[data-rmtest]', box)) $('[data-rmtest]', box).onclick = () => rpTestSms();
  if ($('[data-smsforcer]', box)) $('[data-smsforcer]', box).onclick = async () => { await rpForcer(rpRetenus().map(([id]) => id)); toast('Rappels passés devant.', 'ok'); if (box.isConnected) rpRenderPrevenir(box, apres); };
  if (apres) apres();
}
