// Les Baux Kinés — Rappels › « À prévenir »
// Tout ce qui attend, en trois catégories : SMS, e-mails, secrétariat. Une ligne par message ou par patient à appeler.
// • Envoyer maintenant (l'autre moyen est proposé ensuite), ne pas envoyer, ou déjà prévenu par le secrétariat (en personne, par téléphone).
// • Une ligne réglée quitte la liste et se retrouve dans l'historique : envoyée, non envoyée ou traitée.
'use strict';

const RPT = { cat: '', coches: new Set(), signe: '' };
const RPT_CATS = [['sms', 'SMS', 'sms'], ['mail', 'E-mails', 'mail'], ['tel', 'Secrétariat', 'appel']];

// { cle, cat, type 'rappel' | 'annul' | 'envoi', p, nom, quand, sous, etat, tri, r | op + rdvs | e }
function rpTaches() {
  const rg = rpReglages(), out = [], t = Date.now();
  const jour = (r) => `${capitaliser(D.dayShort(r.date))} ${r.heure}`;
  const deRdv = (r, p) => ({ type: 'rappel', r, p, nom: agNomPatient(p), quand: jour(r), sous: 'rappel, ' + nomCourt(P.get(r.praticienId)), tri: r.date + r.heure });
  const deEnvoi = (e, cat) => ({ cle: cat + '|' + e.id, cat, type: 'envoi', e, p: agPatient(e.patientId), nom: e.patientNom || '', quand: `${D.fr(agLocal(e.le).slice(0, 10)).slice(0, 5)} à ${agLocal(e.le).slice(11, 16)}`,
    sous: e.maintien ? 'rendez-vous maintenu' : e.annulation || e.genre === 'annulation' ? 'annulation' : e.genre === 'deplacement' ? 'déplacement' : e.rdvId ? 'rappel demandé' : e.test ? 'test' : 'message demandé', texte: e.texte || '', tri: '0' + e.le });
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
    quand: jour(g.rdvs[0]) + (g.rdvs.length > 1 ? ` (+ ${g.rdvs.length - 1})` : ''), sous: 'annulation, ' + nomCourt(P.get(o.prat)), etat: g.etat.genre === 'echec' ? g.etat.texte + (g.etat.detail ? ' (' + g.etat.detail + ')' : '') : 'annulation à annoncer', alerte: g.etat.genre === 'echec', tri: '0' + g.rdvs[0].date + g.rdvs[0].heure });
  return out.sort((a, b) => a.tri.localeCompare(b.tri));
}
// Contenu de la liste, sous une forme comparable : elle n'est redessinée que si quelque chose a changé
const rpSigne = () => JSON.stringify([rpTaches().map((x) => x.cle + x.etat), rpCompteur(), rpAppliRepond(), RPX.derniereErreur]);

