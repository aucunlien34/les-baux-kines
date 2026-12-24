// Les Baux Kinés — rappels de rendez-vous
// • E-mails : envoyés par le PC lui-même (serveur SMTP de la messagerie du cabinet), automatiquement chaque jour.
// • SMS : envoyés par le téléphone du cabinet, depuis l'appli mobile (écran « Rappels SMS »).
// Réglages communs : settings.rappels (partagés entre les PC) ; compte d'envoi : settings.rappelsMail (propre au PC,
// le mot de passe est chiffré par Windows côté hôte et ne repasse jamais par l'interface).
// Rendez-vous : rappelMail / rappelSms = date de l'envoi (synchronisée, donc jamais envoyé deux fois).

const RP_SMS = 'Bonjour {civilite} {nom}, rappel de votre rendez-vous de kinésithérapie {jour} à {heure} avec {kine}. En cas d’empêchement, merci de prévenir au {tel}. {cabinet}';
const RP_SUJET = 'Rappel : rendez-vous de kinésithérapie {jour} à {heure}';
const RP_MAIL = 'Bonjour {civilite} {nom},\n\nNous vous rappelons votre rendez-vous de kinésithérapie :\n\n    {jour} à {heure}\n    avec {kine}\n\nEn cas d’empêchement, merci de nous prévenir au plus tôt au {tel}.\n\nÀ bientôt,\n{cabinet}\n{adresse}';

function rpReglages() {
  const s = S.data.settings.rappels && typeof S.data.settings.rappels === 'object' ? S.data.settings.rappels : {};
  return { cabinet: 'Les Baux Kinés', tel: '', adresse: '', delai: 1, heure: '10:00', mail: false, sms: false, smsHeure: '10:00', smsPaquet: 20, smsIntervalle: 30, sujet: RP_SUJET, modeleMail: RP_MAIL, modeleSms: RP_SMS, ...s };
}
function rpCompte() {
  const c = S.data.settings.rappelsMail && typeof S.data.settings.rappelsMail === 'object' ? S.data.settings.rappelsMail : {};
  return { actif: false, host: '', port: 587, ssl: true, user: '', from: '', fromNom: '', ...c };
}

// Téléphone portable du patient (06, 07 ou +33 6/7) : le seul qui reçoit les SMS
function rpMobile(p) {
  for (const t of [p && p.tel, p && p.tel2]) {
    const n = String(t || '').replace(/[^\d+]/g, '').replace(/^\+33/, '0').replace(/^0033/, '0');
    if (/^0[67]\d{8}$/.test(n)) return n;
  }
  return '';
}
const rpMailOk = (m) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(m || '').trim());

function rpTexte(modele, r) {
  const rg = rpReglages(), p = agPatient(r.patientId) || {};
  const t = P.get(r.praticienId);
  const vals = {
    civilite: p.civilite || '', nom: (p.nom || '').toUpperCase(), prenom: p.prenom || '',
    jour: D.long(r.date), date: D.fr(r.date), heure: Number(r.heure.slice(0, 2)) + ' h ' + r.heure.slice(3, 5),
    kine: t ? P.display(t) : '', cabinet: rg.cabinet || '', tel: rg.tel || '', adresse: rg.adresse || '',
  };
  vals.heure = vals.heure.replace(/ h 00$/, ' h');
  return String(modele || '').replace(/\{(\w+)\}/g, (x, k) => (k in vals ? vals[k] : x)).replace(/[ \t]{2,}/g, ' ').replace(/ ,/g, ',').trim();
}

// Rendez-vous à rappeler : patients, non annulés, du lendemain au délai choisi (on rattrape un jour manqué)
function rpAEnvoyer(canal) {
  const rg = rpReglages(), auj = D.today(), fin = D.addDays(auj, Math.max(1, Number(rg.delai) || 1));
  const out = [];
  for (let d = D.addDays(auj, 1); d <= fin; d = D.addDays(d, 1)) {
    for (const r of agRdvDuJour(d)) {
      if (r.type === 'perso' || !agActif(r) || r.statut) continue;
      const p = agPatient(r.patientId);
      if (!p || p.sansRappel) continue;
      const contact = canal === 'mail' ? (rpMailOk(p.email) ? p.email.trim() : '') : rpMobile(p);
      out.push({ r, p, contact, fait: canal === 'mail' ? r.rappelMail : r.rappelSms });
    }
  }
  return out.sort((a, b) => (a.r.date + a.r.heure).localeCompare(b.r.date + b.r.heure));
}

