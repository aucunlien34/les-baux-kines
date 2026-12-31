// Pont entre l'interface et l'hôte Windows (WebView2) : expose window.api
(function () {
  const wv = window.chrome && window.chrome.webview;
  const pending = new Map();
  let seq = 0;
  if (wv) {
    wv.addEventListener('message', (e) => {
      const m = typeof e.data === 'string' ? JSON.parse(e.data) : e.data;
      // Évènement de l'hôte (synchronisation réseau…) : « lbk:<nom> » sur window
      if (m.event) { window.dispatchEvent(new CustomEvent('lbk:' + m.event, { detail: m.data })); return; }
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.ok) p.resolve(m.result); else p.reject(new Error(m.error || 'Erreur'));
    });
  }
  const call = (cmd, args) => new Promise((resolve, reject) => {
    if (!wv) return reject(new Error('Application à ouvrir avec « Les Baux Kinés.exe »'));
    const id = ++seq;
    pending.set(id, { resolve, reject });
    wv.postMessage({ id, cmd, args: args === undefined ? null : args });
  });
  // Message accompagné d'objets File (fichiers glissés) : l'hôte en reçoit les chemins
  const callAvecFichiers = (cmd, fichiers) => new Promise((resolve, reject) => {
    if (!wv || !wv.postMessageWithAdditionalObjects) return reject(new Error('Glisser-déposer indisponible : utilisez « Choisir des fichiers… ».'));
    const id = ++seq;
    pending.set(id, { resolve, reject });
    wv.postMessageWithAdditionalObjects({ id, cmd, args: null }, fichiers);
  });
  window.api = {
    loadData: async () => { const s = await call('data:load'); return s ? JSON.parse(s) : null; },
    saveData: (d) => call('data:save', JSON.stringify(d, null, 2)),
    exportData: (d) => call('data:export', JSON.stringify(d, null, 2)),
    backupList: () => call('backup:list'),
    backupNow: () => call('backup:now'),
    backupRestore: (nom) => call('backup:restore', nom),
    importData: async () => { const s = await call('data:import'); return s ? JSON.parse(s) : null; },
    info: () => call('app:info'),
    chooseDir: (o) => call('dialog:chooseDir', o || {}),
    openPath: (p) => call('shell:openPath', p),
    showItem: (p) => call('shell:showItem', p),
    exists: (p) => call('fs:exists', p),
    listPdf: (dirs, depth) => call('fs:listPdf', { dirs, depth }),
    resolvePath: (o) => call('path:resolve', o),
    generatePdf: (o) => call('pdf:generate', o),
    pickFile: (o) => call('dialog:pickFile', o || {}),
    mkdirs: (dirs) => call('fs:mkdirs', dirs),
    copyInto: (o) => call('fs:copyInto', o),
    createShortcut: () => call('app:shortcut'),
    checkUpdate: () => call('update:check'),
    vacancesFetch: () => call('vacances:fetch'),
    installUpdate: (u) => call('update:install', u),
    openUrl: (u) => call('app:openUrl', u),
    manuel: (f) => call('app:manuel', f),
    mailApp: () => call('app:mailApp'),
    dossierPP: (dir) => call('app:dossierPP', dir || ''),
    setTray: (actif) => call('app:setTray', !!actif),
    quit: () => call('app:quit'),
    // Passe-plat (fichiers envoyés en flux à un PC associé)
    fluxEnvoyer: (o) => call('flux:envoyer', o),
    fluxAnnuler: (transfert) => call('flux:annuler', { transfert }),
    pickFiles: (o) => call('dialog:pickFiles', o || {}),
    fileInfos: (chemins) => call('fs:infos', chemins),
    listerDossier: (chemin) => call('fs:lister', { chemin }),
    depot: (fichiers) => callAvecFichiers('fs:depot', fichiers),
    autostart: (actif) => call('app:autostart', actif === undefined ? null : !!actif), // sans argument : état actuel

    pleinEcran: (oui) => call('app:pleinEcran', !!oui),
    copyText: (t) => call('app:copy', t),
    syncRead: (dir) => call('sync:read', { dir }),
    syncWrite: (dir, content) => call('sync:write', { dir, content }),
    lanStatus: () => call('lan:status'),
    lanStartPairing: () => call('lan:startPairing'),
    lanStopPairing: () => call('lan:stopPairing'),
    lanAnnounce: () => call('lan:announce'),
    lanFirewall: () => call('lan:firewall'),
    lanPair: (addr, port, pin) => call('lan:pair', { addr, port: String(port || ''), pin }),
    lanUnpair: (id) => call('lan:unpair', { id }),
    lanSync: (id, payload) => call('lan:sync', { id, payload }),
    lanMail: (id, mail) => call('lan:mail', { id, mail }),
    lanSms: (id, o) => call('lan:sms', { id, o }),
    lanCompte: (id, compte) => call('lan:compte', { id, compte }),
    lanReply: (req, payload, error) => call('lan:reply', { req, payload, error: error || '' }),
    mobileStartPairing: () => call('mobile:startPairing'),
    mobileStopPairing: () => call('mobile:stopPairing'),
    mobileList: () => call('mobile:list'),
    mobileReveil: () => call('mobile:reveil'),
    notifier: (titre, texte, erreur) => call('notifier', { titre, texte: texte || '', erreur: erreur ? '1' : '' }),
    mobileReliee: () => call('mobile:reliee'),
    mobileRemove: (id) => call('mobile:remove', { id }),
    mobileSetPhones: (liste) => call('mobile:setPhones', liste),
    deposerBureau: (o) => call('bureau:deposer', o),
    // Agenda des rendez-vous (fichier séparé), import, Tailscale, maintien en éveil
    agendaLoad: () => call('agenda:load'),
    agendaSave: (txt) => call('agenda:save', txt),
    agendaArchiver: (annee, listes) => call('agenda:archiver', { annee: String(annee), json: JSON.stringify(listes) }),
    agendaArchive: async (annee) => { const s = await call('agenda:archive', { annee: String(annee) }); return s ? JSON.parse(s) : null; },
    agendaArchives: () => call('agenda:archives'),
    pickImport: () => call('dialog:pickImport'),
    icalLire: (url) => call('ical:lire', { url }),
    lireTexte: (chemin) => call('fs:lireTexte', { chemin }),
    tailscale: () => call('tailscale:etat'),
    relaisEtat: () => call('relais:etat'),
    relaisRegler: (actif, jeton) => call('relais:regler', { actif: actif ? '1' : '', jeton: jeton || '' }),
    relaisOublier: (actif) => call('relais:oublier', { actif: actif ? '1' : '' }),
    relaisVerifier: (domaine) => call('relais:verifier', { domaine }),
    eveil: (actif) => call('app:eveil', !!actif),
    mailSend: (o) => call('mail:send', o),
    pushSend: (o) => call('push:send', o),
    secretSet: (nom, valeur) => call('secret:set', { nom, valeur }),
    secretHas: (nom) => call('secret:has', { nom }),
  };
})();
