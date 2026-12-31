// Application mobile (dossier mobile/ du dépôt), servie par ce PC sur le réseau du cabinet.
// Ce module prépare les données demandées par le téléphone et range les contrats qu'il a scannés.
// Le téléphone n'envoie que des photos : le PDF est assemblé sur le PC (rien n'est conservé sur le téléphone).
'use strict';

// Numéro au format international pour WhatsApp (06 12 34 56 78 → 33612345678)
function numeroWhatsApp(t) {
  const v = String(t || '').trim();
  let d = v.replace(/\D/g, '');
  if (!d) return '';
  if (v.startsWith('+')) return d;
  if (d.startsWith('00')) return d.slice(2);
  if (d.length === 10 && d.startsWith('0')) return '33' + d.slice(1);
  return d;
}

// Texte d'une demande de soins à domicile pour WhatsApp (*gras*)
function ficheWhatsApp(x) {
  const L = ['*Soins à domicile*' + (x.postOp ? ' — *POST-OPÉRATOIRE*' : ''), ''];
  L.push('*Patient :* ' + (x.patient || '—'));
  if (x.motif) L.push('*Motif :* ' + x.motif);
  if (x.dateDebut) L.push('*Début des soins :* ' + D.long(x.dateDebut));
  L.push('*Fréquence :* ' + domFreq(x) + ' fois par semaine');
  const pris = JOURS_DOM.filter(([j]) => x.jours && P.get(x.jours[j])).map(([j, , long]) => long + ' (' + P.display(P.get(x.jours[j])) + ')');
  if (pris.length) L.push('*Jours déjà pris :* ' + pris.join(', '));
  const reste = Math.max(0, domFreq(x) - domPris(x));
  L.push(reste > 0 ? `*Reste à pourvoir :* ${reste} jour${reste > 1 ? 's' : ''} par semaine` : 'Prise en charge complète.');
  if (x.telephone) L.push('*Téléphone :* ' + telFormat(x.telephone));
  if (x.adresse) {
    L.push('*Adresse :* ' + adresseComplete(x).replace(/\s*\n\s*/g, ', '));
    L.push(mapsUrl(adresseComplete(x)));
  }
  if (x.dateAppel) L.push('Appel du ' + D.fr(x.dateAppel));
  if (x.notes) L.push('', '*Notes :* ' + x.notes);
  return L.join('\n');
}

// Résumé de toutes les demandes non pourvues, en un seul message WhatsApp (de la plus ancienne à la plus récente)
function resumeWhatsApp(liste) {
  const l = liste.filter((x) => domFreq(x) - domPris(x) > 0)
    .sort((a, b) => String(a.dateAppel || '9999').localeCompare(String(b.dateAppel || '9999')));
  if (!l.length) return '';
  const L = [`*Soins à domicile à pourvoir* (${l.length} patient${l.length > 1 ? 's' : ''})`];
  l.forEach((x, i) => {
    const reste = domFreq(x) - domPris(x);
    L.push('', `*${i + 1}. ${x.patient || '—'}*` + (x.postOp ? ' — *POST-OP*' : ''));
    if (x.motif) L.push(x.motif);
    const pris = JOURS_DOM.filter(([j]) => x.jours && P.get(x.jours[j])).map(([j, court]) => court + ' ' + initiales(P.get(x.jours[j])));
    L.push(`${reste} jour${reste > 1 ? 's' : ''} à pourvoir sur ${domFreq(x)} par semaine` + (pris.length ? ' (pris : ' + pris.join(', ') + ')' : ''));
    const dates = [x.dateDebut ? 'début le ' + D.fr(x.dateDebut) : '', x.dateAppel ? 'appel du ' + D.fr(x.dateAppel) : ''].filter(Boolean).join(' · ');
    if (dates) L.push(dates.charAt(0).toUpperCase() + dates.slice(1));
    if (x.adresse) L.push('📍 ' + adresseComplete(x).replace(/\s*\n\s*/g, ', '));
  });
  return L.join('\n');
}