// SMS par paquets : les premiers rendez-vous d'abord ; le paquet n°k est libéré à smsHeure + (k-1) × smsIntervalle
function rpPaquetsSms(maintenant = new Date()) {
  const rg = rpReglages();
  const liste = rpAEnvoyer('sms').filter((x) => x.contact);
  const taille = Math.max(1, Number(rg.smsPaquet) || 20), pas = Math.max(5, Number(rg.smsIntervalle) || 30);
  const h0 = agMin(rg.smsHeure || '10:00'), t = maintenant.getHours() * 60 + maintenant.getMinutes();
  const liberes = t < h0 ? 0 : Math.floor((t - h0) / pas) + 1;
  const items = liste.map((x, i) => ({ ...x, paquet: Math.floor(i / taille) + 1, heurePaquet: agHm(Math.min(h0 + Math.floor(i / taille) * pas, 24 * 60 - 1)) }));
  items.forEach((x) => { x.libere = x.paquet <= liberes; });
  const restants = items.filter((x) => !x.fait);
  const prochain = restants.find((x) => !x.libere);
  return { items, aEnvoyer: restants.filter((x) => x.libere), prochain: prochain ? prochain.heurePaquet : '', nbPaquets: items.length ? items[items.length - 1].paquet : 0 };
}

async function rpMarquer(ids, canal) {
  const now = agNow(), champ = canal === 'mail' ? 'rappelMail' : 'rappelSms';
  let n = 0;
  for (const id of ids) { const r = AG.rdv.find((x) => x.id === id); if (r && !r[champ]) { r[champ] = now; r.maj = now; n++; } }
  if (n) await agEnregistrer();
  return n;
}

async function rpEnvoyerMail(to, sujet, corps) {
  const c = rpCompte();
  if (!c.host || !c.from) return { ok: false, error: 'Compte d’envoi non réglé (serveur et adresse d’expédition).' };
  return api.mailSend({ host: c.host, port: Number(c.port) || 587, ssl: !!c.ssl, user: c.user, from: c.from, fromNom: c.fromNom || rpReglages().cabinet, to, sujet, corps });
}

// Envoi automatique des e-mails (seulement sur le PC choisi pour l'envoi)
const RPX = { enCours: false, derniereErreur: '', dernierEnvoi: '' };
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
}

