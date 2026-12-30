// Les Baux Kinés — notes d'un patient : datées du jour, avec leur auteur, ajoutées et modifiées depuis le PC ou un téléphone
// • Une note : { id: 'np…', patientId, texte, par, cree, modif, modifPar, maj } dans AG.notes (déjà synchronisé entre les PC, avec les notes de journée).
// • Enregistrée aussitôt, sans attendre « Enregistrer » de la fiche.
// • Ancien texte unique de la fiche (patient.note, aussi rempli par les imports et les fusions) : affiché en tête, sans date ; modifié, il devient une note.
'use strict';

const PN_ANCIENNE = 'ancienne', PN_MAX = 4000;
const pnNotes = (pid) => AG.notes.filter((n) => n.patientId === pid).sort((a, b) => (b.cree || '9').localeCompare(a.cree || '9'));
const pnListe = (p) => (p ? [...(p.note ? [{ id: PN_ANCIENNE, texte: p.note }] : []), ...pnNotes(p.id)] : []);
const pnJour = (le) => D.fr(agLocal(le).slice(0, 10));
const pnDit = (n) => [n.cree ? [pnJour(n.cree), agQui(n.par)].filter(Boolean).join(' · ') : '', n.modif ? `modifié le ${pnJour(n.modif)}${n.modifPar && n.modifPar !== n.par ? ' · ' + agQui(n.modifPar) : ''}` : ''].filter(Boolean).join(', ');

// id vide : nouvelle note ; texte vide : note supprimée. Rend la note supprimée, pour pouvoir la remettre
async function pnEcrire(pid, id, texte, par) {
  const p = agPatient(pid), t = String(texte || '').trim().slice(0, PN_MAX), now = agNow(), vieux = id === PN_ANCIENNE;
  if (!p) throw new Error('Patient introuvable (supprimé ?).');
  const cur = vieux ? { id, texte: p.note || '' } : id ? AG.notes.find((n) => n.id === id && n.patientId === p.id) : null;
  let retiree = null;
  if (cur && cur.texte === t) return null;
  if (!t) {
    if (!cur) return null;
    retiree = { ...cur };
    if (vieux) { p.note = ''; p.maj = now; } else { AG.notes = AG.notes.filter((n) => n !== cur); AG.supprimes[cur.id] = now; }
  } else if (vieux) { p.note = ''; p.maj = now; AG.notes.push({ id: 'np' + uid(), patientId: p.id, texte: t, par: '', cree: '', modif: now, modifPar: par, maj: now }); }
  else if (cur) Object.assign(cur, { texte: t, modif: now, modifPar: par, maj: now });
  else AG.notes.push({ id: 'np' + uid(), patientId: p.id, texte: t, par, cree: now, maj: now }); // aussi quand la note a été supprimée entre-temps : rien de perdu
  await agEnregistrer();
  return retiree;
}
async function pnRemettre(pid, n) {
  const p = agPatient(pid), now = agNow();
  if (!p) return;
  if (n.id === PN_ANCIENNE) { p.note = [n.texte, p.note].filter(Boolean).join('\n'); p.maj = now; }
  else if (!AG.notes.some((x) => x.id === n.id)) { delete AG.supprimes[n.id]; AG.notes.push({ ...n, patientId: p.id, maj: now }); }
  await agEnregistrer();
}
// Fiche supprimée : ses notes aussi
function pnOublier(pid, now) { for (const n of pnNotes(pid)) AG.supprimes[n.id] = now; AG.notes = AG.notes.filter((n) => n.patientId !== pid); }

// ---------------- Dans la fiche ----------------
const pnBlocHTML = (pid) => `<div class="pn-bloc" data-pnotes="${esc(pid)}"></div>`;
function pnDessiner(box) {
  const pid = box.dataset.pnotes, l = pnListe(agPatient(pid));
  const html = `<button type="button" class="btn sm" data-pn="">${ico('crayon', 16)}Ajouter une note</button>${l.length ? `<div class="ag-notes-liste">${l.map((n) => `<button type="button" data-pn="${esc(n.id)}" title="Modifier"><span>${esc(n.texte)}</span><small>${esc(pnDit(n))}</small></button>`).join('')}</div>` : ''}`;
  if (box.pnHtml === html) return;
  box.pnHtml = html; box.innerHTML = html;
  $$('[data-pn]', box).forEach((b) => b.onclick = () => pnEditer(pid, b.dataset.pn));
  const boite = box.closest('.overlay'), nb = boite && $('[data-rgnb="notes"]', boite);
  if (nb) nb.textContent = l.length || '';
}
// Toutes les fiches ouvertes : note écrite ici, sur un téléphone ou sur l'autre PC
function pnActualiser() { $$('[data-pnotes]').forEach(pnDessiner); }
function pnEditer(pid, id) {
  const p = agPatient(pid), n = id ? pnListe(p).find((x) => x.id === id) : null;
  if (!p || (id && !n)) return pnActualiser();
  const m = modal({
    title: `${n ? 'Note' : 'Nouvelle note'} — ${agNomPatient(p)}`, saisie: true,
    body: `<textarea id="pnTxt" rows="6" maxlength="${PN_MAX}" style="width:100%" aria-label="Note">${esc(n ? n.texte : '')}</textarea>${n && pnDit(n) ? `<p class="muted small">${esc(pnDit(n))}</p>` : ''}`,
    footer: `${n ? '<button class="btn danger" data-suppr>Supprimer</button>' : ''}<span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Enregistrer</button>`,
  });
  const txt = $('#pnTxt', m.el);
  setTimeout(() => { txt.focus(); txt.setSelectionRange(txt.value.length, txt.value.length); }, 30);
  const fin = async (t) => {
    m.fen.sale = false; m.close();
    try {
      const r = await pnEcrire(pid, id, t, agMoiNom());
      if (r) toast('Note supprimée.', 'ok', [['Annuler', () => pnRemettre(pid, r)]], 10000);
    } catch (e) { toast(e.message, 'err'); }
  };
  $('[data-c]', m.el).onclick = () => fenQuitter(m.fen);
  $('[data-ok]', m.el).onclick = () => { if (!n && !txt.value.trim()) return txt.focus(); fin(txt.value); };
  if (n) $('[data-suppr]', m.el).onclick = () => fin('');
}

// ---------------- Application mobile ----------------
const pnMobile = (p) => pnListe(p).map((n) => ({ id: n.id, texte: n.texte, dit: pnDit(n) }));
async function pnMobileEcrire(d, qui) {
  if (!d.supprimer && !String(d.texte || '').trim()) throw new Error('La note est vide.');
  await pnEcrire(d.patientId, d.id || '', d.supprimer ? '' : d.texte, qui);
  return { ok: true };
}