// À qui est ce téléphone : kiné ou secrétariat, choisi sur le téléphone ou dans Paramètres › Téléphones.
// t.moi : absent = jamais choisi, '' = retiré sur le PC.
const TEL_SMS = 'Tel SMS'; // nom du téléphone qui envoie les SMS, reconnu à son appli
const telNomFiche = (t) => (t.smsVersion ? TEL_SMS : t.name);
const telFiche = (id) => (S.data.telephones || []).find((t) => t.id === id);
const telMoi = (t) => (t && t.moi && msgParticipants().find((p) => p.id === t.moi)) || null;
// Expéditeur d'un document : le kiné à qui est le téléphone, sinon le nom du téléphone
const telNom = (d) => { const t = telFiche(d.telephoneId), p = telMoi(t); return t && t.smsVersion ? TEL_SMS : p ? p.nom : d.telephone || ''; };
function telQui(d) {
  const t = telFiche(d.telephoneId), p = telMoi(t);
  return t && t.smsVersion ? TEL_SMS + ' (téléphone)' : p ? (p.id === 'secretariat' ? 'Secrétariat' : p.court) + ' (téléphone)' : d.telephone ? d.telephone + ' (téléphone)' : 'Téléphone';
}
async function telDefinirMoi(id, moi) {
  const t = telFiche(id);
  if (!t) throw new Error('Téléphone pas encore connu de ce PC : réessayez dans un instant.');
  if (moi && !msgParticipants().some((p) => p.id === moi)) throw new Error('Cette personne n’est plus dans la liste du cabinet.');
  if (t.moi !== moi) { t.moi = moi; await persist(); }
  if (S.view === 'parametres') renderTelephones();
  return { ok: true, moi };
}

// Verrouillage du téléphone : 5 codes faux ou code oublié, le téléphone perd son accès (il ne peut retirer que lui-même)
async function telSeRetirer(d) {
  const t = telFiche(d.telephoneId);
  if (!t) return { ok: true };
  S.data.telephones = S.data.telephones.filter((x) => x.id !== t.id);
  await persist();
  if (S.view === 'parametres') renderTelephones();
  toast(`Téléphone « ${telNomFiche(t)} » retiré : ${d.raison === 'oubli' ? 'code de verrouillage oublié' : '5 codes de verrouillage faux'}.`, 'err');
  return { ok: true };
}

// Données envoyées au téléphone
async function etatMobile(d = {}) {
  const today = D.today();
  const ilYaUnAn = String(Number(today.slice(0, 4)) - 1) + today.slice(4);
  const liste = S.data.contrats.filter((c) => c.debut && c.fin && (c.fin >= ilYaUnAn || !c.signe));
  const signes = await Promise.all(liste.map((c) => (c.signe ? api.exists(c.signe) : false)));
  const contrats = liste.map((c, i) => ({
    id: c.id, debut: c.debut, periode: D.range(c.debut, c.fin), annee: Number(c.debut.slice(0, 4)),
    titulaire: nomCtr(c.titulaireId, c.titulaireNom), remplacant: nomCtr(c.remplacantId, c.remplacantNom), couleur: couleurTitulaire(c.titulaireId),
    signe: !!signes[i], enCours: c.debut <= today && c.fin >= today,
  })).sort((a, b) => (a.signe - b.signe) || b.debut.localeCompare(a.debut)).slice(0, 300);
  const age = (iso) => (iso ? Math.max(0, Math.round((D.parse(today) - D.parse(iso)) / 86400000)) : null);
  const domiciles = S.data.domiciles.filter((x) => !x.termine).map((x) => ({
    id: x.id, patient: x.patient || '—', postOp: !!x.postOp, motif: x.motif || '',
    dateAppel: x.dateAppel ? D.fr(x.dateAppel) : '', ageJours: age(x.dateAppel),
    dateDebut: x.dateDebut ? D.fr(x.dateDebut) : '', frequence: domFreq(x), aPourvoir: Math.max(0, domFreq(x) - domPris(x)),
    jours: JOURS_DOM.map(([j, court]) => { const t = x.jours && P.get(x.jours[j]); return { court, initiales: t ? initiales(t) : '', couleur: t ? couleurTitulaire(t.id) : '' }; }),
    texte: ficheWhatsApp(x),
  })).sort((a, b) => ((a.aPourvoir === 0) - (b.aPourvoir === 0)) || (b.ageJours || 0) - (a.ageJours || 0));
  const titulaires = P.list('titulaire', { court: true }).map((t) => ({
    id: t.id, nom: nomCourt(t), prenom: t.prenom || '', tel: numeroWhatsApp(t.telephone), couleur: couleurTitulaire(t.id),
  }));
  // PC dont le Bureau peut recevoir un scan : celui-ci, puis les PC associés
  let pairs = [];
  try { pairs = ((await api.lanStatus()) || {}).peers || []; } catch {}
  const pcs = [{ id: '', nom: (S.info && S.info.machine) || 'Ce PC', enLigne: true }, ...pairs.map((p) => ({ id: p.id, nom: p.name, enLigne: !!p.online }))];
  const resume = resumeWhatsApp(S.data.domiciles.filter((x) => !x.termine));
  const agenda = AG ? { aujourdhui: jmNb(''), parKine: Object.fromEntries(agPraticiens().map((t) => [t.id, jmNb(t.id)])), ...(typeof rpReglages === 'function' && rpReglages().sms ? { rappelsSms: rpPaquetsSms().aEnvoyer.length, smsAttente: rpPaquetsSms().items.filter((x) => !x.fait).length + rpEnvoisSms().length + rmListe().length } : {}) } : null;
  const tel = telFiche(d.telephoneId);
  // Toutes les adresses où joindre un PC du cabinet (l'appli hébergée essaie chacune)
  const hotes = [...new Set([...(d.hotes || []), ...pcHotes()])];
  return { hotes, tel: tel ? { moi: tel.moi === undefined ? null : (telMoi(tel) || {}).id || '' } : null, identites: msgParticipants(), tailscale: await adresseTailscale(), relais: rlDomaine(), pcs, pc: (S.info && S.info.machine) || '', version: (S.info && S.info.version) || '', moi: S.data.settings.moi || '', contrats, domiciles, titulaires, resume, planning: planningMobile(), agenda };
}

