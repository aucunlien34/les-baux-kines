// Les Baux Kinés — doublons de patients : recherche et fusion de deux fiches
// • Rien ne se perd : rendez-vous, messages, chroniques et soins à domicile passent sur la fiche gardée ; ce qui est écarté (autre
//   numéro, autre adresse…) est écrit dans sa note, et la fiche retirée est conservée entière dans patient.fusions [{ id, le, par, fiche }].
// • Téléphone et e-mail gardés : le dernier utilisé avec succès (accusé de réception du SMS, e-mail parti).
// • Un autre PC peut encore parler de la fiche retirée : agIndex relie son identifiant à la fiche gardée (AGX.alias).
// • Fiches d'un calendrier partagé (« Jean D. ») : jamais comptées dans les doublons, rapprochées à la demande seulement.
'use strict';

const fuCle = (p) => domCle(`${p.nom || ''} ${p.prenom || ''}`);
const fuTel = (t) => String(t || '').replace(/[^\d+]/g, '').replace(/^(\+33|0033)\(?0?\)?/, '0');
const fuMail = (m) => String(m || '').trim().toLowerCase();
const fuTels = (p) => [p.tel, p.tel2].filter((t) => fuTel(t));
// « D. » : nom réduit à son initiale
const fuInitiale = (p) => /^\p{L}\.?$/u.test(String((p && p.nom) || '').trim());
// Distance entre deux mots, au plus max (max + 1 au-delà)
function fuEcart(a, b, max) {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let l = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const n = [i]; for (let j = 1; j <= b.length; j++) n[j] = Math.min(l[j] + 1, n[j - 1] + 1, l[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); l = n; }
  return l[b.length];
}
function fuProche(a, b) {
  const x = domCle(a), y = domCle(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const mx = x.split(' '), my = y.split(' '), court = Math.min(x.length, y.length);
  if (mx.every((m) => my.includes(m)) || my.every((m) => mx.includes(m))) return true; // nom d'usage, prénom composé
  return court >= 4 && fuEcart(x, y, court >= 8 ? 2 : 1) <= (court >= 8 ? 2 : 1);
}

// ---------------- Même patient ? (imports) ----------------
function fuIndexNoms(l) { const m = new Map(); for (const p of l) { const k = fuCle(p); if (!m.has(k)) m.set(k, []); m.get(k).push(p); } return m; }
// Fiche déjà connue sous ce nom, sauf date de naissance différente ; null si aucune, ou si plusieurs homonymes restent possibles
function fuTrouver(p, index) {
  const l = (index.get(fuCle(p)) || []).filter((x) => !p.naissance || !x.naissance || x.naissance === p.naissance), tels = fuTels(p).map(fuTel), mail = fuMail(p.email);
  return (p.naissance && l.find((x) => x.naissance === p.naissance)) || l.find((x) => fuTels(x).some((t) => tels.includes(fuTel(t)))) || (mail && l.find((x) => fuMail(x.email) === mail)) || (l.length === 1 ? l[0] : null);
}
const fuNoter = (p, texte) => { p.note = [p.note, texte].filter(Boolean).join('\n'); };
// Complète la fiche f avec les informations de p ; ce qui diffère va dans la note. Rend true si f a changé
function fuCompleter(f, p, origine) {
  let ch = false; const autres = [];
  const connus = () => fuTels(f).map(fuTel), dit = (x) => norm(f.note || '').includes(norm(x));
  for (const t of fuTels(p)) {
    if (connus().includes(fuTel(t))) continue;
    if (!f.tel) { f.tel = t; ch = true; } else if (!f.tel2) { f.tel2 = t; ch = true; } else if (!dit(t)) autres.push('téléphone ' + t);
  }
  for (const [k, lib] of [['email', 'e-mail'], ['adresse', 'adresse']]) {
    if (!p[k]) continue;
    if (!f[k]) { f[k] = p[k]; ch = true; } else if (norm(f[k]) !== norm(p[k]) && !dit(p[k])) autres.push(`${lib} ${p[k]}`);
  }
  for (const k of ['civilite', 'naissance', 'kineId']) if (!f[k] && p[k]) { f[k] = p[k]; ch = true; }
  if (p.note && !dit(p.note)) { fuNoter(f, p.note); ch = true; }
  if (autres.length) { fuNoter(f, `${origine} : ${autres.join(' ; ')}`); ch = true; }
  return ch;
}

// ---------------- Recherche des doublons ----------------
const fuDistincts = (a, b) => (a.distincts || []).includes(b.id) || (b.distincts || []).includes(a.id);
// { force: 3 (sûr) | 2 (probable) | 1 (à vérifier), raisons } ou null
function fuComparer(a, b) {
  const nom = fuCle(a) === fuCle(b), diff = a.naissance && b.naissance && a.naissance !== b.naissance, naiss = !!a.naissance && a.naissance === b.naissance;
  const tb = fuTels(b).map(fuTel), tel = fuTels(a).some((t) => tb.includes(fuTel(t))), mail = !!fuMail(a.email) && fuMail(a.email) === fuMail(b.email), lien = tel || naiss || mail;
  const r = [nom ? 'même nom' : '', naiss ? 'même naissance' : '', tel ? 'même téléphone' : '', mail ? 'même e-mail' : '', diff ? 'naissances différentes' : ''];
  const dire = (force) => ({ force, raisons: r.filter(Boolean) });
  if (nom) return dire(diff ? 1 : lien ? 3 : 2);
  if (!fuProche(a.prenom, b.prenom)) return null;
  if (fuProche(a.nom, b.nom)) { r[0] = 'noms proches'; return lien ? dire(diff ? 1 : 2) : diff || domCle(a.prenom) !== domCle(b.prenom) ? null : dire(1); }
  if (naiss && domCle(a.prenom) === domCle(b.prenom)) { r[0] = 'même prénom'; return dire(tel || mail ? 2 : 1); }
  return null;
}
// [{ a, b, force, raisons }], par ordre alphabétique du nom ; dans une paire aussi
function fuDoublons() {
  if (AGX.doublons) return AGX.doublons;
  const l = AG.patients.filter((p) => p.nom && !fuInitiale(p)), groupes = new Map(), vus = new Set(), out = [];
  const ranger = (k, p) => { if (!groupes.has(k)) groupes.set(k, []); groupes.get(k).push(p); };
  for (const p of l) {
    ranger('c' + fuCle(p), p);
    for (const t of new Set(fuTels(p).map(fuTel))) ranger('t' + t, p);
    if (fuMail(p.email)) ranger('m' + fuMail(p.email), p);
    if (p.naissance) ranger('n' + p.naissance, p);
    // Même prénom : seulement les noms à une lettre près (une lettre retirée donne le même mot) ou qui ont un mot en commun
    if (p.prenom) { const n = domCle(p.nom), v = new Set([n, ...n.split(' ').filter((x) => x.length > 2)]); if (n.length >= 4) for (let i = 0; i < n.length; i++) v.add(n.slice(0, i) + n.slice(i + 1)); for (const x of v) ranger('p' + domCle(p.prenom) + '|' + x, p); }
  }
  for (const g of groupes.values()) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) {
    const [a, b] = [g[i], g[j]], k = a.id < b.id ? a.id + '|' + b.id : b.id + '|' + a.id;
    if (a === b || vus.has(k)) continue;
    vus.add(k);
    const c = fuDistincts(a, b) ? null : fuComparer(a, b);
    if (c) out.push({ ...(agParNom(a, b) <= 0 ? { a, b } : { a: b, b: a }), ...c });
  }
  return (AGX.doublons = out.sort((x, y) => agParNom(x.a, y.a) || agParNom(x.b, y.b) || y.force - x.force));
}

