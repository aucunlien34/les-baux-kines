// Soins à domicile : demandes de patients (appel, début des soins, motif, post-opératoire, fréquence)
// et répartition des jours (lundi → vendredi) entre les titulaires, jusqu'à la fréquence prévue.
'use strict';

const JOURS_DOM = [['1', 'Lun', 'lundi'], ['2', 'Mar', 'mardi'], ['3', 'Mer', 'mercredi'], ['4', 'Jeu', 'jeudi'], ['5', 'Ven', 'vendredi']];
const domFreq = (x) => Math.max(1, Math.min(5, Number(x.frequence) || 1));
const domPris = (x) => JOURS_DOM.filter(([j]) => x.jours && x.jours[j] && P.get(x.jours[j])).length;
const domAPourvoir = () => S.data.domiciles.filter((x) => !x.termine && domPris(x) < domFreq(x)).length;
// ---------------- Soins à domicile ↔ fiches patients de l'agenda ----------------
const domDuPatient = (id) => (S.data && S.data.domiciles ? S.data.domiciles.filter((x) => x.patientId === id || AGX.alias.get(x.patientId) === id) : []);
const domCle = (s) => norm(String(s || '')).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).sort().join(' ');
// Relie la demande à une fiche patient (existante : même nom, ou création). Renvoie true si l'agenda a changé.
function domLierPatient(x, idNouveau) {
  if (typeof AG === 'undefined' || !AG || !x.patient) return false;
  const now = agNow();
  let p = x.patientId ? agPatient(x.patientId) : null;
  if (!p) {
    const cle = domCle(x.patient.replace(/^(mme|m\.|mr|madame|monsieur)\s+/i, ''));
    const chiffres = String(x.telephone || '').replace(/\D/g, '');
    const memes = AG.patients.filter((q) => domCle(`${q.nom} ${q.prenom}`) === cle);
    p = memes.find((q) => chiffres && `${q.tel || ''} ${q.tel2 || ''}`.replace(/\D/g, '').includes(chiffres)) || (memes.length === 1 ? memes[0] : null);
    if (p) { x.patientId = p.id; }
    else {
      const n = devinerNouveau(x.patient.replace(/^(mme|m\.|mr|madame|monsieur)\s+/i, ''));
      p = { id: idNouveau || 'pd' + x.id, civilite: '', nom: n.nom, prenom: n.prenom, naissance: '', tel: x.telephone || '', tel2: '', email: '', adresse: adresseComplete(x).replace(/\s*\n\s*/g, ', '), kineId: '', note: '', creeLe: now, maj: now, creePar: 'Soins à domicile' };
      AG.patients.push(p); x.patientId = p.id;
      return true;
    }
  }
  // Coordonnées manquantes sur la fiche : reprises de la demande
  let modif = false;
  if (!p.tel && !p.tel2 && x.telephone) { p.tel = x.telephone; modif = true; }
  if (!p.adresse && x.adresse) { p.adresse = adresseComplete(x).replace(/\s*\n\s*/g, ', '); modif = true; }
  if (modif) p.maj = now;
  return modif;
}
// Anciennes demandes (avant 2.0.6) : reliées une fois à une fiche patient
async function domLierTous() {
  if (typeof AG === 'undefined' || !AG || !S.data || !S.data.domiciles) return;
  let ag = false, data = false;
  for (const x of S.data.domiciles) { if (x.patientId || !x.patient) continue; if (domLierPatient(x)) ag = true; data = true; }
  if (ag) await agEnregistrer();
  if (data) await persist();
}
const initiales = (p) => (p ? `${(p.prenom || '').charAt(0)}${(p.nom || '').charAt(0)}`.toUpperCase() : '?');

