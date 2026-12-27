// Reprise des données d'un ancien logiciel de rendez-vous (Mon Rendez-vous Kiné…).
// En attendant le format exact de la sauvegarde de Mon Rendez-vous Kiné, import générique de fichiers CSV
// (export Excel « CSV séparateur point-virgule », UTF-8 ou Windows-1252) : patients seuls, ou rendez-vous avec
// leurs patients. Les colonnes sont reconnues d'après leur titre, et peuvent être corrigées à la main.
// Un format propre à un logiciel s'ajoute dans AG_FORMATS (reconnaissance + correspondance des colonnes).
'use strict';

const AG_CHAMPS = [
  // [clé, libellé, mots reconnus dans le titre de colonne (sans accents, minuscules)]
  ['nom', 'Nom', ['nom', 'nom patient', 'nom de famille', 'patient nom', 'lastname', 'last name']],
  ['prenom', 'Prénom', ['prenom', 'firstname', 'first name', 'prenom patient']],
  ['nomComplet', 'Nom complet (NOM Prénom)', ['patient', 'nom complet', 'nom prenom', 'client', 'identite']],
  ['naissance', 'Date de naissance', ['naissance', 'date de naissance', 'ne le', 'date naissance', 'ddn', 'birthdate']],
  ['tel', 'Téléphone', ['portable', 'mobile', 'telephone', 'tel', 'tel portable', 'gsm', 'phone', 'telephone portable']],
  ['tel2', 'Autre téléphone', ['fixe', 'tel fixe', 'telephone fixe', 'telephone 2', 'tel 2', 'domicile']],
  ['email', 'E-mail', ['email', 'e mail', 'mail', 'courriel', 'adresse mail']],
  ['adresse', 'Adresse', ['adresse', 'rue', 'adresse 1']],
  ['cp', 'Code postal', ['cp', 'code postal', 'codepostal']],
  ['ville', 'Ville', ['ville', 'commune', 'localite']],
  ['civilite', 'Civilité', ['civilite', 'sexe', 'genre', 'titre']],
  ['noteP', 'Note sur le patient', ['remarque', 'observation', 'commentaire patient', 'notes patient', 'info patient']],
  ['date', 'Date du rendez-vous', ['date', 'date rdv', 'date du rendez vous', 'jour', 'date rendez vous', 'debut', 'date debut', 'date et heure', 'start']],
  ['heure', 'Heure', ['heure', 'heure debut', 'heure de debut', 'horaire', 'debut rdv']],
  ['heureFin', 'Heure de fin', ['heure fin', 'heure de fin', 'fin', 'end']],
  ['duree', 'Durée (minutes)', ['duree', 'duree min', 'temps']],
  ['praticien', 'Kiné / praticien', ['praticien', 'kine', 'kinesitherapeute', 'therapeute', 'agenda', 'masseur kinesitherapeute', 'intervenant', 'professionnel', 'ressource']],
  ['motif', 'Motif', ['motif', 'type', 'acte', 'prestation', 'type de rdv', 'objet', 'soin']],
  ['note', 'Note du rendez-vous', ['note', 'commentaire', 'notes', 'commentaires', 'remarques']],
  ['statut', 'Statut (annulé, absent…)', ['statut', 'etat', 'status', 'presence']],
];
const AG_FORMATS = []; // formats propres à un logiciel : { nom, reconnaitre(entetes) → bool, colonnes: { champ: titre } }

// ---------------- Lecture CSV ----------------
function agLireCsv(texte) {
  const t = texte.replace(/^\uFEFF/, '');
  const premiere = t.slice(0, t.indexOf('\n') > 0 ? t.indexOf('\n') : t.length);
  const sep = [';', '\t', ',', '|'].map((s) => [s, premiere.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const lignes = [];
  let ligne = [], champ = '', guillemets = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (guillemets) {
      if (c === '"') { if (t[i + 1] === '"') { champ += '"'; i++; } else guillemets = false; }
      else champ += c;
    } else if (c === '"' && champ === '') guillemets = true;
    else if (c === sep) { ligne.push(champ); champ = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && t[i + 1] === '\n') i++;
      ligne.push(champ); champ = '';
      if (ligne.some((x) => x.trim() !== '')) lignes.push(ligne);
      ligne = [];
    } else champ += c;
  }
  ligne.push(champ);
  if (ligne.some((x) => x.trim() !== '')) lignes.push(ligne);
  return { sep, entetes: (lignes[0] || []).map((x) => x.trim()), lignes: lignes.slice(1) };
}