// ---------------- Ce que devient la fiche ----------------
// Dernier succès : { numéro ou adresse → instant }
function fuSucces(p) {
  const tel = new Map(), mail = new Map(), dire = (m, k, le) => { if (k && le && (m.get(k) || '') < le) m.set(k, le); };
  for (const e of AG.envois) if (e.patientId === p.id) { if (e.type === 'sms' && e.rappelSmsEtat === 'recu') dire(tel, fuTel(e.tel), e.rappelSms || e.le); if (e.type === 'mail' && e.rappelMail && !e.erreur) dire(mail, fuMail(e.email), e.rappelMail); }
  for (const r of agRdvPatient(p.id)) { if (r.rappelSms && r.rappelSmsEtat === 'recu') dire(tel, fuTel(r.rappelSmsTel || rpMobile(p)), r.rappelSms); if (r.rappelMail) dire(mail, fuMail(r.rappelMailA || p.email), r.rappelMail); }
  return { tel, mail };
}
const FU_CHAMPS = [['nom', 'Nom'], ['prenom', 'Prénom'], ['civilite', 'Civilité'], ['naissance', 'Date de naissance'], ['tel', 'Téléphone'], ['tel2', 'Autre téléphone'], ['email', 'E-mail'], ['adresse', 'Adresse'], ['kineId', 'Kiné habituel'], ['traitement', 'Traitement en cours']];
const fuTraitement = (t) => (t ? `${t.nb ? t.nb + ' séances' : 'jusqu’au ' + D.fr(t.fin)}${t.debut ? ' à partir du ' + D.fr(t.debut) : ''}` : '');
const fuDire = (k, x) => (!x ? '' : k === 'naissance' ? D.fr(x) : k === 'kineId' ? agNomPrat(x) : k === 'traitement' ? fuTraitement(x) : k === 'tel' || k === 'tel2' ? agTel(x) : String(x));
// Fiche gardée : jamais « Jean D. », sinon celle qui a le plus de rendez-vous, puis la plus ancienne
function fuOrdre(a, b) {
  const n = (p) => agRdvPatient(p.id).length, mieux = fuInitiale(a) !== fuInitiale(b) ? !fuInitiale(a) : n(a) !== n(b) ? n(a) > n(b) : (a.creeLe || '') <= (b.creeLe || '');
  return mieux ? [a, b] : [b, a];
}
// { garde, retire, options: { champ: [valeurs différentes] }, choix: { champ: indice, -1 = rien }, succes: { valeur → instant } }
function fuPreparer(x, y) {
  const [g, s] = fuOrdre(x, y), recent = (g.maj || '') >= (s.maj || '') ? [g, s] : [s, g], sg = fuSucces(g), ss = fuSucces(s), options = {}, choix = {}, succes = new Map();
  for (const m of [sg.tel, ss.tel, sg.mail, ss.mail]) for (const [k, le] of m) if ((succes.get(k) || '') < le) succes.set(k, le);
  const uniques = (l, cle) => { const vus = new Set(); return l.filter((v) => { const k = v && cle(v); if (!k || vus.has(k)) return false; vus.add(k); return true; }); };
  const parSucces = (l, cle) => l.map((v, i) => [v, i]).sort((a, b) => (succes.get(cle(b[0])) || '').localeCompare(succes.get(cle(a[0])) || '') || a[1] - b[1]).map((v) => v[0]);
  const initG = fuInitiale(g), noms = initG === fuInitiale(s) ? [g.nom, s.nom] : [initG ? s.nom : g.nom];
  options.nom = uniques(noms, norm); options.prenom = uniques([g.prenom, s.prenom], norm);
  for (const k of ['civilite', 'naissance', 'kineId']) options[k] = uniques([g[k], s[k]], norm);
  options.adresse = uniques(recent.map((p) => p.adresse), (v) => domCle(v));
  options.traitement = uniques([g.traitement, s.traitement].filter(Boolean).sort((a, b) => (b.debut || '').localeCompare(a.debut || '')), (t) => [t.debut, t.nb, t.fin].join('|'));
  const portable = (t) => !!rpMobileNum(t);
  options.tel = parSucces(uniques([...recent.map((p) => p.tel), ...recent.map((p) => p.tel2)], fuTel).sort((a, b) => portable(b) - portable(a)), fuTel);
  options.tel2 = options.tel;
  options.email = parSucces(uniques(recent.map((p) => p.email), fuMail), fuMail);
  for (const [k] of FU_CHAMPS) choix[k] = options[k].length ? 0 : -1;
  choix.tel2 = options.tel.length > 1 ? 1 : -1;
  return { garde: g, retire: s, options, choix, succes };
}
// Valeurs qui ne restent dans aucun champ : ['téléphone 06…', …]
function fuEcartes(x) {
  const out = [];
  for (const [k, lib] of FU_CHAMPS) {
    if (k === 'tel2') continue;
    const pris = k === 'tel' ? [x.choix.tel, x.choix.tel2] : [x.choix[k]];
    x.options[k].forEach((v, i) => { if (!pris.includes(i)) out.push(`${lib.toLowerCase()} ${fuDire(k, v)}`); });
  }
  return out;
}
// Même rendez-vous sur les deux fiches (même kiné, même jour, même heure) : un seul reste, avec les informations des deux
function fuUnirRdv(pid, now) {
  const vus = new Map();
  for (const r of agRdvPatient(pid)) {
    if (r.type === 'perso') continue;
    const k = [r.date, r.heure, r.praticienId].join('|'), a = vus.get(k);
    if (!a) { vus.set(k, r); continue; }
    if (agActif(a) !== agActif(r) || (a.statut && r.statut && a.statut !== r.statut) || (a.ical && r.ical)) continue;
    const [g, s] = a.ical || (r.statut && !a.statut) ? [r, a] : [a, r];
    for (const [c, v] of Object.entries(s)) { if (c !== 'id' && (g[c] === undefined || g[c] === '' || g[c] === null || (Array.isArray(g[c]) && !g[c].length))) g[c] = v; }
    for (const c of ['motif', 'note']) if (s[c] && !norm(g[c]).includes(norm(s[c]))) g.note = [g.note, s[c]].filter(Boolean).join(' ; ');
    g.maj = now;
    AG.supprimes[s.id] = now;
    vus.set(k, g);
  }
  AG.rdv = AG.rdv.filter((r) => !AG.supprimes[r.id] || AG.supprimes[r.id] < (r.maj || '') || r.patientId !== pid);
}
async function fuFusionner(x) {
  const g = agPatient(x.garde.id), s = agPatient(x.retire.id), now = agNow();
  if (!g || !s || g === s) { toast('Une des deux fiches n’existe plus.', 'err'); return null; }
  const deux = new Set([g.id, s.id]), copie = (l, f) => JSON.stringify(l.filter(f)), siens = (r) => deux.has(r.patientId);
  const av = { patients: copie(AG.patients, (p) => deux.has(p.id)), rdv: copie(AG.rdv, siens), envois: copie(AG.envois, siens), chroniques: copie(AG.chroniques, siens), notes: copie(AG.notes, siens), doms: S.data.domiciles.filter((d) => d.patientId === s.id).map((d) => d.id) };
  const ecartes = fuEcartes(x), nomS = agNomPatient(s), { fusions: _f, ...fiche } = JSON.parse(JSON.stringify(s));
  for (const [k] of FU_CHAMPS) { const v = x.options[k][x.choix[k]]; if (k !== 'traitement') g[k] = v || ''; else if (v) g[k] = v; else delete g[k]; }
  if (s.note && !norm(g.note || '').includes(norm(s.note))) fuNoter(g, s.note);
  if (ecartes.length) fuNoter(g, `Fusion du ${D.fr(D.today())} avec ${nomS}, informations écartées : ${ecartes.join(' ; ')}`);
  g.sansRappel = !!(g.sansRappel || s.sansRappel);
  g.chronique = !!(g.chronique || s.chronique);
  const unir = (k) => { const l = [...new Set([...(g[k] || []), ...(s[k] || [])])].filter((i) => !deux.has(i)); if (l.length) g[k] = l; else delete g[k]; };
  if (s.aTrier) s.icals = hoCles(s);
  if (g.aTrier) { g.icals = hoCles(g); delete g.aTrier; }
  unir('icals'); unir('distincts');
  if (!fuInitiale(g)) delete g.ical;
  for (const [k, v] of Object.entries(s)) if (g[k] === undefined && !['id', 'fusions', 'ical', 'aTrier', 'icalOk'].includes(k)) g[k] = v;
  if ((s.creeLe || '') < (g.creeLe || '')) g.creeLe = s.creeLe;
  g.fusions = [...(g.fusions || []), ...(s.fusions || []), { id: s.id, le: now, par: agMoiNom(), fiche }];
  g.maj = now;
  for (const l of [AG.rdv, AG.envois, AG.chroniques, AG.notes]) for (const r of l) if (r.patientId === s.id) { r.patientId = g.id; r.maj = now; }
  AG.patients = AG.patients.filter((p) => p !== s); AG.supprimes[s.id] = now;
  agIndex();
  fuUnirRdv(g.id, now);
  if (hoSuivie(g)) { agIndex(); hoVerifie(g); }
  for (const d of S.data.domiciles) if (d.patientId === s.id) d.patientId = g.id;
  await agEnregistrer();
  if (av.doms.length) await persist();
  rpCompteurs();
  toast(`${nomS} : fiches fusionnées.`, 'ok', [['Annuler', () => fuDefaire(av, g.id, s.id)]], 15000);
  return g;
}
// « Annuler » : les deux fiches et ce qui leur appartenait redeviennent comme avant
async function fuDefaire(av, idG, idS, texte = 'Annulé : les deux fiches sont de nouveau séparées.') {
  const now = agNow();
  for (const c of ['patients', 'rdv', 'envois', 'chroniques', 'notes']) {
    const l = JSON.parse(av[c] || '[]'), ids = new Set(l.map((x) => x.id));
    for (const x of l) { x.maj = now; delete AG.supprimes[x.id]; }
    AG[c] = [...AG[c].filter((x) => !ids.has(x.id)), ...l];
  }
  for (const d of S.data.domiciles) if (av.doms.includes(d.id) && d.patientId === idG) d.patientId = idS;
  await agEnregistrer();
  if (av.doms.length) await persist();
  rpCompteurs();
  if (S.view === 'agenda') render();
  fenVerifier();
  toast(texte, 'ok');
}