function renderDomiciles(main) {
  const tab = S.domTab || 'cours';
  const titus = P.list('titulaire', { court: true });
  const moi = P.get(S.data.settings.moi) ? S.data.settings.moi : '';
  const enCours = S.data.domiciles.filter((x) => !x.termine), termines = S.data.domiciles.filter((x) => x.termine);
  const list = (tab === 'cours' ? enCours : termines).slice().sort((a, b) => {
    if (tab === 'termines') return (b.termine || '').localeCompare(a.termine || '');
    const pa = domPris(a) >= domFreq(a), pb = domPris(b) >= domFreq(b);
    return (pa - pb) || (a.dateDebut || '9999').localeCompare(b.dateDebut || '9999');
  });
  main.innerHTML = `
    <div class="page">
      <div class="page-head">
        <div><h1>Soins à domicile</h1>
          <div class="muted aide" style="margin-top:4px">Chaque titulaire coche les jours qu’il prend, jusqu’à la fréquence prévue pour le patient.</div></div>
        <button class="btn primary" data-new>+ Nouvelle demande</button>
      </div>
      <div class="toolbar">
        <div class="tabs">
          <button class="${tab === 'cours' ? 'on' : ''}" data-tab="cours">En cours (${enCours.length})</button>
          <button class="${tab === 'termines' ? 'on' : ''}" data-tab="termines">Terminés (${termines.length})</button>
        </div>
        <label class="row dom-moi"><span class="small" style="font-weight:600">Je coche pour :</span>
          <select id="domMoi" style="width:auto">${titus.length ? `<option value="">— Choisir le titulaire —</option>${titus.map((t) => `<option value="${t.id}" ${t.id === moi ? 'selected' : ''}>${esc(nomCourt(t))}</option>`).join('')}` : '<option value="">Aucun titulaire dans l’annuaire</option>'}</select></label>
      </div>
      <div id="dlist"></div>
    </div>`;

  // Ancienneté des demandes en cours, comparées entre elles : la plus récente en vert, la plus ancienne en rouge
  const ageJours = (x) => (x.dateAppel ? Math.max(0, Math.round((D.parse(D.today()) - D.parse(x.dateAppel)) / 86400000)) : null);
  const ages = enCours.map(ageJours).filter((a) => a !== null);
  // Échelle : la demande la plus ancienne, et au moins 14 jours (des demandes toutes récentes restent vertes)
  const echelle = Math.max(14, ...ages);
  const dateAppelHtml = (x) => {
    if (!x.dateAppel) return '—';
    const a = ageJours(x);
    if (x.termine) return esc(D.fr(x.dateAppel));
    const h = Math.round(120 - 120 * Math.min(1, a / echelle));
    return `<span class="dom-age" style="--h:${h}" title="${a ? `Appel il y a ${a} jour${a > 1 ? 's' : ''}` : 'Appel aujourd’hui'}">${esc(D.fr(x.dateAppel))}</span>`;
  };

  const el = $('#dlist', main);
  if (!list.length) {
    el.innerHTML = `<div class="empty-state">${tab === 'cours' ? 'Aucune demande de soins à domicile en cours.<br>Cliquez sur « Nouvelle demande » à chaque appel de patient.' : 'Aucun patient terminé.'}</div>`;
  } else {
    el.innerHTML = `<div class="table-wrap"><table class="list dom-table"><thead><tr>
        <th>Patient</th><th>Appel</th><th>Début des soins</th><th>Fréquence</th>
        ${JOURS_DOM.map(([, c]) => `<th class="dj-th">${c}</th>`).join('')}
        <th>Prise en charge</th><th></th></tr></thead><tbody>
      ${list.map((x) => {
        const f = domFreq(x), n = domPris(x), complet = n >= f;
        return `<tr class="${x.postOp ? 'dom-postop' : ''}">
          <td>${agNomLien(agPatient(x.patientId), x.patient)}${x.postOp ? ' <span class="tag postop">Post-op</span>' : ''}
            ${x.motif ? `<div class="small">${esc(x.motif)}</div>` : ''}
            ${x.adresse || x.telephone ? `<div class="dom-contact small">${x.adresse ? `<button class="dom-lien" data-maps="${esc(adresseComplete(x))}" title="Ouvrir dans Google Maps">📍 ${esc(adresseComplete(x).replace(/\n/g, ', '))}</button>` : ''}${x.telephone ? `<button class="dom-lien" data-tel="${esc(telFormat(x.telephone))}" title="Cliquer pour copier le numéro">📞 ${esc(telFormat(x.telephone))}</button>` : ''}</div>` : ''}</td>
          <td class="small">${dateAppelHtml(x)}</td>
          <td class="small">${x.dateDebut ? esc(D.dayShort(x.dateDebut)) + '/' + D.parse(x.dateDebut).getFullYear() : '—'}</td>
          <td><b>${f}</b> × / sem.</td>
          ${JOURS_DOM.map(([j, , long]) => {
            const t = x.jours && P.get(x.jours[j]);
            const bloque = !t && (complet || !!x.termine);
            return `<td class="dj-td"><button class="dj ${t ? 'on' : ''} ${bloque ? 'off' : ''}" data-dom="${x.id}" data-j="${j}"
              ${t ? `style="--c:${couleurTitulaire(t.id)}" title="${esc(long)} : ${esc(nomCourt(t))}"` : `title="${bloque ? 'Fréquence atteinte' : esc(long) + ' : libre — cliquer pour le prendre'}"`}
              ${x.termine ? 'disabled' : ''}>${t ? esc(initiales(t)) : ''}</button></td>`;
          }).join('')}
          <td>${x.termine ? `<span class="tag grey">Terminé le ${esc(D.fr(x.termine))}</span>` : complet ? '<span class="tag ok">Complet</span>' : `<span class="tag terre">${f - n} jour${f - n > 1 ? 's' : ''} à pourvoir</span>`}</td>
          <td><div class="acts"><button class="btn sm" data-mail="${x.id}" title="Envoyer la fiche par e-mail à un titulaire">✉ Envoyer</button><button class="btn sm" data-edit="${x.id}">Modifier</button></div></td></tr>`;
      }).join('')}</tbody></table></div>
      ${tab === 'cours' ? `<div class="pl-leg" style="margin-top:10px">${titus.map((t) => `<span><i style="--c:${couleurTitulaire(t.id)}"></i>${esc(initiales(t))} = ${esc(nomCourt(t))}</span>`).join('')}</div>` : ''}`;
  }

  $$('[data-tab]', main).forEach((b) => b.onclick = () => { S.domTab = b.dataset.tab; render(); });
  $('[data-new]', main).onclick = () => openDomicileEditor(null);
  $('#domMoi').onchange = async (e) => { S.data.settings.moi = e.target.value; await persist(); };
  $$('[data-edit]', el).forEach((b) => b.onclick = () => openDomicileEditor(S.data.domiciles.find((x) => x.id === b.dataset.edit)));
  $$('[data-dom]', el).forEach((b) => b.onclick = () => basculerJour(b.dataset.dom, b.dataset.j));
  bindContacts(el);
  $$('[data-mail]', el).forEach((b) => b.onclick = () => envoyerFiche(S.data.domiciles.find((x) => x.id === b.dataset.mail)));
}

