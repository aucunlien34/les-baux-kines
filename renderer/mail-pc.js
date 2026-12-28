// Les Baux Kinés — PC qui envoie les e-mails
// • Un seul PC du cabinet envoie : settings.mailPc = { id, nom, maj }, le choix le plus récent l'emporte sur tous les PC associés.
// • Envoi demandé sur un autre PC : confié au PC choisi par la liaison chiffrée (host/Reseau.cs).
// • Il ne répond pas : fenêtre et son, à l'heure des rappels ou à l'envoi ; rien ne part d'ici sans accord.
// • Compte d'envoi : copié d'un PC à l'autre (le plus récent, champ « maj ») ; le mot de passe va d'un hôte à l'autre
//   par la liaison chiffrée, sans passer par l'interface.
'use strict';

const MPC = { question: null, refus: '' };
const MPC_ANCIEN = '2000-01-01T00:00:00.000Z'; // réglages d'avant la 2.24.0 : toujours plus anciens qu'un vrai choix
const mpcMoi = () => (S.lan && S.lan.id) || '';
const mpcChoisi = () => { const m = S.data.settings.mailPc; return m && typeof m === 'object' ? m : null; };
// PC associé chargé des e-mails ; null = ce PC envoie lui-même
function mpcAutre() {
  const m = mpcChoisi();
  return m && m.id && mpcMoi() && m.id !== mpcMoi() ? lanPeers().find((p) => p.id === m.id) || null : null;
}

// ---------------- Choix et compte partagés ----------------
function mpcPoser(m) {
  S.data.settings.mailPc = m;
  S.data.settings.rappelsMail = { ...(S.data.settings.rappelsMail || {}), actif: m.id === mpcMoi() };
}
const mpcIci = (oui) => ({ id: oui ? mpcMoi() : '', nom: oui ? (S.info && S.info.machine) || 'PC' : '', maj: agNow() });
// Premier passage après l'association ou la mise à jour : le PC qui envoyait déjà reste choisi
async function mpcPreparer() {
  if (!mpcMoi() || !lanPeers().length) return;
  const c = rpCompte();
  let ch = false;
  if (!mpcChoisi() && c.actif) { mpcPoser({ ...mpcIci(true), maj: MPC_ANCIEN }); ch = true; }
  if (c.host && c.from && !c.maj) { S.data.settings.rappelsMail = { ...S.data.settings.rappelsMail, maj: c.actif ? MPC_ANCIEN : '1999-01-01T00:00:00.000Z' }; ch = true; }
  if (ch) await api.saveData(S.data);
}
const mpcEtat = () => ({ pc: mpcChoisi(), compte: rpCompte().maj || '' });
// Reçu avec chaque synchronisation : le choix le plus récent est repris, le compte le plus récent est envoyé
function mpcRecevoir(pcId, x) {
  if (!x || !mpcMoi()) return;
  const m = x.pc, l = mpcChoisi(), avant = rpCompte();
  if (m && typeof m.id === 'string' && m.maj && (!l || m.maj > l.maj || (m.maj === l.maj && m.id > l.id))) {
    mpcPoser({ id: m.id, nom: String(m.nom || 'PC'), maj: m.maj });
    if (avant.actif && !rpCompte().actif && m.id) toast(`Les e-mails sont maintenant envoyés par ${m.nom}.`, 'ok');
    api.saveData(S.data).catch(() => {});
    rpCompteurs();
  }
  if (avant.host && avant.from && (avant.maj || '') > String(x.compte || '')) {
    const { actif, ...compte } = avant;
    api.lanCompte(pcId, compte).catch(() => {});
  }
}
// Compte reçu d'un PC associé : accepté s'il est plus récent (l'hôte enregistre alors le mot de passe reçu avec)
window.addEventListener('lbk:lan:compte', async (e) => {
  const { req, payload } = e.detail;
  try {
    const n = JSON.parse(payload), c = rpCompte(), ok = !!(n.host && n.from && n.maj && n.maj > (c.maj || ''));
    if (ok) {
      S.data.settings.rappelsMail = { actif: c.actif, service: RP_SERVICES[n.service] ? n.service : '', host: String(n.host), port: Number(n.port) || 587, ssl: !!n.ssl, user: String(n.user || ''), from: String(n.from), fromNom: String(n.fromNom || ''), noreply: n.noreply !== false, maj: n.maj };
      await api.saveData(S.data);
    }
    await api.lanReply(req, ok ? 'oui' : 'non');
  } catch (err) { api.lanReply(req, null, err.message).catch(() => {}); }
});

