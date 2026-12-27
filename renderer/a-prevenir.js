// Les Baux Kinés — Rappels › « À prévenir »
// Tout ce qui attend, en trois catégories : SMS, e-mails, secrétariat. Une ligne par message ou par patient à appeler.
// • Envoyer maintenant (l'autre moyen est proposé ensuite), ne pas envoyer, ou déjà prévenu par le secrétariat (en personne, par téléphone).
// • Une ligne réglée quitte la liste et se retrouve dans l'historique : envoyée, non envoyée ou traitée.
'use strict';

const RPT = { cat: '', raison: '', coches: new Set(), signe: '' };
const RPT_CATS = [['sms', 'SMS', 'sms'], ['mail', 'E-mails', 'mail'], ['tel', 'Secrétariat', 'appel']];

// Raison d'une ligne : filtre en haut de la colonne
const rpRaisonEnvoi = (e) => (e.maintien ? 'Rendez-vous maintenu' : e.annulation ? 'Annulation kiné' : e.genre === 'annulation' ? 'Annulation patient' : e.genre === 'deplacement' ? 'Déplacement' : e.genre === 'ce' ? 'Nouveau rdv' : e.genre === 'rappel' || e.rdvId ? 'Rappel rdv' : e.genre === 'ordo' ? 'Ordonnance' : e.test ? 'Test' : e.rdvs || e.nbRdv ? 'Liste des rdv' : 'Message');
// { cle, cat, raison, type 'rappel' | 'annul' | 'envoi', p, nom, quand, sous, etat, tri, r | op + rdvs | e }
function rpTaches() {
  const rg = rpReglages(), out = [], t = Date.now();
  const jour = (r) => `${capitaliser(D.dayShort(r.date))} ${r.heure}`;
  const deRdv = (r, p) => ({ type: 'rappel', r, p, nom: agNomPatient(p), quand: jour(r), raison: 'Rappel rdv', sous: nomCourt(P.get(r.praticienId)), tri: r.date + r.heure });
  const deEnvoi = (e, cat) => ({ cle: cat + '|' + e.id, cat, type: 'envoi', e, p: agPatient(e.patientId), nom: e.patientNom || '', quand: `${D.fr(agLocal(e.le).slice(0, 10)).slice(0, 5)} à ${agLocal(e.le).slice(11, 16)}`,
    raison: rpRaisonEnvoi(e), sous: 'message demandé', texte: e.texte || '', tri: '0' + e.le });
  if (rg.sms) {
    const prevus = rpPrevus(t);
    for (const x of rpPaquetsSms().items) {
      if (x.fait) continue;
      const h = prevus.get(x.r.id), n = Number(x.r.rappelSmsEssais) || 0;
      out.push({ ...deRdv(x.r, x.p), cle: 'sms|' + x.r.id, cat: 'sms', etat: x.r.rappelSmsErreur ? `échec (${x.r.rappelSmsErreur}), nouvel essai` : x.libere && !(h > t + 5000) ? 'en cours d’envoi' : `vers ${h ? rpHeureDe(h) : x.heurePaquet}`, alerte: n > 0 });
    }
  }
  for (const x of rpEnvoisSms()) { const e = rpObjet(x.id); out.push({ ...deEnvoi(e, 'sms'), etat: e.rappelSmsErreur ? `échec (${e.rappelSmsErreur}), nouvel essai` : 'en attente du téléphone', alerte: !!e.rappelSmsErreur }); }
  if (rg.mail) for (const x of rpAEnvoyer('mail')) if (!x.fait && x.contact) out.push({ ...deRdv(x.r, x.p), cle: 'mail|' + x.r.id, cat: 'mail', etat: rpMinutes(new Date()) >= agMin(rg.heure || '10:00') ? 'en cours d’envoi' : 'à ' + rg.heure });
  for (const e of AG.envois) if (e.type === 'mail' && !e.rappelMail && !e.erreur && !e.sans) out.push({ ...deEnvoi(e, 'mail'), etat: 'en cours d’envoi' });
  for (const x of rpNonAvertis()) out.push({ ...deRdv(x.r, x.p), cle: 'tel|' + x.r.id, cat: 'tel', etat: x.raison });
  for (const o of aiOperations()) for (const g of o.patients) if (g.etat.appel) out.push({ cle: 'tel|' + o.op + '|' + g.id, cat: 'tel', type: 'annul', op: o.op, rdvs: g.rdvs, r: g.rdvs[0], p: g.p, nom: agNomPatient(g.p),
    quand: jour(g.rdvs[0]) + (g.rdvs.length > 1 ? ` (+ ${g.rdvs.length - 1})` : ''), raison: 'Annulation kiné', sous: nomCourt(P.get(o.prat)), etat: g.etat.genre === 'echec' ? g.etat.texte + (g.etat.detail ? ' (' + g.etat.detail + ')' : '') : 'à annoncer', alerte: g.etat.genre === 'echec', tri: '0' + g.rdvs[0].date + g.rdvs[0].heure });
  return out.sort((a, b) => a.tri.localeCompare(b.tri));
}
// Contenu de la liste, sous une forme comparable : elle n'est redessinée que si quelque chose a changé
const rpSigne = () => JSON.stringify([rpTaches().map((x) => x.cle + x.etat), rpCompteur(), rpAppliRepond(), RPX.derniereErreur]);