// Téléphone français écrit par paires (0612345678 → 06 12 34 56 78)
function telFormat(t) {
  const v = String(t || '').trim();
  const d = v.replace(/[^\d+]/g, '');
  if (/^0\d{9}$/.test(d)) return d.replace(/(\d{2})(?=\d)/g, '$1 ');
  if (/^\+33\d{9}$/.test(d)) return '+33 ' + d.slice(3, 4) + ' ' + d.slice(4).replace(/(\d{2})(?=\d)/g, '$1 ');
  return v;
}
// Adresse du patient : rue (x.adresse) + ville (x.ville, Poussan si vide)
const VILLE_DEFAUT = '34560 Poussan';
// Anciennes fiches (adresse sur plusieurs lignes) : la dernière ligne avec un code postal devient la ville
function separerAdresse(x) {
  if (x.ville !== undefined) return { rue: String(x.adresse || '').trim(), ville: String(x.ville || '').trim() };
  const lignes = String(x.adresse || '').split('\n').map((l) => l.trim()).filter(Boolean);
  const i = lignes.length > 1 ? lignes.length - 1 : -1;
  if (i > 0 && /\b\d{5}\b|^[A-ZÀ-Ü]/.test(lignes[i])) return { rue: lignes.slice(0, i).join('\n'), ville: lignes[i] };
  // Une seule ligne « rue, ville » : la partie après la dernière virgule est la ville (sauf si c'est un n° de rue)
  const m = lignes.length === 1 && lignes[0].match(/^(.*\S)\s*,\s*([^,]+)$/);
  if (m && !/^\d+\s*(bis|ter)?\s+\D/i.test(m[2])) return { rue: m[1], ville: m[2] };
  return { rue: lignes.join('\n'), ville: '' };
}
function adresseComplete(x) {
  const { rue, ville } = separerAdresse(x);
  return rue ? `${rue}\n${ville || VILLE_DEFAUT}` : '';
}
const mapsUrl = (adresse) => 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(String(adresse || '').replace(/\s*\n\s*/g, ', '));

