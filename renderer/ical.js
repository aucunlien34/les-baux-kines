// Les Baux Kinés — calendriers partagés iCal (Mon Rendez-vous Kiné…), dans un seul sens : du calendrier vers l'agenda
// • Réglages communs aux PC : settings.agenda.ical = { rappels, liens: [{ id, url, kine }] } ; kine vide = tout le cabinet, le kiné
//   est alors reconnu dans le texte du rendez-vous.
// • Le patient n'y est que « Prénom N. » : fiche à part (patient.ical), réunie à la vraie fiche à la demande (fusion.js), qui
//   retient ce nom (patient.icals) pour la suite.
// • Identifiants tirés du calendrier : deux PC qui lisent le même lien créent les mêmes fiches, jamais de doublon.
//   r.ical = { cal, cle, sig } ; sig = dernier état lu : un changement fait ici tient tant que le calendrier ne change pas.
// • Rendez-vous retiré du calendrier : annulé ici (à venir seulement). Beaucoup d'un coup : rien sans confirmation.
'use strict';

const IC_NOM = 'Mon Rendez-vous Kiné', IC_ETAT = 'lbk-ical-etat', ICX = { enCours: false };
const icReglages = () => { const x = ((S.data && S.data.settings.agenda) || {}).ical || {}; return { rappels: !!x.rappels, liens: x.liens || [] }; };
// Rappels de ces rendez-vous envoyés par Mon Rendez-vous Kiné
const icSansRappel = (r) => !!r.ical && !icReglages().rappels;
const icEtats = () => { try { return JSON.parse(localStorage.getItem(IC_ETAT) || '{}'); } catch { return {}; } };
const icNoter = (id, x) => { const e = icEtats(); e[id] = { le: agNow(), ...x }; try { localStorage.setItem(IC_ETAT, JSON.stringify(e)); } catch {} };
function icHash(s) { let a = 2166136261, b = 5381; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b, 33) ^ c; } return (a >>> 0).toString(36) + (b >>> 0).toString(36); }