// ---------------- Fenêtre « Rappels » (PC) ----------------
async function ouvrirRappels() {
  const rg = rpReglages(), c = rpCompte();
  const aMdp = await api.secretHas('smtp').catch(() => false);
  const m = modal({
    title: 'Rappels de rendez-vous',
    wide: true,
    body: `
      <div class="seg" id="rpOnglets" style="margin-bottom:12px"><button type="button" data-o="liste" class="on">À envoyer</button><button type="button" data-o="reglages">Réglages</button></div>
      <div id="rpListe"></div>
      <div id="rpReglages" hidden>
        <h4 class="ag-rg-t">Envoi</h4>
        <div class="row" style="gap:18px;flex-wrap:wrap">
          <label class="check"><input type="checkbox" id="rpMail" ${rg.mail ? 'checked' : ''}> <span><b>Rappels par e-mail</b> (envoyés par le PC)</span></label>
          <label class="check"><input type="checkbox" id="rpSms" ${rg.sms ? 'checked' : ''}> <span><b>Rappels par SMS</b> (envoyés par le téléphone du cabinet)</span></label>
        </div>
        <div class="grid3" style="margin-top:10px">
          <label class="field"><span>Premier paquet de SMS à</span><input type="time" id="rpSmsHeure" value="${esc(rg.smsHeure)}" step="900"></label>
          <label class="field"><span>SMS par paquet</span><input type="number" id="rpSmsPaquet" min="1" max="200" value="${esc(String(rg.smsPaquet))}"></label>
          <label class="field"><span>Puis un paquet toutes les</span><select id="rpSmsInt">${[15, 30, 45, 60, 90, 120].map((n) => `<option value="${n}" ${Number(rg.smsIntervalle) === n ? 'selected' : ''}>${n < 60 ? n + ' minutes' : n / 60 + ' h' + (n % 60 ? '30' : '')}</option>`).join('')}</select></label>
        </div>
        <div class="grid3" style="margin-top:10px">
          <label class="field"><span>Quand</span><select id="rpDelai">${[1, 2, 3].map((d) => `<option value="${d}" ${Number(rg.delai) === d ? 'selected' : ''}>${d === 1 ? 'la veille du rendez-vous' : d + ' jours avant'}</option>`).join('')}</select></label>
          <label class="field"><span>Heure d’envoi des e-mails</span><input type="time" id="rpHeure" value="${esc(rg.heure)}" step="900"></label>
          <span></span>
          <label class="field"><span>Nom du cabinet (signature)</span><input type="text" id="rpCab" value="${esc(rg.cabinet)}"></label>
          <label class="field"><span>Téléphone du cabinet</span><input type="tel" id="rpTel" value="${esc(rg.tel)}" placeholder="04 90 …"></label>
          <label class="field"><span>Adresse</span><input type="text" id="rpAdr" value="${esc(rg.adresse)}"></label>
        </div>
        <h4 class="ag-rg-t">Messages</h4>
        <p class="hint" style="margin-top:-4px">Mots remplacés : {civilite} {nom} {prenom} {jour} {date} {heure} {kine} {cabinet} {tel} {adresse}.</p>
        <label class="field"><span>SMS <span class="muted small" id="rpSmsNb"></span></span><textarea id="rpModSms" rows="3">${esc(rg.modeleSms)}</textarea></label>
        <label class="field" style="margin-top:8px"><span>Objet de l’e-mail</span><input type="text" id="rpSujet" value="${esc(rg.sujet)}"></label>
        <label class="field" style="margin-top:8px"><span>E-mail</span><textarea id="rpModMail" rows="9">${esc(rg.modeleMail)}</textarea></label>
        <button class="link-btn small" data-defaut>Revenir aux messages proposés</button>
        <h4 class="ag-rg-t">Compte d’envoi des e-mails <span class="muted small">(propre à ce PC)</span></h4>
        <label class="check"><input type="checkbox" id="rpActif" ${c.actif ? 'checked' : ''}> <span>Ce PC envoie les rappels par e-mail <span class="muted small">(un seul PC du cabinet : celui qui reste allumé)</span></span></label>
        <div class="grid3" style="margin-top:8px">
          <label class="field"><span>Serveur SMTP</span><input type="text" id="rpHost" value="${esc(c.host)}" placeholder="smtp.gmail.com, ssl0.ovh.net…"></label>
          <label class="field"><span>Port</span><input type="number" id="rpPort" value="${esc(String(c.port))}"></label>
          <label class="check" style="align-self:end"><input type="checkbox" id="rpSsl" ${c.ssl ? 'checked' : ''}> <span>Connexion chiffrée (STARTTLS)</span></label>
          <label class="field"><span>Identifiant</span><input type="text" id="rpUser" value="${esc(c.user)}" autocomplete="off"></label>
          <label class="field"><span>Mot de passe</span><input type="password" id="rpPass" placeholder="${aMdp ? '•••••• (enregistré)' : ''}" autocomplete="new-password"></label>
          <span></span>
          <label class="field"><span>Adresse d’expédition</span><input type="email" id="rpFrom" value="${esc(c.from)}" placeholder="cabinet@…"></label>
          <label class="field"><span>Nom affiché</span><input type="text" id="rpFromNom" value="${esc(c.fromNom)}" placeholder="${esc(rg.cabinet)}"></label>
          <div class="field"><span>&nbsp;</span><button class="btn sm" data-test type="button">Envoyer un e-mail de test…</button></div>
        </div>
        <p class="hint">Port 587 avec STARTTLS (Gmail : créer un « mot de passe d’application » dans le compte Google ; OVH : ssl0.ovh.net). Le mot de passe est chiffré par Windows sur ce PC.</p>
      </div>`,
    footer: '<span style="flex:1"></span><button class="btn" data-c>Fermer</button><button class="btn primary" data-ok hidden>Enregistrer</button>',
  });
  const el = m.el;
  const onglet = (o) => {
    $$('#rpOnglets [data-o]', el).forEach((b) => b.classList.toggle('on', b.dataset.o === o));
    $('#rpListe', el).hidden = o !== 'liste'; $('#rpReglages', el).hidden = o !== 'reglages'; $('[data-ok]', el).hidden = o !== 'reglages';
    if (o === 'liste') renderListe();
  };
  $$('#rpOnglets [data-o]', el).forEach((b) => b.onclick = () => onglet(b.dataset.o));
  const compteSms = () => { const n = $('#rpModSms', el).value.length; $('#rpSmsNb', el).textContent = `(environ ${n} caractères${n > 160 ? ', soit ' + Math.ceil(n / 153) + ' SMS' : ''})`; };
  $('#rpModSms', el).oninput = compteSms; compteSms();
  $('[data-defaut]', el).onclick = () => { $('#rpModSms', el).value = RP_SMS; $('#rpSujet', el).value = RP_SUJET; $('#rpModMail', el).value = RP_MAIL; compteSms(); };

  function renderListe() {
    const r0 = rpReglages(), c0 = rpCompte();
    const box = $('#rpListe', el);
    if (!r0.mail && !r0.sms) { box.innerHTML = '<div class="notice info">Les rappels ne sont pas activés : voir l’onglet <b>Réglages</b>.</div>'; return; }
    const mails = rpAEnvoyer('mail'), smss = rpAEnvoyer('sms');
    const parId = new Map();
    for (const x of [...mails, ...smss]) parId.set(x.r.id, x);
    const lignes = [...parId.values()].sort((a, b) => (a.r.date + a.r.heure).localeCompare(b.r.date + b.r.heure));
    const etat = (x, canal) => {
      const actif = canal === 'mail' ? r0.mail : r0.sms;
      if (!actif) return '';
      const fait = canal === 'mail' ? x.r.rappelMail : x.r.rappelSms;
      const contact = canal === 'mail' ? rpMailOk(x.p.email) : rpMobile(x.p);
      return fait ? `<span class="rp-ok" title="Envoyé le ${esc(D.fr(fait.slice(0, 10)))} à ${esc(fait.slice(11, 16))}">✓ envoyé</span>` : contact ? '<span class="rp-att">à envoyer</span>' : `<span class="muted">${canal === 'mail' ? 'pas d’e-mail' : 'pas de portable'}</span>`;
    };
    const nbMail = mails.filter((x) => !x.fait && x.contact).length, nbSms = smss.filter((x) => !x.fait && x.contact).length;
    box.innerHTML = `
      ${r0.mail ? `<div class="notice ${c0.actif ? 'info' : 'warn'}">${c0.actif ? `E-mails envoyés automatiquement par ce PC chaque jour à partir de ${esc(r0.heure)}.` : 'Les e-mails sont envoyés par le PC du cabinet choisi dans les réglages (pas par celui-ci).'}
        ${RPX.derniereErreur ? `<br><b style="color:var(--danger)">Dernière erreur : ${esc(RPX.derniereErreur)}</b>` : ''}
        ${c0.actif && nbMail ? ` <button class="btn sm primary" data-envoyer>Envoyer les ${nbMail} e-mail${nbMail > 1 ? 's' : ''} maintenant</button>` : ''}</div>` : ''}
      ${r0.sms ? (() => { const pk = rpPaquetsSms(); return `<div class="notice info">SMS : ${pk.nbPaquets ? `${pk.nbPaquets} paquet${pk.nbPaquets > 1 ? 's' : ''} (premiers rendez-vous d’abord), à partir de ${esc(r0.smsHeure)}. ` : ''}${pk.aEnvoyer.length ? `<b>${pk.aEnvoyer.length} SMS prêt${pk.aEnvoyer.length > 1 ? 's' : ''}</b> à envoyer depuis <b>Rappels SMS</b> sur le téléphone du cabinet.` : `${nbSms} à envoyer.`}${pk.prochain ? ` Prochain paquet à ${esc(pk.prochain)}.` : ''}</div>`; })() : ''}
      ${lignes.length ? `<table class="list"><thead><tr><th>Rendez-vous</th><th>Patient</th>${r0.mail ? '<th>E-mail</th>' : ''}${r0.sms ? '<th>SMS</th>' : ''}</tr></thead><tbody>
        ${lignes.map((x) => `<tr><td>${esc(capitaliser(D.dayShort(x.r.date)))} ${esc(x.r.heure)} <span class="muted small">${esc(nomCourt(P.get(x.r.praticienId)))}</span></td><td>${esc(agNomPatient(x.p))}</td>${r0.mail ? `<td>${etat(x, 'mail')}</td>` : ''}${r0.sms ? `<td>${etat(x, 'sms')}</td>` : ''}</tr>`).join('')}
      </tbody></table>` : '<p class="muted">Aucun rendez-vous à rappeler pour l’instant.</p>'}
      <p class="hint">Un patient peut refuser les rappels (case dans sa fiche). Les rendez-vous annulés ou déjà notés (venu, absent…) ne sont pas rappelés.</p>`;
    const be = $('[data-envoyer]', box);
    if (be) be.onclick = async () => {
      be.disabled = true; be.textContent = 'Envoi en cours…';
      const res = await rpTournee({ force: true });
      toast(res.erreurs ? `${res.envoyes} envoyé${res.envoyes > 1 ? 's' : ''}, ${res.erreurs} en échec : ${RPX.derniereErreur}` : `${res.envoyes} e-mail${res.envoyes > 1 ? 's' : ''} envoyé${res.envoyes > 1 ? 's' : ''}.`, res.erreurs ? 'err' : 'ok');
      renderListe();
    };
  }
  const lireCompte = () => ({ actif: $('#rpActif', el).checked, host: $('#rpHost', el).value.trim(), port: Number($('#rpPort', el).value) || 587, ssl: $('#rpSsl', el).checked, user: $('#rpUser', el).value.trim(), from: $('#rpFrom', el).value.trim(), fromNom: $('#rpFromNom', el).value.trim() });
  const enregistrer = async () => {
    S.data.settings.rappels = { ...rpReglages(), mail: $('#rpMail', el).checked, sms: $('#rpSms', el).checked, delai: Number($('#rpDelai', el).value), heure: $('#rpHeure', el).value || '10:00',
      smsHeure: $('#rpSmsHeure', el).value || '10:00', smsPaquet: Math.max(1, Number($('#rpSmsPaquet', el).value) || 20), smsIntervalle: Number($('#rpSmsInt', el).value) || 30,
      cabinet: $('#rpCab', el).value.trim(), tel: $('#rpTel', el).value.trim(), adresse: $('#rpAdr', el).value.trim(),
      modeleSms: $('#rpModSms', el).value.trim() || RP_SMS, sujet: $('#rpSujet', el).value.trim() || RP_SUJET, modeleMail: $('#rpModMail', el).value.trim() || RP_MAIL };
    S.data.settings.rappelsMail = lireCompte();
    const mdp = $('#rpPass', el).value;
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
  onglet('liste');
}

// ---------------- Téléphone du cabinet : SMS ----------------
function rappelsMobile(d) {
  const rg = rpReglages();
  if (d.action === 'rappelsSms') {
    if (!rg.sms) return { actif: false, liste: [] };
    const pk = rpPaquetsSms();
    return { actif: true, prochain: pk.prochain, nbPaquets: pk.nbPaquets, aEnvoyer: pk.aEnvoyer.length,
      liste: pk.items.map((x) => ({ id: x.r.id, date: x.r.date, jour: D.dayShort(x.r.date), heure: x.r.heure, patient: agNomPatient(x.p), tel: x.contact, kine: nomCourt(P.get(x.r.praticienId)), texte: rpTexte(rg.modeleSms, x.r), fait: x.r.rappelSms || '', paquet: x.paquet, heurePaquet: x.heurePaquet, libere: x.libere })) };
  }
  if (d.action === 'rappelSmsFait') return rpMarquer([d.id], 'sms').then((n) => ({ ok: true, n }));
  return null;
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