function bindContacts(root) {
  $$('[data-maps]', root).forEach((b) => b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); api.openUrl(mapsUrl(b.dataset.maps)); });
  $$('[data-tel]', root).forEach((b) => b.onclick = async (e) => {
    e.preventDefault(); e.stopPropagation();
    try { await api.copyText(b.dataset.tel); toast('Numéro copié : ' + b.dataset.tel, 'ok'); }
    catch (err) { toast(b.dataset.tel); }
  });
}

// ---- Envoi de la fiche par e-mail (ouvre la messagerie : Outlook…) ----
function ficheMailTexte(x, dest) {
  const L = [];
  const moi = P.get(S.data.settings.moi);
  L.push(`Bonjour${dest && dest.prenom ? ' ' + dest.prenom : ''},`, '');
  L.push('Voici la fiche d’un patient pour des soins à domicile :', '');
  L.push('Patient : ' + (x.patient || '—') + (x.postOp ? '  (POST-OPÉRATOIRE)' : ''));
  if (x.motif) L.push('Motif : ' + x.motif);
  if (x.dateDebut) L.push('Début des soins : ' + D.long(x.dateDebut));
  L.push('Fréquence : ' + domFreq(x) + ' fois par semaine');
  const pris = JOURS_DOM.filter(([j]) => x.jours && P.get(x.jours[j])).map(([j, , long]) => long + ' (' + P.display(P.get(x.jours[j])) + ')');
  if (pris.length) L.push('Jours déjà pris : ' + pris.join(', '));
  const reste = Math.max(0, domFreq(x) - domPris(x));
  if (!x.termine) L.push(reste > 0 ? `Reste à pourvoir : ${reste} jour${reste > 1 ? 's' : ''} par semaine` : 'Prise en charge complète.');
  if (x.telephone) L.push('Téléphone : ' + telFormat(x.telephone));
  if (x.adresse) {
    L.push('Adresse : ' + adresseComplete(x).replace(/\s*\n\s*/g, ', '));
    L.push('Itinéraire : ' + mapsUrl(adresseComplete(x)));
  }
  if (x.dateAppel) L.push('Appel du ' + D.fr(x.dateAppel));
  if (x.notes) L.push('', 'Notes : ' + x.notes);
  L.push('', 'Bien cordialement,');
  if (moi) L.push(P.display(moi));
  return L.join('\r\n');
}