// ---------------- Lecture du calendrier ----------------
// « 20270104T090000Z » (heure universelle), « 20270104T090000 » (heure d'ici) ; null pour une journée entière
function icDate(v) {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)?(Z)?$/.exec(String(v || '').trim());
  if (!m) return null;
  if (!m[7]) return { date: `${m[1]}-${m[2]}-${m[3]}`, min: Number(m[4]) * 60 + Number(m[5]) };
  const d = new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5]));
  return { date: D.iso(d), min: d.getHours() * 60 + d.getMinutes() };
}
function icDuree(v) { const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(String(v || '').trim()); return m ? (Number(m[1]) || 0) * 1440 + (Number(m[2]) || 0) * 60 + (Number(m[3]) || 0) : 0; }
// Répétitions simples (chaque jour, chaque semaine), sur un an
function icRepete(e, exclus) {
  const x = Object.fromEntries(String(e.RRULE || '').split(';').map((p) => p.split('='))), pas = Math.max(1, Number(x.INTERVAL) || 1), fin = D.addDays(D.today(), 366);
  if (x.FREQ !== 'WEEKLY' && x.FREQ !== 'DAILY') return [e.d.date];
  const until = x.UNTIL ? (icDate(x.UNTIL) || { date: x.UNTIL.replace(/^(\d{4})(\d\d)(\d\d).*/, '$1-$2-$3') }).date : '', J = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const jours = x.FREQ === 'WEEKLY' ? (x.BYDAY ? x.BYDAY.split(',').map((j) => J.indexOf(j)).filter((j) => j >= 0) : [D.parse(e.d.date).getDay()]) : null, lundi = D.addDays(e.d.date, -((D.parse(e.d.date).getDay() + 6) % 7)), out = [];
  let n = 0;
  for (let i = 0; i < 3000; i++) {
    const d = D.addDays(jours ? lundi : e.d.date, i);
    if (d > fin || (until && d > until) || (x.COUNT && n >= Number(x.COUNT))) break;
    if (d < e.d.date || (jours ? Math.floor(i / 7) % pas || !jours.includes(D.parse(d).getDay()) : i % pas)) continue;
    n++;
    if (!exclus.has(d)) out.push(d);
  }
  return out;
}
// [{ cle, date, heure, duree, titre, texte }] ; journées entières et événements annulés écartés
function icLire(ics) {
  const lignes = String(ics || '').replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n'), brut = [];
  let e = null, dedans = 0;
  for (const l of lignes) {
    if (/^BEGIN:VEVENT$/i.test(l)) { e = { EXDATE: [] }; dedans = 0; continue; }
    if (!e) continue;
    if (/^BEGIN:/i.test(l)) { dedans++; continue; }
    if (/^END:VEVENT$/i.test(l)) { brut.push(e); e = null; continue; }
    if (/^END:/i.test(l)) { dedans--; continue; }
    if (dedans) continue;
    const m = /^([A-Z-]+)((?:;[^:"]*(?:"[^"]*")?)*):(.*)$/i.exec(l);
    if (!m) continue;
    const k = m[1].toUpperCase(), v = m[3];
    if (k === 'EXDATE') e.EXDATE.push(...v.split(',')); else e[k] = ['SUMMARY', 'DESCRIPTION', 'LOCATION', 'CATEGORIES'].includes(k) ? v.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1').trim() : v;
    if (k === 'ORGANIZER') e.CN = (/CN=("?)([^";:]*)\1/i.exec(m[2]) || [])[2] || '';
  }
  const remplace = new Map(), out = [];
  for (const x of brut) if (x['RECURRENCE-ID']) { const d = icDate(x['RECURRENCE-ID']); if (d) { if (!remplace.has(x.UID)) remplace.set(x.UID, new Set()); remplace.get(x.UID).add(d.date); } }
  for (const x of brut) {
    x.d = icDate(x.DTSTART);
    if (!x.d || /^CANCELLED$/i.test(x.STATUS || '')) continue;
    const f = icDate(x.DTEND), duree = f ? (D.parse(f.date) - D.parse(x.d.date)) / 86400000 * 1440 + f.min - x.d.min : icDuree(x.DURATION), rec = x['RECURRENCE-ID'] && icDate(x['RECURRENCE-ID']);
    const un = (date, cle) => out.push({ cle, date, heure: agHm(x.d.min), duree: duree > 0 && duree <= 720 ? Math.round(duree) : agReglages().duree, titre: x.SUMMARY || '', texte: [x.SUMMARY, x.DESCRIPTION, x.LOCATION, x.CATEGORIES, x.CN].filter(Boolean).join('\n') });
    const uid0 = x.UID || [x.DTSTART, x.SUMMARY].join('|');
    if (rec) un(x.d.date, uid0 + '|' + rec.date);
    else if (x.RRULE) for (const d of icRepete(x, new Set([...x.EXDATE.map((y) => (icDate(y) || {}).date), ...(remplace.get(x.UID) || [])]))) un(d, uid0 + '|' + d);
    else un(x.d.date, uid0);
  }
  return out;
}
// Patient écrit dans le titre : { prenom, nom } (« D. » si seule l'initiale est donnée), ou null
function icPatient(titre) {
  const M = "\\p{L}[\\p{L}'’\\-]*", grand = (s) => s.toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (x, a, b) => a + b.toUpperCase());
  for (let t of String(titre || '').split(/\s+[-–—]\s+|[:|,()/\n]/)) {
    t = t.replace(/\s+/g, ' ').trim();
    for (let av = ''; av !== t;) { av = t; t = t.replace(/^(rdv|rendez[- ]vous|s[ée]ance|consultation|soins?|patient|avec|de|mme|mlle|madame|monsieur|mr|m\.)\s+/i, ''); }
    const c = new RegExp(`^(${M}(?: ${M}){0,2}) (\\p{L})\\.?$`, 'u').exec(t);
    if (c && c[1].length > 1) return { prenom: grand(c[1]), nom: c[2].toUpperCase() + '.' };
    const mots = t.split(' '), maj = mots.filter((x) => x.length > 1 && x === x.toUpperCase() && /\p{L}{2}/u.test(x) && !/\d/.test(x));
    if (mots.length > 1 && mots.length < 6 && maj.length && maj.length < mots.length && mots.every((x) => new RegExp(`^${M}$`, 'u').test(x))) return { prenom: grand(mots.filter((x) => !maj.includes(x)).join(' ')), nom: maj.join(' ') };
  }
  return null;
}
// Kiné nommé dans le texte (calendrier de tout le cabinet) : '' si aucun, ou plusieurs
function icKine(texte) {
  const t = ' ' + agCleTitre(texte) + ' ', l = P.list('titulaire', { court: true }), a = (f) => l.filter((p) => { const k = agCleTitre(f(p) || ''); return k.length > 2 && t.includes(' ' + k + ' '); });
  for (const f of [(p) => `${p.prenom} ${p.nom}`, (p) => `${p.nom} ${p.prenom}`, (p) => p.nom, (p) => p.surnom]) { const r = a(f); if (r.length === 1) return r[0].id; if (r.length) return ''; }
  return '';
}

