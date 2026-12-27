// Les Baux Kinés — homonymes du calendrier partagé : « Alice M. » peut être Alice Modèle ou Alice Martinet
// • Rien n'est séparé tout seul : la fiche est signalée (plusieurs kinés, ou deux rendez-vous le même jour), puis ses rendez-vous
//   sont répartis à la main entre autant de patients que nécessaire (fiches existantes ou nouvelles).
// • patient.icalOk = { kines, niveau } : ce qui a déjà été vérifié ; un nouveau kiné la fait signaler de nouveau.
// • Plusieurs fiches pour le même nom : un nouveau rendez-vous va à la seule qui voit déjà ce kiné, sinon sur une fiche à part
//   (patient.aTrier = nom du calendrier), signalée. Rien n'est deviné au-delà.
'use strict';

const HO_COULEURS = ['#2b7de0', '#c2570c', '#2f8f4e', '#a13fb0', '#b3200f', '#0f7f8c', '#8a6d00', '#5b5bd6'];
const hoCles = (p) => [...new Set([...(p.icals || []), ...(p.aTrier ? [p.aTrier] : [])])];
const hoInitial = (cle) => / \p{L}$/u.test(cle); // « alice m »
const hoSuivie = (p) => hoCles(p).some(hoInitial);
const hoChevauche = (a, b) => agMin(a.heure) < agMin(b.heure) + (Number(b.duree) || 5) && agMin(b.heure) < agMin(a.heure) + (Number(a.duree) || 5);
// Rendez-vous de la liste qui se gênent : Map(rdv → 1 : même jour et même kiné, 2 : même heure)
function hoGenes(l) {
  const out = new Map(), jours = new Map(), mettre = (r, n) => out.set(r, Math.max(n, out.get(r) || 0));
  for (const r of l) { if (!agActif(r)) continue; if (!jours.has(r.date)) jours.set(r.date, []); jours.get(r.date).push(r); }
  for (const j of jours.values()) for (let i = 0; i < j.length; i++) for (let k = i + 1; k < j.length; k++) {
    const n = hoChevauche(j[i], j[k]) ? 2 : j[i].praticienId === j[k].praticienId ? 1 : 0;
    if (n) { mettre(j[i], n); mettre(j[k], n); }
  }
  return out;
}
// { kines, niveau, raisons } ; raisons vide : rien à signaler
function hoEtat(p) {
  const l = agRdvPatient(p.id).filter((r) => r.ical && r.type !== 'perso' && agActif(r)), kines = [...new Set(l.map((r) => r.praticienId))], niveau = Math.max(0, ...hoGenes(l).values()), ok = p.icalOk || {}, raisons = [];
  if (p.aTrier && l.length) raisons.push('patient à préciser');
  if (kines.length > 1 && kines.some((k) => !(ok.kines || []).includes(k))) raisons.push(`${kines.length} kinés : ${kines.map(agNomPrat).join(', ')}`);
  if (niveau > (ok.niveau || 0)) raisons.push(niveau === 2 ? 'deux rendez-vous à la même heure' : 'deux rendez-vous le même jour');
  return { kines, niveau, raisons };
}
const hoVerifie = (p) => { const e = hoEtat(p); p.icalOk = { kines: e.kines, niveau: e.niveau }; };
// [{ p, raisons, niveau }], les plus douteux d'abord
function hoSuspects() {
  if (AGX.homonymes) return AGX.homonymes;
  return (AGX.homonymes = AG.patients.filter(hoSuivie).map((p) => ({ p, ...hoEtat(p) })).filter((x) => x.raisons.length).sort((a, b) => b.niveau - a.niveau || b.kines.length - a.kines.length || agParNom(a.p, b.p)));
}
const hoSuspect = (p) => hoSuspects().find((x) => x.p === p) || null;
// Fiche d'un nouveau rendez-vous du calendrier ; null : nom encore inconnu
function hoFiche(cle, q, kine, now) {
  const l = AG.patients.filter((x) => !x.aTrier && (x.icals || []).includes(cle));
  if (l.length < 2) return l[0] || null;
  const voit = l.filter((p) => agRdvPatient(p.id).some((r) => agActif(r) && r.praticienId === kine)), siens = voit.length ? voit : l.filter((p) => p.kineId === kine);
  if (siens.length === 1) return siens[0];
  const id = 'pi' + icHash(cle + '|a trier'), deja = agPatient(id);
  if (deja && deja.aTrier) return deja;
  const n = { id, civilite: '', nom: q.nom, prenom: q.prenom, naissance: '', tel: '', tel2: '', email: '', adresse: '', kineId: '', note: '', ical: true, aTrier: cle, creeLe: now, maj: now, importe: 'calendrier partagé' };
  delete AG.supprimes[id];
  AG.patients.push(n); AGX.pat.set(id, n);
  return n;
}
async function hoMemePatient(p) { hoVerifie(p); if (p.aTrier) { p.icals = hoCles(p); delete p.aTrier; } p.maj = agNow(); await agEnregistrer(); }

