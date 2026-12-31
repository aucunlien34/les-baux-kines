// Les Baux Kinés — SMS demandés sur un PC, envoyés par le téléphone relié à l'autre
// • Le SMS lui-même passe par l'agenda synchronisé : le PC relié au téléphone le reçoit et réveille le téléphone (rpReveil).
//   Demandé ici, téléphone là-bas : la synchronisation part tout de suite, et recommence tant que le SMS n'est pas pris en charge.
// • État du téléphone, test et nettoyage : demandés directement à l'autre PC par la liaison chiffrée (host/Reseau.cs, type « sms »).
'use strict';

const spcPairs = () => lanPeers().filter((p) => !p.absent);
// null : PC injoignable, ou d'une version plus ancienne (la synchronisation suffit alors)
async function spcDire(id, o) { try { return JSON.parse(await api.lanSms(id, o)); } catch { return null; } }

// ---------------- État du téléphone relié à l'autre PC ----------------
function spcNoter(id, r) {
  const t = pcConnus();
  t[id] = { hotes: [], ...(t[id] || {}), sms: r.sms || null, le: Date.now() };
  localStorage.setItem(PC_CLE, JSON.stringify(t));
  if (!RPX.reliee && r.sms && r.sms.reliee && r.sms.sims) { rpNoterSims(r.sms.sims); rpNoterCartes(r.sms.cartes); csNoter(r.sms.contacts); }
  nsFusionner(r.nettoyage);
}
async function spcActualiser() {
  if (RPX.reliee) return;
  await Promise.all(spcPairs().map(async (p) => { const r = await spcDire(p.id, { op: 'etat' }); if (r) spcNoter(p.id, r); }));
}
// SMS prêts depuis plus de 10 s alors que le téléphone est relié à l'autre PC : la demande repart
function spcRelancer() {
  if (!AG || RPX.reliee || !rpAilleurs()) return;
  const t = Date.now();
  if (rpEnvoisSms().some((e) => { const x = rpObjet(e.id), le = Date.parse(x.maj || x.le); return t - le > 10000 && t - le < 86400000; }) && [...rpPlanSms(t).values()].some((h) => h <= t)) synchroniser().catch(() => {});
}

// ---------------- Demandes reçues de l'autre PC ----------------
async function spcRecevoir(o) {
  RPX.reliee = await api.mobileReliee().catch(() => false);
  const etat = () => ({ sms: rpEtatPartage(), nettoyage: nsDemande() });
  if (o.op === 'test') return { ...await rpTester(), ...etat() };
  if (o.op === 'nettoyer') {
    const d = o.demande, a = nsDemande();
    if (d && d.id && Number(d.avant)) S.data.settings.smsNettoyage = { id: String(d.id), avant: Number(d.avant), le: String(d.le || agNow()), par: String(d.par || ''), etat: 'demande', n: 0, fini: '' };
    else if (a && a.id === o.annuler) delete S.data.settings.smsNettoyage;
    await persist();
    if (d) api.mobileReveil().catch(() => {});
  }
  return etat();
}
window.addEventListener('lbk:lan:sms', async (e) => {
  const { req, payload } = e.detail;
  try {
    if (!S.data || !AG) throw new Error('Application pas encore prête.');
    await api.lanReply(req, JSON.stringify(await spcRecevoir(JSON.parse(payload))));
  } catch (err) { api.lanReply(req, null, err.message || String(err)).catch(() => {}); }
});