// ---------------- Vers l'agenda ----------------
const icCle = (q) => agCleTitre(`${q.prenom} ${q.nom}`);
// « Jean D. » peut-il être ce patient ?
const icConvient = (p, q) => !!p && ((p.icals || []).includes(icCle(q)) || (domCle(p.prenom) === domCle(q.prenom) && (fuInitiale(q) || fuInitiale(p) ? norm(p.nom).charAt(0) === norm(q.nom).charAt(0) : domCle(p.nom) === domCle(q.nom))));
function icFiche(q, kine, now) {
  const cle = icCle(q), id = 'pi' + icHash(cle), init = fuInitiale(q);
  const p = hoFiche(cle, q, kine, now) || agPatient(id) || (init ? null : fuTrouver(q, fuIndexNoms(AG.patients.filter((x) => !fuInitiale(x)))));
  if (p) return p;
  const n = { id, civilite: '', nom: q.nom, prenom: q.prenom, naissance: '', tel: '', tel2: '', email: '', adresse: '', kineId: kine, note: '', icals: [cle], ...(init ? { ical: true } : {}), creeLe: now, maj: now, importe: 'calendrier partagé' };
  delete AG.supprimes[id];
  AG.patients.push(n); AGX.pat.set(id, n);
  return n;
}
// Rend { neufs, changes, retires, sansKine, suspect } ; suspect : nombre d'annulations laissées en attente
function icAppliquer(lien, evts, forcer = false) {
  const now = agNow(), mnt = aiMaintenant(), limite = agLimiteArchive(), res = { neufs: 0, changes: 0, retires: 0, sansKine: 0, suspect: 0 }, vus = new Set();
  const connus = new Map(AG.rdv.filter((r) => r.ical && r.ical.cal === lien.id).map((r) => [r.ical.cle, r]));
  for (const e of evts) {
    const cle = icHash(e.cle);
    if (vus.has(cle)) continue;
    vus.add(cle);
    if (e.date < limite) continue;
    const kine = lien.kine || icKine(e.texte), q = icPatient(e.titre), sig = [e.date, e.heure, e.duree, kine, q ? icCle(q) : e.titre].join('|'), r = connus.get(cle);
    if (!kine) { res.sansKine++; continue; }
    if (r) {
      if (r.icalRetire) { if (r.statut === 'annule') r.statut = ''; for (const k of ['icalRetire', 'annuleLe', 'annuleMotif']) delete r[k]; }
      else if (r.ical.sig === sig) continue;
      // Autre patient à la même place du calendrier
      if (q && (r.type === 'perso' || String(r.ical.sig || '').split('|').slice(4).join('|') !== icCle(q))) Object.assign(r, { type: '', libelle: '', patientId: icFiche(q, kine, now).id });
      Object.assign(r, { date: e.date, heure: e.heure, duree: e.duree, praticienId: kine, ical: { ...r.ical, sig }, modifiePar: IC_NOM, maj: now });
      if (r.type === 'perso') r.libelle = e.titre || 'Occupé';
      res.changes++;
      continue;
    }
    const id = 'ic' + icHash(lien.id + '|' + cle), ical = { cal: lien.id, cle, sig };
    if (AG.supprimes[id]) continue; // supprimé ici : il ne revient pas
    // Déjà saisi ou importé autrement : le même rendez-vous, simplement relié
    const meme = (AGX.jour.get(e.date) || []).find((x) => agActif(x) && !x.ical && x.heure === e.heure && x.praticienId === kine && (q ? x.type !== 'perso' && icConvient(agPatient(x.patientId), q) : x.type === 'perso'));
    if (meme) { Object.assign(meme, { ical, maj: now }); res.changes++; continue; }
    AG.rdv.push({ id, praticienId: kine, patientId: q ? icFiche(q, kine, now).id : '', type: q ? '' : 'perso', libelle: q ? '' : e.titre || 'Occupé', date: e.date, heure: e.heure, duree: e.duree, materiels: [], motif: '', note: '', domicile: false, statut: '', ical, creePar: IC_NOM, creeLe: now, maj: now });
    res.neufs++;
  }
  const avenir = [...connus.values()].filter((r) => agActif(r) && !r.statut && r.date + r.heure >= mnt), partis = avenir.filter((r) => !vus.has(r.ical.cle));
  if (!forcer && partis.length && (!evts.length || (partis.length > 5 && partis.length > avenir.length / 2))) res.suspect = partis.length;
  else for (const r of partis) { Object.assign(r, { statut: 'annule', icalRetire: true, annuleLe: now, annuleMotif: 'retiré du calendrier partagé', modifiePar: IC_NOM, maj: now }); res.retires++; }
  return res;
}
const icDire = (x) => { const n = (k, un, pl) => (k ? `${k} ${k > 1 ? pl : un}` : ''); return [n(x.neufs, 'nouveau rendez-vous', 'nouveaux rendez-vous'), n(x.changes, 'modifié', 'modifiés'), n(x.retires, 'retiré', 'retirés'), n(x.sansKine, 'sans kiné reconnu', 'sans kiné reconnu'), x.suspect ? `${x.suspect} disparus du calendrier, à confirmer` : ''].filter(Boolean).join(', ') || 'à jour'; };
// Lit tous les liens. manuel : comptes rendus, et confirmation si beaucoup de rendez-vous ont disparu
async function icSync(manuel = false) {
  if (!AG || ICX.enCours) return;
  const liens = icReglages().liens.filter((l) => l.url);
  if (!liens.length) return;
  ICX.enCours = true;
  let change = 0;
  try {
    for (const l of liens) {
      try {
        const evts = icLire((await api.icalLire(l.url)).texte);
        let x = icAppliquer(l, evts);
        if (x.suspect && manuel && await ask({ title: 'Rendez-vous disparus du calendrier', message: `<b>${x.suspect}</b> rendez-vous à venir ne sont plus dans ce calendrier${l.kine ? ` (${esc(agNomPrat(l.kine))})` : ''}. Les annuler ici aussi ?`, ok: 'Les annuler', cancel: 'Les garder', danger: true })) { const y = icAppliquer(l, evts, true); x = { ...x, retires: y.retires, suspect: 0 }; }
        change += x.neufs + x.changes + x.retires;
        if (x.neufs + x.changes + x.retires) await agEnregistrer({ auto: true });
        icNoter(l.id, { texte: icDire(x), alerte: x.suspect > 0 || x.sansKine > 0 });
      } catch (e) { icNoter(l.id, { texte: e.message, ko: true }); }
    }
  } finally { ICX.enCours = false; }
  if (change && S.view === 'agenda' && !document.querySelector('.overlay:not([hidden])')) { AGX.scrollGarde = ($('#agCorps') || {}).scrollTop; render(); }
}
function icDemarrer() { setTimeout(() => icSync().catch(() => {}), 25000); setInterval(() => icSync().catch(() => {}), 15 * 60000); }