// Planning des absences pour le téléphone (lecture seule) : de 3 mois en arrière à 18 mois en avant.
// Le PC fait les calculs (remplacements, couverture, jours ouvrés) ; le téléphone ne fait que l'affichage.
function planningMobile() {
  const today = D.today(), t0 = new Date();
  const de = D.iso(new Date(t0.getFullYear(), t0.getMonth() - 3, 1)), a = D.iso(new Date(t0.getFullYear(), t0.getMonth() + 19, 0));
  const periodes = periodesAbsence([], de, a).map((p) => {
    const T = P.get(p.titulaireId);
    return {
      t: p.titulaireId, nom: nomCourt(T), court: nomCourt(T), couleur: couleurTitulaire(p.titulaireId),
      debut: p.debut, fin: p.fin, periode: D.range(p.debut, p.fin), jours: joursOuvres(p.debut, p.fin),
      motif: p.motif || '', note: p.note || '', manque: aRemplacer(p), couvert: p.couvert, pourvu: !!p.pourvu, hors: p.remplacantHors || '',
      // Remplaçants sous contrat, avec leurs dates (un même congé peut avoir plusieurs remplaçants)
      contrats: p.contrats.map((c) => ({ debut: c.debut, fin: c.fin, court: nomRemplacant(c), nom: nomRemplacant(c) })),
    };
  });
  const feries = {};
  for (let y = Number(de.slice(0, 4)); y <= Number(a.slice(0, 4)); y++) Object.assign(feries, D.holidays(y));
  const vacances = VACANCES.liste().filter((v) => v.fin >= de && v.debut <= a).map((v) => ({ nom: v.nom, debut: v.debut, fin: v.fin }));
  const nb = periodes.filter((p) => p.fin >= today && aRemplacer(p)).length;
  return { de, a, today, periodes, feries, vacances, aRemplacer: nb };
}

// Contrat scanné par le téléphone : PDF (assemblé par le PC) rangé comme contrat signé
async function recevoirScan(d) {
  if (d.bureau) return deposerSurBureau(d);
  const c = S.data.contrats.find((x) => x.id === d.contratId);
  if (!c) throw new Error('Contrat introuvable sur le PC (retiré de l’historique ?).');
  const chemin = await importerSigne(c, d.tmp, { silencieux: true, remplacer: !!d.remplacer, source: 'scanné avec ' + (telMoi(telFiche(d.telephoneId)) ? agQui(telQui(d)) : d.telephone || 'le téléphone') });
  ppRecuScan(chemin, telNom(d));
  return { ok: true, fichier: nomFichier(chemin), pages: d.pages || 0 };
}

// Scan libre (le téléphone sert de scanner) : PDF déposé sur le Bureau de ce PC ou d'un PC associé
async function deposerSurBureau(d) {
  const maintenant = new Date(), deux = (n) => String(n).padStart(2, '0');
  const parDefaut = `Scan ${D.today()} ${deux(maintenant.getHours())}h${deux(maintenant.getMinutes())}`;
  const nom = (cleanName(String(d.nom || '').replace(/.pdf$/i, '')) || parDefaut) + '.pdf';
  const r = await api.deposerBureau({ src: d.tmp, nom, pc: d.pc || '', telephone: telNom(d) });
  if (!r || !r.ok) throw new Error((r && r.error) || 'Dépôt impossible.');
  if (!d.pc) ppRecuScan(r.path, telNom(d));
  if (!d.pc) toast(`Document scanné (${d.telephone || 'téléphone'}) déposé ${ppOu(r.path)} : ${r.fichier}`, 'ok', [['Ouvrir', () => api.openPath(r.path)], ['Dossier', () => api.showItem(r.path)]]);
  return { ok: true, fichier: r.fichier, dossier: r.dossier || '', pc: r.pc, pages: d.pages || 0 };
}