// ---------------- Envoyer ----------------
const rpMailPret = () => { const c = rpCompte(); return !!(c.host && c.from); };
const rpPossible = (x, canal) => !!x.p && (canal === 'mail' ? rpMailOk(x.p.email) && rpMailPret() : !!rpMobile(x.p));
// Peut-on écrire à ce patient par ce moyen ? Sinon, pourquoi
const rpPeut = (x, canal) => ((x.type === 'envoi' && x.cat === canal) || rpPossible(x, canal)) && (x.cat === canal || x.cat === 'tel' || !x.p || !rpAutreFait(x, canal));
function rpPourquoiPas(x, canal) {
  if (x.p && x.cat !== canal && x.cat !== 'tel' && rpPossible(x, canal)) return (canal === 'sms' ? 'SMS' : 'E-mail') + ' déjà envoyé ou en attente';
  return canal === 'sms' ? 'Pas de portable' : x.p && rpMailOk(x.p.email) ? 'Compte e-mail non réglé sur ce PC' : 'Pas d’e-mail';
}
// Un message par un autre moyen (ou pour un patient à appeler) ; plus : en plus de celui qui attend déjà
async function rpEcrire(x, canal, plus) {
  const qui = agMoiNom(), rg = rpReglages();
  if (x.type === 'annul') { if (!await aiRelancer(x.op, [x.p.id], canal, qui, true, plus)) throw new Error('Message non envoyé.'); return ''; }
  if (x.type === 'rappel') return (await rpEnvoyerListe(x.p, canal === 'sms' ? 'cabinetSms' : 'cabinetMail', rpTexte(canal === 'sms' ? rg.modeleSms : rg.modeleMail, x.r), qui, '', x.r)).id || '';
  const e = aiEnvoi(canal, x.p, x.e.texte, qui, { ...(x.e.annulation ? { annulation: x.e.annulation, nb: x.e.nb } : {}), ...(x.e.maintien ? { maintien: true } : {}), ...(x.e.rdvId ? { rdvId: x.e.rdvId, rdvQuand: x.e.rdvQuand } : {}), ...Object.fromEntries(['genre', 'pourRdv', 'rdvs', 'nbRdv', 'ancien'].filter((k) => x.e[k]).map((k) => [k, x.e[k]])), sujet: x.e.sujet || (x.e.annulation ? AI_SUJET : RP_SUJET_LISTE) });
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
  const sms = canal === 'sms' ? l : [], mails = canal === 'mail' ? l : [];
  if (l0.length > 1 && !await ask({ title: 'Envoyer maintenant ?', message: `<b>${rpPl(l.length, canal === 'sms' ? 'SMS' : 'e-mail')}</b>.${refus.length ? `<br><b>Envoi impossible, ou déjà fait :</b> ${noms(refus)}` : ''}`, ok: 'Envoyer' })) return false;
  // SMS déjà dans la file : passés devant ; au-delà de la limite sur 30 minutes, la question est posée
  const file = sms.filter((x) => x.cat === 'sms'), neufs = [];
  if (file.length) {
    const nb = file.reduce((s, x) => s + rpNbSms(x.e ? x.e.texte : rpTexte(rpReglages().modeleSms, x.r)), 0), pris = rpCompteur();
    if (pris + nb <= rpMax() || await choice({ title: 'Limite de SMS atteinte', message: `Compteur : <b>${pris} / ${rpMax()} SMS</b> sur les 30 dernières minutes. Android peut demander une confirmation <b>sur le téléphone du cabinet</b>, une par message.`, options: [['', 'Attendre leur tour', true], ['oui', 'Envoyer maintenant']] })) await rpForcer(file.map((x) => (x.e || x.r).id));
    else file.length = 0;
  }
  let nMail = 0, err = '';
  const ecrire = async (x, canal, plus) => { try { const id = await rpEcrire(x, canal, plus); if (id) neufs.push(id); if (canal === 'mail') nMail++; } catch (e) { err = e.message; } };
  for (const x of sms.filter((y) => y.cat !== 'sms')) await ecrire(x, 'sms', x.cat === 'mail'); // en plus de l’e-mail qui attend
  for (const x of mails) { if (x.type === 'envoi' && x.cat === 'mail') { aiFile([x.e.id]); aiEnvoyerMails().catch(() => {}); nMail++; } else await ecrire(x, 'mail', x.cat === 'sms'); }
  const nSms = file.length + neufs.length + sms.filter((x) => x.type === 'annul').length;
  if (err) toast(err, 'err');
  else if (nSms || nMail) toast([nSms ? `${rpPl(nSms, 'SMS')} confié${nSms > 1 ? 's' : ''} au téléphone du cabinet` : '', nMail ? `${rpPl(nMail, 'e-mail')} envoyé${nMail > 1 ? 's' : ''}` : ''].filter(Boolean).join(', ') + '.', 'ok');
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
    if (x.type === 'annul') { oterEnvois(AG.envois.filter((e) => e.annulation === x.op && e.patientId === x.p.id && !e.maintien && !e.rappelSms && !e.rappelMail)); annulation(AG.rdv.filter((r) => r.annulationId === x.op && r.patientId === x.p.id)); continue; }
    if (x.type === 'envoi') {
      const e = rpObjet(x.e.id);
      if (!e || e.rappelSms || e.rappelMail) continue; // parti entre-temps
      if (e.annulation && !e.maintien) { oterEnvois([e]); annulation(AG.rdv.filter((r) => r.annulationId === e.annulation && r.patientId === e.patientId)); } else { garder(e, 'envois'); e.sans = now; if (traite) { e.traite = true; e.traiteMoyen = moyen; prevenuDe(e); } e.maj = now; }
      continue;
    }
    const r = AG.rdv.find((y) => y.id === x.r.id);
    if (!r) continue;
    garder(r, 'rdv');
    const q = r.date + r.heure, autre = x.cat === 'sms' ? 'mail' : 'sms';
    if (traite) Object.assign(r, { rappelTraite: q, rappelTraiteMoyen: moyen, rappelTraitePar: qui, rappelRetire: q });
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
// Une icône par colonne, alignée sous son titre : SMS, e-mail, secrétariat (en personne, par téléphone), corbeille. x : la ligne ; sans x, les lignes cochées
function rpBoutons(cat, x) {
  const attr = (k) => (x ? `data-rpa="${k}|${esc(x.cle)}"` : `data-rpg="${k}"`), qui = x ? '' : 'Patients cochés : ';
  const td = (k, dessin, titre, non = false, plus = '') => `<td class="as-b"><button type="button" class="pv-b ${plus}" ${attr(k)} ${non ? 'disabled' : ''} title="${esc(qui + titre)}" aria-label="${esc(qui + titre)}">${dessin}</button></td>`;
  return ['sms', 'mail'].map((c) => { const non = !!x && !rpPeut(x, c); return td(c, pvIcone(c, '', 24), non ? rpPourquoiPas(x, c) : c === 'sms' ? 'Envoyer un SMS maintenant' : 'Envoyer un e-mail maintenant', non); }).join('')
    + ['pers', 'tel'].map((c) => td(c, pvIcone(c, '', 24), 'Déjà prévenu ' + (c === 'pers' ? 'en personne' : 'par téléphone'))).join('')
    + td('sans', ico('corbeille', 22), x ? (cat === 'tel' ? 'Ne pas prévenir' : 'Ne pas envoyer') : 'Ne pas envoyer (sans coche : toute la liste)', false, 'as-x');
}
function rpRenderPrevenir(box, apres) {
  const rg = rpReglages(), c0 = rpCompte(), tout = rpTaches(), nb = (k) => tout.filter((x) => x.cat === k).length;
  RPT.signe = rpSigne();
  if (!RPT.cat || (!nb(RPT.cat) && !RPT.choisie)) RPT.cat = nb('tel') ? 'tel' : (RPT_CATS.find(([k]) => nb(k)) || ['sms'])[0];
  const cat = RPT.cat, deCat = tout.filter((x) => x.cat === cat), raisons = [...new Set(deCat.map((x) => x.raison))].sort((x, y) => x.localeCompare(y));
  if (RPT.raison && !raisons.includes(RPT.raison)) RPT.raison = '';
  const choisie = (x) => x.cat === cat && (!RPT.raison || x.raison === RPT.raison), l = deCat.filter(choisie), cles = new Set(l.map((x) => x.cle));
  for (const k of [...RPT.coches]) if (!cles.has(k)) RPT.coches.delete(k);
  const inactif = { sms: !rg.sms, mail: !rg.mail, tel: !rg.sms && !rg.mail }[cat];
  const infos = cat === 'mail' && rg.mail ? `<div class="notice ${c0.actif ? 'info' : 'warn'}">${c0.actif ? `Rappels envoyés par ce PC chaque jour à partir de ${esc(rg.heure)}.` : 'Les rappels par e-mail sont envoyés par un autre PC du cabinet.'}${RPX.derniereErreur ? `<br><b style="color:var(--danger)">Dernière erreur : ${esc(RPX.derniereErreur)}</b>` : ''}</div>`
    : cat === 'sms' ? `<div class="notice info">${RPX.smsApp ? `<b>Appli SMS du cabinet</b>${RPX.smsApp.version ? ' (version ' + esc(RPX.smsApp.version) + ')' : ''} : ${rpAppliRepond() ? 'connectée' : 'ne répond pas'}, dernier contact à ${esc(agLocal(RPX.smsApp.vu).slice(11, 16))}.${smsAppliEnRetard(RPX.smsApp.version || '1.2') ? ` <b>Version ${esc(S.info.smsAppli)} à installer</b> : ${RPX.smsApp.version ? 'touchez la notification sur le téléphone' : 'une fois par le QR code, puis elle se mettra à jour seule'}.` : ''}` : 'Appli SMS du cabinet pas encore connectée à ce PC.'} ${rpBoutonsAppli(false)}</div>${rg.sms || nb('sms') ? rpFileHTML() : ''}` : '';
  const haut = (box.closest('.body') || box).scrollTop;
  box.innerHTML = `
    <div class="seg rp-cats" role="tablist">${RPT_CATS.map(([k, t, ic]) => `<button type="button" role="tab" aria-selected="${k === cat}" data-rpc="${k}" class="${k === cat ? 'on' : ''}">${ico(ic, 17)}${t}<span class="rp-nb ${nb(k) ? '' : 'zero'}">${nb(k)}</span></button>`).join('')}</div>
    ${infos}
    ${l.length ? `<table class="as-t rp-prev"><thead>
      <tr><th></th><th>${cat === 'tel' ? 'Rendez-vous' : 'Pour'}</th><th>Patient</th><th>Raison</th><th>SMS</th><th>E-mail</th><th colspan="2">Secrétariat</th><th>${cat === 'tel' ? 'Ne pas prévenir' : 'Ne pas envoyer'}</th></tr>
      <tr class="as-tete"><td><input type="checkbox" data-rptout aria-label="Tout cocher"></td><td><span class="small" data-rpn></span></td><td>${icoBtn('data-rpg="imprimer"', 'imprimer', 'Imprimer la liste, ou les lignes cochées', 'sm')}</td>
        <td><select data-rpraison aria-label="Raison"><option value="">Tous (${deCat.length})</option>${raisons.map((k) => `<option value="${esc(k)}" ${k === RPT.raison ? 'selected' : ''}>${esc(k)} (${deCat.filter((x) => x.raison === k).length})</option>`).join('')}</select></td>${rpBoutons(cat)}</tr></thead><tbody>
      ${l.map((x) => `<tr><td><input type="checkbox" data-rpt="${esc(x.cle)}" aria-label="Cocher ${esc(x.nom)}"></td><td class="nw">${esc(x.quand)}<div class="muted small">${esc(x.sous)}</div></td>
        <td>${agNomLien(x.p, x.nom)}${x.p ? `<div class="small">${cat === 'mail' ? esc(x.p.email || '') : [x.p.tel, x.p.tel2].filter(Boolean).map((t) => agTelLien(x.p, t)).join(' ')}</div>` : ''}${x.texte ? `<div class="muted small rp-txt">${esc(x.texte.replace(/\s+/g, ' '))}</div>` : ''}</td>
        <td><b class="rp-raison">${esc(x.raison)}</b><div class="small ${x.alerte ? 'rp-alerte' : 'muted'}">${esc(x.etat)}</div></td>${rpBoutons(cat, x)}</tr>`).join('')}</tbody></table>`
      : `<p class="muted">${inactif ? `Les rappels ${cat === 'mail' ? 'par e-mail ' : cat === 'sms' ? 'par SMS ' : ''}ne sont pas activés (menu <b>Envoi</b>).` : cat === 'tel' ? 'Personne à appeler.' : 'Rien en attente.'}</p>`}`;
  (box.closest('.body') || box).scrollTop = haut;
  const refaire = () => { if (box.isConnected) rpRenderPrevenir(box, apres); rpCompteurs(); if (['agenda', 'home'].includes(S.view) && !AGV.selection && !AGX.deplacer) { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); } };
  const agir = async (quoi, liste) => {
    if (aiEcrit(quoi)) { if (await rpEnvoyerTaches(liste, quoi)) { liste.forEach((x) => RPT.coches.delete(x.cle)); refaire(); } return; }
    const secr = quoi === 'pers' || quoi === 'tel', remettre = await rpClasser(liste, secr ? 'traite' : 'sans', secr ? quoi : 'tel'), n = liste.length, par = quoi === 'pers' ? 'en personne' : 'par téléphone';
    refaire();
    toast(secr ? (n > 1 ? `${n} patients prévenus ${par}.` : `${liste[0].nom} : prévenu ${par}.`) : n > 1 ? `${n} lignes ne partiront pas.` : `${liste[0].nom} : ${liste[0].cat === 'tel' ? 'ne sera pas prévenu' : 'pas envoyé'}.`, 'ok', [['Annuler', async () => { await remettre(); refaire(); }]]);
  };
  const trouver = (cle) => rpTaches().find((x) => x.cle === cle), parti = () => { toast('Cette ligne vient d’être réglée.', 'alerte'); refaire(); };
  $$('[data-rpc]', box).forEach((b) => b.onclick = () => { RPT.cat = b.dataset.rpc; RPT.choisie = true; RPT.raison = ''; RPT.coches.clear(); rpRenderPrevenir(box, apres); });
  $$('[data-rpa]', box).forEach((b) => b.onclick = async () => { const i = b.dataset.rpa.indexOf('|'), x = trouver(b.dataset.rpa.slice(i + 1)); if (!x) return parti(); b.disabled = true; await agir(b.dataset.rpa.slice(0, i), [x]); if (b.isConnected) b.disabled = false; });
  if ($('[data-rpraison]', box)) $('[data-rpraison]', box).onchange = (e) => { RPT.raison = e.target.value; rpRenderPrevenir(box, apres); };
  const cases = $$('[data-rpt]', box), tete = $('[data-rptout]', box);
  const maj = () => { if (!tete) return; const n = cases.filter((c) => c.checked).length; tete.checked = n > 0 && n === cases.length; tete.indeterminate = n > 0 && n < cases.length; $('[data-rpn]', box).textContent = n ? `${n} coché${n > 1 ? 's' : ''}` : ''; };
  cases.forEach((c) => { c.checked = RPT.coches.has(c.dataset.rpt); c.onchange = () => { if (c.checked) RPT.coches.add(c.dataset.rpt); else RPT.coches.delete(c.dataset.rpt); maj(); }; });
  if (tete) tete.onchange = () => { cases.forEach((c) => { c.checked = tete.checked; if (c.checked) RPT.coches.add(c.dataset.rpt); else RPT.coches.delete(c.dataset.rpt); }); maj(); };
  maj();
  $$('[data-rpg]', box).forEach((b) => b.onclick = async () => {
    const quoi = b.dataset.rpg, act = rpTaches().filter(choisie), choix = act.filter((x) => RPT.coches.has(x.cle));
    if (quoi === 'imprimer') return imprimerRdvCabinet(cat === 'tel' ? 'Patients à appeler' : 'Patients à prévenir', (choix.length ? choix : act).flatMap((x) => (x.rdvs || (x.r ? [x.r] : [])).map((r) => ({ r, p: x.p, etat: x.etat }))));
    if (!choix.length && quoi !== 'sans') return toast('Cochez les patients.', 'alerte');
    const liste = choix.length ? choix : act;
    if (quoi === 'sans' && liste.length > 1 && !await ask({ title: choix.length ? `Ne pas prévenir ces ${liste.length} patients ?` : 'Vider toute la liste ?', message: `<b>${liste.length} ligne${liste.length > 1 ? 's' : ''}</b> : ${cat === 'tel' ? 'ces patients ne seront pas prévenus' : 'ces messages ne partiront pas'}.`, ok: cat === 'tel' ? 'Ne pas prévenir' : 'Ne pas envoyer', danger: true })) return;
    agir(quoi, liste);
  });
  if ($('[data-smsforcer]', box)) $('[data-smsforcer]', box).onclick = async () => { await rpLimite(rpRetenus().map(([id]) => id)); if (box.isConnected) rpRenderPrevenir(box, apres); };
  if (apres) apres();
}
