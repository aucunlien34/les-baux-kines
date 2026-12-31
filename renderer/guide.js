// Les Baux Kinés — Paramètres › Aide et tutoriels : les deux manuels (PDF), et l'installation pas à pas
// Un petit panneau montre une étape à la fois. Étape dans l'application : le vrai écran s'ouvre, une flèche montre où cliquer, et le clic
// passe à la suite. Étape sous Windows ou sur le téléphone : un dessin, avec la même flèche. Textes : guide-textes.js.
'use strict';

const GD = { ch: null, i: 0, el: null, fl: null, t: 0, essai: 0, marche: 0 };
const GD_CLE = 'lbk-guide';
const gdLu = () => { try { return JSON.parse(localStorage.getItem(GD_CLE) || '{}') || {}; } catch { return {}; } };
function gdNoter(id, i) { try { localStorage.setItem(GD_CLE, JSON.stringify({ ...gdLu(), [id]: i })); } catch {} }

// ---------------- Écrans de l'application ----------------
const gdFenetre = (s) => { const f = fenHaut(); return f && $(s, f.ov); };
async function gdParametres(cat) { if (fenHaut() || S.view !== 'parametres' || S.paramCat !== cat) { if (fenHaut()) fenHaut().close(); await go('parametres', { cat }); } }
const GD_ALLER = {
  pc: () => gdParametres('pc'), synchro: () => gdParametres('synchro'), telephones: () => gdParametres('telephones'), tailscale: () => gdParametres('telephones'),
  async domaine() { await gdParametres('telephones'); if ($('#rlPlus')) $('#rlPlus').open = true; },
  async pair() { if (!gdFenetre('#pairList')) { await gdParametres('synchro'); await ouvrirAssociation(); } },
  async sms() { if (!gdFenetre('.sms-qr')) { await gdParametres('telephones'); await rpQrAppliSms(); } },
  async assoc() { if (!gdFenetre('.tel-deux')) { await gdParametres('telephones'); await associerTelephone(); } },
  async rappels() { if (!gdFenetre('#rpSms')) { if (fenHaut()) fenHaut().close(); await ouvrirRappels('reglages'); } },
};
// Premier élément visible (l'ordre des sélecteurs compte)
const gdVisible = (e) => !!e && !!e.getClientRects().length;
const gdTrouver = (s) => { for (const x of String(s || '').split(',').filter(Boolean)) { const e = [...document.querySelectorAll(x.trim())].find((y) => gdVisible(y) && !y.closest('.gd-panneau')); if (e) return e; } return null; };

// ---------------- Liens et QR codes de téléchargement ----------------
const gdQr = (k) => { const x = GUIDE_LIENS[k]; return `<figure class="gd-code"><div>${qrTel(x.url)}</div><figcaption><b>${x.nom || x.t}</b><a href="${x.url}">${x.d}</a></figcaption></figure>`; };
// Un lien s'ouvre dans le navigateur, jamais à la place de l'application
const gdLiens = (el) => el.addEventListener('click', (ev) => { const a = ev.target.closest('a[href^="https://"]'); if (a) { ev.preventDefault(); api.openUrl(a.getAttribute('href')); } });