// Document scanné envoyé à ce PC depuis un autre PC du cabinet
window.addEventListener('lbk:lan:fichier', (e) => {
  const f = (e.detail || {}).path;
  ppRecuScan(f, (e.detail || {}).telephone);
  if (f) toast(`Document scanné déposé ${ppOu(f)} : ${nomFichier(f)}`, 'ok', [['Ouvrir', () => api.openPath(f)], ['Dossier', () => api.showItem(f)]]);
});

window.addEventListener('lbk:mobile:request', async (e) => {
  const { req, route, data } = e.detail || {};
  try {
    if (!S.data) throw new Error('L’application du PC démarre : réessayez dans un instant.');
    const d = JSON.parse(data || '{}');
    let r;
    const attend = d.action === 'attendre'; // attente longue : ne change rien
    if (!attend) AN.tel++;
    try {
    if (route === 'etat') r = await etatMobile(d);
    else if (route === 'scan') r = await recevoirScan(d);
    else if (route === 'agenda' && d.action === 'telRetirer') r = await telSeRetirer(d);
    else if (route === 'agenda' && d.action === 'telMoi') r = await telDefinirMoi(d.telephoneId, String(d.moi || ''));
    else if (route === 'agenda' && /^push/.test(d.action || '')) r = await pushMobile(d);
    else if (route === 'agenda' && d.action === 'attendre') r = await jmAttendre(d);
    else if (route === 'agenda') r = await agendaMobile(d);
    else throw new Error('Requête inconnue.');
    } finally { if (!attend) AN.tel--; }
    // Version du PC : une appli mobile restée ouverte se recharge après une mise à jour
    if (route === 'agenda' && r && typeof r === 'object' && !Array.isArray(r)) r = { ...r, versionPc: (S.info && S.info.version) || '' };
    await api.lanReply(req, JSON.stringify(r));
  } catch (err) {
    try { await api.lanReply(req, '', err.message || String(err)); } catch {}
  }
});

// --------------------------------------------------------------------
// Téléphones associés : liste enregistrée dans les données (synchronisée entre les PC du cabinet),
// transmise au serveur du PC (qui n'accepte que ces téléphones)
// --------------------------------------------------------------------
function pousserTelephones() {
  if (!S.data) return;
  rlAppliquer();
  api.mobileSetPhones((S.data.telephones || []).map(({ id, name, tokenHash, pairedAt }) => ({ id, name, tokenHash, pairedAt }))).catch(() => {});
}

