// Les Baux Kinés — mise à jour qui se propage : un PC à jour → les autres PC du cabinet → le téléphone des SMS
// • Chaque synchronisation donne la version du PC (pcMoi) et celle de l'appli SMS qu'il propose.
// • PC en retard : la version vient toujours de GitHub (contrôlée par l'hôte), jamais de l'autre PC. Elle s'installe seule quand
//   personne ne se sert de l'application depuis MJ.repos et que rien n'est en cours ; un bandeau permet de le faire tout de suite.
// • Téléphone : réveillé dès qu'un des PC propose une appli plus récente ; il interroge alors tous les PC (Maj.java).
'use strict';

const MJ_ESSAIS = 'lbk-maj-essais', MJ_FAITE = 'lbk-maj-seule';
const MJ = { repos: 5 * 60000, pas: 30000, actif: Date.now(), voulue: '', sms: '', recherche: 0, enCours: false, t: 0 };
for (const t of ['pointerdown', 'pointermove', 'keydown', 'wheel']) document.addEventListener(t, () => { MJ.actif = Date.now(); }, { capture: true, passive: true });

// Reçu d'un autre PC, à chaque synchronisation
function mjRecevoir(x) {
  if (!x || !S.info) return;
  if (x.smsAppli && x.smsAppli !== MJ.sms && smsAppliAvant(x.smsAppli)) { MJ.sms = x.smsAppli; api.mobileReveil().catch(() => {}); }
  if (!/^\d+(\.\d+){1,3}$/.test(x.version || '') || !versionAvant(S.info.version, x.version)) return;
  if (!MJ.voulue || versionAvant(MJ.voulue, x.version)) { MJ.voulue = x.version; MJ.recherche = 0; }
  if (!MJ.t) MJ.t = setInterval(() => mjTour().catch(() => {}), MJ.pas);
  mjTour().catch(() => {});
}
const smsAppliAvant = (v) => versionAvant((S.info && S.info.smsAppli) || '0', v);

// Rien ne serait perdu par un redémarrage
function mjLibre() {
  const a = document.activeElement, d = S.draft, saisie = a && a.matches && a.matches('textarea, input:not([type=checkbox]):not([type=radio]):not([type=button])') && a.value;
  return Date.now() - MJ.actif >= MJ.repos && !FEN.length && !document.querySelector('.overlay:not([hidden]), .menu-tel, .busy-screen') && !saisie
    && ![...document.querySelectorAll('textarea')].some((t) => t.value.trim()) && !(d && !d.done && (d.titulaireId || d.debut)) && !(S.paramDraft && Object.keys(S.paramDraft).some((k) => JSON.stringify(S.paramDraft[k]) !== JSON.stringify(S.data.settings[k])))
    && !AGV.selection && !AGX.deplacer && !RPX.enCours && !PP.encours && !PP.recus.some((r) => r.etat === 'encours');
}
function mjEssais(v) { try { const e = JSON.parse(localStorage.getItem(MJ_ESSAIS) || 'null'); return e && e.v === v ? e : { v, n: 0, le: 0 }; } catch { return { v, n: 0, le: 0 }; } }
async function mjTour() {
  if (MJ.enCours || !MJ.voulue) return;
  MJ.enCours = true;
  try {
    let r = S.update;
    if (!r || !r.available || versionAvant(r.latest, MJ.voulue)) {
      if (Date.now() - MJ.recherche < 10 * 60000) return; // pas d'Internet, ou version pas encore visible
      MJ.recherche = Date.now();
      r = S.update = await api.checkUpdate();
      if (!r.available) return;
    }
    if (MJ.montree !== r.latest) { MJ.montree = r.latest; showUpdateBar(r); }
    // « Ignorer cette version », « Vérifier au démarrage » décoché : le bandeau seulement
    if (!r.installed || !(r.zipUrl || r.assetUrl) || S.data.settings.autoUpdate === false || S.data.settings.skipVersion === r.latest) return;
    const e = mjEssais(r.latest);
    if (e.n >= 3 || Date.now() - e.le < 30 * 60000 || !mjLibre()) return;
    localStorage.setItem(MJ_ESSAIS, JSON.stringify({ v: r.latest, n: e.n + 1, le: Date.now() }));
    localStorage.setItem(MJ_FAITE, r.latest);
    await AGX.ecriture.catch(() => {});
    try { await api.installUpdate({ ...r, seule: true }); } catch (err) { localStorage.removeItem(MJ_FAITE); throw err; }
  } finally { MJ.enCours = false; }
}
// Après le redémarrage
function mjDemarrer() {
  const v = localStorage.getItem(MJ_FAITE);
  if (!v) return;
  localStorage.removeItem(MJ_FAITE);
  if (!versionAvant(S.info.version, v)) toast(`Application mise à jour en version ${S.info.version}, comme l’autre PC.`, 'ok');
}