// ---------------- Panneau ----------------
const gdEtape = () => GD.ch && GD.ch.etapes[GD.i];
function gdOuvrir(id, i) {
  gdFermer();
  const ch = GUIDE.find((x) => x.id === id);
  if (!ch) return;
  GD.ch = ch;
  GD.el = Object.assign(document.createElement('div'), { className: 'gd-panneau' });
  GD.el.setAttribute('role', 'dialog'); GD.el.setAttribute('aria-label', 'Installation pas à pas');
  GD.fl = Object.assign(document.createElement('div'), { className: 'gd-fleche', hidden: true, innerHTML: '<i></i><b></b>' });
  document.body.append(GD.el, GD.fl); gdLiens(GD.el);
  GD.t = setInterval(gdSuivre, 150);
  return gdMontrer(i === undefined ? Math.min(gdLu()[id] || 0, ch.etapes.length - 1) : i);
}
function gdFermer() {
  clearInterval(GD.t);
  if (GD.el) { GD.el.remove(); GD.fl.remove(); }
  GD.ch = GD.el = GD.fl = null; GD.marche++;
}
async function gdMontrer(i) {
  const n = GD.ch.etapes.length, moi = ++GD.marche;
  GD.i = Math.max(0, Math.min(n - 1, i));
  gdNoter(GD.ch.id, GD.i);
  const e = gdEtape(), der = GD.i === n - 1, suite = GUIDE[GUIDE.indexOf(GD.ch) + 1];
  GD.fl.hidden = true;
  GD.el.classList.toggle('large', !!(e.dessin || e.qr));
  GD.el.innerHTML = `<header><span class="gd-ou ${e.ou}">${e.ou === 'tel' ? 'Sur le téléphone' : 'Sur le PC'}</span><b>${esc(GD.ch.titre)}</b><button type="button" class="icon-btn" data-gdx title="Fermer le pas à pas" aria-label="Fermer">✕</button></header>
    <div class="gd-barre" role="progressbar" aria-valuemin="1" aria-valuemax="${n}" aria-valuenow="${GD.i + 1}"><i style="width:${100 * (GD.i + 1) / n}%"></i></div>
    <div class="gd-corps">${e.dessin ? `<div class="gd-dessin">${e.dessin}</div>` : ''}<div class="gd-txt">${GD.i === 0 ? `<p class="gd-intro">${GD.ch.intro}</p>` : ''}<h3><span>${GD.i + 1}</span>${e.t}</h3><p>${e.d}</p>${e.qr ? `<div class="gd-codes">${e.qr.map(gdQr).join('')}</div>` : ''}${e.note ? `<div class="notice warn">${e.note}</div>` : ''}
      <button type="button" class="btn sm" data-gdici hidden>Montrer l’écran</button></div></div>
    <footer><button type="button" class="btn" data-gdp ${GD.i ? '' : 'disabled'}>← Précédent</button><span class="muted small">${GD.i + 1} / ${n}</span><button type="button" class="btn primary" data-gds>${!der ? 'Suivant →' : suite ? 'Chapitre suivant →' : 'Terminer'}</button></footer>`;
  $('[data-gdx]', GD.el).onclick = gdFermer;
  $('[data-gdp]', GD.el).onclick = () => gdMontrer(GD.i - 1);
  $('[data-gds]', GD.el).onclick = () => (!der ? gdMontrer(GD.i + 1) : suite ? gdOuvrir(suite.id, 0) : (gdFermer(), toast('Installation terminée.', 'ok')));
  $('[data-gdici]', GD.el).onclick = () => gdMontrer(GD.i);
  $('[data-gds]', GD.el).focus({ preventScroll: true });
  if (e.ecran) {
    try { await GD_ALLER[e.ecran.aller](); } catch (x) { toast(x.message, 'err'); }
    if (moi !== GD.marche) return;
    const c = await gdAttendre(e.ecran.cible, moi);
    if (c) c.scrollIntoView({ block: 'center' });
  }
  if (moi === GD.marche) gdSuivre();
}
async function gdAttendre(s, moi) { for (let k = 0; k < 40 && moi === GD.marche; k++) { const c = gdTrouver(s); if (c) return c; await new Promise((r) => setTimeout(r, 75)); } return null; }

// Flèche collée à sa cible, panneau dans le coin qui ne la cache pas
function gdSuivre() {
  if (!GD.el) return;
  const e = gdEtape(), c = e.ecran && gdTrouver(e.ecran.cible), g = c ? [c] : e.garde ? [...document.querySelectorAll(e.garde)].filter(gdVisible) : [];
  GD.fl.hidden = !c;
  $('[data-gdici]', GD.el).hidden = !e.ecran || !!c;
  if (c) {
    const r = c.closest('label.pm-ligne') ? c.closest('label.pm-ligne').getBoundingClientRect() : c.getBoundingClientRect(), droite = r.left < 130;
    Object.assign(GD.fl.firstChild.style, { left: r.left - 5 + 'px', top: r.top - 5 + 'px', width: r.width + 10 + 'px', height: r.height + 10 + 'px' });
    GD.fl.classList.toggle('droite', droite);
    Object.assign(GD.fl.lastChild.style, { left: (droite ? r.right + 10 : r.left - 88) + 'px', top: r.top + r.height / 2 - 28 + 'px' });
  }
  const p = GD.el.getBoundingClientRect(), W = innerWidth, H = innerHeight, m = 14;
  const coins = [['gauche', 'bas'], ['droite', 'bas'], ['gauche', 'haut'], ['droite', 'haut']].map(([h, v]) => ({ k: h + ' ' + v, x: h === 'gauche' ? m : W - p.width - m, y: v === 'haut' ? m + 56 : H - p.height - m }));
  const cache = (q) => g.reduce((s, y) => { const r = y.getBoundingClientRect(), z = c ? 95 : 0; return s + Math.max(0, Math.min(q.x + p.width, r.right + 8) - Math.max(q.x, r.left - z)) * Math.max(0, Math.min(q.y + p.height, r.bottom + 8) - Math.max(q.y, r.top - 8)); }, 0);
  const mieux = coins.reduce((a, b) => (cache(b) < cache(a) ? b : a));
  Object.assign(GD.el.style, { left: mieux.x + 'px', top: Math.max(m, mieux.y) + 'px' });
}
// Clic à l'endroit montré : étape suivante, quand elle se passe dans la fenêtre qui vient de s'ouvrir
document.addEventListener('click', (ev) => {
  const e = GD.el && gdEtape(), c = e && e.ecran && !e.ecran.fait && gdTrouver(e.ecran.cible), s = c && GD.ch.etapes[GD.i + 1];
  if (!c || !c.contains(ev.target) || !s || !s.ecran || s.ecran.aller === e.ecran.aller) return;
  const moi = GD.marche;
  gdAttendre(s.ecran.cible, moi).then((x) => { if (x && moi === GD.marche) gdMontrer(GD.i + 1); });
}, true);

