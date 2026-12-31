// Messagerie interne du cabinet : secrétariat et kinés titulaires, sur les PC et sur l'appli mobile.
// Conversations : « Tout le cabinet » (tous les participants) et une conversation par paire (secrétariat ↔ kiné, kiné ↔ kiné).
// Les messages sont rangés dans l'agenda (AG.messages, AG.lus) : même fichier, même synchronisation entre PC,
// même archivage automatique au bout d'un an. Rien ne passe par Internet (sauf le réseau privé Tailscale des téléphones).
'use strict';

const MSG_TOUS = 'tous';
function msgParticipants() {
  return [{ id: 'secretariat', nom: agSecretariat(), court: agSecretariat(), couleur: '#6b655c' },
    ...P.list('titulaire', { court: true }).map((t) => ({ id: t.id, nom: nomCourt(t), court: nomCourt(t), couleur: couleurTitulaire(t.id) }))];
}
const msgConvId = (a, b) => [a, b].sort().join('~');
const msgNom = (id) => { const p = msgParticipants().find((x) => x.id === id); return p ? p.nom : 'Ancien participant'; };
const msgCouleur = (id) => { const p = msgParticipants().find((x) => x.id === id); return p ? p.couleur : '#999'; };
function msgConvs(moi) {
  const autres = msgParticipants().filter((p) => p.id !== moi);
  return [{ id: MSG_TOUS, nom: 'Tout le cabinet', couleur: '#2f6f73' }, ...autres.map((p) => ({ id: msgConvId(moi, p.id), nom: p.nom, couleur: p.couleur, avec: p.id }))];
}
const msgDe = (conv) => AG.messages.filter((m) => m.conv === conv).sort((a, b) => a.le.localeCompare(b.le));
const msgLu = (conv, qui) => { const l = AG.lus.find((x) => x.id === conv + '|' + qui); return l ? l.le : ''; };
const msgNonLus = (conv, moi) => { const lu = msgLu(conv, moi); return AG.messages.filter((m) => m.conv === conv && m.de !== moi && m.le > lu).length; };
const msgTotal = (moi) => msgConvs(moi).reduce((s, c) => s + msgNonLus(c.id, moi), 0);

async function msgMarquerLu(conv, qui) {
  if (!msgNonLus(conv, qui)) return false;
  const id = conv + '|' + qui, now = agNow();
  const l = AG.lus.find((x) => x.id === id);
  if (l) Object.assign(l, { le: now, maj: now }); else AG.lus.push({ id, conv, qui, le: now, maj: now });
  await agEnregistrer();
  return true;
}
async function msgEnvoyer(conv, de, texte) {
  const t = String(texte || '').trim();
  if (!t) return null;
  if (t.length > 4000) throw new Error('Message trop long.');
  const now = agNow();
  const m = { id: 'ms' + uid(), conv, de, texte: t, le: now, maj: now };
  AG.messages.push(m);
  const id = conv + '|' + de, l = AG.lus.find((x) => x.id === id);
  if (l) Object.assign(l, { le: now, maj: now }); else AG.lus.push({ id, conv, qui: de, le: now, maj: now });
  await agEnregistrer();
  return m;
}
const msgHeure = (iso) => { const d = new Date(iso); return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
const msgJour = (iso) => { const d = D.iso(new Date(iso)); return d === D.today() ? 'Aujourd’hui' : d === D.addDays(D.today(), -1) ? 'Hier' : capitaliser(D.long(d)); };

// ---------------- Écran Messagerie (PC) ----------------
const MSGV = { conv: MSG_TOUS };
function renderMessages(main) {
  if (!AG) { main.innerHTML = '<div class="page"><p class="muted">Chargement…</p></div>'; return; }
  const moi = agMoi();
  const convs = msgConvs(moi);
  if (!convs.some((c) => c.id === MSGV.conv)) MSGV.conv = MSG_TOUS;
  const conv = convs.find((c) => c.id === MSGV.conv);
  const liste = msgDe(conv.id);
  let jour = '';
  main.innerHTML = `
    <div class="page msg-page">
      <div class="msg-cote">
        <label class="field msg-moi"><span>Ce PC écrit en tant que</span>
          <select id="msgMoi">${msgParticipants().map((p) => `<option value="${esc(p.id)}" ${p.id === moi ? 'selected' : ''}>${esc(p.nom)}</option>`).join('')}</select></label>
        ${convs.map((c) => {
          const n = msgNonLus(c.id, moi), der = msgDe(c.id).pop();
          return `<button class="msg-conv ${c.id === conv.id ? 'on' : ''}" data-conv="${esc(c.id)}" style="--c:${c.couleur}"><i></i>${avImg(c.avec, 34)}<span class="msg-conv-t"><b>${esc(c.nom)}</b>
            <span class="muted small">${der ? esc((der.de === moi ? 'Vous : ' : c.id === MSG_TOUS ? msgNom(der.de).split(' ')[0] + ' : ' : '') + der.texte.slice(0, 60)) : 'Aucun message'}</span></span>
            ${n ? `<span class="msg-nb">${n}</span>` : der ? `<span class="muted small">${esc(D.iso(new Date(der.le)) === D.today() ? msgHeure(der.le) : D.short(D.iso(new Date(der.le))))}</span>` : ''}</button>`;
        }).join('')}
      </div>
      <div class="msg-fil">
        <div class="msg-titre" style="--c:${conv.couleur}">${avImg(conv.avec, 30)}<b>${esc(conv.nom)}</b> <span class="muted small">${conv.id === MSG_TOUS ? msgParticipants().map((p) => p.court).join(', ') : 'conversation privée'}</span></div>
        <div class="msg-liste" id="msgListe">${liste.length ? liste.map((m) => {
          const j = msgJour(m.le), sep = j !== jour ? `<div class="msg-jour">${esc(j)}</div>` : '';
          jour = j;
          const mien = m.de === moi;
          return `${sep}<div class="msg ${mien ? 'mien' : ''}" style="--c:${msgCouleur(m.de)}">${mien ? '' : `<span class="msg-de">${avImg(m.de, 22)}${esc(msgNom(m.de))}</span>`}<div class="msg-txt">${esc(m.texte)}</div><span class="msg-h">${esc(msgHeure(m.le))}</span></div>`;
        }).join('') : '<div class="muted msg-vide">Aucun message pour l’instant.</div>'}</div>
        <div class="msg-saisie"><textarea id="msgTxt" rows="2" placeholder="Écrire à ${esc(conv.nom)}… (Entrée pour envoyer, Maj+Entrée pour aller à la ligne)"></textarea><button class="btn primary" id="msgEnv">Envoyer</button></div>
      </div>
    </div>`;
  const l = $('#msgListe', main); l.scrollTop = l.scrollHeight;
  $$('[data-conv]', main).forEach((b) => b.onclick = () => { MSGV.conv = b.dataset.conv; render(); });
  $('#msgMoi', main).onchange = async (e) => { S.data.settings.messagerieMoi = e.target.value; await persist(); majBadgeMessages(); render(); };
  const txt = $('#msgTxt', main);
  const envoyer = async () => {
    try { if (await msgEnvoyer(conv.id, moi, txt.value)) { render(); setTimeout(() => { const t = $('#msgTxt'); if (t) t.focus(); }, 20); } } catch (e) { toast(e.message, 'err'); }
  };
  $('#msgEnv', main).onclick = envoyer;
  txt.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envoyer(); } };
  setTimeout(() => txt.focus(), 30);
  msgMarquerLu(conv.id, moi).then((ch) => { if (ch) majBadgeMessages(); });
}

