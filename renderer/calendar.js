// Calendrier de sélection de période (2 mois affichés, semaine commençant le lundi)
class RangeCalendar {
  constructor(el, { start = null, end = null, onChange = () => {}, busy = [] } = {}) {
    this.el = el;
    this.start = start;
    this.end = end;
    this.hover = null;
    this.onChange = onChange;
    this.busy = busy; // [{debut, fin, label}] périodes déjà sous contrat pour ce titulaire
    const ref = start ? D.parse(start) : new Date();
    this.y = ref.getFullYear();
    this.m = ref.getMonth();
    this.render();
  }

  setBusy(busy) { this.busy = busy || []; this.render(); }

  set(start, end) {
    this.start = start; this.end = end;
    if (start) { const d = D.parse(start); this.y = d.getFullYear(); this.m = d.getMonth(); }
    this.render();
  }

  shift(n) {
    const d = new Date(this.y, this.m + n, 1);
    this.y = d.getFullYear(); this.m = d.getMonth();
    this.render();
  }

  pick(iso) {
    if (!this.start || this.end) { this.start = iso; this.end = null; }
    else if (iso < this.start) { this.start = iso; }
    else { this.end = iso; }
    this.render();
    this.onChange(this.start, this.end);
  }

  busyLabel(iso) {
    const b = this.busy.find((x) => iso >= x.debut && iso <= x.fin);
    return b ? b.label : null;
  }

  month(y, m) {
    const first = new Date(y, m, 1);
    const offset = (first.getDay() + 6) % 7; // lundi = 0
    const days = new Date(y, m + 1, 0).getDate();
    const today = D.today();
    const hol = D.holidays(y);
    const endPreview = this.end || (this.start && this.hover && this.hover >= this.start ? this.hover : null);
    let cells = '';
    for (let i = 0; i < offset; i++) cells += '<span class="cal-empty"></span>';
    for (let d = 1; d <= days; d++) {
      const iso = D.iso(new Date(y, m, d));
      const dow = new Date(y, m, d).getDay();
      const cls = ['cal-day'];
      if (dow === 0 || dow === 6) cls.push('we');
      if (iso === today) cls.push('today');
      if (hol[iso]) cls.push('hol');
      const vac = D.vacance(iso);
      if (vac) cls.push('vac');
      const busy = this.busyLabel(iso);
      if (busy) cls.push('busy');
      if (this.start && iso === this.start) cls.push('start');
      if (this.start && iso === this.start && !endPreview) cls.push('solo');
      if (endPreview && iso === endPreview) cls.push('end');
      if (this.start && endPreview && iso > this.start && iso < endPreview) cls.push('in');
      if (!this.end && endPreview && iso !== this.start) cls.push('preview');
      const title = [hol[iso], vac ? `Vacances scolaires (zone C) : ${vac.nom}` : null, busy ? `Déjà remplacé : ${busy}` : null].filter(Boolean).join(' · ');
      cells += `<button type="button" class="${cls.join(' ')}" data-iso="${iso}" ${title ? `title="${title}"` : ''}>${d}</button>`;
    }
    return `
      <div class="cal-month">
        <div class="cal-title">${MOIS[m]} ${y}</div>
        <div class="cal-grid">
          ${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x) => `<span class="cal-dow">${x}</span>`).join('')}
          ${cells}
        </div>
      </div>`;
  }

  render() {
    const n = new Date(this.y, this.m + 1, 1);
    this.el.innerHTML = `
      <div class="cal">
        <div class="cal-nav">
          <button type="button" class="icon-btn" data-nav="-1" title="Mois précédent">‹</button>
          <button type="button" class="link-btn" data-nav="today">Aujourd’hui</button>
          <button type="button" class="icon-btn" data-nav="1" title="Mois suivant">›</button>
        </div>
        <div class="cal-months">${this.month(this.y, this.m)}${this.month(n.getFullYear(), n.getMonth())}</div>
        <div class="cal-legend">
          <span><i class="lg lg-sel"></i>Période</span>
          <span><i class="lg lg-hol"></i>Jour férié</span>
          <span><i class="lg lg-vac"></i>Vacances scolaires (zone C)</span>
          <span><i class="lg lg-busy"></i>Déjà sous contrat</span>
        </div>
      </div>`;
    this.el.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => {
      if (b.dataset.nav === 'today') { const t = new Date(); this.y = t.getFullYear(); this.m = t.getMonth(); this.render(); }
      else this.shift(Number(b.dataset.nav));
    }));
    this.el.querySelectorAll('.cal-day').forEach((b) => {
      b.addEventListener('click', () => this.pick(b.dataset.iso));
      b.addEventListener('mouseenter', () => {
        if (this.start && !this.end) { this.hover = b.dataset.iso; this.renderHover(); }
      });
    });
  }

  // Met à jour seulement les classes de survol (évite de reconstruire le DOM)
  renderHover() {
    const endP = this.hover && this.hover >= this.start ? this.hover : null;
    this.el.querySelectorAll('.cal-day').forEach((b) => {
      const iso = b.dataset.iso;
      b.classList.toggle('end', !!endP && iso === endP);
      b.classList.toggle('in', !!endP && iso > this.start && iso < endP);
      b.classList.toggle('preview', !!endP && iso !== this.start);
      b.classList.toggle('solo', iso === this.start && !endP);
    });
  }
}
window.RangeCalendar = RangeCalendar;