// ---------------- Fenêtre : comparer puis fusionner ----------------
function fuOuvrir(a, b, apres) {
  const x = fuPreparer(a, b), nb = (p) => agRdvPatient(p.id).length, cal = [a, b].find((p) => fuInitiale(p) && hoSuivie(p)) || [a, b].find(hoSuivie);
  const quand = (k, v) => { const le = (k === 'tel' || k === 'tel2' || k === 'email') && x.succes.get(k === 'email' ? fuMail(v) : fuTel(v)); return le ? ` (${k === 'email' ? 'envoyé' : 'SMS reçu'} le ${D.fr(agLocal(le).slice(0, 10))})` : ''; };
  const m = modal({
    title: 'Fusionner deux fiches', wide: true, saisie: true,
    body: `<div class="fu-qui">${[x.garde, x.retire].map((p, i) => `<div><span class="muted small">${i ? 'Fiche retirée' : 'Fiche gardée'}</span><b>${esc(agNomPatient(p))}</b><span class="small">${nb(p)} rendez-vous</span></div>`).join(ico('transfert', 20))}</div>
      <table class="list fu-table"><tbody>${FU_CHAMPS.map(([k, lib]) => { const o = x.options[k], libre = k === 'tel2' ? o.length > 1 : o.length > 1;
        return o.length && (k !== 'tel2' || o.length > 1) ? `<tr data-fuk="${k}"><th>${lib}</th><td>${libre ? `<select data-fuc="${k}" aria-label="${lib}">${o.map((v, i) => `<option value="${i}" ${i === x.choix[k] ? 'selected' : ''}>${esc(fuDire(k, v) + quand(k, v))}</option>`).join('')}${k === 'tel2' ? '<option value="-1">—</option>' : ''}</select>` : esc(fuDire(k, o[0]) + quand(k, o[0]))}</td></tr>` : ''; }).join('')}</tbody></table>
      <div class="notice info" id="fuNote" aria-live="polite"></div>
      <details class="fu-rdv"><summary>Rendez-vous des deux fiches (${nb(a) + nb(b)})</summary><div>${[a, b].flatMap((p) => agRdvPatient(p.id).map((r) => [r, p])).sort((x, y) => (x[0].date + x[0].heure).localeCompare(y[0].date + y[0].heure)).map(([r, p]) => `<div><span>${esc(capitaliser(D.dayShort(r.date)))} ${esc(r.heure)}</span><span>${esc(agNomPrat(r.praticienId))}</span><span>${esc(agNomPatient(p))}</span></div>`).join('')}</div></details>`,
    footer: (cal ? '<button class="btn" data-repartir title="Ce nom peut être celui de plusieurs patients">Plusieurs patients : répartir…</button>' : '') + '<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Fusionner</button>',
  });
  const el = m.el;
  const maj = () => { const e = fuEcartes(x), n = $('#fuNote', el); n.hidden = !e.length; n.innerHTML = `<b>Noté dans la fiche :</b> ${esc(e.join(' ; '))}`; };
  $$('[data-fuc]', el).forEach((c) => c.onchange = () => {
    const k = c.dataset.fuc, autre = k === 'tel' ? 'tel2' : k === 'tel2' ? 'tel' : '', avant = x.choix[k];
    x.choix[k] = Number(c.value);
    // Même numéro dans les deux champs : ils s'échangent
    if (autre && x.choix[k] === x.choix[autre] && x.choix[k] >= 0) { x.choix[autre] = avant >= 0 || autre === 'tel2' ? avant : x.options.tel.findIndex((_, i) => i !== x.choix[k]); $(`[data-fuc="${autre}"]`, el).value = String(x.choix[autre]); }
    maj();
  });
  maj();
  if (cal) $('[data-repartir]', el).onclick = () => { m.close(); hoRepartir(cal, [a, b].filter((p) => p !== cal), () => { if (apres) apres(null); }); };
  $('[data-c]', el).onclick = () => m.close();
  $('[data-ok]', el).onclick = async () => { $('[data-ok]', el).disabled = true; const g = await fuFusionner(x); m.close(); if (S.view === 'agenda') render(); if (apres) apres(g); };
}

