// Les Baux Kinés — photo d'un kiné : importée, recentrée et réduite ici (192 px), gardée dans sa fiche et partagée entre les PC.
// Montrée sur le planning, les Chroniques, l'annuaire, la messagerie et l'appli mobile ; jamais sur un contrat ni dans un message à un patient.
'use strict';

const AV_TAILLE = 192, AV_VUE = 300;
const avOk = (s) => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]{100,120000}$/.test(s || '');
const avSrc = (id) => { const p = P.get(id); return p && avOk(p.avatar) ? p.avatar : ''; };
// Rien sans photo : l'écran reste comme avant
const avImg = (id, taille = 30) => { const s = avSrc(id); return s ? `<img class="av" src="${s}" alt="" draggable="false" style="width:${taille}px;height:${taille}px;--c:${couleurTitulaire(id)}">` : ''; };

function avLire(fichier) {
  return new Promise((ok, non) => {
    const l = new FileReader(), i = new Image(), rate = () => non(new Error('Image illisible : choisissez une photo JPG ou PNG.'));
    i.onload = () => (i.naturalWidth && i.naturalHeight ? ok(i) : rate());
    i.onerror = l.onerror = rate;
    l.onload = () => { i.src = l.result; }; // adresse « data: » : les seules images permises par la page
    l.readAsDataURL(fichier);
  });
}
// Recadrage : glisser pour déplacer, molette ou curseur pour agrandir (flèches, + et − au clavier). Rend la photo, ou '' si abandonné
function avRecadrer(img, depart) {
  return new Promise((rendre) => {
    let val = null;
    const base = AV_VUE / Math.min(img.naturalWidth, img.naturalHeight), e = depart ? { ...depart } : { z: 1, x: img.naturalWidth / 2, y: img.naturalHeight / 2 };
    const m = modal({ title: 'Recentrer la photo', boite: true, onClose: () => rendre(val),
      body: `<div class="av-ed"><canvas width="${AV_VUE}" height="${AV_VUE}" tabindex="0" aria-label="Photo : glisser pour la déplacer"></canvas><label>${ico('loupe', 18)}<input type="range" min="1" max="5" step="0.01" aria-label="Agrandir"></label></div>`,
      footer: '<button class="btn" data-centre>Centrer</button><span style="flex:1"></span><button class="btn" data-c>Annuler</button><button class="btn primary" data-ok>Utiliser</button>' });
    const cv = $('canvas', m.el), r = $('input', m.el), g = cv.getContext('2d');
    // e.x, e.y : point de la photo placé au centre ; la photo couvre toujours tout le cadre
    const borner = () => { e.z = Math.max(1, Math.min(5, e.z)); const d = AV_VUE / 2 / (base * e.z); e.x = Math.max(d, Math.min(img.naturalWidth - d, e.x)); e.y = Math.max(d, Math.min(img.naturalHeight - d, e.y)); };
    const peindre = (c, t) => { const k = base * e.z * t / AV_VUE; c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, t, t); c.drawImage(img, t / 2 - e.x * k, t / 2 - e.y * k, img.naturalWidth * k, img.naturalHeight * k); };
    const dessiner = () => {
      borner(); peindre(g, AV_VUE); r.value = e.z;
      g.save(); g.fillStyle = 'rgba(20, 25, 30, .55)'; g.beginPath(); g.rect(0, 0, AV_VUE, AV_VUE); g.moveTo(AV_VUE - 2, AV_VUE / 2); g.arc(AV_VUE / 2, AV_VUE / 2, AV_VUE / 2 - 2, 0, 2 * Math.PI); g.fill('evenodd'); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(AV_VUE / 2, AV_VUE / 2, AV_VUE / 2 - 2, 0, 7); g.stroke(); g.restore();
    };
    const bouger = (dx, dy) => { const k = base * e.z * cv.getBoundingClientRect().width / AV_VUE; e.x -= dx / k; e.y -= dy / k; dessiner(); };
    cv.onpointerdown = (d) => { d.preventDefault(); cv.focus(); cv.setPointerCapture(d.pointerId); let x = d.clientX, y = d.clientY; cv.onpointermove = (p) => { bouger(p.clientX - x, p.clientY - y); x = p.clientX; y = p.clientY; }; };
    cv.onpointerup = cv.onpointercancel = () => { cv.onpointermove = null; };
    cv.addEventListener('wheel', (w) => { w.preventDefault(); e.z *= w.deltaY < 0 ? 1.08 : 1 / 1.08; dessiner(); }, { passive: false });
    cv.onkeydown = (k) => { const d = { ArrowLeft: [8, 0], ArrowRight: [-8, 0], ArrowUp: [0, 8], ArrowDown: [0, -8] }[k.key]; if (d) bouger(...d); else if (k.key === '+' || k.key === '-') { e.z *= k.key === '+' ? 1.08 : 1 / 1.08; dessiner(); } else return; k.preventDefault(); };
    r.oninput = () => { e.z = Number(r.value); dessiner(); };
    $('[data-centre]', m.el).onclick = () => { Object.assign(e, { z: 1, x: img.naturalWidth / 2, y: img.naturalHeight / 2 }); dessiner(); };
    $('[data-c]', m.el).onclick = () => m.close();
    $('[data-ok]', m.el).onclick = () => { const c = document.createElement('canvas'); c.width = c.height = AV_TAILLE; peindre(c.getContext('2d'), AV_TAILLE); const s = c.toDataURL('image/jpeg', .86); val = avOk(s) ? { photo: s, cadre: { ...e } } : null; if (!val) toast('Cette photo n’a pas pu être préparée.', 'err'); m.close(); };
    dessiner();
  });
}
// Champ « Photo » de la fiche d'un kiné ; p : copie en cours de modification
const avChampHTML = () => `<div class="field full"><span>Photo</span><div class="av-champ"><span class="av-vide" data-avvue></span><label class="btn sm">Importer une photo…<input type="file" accept="image/*" hidden data-avfichier></label><button type="button" class="btn sm" data-avcadre hidden>Recentrer…</button><button type="button" class="btn sm danger" data-avsuppr>Supprimer</button></div></div>`;
function avChampLier(el, p, fen) {
  let img = null, cadre = null;
  const voir = () => { $('[data-avvue]', el).innerHTML = avOk(p.avatar) ? `<img class="av" src="${p.avatar}" alt="Photo" style="width:72px;height:72px;--c:${p.role === 'titulaire' ? couleurTitulaire(p.id) : 'var(--line)'}">` : ico('patient', 34); $('[data-avsuppr]', el).hidden = !p.avatar; $('[data-avcadre]', el).hidden = !img || !p.avatar; };
  const recadrer = async () => { const x = await avRecadrer(img, cadre); if (!x) return; p.avatar = x.photo; cadre = x.cadre; if (fen) fen.sale = true; voir(); };
  $('[data-avfichier]', el).onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { img = await avLire(f); cadre = null; } catch (x) { return toast(x.message, 'err'); } await recadrer(); };
  $('[data-avcadre]', el).onclick = recadrer;
  $('[data-avsuppr]', el).onclick = () => { p.avatar = ''; img = null; if (fen) fen.sale = true; voir(); };
  voir();
}