// Pastille du nombre de messages non lus (barre du haut) ; notifier = annonce des nouveaux messages
let msgDernierTotal = -1;
function majBadgeMessages(notifier = false) {
  if (!AG || !S.data) return;
  const moi = agMoi(), n = msgTotal(moi);
  const b = $('#topnav [data-nav="messages"]');
  if (b) {
    let p = $('.nav-nb', b);
    if (!p) { p = document.createElement('span'); p.className = 'nav-nb'; b.appendChild(p); }
    p.textContent = n > 99 ? '99+' : String(n);
    p.hidden = !n;
  }
  if (notifier && n > msgDernierTotal && msgDernierTotal >= 0 && S.view !== 'messages') {
    const m = AG.messages.filter((x) => x.de !== moi && msgConvs(moi).some((c) => c.id === x.conv)).sort((a, c) => c.le.localeCompare(a.le))[0];
    if (m) toast(`💬 ${msgNom(m.de)} : ${m.texte.slice(0, 80)}`, '', [['Lire', () => { MSGV.conv = m.conv; go('messages'); }]]);
  }
  if (notifier && S.view === 'messages' && !document.querySelector('.overlay:not([hidden])')) render();
  msgDernierTotal = n;
}

// ---------------- Appli mobile ----------------
function messagerieMobile(d) {
  const parts = msgParticipants();
  const moi = d.moi;
  if (d.action !== 'msgParticipants' && !parts.some((p) => p.id === moi)) throw new Error('Choisissez qui vous êtes dans la messagerie.');
  const versMobile = (m) => ({ id: m.id, de: m.de, nom: msgNom(m.de), couleur: msgCouleur(m.de), texte: m.texte, le: m.le, jour: msgJour(m.le), heure: msgHeure(m.le), mien: m.de === moi });
  switch (d.action) {
    case 'msgParticipants': return { participants: parts };
    case 'msgListe': {
      const convs = msgConvs(moi).map((c) => { const der = msgDe(c.id).pop(); return { ...c, nonLus: msgNonLus(c.id, moi), dernier: der ? versMobile(der) : null }; });
      return { participants: parts, convs, total: convs.reduce((s, c) => s + c.nonLus, 0), rdvJour: jmNb(moi === 'secretariat' ? '' : moi) };
    }
    case 'msgConv': {
      const c = msgConvs(moi).find((x) => x.id === d.conv);
      if (!c) throw new Error('Conversation inconnue.');
      const l = msgDe(c.id).slice(-150).map(versMobile);
      msgMarquerLu(c.id, moi).then((ch) => { if (ch) majBadgeMessages(); });
      return { conv: c, messages: l };
    }
    case 'msgEnvoyer': {
      const c = msgConvs(moi).find((x) => x.id === d.conv);
      if (!c) throw new Error('Conversation inconnue.');
      return msgEnvoyer(c.id, moi, d.texte).then(() => {
        majBadgeMessages(true);
        if (S.view === 'messages' && !document.querySelector('.overlay:not([hidden])')) render();
        return { ok: true, messages: msgDe(c.id).slice(-150).map(versMobile) };
      });
    }
    default: throw new Error('Requête de messagerie inconnue.');
  }
}