// ---------------- Paramètres › Aide et tutoriels ----------------
const GD_MANUELS = [['Mode-d-emploi.pdf', 'Mode d’emploi', 'Utiliser le logiciel au quotidien.'], ['Manuel-d-installation.pdf', 'Manuel d’installation', 'PC, application SMS, Tailscale, téléphones : pas à pas, avec des images.']];
async function gdManuel(f) {
  const r = await api.manuel(f).catch(() => 'introuvable');
  if (r) api.openUrl(`https://github.com/aucunlien34/les-baux-kines/blob/v${S.info.version}/docs/${f}`); // fichier absent : la même version, en ligne
}
function aideSectionHTML() {
  const lu = gdLu();
  return `<section class="card"><h3>Manuels</h3>
      ${GD_MANUELS.map(([f, t, d]) => `<div class="pm-ligne"><div><b>${t}</b><div class="muted small">${d}</div></div><div class="pm-act"><button class="btn" data-manuel="${f}">Ouvrir</button></div></div>`).join('')}
    </section>
    <section class="card"><h3>Installation pas à pas</h3>
      ${GUIDE.map((c, i) => { const n = c.etapes.length, k = lu[c.id] || 0, fini = k >= n - 1; return `<div class="pm-ligne"><div><b>${i + 1}. ${c.titre}</b><div class="muted small">${n} étapes, ${c.duree}${fini ? ' · <span class="gd-ok">vu ✓</span>' : k ? ` · arrêté à l’étape ${k + 1}` : ''}</div></div>
        <div class="pm-act">${k && !fini ? `<button class="btn" data-gd="${c.id}" data-gdi="0">Du début</button>` : ''}<button class="btn ${fini ? '' : 'primary'}" data-gd="${c.id}" data-gdi="${fini ? 0 : k}">${fini ? 'Revoir' : k ? 'Reprendre' : 'Commencer'}</button></div></div>`; }).join('')}
    </section>
    <section class="card" data-gd-tele><h3>Téléchargements</h3>
      ${Object.values(GUIDE_LIENS).filter((x) => x.ou === 'pc').map((x) => `<div class="pm-ligne"><div><b>${x.t}</b><div class="muted small">${x.d}</div></div><div class="pm-act"><button class="btn" data-gdlien="${x.url}">Ouvrir la page</button></div></div>`).join('')}
      <div class="gd-codes">${Object.keys(GUIDE_LIENS).filter((k) => GUIDE_LIENS[k].ou === 'tel').map((k) => gdQr(k).replace(/<figcaption><b>[^<]*/, () => '<figcaption><b>' + GUIDE_LIENS[k].t)).join('')}</div></section>
    <section class="card"><h3>En cas de souci</h3>${GUIDE_SOUCIS.map(([q, r]) => `<details class="pm-plus"><summary>${q}</summary><p>${r}</p></details>`).join('')}</section>`;
}
function bindAideSection(main) {
  $$('[data-manuel]', main).forEach((b) => b.onclick = () => gdManuel(b.dataset.manuel));
  $$('[data-gdlien]', main).forEach((b) => b.onclick = () => api.openUrl(b.dataset.gdlien));
  $$('[data-gd-tele]', main).forEach(gdLiens);
  $$('[data-gd]', main).forEach((b) => b.onclick = () => gdOuvrir(b.dataset.gd, Number(b.dataset.gdi)));
}