// ---------------- Fenêtre « Doublons de patients » ----------------
// Fiches possibles pour « Jean D. » : même prénom, même initiale ; d'abord celle qui a un rendez-vous au même moment, puis le même kiné
function fuCandidats(p) {
  const pre = domCle(p.prenom), ini = norm(p.nom).charAt(0), siens = agRdvPatient(p.id), quand = new Set(siens.map((r) => r.date + r.heure)), kines = new Set(siens.map((r) => r.praticienId));
  const note = (y) => { const l = agRdvPatient(y.id); return (l.some((r) => quand.has(r.date + r.heure)) ? 4 : 0) + (kines.has(y.kineId) || l.some((r) => kines.has(r.praticienId)) ? 2 : 0) + (agAVenir(y.id) ? 1 : 0); };
  return AG.patients.filter((y) => y !== p && !fuInitiale(y) && domCle(y.prenom) === pre && norm(y.nom).startsWith(ini) && !fuDistincts(p, y)).map((y) => [note(y), y]).sort((a, b) => b[0] - a[0] || agParNom(a[1], b[1])).map((y) => y[1]);
}
function ouvrirDoublons(onglet = '', premier = null) {
  if (!onglet) onglet = !fuDoublons().length && hoSuspects().length ? 'homonymes' : 'doublons';
  const deux = [premier ? premier.id : '', ''], aRapprocher = () => AG.patients.filter(fuInitiale).sort(agParNom);
  let courant = onglet;
  const m = modal({
    title: 'Doublons de patients', wide: 'xl', lieu: (o) => ouvrirDoublons(o || courant),
    body: agMenuHTML([['doublons', 'Doublons', 'people', fuDoublons().length], ['homonymes', 'Homonymes possibles', 'patient', hoSuspects().length], ['choisir', 'Choisir deux fiches', 'transfert'], ['ical', 'Calendrier partagé', 'calendar']],
      '<section data-rg-cat="doublons"><div id="fuListe"></div></section><section data-rg-cat="homonymes"><h4 class="ag-rg-t">Un nom, peut-être plusieurs patients</h4><div id="hoListe"></div></section><section data-rg-cat="choisir"><h4 class="ag-rg-t">Choisir deux fiches</h4><div class="fu-deux" id="fuDeux"></div></section><section data-rg-cat="ical"><h4 class="ag-rg-t">Rapprocher les patients du calendrier</h4><div id="fuIcal"></div></section>', 'Doublons'),
  });
  const el = m.el;
  const fiche = (p) => { const n = agRdvPatient(p.id).length; return `<div class="fu-p">${agNomLien(p)}<span class="small">${[p.naissance ? D.fr(p.naissance) : '', ...fuTels(p).map(agTel), p.email].filter(Boolean).map(esc).join(' · ') || '<span class="muted">aucune coordonnée</span>'}</span><span class="muted small">${n} rendez-vous${p.kineId ? ' · ' + esc(agNomPrat(p.kineId)) : ''}</span></div>`; };
  const suite = () => { if (!el.isConnected) return; dessiner(courant); $('[data-rgnb="doublons"]', el).textContent = fuDoublons().length || ''; $('[data-rgnb="homonymes"]', el).textContent = hoSuspects().length || ''; };
  const dessiner = (id) => {
    if (id === 'doublons') {
      const l = fuDoublons(), vus = l.slice(0, 300);
      $('#fuListe', el).innerHTML = l.length ? vus.map((d, i) => `<div class="fu-l">${fiche(d.a)}${fiche(d.b)}<div class="fu-r"><span class="fu-tag f${d.force}">${['', 'À vérifier', 'Probable', 'Presque sûr'][d.force]}</span><span class="muted small">${esc(d.raisons.join(', '))}</span></div><div class="fu-b"><button type="button" class="btn sm primary" data-fuo="${i}">Fusionner…</button><button type="button" class="btn sm" data-fun="${i}">Pas un doublon</button></div></div>`).join('') + (l.length > 300 ? `<p class="muted small">${l.length - 300} autres ensuite.</p>` : '') : '<div class="empty-state">Aucun doublon trouvé.</div>';
      $$('[data-fuo]', el).forEach((b) => b.onclick = () => { const d = vus[Number(b.dataset.fuo)]; fuOuvrir(d.a, d.b, suite); });
      $$('[data-fun]', el).forEach((b) => b.onclick = async () => { const d = vus[Number(b.dataset.fun)], p = agPatient(d.a.id); p.distincts = [...(p.distincts || []), d.b.id]; p.maj = agNow(); await agEnregistrer(); suite(); });
    } else if (id === 'homonymes') {
      const l = hoSuspects();
      $('#hoListe', el).innerHTML = l.length ? l.map((x, i) => `<div class="fu-l">${fiche(x.p)}<div class="fu-r">${x.raisons.map((t) => `<span class="small">⚠ ${esc(capitaliser(t))}</span>`).join('')}</div><div class="fu-b"><button type="button" class="btn sm primary" data-hoo="${i}">Répartir…</button><button type="button" class="btn sm" data-hom="${i}">Même patient</button></div></div>`).join('') : '<div class="empty-state">Aucun homonyme à vérifier.</div>';
      $$('[data-hoo]', el).forEach((b) => b.onclick = () => hoRepartir(l[Number(b.dataset.hoo)].p, [], suite));
      $$('[data-hom]', el).forEach((b) => b.onclick = async () => { await hoMemePatient(agPatient(l[Number(b.dataset.hom)].p.id)); suite(); });
    } else if (id === 'choisir') {
      const box = $('#fuDeux', el), ps = deux.map(agPatient);
      box.innerHTML = ps.map((p, i) => (p ? `<div class="fu-choix">${fiche(p)}<button type="button" class="btn sm" data-fux="${i}">Changer</button></div>` : `<div class="ag-cherche"><input type="search" data-fuq="${i}" placeholder="Fiche ${i + 1} : nom, prénom ou téléphone" autocomplete="off"><div class="ag-resultats" data-fures="${i}" hidden></div></div>`)).join('') + `<button type="button" class="btn primary" data-fug ${ps[0] && ps[1] && ps[0] !== ps[1] ? '' : 'disabled'}>Fusionner…</button>`;
      $$('[data-fux]', box).forEach((b) => b.onclick = () => { deux[Number(b.dataset.fux)] = ''; dessiner('choisir'); });
      $$('[data-fuq]', box).forEach((q) => bindRecherchePatient(q, $(`[data-fures="${q.dataset.fuq}"]`, box), (p) => { deux[Number(q.dataset.fuq)] = p.id; dessiner('choisir'); }));
      $('[data-fug]', box).onclick = () => fuOuvrir(ps[0], ps[1], (g) => { deux[0] = g ? g.id : ''; deux[1] = ''; suite(); });
      const libre = $('[data-fuq]', box); if (libre) libre.focus();
    } else {
      const l = aRapprocher();
      $('#fuIcal', el).innerHTML = l.length ? l.map((p, i) => { const c = fuCandidats(p); return `<div class="fu-l">${fiche(p)}<div>${c.length ? `<select data-fus="${i}" aria-label="Fiche de ${esc(agNomPatient(p))}">${c.length > 1 ? `<option value="">${c.length} fiches possibles, à choisir</option>` : ''}${c.map((y) => `<option value="${esc(y.id)}">${esc(agNomPatient(y))}${y.naissance ? ', ' + esc(D.fr(y.naissance)) : ''}</option>`).join('')}</select>` : '<span class="muted small">aucune fiche possible</span>'}</div><div class="fu-b">${c.length ? `<button type="button" class="btn sm primary" data-fur="${i}">Rapprocher…</button>` : ''}</div></div>`; }).join('') : '<div class="empty-state">Aucun patient de calendrier à rapprocher.</div>';
      $$('[data-fur]', el).forEach((b) => b.onclick = () => { const p = l[Number(b.dataset.fur)], y = agPatient($(`[data-fus="${b.dataset.fur}"]`, el).value); if (!y) return toast('Plusieurs patients portent ce prénom et cette initiale : choisissez la fiche.', 'warn'); if (hoSuspect(p)) hoRepartir(p, [y], suite); else fuOuvrir(y, p, suite); });
    }
  };
  agMenuLier(el, onglet, (id) => { courant = id; dessiner(id); });
}
// Pastille du bouton « Doublons » de la liste des patients : calculée après l'affichage
function fuPastille(b) { setTimeout(() => { if (!b.isConnected) return; const n = fuDoublons().length + hoSuspects().length; b.innerHTML = `${ico('people', 16)} Doublons${n ? ` <span class="nav-nb">${n}</span>` : ''}`; }, 0); }