// ---------------- Réglages de l'agenda › Calendriers partagés ----------------
// Rend { lire } : contenu de settings.agenda.ical
function icMonter(box, enregistrer) {
  const x = JSON.parse(JSON.stringify(icReglages())), titus = P.list('titulaire', { court: true });
  const dessiner = () => {
    const et = icEtats();
    box.innerHTML = `<p class="hint" style="margin-top:-4px">Lien de partage iCal (https:// ou webcal://) donné par Mon Rendez-vous Kiné. Lu toutes les 15 minutes ; rien n’est écrit dans ce calendrier.</p>
      ${x.liens.map((l, i) => { const e = et[l.id]; return `<div class="ic-l"><select data-ick="${i}" aria-label="Kiné de ce calendrier"><option value="">Tout le cabinet</option>${titus.map((t) => `<option value="${esc(t.id)}" ${t.id === l.kine ? 'selected' : ''}>${esc(nomCourt(t))}</option>`).join('')}</select><input type="text" inputmode="url" data-icu="${i}" value="${esc(l.url)}" placeholder="https://…" autocomplete="off" spellcheck="false" aria-label="Lien iCal">${icoBtn(`data-icx="${i}"`, 'corbeille', 'Retirer ce calendrier', 'sm')}
        ${e && l.url ? `<div class="small ic-etat ${e.ko ? 'ko' : e.alerte ? 'alerte' : ''}">${esc(`${D.fr(agLocal(e.le).slice(0, 10)).slice(0, 5)} à ${agLocal(e.le).slice(11, 16)} : ${e.texte}`)}</div>` : ''}</div>`; }).join('')}
      <div class="row" style="gap:8px;margin-top:10px"><button type="button" class="btn sm" data-icp>+ Ajouter un calendrier</button>${x.liens.length ? `<button type="button" class="btn sm" data-ica>${ico('refresh', 15)} Actualiser maintenant</button>` : ''}<button type="button" class="btn sm" data-icr>${ico('people', 15)} Rapprocher les patients</button></div>
      <label class="pm-ligne pm-coche" style="margin-top:14px"><b>Envoyer aussi les rappels de ces rendez-vous</b><input type="checkbox" data-icm ${x.rappels ? 'checked' : ''}></label>
      <p class="hint">Décoché : Mon Rendez-vous Kiné s’en charge.</p>`;
    $$('[data-ick]', box).forEach((c) => c.onchange = () => { x.liens[Number(c.dataset.ick)].kine = c.value; });
    $$('[data-icu]', box).forEach((c) => c.oninput = () => { x.liens[Number(c.dataset.icu)].url = c.value.trim(); });
    $$('[data-icx]', box).forEach((b) => b.onclick = () => { x.liens.splice(Number(b.dataset.icx), 1); fenHaut().sale = true; dessiner(); });
    $('[data-icp]', box).onclick = () => { const pris = new Set(x.liens.map((l) => l.kine)); x.liens.push({ id: 'cal' + uid(), url: '', kine: (titus.find((t) => !pris.has(t.id)) || { id: '' }).id }); dessiner(); $$('[data-icu]', box).pop().focus(); };
    $('[data-icm]', box).onchange = (e) => { x.rappels = e.target.checked; };
    if ($('[data-ica]', box)) $('[data-ica]', box).onclick = async (e) => {
      const b = e.currentTarget;
      b.disabled = true;
      S.data.settings.agenda = { ...(S.data.settings.agenda || {}), ical: lire() };
      await persist();
      await icSync(true);
      if (box.isConnected) dessiner();
    };
    $('[data-icr]', box).onclick = async () => { if (await enregistrer()) ouvrirDoublons('ical'); };
  };
  const lire = () => ({ rappels: x.rappels, liens: x.liens.filter((l) => l.url).map((l) => ({ id: l.id, url: l.url, kine: l.kine || '' })) });
  dessiner();
  return { lire };
}
