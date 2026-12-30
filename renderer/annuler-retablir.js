// Les Baux Kinés — annuler et rétablir la dernière action sur le planning (deux flèches de la barre de l'agenda, Ctrl+Z et Ctrl+Y)
// • À chaque enregistrement de l'agenda, les rendez-vous, notes et chroniques sont comparés à leur état précédent (anNoter) : aucun écran
//   n'a à y penser. Tout ce qu'un même geste (clic, touche) a changé forme une seule action.
// • Seulement les gestes faits sur ce PC : ni les téléphones, ni l'autre PC, ni les reports et calendriers automatiques.
// • Un SMS ou un e-mail déjà parti reste parti (c'est dit) ; un message encore en attente est retiré avec l'action.
// • Rendez-vous changé entre-temps ailleurs : laissé tel quel.
'use strict';

const AN = { vu: null, envois: new Set(), abs: new Map(), faits: [], defaits: [], geste: 0, enCours: false, tel: 0 }; // tel : demandes de téléphones en cours;
const AN_COLL = ['rdv', 'notes', 'chroniques'];
const anDe = (c) => (c === 'notes' ? AG.notes.filter((n) => !n.patientId) : AG[c]); // les notes d'un patient ne sont pas des gestes du planning
const AN_RDV = ['date', 'heure', 'praticienId', 'duree', 'statut', 'patientId', 'motif', 'note', 'materiels', 'domicile', 'type', 'libelle', 'chroniqueId', 'chDate', 'annulePar', 'annuleMotif', 'annuleEfface', 'annulationId'];
// Ce qui compte pour l'utilisateur : ni les dates de modification, ni le suivi des messages
const anCle = (c, x) => (!x ? '' : c === 'rdv' ? JSON.stringify(AN_RDV.map((k) => (x[k] === undefined || x[k] === null || x[k] === false ? '' : k === 'statut' && x[k] === 'venu' ? '' : x[k]))) : JSON.stringify({ ...x, maj: 0 }));
const anLire = (s) => (s ? JSON.parse(s) : null);
['pointerdown', 'click', 'keydown', 'drop'].forEach((t) => document.addEventListener(t, () => { AN.geste++; }, true));

// État de référence (chargement, données reçues, traitement automatique) : rien à annuler
function anPrendre() {
  if (!AG) return;
  const vu = new Map(), avant = AN.vu || new Map();
  for (const c of AN_COLL) for (const x of anDe(c)) { const k = c + ':' + x.id, v = avant.get(k); vu.set(k, v && v.maj === x.maj ? v : { maj: x.maj, j: JSON.stringify(x) }); }
  AN.vu = vu;
  AN.envois = new Set(AG.envois.map((e) => e.id));
  AN.patients = AG.patients.length;
}
function anPrendreAbsences() { AN.abs = new Map(((S.data && S.data.absences) || []).map((x) => [x.id, JSON.stringify(x)])); }