function envoyerFiche(x) {
  if (!x) return;
  const titus = P.list('titulaire', { court: true });
  if (!titus.length) return toast('Aucun titulaire dans l’annuaire.', 'err');
  const moi = S.data.settings.moi;
  const defaut = (titus.find((t) => t.id !== moi && t.email) || titus.find((t) => t.email) || titus[0]).id;
  const m = modal({
    title: 'Envoyer la fiche par e-mail',
    body: `<p class="muted" style="margin-top:0">Patient : <b>${esc(x.patient || '—')}</b>${x.postOp ? ' <span class="tag postop">Post-op</span>' : ''}. Choisissez le titulaire : le message s’ouvre dans votre messagerie, déjà rédigé, pour le relire avant de l’envoyer.</p>
      <label class="field"><span>Titulaire</span><select id="domDest">${titus.map((t) => `<option value="${t.id}" ${t.id === defaut ? 'selected' : ''}>${esc(nomCourt(t))}${t.email ? ' — ' + esc(t.email) : ''}</option>`).join('')}</select></label>
      <div class="small warn" id="domDestInfo" hidden>Pas d’adresse e-mail : à compléter dans l’annuaire (sinon, saisissez-la dans la messagerie).</div>
      <div class="notice info mail-info" hidden style="margin-top:12px"></div>`,
    footer: '<button class="btn" data-c>Annuler</button><button class="btn" data-copy>📋 Copier le message</button><button class="btn primary" data-go>✉ Ouvrir le message</button>',
  });
  const info = $('.mail-info', m.el), go = $('[data-go]', m.el), copy = $('[data-copy]', m.el);
  const majDest = () => { const t = P.get($('#domDest', m.el).value); $('#domDestInfo', m.el).hidden = !t || !!t.email; };
  $('#domDest', m.el).onchange = majDest; majDest();
  const montrer = (html) => { info.innerHTML = html; info.hidden = false; };
  const sansMessagerie = (html) => {
    go.style.display = 'none'; copy.classList.add('primary');
    montrer(html);
  };
  const preparer = () => {
    const t = P.get(($('#domDest', m.el) || {}).value);
    const sujet = 'Soins à domicile : ' + (x.patient || 'patient') + (x.postOp ? ' (post-op)' : '') + (x.dateDebut ? ' – début ' + D.fr(x.dateDebut) : '');
    return { t, sujet, texte: ficheMailTexte(x, t) };
  };
  // Messagerie installée ? (application qui ouvre les liens e-mail dans Windows)
  api.mailApp().then((app) => {
    if (!app) sansMessagerie('<b>Aucune messagerie (Outlook…) n’est installée sur ce PC.</b><br>Copiez le message, puis collez-le (Ctrl+V) dans votre messagerie en ligne (Gmail, Outlook.com…).');
    else go.textContent = '✉ Ouvrir dans ' + app;
  }).catch(() => {});
  $('[data-c]', m.el).onclick = () => m.close();
  copy.onclick = async () => {
    const { t, sujet, texte } = preparer();
    const tout = (t && t.email ? 'À : ' + t.email + '\r\n' : '') + 'Objet : ' + sujet + '\r\n\r\n' + texte;
    try { await api.copyText(tout); } catch (e) { return toast('Copie impossible : ' + e.message, 'err'); }
    m.close();
    toast('Message copié : collez-le (Ctrl+V) dans un nouveau message de votre messagerie.', 'ok');
  };
  go.onclick = async () => {
    const { t, sujet, texte } = preparer();
    const url = 'mailto:' + encodeURIComponent((t && t.email) || '').replace(/%40/g, '@') + '?subject=' + encodeURIComponent(sujet) + '&body=' + encodeURIComponent(texte);
    try { await api.openUrl(url); } catch (e) {
      return sansMessagerie('<b>La messagerie n’a pas pu s’ouvrir.</b><br>Copiez le message, puis collez-le (Ctrl+V) dans votre messagerie.');
    }
    // La fenêtre reste ouverte : si rien ne s'est ouvert (Outlook non configuré…), on peut encore copier
    go.textContent = '✉ Ouvrir à nouveau'; go.classList.remove('primary');
    $('[data-c]', m.el).textContent = 'Fermer';
    montrer('Le message s’est ouvert dans votre messagerie' + (t && t.email ? '' : ' (saisissez l’adresse du destinataire)') + '.<br><b>Rien ne s’est ouvert ?</b> Cliquez sur « Copier le message » et collez-le dans votre messagerie.');
  };
}