// Accès hors du cabinet par un nom de domaine (option) : domaine et activation communs au cabinet, jeton du tunnel propre à chaque PC.
// Le téléphone apprend le domaine au cabinet ; ce qui passe par le tunnel est chiffré entre lui et le PC (host/Relais.cs).
const rlLire = (t) => { const d = String(t || '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/[/:?#].*$/, ''); return d.length < 100 && /^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/.test(d) ? d : ''; };
const rlDomaine = () => (S.data.settings.relaisActif ? rlLire(S.data.settings.relaisDomaine) : '');
let rlVu = '';
function rlAppliquer() {
  const actif = !!rlDomaine();
  if (String(actif) === rlVu || (!actif && !rlVu)) return;
  rlVu = String(actif);
  api.relaisRegler(actif).catch(() => { rlVu = ''; });
}

// Démarrage : reprend les téléphones associés avant la version 1.7.1 (connus de ce PC seulement)
async function initTelephones() {
  try {
    const locaux = await api.mobileList();
    let ajout = false;
    for (const t of locaux || []) {
      if (!t.tokenHash || S.data.supprimes[t.id] || S.data.telephones.some((x) => x.id === t.id)) continue;
      S.data.telephones.push({ id: t.id, name: t.name, tokenHash: t.tokenHash, pairedAt: t.pairedAt || '' });
      ajout = true;
    }
    if (ajout) await persist(); else pousserTelephones();
  } catch {}
}

// Nouveau téléphone associé sur ce PC : ajouté aux données (puis envoyé aux autres PC par la synchro)
window.addEventListener('lbk:mobile:paired', async (e) => {
  const t = e.detail || {};
  if (!S.data || !t.id || !t.tokenHash) return;
  if (!S.data.telephones.some((x) => x.id === t.id)) S.data.telephones.push({ id: t.id, name: t.name || 'Téléphone', tokenHash: t.tokenHash, pairedAt: t.pairedAt || '' });
  await persist();
  if (S.view === 'parametres') renderTelephones();
});

// Appli Android des SMS : installée depuis mobile/sms.html, qui ouvre Chrome (dans Edge, le téléchargement reste bloqué à 100 %)
// « 1.10 » après « 1.9 »
const versionAvant = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
const smsAppliEnRetard = (v) => { const n = (S.info && S.info.smsAppli) || ''; return !!(v && n && versionAvant(v, n)); };
// L'appli SMS annonce sa version à chaque passage (rien avant la 1.3)
function telNoterSms(d) {
  const t = telFiche(d.telephoneId), v = String(d.version || '') || '1.2', sims = Number(d.sims) > 1 ? `${Number(d.sims)} SIM (${String(d.simNoms || '').slice(0, 60)})` : '';
  if (t && (t.smsVersion !== v || (t.smsSims || '') !== sims)) { t.smsVersion = v; t.smsSims = sims; persist(); }
}
const qrTel = (u) => { const q = qrcode(0, 'M'); q.addData(u); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); };
// Adresse Tailscale de ce PC, donnée aux téléphones (relue toutes les 5 minutes)
let tsAdresse = { le: 0, v: '' };
async function adresseTailscale() {
  if (Date.now() - tsAdresse.le < 300000) return tsAdresse.v;
  let t = null;
  try { t = await api.tailscale(); } catch {}
  tsAdresse = { le: Date.now(), v: t && t.connecte && t.ip ? `${t.ip}:${(S.lan && S.lan.port) || 47812}` : '' };
  return tsAdresse.v;
}
function telephoneSectionHTML() {
  return `
    <section class="card"><h3>Téléphones associés <span class="tag">Tout le cabinet</span></h3>
      <p class="muted small pm-intro">Agenda, patients, planning, soins à domicile et scan des contrats, sur iPhone et Android. Un des PC doit rester allumé avec Les Baux Kinés ouvert.</p>
      <div id="telBox"><span class="muted">Chargement…</span></div>
      <div class="row" style="margin-top:12px"><button class="btn primary" data-tel-pair>Associer un téléphone…</button></div>
      <details class="pm-plus aide"><summary>Comment ça marche ?</summary>
        <p>Le téléphone doit être sur le <b>Wi-Fi du cabinet</b> ou, partout ailleurs, connecté par <b>Tailscale</b> (ci-dessous). Aucun PDF n’est conservé sur le téléphone, et son application se met à jour toute seule avec celle du PC.</p></details>
    </section>
    <section class="card"><h3>Tel SMS <span class="tag grey">Android</span></h3>
      <p class="muted small pm-intro">Le téléphone qui envoie les SMS, avec son appli.</p>
      <div class="ts-qr" style="margin-top:0">
        <div class="tel-sms"><button class="btn primary" data-tel-qrsms>Installer ou connecter l’appli SMS…</button>
          <span class="muted small">Version ${esc((S.info && S.info.smsAppli) || '')}</span></div>
      </div>
    </section>
    <section class="card"><h3>Accès hors du cabinet <span class="tag grey">Ce PC</span></h3>
      <p class="muted small pm-intro">Avec <b>Tailscale</b>, les téléphones joignent ce PC de partout par un réseau privé chiffré, sans rien ouvrir sur Internet.</p>
      <div id="tsBox"><span class="muted small">Recherche de Tailscale…</span></div>
      <div class="ts-qr">
        ${[GUIDE_LIENS.tsIphone, GUIDE_LIENS.tsAndroid].map(({ nom, d: store, url }) => `<figure><div class="tel-qr">${qrTel(url)}</div><figcaption><b>${nom}</b><span class="muted small">Tailscale, ${store}</span></figcaption></figure>`).join('')}
      </div>
      <details class="pm-plus" id="rlPlus" ${S.data.settings.relaisActif ? 'open' : ''}><summary>Sans Tailscale : votre nom de domaine <span class="tag grey">Option</span></summary><div id="rlBox"></div></details>
      <p class="hint" style="margin:10px 0 0">Pour qu’il réponde jour et nuit, cochez « Démarrer avec Windows » et « Empêcher la mise en veille » dans <button class="link-btn" data-pm-pc style="padding:0">Paramètres › Ce PC</button>.</p>
    </section>`;
}

async function renderTelephones() {
  const box = $('#telBox');
  if (!box) return;
  let locaux = [];
  try { locaux = await api.mobileList(); } catch {}
  if (!$('#telBox')) return;
  const vu = Object.fromEntries((locaux || []).map((t) => [t.id, t.lastSeen]));
  const quand = (s) => (s ? `${D.fr(s.slice(0, 10))} à ${s.slice(11, 16)}` : '');
  const liste = [...(S.data.telephones || [])].sort((a, b) => (b.pairedAt || '').localeCompare(a.pairedAt || ''));
  box.innerHTML = liste.length ? `<div class="table-wrap"><table class="list" style="min-width:0"><tbody>
      ${liste.map((t) => `<tr><td>${t.smsVersion ? `<b>${TEL_SMS}</b>` : `<span class="tel-moi"><select data-tel-moi="${esc(t.id)}" aria-label="Utilisateur du téléphone ${esc(telNomFiche(t))}"><option value="">Non identifié</option>${msgParticipants().map((p) => `<option value="${esc(p.id)}" ${(telMoi(t) || {}).id === p.id ? 'selected' : ''}>${esc(p.nom)}</option>`).join('')}</select></span>`}</td>
        <td><b>${esc(t.smsVersion ? 'Envoie les SMS' : t.name)}</b><div class="small muted">Associé le ${esc(quand(t.pairedAt) || '—')}${vu[t.id] ? ' · dernière connexion à ce PC le ' + esc(quand(vu[t.id])) : ''}${t.smsVersion ? `<br>Appli SMS ${esc(t.smsVersion)}${smsAppliEnRetard(t.smsVersion) ? ` : <b style="color:var(--danger)">version ${esc(S.info.smsAppli)} à installer</b>` : ' : à jour'}${t.smsSims ? ' · ' + esc(t.smsSims) : ''}` : ''}</div></td>
        <td style="text-align:right"><button class="btn sm danger" data-tel-del="${esc(t.id)}">Retirer</button></td></tr>`).join('')}
    </tbody></table></div>
    <p class="hint">Ces téléphones sont acceptés par tous les PC associés du cabinet.</p>` : '<div class="muted small">Aucun téléphone associé.</div>';
  $$('[data-tel-moi]', box).forEach((s) => s.onchange = () => telDefinirMoi(s.dataset.telMoi, s.value).catch((e) => toast(e.message, 'err')));
  $$('[data-tel-del]', box).forEach((b) => b.onclick = async () => {
    if (!await ask({ title: 'Retirer ce téléphone ?', message: 'Il ne pourra plus accéder aux données du cabinet (sur aucun des PC). Il faudra l’associer à nouveau avec un code.', ok: 'Retirer', danger: true })) return;
    S.data.telephones = S.data.telephones.filter((x) => x.id !== b.dataset.telDel);
    await persist();
    renderTelephones();
  });
}

function bindTelephoneSection(main) {
  const b = $('[data-tel-pair]', main);
  if (b) b.onclick = associerTelephone;
  const qs = $('[data-tel-qrsms]', main);
  if (qs) qs.onclick = rpQrAppliSms;
  const pc = $('[data-pm-pc]', main);
  if (pc) pc.onclick = () => { const x = $('[data-pm="pc"]', main); if (x) x.click(); };
  const ev = $('#telEveil', main);
  if (ev) ev.onchange = async () => {
    S.data.settings.eveil = ev.checked;
    await persist();
    api.eveil(ev.checked).catch(() => {});
    toast(ev.checked ? 'Ce PC ne se mettra plus en veille tant que Les Baux Kinés est ouvert.' : 'Mise en veille de nouveau autorisée.', 'ok');
  };
  renderTelephones();
  renderTailscale();
  renderRelais();
}

// Réglage de l'accès par nom de domaine : le domaine et le tunnel sont créés par le cabinet chez Cloudflare
async function renderRelais(verif) {
  if (!$('#rlBox')) return;
  const st = S.data.settings, saisi = $('#rlDom') ? $('#rlDom').value : st.relaisDomaine || '';
  let e = {};
  try { e = await api.relaisEtat(); } catch (x) { e = { erreur: x.message }; }
  const box = $('#rlBox');
  if (!box) return;
  const actif = !!rlDomaine(), port = (e.adresse || '').replace('http://', '');
  const [cl, txt] = !actif ? ['', '']
    : verif && !verif.err ? ['ok-notice', `✓ Les téléphones joignent le cabinet par <b>${esc(rlDomaine())}</b>.`]
    : verif ? ['warn', esc(verif.err)]
    : e.relie ? ['ok-notice', '✓ Tunnel relié.']
    : e.erreur ? ['warn', esc(e.erreur)]
    : !e.installe ? ['warn', 'Programme du tunnel absent de ce PC.']
    : !e.jeton ? ['warn', 'Jeton du tunnel à coller.'] : ['', 'Connexion du tunnel…'];
  box.innerHTML = `<label class="field" style="margin-top:10px"><span>Domaine</span><input type="text" id="rlDom" value="${esc(saisi)}" placeholder="agenda.mon-cabinet.com" autocomplete="off" spellcheck="false"></label>
    <label class="field" style="margin-top:10px"><span>Jeton du tunnel <span class="tag grey">Ce PC</span></span><input type="password" id="rlJeton" placeholder="${e.jeton ? 'Enregistré' : 'Commande donnée par Cloudflare'}" autocomplete="off"></label>
    ${txt ? `<div class="notice ${cl}" id="rlEtat" style="margin-top:10px">${txt}</div>` : ''}
    <div class="row" style="margin-top:10px">${actif ? '<button class="btn primary" data-rl-ok>Enregistrer</button><button class="btn" data-rl-verif>Vérifier</button><button class="btn danger" data-rl-non>Désactiver</button>' : '<button class="btn primary" data-rl-ok>Activer</button>'}</div>
    <p class="small" style="margin:12px 0 0"><button class="btn sm" data-rl-tuto>Tutoriel pas à pas</button> <span class="muted">Service URL : <code class="tel-adresse">http://${esc(port)}</code>${e.installe ? ' · programme du tunnel ✓ installé' : ''}</span></p>
    <p class="hint">Agenda et patients sont chiffrés entre le téléphone et ce PC : Cloudflare ne peut pas les lire. L’association d’un téléphone se fait toujours au cabinet. Autres PC : même jeton à coller sur chacun, pour que l’un prenne le relais de l’autre.</p>`;
  $('[data-rl-tuto]', box).onclick = () => gdOuvrir('domaine');
  $('[data-rl-ok]', box).onclick = async () => {
    const d = rlLire($('#rlDom').value);
    if (!d) return toast('Domaine incorrect. Exemple : agenda.mon-cabinet.com', 'err');
    try { await api.relaisRegler(true, $('#rlJeton').value.trim()); } catch (x) { return toast(x.message, 'err'); }
    rlVu = 'true';
    $('#rlJeton').value = '';
    st.relaisActif = '1'; st.relaisDomaine = d; $('#rlDom').value = d;
    await persist();
    renderRelais();
    for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 2000)); if (!$('#rlBox') || $('#rlBox').contains(document.activeElement) && document.activeElement.tagName === 'INPUT') return; let n = {}; try { n = await api.relaisEtat(); } catch {} if (n.relie || n.erreur) return renderRelais(); }
  };
  const vb = $('[data-rl-verif]', box);
  if (vb) vb.onclick = async () => {
    vb.disabled = true; vb.textContent = 'Vérification…';
    let err = '';
    try { err = await api.relaisVerifier(rlDomaine()); } catch (x) { err = x.message; }
    renderRelais({ err });
  };
  const non = $('[data-rl-non]', box);
  if (non) non.onclick = async () => {
    if (!await ask({ title: 'Désactiver l’accès par votre domaine ?', message: 'Sur tous les PC du cabinet. Hors du cabinet, les téléphones passeront de nouveau par Tailscale.', ok: 'Désactiver' })) return;
    st.relaisActif = '';
    await api.relaisOublier(false).catch(() => {});
    await persist();
    renderRelais();
  };
}

