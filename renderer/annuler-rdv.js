// Les Baux Kinés — annuler un ou plusieurs rendez-vous d'un même patient : par lui, ou par le cabinet
// • Étendue (un seul rendez-vous choisi) : lui seul, tout son créneau (même jour, même heure, même kiné), ce créneau pendant
//   quelques semaines ou jusqu'à une date, ou la suite de sa série. Tout le créneau d'un patient chronique : son report s'arrête aussi.
// • Annulé par le cabinet : un ou plusieurs moyens de prévenir (SMS, e-mail, en personne, par téléphone). Aucun : reste à prévenir.
'use strict';

const AI_MOTIFS_PATIENT = ['Malade', 'Empêchement professionnel', 'Empêchement familial', 'Rendez-vous médical', 'Transport', 'Oubli'];
// Reports en cours au même horaire que ce rendez-vous
const anReports = (r) => [...new Set([chTrouver(r.chroniqueId), ...chDuPatient(r.patientId).filter((c) => c.jour === dsJour(r.date) && c.heure === r.heure && c.praticienId === r.praticienId)])].filter((c) => c && chEnCours(c));

// Kinés de ces rendez-vous, sauf la personne de ce PC
const anKines = (l) => [...new Set(l.map((r) => r.praticienId))].filter((k) => k !== agMoi() && msgParticipants().some((x) => x.id === k));
// Annulé par le patient : message au kiné (messagerie) et notification sur son téléphone. Rend les noms des kinés prévenus
async function anPrevenirKines(l, p, motif) {
  const now = agNow(), moi = agMoi(), kines = anKines(l);
  for (const k of kines) {
    const s = l.filter((r) => r.praticienId === k), lignes = s.slice(0, 15).map((r) => `${D.dayShort(r.date)} à ${r.heure}`), reste = s.length > 15 ? `\n… et ${s.length - 15} autres` : '';
    const texte = `${agNomPatient(p)}${motif ? ` (${motif})` : ''}\n` + lignes.map((x) => '• ' + x).join('\n') + reste, titre = s.length > 1 ? `${s.length} rendez-vous annulés par le patient` : 'Rendez-vous annulé par le patient';
    AG.messages.push({ id: 'ms' + uid(), conv: msgConvId(moi, k), de: moi, texte: titre + '\n' + texte, le: now, maj: now, auto: true });
    pushKine(k, titre, texte).catch(() => {});
  }
  if (kines.length) await agEnregistrer();
  return kines.map(agNomPrat);
}

