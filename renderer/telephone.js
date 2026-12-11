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

// Données envoyées au téléphone
async function etatMobile() {
  const today = D.today();
  const ilYaUnAn = String(Number(today.slice(0, 4)) - 1) + today.slice(4);
  const liste = S.data.contrats.filter((c) => c.debut && c.fin && (c.fin >= ilYaUnAn || !c.signe));
  const signes = await Promise.all(liste.map((c) => (c.signe ? api.exists(c.signe) : false)));
  const contrats = liste.map((c, i) => ({
    id: c.id, debut: c.debut, periode: D.range(c.debut, c.fin), annee: Number(c.debut.slice(0, 4)),
    titulaire: c.titulaireNom, remplacant: c.remplacantNom, couleur: couleurTitulaire(c.titulaireId),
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
  const titulaires = P.list('titulaire', { parPrenom: true }).map((t) => ({
    id: t.id, nom: P.display(t), prenom: t.prenom || '', tel: numeroWhatsApp(t.telephone), couleur: couleurTitulaire(t.id),
  }));
  return { pc: (S.info && S.info.machine) || '', moi: S.data.settings.moi || '', contrats, domiciles, titulaires };
}

// Contrat scanné par le téléphone : PDF (assemblé par le PC) rangé comme contrat signé
async function recevoirScan(d) {
  const c = S.data.contrats.find((x) => x.id === d.contratId);
  if (!c) throw new Error('Contrat introuvable sur le PC (retiré de l’historique ?).');
  const chemin = await importerSigne(c, d.tmp, { silencieux: true, remplacer: !!d.remplacer, source: 'scanné avec ' + (d.telephone || 'le téléphone') });
  return { ok: true, fichier: nomFichier(chemin), pages: d.pages || 0 };
}

window.addEventListener('lbk:mobile:request', async (e) => {
  const { req, route, data } = e.detail || {};
  try {
    if (!S.data) throw new Error('L’application du PC démarre : réessayez dans un instant.');
    const d = JSON.parse(data || '{}');
    let r;
    if (route === 'etat') r = await etatMobile();
    else if (route === 'scan') r = await recevoirScan(d);
    else throw new Error('Requête inconnue.');
    await api.lanReply(req, JSON.stringify(r));
  } catch (err) {
    try { await api.lanReply(req, '', err.message || String(err)); } catch {}
  }
});

// --------------------------------------------------------------------
// Paramètres : téléphones associés, association par QR code
// --------------------------------------------------------------------
function telephoneSectionHTML() {
  return `
    <section class="card"><h3>Application mobile (téléphone)</h3>
      <p class="muted small" style="margin-top:-6px">Depuis un téléphone (iPhone ou Android) : <b>scanner un contrat signé</b> (plusieurs pages, rangées en un seul PDF sur ce PC)
        et <b>envoyer une demande de soins à domicile par WhatsApp</b>. Le téléphone doit être sur le <b>même Wi-Fi</b> que ce PC, et Les Baux Kinés ouvert sur ce PC.
        Aucun PDF n’est conservé sur le téléphone.</p>
      <div id="telBox"><span class="muted">Chargement…</span></div>
      <div class="row" style="margin-top:12px"><button class="btn primary" data-tel-pair>Associer un téléphone…</button></div>
    </section>`;
}

async function renderTelephones() {
  const box = $('#telBox');
  if (!box) return;
  let liste = [];
  try { liste = await api.mobileList(); } catch {}
  if (!$('#telBox')) return;
  const quand = (s) => (s ? `${D.fr(s.slice(0, 10))} à ${s.slice(11, 16)}` : '—');
  box.innerHTML = liste.length ? `<div class="table-wrap"><table class="list" style="min-width:0"><tbody>
      ${liste.map((t) => `<tr><td><b>${esc(t.name)}</b><div class="small muted">Associé le ${esc(quand(t.pairedAt))} · dernière connexion le ${esc(quand(t.lastSeen))}</div></td>
        <td style="text-align:right"><button class="btn sm danger" data-tel-del="${esc(t.id)}">Retirer</button></td></tr>`).join('')}
    </tbody></table></div>` : '<div class="muted small">Aucun téléphone associé.</div>';
  $$('[data-tel-del]', box).forEach((b) => b.onclick = async () => {
    if (!await ask({ title: 'Retirer ce téléphone ?', message: 'Il ne pourra plus accéder aux données de ce PC (il faudra l’associer à nouveau).', ok: 'Retirer', danger: true })) return;
    await api.mobileRemove(b.dataset.telDel);
    renderTelephones();
  });
}

function bindTelephoneSection(main) {
  const b = $('[data-tel-pair]', main);
  if (b) b.onclick = associerTelephone;
  renderTelephones();
}

async function associerTelephone() {
  let r;
  try { r = await api.mobileStartPairing(); } catch (e) { return toast('Association impossible : ' + e.message, 'err'); }
  const urls = r.urls || [];
  const qrSvg = (u) => { const q = qrcode(0, 'M'); q.addData(u); q.make(); return q.createSvgTag({ cellSize: 5, margin: 2, scalable: true }); };
  let fini = false;
  const m = modal({
    title: 'Associer un téléphone',
    wide: true,
    body: urls.length ? `<div class="tel-pair">
        <div class="tel-qr" id="telQr">${qrSvg(urls[0])}</div>
        <div>
          <ol class="tel-etapes">
            <li>Sur le téléphone, ouvrez l’<b>appareil photo</b> et visez ce QR code, puis touchez le lien qui apparaît.</li>
            <li><b>iPhone</b> : dans Safari, touchez <b>Partager</b> <span class="muted">(carré avec une flèche)</span> puis <b>« Sur l’écran d’accueil »</b>.<br>
              <b>Android</b> : dans Chrome, menu <b>⋮</b> puis <b>« Ajouter à l’écran d’accueil »</b>.</li>
            <li>Ouvrez ensuite <b>Les Baux Kinés</b> depuis l’icône de l’écran d’accueil.</li>
          </ol>
          <p class="muted small">Le téléphone doit être connecté au <b>même Wi-Fi</b> que ce PC. Ce QR code est valable 10 minutes.</p>
          ${urls.length > 1 ? `<label class="field"><span>Réseau de ce PC</span><select id="telUrl">${urls.map((u, i) => `<option value="${i}">${esc(u.replace(/^http:\/\//, '').replace(/\/#.*$/, ''))}</option>`).join('')}</select>
            <span class="hint">Si le téléphone n’arrive pas à ouvrir la page, essayez une autre adresse.</span></label>` : ''}
          <p class="small muted" style="margin-top:8px">Adresse : <code id="telLien">${esc(urls[0])}</code></p>
        </div></div>`
      : '<div class="notice warn">Ce PC n’est connecté à aucun réseau : branchez-le au réseau du cabinet (ou au Wi-Fi), puis réessayez.</div>',
    footer: '<button class="btn" data-c>Fermer</button>',
    onClose: () => { fini = true; window.removeEventListener('lbk:mobile:paired', onPaired); api.mobileStopPairing().catch(() => {}); },
  });
  const sel = $('#telUrl', m.el);
  if (sel) sel.onchange = () => { const u = urls[Number(sel.value)]; $('#telQr', m.el).innerHTML = qrSvg(u); $('#telLien', m.el).textContent = u; };
  $('[data-c]', m.el).onclick = () => m.close();
  const onPaired = (e) => {
    if (fini) return;
    m.close();
    toast(`Téléphone « ${(e.detail && e.detail.name) || ''} » associé.`, 'ok');
    renderTelephones();
  };
  window.addEventListener('lbk:mobile:paired', onPaired);
}