function anNoter(auto = false) {
  if (!AN.vu || auto || AN.tel || AN.enCours) return anPrendre();
  const ch = [], vus = new Set();
  for (const c of AN_COLL) for (const x of anDe(c)) {
    const k = c + ':' + x.id, v = AN.vu.get(k);
    vus.add(k);
    if (v && v.maj === x.maj) continue;
    const j = JSON.stringify(x);
    if (!v || anCle(c, anLire(v.j)) !== anCle(c, x)) ch.push({ c, id: x.id, av: v ? v.j : null, ap: j });
    AN.vu.set(k, { maj: x.maj, j });
  }
  for (const k of [...AN.vu.keys()]) if (!vus.has(k)) { ch.push({ c: k.slice(0, k.indexOf(':')), id: k.slice(k.indexOf(':') + 1), av: AN.vu.get(k).j, ap: null }); AN.vu.delete(k); }
  const envois = AG.envois.filter((e) => !AN.envois.has(e.id));
  AN.envois = new Set(AG.envois.map((e) => e.id));
  // Fiches réunies ou supprimées : les anciens rendez-vous n'ont plus de patient, on repart de zéro
  const moins = AG.patients.length < AN.patients;
  AN.patients = AG.patients.length;
  if (moins && ch.some((x) => x.c === 'rdv')) { AN.faits = []; AN.defaits = []; return anBoutons(); }
  if (ch.length) anAjouter(ch);
  // Messages créés par cette action : retirés avec elle tant qu'ils ne sont pas partis
  const f = AN.faits[AN.faits.length - 1];
  if (f && envois.length) {
    const ids = new Set(f.l.map((x) => x.id)), ops = new Set(f.l.map((x) => (anLire(x.ap) || {}).annulationId).filter(Boolean));
    for (const e of envois) if (ids.has(e.rdvId) || ids.has(e.pourRdv) || ops.has(e.annulation) || (e.rdvs || []).some((y) => ids.has(String(y).split('|')[0]))) f.envois.push(e.id);
  }
}
// Absences posées avec une annulation de journée : elles suivent l'action
function anNoterAbsences() {
  const l = S.data.absences || [], ch = [], vus = new Set();
  for (const x of l) { vus.add(x.id); const j = JSON.stringify(x), v = AN.abs.get(x.id); if (j !== v) ch.push({ c: 'absences', id: x.id, av: v || null, ap: j }); }
  for (const [id, j] of AN.abs) if (!vus.has(id)) ch.push({ c: 'absences', id, av: j, ap: null });
  anPrendreAbsences();
  if (ch.length && !AN.enCours && S.view === 'agenda') anAjouter(ch);
}
function anAjouter(ch) {
  if (!AN.geste) return; // rien n'a encore été touché : traitement automatique
  const der = AN.faits[AN.faits.length - 1], cle = (x) => x.c + ':' + x.id, etat = (x, k) => anCle(x.c, anLire(x[k]));
  // L'inverse exact de la dernière action (« Annuler » d'une notification) : elle devient rétablissable
  if (der && ch.length === der.l.length && ch.every((x) => { const y = der.l.find((z) => cle(z) === cle(x)); return y && etat(x, 'ap') === etat(y, 'av') && etat(x, 'av') === etat(y, 'ap'); })) {
    AN.defaits.push(AN.faits.pop());
    return anBoutons();
  }
  if (der && der.geste === AN.geste) {
    for (const x of ch) { const y = der.l.find((z) => cle(z) === cle(x)); if (y) y.ap = x.ap; else der.l.push(x); }
    der.l = der.l.filter((x) => etat(x, 'av') !== etat(x, 'ap'));
    if (!der.l.length) AN.faits.pop();
  } else AN.faits.push({ geste: AN.geste, l: ch, envois: [] });
  if (AN.faits.length > 50) AN.faits.shift();
  AN.defaits = [];
  anBoutons();
}

// « Déplacement de NOM Prénom, lun. 12/02 à 09:00 »
function anTexte(f) {
  const r = f.l.filter((x) => x.c === 'rdv').map((x) => [anLire(x.av), anLire(x.ap)]), n = r.length;
  if (!n) return f.l.some((x) => x.c === 'notes') ? 'Note' : f.l.some((x) => x.c === 'absences') ? 'Absence' : 'Chronique';
  const genre = ([a, b]) => (!a ? 'Prise' : !b ? 'Suppression' : a.statut !== b.statut && b.statut === 'annule' ? 'Annulation' : a.statut === 'annule' && b.statut !== 'annule' ? 'Rétablissement' : a.date + a.heure + a.praticienId !== b.date + b.heure + b.praticienId ? 'Déplacement' : 'Modification');
  const g = [...new Set(r.map(genre))], quoi = g.length === 1 ? g[0] : 'Modification';
  if (n > 1) return `${quoi} de ${n} rendez-vous`;
  const x = r[0][1] || r[0][0];
  return `${quoi} : ${agLibelleRdv(x)}, ${D.dayShort(x.date)} à ${x.heure}`;
}
function anBoutons() {
  for (const [sl, l, mot, rien] of [['[data-defaire]', AN.faits, 'Annuler', 'Rien à annuler'], ['[data-refaire]', AN.defaits, 'Rétablir', 'Rien à rétablir']]) {
    const b = $(sl);
    if (!b) continue;
    const f = l[l.length - 1];
    b.disabled = !f;
    b.title = f ? `${mot} — ${anTexte(f)}` : rien;
    b.setAttribute('aria-label', b.title);
  }
}