async function basculerJour(id, j) {
  const x = S.data.domiciles.find((d) => d.id === id);
  if (!x || x.termine) return;
  const moi = S.data.settings.moi;
  const jour = JOURS_DOM.find(([k]) => k === j)[2];
  if (!P.get(moi)) {
    toast('Choisissez d’abord pour quel titulaire vous cochez (« Je coche pour »).', 'err');
    $('#domMoi') && $('#domMoi').focus();
    return;
  }
  x.jours = x.jours || {};
  const cur = P.get(x.jours[j]);
  if (cur) {
    if (cur.id === moi) delete x.jours[j];
    else {
      if (!await ask({ title: 'Jour déjà pris', message: `Le ${jour} est pris par <b>${esc(nomCourt(cur))}</b>.<br>Le prendre à sa place ?`, ok: 'Prendre ce jour' })) return;
      x.jours[j] = moi;
    }
  } else {
    const f = domFreq(x);
    if (domPris(x) >= f) return toast(`Fréquence atteinte (${f} fois par semaine). Décochez un jour ou modifiez la fréquence.`);
    x.jours[j] = moi;
  }
  await persist();
  render();
}

function openDomicileEditor(item, pre) {
  const isNew = !item;
  const x = item ? structuredClone(item) : { id: uid(), patient: '', telephone: '', adresse: '', ville: '', dateAppel: D.today(), dateDebut: '', motif: '', postOp: false, frequence: 2, jours: {}, termine: '', notes: '', ...(pre || {}) };
  const adr0 = separerAdresse(x);
  const m = modal({
    title: isNew ? 'Nouvelle demande de soins à domicile' : x.patient, saisie: true,
    nav: { cle: isNew ? '' : 'dom:' + x.id, nom: () => 'Domicile · ' + (x.patient || 'nouveau'), vide: () => isNew },
    body: `
      <form class="grid2" id="df" autocomplete="off">
        <label class="field full"><span>Patient <span class="hint">(nom et prénom)</span></span><input type="text" name="patient" value="${esc(x.patient)}" required></label>
        <label class="field"><span>Date d’appel</span><input type="date" name="dateAppel" value="${esc(x.dateAppel)}"></label>
        <label class="field"><span>Date de début des soins</span><input type="date" name="dateDebut" value="${esc(x.dateDebut)}"></label>
        <label class="field full"><span>Motif</span><input type="text" name="motif" value="${esc(x.motif)}" placeholder="ex. rééducation après prothèse de hanche"></label>
        <label class="check full dom-postop-check"><input type="checkbox" name="postOp" ${x.postOp ? 'checked' : ''}>
          <span><b>Post-opératoire</b> <span class="muted small">(le patient sera signalé par l’étiquette</span> <span class="tag postop">Post-op</span><span class="muted small">)</span></span></label>
        <label class="field"><span>Fréquence <span class="hint">(nombre de fois par semaine, du lundi au vendredi)</span></span>
          <select name="frequence">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${n === domFreq(x) ? 'selected' : ''}>${n} fois par semaine</option>`).join('')}</select></label>
        <label class="field"><span>Téléphone</span><input type="tel" name="telephone" value="${esc(telFormat(x.telephone))}" placeholder="06 12 34 56 78"></label>
        <label class="field"><span>Adresse</span><input type="text" name="adresse" value="${esc(adr0.rue.replace(/\n/g, ', '))}" placeholder="N° et rue"></label>
        <label class="field"><span>Ville</span><input type="text" name="ville" value="${esc(adr0.ville)}" placeholder="${VILLE_DEFAUT}"></label>
        <div class="full"><button type="button" class="link-btn small" data-voirmaps>📍 Voir sur Google Maps</button></div>
        <label class="field full"><span>Notes</span><textarea name="notes" rows="2">${esc(x.notes)}</textarea></label>
      </form>`,
    footer: `${isNew ? '' : `<button class="btn danger" data-del style="margin-right:auto">Supprimer</button>
        <button class="btn" data-envoi>✉ Envoyer par mail</button>
        <button class="btn" data-fin>${x.termine ? 'Reprendre les soins' : 'Soins terminés'}</button>`}
      <button class="btn" data-cancel>Annuler</button><button class="btn primary" data-save>Enregistrer</button>`,
  });
  const f = $('#df', m.el);
  bindCaps(f.adresse, 'adresse'); bindCaps(f.ville, 'adresse');
  f.telephone.addEventListener('blur', () => { f.telephone.value = telFormat(f.telephone.value); });
  const voir = $('[data-voirmaps]', m.el);
  const majVoir = () => { voir.parentElement.style.display = f.adresse.value.trim() ? '' : 'none'; };
  majVoir(); f.adresse.addEventListener('input', majVoir);
  voir.onclick = (e) => { e.preventDefault(); api.openUrl(mapsUrl(adresseComplete({ adresse: CAP.adresse(f.adresse.value.trim()), ville: CAP.adresse(f.ville.value.trim()) }))); };
  const lire = () => {
    const fd = new FormData(f);
    for (const k of ['patient', 'telephone', 'adresse', 'ville', 'dateAppel', 'dateDebut', 'motif', 'notes']) x[k] = String(fd.get(k) || '').trim();
    x.adresse = CAP.adresse(x.adresse);
    x.ville = CAP.adresse(x.ville) || (x.adresse ? VILLE_DEFAUT : ''); // case vide : Poussan
    x.telephone = telFormat(x.telephone);
    x.postOp = !!fd.get('postOp');
    x.frequence = Number(fd.get('frequence')) || 1;
  };
  const enregistrer = async () => {
    lire();
    if (!x.patient) { toast('Indiquez le nom du patient.', 'err'); return false; }
    // Fréquence réduite : les derniers jours cochés (vendredi → lundi) sont libérés
    const pris = JOURS_DOM.filter(([j]) => x.jours && x.jours[j]).map(([j]) => j);
    if (pris.length > x.frequence) {
      const enTrop = pris.slice(x.frequence);
      const noms = enTrop.map((j) => JOURS_DOM.find(([k]) => k === j)[2]).join(', ');
      if (!await ask({ title: 'Fréquence réduite', message: `${pris.length} jours sont déjà pris. Les jours suivants seront libérés : <b>${esc(noms)}</b>.`, ok: 'Continuer' })) return false;
      enTrop.forEach((j) => delete x.jours[j]);
    }
    // Fiche patient : reliée (ou créée) ; fiche supprimée entre-temps : nouvelle fiche
    if (x.patientId && typeof AG !== 'undefined' && AG && !agPatient(x.patientId)) delete x.patientId;
    const agModif = domLierPatient(x, x.patientId ? undefined : 'pd' + uid());
    const i = S.data.domiciles.findIndex((d) => d.id === x.id);
    if (i >= 0) S.data.domiciles[i] = x; else S.data.domiciles.push(x);
    await persist();
    if (agModif) await agEnregistrer();
    return true;
  };
  $('[data-cancel]', m.el).onclick = () => m.close();
  $('[data-save]', m.el).onclick = async () => {
    if (!await enregistrer()) return;
    m.close(); toast(isNew ? 'Demande ajoutée.' : 'Demande enregistrée.', 'ok'); render();
  };
  if (!isNew) {
    // Envoi avec les valeurs affichées (même non enregistrées)
    $('[data-envoi]', m.el).onclick = () => { const avant = structuredClone(x); lire(); const copie = structuredClone(x); Object.assign(x, avant); envoyerFiche(copie); };
    $('[data-fin]', m.el).onclick = async () => {
      x.termine = x.termine ? '' : D.today();
      if (!await enregistrer()) { x.termine = item.termine; return; }
      m.close(); toast(x.termine ? 'Patient classé dans « Terminés ».' : 'Soins repris.', 'ok'); render();
    };
    $('[data-del]', m.el).onclick = async () => {
      if (!await ask({ title: 'Supprimer cette demande ?', message: `La demande de <b>${esc(x.patient)}</b> sera supprimée définitivement.`, ok: 'Supprimer', danger: true })) return;
      S.data.domiciles = S.data.domiciles.filter((d) => d.id !== x.id);
      await persist(); m.close(); render();
    };
  }
  setTimeout(() => f.patient.focus(), 30);
}