const agCleTitre = (s) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim();
function agDevinerColonnes(entetes) {
  const fmt = AG_FORMATS.find((f) => f.reconnaitre(entetes));
  const res = {};
  if (fmt) { for (const [k, titre] of Object.entries(fmt.colonnes)) { const i = entetes.indexOf(titre); if (i >= 0) res[k] = i; } return { res, format: fmt.nom }; }
  const pris = new Set();
  // D'abord les correspondances exactes, puis les titres qui contiennent le mot
  for (const exact of [true, false]) {
    for (const [k, , mots] of AG_CHAMPS) {
      if (res[k] !== undefined) continue;
      const i = entetes.findIndex((e, j) => !pris.has(j) && mots.some((m) => (exact ? agCleTitre(e) === m : (' ' + agCleTitre(e) + ' ').includes(' ' + m + ' '))));
      if (i >= 0) { res[k] = i; pris.add(i); }
    }
  }
  if (res.nom !== undefined && res.nomComplet !== undefined) delete res.nomComplet;
  return { res, format: '' };
}

// Dates « 31/12/2026 », « 31/12/26 », « 2026-12-31 », avec ou sans heure
function agLireDate(s) {
  const t = String(s || '').trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(t);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/.exec(t);
  if (!m) return '';
  let y = Number(m[3]);
  if (y < 100) y += y > (new Date().getFullYear() % 100) + 5 ? 1900 : 2000;
  const mo = Number(m[2]), d = Number(m[1]);
  return mo >= 1 && mo <= 12 && d >= 1 && d <= 31 ? `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}` : '';
}
function agLireHeure(s) {
  // « 31/12/2026 10:30 », « 2026-12-31T10:30:00 », « 10h30 », « 10:30 »
  const t = String(s || '').replace(/\d{1,4}[/.-]\d{1,2}[/.-]\d{2,4}T?/, ' ');
  const m = /(\d{1,2})\s*[h:]\s*(\d{2})?/i.exec(t);
  if (!m) return '';
  const h = Number(m[1]), mi = Number(m[2] || 0);
  return h < 24 && mi < 60 ? agHm(h * 60 + mi) : '';
}
function agLireStatut(s) {
  const t = norm(s);
  if (!t) return '';
  if (/annul|supprim|decommand/.test(t)) return 'annule';
  if (/non excus|lapin|absent non|pas venu/.test(t)) return 'absent';
  if (/excus|absent/.test(t)) return 'excuse';
  if (/venu|honore|present|realise|effectue|termine/.test(t)) return 'venu';
  return '';
}

