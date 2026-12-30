// Les Baux Kinés — messages aux patients
// • MS_GENRES : tous les messages, avec leur texte par SMS et par e-mail, réglables (Réglages de l'agenda › Messages, et Rappels › Messages).
//   Textes choisis dans settings.rappels (partagé entre les PC) ; une clé absente ou vide = texte proposé (msDefaut).
// • ouvrirMessage : fenêtre d'envoi unique (SMS, e-mail, ou les deux), le message se choisit dans un menu.
// • Déplacement d'un rendez-vous : settings.rappels.depPrevenir = 'propose' (par défaut) | 'auto' | 'non'.
'use strict';

const MS_QUI = [['patient', 'M. / Mme NOM'], ['civilite', 'Civilité'], ['nom', 'Nom'], ['prenom', 'Prénom']], MS_CAB = [['tel', 'Téléphone du cabinet'], ['cabinet', 'Nom du cabinet'], ['adresse', 'Adresse']];
const MS_RDV = [['jour', 'Jour'], ['date', 'Date courte'], ['heure', 'Heure'], ['kine', 'Kiné']];
const MS_ANN = [['annulation', 'Rendez-vous annulés'], ['suite', 'Prochain rendez-vous maintenu'], ['reprise', 'Pour reprendre rendez-vous'], ['kine', 'Kiné']];
const MS_GENRES = [
  { k: 'rappel', lib: 'Rappel de rendez-vous', cles: ['modeleSms', 'modeleMail', 'sujet'], mots: [...MS_QUI, ...MS_RDV, ...MS_CAB] },
  { k: 'groupe', lib: 'Rappel groupé (famille)', cles: ['groupeSms', 'groupeMail', 'groupeSujet'], mots: [['rdv', 'Les rendez-vous du jour'], ['jour', 'Jour'], ['date', 'Date courte'], ...MS_CAB] },
  { k: 'liste', lib: 'Liste de ses rendez-vous', cles: ['listeSms', 'listeMail', 'listeSujet'], mots: [['liste', 'Les rendez-vous'], ['vos', '« vos prochains rendez-vous »'], ...MS_QUI, ...MS_CAB] },
  { k: 'deplacement', lib: 'Rendez-vous déplacé', cles: ['depSms', 'depMail', 'depSujet'], mots: [['ancien', 'Ancien horaire'], ...MS_RDV, ...MS_QUI, ...MS_CAB] },
  { k: 'annulation', lib: 'Annulation par le cabinet', cles: ['annSms', 'annMail', 'annSujet'], mots: [...MS_ANN, ...MS_QUI, ...MS_CAB] },
  { k: 'absence', lib: 'Absence imprévue d’un kiné', cles: ['absSms', 'absMail', 'absSujet'], mots: [...MS_ANN, ...MS_QUI, ...MS_CAB] },
  { k: 'maintien', lib: 'Rendez-vous finalement maintenu', cles: ['maiSms', 'maiMail', 'maiSujet'], mots: [['maintien', 'Rendez-vous maintenus'], ...MS_QUI, ...MS_CAB] },
  { k: 'ordo', lib: 'Renouvellement d’ordonnance', cles: ['modeleOrdo', 'ordoMail', 'ordoSujet'], mots: [...MS_QUI, ...MS_CAB] },
  { k: 'libre', lib: 'Message libre', cles: ['libreSms', 'libreMail', 'libreSujet'], mots: [...MS_QUI, ...MS_CAB] },
];
const msGenre = (k) => MS_GENRES.find((x) => x.k === k);
// Mots clés : enregistrés « {civilite} », lisibles aussi par une version plus ancienne ; montrés et saisis « {Civilité} » (casse et accents libres)
const MS_NOMS = { cabinet: 'Cabinet', tel: 'Téléphone', adresse: 'Adresse', civilite: 'Civilité', nom: 'Nom', prenom: 'Prénom', patient: 'Patient', jour: 'Jour', date: 'Date', heure: 'Heure', kine: 'Kiné', rdv: 'Rendez-vous', liste: 'Liste', vos: 'Vos', ancien: 'Ancien', annulation: 'Annulation', suite: 'Suite', reprise: 'Reprise', maintien: 'Maintien' };
const msCleMot = (t) => { const q = norm(t.trim()); return MS_NOMS[q] ? q : Object.keys(MS_NOMS).find((k) => norm(MS_NOMS[k]) === q) || ''; };
const msJoli = (t) => String(t || '').replace(/\{(\w+)\}/g, (x, k) => (MS_NOMS[k] ? `{${MS_NOMS[k]}}` : x));
const msNu = (t) => String(t || '').replace(/\{([^{}\n]{1,20})\}/g, (x, k) => (msCleMot(k) ? `{${msCleMot(k)}}` : x));
// Propositions dès « { » : champ (texte ou zone de texte), mots [[clé, libellé]], exemple(clé) facultatif
function msProposer(champ, mots, exemple) {
  let box = null, l = [], n = 0, de = 0;
  const fermer = () => { if (box) box.remove(); box = null; removeEventListener('scroll', fermer, true); };
  const mettre = (k) => {
    const fin = champ.selectionStart, plus = champ.value[fin] === '}' ? 1 : 0;
    fermer();
    champ.focus();
    champ.setRangeText(`{${MS_NOMS[k]}}`, de, fin + plus, 'end');
    champ.dispatchEvent(new Event('input', { bubbles: true }));
  };
  const choisi = () => $$('button', box).forEach((b, i) => { b.classList.toggle('on', i === n); b.setAttribute('aria-selected', i === n); if (i === n) b.scrollIntoView({ block: 'nearest' }); });
  // Position du curseur : même texte dans un bloc invisible aux mêmes mesures
  const place = () => {
    const c = getComputedStyle(champ), r = champ.getBoundingClientRect(), d = document.createElement('div'), s = document.createElement('span');
    for (const p of ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'paddingTop', 'paddingLeft', 'paddingRight', 'borderTopWidth', 'borderLeftWidth', 'borderRightWidth', 'boxSizing']) d.style[p] = c[p];
    Object.assign(d.style, { position: 'fixed', visibility: 'hidden', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', borderStyle: 'solid', whiteSpace: champ.tagName === 'TEXTAREA' ? 'pre-wrap' : 'pre', overflowWrap: 'break-word' });
    d.textContent = champ.value.slice(0, de); s.textContent = '{'; d.appendChild(s); document.body.appendChild(d);
    const q = s.getBoundingClientRect(), x = q.left - champ.scrollLeft, bas = Math.min(q.bottom - champ.scrollTop, r.bottom), haut = Math.max(q.top - champ.scrollTop, r.top);
    d.remove();
    box.style.left = Math.max(8, Math.min(x, innerWidth - box.offsetWidth - 8)) + 'px';
    box.style.top = (bas + 4 + box.offsetHeight > innerHeight - 8 ? Math.max(8, haut - 4 - box.offsetHeight) : bas + 4) + 'px';
  };
  const voir = () => {
    const m = champ.selectionStart === champ.selectionEnd && champ.value.slice(0, champ.selectionStart).match(/\{([^{}\s]{0,20})$/), q = m ? norm(m[1]) : '';
    fermer();
    if (!m) return;
    l = mots.filter(([k]) => norm(MS_NOMS[k]).startsWith(q) || k.startsWith(q)); n = 0; de = champ.selectionStart - m[0].length;
    if (!l.length) return;
    box = document.createElement('div');
    box.className = 'ms-prop'; box.setAttribute('role', 'listbox');
    box.innerHTML = l.map(([k, lib]) => `<button type="button" role="option" tabindex="-1" data-mot="${k}"><b>{${esc(MS_NOMS[k])}}</b><span>${esc(String((exemple && exemple(k)) || lib).replace(/\s+/g, ' ').slice(0, 60))}</span></button>`).join('');
    document.body.appendChild(box);
    box.onmousedown = (e) => { e.preventDefault(); e.stopPropagation(); };
    box.onclick = (e) => { const b = e.target.closest('[data-mot]'); if (b) mettre(b.dataset.mot); };
    place(); choisi();
    addEventListener('scroll', fermer, true);
    box.addEventListener('scroll', (e) => e.stopPropagation(), true);
  };
  champ.addEventListener('input', (e) => { if (e.isTrusted) voir(); });
  champ.addEventListener('click', voir);
  champ.addEventListener('blur', fermer);
  champ.addEventListener('keydown', (e) => {
    if (!box) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { n = (n + (e.key === 'ArrowDown' ? 1 : l.length - 1)) % l.length; choisi(); }
    else if ((e.key === 'Enter' || e.key === 'Tab') && !e.isComposing) mettre(l[n][0]);
    else if (e.key === 'Escape') fermer();
    else { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) fermer(); return; }
    e.preventDefault(); e.stopPropagation();
  });
}
const MS_PIED = '\n\nÀ bientôt,\n{cabinet}\n{adresse}';
// SMS : ni « ê », ni « ’ » (hors de l'alphabet des SMS, ils font passer un message de 160 à 70 caractères)
const MS_DEFAUTS = {
  modeleSms: () => RP_SMS, modeleMail: () => RP_MAIL, sujet: () => RP_SUJET, modeleOrdo: () => RP_ORDO,
  groupeSms: () => RP_SMS_GROUPE, groupeSujet: 'Rappel : vos rendez-vous de kinésithérapie du {jour}',
  groupeMail: 'Bonjour,\n\nNous vous rappelons vos rendez-vous de kinésithérapie du {jour} :\n\n    {rdv}\n\nEn cas d’empêchement, merci de nous prévenir au plus tôt au {tel}.' + MS_PIED,
  listeSms: 'Bonjour {patient}, {vos} :\n{liste}\nEmpêchement : {tel}. {cabinet}',
  listeMail: 'Bonjour {patient},\n\nVoici {vos} de kinésithérapie :\n\n{liste}\n\nEn cas d’empêchement, merci de nous prévenir au plus tôt au {tel}.' + MS_PIED,
  listeSujet: () => RP_SUJET_LISTE,
  depSms: 'Bonjour {patient}, votre rendez-vous de kinésithérapie du {ancien} est déplacé au {jour} à {heure} avec {kine}. En cas d\'imprévu, merci de prévenir au {tel}. {cabinet}',
  depMail: 'Bonjour {patient},\n\nVotre rendez-vous de kinésithérapie du {ancien} est déplacé :\n\n    {jour} à {heure}\n    avec {kine}\n\nEn cas d’empêchement, merci de nous prévenir au plus tôt au {tel}.' + MS_PIED,
  depSujet: 'Votre rendez-vous de kinésithérapie est déplacé',
  annSms: () => AI_MODELE_UN, annSujet: () => AI_SUJET,
  annMail: 'Bonjour {patient},\n\nNous vous informons que {annulation}.\n\n{suite}\n\n{reprise}\n\nMerci de votre compréhension.' + MS_PIED,
  absSms: () => AI_MODELE, absSujet: () => AI_SUJET,
  absMail: 'Bonjour {patient},\n\nEn raison d\'une absence imprévue, {annulation}.\n\n{suite}\n\n{reprise}\n\nMerci de votre compréhension.' + MS_PIED,
  maiSms: 'Bonjour {patient}, finalement {maintien}. Merci de ne pas tenir compte du message d\'annulation. {cabinet}',
  maiMail: 'Bonjour {patient},\n\nFinalement, {maintien}.\n\nMerci de ne pas tenir compte du message d\'annulation.' + MS_PIED,
  maiSujet: 'Votre rendez-vous de kinésithérapie est maintenu',
  ordoMail: 'Bonjour {patient},\n\nVos séances de kinésithérapie touchent à leur fin.\n\nPour continuer, pensez à faire renouveler votre ordonnance.' + MS_PIED,
  ordoSujet: 'Renouvellement de votre ordonnance de kinésithérapie',
  libreSms: 'Bonjour {patient},\n\n\n{cabinet}', libreMail: 'Bonjour {patient},\n\n\n\n{cabinet}\n{adresse}', libreSujet: 'Votre suivi de kinésithérapie',
};
const msDefaut = (cle) => (typeof MS_DEFAUTS[cle] === 'function' ? MS_DEFAUTS[cle]() : MS_DEFAUTS[cle] || '');
const msCle = (genre, canal) => msGenre(genre).cles[{ sms: 0, mail: 1, sujet: 2 }[canal]];
// Modèle réglé, sinon celui proposé
const msModele = (genre, canal, rg = rpReglages()) => { const c = msCle(genre, canal); return rg[c] || msDefaut(c); };
// Téléphone du cabinet non renseigné : les tournures qui l'annoncent disparaissent
const msSansTel = (modele, rg = rpReglages()) => (rg.tel ? modele : String(modele).replace(/ au \{tel\}/g, '').replace(/[^.\n:]* : \{tel\}\. ?/g, ''));
const msAerer = (s) => String(s).replace(/[ \t]+\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim();
// Mot vide (pas de prochain rendez-vous…) : la ligne laissée blanche disparaît
const msTasser = (s) => String(s).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
const msAncien = (a) => aiJour(a[0]) + ' à ' + aiH(a[1]);
// Patient fictif, pour l'aperçu des réglages : jamais un vrai nom
const MS_FAMILLE = [{ civilite: '', nom: 'Martin', prenom: 'Léa' }, { civilite: '', nom: 'Martin', prenom: 'Tom' }];
const MS_EXEMPLE = { id: '', civilite: 'Mme', nom: 'Martin', prenom: 'Claire' };

// Texte rempli. c : { r (rendez-vous), ancien, rdvs (liste, annulés, maintenus), prat, mat, modele, rg }
function msTexte(genre, canal, p, c = {}) {
  const rg = c.rg || rpReglages(), modele = msNu(c.modele === undefined ? msModele(genre, canal, rg) : c.modele);
  if (genre === 'annulation' || genre === 'absence') return msTasser(aiTexte(modele, p, c.rdvs || [c.r], c.annules || new Set((c.rdvs || [c.r]).map((r) => r.id)), rg));
  if (genre === 'groupe') return msTasser(rpTexteGroupe(c.rdvs, canal, modele, rg));
  if (genre === 'liste' && canal !== 'sujet') return rpTexteListe(p, { prat: c.prat !== false, mat: !!c.mat, rdvs: c.rdvs || null, modele, rg }, canal);
  const r = { date: D.today(), heure: '08:00', praticienId: '', patientId: p.id, ...(c.r || {}), _p: p }, l = c.rdvs || [r], t = P.get(l[0].praticienId), avec = t ? ' avec ' + P.display(t) : '';
  const plus = { ancien: c.ancien ? msAncien(c.ancien) : '', vos: 'vos prochains rendez-vous', maintien: l.length > 1 ? `vos rendez-vous${avec} sont maintenus : ${aiListe(l.map(aiQuand))}` : `votre rendez-vous du ${aiQuand(l[0])}${avec} est maintenu` };
  const s = rpTexte(genre === 'libre' ? modele : msSansTel(modele, rg), r, rg, plus);
  return genre === 'libre' ? msAerer(s) : msTasser(canal === 'sms' && genre === 'maintien' ? aiPropre(s) : s);
}

// Message « liste » pour des rendez-vous précis, avec ses propres mots à la place de « vos prochains rendez-vous »
const MS_LISTES = { deplaces: ['vos rendez-vous déplacés', 'Vos rendez-vous de kinésithérapie sont déplacés'], ce: ['votre rendez-vous', 'Votre rendez-vous de kinésithérapie'] };
const msTexteListe = (genre, c, p, rdvs) => (c === 'sujet' ? MS_LISTES[genre][1] : msTexte('liste', c, p, { rdvs, modele: msModele('liste', c).replace(/\{vos\}/g, MS_LISTES[genre][0]) }));

// ---------------- Réglages : deux catégories, SMS et e-mail ----------------
// Dessine l'écran dans box ; lire() rend les textes modifiés { clé: texte } ('' = texte proposé) et depPrevenir
const MS_VUE = { canal: 'sms' };
const MS_DEP = [['propose', 'Proposer de prévenir le patient'], ['auto', 'Prévenir automatiquement'], ['non', 'Ne rien proposer']];
function msMonter(box, reglages = rpReglages) {
  const rg = rpReglages(), champ = (cle, sujet) => (sujet ? `<input type="text" data-ms="${cle}" id="${{ sujet: 'rpSujet' }[cle] || 'ms-' + cle}" value="${esc(msJoli(rg[cle] || msDefaut(cle)))}">`
    : `<textarea data-ms="${cle}" id="${{ modeleSms: 'rpModSms', modeleMail: 'rpModMail', modeleOrdo: 'rpModOrdo' }[cle] || 'ms-' + cle}" rows="${/Mail$/.test(cle) ? 9 : 4}">${esc(msJoli(rg[cle] || msDefaut(cle)))}</textarea>`);
  const carte = (g, canal) => { const cle = msCle(g.k, canal), suj = msCle(g.k, 'sujet'); return `<details class="ms-carte" name="ms-${canal}" data-msg="${g.k}|${canal}"><summary><b>${esc(g.lib)}</b><span class="ms-perso" hidden>personnalisé</span><span class="ms-ap"></span></summary>
      <div class="ms-corps">${canal === 'mail' ? `<label class="field"><span>Objet</span>${champ(suj, true)}</label>` : ''}<label class="field"><span>Message <span class="muted small" data-msnb></span></span>${champ(cle)}</label>
      <div class="rp-mots" aria-label="Insérer un mot">${g.mots.map(([k, l]) => `<button type="button" class="chip" data-code="${k}" title="Insérer {${esc(MS_NOMS[k])}}">${esc(l)}</button>`).join('')}</div>
      <div class="ms-ex"><span class="muted small">Exemple</span><div data-msex></div></div>
      <button type="button" class="link-btn small" data-msdef>Revenir au message proposé</button></div></details>`; };
  box.innerHTML = `<div class="seg ms-canaux" role="tablist"><button type="button" role="tab" data-msc="sms">${ico('sms', 17)} SMS</button><button type="button" role="tab" data-msc="mail">${ico('mail', 17)} E-mail</button></div>
    ${['sms', 'mail'].map((c) => `<div data-mscat="${c}">${MS_GENRES.map((g) => carte(g, c)).join('')}</div>`).join('')}
    <label class="pm-ligne ms-dep"><b>Quand un rendez-vous est déplacé</b><select data-msdep>${MS_DEP.map(([v, t]) => `<option value="${v}" ${(rg.depPrevenir || 'propose') === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  const montrer = (c) => { MS_VUE.canal = c; $$('[data-msc]', box).forEach((b) => { const on = b.dataset.msc === c; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); }); $$('[data-mscat]', box).forEach((x) => { x.hidden = x.dataset.mscat !== c; }); };
  $$('[data-msc]', box).forEach((b) => b.onclick = () => montrer(b.dataset.msc));
  const demain = () => { let d = D.addDays(D.today(), 1); while (!agOuvert(d) && d < D.addDays(D.today(), 15)) d = D.addDays(d, 1); return d; };
  const ex = (d, h) => ({ id: 'ex' + d + h, date: d, heure: h, duree: 30, praticienId: (agPraticiens()[0] || {}).id || '', patientId: '', statut: '', materiels: [], _p: MS_EXEMPLE });
  const remplir = (k, canal, modele) => {
    if (k === 'groupe') try { return msTexte(k, canal, MS_EXEMPLE, { rdvs: MS_FAMILLE.map((p, i) => ({ ...ex(demain(), ['14:00', '14:30'][i]), _p: p })), modele, rg: { ...rpReglages(), ...reglages() } }); } catch { return ''; }
    const r = ex(demain(), '10:15'), r2 = ex(D.addDays(demain(), 7), '10:15');
    try { return msTexte(k, canal, MS_EXEMPLE, { r, rdvs: k === 'liste' ? [r, r2] : null, ancien: [D.addDays(demain(), 2), '09:00'], modele, rg: { ...rpReglages(), ...reglages() } }); } catch { return ''; } // aperçu seulement
  };
  const apercu = (carteEl) => {
    const [k, canal] = carteEl.dataset.msg.split('|'), t = remplir(k, canal, $(`[data-ms="${msCle(k, canal)}"]`, carteEl).value || msDefaut(msCle(k, canal)));
    $('[data-msex]', carteEl).textContent = t;
    $('.ms-ap', carteEl).textContent = t.replace(/\s+/g, ' ');
    if (canal === 'sms') $('[data-msnb]', carteEl).textContent = `(${rpNbTxt(t)})`;
    $('.ms-perso', carteEl).hidden = !$$('[data-ms]', carteEl).some((c) => c.value.trim() && msNu(c.value).trim() !== msDefaut(c.dataset.ms).trim());
  };
  const cartes = $$('[data-msg]', box), tout = () => cartes.forEach(apercu);
  for (const c of cartes) {
    let actif = $('textarea', c);
    const [k, canal] = c.dataset.msg.split('|');
    $$('[data-ms]', c).forEach((x) => msProposer(x, msGenre(k).mots, (mot) => remplir(k, canal, `{${mot}}`)));
    $$('[data-ms]', c).forEach((x) => { x.addEventListener('focus', () => { actif = x; }); x.addEventListener('input', () => apercu(c)); });
    $$('[data-code]', c).forEach((b) => b.onclick = () => { actif.focus(); actif.setRangeText(`{${MS_NOMS[b.dataset.code]}}`, actif.selectionStart, actif.selectionEnd, 'end'); actif.dispatchEvent(new Event('input', { bubbles: true })); });
    $('[data-msdef]', c).onclick = () => $$('[data-ms]', c).forEach((x) => { x.value = msJoli(msDefaut(x.dataset.ms)); x.dispatchEvent(new Event('input', { bubbles: true })); });
  }
  montrer(MS_VUE.canal); tout();
  // Seulement ce qui a changé ici : un message réglé entre-temps dans l'autre fenêtre n'est pas écrasé
  const avant = Object.fromEntries($$('[data-ms]', box).map((x) => [x.dataset.ms, x.value])), dep0 = $('[data-msdep]', box).value;
  const lire = () => {
    const out = {};
    for (const x of $$('[data-ms]', box)) if (x.value !== avant[x.dataset.ms]) { const v = msNu(x.value).trim(); out[x.dataset.ms] = v && v !== msDefaut(x.dataset.ms).trim() ? v : msDefaut(x.dataset.ms); }
    if ($('[data-msdep]', box).value !== dep0) out.depPrevenir = $('[data-msdep]', box).value;
    return out;
  };
  return { lire, apercus: tout };
}

// ---------------- Contact manquant : saisi au moment d'écrire ----------------
// canal : 'sms', 'mail', 'deux' (les deux), '' (l'un ou l'autre)
const ctManque = (p, canal) => { const tel = !rpMobile(p), mail = !rpMailOk(p && p.email); return canal === 'sms' ? tel : canal === 'mail' ? mail : canal === 'deux' ? tel || mail : tel && mail; };
// Moyens à proposer malgré tout : le contact manque, il peut être saisi (e-mail envoyé par l'appli : compte réglé)
const ctSaisissables = (p, compte = true) => (p ? [...(ctManque(p, 'sms') ? ['sms'] : []), ...(ctManque(p, 'mail') && (!compte || rpMailPret()) ? ['mail'] : [])] : []);
// Demande le numéro ou l'e-mail, l'enregistre dans la fiche ; rend le patient à jour (tout de suite si rien ne manque), ou null
function ctSaisir(p, canal, bouton = 'Enregistrer et envoyer') {
  if (!ctManque(p, canal)) return Promise.resolve(p);
  const tel = canal !== 'mail' && !rpMobile(p), mail = canal !== 'sms' && !rpMailOk(p.email), autres = [...new Set([p.tel, p.tel2].filter(Boolean).map(agTel))];
  return new Promise((ok) => {
    let rendu = null;
    const m = modal({
      title: agNomPatient(p), saisie: true, onClose: () => ok(rendu),
      body: `${tel ? `<label class="field"><span>${autres.length ? 'Aucun portable enregistré' : 'Aucun numéro enregistré'}, saisir le numéro</span><input type="tel" id="ctTel" autocomplete="off" placeholder="06 12 34 56 78"></label>${autres.length ? `<p class="muted small">Déjà dans sa fiche : ${esc(autres.join(' · '))}</p>` : ''}` : ''}
        ${mail ? `<label class="field" ${tel ? 'style="margin-top:12px"' : ''}><span>Aucun e-mail enregistré, saisir l’e-mail</span><input type="email" id="ctMail" autocomplete="off" placeholder="nom@exemple.fr" value="${esc(p.email || '')}"></label>` : ''}`,
      footer: `<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>${esc(bouton)}</button>`,
    });
    const el = m.el, iTel = $('#ctTel', el), iMail = $('#ctMail', el);
    setTimeout(() => (iTel || iMail).focus(), 30);
    $('[data-c]', el).onclick = () => m.close();
    $('[data-ok]', el).onclick = async () => {
      const t = iTel ? iTel.value.trim() : '', e = iMail ? iMail.value.trim() : '', non = (i, texte) => { i.focus(); toast(texte, 'err'); };
      if (iTel && (t || canal) && !rpMobileNum(t)) return non(iTel, t ? 'Un SMS demande un numéro de portable (06 ou 07).' : 'Saisissez le numéro.');
      if (iMail && (e || canal) && !rpMailOk(e)) return non(iMail, e ? 'Cette adresse e-mail n’est pas complète.' : 'Saisissez l’e-mail.');
      if (!t && !e) return non(iTel || iMail, 'Saisissez le numéro ou l’e-mail.');
      const x = agPatient(p.id);
      if (!x) { toast('Cette fiche patient n’existe plus.', 'err'); return m.close(); }
      $('[data-ok]', el).disabled = true;
      if (t) {
        // Les numéros déjà notés sont gardés ; les deux cases prises : le second passe dans la note
        const num = agTel(rpMobileNum(t));
        if (!x.tel) x.tel = num; else { if (x.tel2) x.note = [x.note, 'Autre téléphone : ' + agTel(x.tel2)].filter(Boolean).join('\n'); x.tel2 = num; }
      }
      if (e) x.email = e;
      x.maj = agNow();
      await agEnregistrer();
      rendu = x;
      m.close();
    };
  });
}

// ---------------- Envoyer un message à un patient ----------------
const msCanaux = (p) => [...(rpMobile(p) ? ['sms'] : []), ...(p && rpMailOk(p.email) ? ['mail'] : [])];
// o : { canal: 'sms' | 'mail' | 'deux', genre, rdv, ancien, rdvs (déplacés ensemble, genre 'deplaces'), apres }
function ouvrirMessage(p, o = {}) {
  const poss = msCanaux(p), rdv = o.rdv || null, mnt = aiMaintenant(), futur = !!rdv && agActif(rdv) && rdv.date + rdv.heure >= mnt, ancien = o.ancien || (rdv ? hiAncien(rdv) : null), prochains = rpListeRdv(p).filter(rpProche);
  const depl = (o.rdvs || []).filter((r) => agActif(r) && r.date + r.heure >= mnt);
  if (ctManque(p, o.canal || '')) return ctSaisir(p, o.canal || '').then((x) => { if (x) ouvrirMessage(x, o); });
  const genres = [['libre', 'Message libre'], ...(depl.length ? [['deplaces', `Rendez-vous déplacés (${depl.length})`]] : []), ...(futur ? [['rappel', 'Rappel de ce rendez-vous'], ['ce', 'Ce rendez-vous']] : []), ...(futur && ancien ? [['deplacement', 'Rendez-vous déplacé']] : []), ...(rdv && !agActif(rdv) ? [['annulation', 'Rendez-vous annulé']] : []),
    ...(prochains.length ? [['liste', `Ses prochains rendez-vous (${prochains.length})`]] : []), ['ordo', 'Renouvellement d’ordonnance']];
  let canal = o.canal || poss[0], genre = genres.some((g) => g[0] === o.genre) ? o.genre : 'libre';
  const tels = [...new Set([p.tel, p.tel2].map(rpMobileNum).filter(Boolean))], compte = rpCompte(), parPc = !!(compte.host && compte.from), brouillons = o.brouillons || {}, ctx = () => ({ r: rdv || prochains[0], ancien, rdvs: genre === 'liste' ? prochains : genre === 'annulation' ? [rdv] : null });
  const texte = (g, c) => (brouillons[g + c] !== undefined ? brouillons[g + c] : (brouillons[g + c] = MS_LISTES[g] ? msTexteListe(g, c, p, g === 'ce' ? [rdv] : depl) : msTexte(g, c, p, ctx())));
  const m = modal({
    title: 'Message à ' + agNomPatient(p), wide: true,
    body: `${rdv ? `<p class="ms-rdv">${esc(capitaliser(D.long(rdv.date)))} à ${esc(rdv.heure)}, ${esc(agNomPrat(rdv.praticienId))}${agActif(rdv) ? '' : ' <span class="lr-ann">annulé</span>'}</p>` : ''}
      <div class="ms-tete"><div class="seg" id="msCanal">${[['sms', 'SMS'], ['mail', 'E-mail'], ['deux', 'SMS et e-mail']].map(([c, t]) => `<button type="button" data-mc="${c}" ${ctManque(p, c) ? `title="${c === 'deux' ? 'Portable et e-mail : à compléter' : c === 'sms' ? 'Pas de portable : le saisir' : 'Pas d’e-mail : le saisir'}"` : ''}>${t}</button>`).join('')}</div>
        <label class="field"><span>Message</span><select id="msGenre">${genres.map(([k, t]) => `<option value="${k}" ${k === genre ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label></div>
      <div id="msSms"><div class="field"><span>SMS au ${tels.length > 1 ? `<select id="msTel">${tels.map((t) => `<option value="${t}">${esc(agTel(t))}</option>`).join('')}</select>` : `<b>${esc(agTel(tels[0] || ''))}</b>`} <span class="muted small" id="msNb"></span></span><textarea id="msTxtSms" rows="7" aria-label="SMS"></textarea></div></div>
      <div id="msMail"><label class="field"><span>Objet</span><input type="text" id="msSujet"></label><label class="field"><span>E-mail à <b>${esc(p.email || '')}</b> <span class="muted small">${parPc ? '' : 'avec ma messagerie : compte d’envoi non réglé sur ce PC'}</span></span><textarea id="msTxtMail" rows="10"></textarea></label></div>`,
    footer: `<button class="btn" data-copie>${ico('copie', 16)} Copier</button><span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Envoyer</button>`,
  });
  const el = m.el, tSms = $('#msTxtSms', el), tMail = $('#msTxtMail', el), suj = $('#msSujet', el);
  const majNb = () => { $('#msNb', el).textContent = `(${rpNbTxt(tSms.value)} · compteur : ${rpCompteur()} / ${rpMax()} sur les 30 dernières min)`; };
  const dessiner = () => {
    $$('[data-mc]', el).forEach((b) => b.classList.toggle('on', b.dataset.mc === canal));
    $('#msSms', el).hidden = canal === 'mail'; $('#msMail', el).hidden = canal === 'sms';
    tSms.value = texte(genre, 'sms'); tMail.value = texte(genre, 'mail'); suj.value = texte(genre, 'sujet');
    majNb();
    const t = canal === 'mail' ? tMail : tSms, i = genre === 'libre' ? t.value.indexOf('\n\n\n') : -1;
    setTimeout(() => { if (!el.isConnected) return; t.focus(); const x = i < 0 ? t.value.length : i + 2; t.setSelectionRange(x, x); }, 30);
  };
  $$('[data-mc]', el).forEach((b) => b.onclick = async () => {
    const c = b.dataset.mc;
    if (!ctManque(p, c)) { canal = c; return dessiner(); }
    // Contact ajouté : la fenêtre est rouverte avec lui, le texte déjà écrit est gardé
    const x = await ctSaisir(p, c, 'Enregistrer');
    if (x) { m.close(); ouvrirMessage(x, { ...o, canal: c, genre, brouillons }); }
  });
  $('#msGenre', el).onchange = (e) => { genre = e.target.value; dessiner(); };
  for (const [t, c] of [[tSms, 'sms'], [tMail, 'mail'], [suj, 'sujet']]) t.addEventListener('input', () => { brouillons[genre + c] = t.value; majNb(); });
  $('[data-copie]', el).onclick = async () => { try { await api.copyText(canal === 'mail' ? tMail.value : tSms.value); toast('Message copié.', 'ok'); } catch { /* presse-papiers occupé */ } };
  $('[data-c]', el).onclick = () => m.close();
  dessiner();
  $('[data-ok]', el).onclick = async () => {
    const faire = canal === 'deux' ? ['sms', 'mail'] : [canal], nu = (s) => s.replace(/\s+/g, ' ').trim();
    for (const c of faire) {
      const t = c === 'mail' ? tMail : tSms, modele = msTexte('libre', c, p, ctx());
      if (!t.value.trim()) { t.focus(); return toast('Le message est vide.', 'err'); }
      if (genre === 'libre' && /\n\n\n/.test(modele) && nu(t.value) === nu(modele)) { t.focus(); return toast('Complétez le message avant de l’envoyer.', 'err'); }
    }
    const b = $('[data-ok]', el), fait = [], l = { liste: prochains, deplaces: depl, ce: [rdv] }[genre] || null, sms = [];
    b.disabled = true;
    const plus = { genre: { deplaces: 'deplacement', ce: 'liste' }[genre] || genre, ...(rdv && genre !== 'deplaces' ? { pourRdv: rdv.id } : {}), ...(genre === 'annulation' && rdv.annulationId ? { annulation: rdv.annulationId, nb: 1 } : {}) };
    try {
      for (const c of faire) {
        if (c === 'mail' && !parPc) { await api.openUrl('mailto:' + encodeURIComponent(p.email.trim()) + '?subject=' + encodeURIComponent(suj.value) + '&body=' + encodeURIComponent(tMail.value)); fait.push('e-mail à envoyer dans votre messagerie'); continue; }
        const r = await rpEnvoyerListe(p, c === 'sms' ? 'cabinetSms' : 'cabinetMail', (c === 'sms' ? tSms : tMail).value, agMoiNom(), ($('#msTel', el) || {}).value || tels[0], genre === 'rappel' || genre === 'deplacement' ? rdv : null, l, { ...plus, sujet: suj.value.trim() });
        if (r.id) sms.push(r.id);
        fait.push(c === 'sms' ? 'SMS confié au téléphone du cabinet' : 'e-mail envoyé');
      }
    } catch (e) { toast((fait.length ? capitaliser(fait.join(', ')) + '. ' : '') + e.message, 'err'); if (fait.length) { canal = 'mail'; dessiner(); } b.disabled = false; return; }
    if (genre === 'annulation' && rdv.absSans) { const x = AG.rdv.find((y) => y.id === rdv.id); if (x) { delete x.absSans; x.maj = agNow(); await agEnregistrer(); } }
    if (genre === 'ordo') await trDemandee(p);
    m.close();
    if (o.apres) o.apres();
    rpCompteurs(); fenVerifier();
    if (sms.length && rpDepasse(sms)) rpLimite(sms); else toast(capitaliser(fait.join(', ')) + '.', 'ok');
  };
}

// ---------------- Rendez-vous déplacé : prévenir le patient ----------------
const depMode = () => rpReglages().depPrevenir || 'propose';
// Rendez-vous de patient, à venir, dont l'horaire ou le kiné a changé ; de : [date, heure, kiné]
// sans : même sans portable ni e-mail (ils seront demandés)
function depAnnoncer(r, de, sans = false) {
  if (r.type === 'perso' || r.statut || r.date + r.heure < aiMaintenant() || (de[0] === r.date && de[1] === r.heure && de[2] === r.praticienId)) return false;
  const p = agPatient(r.patientId);
  return !!p && !p.sansRappel && (sans || msCanaux(p).length > 0);
}
// Message automatique : il attend que le rendez-vous n'ait pas bougé pendant une minute. Demandé à la main : tout de suite.
let DEP_DELAI = 60000;
const depAttente = (e) => e.genre === 'deplacement' && !e.rappelSms && !e.rappelMail && !e.erreur && !e.sans;
function depDiffere(e) { e[e.type === 'mail' ? 'mailApres' : 'smsApres'] = new Date(Date.now() + DEP_DELAI).toISOString(); return e; }
// Annonces automatiques de plusieurs déplacements, pas encore parties, qui parlent de ces rendez-vous
const depGroupes = (l) => AG.envois.filter((e) => depAttente(e) && (e.smsApres || e.mailApres) && (e.rdvs || []).some((x) => l.some((r) => r.id === x.split('|')[0])));
// Une seule annonce pour plusieurs rendez-vous ; reprend ceux d'une annonce précédente pas encore partie
async function depGrouper(p, rdvs, qui) {
  const c = aiCanaux(p).filter(aiEcrit)[0] || '', now = agNow();
  if (!c) return ['', ''];
  const vieux = depGroupes(rdvs), ids = new Set([...vieux.flatMap((e) => e.rdvs.map((x) => x.split('|')[0])), ...rdvs.map((r) => r.id)]);
  const l = AG.rdv.filter((r) => ids.has(r.id) && agActif(r)).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  for (const e of vieux) AG.supprimes[e.id] = now;
  AG.envois = AG.envois.filter((e) => !vieux.includes(e));
  for (const x of l) await depRetirer(x, false); // une annonce plus ancienne, pas encore partie, serait fausse
  const e = depDiffere(aiEnvoi(c, p, msTexteListe('deplaces', c, p, l), qui, { genre: 'deplacement', nbRdv: l.length, rdvs: l.map((x) => x.id + '|' + x.date + x.heure), sujet: msTexteListe('deplaces', 'sujet', p, l) }));
  if (c === 'mail') aiFile([e.id]);
  await agEnregistrer(); aiEnvoyerMails().catch(() => {});
  return [c, e.id];
}
// Rendez-vous annulé ou supprimé avant le départ de l'annonce : elle n'a plus lieu d'être
function depPerimer() {
  const l = AG.envois.filter((e) => depAttente(e) && (e.smsApres || e.mailApres) && e.rdvId && !AG.rdv.some((r) => r.id === e.rdvId && agActif(r)));
  for (const e of l) AG.supprimes[e.id] = agNow();
  if (l.length) AG.envois = AG.envois.filter((e) => !l.includes(e));
}
// Message de déplacement ; un précédent pas encore parti est remplacé (le patient ne connaît que l'horaire d'avant)
async function depEnvoyer(r, de, canal, qui, auto = false) {
  const p = agPatient(r.patientId), siens = AG.envois.filter((e) => depAttente(e) && e.rdvId === r.id);
  const c = canal || aiCanaux(p).filter(aiEcrit)[0], ancien = (siens[0] && siens[0].ancien) || de;
  if (!c) return '';
  if (auto && depGroupes([r]).length) return (await depGrouper(p, [r], qui))[0];
  await depRetirer(r, false);
  if (auto && siens.length && ancien[0] === r.date && ancien[1] === r.heure && ancien[2] === r.praticienId) { await agEnregistrer(); return ''; } // revenu à l'horaire que le patient connaît
  const e = aiEnvoi(c, p, msTexte('deplacement', c, p, { r, ancien }), qui, { genre: 'deplacement', rdvId: r.id, rdvQuand: r.date + r.heure, ancien, sujet: msTexte('deplacement', 'sujet', p, { r, ancien }) });
  if (auto) depDiffere(e);
  if (c === 'mail') aiFile([e.id]);
  await agEnregistrer();
  aiEnvoyerMails().catch(() => {});
  return c;
}
// Retire l'annonce pas encore partie ; true = le patient a déjà reçu un déplacement
async function depRetirer(r, enregistrer = true) {
  const l = AG.envois.filter((e) => e.genre === 'deplacement' && e.rdvId === r.id), attente = l.filter((e) => !e.rappelSms && !e.rappelMail && !e.erreur && !e.sans), now = agNow();
  for (const e of attente) AG.supprimes[e.id] = now;
  AG.envois = AG.envois.filter((e) => !attente.includes(e));
  if (enregistrer && attente.length) await agEnregistrer();
  return l.some((e) => !attente.includes(e) && !e.erreur && !e.sans && e.rdvQuand === r.date + r.heure);
}
// Retire une annonce de plusieurs déplacements pas encore partie ; true = le patient l'a déjà reçue
async function depRetirerListe(id, enregistrer = true) {
  const e = AG.envois.find((x) => x.id === id);
  if (!e || e.erreur || e.sans) return false;
  if (e.rappelSms || e.rappelMail) return true;
  AG.supprimes[id] = agNow();
  AG.envois = AG.envois.filter((x) => x.id !== id);
  if (enregistrer) await agEnregistrer();
  return false;
}
// Après un déplacement enregistré : { texte, boutons, envoi (message unique, si plusieurs) } pour la notification. l : [[rendez-vous, ancien horaire]], même patient
async function depSuite(l, qui = agMoiNom()) {
  const rien = { texte: '', boutons: [], auto: false }, mode = depMode(), bons = l.filter(([r, de]) => depAnnoncer(r, de, mode === 'propose'));
  if (!bons.length || mode === 'non') return rien;
  const [r, de] = bons[0], p = agPatient(r.patientId), un = bons.length === 1;
  const relu = (y) => AG.rdv.find((x) => x.id === y.id);
  if (mode === 'propose') return { ...rien, boutons: [['Prévenir le patient…', () => ouvrirMessage(agPatient(p.id), un ? { rdv: relu(r) || r, ancien: de, genre: 'deplacement' } : { rdvs: bons.map((x) => relu(x[0])).filter(Boolean), genre: 'deplaces' })]] };
  let c = '', envoi = '';
  if (un) c = await depEnvoyer(r, de, '', qui, true);
  else [c, envoi] = await depGrouper(p, bons.map((x) => x[0]), qui);
  return { ...rien, auto: !!c, envoi, texte: c ? ` ${AI_CANAUX[c]} au patient dans une minute.` : '' };
}