// ---------------- Envoyer ----------------
const rpMailPret = () => { const c = rpCompte(); return !!(c.host && c.from); };
const rpPossible = (x, canal) => !!x.p && (canal === 'mail' ? rpMailOk(x.p.email) && rpMailPret() : !!rpMobile(x.p));
// Moyen utilisé par l'icône d'envoi : celui de la catégorie ; au téléphone, le premier possible. '' : aucun
const rpMoyen = (x) => (x.cat !== 'tel' ? (x.type === 'envoi' || rpPossible(x, x.cat) ? x.cat : '') : ['sms', 'mail'].find((c) => rpPossible(x, c)) || '');
function rpPourquoiPas(x) {
  const mail = x.p && rpMailOk(x.p.email);
  return mail && !rpMailPret() ? 'Envoi impossible : compte e-mail non réglé sur ce PC' : 'Envoi impossible : ni portable ni e-mail';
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
async function rpEnvoyerTaches(l0) {
  const l = l0.filter(rpMoyen), refus = l0.filter((x) => !rpMoyen(x)), noms = (a) => esc([...new Set(a.map((x) => x.nom))].join(', '));
  if (!l.length) { toast(rpPourquoiPas(l0[0]) + '.', 'err'); return false; }
  const sms = l.filter((x) => rpMoyen(x) === 'sms'), mails = l.filter((x) => rpMoyen(x) === 'mail');
  if (l0.length > 1 && !await ask({ title: 'Envoyer maintenant ?', message: `${[sms.length ? `<b>${rpPl(sms.length, 'SMS')}</b>` : '', mails.length ? `<b>${rpPl(mails.length, 'e-mail')}</b>` : ''].filter(Boolean).join(' et ')}.${refus.length ? `<br><b>Envoi impossible :</b> ${noms(refus)}` : ''}`, ok: 'Envoyer' })) return false;
  // SMS déjà dans la file : passés devant ; au-delà de la limite sur 30 minutes, la question est posée
  const file = sms.filter((x) => x.cat === 'sms'), neufs = [];
  if (file.length) {
    const nb = file.reduce((s, x) => s + rpNbSms(x.e ? x.e.texte : rpTexte(rpReglages().modeleSms, x.r)), 0), pris = rpCompteur();
    if (pris + nb <= rpMax() || await choice({ title: 'Limite de SMS atteinte', message: `Compteur : <b>${pris} / ${rpMax()} SMS</b> sur les 30 dernières minutes. Android peut demander une confirmation <b>sur le téléphone du cabinet</b>, une par message.`, options: [['', 'Attendre leur tour', true], ['oui', 'Envoyer maintenant']] })) await rpForcer(file.map((x) => (x.e || x.r).id));
    else file.length = 0;
  }
  let nMail = 0, err = '';
  const ecrire = async (x, canal, plus) => { try { const id = await rpEcrire(x, canal, plus); if (id) neufs.push(id); if (canal === 'mail') nMail++; } catch (e) { err = e.message; } };
  for (const x of sms.filter((y) => y.cat !== 'sms')) await ecrire(x, 'sms');
  for (const x of mails) { if (x.type === 'envoi') { aiFile([x.e.id]); aiEnvoyerMails().catch(() => {}); nMail++; } else await ecrire(x, 'mail'); }
  // L'autre moyen, si le patient en a un
  for (const [canal, liste, mot] of [['mail', sms, 'e-mail'], ['sms', mails, 'SMS']]) {
    const a = liste.filter((x) => rpPossible(x, canal) && !rpAutreFait(x, canal));
    if (!a.length || !await ask({ title: `Envoyer aussi un ${mot} ?`, message: a.length > 1 ? `${a.length} patients ont aussi ${canal === 'mail' ? 'une adresse e-mail' : 'un portable'} : ${noms(a)}` : `${esc(a[0].nom)} : <b>${esc(canal === 'mail' ? a[0].p.email : agTel(rpMobile(a[0].p)))}</b>`, ok: 'Envoyer aussi', cancel: 'Non' })) continue;
    for (const x of a) await ecrire(x, canal, true);
  }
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
// Déjà prévenu par le secrétariat : en personne, ou par téléphone
const rpSecretariat = (attr, suite, titre) => `<span class="rp-sec">${['pers', 'tel'].map((c) => `<button type="button" class="pv-b" ${attr}="${c}${esc(suite)}" title="${titre} ${c === 'pers' ? 'en personne' : 'par téléphone'}" aria-label="${titre} ${c === 'pers' ? 'en personne' : 'par téléphone'}">${pvIcone(c, '', 24)}</button>`).join('')}</span>`;
function rpRenderPrevenir(box, apres) {
  const rg = rpReglages(), c0 = rpCompte(), tout = rpTaches(), nb = (k) => tout.filter((x) => x.cat === k).length;
  RPT.signe = rpSigne();
  if (!RPT.cat || (!nb(RPT.cat) && !RPT.choisie)) RPT.cat = nb('tel') ? 'tel' : (RPT_CATS.find(([k]) => nb(k)) || ['sms'])[0];
  const cat = RPT.cat, l = tout.filter((x) => x.cat === cat), cles = new Set(l.map((x) => x.cle));
  for (const k of [...RPT.coches]) if (!cles.has(k)) RPT.coches.delete(k);
  const inactif = { sms: !rg.sms, mail: !rg.mail, tel: !rg.sms && !rg.mail }[cat];
  const infos = cat === 'mail' && rg.mail ? `<div class="notice ${c0.actif ? 'info' : 'warn'}">${c0.actif ? `Rappels envoyés par ce PC chaque jour à partir de ${esc(rg.heure)}.` : 'Les rappels par e-mail sont envoyés par un autre PC du cabinet.'}${RPX.derniereErreur ? `<br><b style="color:var(--danger)">Dernière erreur : ${esc(RPX.derniereErreur)}</b>` : ''}</div>`
    : cat === 'sms' ? `<div class="notice info">${RPX.smsApp ? `<b>Appli SMS du cabinet</b>${RPX.smsApp.version ? ' (version ' + esc(RPX.smsApp.version) + ')' : ''} : ${rpAppliRepond() ? 'connectée' : 'ne répond pas'}, dernier contact à ${esc(agLocal(RPX.smsApp.vu).slice(11, 16))}.${smsAppliEnRetard(RPX.smsApp.version || '1.2') ? ` <b>Version ${esc(S.info.smsAppli)} à installer</b> : ${RPX.smsApp.version ? 'touchez la notification sur le téléphone' : 'une fois par le QR code, puis elle se mettra à jour seule'}.` : ''}` : 'Appli SMS du cabinet pas encore connectée à ce PC.'} ${rpBoutonsAppli(false)}</div>${rg.sms || nb('sms') ? rpFileHTML() : ''}` : '';
  const haut = (box.closest('.body') || box).scrollTop;
  box.innerHTML = `
    <div class="seg rp-cats" role="tablist">${RPT_CATS.map(([k, t, ic]) => `<button type="button" role="tab" aria-selected="${k === cat}" data-rpc="${k}" class="${k === cat ? 'on' : ''}">${ico(ic, 17)}${t}<span class="rp-nb ${nb(k) ? '' : 'zero'}">${nb(k)}</span></button>`).join('')}</div>
    ${infos}
    ${l.length ? `<div class="row rp-outils"><span class="muted small" data-rpn></span><span style="flex:1"></span>${icoBtn('data-rpg="envoyer"', 'envoi', 'Envoyer maintenant aux patients cochés', 'sm')}${icoBtn('data-rpg="sans"', 'corbeille', 'Ne pas envoyer : lignes cochées, ou toute la liste', 'sm')}${rpSecretariat('data-rpg', '', 'Patients cochés déjà prévenus')}${icoBtn('data-rpg="imprimer"', 'imprimer', 'Imprimer la liste, ou les lignes cochées', 'sm')}</div>
    <table class="list rp-prev"><thead><tr><th class="ag-ck"><input type="checkbox" data-rptout aria-label="Tout cocher"></th><th>${cat === 'tel' ? 'Rendez-vous' : 'Pour'}</th><th>Patient</th><th>${cat === 'tel' ? 'Raison' : 'Départ'}</th><th></th></tr></thead><tbody>
      ${l.map((x) => { const m = rpMoyen(x); return `<tr><td class="ag-ck"><input type="checkbox" data-rpt="${esc(x.cle)}" aria-label="Cocher ${esc(x.nom)}"></td><td class="nw">${esc(x.quand)}<div class="muted small">${esc(x.sous)}</div></td>
        <td><b>${esc(x.nom)}</b>${x.p ? ` <span class="small">${cat === 'mail' ? esc(x.p.email || '') : [x.p.tel, x.p.tel2].filter(Boolean).map((t) => agTelLien(x.p, t)).join(' ')}</span>` : ''}${x.texte ? `<div class="muted small rp-txt">${esc(x.texte.replace(/\s+/g, ' '))}</div>` : ''}</td>
        <td class="small ${x.alerte ? 'rp-alerte' : ''}">${esc(x.etat)}</td>
        <td class="nw rp-act">${icoBtn(`data-rpa="envoyer|${esc(x.cle)}" ${m ? '' : 'disabled'}`, 'envoi', m ? `Envoyer maintenant (${m === 'sms' ? 'SMS' : 'e-mail'})` : rpPourquoiPas(x), 'sm')}${icoBtn(`data-rpa="sans|${esc(x.cle)}"`, 'corbeille', cat === 'tel' ? 'Ne pas prévenir' : 'Ne pas envoyer', 'sm')}${rpSecretariat('data-rpa', '|' + x.cle, 'Déjà prévenu')}</td></tr>`; }).join('')}</tbody></table>`
      : `<p class="muted">${inactif ? `Les rappels ${cat === 'mail' ? 'par e-mail ' : cat === 'sms' ? 'par SMS ' : ''}ne sont pas activés (menu <b>Envoi</b>).` : cat === 'tel' ? 'Personne à appeler.' : 'Rien en attente.'}</p>`}`;
  (box.closest('.body') || box).scrollTop = haut;
  const refaire = () => { if (box.isConnected) rpRenderPrevenir(box, apres); rpCompteurs(); if (['agenda', 'home'].includes(S.view) && !AGV.selection && !AGX.deplacer) { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); } };
  const agir = async (quoi, liste) => {
    if (quoi === 'envoyer') { if (await rpEnvoyerTaches(liste)) { liste.forEach((x) => RPT.coches.delete(x.cle)); refaire(); } return; }
    const secr = quoi === 'pers' || quoi === 'tel', remettre = await rpClasser(liste, secr ? 'traite' : 'sans', secr ? quoi : 'tel'), n = liste.length, par = quoi === 'pers' ? 'en personne' : 'par téléphone';
    refaire();
    toast(secr ? (n > 1 ? `${n} patients prévenus ${par}.` : `${liste[0].nom} : prévenu ${par}.`) : n > 1 ? `${n} lignes ne partiront pas.` : `${liste[0].nom} : ${liste[0].cat === 'tel' ? 'ne sera pas prévenu' : 'pas envoyé'}.`, 'ok', [['Annuler', async () => { await remettre(); refaire(); }]]);
  };
  const trouver = (cle) => rpTaches().find((x) => x.cle === cle), parti = () => { toast('Cette ligne vient d’être réglée.', 'alerte'); refaire(); };
  $$('[data-rpc]', box).forEach((b) => b.onclick = () => { RPT.cat = b.dataset.rpc; RPT.choisie = true; RPT.coches.clear(); rpRenderPrevenir(box, apres); });
  $$('[data-rpa]', box).forEach((b) => b.onclick = async () => { const i = b.dataset.rpa.indexOf('|'), x = trouver(b.dataset.rpa.slice(i + 1)); if (!x) return parti(); b.disabled = true; await agir(b.dataset.rpa.slice(0, i), [x]); if (b.isConnected) b.disabled = false; });
  const cases = $$('[data-rpt]', box), tete = $('[data-rptout]', box);
  const maj = () => { if (!tete) return; const n = cases.filter((c) => c.checked).length; tete.checked = n > 0 && n === cases.length; tete.indeterminate = n > 0 && n < cases.length; $('[data-rpn]', box).textContent = n ? `${n} coché${n > 1 ? 's' : ''}` : ''; };
  cases.forEach((c) => { c.checked = RPT.coches.has(c.dataset.rpt); c.onchange = () => { if (c.checked) RPT.coches.add(c.dataset.rpt); else RPT.coches.delete(c.dataset.rpt); maj(); }; });
  if (tete) tete.onchange = () => { cases.forEach((c) => { c.checked = tete.checked; if (c.checked) RPT.coches.add(c.dataset.rpt); else RPT.coches.delete(c.dataset.rpt); }); maj(); };
  maj();
  $$('[data-rpg]', box).forEach((b) => b.onclick = async () => {
    const quoi = b.dataset.rpg, act = rpTaches().filter((x) => x.cat === cat), choix = act.filter((x) => RPT.coches.has(x.cle));
    if (quoi === 'imprimer') return imprimerRdvCabinet(cat === 'tel' ? 'Patients à appeler' : 'Patients à prévenir', (choix.length ? choix : act).flatMap((x) => (x.rdvs || (x.r ? [x.r] : [])).map((r) => ({ r, p: x.p, etat: x.etat }))));
    if (!choix.length && quoi !== 'sans') return toast('Cochez les patients.', 'alerte');
    const liste = choix.length ? choix : act;
    if (quoi === 'sans' && liste.length > 1 && !await ask({ title: choix.length ? `Ne pas prévenir ces ${liste.length} patients ?` : 'Vider toute la liste ?', message: `<b>${liste.length} ligne${liste.length > 1 ? 's' : ''}</b> : ${cat === 'tel' ? 'ces patients ne seront pas prévenus' : 'ces messages ne partiront pas'}.`, ok: cat === 'tel' ? 'Ne pas prévenir' : 'Ne pas envoyer', danger: true })) return;
    agir(quoi, liste);
  });
  if ($('[data-smsforcer]', box)) $('[data-smsforcer]', box).onclick = async () => { await rpLimite(rpRetenus().map(([id]) => id)); if (box.isConnected) rpRenderPrevenir(box, apres); };
  if (apres) apres();
}
