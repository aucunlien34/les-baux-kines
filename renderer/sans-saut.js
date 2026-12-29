// Les Baux Kinés — l'écran ne saute pas quand on clique
// Ce qui est sous la souris y reste : si un clic fait apparaître ou disparaître quelque chose au-dessus, le défilement est corrigé d'autant.
// Un défilement voulu par l'application (aller à une rubrique, à une date) n'est pas touché.
'use strict';

const SANS = { n: 0 };
document.addEventListener('click', (e) => {
  const c = e.target, corps = c.closest && c.closest('.modal .body');
  if (!corps) return;
  const no = ++SANS.n, rectC = c.getBoundingClientRect();
  // Repères : l'élément cliqué, puis ses parents identifiés (ils survivent quand leur contenu est redessiné)
  const reperes = [];
  for (let x = c; x && x !== corps; x = x.parentElement) if (x === c || x.id || x.matches('button, label')) reperes.push({ x, id: x.id, y: x.getBoundingClientRect().top });
  // Listes qui défilent à l'intérieur de la fenêtre
  const listes = [];
  for (let x = c; x && x !== corps; x = x.parentElement) if (x.scrollTop > 0) listes.push({ x, id: x.id, s: x.scrollTop });
  let s0 = corps.scrollTop;
  const retrouver = (r) => (r.x.isConnected ? r.x : r.id ? corps.querySelector('#' + CSS.escape(r.id)) : null);
  const caler = () => {
    if (no !== SANS.n || !corps.isConnected || corps.closest('[hidden]')) return;
    for (const l of listes) { const x = retrouver(l); if (x && x.scrollTop !== l.s) x.scrollTop = l.s; }
    const bas = corps.scrollHeight - corps.clientHeight;
    if (Math.abs(corps.scrollTop - s0) > 1 && !(corps.scrollTop < s0 && corps.scrollTop >= bas - 1)) { SANS.n++; return; } // défilement voulu
    const r = reperes.find((y) => { const x = retrouver(y); return x && x.offsetParent; });
    if (!r) return;
    const d = retrouver(r).getBoundingClientRect().top - r.y;
    if (Math.abs(d) >= 1) {
      // Fenêtre devenue trop courte : un peu de vide en bas, retiré au prochain défilement
      const manque = Math.ceil(corps.scrollTop + d - bas);
      if (manque > 0 && rectC.top > 0) {
        let v = corps.querySelector(':scope > .sans-saut');
        if (!v) { v = document.createElement('div'); v.className = 'sans-saut'; v.setAttribute('aria-hidden', 'true'); corps.appendChild(v); corps.addEventListener('wheel', () => { v.remove(); }, { once: true, passive: true }); }
        v.style.height = (parseFloat(v.style.height) || 0) + manque + 'px';
      }
      corps.scrollTop += d;
    }
    s0 = corps.scrollTop;
  };
  requestAnimationFrame(caler);
  setTimeout(caler, 90);
  setTimeout(caler, 220);
}, true);
// Une vraie molette ou une touche reprend la main
['wheel', 'keydown', 'pointerdown'].forEach((t) => document.addEventListener(t, () => { SANS.n++; }, { capture: true, passive: true }));

// Écran redessiné sans geste de l'utilisateur (données de l'autre PC) : le défilement, la recherche en cours et son curseur restent en place
function rendreSansSaut() {
  if (document.querySelector('.overlay:not([hidden])')) { S.aRendre = true; return; }
  const a = document.activeElement, id = a && a.id && a.matches('input') ? a.id : '', main = $('#main'), haut = main ? main.scrollTop : 0;
  let sel = null; try { sel = id ? [a.selectionStart, a.selectionEnd] : null; } catch {}
  const v = id ? a.value : '';
  if (S.view === 'agenda' && typeof AGX !== 'undefined') AGX.scrollGarde = ($('#agCorps') || {}).scrollTop;
  render();
  if (main) main.scrollTop = haut;
  const b = id && document.getElementById(id);
  if (b) { if (b.value !== v) b.value = v; b.focus({ preventScroll: true }); try { if (sel && sel[0] !== null) b.setSelectionRange(...sel); } catch {} }
}