// ---------------- Fenêtre d'import ----------------
async function ouvrirImportAgenda() {
  let chemin;
  try { chemin = await api.pickImport(); } catch (e) { return toast('Choix du fichier impossible : ' + e.message, 'err'); }
  if (!chemin) return;
  let lu;
  try { lu = await api.lireTexte(chemin); } catch (e) { return toast('Lecture impossible : ' + e.message, 'err'); }
  const csv = agLireCsv(lu.texte || '');
  if (!csv.entetes.length || !csv.lignes.length) {
    return ask({ title: 'Fichier non reconnu', message: `« ${esc(lu.nom)} » ne ressemble pas à un tableau (CSV). Pour l’instant, seuls les fichiers CSV sont lus : dans Excel, « Enregistrer sous » → « CSV (séparateur : point-virgule) ».<br><br>Si c’est la sauvegarde de Mon Rendez-vous Kiné, transmettez-la : son format sera ajouté.`, ok: 'OK', cancel: 'Fermer' });
  }
  const { res: cols, format } = agDevinerColonnes(csv.entetes);
  const opt = (k) => `<select data-col="${k}"><option value="">—</option>${csv.entetes.map((e, i) => `<option value="${i}" ${cols[k] === i ? 'selected' : ''}>${esc(e || 'Colonne ' + (i + 1))}</option>`).join('')}</select>`;
  const apercu = csv.lignes.slice(0, 5);
  const m = modal({
    title: 'Importer des données',
    wide: true,
    body: `
      <p style="margin-top:0"><b>${esc(lu.nom)}</b> — ${csv.lignes.length} ligne${csv.lignes.length > 1 ? 's' : ''}, encodage ${esc(lu.encodage)}, séparateur « ${csv.sep === '\t' ? 'tabulation' : esc(csv.sep)} »${format ? ` · format reconnu : <b>${esc(format)}</b>` : ''}.</p>
      <div class="table-wrap ag-apercu"><table class="list"><thead><tr>${csv.entetes.map((e) => `<th>${esc(e)}</th>`).join('')}</tr></thead>
        <tbody>${apercu.map((l) => `<tr>${csv.entetes.map((_, i) => `<td>${esc((l[i] || '').slice(0, 40))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <h4 class="ag-rg-t">Correspondance des colonnes</h4>
      <p class="hint" style="margin-top:-4px">Reconnues d’après leur titre : vérifiez et corrigez si besoin. Sans colonne « Date du rendez-vous », seuls les patients sont importés.</p>
      <div class="ag-import-cols">${AG_CHAMPS.map(([k, lib]) => `<label class="field"><span>${esc(lib)}</span>${opt(k)}</label>`).join('')}</div>
      <div id="impKines"></div>
      <div id="impBilan" class="notice info"></div>`,
    footer: '<button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Importer</button>',
  });
  const el = m.el;
  const lireCols = () => Object.fromEntries($$('[data-col]', el).filter((s) => s.value !== '').map((s) => [s.dataset.col, Number(s.value)]));
  const titus = P.list('titulaire', { court: true });
  let corresp = {};
  // Praticiens du fichier → titulaires de l'annuaire (reconnus par le nom ou le prénom)
  const majKines = () => {
    const c = lireCols(), box = $('#impKines', el);
    if (c.praticien === undefined || c.date === undefined) { box.innerHTML = ''; return; }
    const noms = [...new Set(csv.lignes.map((l) => (l[c.praticien] || '').trim()).filter(Boolean))].slice(0, 40);
    box.innerHTML = `<h4 class="ag-rg-t">Kinés du fichier</h4><div class="ag-import-cols">${noms.map((n) => {
      if (corresp[n] === undefined) {
        const k = agCleTitre(n);
        const t = titus.find((x) => [x.nom, x.prenom, x.surnom, `${x.prenom} ${x.nom}`, `${x.nom} ${x.prenom}`].filter(Boolean).some((v) => k.includes(agCleTitre(v)) && agCleTitre(v).length > 2));
        corresp[n] = t ? t.id : '';
      }
      return `<label class="field"><span>${esc(n)}</span><select data-kine="${esc(n)}"><option value="">Ne pas importer ses rendez-vous</option>${titus.map((t) => `<option value="${esc(t.id)}" ${corresp[n] === t.id ? 'selected' : ''}>${esc(nomMenu(t, titus))}</option>`).join('')}</select></label>`;
    }).join('')}</div>`;
    $$('[data-kine]', box).forEach((s) => s.onchange = () => { corresp[s.dataset.kine] = s.value; bilan(); });
  };
  const preparer = () => {
    const c = lireCols();
    const v = (l, k) => (c[k] !== undefined ? String(l[c[k]] || '').trim() : '');
    const patients = [], noms = new Map(), rdv = [];
    let ignores = 0;
    for (const l of csv.lignes) {
      let nom = v(l, 'nom'), prenom = v(l, 'prenom');
      if (!nom && v(l, 'nomComplet')) {
        const mots = v(l, 'nomComplet').split(/\s+/);
        const maj = mots.filter((x) => x === x.toUpperCase() && /[A-Z]/.test(x));
        if (maj.length && maj.length < mots.length) { nom = maj.join(' '); prenom = mots.filter((x) => !maj.includes(x)).join(' '); }
        else { nom = mots[0] || ''; prenom = mots.slice(1).join(' '); }
      }
      if (!nom) { ignores++; continue; }
      const adresse = [v(l, 'adresse'), [v(l, 'cp'), v(l, 'ville')].filter(Boolean).join(' ')].filter(Boolean).join(', ');
      const civ = norm(v(l, 'civilite'));
      const p = { nom: nom.toUpperCase(), prenom: capitaliser(prenom.toLowerCase()).replace(/[- ]\p{L}/gu, (x) => x.toUpperCase()), naissance: agLireDate(v(l, 'naissance')),
        tel: v(l, 'tel'), tel2: v(l, 'tel2'), email: v(l, 'email'), adresse, note: v(l, 'noteP'),
        civilite: /^(mme|madame|mlle|f|femme)/.test(civ) ? 'Mme' : /^(m|mr|monsieur|h|homme)\b/.test(civ) ? 'M.' : '' };
      // Même patient sur plusieurs lignes du fichier : une seule fiche
      let k = fuTrouver(p, noms);
      if (k) fuCompleter(k, p, 'Import'); else { k = p; patients.push(p); const c1 = fuCle(p); if (!noms.has(c1)) noms.set(c1, []); noms.get(c1).push(p); }
      if (c.date !== undefined) {
        const date = agLireDate(v(l, 'date'));
        const heure = agLireHeure(v(l, 'heure') || v(l, 'date'));
        const prat = corresp[v(l, 'praticien')] || (c.praticien === undefined && titus.length === 1 ? titus[0].id : '');
        if (!date || !heure || !prat) { ignores++; continue; }
        let duree = Number(v(l, 'duree').replace(',', '.')) || 0;
        const fin = agLireHeure(v(l, 'heureFin'));
        if (!duree && fin) duree = agMin(fin) - agMin(heure);
        if (!(duree > 0 && duree <= 480)) duree = agReglages().duree;
        rdv.push({ pat: k, praticienId: prat, date, heure, duree: Math.round(duree), motif: v(l, 'motif'), note: v(l, 'note'), statut: agLireStatut(v(l, 'statut')) });
      }
    }
    return { patients, rdv, ignores, avecRdv: c.date !== undefined };
  };
  const bilan = () => {
    const r = preparer();
    const existants = fuIndexNoms(AG.patients), nouveaux = r.patients.filter((p) => !fuTrouver(p, existants)).length;
    const dates = r.rdv.map((x) => x.date).sort();
    $('#impBilan', el).innerHTML = `<b>${r.patients.length}</b> patient${r.patients.length > 1 ? 's' : ''} (dont ${nouveaux} nouveau${nouveaux > 1 ? 'x' : ''}, les autres sont complétés)`
      + (r.avecRdv ? ` · <b>${r.rdv.length}</b> rendez-vous${dates.length ? ` du ${esc(D.fr(dates[0]))} au ${esc(D.fr(dates[dates.length - 1]))}` : ''}` : ' · aucun rendez-vous (pas de colonne de date)')
      + (r.ignores ? ` · <span style="color:var(--danger)">${r.ignores} ligne${r.ignores > 1 ? 's' : ''} ignorée${r.ignores > 1 ? 's' : ''}</span> (nom, date, heure ou kiné manquant)` : '')
      + '.<br><span class="small">Un rendez-vous déjà présent (même kiné, même patient, même jour, même heure) n’est pas importé deux fois.</span>';
  };
  $$('[data-col]', el).forEach((s) => s.onchange = () => { majKines(); bilan(); });
  majKines(); bilan();
  $('[data-c]', el).onclick = () => m.close();
  $('[data-ok]', el).onclick = async () => {
    const r = preparer();
    if (!r.patients.length) return toast('Aucun patient à importer : vérifiez la colonne « Nom ».', 'err');
    const now = agNow(), origine = `${lu.nom}, ${D.fr(D.today())}`;
    $('[data-ok]', el).disabled = true;
    const existants = fuIndexNoms(AG.patients), ids = new Map();
    let nP = 0, nR = 0;
    for (const p of r.patients) {
      let f = fuTrouver(p, existants);
      if (f) { if (fuCompleter(f, p, `Import du ${D.fr(D.today())}`)) f.maj = now; }
      else { f = { id: 'pt' + uid(), ...p, creeLe: now, maj: now, importe: origine }; AG.patients.push(f); nP++; }
      ids.set(p, f.id);
    }
    const cleR = (x) => [x.praticienId, AGX.alias.get(x.patientId) || x.patientId, x.date, x.heure].join('|'), deja = new Set(AG.rdv.map(cleR));
    // Rendez-vous de plus d'un an : déjà rangés dans les archives
    const ans = new Set(r.rdv.filter((x) => x.date < agLimiteArchive()).map((x) => x.date.slice(0, 4)));
    for (const an of ans) { const a = await api.agendaArchive(an).catch(() => null); for (const x of (a && a.rdv) || []) deja.add(cleR(x)); }
    for (const x of r.rdv) {
      const pid = ids.get(x.pat), cle = [x.praticienId, pid, x.date, x.heure].join('|');
      if (deja.has(cle)) continue;
      deja.add(cle);
      const { pat: _p, ...champs } = x;
      AG.rdv.push({ id: 'rv' + uid(), ...champs, patientId: pid, creePar: 'Import', creeLe: now, maj: now, importe: origine, ...(x.statut === 'annule' ? { annuleLe: now } : {}) });
      nR++;
    }
    await agEnregistrer();
    m.close();
    toast(`Import terminé : ${nP} nouveau${nP > 1 ? 'x' : ''} patient${nP > 1 ? 's' : ''}, ${nR} rendez-vous.`, 'ok', fuDoublons().length ? [['Voir les doublons possibles', () => ouvrirDoublons()]] : [], 15000);
    if (S.view === 'agenda') render(); else go('agenda');
  };
}