// l : rendez-vous à annuler ; suite : séances suivantes de la série (proposées). Rend le nombre de rendez-vous annulés (0 = rien fait)
function demanderAnnulation(l, suite = []) {
  return new Promise((fini) => {
    const p = agPatient(l[0].patientId), mnt = aiMaintenant(), canaux = p ? aiCanaux(p).filter(aiEcrit) : [], r0 = l[0], moyens = new Set(), ecrits = {};
    const trier = (x) => [...new Set(x)].sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
    const reports = l.length === 1 && p ? anReports(r0) : [], semblables = l.length === 1 && p ? dsSemblables(p.id, r0.id, [r0.date, r0.heure, r0.praticienId]) : [];
    // Séances du report déplacées à un autre horaire : annulées avec le créneau, puisque le report s'arrête
    const creneau = trier([r0, ...semblables, ...(reports.length ? AG.rdv.filter((x) => reports.some((c) => c.id === x.chroniqueId) && agActif(x) && !x.statut && x.date + x.heure >= mnt) : [])]);
    const apres = semblables.filter((x) => x.date > r0.date), choix = creneau.length > 1 || reports.length > 0;
    // Au-delà, le report n'a pas encore créé les rendez-vous
    const max = reports.length ? reports.map((c) => (chGen(c.id) || {}).jusqua || '').sort().pop() || '' : '';
    let kineChoisi = null; // case « Prévenir le kiné » touchée : son choix reste
    let par = 'patient', sans = false, masquer = false, n = 0, sem = 2, jusque = D.addDays(r0.date, 7);
    const etendue = () => ($('#anSuite', el) ? $('#anSuite', el).value : ''), fin = () => ($('#anBorne', el).value === 'date' ? jusque : D.addDays(r0.date, 7 * (sem - 1)));
    const choisis = () => { const e = etendue(); return e === 'creneau' ? creneau : e === 'certains' ? [r0, ...apres.filter((x) => x.date <= fin())] : e === 'serie' ? [...l, ...suite] : l; };
    const futurs = () => choisis().filter((r) => r.date + r.heure >= mnt);
    const m = modal({
      title: `Annuler — ${agNomPatient(p)}`, boite: true, patient: p && p.id,
      onClose: () => fini(n),
      body: `${choix || suite.length ? `<label class="field"><span>Annuler</span><select id="anSuite"><option value="">Ce rendez-vous seulement</option>${choix ? `<option value="creneau">Tous les rendez-vous de ce créneau (${esc(JOURS[dsJour(r0.date)])} ${esc(r0.heure)})</option>${apres.length ? '<option value="certains">Certains rendez-vous…</option>' : ''}` : ''}${suite.length ? `<option value="serie">Celui-ci et ${suite.length > 1 ? 'les ' + suite.length + ' suivants' : 'le suivant'} de la série</option>` : ''}</select></label>` : ''}
        <div class="an-borne" id="anCertains" hidden><label class="field"><span>Durée</span><select id="anBorne"><option value="sem">Pendant</option><option value="date">Jusqu’au</option></select></label>
          <label class="field" id="anSemBloc"><span>Semaines</span><select id="anSem">${Array.from({ length: 25 }, (_, i) => `<option value="${i + 2}">${i + 2} semaines</option>`).join('')}</select></label>
          <label class="field" id="anDateBloc" hidden><span>Date</span><input type="date" id="anDate" min="${esc(r0.date)}" ${max ? `max="${esc(max)}"` : ''} value="${esc(jusque)}"></label></div>
        <div class="an-liste" id="anListe"></div>
        <div class="notice info" id="anReport" hidden>Le report automatique de ce créneau s’arrête aussi.</div>
        <div class="field" style="margin-top:12px"><span>Annulé par</span><div class="seg" id="anPar"><button type="button" data-anp="patient" class="on">Le patient</button><button type="button" data-anp="cabinet">Le cabinet</button></div></div>
        <label class="field" id="anMotifBloc" style="margin-top:12px"><span>Motif <span class="muted small" id="anMotifAide">(facultatif)</span></span><input type="text" id="anMotif" list="anMotifs" maxlength="120" autocomplete="off"><datalist id="anMotifs"></datalist></label>
        <label class="check" id="anKineBloc" style="margin-top:12px" title="Message dans la messagerie, et notification sur son téléphone" hidden><input type="checkbox" id="anKine"> <span></span></label>
        <div id="anMsg" hidden><div class="field" style="margin-top:12px"><span>Prévenir le patient</span><div class="an-moyens">${pvBoutons((k) => `data-anm="${k}"`, canaux, '', ctSaisissables(p))}<button type="button" class="pv-b as-x" data-anm="sans" aria-pressed="false" title="Ne pas prévenir" aria-label="Ne pas prévenir">${ico('corbeille', 22)}</button></div></div>
          <p class="small an-dit" id="anDit" aria-live="polite"></p>
          ${['sms', 'mail'].map((k) => `<label class="field" id="anTxt-${k}-bloc" style="margin-top:12px" hidden><span data-anvers="${k}">${k === 'sms' ? `SMS au ${esc(p ? agTel(rpMobile(p)) : '')}` : `E-mail à ${esc(p ? p.email : '')}`}</span><textarea id="anTxt-${k}" rows="${k === 'sms' ? 4 : 9}"></textarea></label>`).join('')}</div>`,
      footer: '<button type="button" class="btn" data-anmasquer aria-pressed="false" title="N’apparaît plus sur le planning, reste dans la fiche du patient">' + ico('masquer', 16) + '<span></span></button><span style="flex:1"></span><button class="btn" data-c>Ne pas annuler</button><button class="btn danger" data-ok data-entree><span></span></button>',
    });
    const el = m.el;
    $$('[data-anm]', el).forEach((b) => { const k = b.dataset.anm; if (k === 'pers' || k === 'tel') b.title = `Prévenu ${k === 'pers' ? 'en personne' : 'par téléphone'}`; });
    const maj = () => {
      const x = choisis(), cab = par === 'cabinet' && !!p && futurs().length > 0, e = etendue(), arret = e === 'creneau' && reports.length > 0;
      if ($('#anCertains', el)) { $('#anCertains', el).hidden = e !== 'certains'; const d = $('#anBorne', el).value === 'date'; $('#anDateBloc', el).hidden = !d; $('#anSemBloc', el).hidden = d; }
      $('#anListe', el).innerHTML = (x.length > 1 ? `<div class="muted small">${x.length} rendez-vous</div>` : '') + x.map((r) => `<div><b>${esc(capitaliser(D.long(r.date)))} à ${esc(r.heure)}</b>, ${esc(agNomPrat(r.praticienId))}</div>`).join('');
      $('#anReport', el).hidden = !arret;
      $('#anMsg', el).hidden = !cab;
      { const k = anKines(futurs()), b = $('#anKineBloc', el); b.hidden = par !== 'patient' || !p || !k.length; $('span', b).textContent = 'Prévenir ' + k.map(agNomPrat).join(', '); $('#anKine', el).checked = kineChoisi === null ? futurs().some((r) => k.includes(r.praticienId) && r.date <= D.addDays(D.today(), 1)) : kineChoisi; }
      $('#anMotifs', el).innerHTML = (par === 'patient' ? AI_MOTIFS_PATIENT : aiMotifs()).map((y) => `<option value="${esc(y)}"></option>`).join('');
      $('#anMotifAide', el).textContent = cab ? '(facultatif, jamais dans le message)' : '(facultatif)';
      $$('[data-anm]', el).forEach((b) => { const on = b.dataset.anm === 'sans' ? sans : moyens.has(b.dataset.anm); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      const dits = ['sms', 'mail', 'pers', 'tel'].filter((k) => moyens.has(k));
      $('#anDit', el).textContent = sans ? 'Ne pas prévenir' : dits.length ? dits.map((k) => PV_LIB[k]).join(' + ') : 'Aucun moyen choisi : le patient reste à prévenir';
      for (const k of ['sms', 'mail']) {
        $(`#anTxt-${k}-bloc`, el).hidden = !moyens.has(k);
        if (cab && moyens.has(k) && !ecrits[k]) $(`#anTxt-${k}`, el).value = msTexte('annulation', k, p, { rdvs: futurs(), annules: new Set(x.map((r) => r.id)) });
      }
      { const b = $('[data-anmasquer]', el); b.classList.toggle('on', masquer); b.setAttribute('aria-pressed', masquer); $('span', b).textContent = x.length > 1 ? 'Masquer les rdv' : 'Masquer le rdv'; }
      $('[data-ok] span', el).textContent = (x.length > 1 ? `Annuler ${x.length} rendez-vous` : 'Annuler le rendez-vous') + (cab && canaux.some((k) => moyens.has(k)) ? ' et prévenir' : '');
    };
    $$('[data-anp]', el).forEach((b) => b.onclick = () => { par = b.dataset.anp; $$('[data-anp]', el).forEach((x) => x.classList.toggle('on', x === b)); maj(); });
    $$('[data-anm]', el).forEach((b) => b.onclick = async () => {
      const k = b.dataset.anm;
      if (aiEcrit(k) && !canaux.includes(k)) {
        const x = await ctSaisir(p, k, 'Enregistrer');
        if (!x || !el.isConnected) return;
        Object.assign(p, { tel: x.tel, tel2: x.tel2, email: x.email });
        canaux.push(k);
        $(`[data-anvers="${k}"]`, el).textContent = k === 'sms' ? 'SMS au ' + agTel(rpMobile(p)) : 'E-mail à ' + p.email;
      }
      if (k === 'sans') { sans = !sans; moyens.clear(); } else { sans = false; if (!moyens.delete(k)) moyens.add(k); }
      maj();
    });
    $('#anKine', el).onchange = (e) => { kineChoisi = e.target.checked; };
    $('[data-anmasquer]', el).onclick = () => { masquer = !masquer; maj(); };
    if ($('#anSuite', el)) $('#anSuite', el).onchange = maj;
    $('#anBorne', el).onchange = maj;
    $('#anSem', el).onchange = (e) => { sem = Number(e.target.value); maj(); };
    $('#anDate', el).onchange = (e) => {
      const v = e.target.value;
      if (v && v < '2000') return; // année en cours de frappe
      jusque = !v || v < r0.date ? r0.date : max && v > max ? max : v;
      if (jusque !== v) { e.target.value = jusque; if (v > jusque) toast(`Les rendez-vous de ce créneau sont créés jusqu’au ${D.fr(max)}.`, 'alerte'); }
      maj();
    };
    for (const k of ['sms', 'mail']) $(`#anTxt-${k}`, el).oninput = () => { ecrits[k] = true; };
    $('[data-c]', el).onclick = () => m.close();
    maj();
    $('[data-ok]', el).onclick = async () => {
      const ids = new Set(choisis().map((r) => r.id)), arret = etendue() === 'creneau' ? reports : [], cible = AG.rdv.filter((r) => ids.has(r.id) && agActif(r)), avertir = par === 'cabinet' && p ? cible.filter((r) => r.date + r.heure >= mnt) : [];
      const voulus = ['sms', 'mail', 'pers', 'tel'].filter((k) => moyens.has(k)), textes = {};
      for (const k of voulus.filter(aiEcrit)) textes[k] = $(`#anTxt-${k}`, el).value.trim();
      if (avertir.length && Object.values(textes).some((t) => !t)) return toast('Écrivez le message à envoyer.', 'err');
      $('[data-ok]', el).disabled = true;
      const motif = $('#anMotif', el).value.trim(), av = chAvant(), kineLa = !$('#anKineBloc', el).hidden, dire = kineLa && $('#anKine', el).checked ? futurs().filter((r) => cible.includes(r)) : [];
      cible.forEach((r) => { if (masquer) r.annuleEfface = true; else delete r.annuleEfface; });
      agMarquerAnnules(cible.filter((r) => !avertir.includes(r)), par, undefined, motif);
      // Le choix fait ici remplace le message automatique des changements du jour
      if (kineLa && JM.vu) ids.forEach((id) => JM.vu.delete(id));
      // Les rendez-vous annulés restent visibles : seul le report s'arrête
      const arreter = () => { for (const c of arret) { const y = chTrouver(c.id); if (y) chArreter(y, D.addDays(D.today(), -1)); } if (arret.length && p && !chDuPatient(p.id).some((c) => !c.fin)) { p.chronique = false; p.maj = agNow(); } };
      if (avertir.length) await aiAnnulerRdvs(avertir, { genre: 'annulation', motif, moyens: { [p.id]: sans ? ['aucun'] : voulus }, textes: { [p.id]: textes } }, agMoiNom(), () => { arreter(); return false; });
      else { arreter(); await agEnregistrer(); }
      const kines = dire.length ? await anPrevenirKines(dire, p, motif) : [];
      n = cible.length;
      m.close();
      const suiteTexte = !avertir.length ? '' : sans ? ', patient non prévenu' : !voulus.length ? ' : patient à prévenir' : voulus.some(aiEcrit) ? ` : ${voulus.filter(aiEcrit).map((k) => AI_CANAUX[k]).join(' et ')} en cours d’envoi` : ', patient prévenu';
      const seuls = !avertir.length && n > 1 && cible.every((r) => r.date >= D.today());
      toast(`${n > 1 ? n + ' rendez-vous annulés' : 'Rendez-vous annulé'}${masquer ? (n > 1 ? ' et masqués' : ' et masqué') : ''}${suiteTexte}${arret.length ? '. Report automatique arrêté' : ''}${kines.length ? `. Prévenu : ${kines.join(', ')}` : ''}.`, 'ok', seuls && p ? [['Annuler', () => chRestaurer(av, p.id)]] : undefined);
      if (avertir.length && voulus.includes('sms')) rpLimite();
    };
  });
}