// sens : 'av' (annuler) ou 'ap' (rétablir)
async function anAppliquer(sens) {
  const [de, vers] = sens === 'av' ? [AN.faits, AN.defaits] : [AN.defaits, AN.faits], f = de[de.length - 1];
  if (!f || AN.enCours) return;
  AN.enCours = true;
  try {
    const autre = sens === 'av' ? 'ap' : 'av', now = agNow();
    let faits = 0, laisses = 0, partis = 0;
    const remis = [], absAvant = JSON.stringify(S.data.absences || []);
    masquerSurvol();
    for (const x of f.l) {
      const abs = x.c === 'absences', liste = abs ? S.data.absences : AG[x.c], cur = liste.find((y) => y.id === x.id) || null, but = anLire(x[sens]), la = anLire(x[autre]);
      const sansMaj = (y) => (y ? JSON.stringify({ ...y, maj: 0 }) : '');
      if (abs ? sansMaj(cur) !== sansMaj(la) : anCle(x.c, cur) !== anCle(x.c, la)) { laisses++; continue; }
      faits++;
      if (!but) {
        if (cur && x.c === 'rdv' && (cur.rappelSms || cur.rappelMail)) partis++;
        if (abs) S.data.absences = S.data.absences.filter((y) => y.id !== x.id);
        else { AG[x.c] = AG[x.c].filter((y) => y.id !== x.id); AG.supprimes[x.id] = now; }
        continue;
      }
      if (abs) { delete S.data.supprimes[x.id]; if (cur) Object.assign(cur, but); else S.data.absences.push(but); continue; }
      if (cur) {
        // Même horaire : le suivi des rappels reste celui d'aujourd'hui (jamais deux fois le même SMS)
        const memeHeure = x.c === 'rdv' && cur.date + cur.heure === but.date + but.heure, suivi = Object.entries(cur).filter(([k]) => /^rappel/.test(k)), histo = cur.histo;
        if (memeHeure) for (const k of Object.keys(but)) if (/^rappel/.test(k)) delete but[k];
        for (const k of Object.keys(cur)) delete cur[k];
        Object.assign(cur, but, memeHeure ? Object.fromEntries(suivi) : {}, histo ? { histo } : {}, { maj: now });
        if (x.c === 'rdv') cur.modifiePar = agMoiNom();
      } else {
        delete AG.supprimes[x.id];
        AG[x.c].push({ ...but, maj: now, ...(x.c === 'rdv' ? { modifiePar: agMoiNom() } : {}) });
      }
      if (x.c === 'rdv') remis.push(x.id);
    }
    if (sens === 'av') for (const id of f.envois) {
      const e = AG.envois.find((y) => y.id === id);
      if (!e) continue;
      if (e.rappelSms || e.rappelMail) { partis++; continue; }
      AG.envois = AG.envois.filter((y) => y !== e); AG.supprimes[id] = now;
    }
    de.pop();
    if (faits) vers.push(f);
    AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
    await agEnregistrer();
    if (JSON.stringify(S.data.absences || []) !== absAvant) await persist();
    if (S.view === 'agenda') render();
    rpCompteurs();
    const pris = remis.map((id) => AG.rdv.find((r) => r.id === id)).filter((r) => r && agActif(r) && agConflits(r).length);
    toast(!faits ? 'Modifié entre-temps : laissé tel quel.'
      : `${sens === 'av' ? 'Annulé' : 'Rétabli'} — ${anTexte(f)}.${laisses ? ` ${laisses} modifié${laisses > 1 ? 's' : ''} entre-temps, laissé${laisses > 1 ? 's' : ''} tel${laisses > 1 ? 's' : ''} quel${laisses > 1 ? 's' : ''}.` : ''}${pris.length ? ` ⚠ Créneau déjà pris : ${pris.slice(0, 3).map((r) => `${D.dayShort(r.date)} à ${r.heure}`).join(', ')}.` : ''}${partis ? ' ⚠ Le patient a déjà reçu un message : prévenez-le.' : ''}`,
      !faits || pris.length || partis || laisses ? 'alerte' : 'ok');
  } finally { AN.enCours = false; anPrendre(); anPrendreAbsences(); anBoutons(); }
}
document.addEventListener('keydown', (e) => {
  if (!e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || e.repeat || S.view !== 'agenda' || AGV.selection || AGX.deplacer || $('.overlay:not([hidden])') || $('.menu-tel')) return;
  if (e.target.matches && e.target.matches('textarea, select, [contenteditable], input') && e.target.value) return; // le champ a sa propre annulation
  const k = e.key.toLowerCase(), sens = k === 'z' && !e.shiftKey ? 'av' : k === 'y' || (k === 'z' && e.shiftKey) ? 'ap' : '';
  if (!sens) return;
  e.preventDefault();
  anAppliquer(sens);
});