// ---------------- Répartir les rendez-vous entre plusieurs patients ----------------
const hoVide = (p) => fuInitiale(p) && !agRdvPatient(p.id).length && !['tel', 'tel2', 'email', 'adresse', 'naissance', 'note', 'traitement', 'chronique', 'sansRappel'].some((k) => p[k]) && !(p.fusions || []).length
  && !AG.envois.some((e) => e.patientId === p.id) && !AG.chroniques.some((c) => c.patientId === p.id) && !domDuPatient(p.id).length;
function hoRepartir(p0, autres = [], apres = null) {
  const cles = hoCles(p0), freres = AG.patients.filter((x) => x !== p0 && hoCles(x).some((c) => cles.includes(c)));
  const cibles = [...new Set([p0.id, ...freres.map((x) => x.id), ...autres.map((x) => x.id)])];
  // Séances chroniques : elles suivent leur créneau. D'une fiche complète, seulement les rendez-vous du calendrier
  const rdv = [p0, ...freres].flatMap((x) => agRdvPatient(x.id).filter((r) => r.type !== 'perso' && !r.chroniqueId && (r.ical || fuInitiale(x)))).sort((a, b) => (a.date + a.heure).localeCompare(b.date + b.heure));
  const choix = new Map(rdv.map((r) => [r.id, agPatient(r.patientId).id]));
  const m = modal({
    title: `Répartir les rendez-vous de ${agNomPatient(p0)}`, wide: 'xl', saisie: true,
    body: `<div id="hoPat"></div><div class="ho-outils"><button type="button" class="btn sm" data-honeuf>${ico('patient', 15)} Nouveau patient</button><div class="ag-cherche"><input type="search" id="hoQ" placeholder="Ajouter une fiche existante" autocomplete="off"><div class="ag-resultats" id="hoRes" hidden></div></div><span id="hoIdees"></span><span style="flex:1"></span><button type="button" class="btn sm" data-hokine>Répartir par kiné</button></div><div id="hoRdv" class="ho-rdv"></div>`,
    footer: '<span id="hoBilan" class="muted small" aria-live="polite"></span><span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Enregistrer</button>',
  });
  const el = m.el, sale = () => { m.fen.sale = true; };
  const couleur = (id) => HO_COULEURS[cibles.indexOf(id) % HO_COULEURS.length], siens = (id) => rdv.filter((r) => choix.get(r.id) === id);
  const nom = (p) => agNomPatient(p) + (p.naissance ? ', ' + D.fr(p.naissance) : '');
  const ajouter = (f) => { if (!f || !el.isConnected) return; if (!cibles.includes(f.id)) cibles.push(f.id); sale(); dessiner(); };
  const options = (sel) => cibles.map(agPatient).filter(Boolean).map((p) => `<option value="${esc(p.id)}" ${p.id === sel ? 'selected' : ''}>${esc(nom(p))}</option>`).join('');
  const dessiner = () => {
    const y0 = $('#hoRdv', el).scrollTop, kines = [...new Set(rdv.map((r) => r.praticienId))];
    $('#hoPat', el).innerHTML = `<div class="ho-pats">${cibles.map(agPatient).filter(Boolean).map((p) => { const n = siens(p.id).length; return `<div class="ho-pat" style="--h:${couleur(p.id)}"><b>${esc(agNomPatient(p))}</b><span class="small">${[p.naissance ? D.fr(p.naissance) : '', ...fuTels(p).map(agTel), p.email].filter(Boolean).map(esc).join(' · ') || '<span class="muted">aucune coordonnée</span>'}</span><span class="small muted">${n} rendez-vous${p.kineId ? ' · ' + esc(agNomPrat(p.kineId)) : ''}</span><span class="ho-pb"><button type="button" class="btn sm" data-hofiche="${esc(p.id)}">${fuInitiale(p) ? 'Compléter la fiche' : 'Modifier la fiche'}</button>${!n && p !== p0 && !freres.includes(p) ? `<button type="button" class="icon-btn" data-hoot="${esc(p.id)}" title="Retirer de la répartition" aria-label="Retirer de la répartition">×</button>` : ''}</span></div>`; }).join('')}</div>`;
    const idees = [...new Set([p0, ...freres].filter(fuInitiale).flatMap(fuCandidats))].filter((x) => !cibles.includes(x.id)).slice(0, 6);
    $('#hoIdees', el).innerHTML = idees.map((x) => `<button type="button" class="chip" data-hoidee="${esc(x.id)}">+ ${esc(nom(x))}</button>`).join('');
    $('#hoRdv', el).innerHTML = kines.map((k) => {
      const l = rdv.filter((r) => r.praticienId === k), un = new Set(l.map((r) => choix.get(r.id)));
      return `<div class="ho-k"><b>${esc(agNomPrat(k))}</b><span class="muted small">${l.length} rendez-vous</span><select data-hok="${esc(k)}" aria-label="Tous les rendez-vous de ${esc(agNomPrat(k))}">${un.size > 1 ? '<option value="" selected>Plusieurs patients</option>' : ''}${options(un.size === 1 ? [...un][0] : '')}</select></div>` + l.map((r) => {
        const g = genes.get(r), encore = hoGenes(siens(choix.get(r.id))).get(r);
        return `<div class="ho-r ${agActif(r) ? '' : 'annule'}" style="--h:${couleur(choix.get(r.id))}"><span>${esc(capitaliser(D.dayShort(r.date)))} ${esc(r.heure)}–${esc(agFin(r))}</span><span>${g ? `<span class="fu-tag ${encore ? 'f' + (encore + 1) : ''}">${g === 2 ? 'Même heure' : 'Même jour'}</span>` : agActif(r) ? '' : '<span class="muted small">annulé</span>'}</span><select data-hor="${esc(r.id)}" aria-label="Patient">${options(choix.get(r.id))}</select></div>`; }).join('');
    }).join('') || '<div class="empty-state">Aucun rendez-vous à répartir.</div>';
    $('#hoRdv', el).scrollTop = y0;
    const reste = cibles.reduce((n, id) => n + (hoGenes(siens(id)).size ? 1 : 0), 0);
    $('#hoBilan', el).textContent = reste ? `${reste > 1 ? `${reste} patients gardent` : 'Un patient garde'} deux rendez-vous le même jour` : '';
    $('[data-hokine]', el).disabled = kines.length < 2 || cibles.length < 2;
    $$('[data-hor]', el).forEach((s) => s.onchange = () => { choix.set(s.dataset.hor, s.value); sale(); dessiner(); });
    $$('[data-hok]', el).forEach((s) => s.onchange = () => { if (!s.value) return; rdv.filter((r) => r.praticienId === s.dataset.hok).forEach((r) => choix.set(r.id, s.value)); sale(); dessiner(); });
    $$('[data-hoot]', el).forEach((b) => b.onclick = () => { cibles.splice(cibles.indexOf(b.dataset.hoot), 1); dessiner(); });
    $$('[data-hofiche]', el).forEach((b) => b.onclick = () => ouvrirPatient(agPatient(b.dataset.hofiche), { onglet: 'fiche', apres: () => { if (el.isConnected) dessiner(); } }));
    $$('[data-hoidee]', el).forEach((b) => b.onclick = () => ajouter(agPatient(b.dataset.hoidee)));
  };
  const genes = hoGenes(rdv);
  $('[data-honeuf]', el).onclick = () => { const pris = new Set(rdv.filter((r) => choix.get(r.id) !== p0.id).map((r) => r.praticienId)), libre = [...new Set(rdv.map((r) => r.praticienId))].filter((k) => !pris.has(k)); ouvrirPatient({ id: undefined, prenom: p0.prenom, kineId: libre[1] || '' }, { apres: ajouter }); };
  bindRecherchePatient($('#hoQ', el), $('#hoRes', el), (p) => { $('#hoQ', el).value = ''; $('#hoRes', el).hidden = true; ajouter(p); });
  // Chaque kiné va au patient qu'il suit déjà (kiné habituel, autres rendez-vous) ; les autres kinés, aux patients qui n'en ont pas encore
  $('[data-hokine]', el).onclick = () => {
    const ps = cibles.map(agPatient).filter(Boolean), dans = new Set(rdv.map((r) => r.id)), kines = [...new Set(rdv.map((r) => r.praticienId))], va = new Map();
    for (const k of kines) { const l = ps.filter((p) => p.kineId === k), l2 = l.length ? l : ps.filter((p) => agRdvPatient(p.id).some((r) => r.praticienId === k && !dans.has(r.id))); if (l2.length === 1) va.set(k, l2[0].id); }
    const libres = ps.filter((p) => ![...va.values()].includes(p.id));
    for (const k of kines) if (!va.has(k) && libres.length) va.set(k, libres.shift().id);
    for (const r of rdv) if (va.has(r.praticienId)) choix.set(r.id, va.get(r.praticienId));
    sale(); dessiner();
  };
  dessiner();
  $('[data-c]', el).onclick = () => fenQuitter(m.fen);
  $('[data-ok]', el).onclick = async () => { $('[data-ok]', el).disabled = true; await hoEnregistrer(p0, cibles, choix); m.close(); if (S.view === 'agenda') render(); if (apres) apres(); };
}
async function hoEnregistrer(p0, cibles, choix) {
  const now = agNow(), cles = hoCles(p0), ids = new Set([...cibles, ...AG.rdv.filter((r) => choix.has(r.id)).map((r) => r.patientId)]), titre = agNomPatient(p0);
  const copie = (l, f) => JSON.stringify(l.filter(f)), av = { patients: copie(AG.patients, (p) => ids.has(p.id)), rdv: copie(AG.rdv, (r) => ids.has(r.patientId)), envois: copie(AG.envois, (e) => ids.has(e.patientId)), chroniques: '[]', doms: [] };
  const recus = new Set();
  for (const r of AG.rdv) { const a = choix.get(r.id); if (!a || !agPatient(a)) continue; if (r.patientId !== a) { r.patientId = a; r.maj = now; } recus.add(a); }
  // Les messages d'un rendez-vous le suivent
  for (const e of AG.envois) { const l = e.rdvId ? [e.rdvId] : (e.rdvs || []).map((x) => String(x).split('|')[0]), a = new Set(l.map((i) => choix.get(i))); if (a.size === 1 && [...a][0] && e.patientId !== [...a][0]) { e.patientId = [...a][0]; e.maj = now; } }
  agIndex();
  for (const id of recus) fuUnirRdv(id, now);
  agIndex();
  const partis = [];
  for (const id of cibles) {
    const p = agPatient(id);
    if (!p) continue;
    if (recus.has(id)) {
      p.icals = [...new Set([...(p.icals || []), ...cles])]; delete p.aTrier;
      const autres = [...recus].filter((x) => x !== id); if (autres.length) p.distincts = [...new Set([...(p.distincts || []), ...autres])];
      if (!fuInitiale(p)) delete p.ical;
      hoVerifie(p);
    } else if (hoVide(p) && hoSuivie(p)) { partis.push(id); continue; } else if (hoSuivie(p)) { p.icals = (p.icals || []).filter((c) => !cles.includes(c)); if (!p.icals.length) delete p.icals; delete p.aTrier; delete p.icalOk; } else continue;
    p.maj = now;
  }
  AG.patients = AG.patients.filter((p) => !partis.includes(p.id)); partis.forEach((id) => { AG.supprimes[id] = now; });
  await agEnregistrer();
  rpCompteurs();
  toast(`${titre} : rendez-vous répartis entre ${recus.size} patient${recus.size > 1 ? 's' : ''}.`, 'ok', [['Annuler', () => fuDefaire(av, '', '', 'Annulé : la répartition est défaite.')]], 15000);
}
