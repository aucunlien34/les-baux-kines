// Les Baux Kinés — nettoyer les SMS du téléphone du cabinet
// Le PC note une demande (settings.smsNettoyage) ; l'appli SMS la lit à son prochain contact, demande une confirmation sur le téléphone
// (Android réserve l'effacement à l'application SMS par défaut), efface seulement les SMS qu'elle a envoyés, puis rend compte.
'use strict';

const NS_CHOIX = [['7', 'de plus de 7 jours'], ['15', 'de plus de 15 jours'], ['30', 'de plus de 30 jours'], ['90', 'de plus de 3 mois'], ['date', 'avant le…'], ['tous', 'tous']];
const NS_VERSION = '1.8';
const nsDemande = () => S.data.settings.smsNettoyage || null;
// Premier jour gardé, à minuit
const nsLimite = (choix, date) => (choix === 'tous' ? Date.now() : new Date((choix === 'date' ? date : D.addDays(D.today(), -Number(choix))) + 'T00:00').getTime());
// Ce que l'appli SMS reçoit : une demande pas encore réglée, d'une semaine au plus
function nsPourAppli() {
  const d = nsDemande();
  return d && ['demande', 'attente'].includes(d.etat) && Date.now() - Date.parse(d.le) < 7 * 86400000 ? { id: d.id, avant: d.avant } : null;
}
// État reçu de l'autre PC : même demande plus avancée, ou demande plus récente
const nsRang = (d) => ({ demande: 0, attente: 1 }[d.etat] ?? 2);
function nsFusionner(x) {
  const d = nsDemande();
  if (!x || !x.id || (d && (d.id === x.id ? nsRang(x) <= nsRang(d) : (x.le || '') <= (d.le || '')))) return;
  S.data.settings.smsNettoyage = x;
  api.saveData(S.data).catch(() => {});
}
async function nsRetour(x) {
  const d = nsDemande();
  if (!d || d.id !== x.id || !['attente', 'fait', 'refus', 'echec'].includes(x.etat) || (x.etat === 'attente' && d.etat !== 'demande')) return { ok: true };
  S.data.settings.smsNettoyage = { ...d, etat: x.etat, n: Number(x.n) || 0, fini: x.etat === 'attente' ? '' : agNow() };
  await persist();
  if (x.etat === 'fait') toast(`Téléphone du cabinet : ${nsNb(d.n = Number(x.n) || 0)}.`, 'ok');
  return { ok: true };
}
const nsNb = (n) => (n ? `${n} SMS effacé${n > 1 ? 's' : ''}` : 'aucun SMS à effacer');
function nsEtat() {
  const d = nsDemande(), quand = (le) => D.fr(agLocal(le).slice(0, 10)).slice(0, 5) + ' à ' + agLocal(le).slice(11, 16);
  if (!d) return '';
  if (d.etat === 'fait') return `<span class="rp-h-et envoye">✓ ${esc(nsNb(d.n))}, le ${esc(quand(d.fini))}</span>`;
  if (d.etat === 'refus') return `<span class="rp-h-et efface">Refusé sur le téléphone, le ${esc(quand(d.fini))}</span>`;
  if (d.etat === 'echec') return '<span class="rp-h-et echec">Le téléphone n’a pas pu effacer</span>';
  if (!nsPourAppli()) return '';
  return `<span class="rp-h-et cours">${d.etat === 'attente' ? 'À confirmer sur le téléphone : touchez la notification' : rpReliee() ? 'Demande envoyée au téléphone' : 'Le téléphone recevra la demande à son retour'}</span> <button type="button" class="link-btn small" data-nsx>Annuler</button>`;
}
function nsMonter(box) {
  box.innerHTML = `<div class="ns-bloc" data-auto><b>${ico('corbeille', 17)} Nettoyer les SMS du téléphone</b>
      <div class="row"><label class="field"><span>SMS envoyés par l’appli</span><select data-nsc>${NS_CHOIX.map(([v, t]) => `<option value="${v}" ${v === '30' ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="field" data-nsdb hidden><span>Date</span><input type="date" data-nsd value="${D.addDays(D.today(), -30)}" max="${D.today()}"></label>
        <button type="button" class="btn" data-nsok>Nettoyer</button></div>
      <div data-nse aria-live="polite"></div>
      <p class="hint">Les autres messages du téléphone ne sont pas touchés. Android demande une confirmation sur le téléphone.</p></div>`;
  const c = $('[data-nsc]', box), d = $('[data-nsd]', box);
  let vu = null;
  const etat = () => {
    const h = nsEtat();
    if (h === vu) return;
    vu = h; $('[data-nse]', box).innerHTML = h;
    if ($('[data-nsx]', box)) $('[data-nsx]', box).onclick = async () => { const id = (nsDemande() || {}).id; delete S.data.settings.smsNettoyage; await persist(); etat(); for (const p of spcPairs()) spcDire(p.id, { op: 'nettoyer', annuler: id }); };
  };
  c.onchange = () => { $('[data-nsdb]', box).hidden = c.value !== 'date'; };
  $('[data-nsok]', box).onclick = async () => {
    if (c.value === 'date' && !d.value) return toast('Choisissez la date.', 'err');
    const la = rpAilleurs();
    const tel = la || RPX.smsApp, v = tel && (tel.version || '1.2');
    if (v && versionAvant(v, NS_VERSION)) return toast(`L’appli SMS du téléphone doit d’abord être mise à jour (version ${v} installée, ${NS_VERSION} nécessaire).`, 'err');
    const lib = c.value === 'tous' ? 'Tous les SMS envoyés par l’appli' : `Les SMS envoyés par l’appli avant le <b>${esc(D.fr(c.value === 'date' ? d.value : D.addDays(D.today(), -Number(c.value))))}</b>`;
    if (!await ask({ title: 'Nettoyer les SMS du téléphone ?', message: `${lib} seront effacés définitivement du téléphone. L’historique reste sur le PC.<br>À confirmer ensuite sur le téléphone. Un SMS reçu pendant la seconde du nettoyage pourrait être perdu.`, ok: 'Nettoyer', danger: true })) return;
    S.data.settings.smsNettoyage = { id: 'ns' + uid(), avant: nsLimite(c.value, d.value), le: agNow(), par: agMoiNom(), etat: 'demande', n: 0, fini: '' };
    await persist();
    if (la) spcDire(la.id, { op: 'nettoyer', demande: nsDemande() }); else api.mobileReveil().catch(() => {});
    etat();
  };
  etat();
  const t = setInterval(() => { if (box.isConnected) etat(); else clearInterval(t); }, 2000);
}