// État de Tailscale sur ce PC et marche à suivre
async function renderTailscale() {
  const box = $('#tsBox');
  if (!box) return;
  let t = null;
  try { t = await api.tailscale(); } catch {}
  if (!$('#tsBox')) return;
  S.tailscale = t;
  const port = (S.lan && S.lan.port) || 47812;
  if (t && t.connecte && t.ip) {
    box.innerHTML = `<div class="notice ok-notice">✓ Tailscale est actif sur ce PC. Adresse pour les téléphones, de partout : <code class="tel-adresse">${esc(t.ip)}:${port}</code>${t.nom ? ` <span class="muted small">(ou ${esc(t.nom)}:${port})</span>` : ''}</div>
      <ol class="small" style="margin:8px 0 0;padding-left:20px;line-height:1.6">
        <li>Sur chaque téléphone : installez l’appli <b>Tailscale</b> (QR code ci-dessous) et connectez-vous avec <b>le même compte</b> que sur ce PC ; laissez-la activée.</li>
        <li>Puis « Associer un téléphone… » ci-dessus. <b>Android</b> : l’application trouve le PC toute seule, au cabinet sans Tailscale et ailleurs avec. <b>iPhone</b> : l’icône garde l’adresse choisie ; avec celle de Tailscale, il doit rester activé.</li>
        <li>Ce PC doit rester allumé avec Les Baux Kinés ouvert (réglages dans « Ce PC »).</li></ol>`;
  } else if (t && t.installe) {
    box.innerHTML = `<div class="notice warn">Tailscale est installé sur ce PC mais n’est pas connecté${t.etat ? ' (' + esc(t.etat) + ')' : ''} : ouvrez Tailscale (icône près de l’horloge) et connectez-vous. <button class="link-btn" data-ts-re>Vérifier à nouveau</button></div>`;
  } else {
    box.innerHTML = `<ol class="small" style="margin:0;padding-left:20px;line-height:1.6">
        <li>Installez <b>Tailscale</b> sur ce PC : <button class="link-btn" data-ts-dl>tailscale.com/download</button>, puis créez un compte (ou connectez-vous) — un seul compte pour le cabinet.</li>
        <li>Installez l’appli Tailscale sur les téléphones des kinés (QR code ci-dessous), avec le même compte.</li>
        <li>Revenez ici : l’adresse à utiliser s’affichera. <button class="link-btn" data-ts-re>Vérifier à nouveau</button></li></ol>`;
  }
  const dl = $('[data-ts-dl]', box);
  if (dl) dl.onclick = () => api.openUrl(GUIDE_LIENS.tsPc.url);
  const re = $('[data-ts-re]', box);
  if (re) re.onclick = renderTailscale;
}