// ---------------- Reprise ----------------
// Ce PC devient celui qui envoie ; la case se décoche sur l'autre à la synchronisation suivante
async function mpcPrendre() {
  const c = rpCompte();
  if (!c.host || !c.from || ((c.user || c.service) && !await api.secretHas('smtp').catch(() => false))) {
    toast('Le compte e-mail n’est pas réglé sur cet ordinateur.', 'err');
    ouvrirRappels('compte');
    return false;
  }
  mpcPoser(mpcIci(true));
  MPC.refus = '';
  await persist();
  toast('Les e-mails sont maintenant envoyés depuis cet ordinateur.', 'ok');
  rpCompteurs();
  setTimeout(() => { aiEnvoyerMails({ auto: true }).catch(() => {}); rpTournee().catch(() => {}); }, 300);
  return true;
}
// Fenêtre et son. Une seule question à la fois, même pour plusieurs e-mails.
function mpcProposer(a, { avertir = false } = {}) {
  if (MPC.question) return MPC.question;
  agSon([[880, 0], [660, 0.18], [880, 0.36], [660, 0.54]]);
  const texte = `L’ordinateur ${a.name} ne répond pas. Les e-mails ne seront pas envoyés.`;
  if (avertir || document.hidden) api.notifier('E-mails non envoyés', texte + ' Reprendre l’envoi depuis cet ordinateur ?', true).catch(() => {});
  MPC.question = choice({ title: 'Envoi des e-mails', message: `L’ordinateur <b>${esc(a.name)}</b> ne répond pas. Les e-mails ne seront pas envoyés.<br><br><b>Reprendre l’envoi depuis cet ordinateur ?</b>`, options: [['non', 'Ne pas envoyer'], ['oui', 'Reprendre l’envoi', true]] })
    .then((r) => (r === 'oui' ? mpcPrendre() : false)).finally(() => { MPC.question = null; });
  return MPC.question;
}
const mpcRefus = (a) => ({ ok: false, absent: true, error: pcSeul() ? 'ce PC n’est plus sur le réseau' : `l’ordinateur ${a.name} ne répond pas` });
// Avant un envoi demandé ici : false = le PC chargé des e-mails est absent, et la reprise est refusée
async function mpcPret() {
  const a = mpcAutre();
  return !a || !a.absent || (!pcSeul() && await mpcProposer(a));
}
// Un e-mail. telephone : demandé depuis l'appli mobile, qui n'attend pas la réponse à la question posée ici
async function mpcEnvoyer(o, { telephone = false } = {}) {
  const a = mpcAutre();
  if (!a) return api.mailSend(o);
  if (!a.absent) {
    try { return await api.lanMail(a.id, { ...o, ref: uid() }); }
    // Injoignable : rien n'est parti. Toute autre erreur est rendue telle quelle, pour ne pas envoyer deux fois
    catch (e) { if (!/injoignable|pas encore été vu/.test(e.message)) return { ok: false, error: e.message }; }
  }
  if (pcSeul()) return mpcRefus(a);
  if (telephone) { mpcProposer(a, { avertir: true }).catch(() => {}); return mpcRefus(a); }
  return (await mpcProposer(a)) ? api.mailSend(o) : mpcRefus(a);
}
// À l'heure des rappels, sur le PC qui n'envoie pas : l'autre est absent et des e-mails attendent. Une question par jour et par absence
async function mpcCampagne() {
  const a = mpcAutre(), rg = rpReglages();
  if (!a || !a.absent) { MPC.refus = ''; return; }
  if (!rg.mail || pcSeul() || MPC.question || MPC.refus === D.today() || agHm(rpMinutes(new Date())) < (rg.heure || '10:00')) return;
  if (!rpAEnvoyer('mail').some((x) => !x.fait && x.contact)) return;
  if (!await mpcProposer(a, { avertir: true })) MPC.refus = D.today();
}
// Qui envoie : ligne d'état (fenêtre Rappels) et bouton pour changer
function mpcInfoHTML() {
  const a = mpcAutre(), c = rpCompte(), h = esc(rpReglages().heure);
  const b = !c.actif ? ' <button type="button" class="btn sm" data-mailici>Envoyer les e-mails depuis cet ordinateur</button>' : '';
  return { classe: c.actif || (a && !a.absent) ? 'info' : 'warn', html: (c.actif ? `Rappels envoyés par cet ordinateur chaque jour à partir de ${h}.` : a ? (a.absent ? `<b>L’ordinateur ${esc(a.name)} ne répond pas</b> : les e-mails ne seront pas envoyés.` : `E-mails envoyés par l’ordinateur ${esc(a.name)}, rappels chaque jour à partir de ${h}.`) : 'Aucun ordinateur n’est choisi pour envoyer les rappels par e-mail.') + b };
}
