// Calendrier des champs de date, à la place de celui de Windows : tous les mois se suivent, chacun avec son nom,
// et défilent à la molette. S'ouvre depuis l'icône du champ (ou Alt+↓, F4) ; la frappe au clavier reste celle du champ.
'use strict';
(() => {
  let inp = null, pop = null, liste = null, a = 0, b = 0, cible = '';
  const cle = (iso) => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1; // mois compté depuis l'an 0
  const isoDe = (k, j) => `${String(Math.floor(k / 12)).padStart(4, '0')}-${String(k % 12 + 1).padStart(2, '0')}-${String(j).padStart(2, '0')}`;
  const permis = (iso) => (!inp.min || iso >= inp.min) && (!inp.max || iso <= inp.max);
  const K0 = 1900 * 12, K1 = 2100 * 12 + 11;
  const mois = (k) => {
    const y = Math.floor(k / 12), m = k % 12, off = (new Date(y, m, 1).getDay() + 6) % 7, nb = new Date(y, m + 1, 0).getDate(), auj = D.today();
    let h = '<span></span>'.repeat(off);
    for (let j = 1; j <= nb; j++) {
      const iso = isoDe(k, j), dow = (off + j - 1) % 7, f = D.holidayName(iso);
      h += `<button type="button" tabindex="-1" data-cd="${iso}" class="${[dow > 4 ? 'we' : '', f ? 'hol' : '', iso === auj ? 'auj' : '', iso === inp.value ? 'on' : '', iso === cible ? 'vise' : ''].filter(Boolean).join(' ')}" ${permis(iso) ? '' : 'disabled'} ${f ? `title="${esc(f)}"` : ''}>${j}</button>`;
    }
    return `<section data-k="${k}"><h5>${esc(capitaliser(MOIS[m]))} ${y}</h5><div class="cd-g">${h}</div></section>`;
  };
  const plage = (x, y) => { let h = ''; for (let k = x; k <= y; k++) h += mois(k); return h; };
  const sect = (k) => liste.querySelector(`[data-k="${k}"]`);
  // Mois en haut de la liste
  const haut = () => { let k = a; for (const s of liste.children) { if (s.offsetTop - liste.scrollTop > 60) break; k = Number(s.dataset.k); } return k; };
  const entete = () => { const k = haut(); pop.querySelector('[data-cdm]').value = String(k % 12); pop.querySelector('[data-cdy]').value = String(Math.floor(k / 12)); };
  const aller = (k) => {
    k = Math.max(K0, Math.min(K1, k));
    if (!liste.firstChild || k < a + 1 || k > b - 3) { a = Math.max(K0, k - 6); b = Math.min(K1, k + 9); liste.innerHTML = plage(a, b); }
    liste.scrollTop = sect(k).offsetTop;
    entete();
  };
  // La suite est ajoutée au fil du défilement
  const suite = () => {
    if (!pop) return;
    if (liste.scrollTop < 300 && a > K0) { const n = Math.max(K0, a - 6), h = liste.scrollHeight; liste.insertAdjacentHTML('afterbegin', plage(n, a - 1)); a = n; liste.scrollTop += liste.scrollHeight - h; }
    if (liste.scrollHeight - liste.scrollTop - liste.clientHeight < 300 && b < K1) { const n = Math.min(K1, b + 6); liste.insertAdjacentHTML('beforeend', plage(b + 1, n)); b = n; }
    entete();
  };
  const viser = (iso) => {
    if (iso < '1900-01-01' || iso > '2100-12-31') return;
    cible = iso;
    const k = cle(iso);
    if (!sect(k)) aller(k);
    liste.querySelectorAll('.vise').forEach((x) => x.classList.remove('vise'));
    const j = liste.querySelector(`[data-cd="${iso}"]`), s = sect(k);
    j.classList.add('vise');
    if (s.offsetTop < liste.scrollTop || s.offsetTop + s.offsetHeight > liste.scrollTop + liste.clientHeight) liste.scrollTop = s.offsetTop;
    entete();
  };
  const fermer = () => { if (!pop) return; pop.remove(); pop = liste = inp = null; };
  const prendre = (iso) => {
    const i = inp;
    if (iso && !permis(iso)) return;
    fermer();
    if (i.value === iso) return;
    i.value = iso;
    for (const t of ['input', 'change']) i.dispatchEvent(new Event(t, { bubbles: true }));
  };
  const ouvrir = (i) => {
    if (pop) { const meme = inp === i; fermer(); if (meme) return; }
    if (i.disabled || i.readOnly) return;
    inp = i;
    const depart = i.value || (i.min && i.min > D.today() ? i.min : i.max && i.max < D.today() ? i.max : D.today());
    cible = depart;
    pop = document.createElement('div');
    pop.className = 'choix-date';
    pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Choisir une date');
    const an = Number(depart.slice(0, 4)), ans = [];
    for (let y = 2100; y >= 1900; y--) ans.push(y);
    pop.innerHTML = `<div class="cd-h"><select data-cdm aria-label="Mois">${MOIS.map((x, n) => `<option value="${n}">${esc(capitaliser(x))}</option>`).join('')}</select><select data-cdy aria-label="Année">${ans.map((y) => `<option ${y === an ? 'selected' : ''}>${y}</option>`).join('')}</select></div>
      <div class="cd-j">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<span>${x}</span>`).join('')}</div><div class="cd-l"></div>
      <div class="cd-p"><button type="button" class="link-btn small" data-cdx ${i.value && !i.required ? '' : 'hidden'}>Effacer</button><span style="flex:1"></span><button type="button" class="link-btn small" data-cda ${permis(D.today()) ? '' : 'hidden'}>Aujourd’hui</button></div>`;
    document.body.appendChild(pop);
    liste = pop.querySelector('.cd-l');
    const r = i.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    pop.style.top = (r.bottom + 4 + h <= innerHeight - 8 ? r.bottom + 4 : r.top - h - 4 >= 8 ? r.top - h - 4 : Math.max(8, innerHeight - h - 8)) + 'px';
    aller(cle(depart));
    liste.addEventListener('scroll', suite, { passive: true });
    pop.addEventListener('mousedown', (e) => { if (e.target.tagName !== 'SELECT') e.preventDefault(); });
    pop.addEventListener('click', (e) => {
      const j = e.target.closest('[data-cd]');
      if (j) return prendre(j.dataset.cd);
      if (e.target.closest('[data-cdx]')) return prendre('');
      if (e.target.closest('[data-cda]')) return prendre(D.today());
    });
    pop.addEventListener('change', (e) => { e.stopPropagation(); aller(Number(pop.querySelector('[data-cdy]').value) * 12 + Number(pop.querySelector('[data-cdm]').value)); });
  };
  const champ = (e) => (e.target instanceof HTMLInputElement && e.target.type === 'date' ? e.target : null);
  // Le calendrier de Windows ne s'ouvre plus : l'icône, à droite du champ, ouvre celui-ci
  document.addEventListener('click', (e) => {
    const i = champ(e);
    if (!i || !e.isTrusted) return;
    e.preventDefault();
    if (e.clientX >= i.getBoundingClientRect().right - 40) ouvrir(i);
  }, true);
  document.addEventListener('mousedown', (e) => { if (pop && !pop.contains(e.target) && e.target !== inp) fermer(); }, true);
  document.addEventListener('scroll', (e) => { if (pop && !pop.contains(e.target)) fermer(); }, true);
  window.addEventListener('resize', fermer);
  document.addEventListener('keydown', (e) => {
    const i = champ(e);
    if (!pop) {
      if (i && ((e.altKey && e.key === 'ArrowDown') || e.key === 'F4' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); ouvrir(i); }
      return;
    }
    const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermer(); return; }
    if (pop.contains(e.target)) return;
    if (e.key === 'Tab' || /^\d$/.test(e.key)) return fermer();
    if (pas) viser(D.addDays(cible, pas));
    else if (e.key === 'PageUp' || e.key === 'PageDown') { const k = cle(cible) + (e.key === 'PageUp' ? -1 : 1); viser(isoDe(k, Math.min(Number(cible.slice(8)), new Date(Math.floor(k / 12), k % 12 + 1, 0).getDate()))); }
    else if (e.key === 'Enter' || e.key === ' ') prendre(cible);
    else return;
    e.preventDefault(); e.stopPropagation();
  }, true);
})();