async function associerTelephone() {
  let r;
  try { r = await api.mobileStartPairing(); } catch (e) { return toast('Association impossible : ' + e.message, 'err'); }
  let urls = r.urls || [], hotes = r.hotes || [];
  let ts = null;
  try { ts = await api.tailscale(); } catch {}
  const viaTs = !!(ts && ts.connecte && ts.ip);
  if (viaTs) {
    const h = ts.ip + ':' + r.port;
    hotes = [h, ...hotes.filter((x) => x !== h)];
    urls = ['http://' + h + '/#pair=' + r.code, ...urls.filter((u) => !u.includes('//' + h + '/'))];
  }
  const adresse = hotes[0] || '';
  // Android : appli hébergée sur GitHub, qui trouve le PC au cabinet comme par Tailscale
  const urlAndroid = `https://aucunlien34.github.io/les-baux-kines/#pair=${r.code}&h=${hotes.slice(0, 5).join(',')}`;
  const ips = hotes.filter((h) => !r.nom || !h.startsWith(r.nom));
  let fini = false;
  let avert = '';
  try { avert = avertEcouteHTML(await majLanStatus()); } catch {}
  const m = modal({
    title: 'Associer un téléphone',
    wide: true,
    body: (avert ? `<div style="margin-bottom:12px">${avert}</div>` : '') + (hotes.length ? `
      <div class="tel-code-bloc">
        <div class="muted small">Code à taper dans l’application du téléphone</div>
        <div class="tel-code">${esc(r.code.slice(0, 3))} ${esc(r.code.slice(3))}</div>
        <div class="muted small">valable 10 minutes</div>
      </div>
      <div class="ts-qr tel-deux">
        <figure><div class="tel-qr" id="telQrA">${qrTel(urlAndroid)}</div><figcaption><b>Android</b><span class="muted small">Avec Chrome. Partout : Wi-Fi du cabinet ou Tailscale</span></figcaption></figure>
        <figure><div class="tel-qr" id="telQr">${qrTel(urls[0])}</div><figcaption><b>iPhone</b>
          ${urls.length > 1 ? `<select id="telUrl" aria-label="Adresse pour l’iPhone">${urls.map((u, i) => `<option value="${i}">${viaTs && !i ? 'Partout, avec Tailscale' : 'Au cabinet : ' + esc(hotes[i])}</option>`).join('')}</select>` : ''}</figcaption></figure>
      </div>
      <ol class="tel-etapes">
        <li>Visez le QR code avec l’appareil photo, puis touchez <b>« Associer »</b>.</li>
        <li><b>Android</b> : <b>« Autoriser »</b> l’accès au réseau local, puis <b>« Installer »</b>.
          <b>iPhone</b> : <b>Partager</b>, puis <b>« Sur l’écran d’accueil »</b>.</li>
      </ol>
      <details class="tel-qr-details"><summary class="muted small">Sans QR code</summary>
        <div style="margin-top:6px">Tapez cette adresse dans le navigateur, puis le code : <code class="tel-adresse">${esc(adresse)}</code>${ips.length && ips[0] !== adresse ? ` <span class="muted small">ou <code>${esc(ips[0])}</code></span>` : ''}</div>
      </details>
      <p class="hint" style="margin-top:12px">Une fois associé, le téléphone se reconnecte tout seul, même si l’adresse du PC change ou si c’est l’autre PC du cabinet qui est allumé.</p>`
      : '<div class="notice warn">Ce PC n’est connecté à aucun réseau : branchez-le au réseau du cabinet (ou au Wi-Fi), puis réessayez.</div>'),
    footer: '<button class="btn" data-c>Fermer</button>',
    onClose: () => { fini = true; window.removeEventListener('lbk:mobile:paired', onPaired); api.mobileStopPairing().catch(() => {}); },
  });
  const sel = $('#telUrl', m.el);
  if (sel) sel.onchange = () => { $('#telQr', m.el).innerHTML = qrTel(urls[Number(sel.value)]); };
  $('[data-c]', m.el).onclick = () => m.close();
  const onPaired = (e) => {
    if (fini) return;
    m.close();
    toast(`Téléphone « ${(e.detail && e.detail.name) || ''} » associé.`, 'ok');
  };
  window.addEventListener('lbk:mobile:paired', onPaired);
}

