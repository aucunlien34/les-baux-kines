// Deux PC associés : un seul envoie les e-mails. L'autre lui confie les siens, et propose la reprise s'il ne répond pas.
import fs from 'node:fs'; import net from 'node:net'; import path from 'node:path';
const V = Number(process.env.LBK_VOIE) || 0, PA = 48750 + 10 * V, PB = PA + 3, SMTP = PB + 3;
process.env.LBK_HEURE = 'reelle';
process.env.LBK_PC = JSON.stringify({ LBK_ADRESSES: '10.66.0.1', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PB + 1) });
const h = await import('../harnais.mjs');
const { OUT, PORT_PC, sleep, relier, v, ok, ev, shot, lancerPc, premier, aFermer, tuer, fermerTout, bilan } = h;

// ---------- Serveur d'e-mails simulé : identifiant et mot de passe exigés ----------
const recus = [];
const smtp = net.createServer((s) => {
  let corps = null, att = '', id = '', mdp = '', a = '', tampon = '';
  const dire = (x) => s.write(x + '\r\n'), b64 = (x) => Buffer.from(x, 'base64').toString();
  s.on('error', () => {}); dire('220 essai');
  s.on('data', (d) => {
    tampon += d;
    for (let i; (i = tampon.indexOf('\r\n')) >= 0;) {
      const l = tampon.slice(0, i); tampon = tampon.slice(i + 2);
      if (corps !== null) { if (l === '.') { recus.push({ a, id, mdp, corps }); corps = null; dire('250 ok'); } else corps += l + '\n'; continue; }
      if (att === 'id') { id = b64(l); att = 'mdp'; dire('334 UGFzc3dvcmQ6'); continue; }
      if (att === 'mdp') { mdp = b64(l); att = ''; dire(mdp === 'secret-essai' ? '235 ok' : '535 refus'); continue; }
      const c = l.toUpperCase();
      if (c.startsWith('EHLO')) s.write('250-essai\r\n250 AUTH LOGIN\r\n');
      else if (c.startsWith('AUTH LOGIN')) { const x = l.split(' ')[2]; if (x) { id = b64(x); att = 'mdp'; dire('334 UGFzc3dvcmQ6'); } else { att = 'id'; dire('334 VXNlcm5hbWU6'); } }
      else if (c.startsWith('RCPT')) { a = (l.match(/<(.+)>/) || [])[1]; dire('250 ok'); }
      else if (c === 'DATA') { corps = ''; dire('354 oui'); }
      else if (c === 'QUIT') { dire('221 fin'); s.end(); } else dire('250 ok');
    }
  });
}).listen(SMTP, '127.0.0.1');

// ---------- Deuxième PC ----------
const D2 = path.join(OUT, 'pc-b'); fs.mkdirSync(D2);
aFermer.push(lancerPc({ LBK_DATA_DIR: D2, LBK_DESKTOP_DIR: path.join(D2, 'Bureau'), LBK_LAN_TCP: String(PB), LBK_LAN_UDP: String(PB + 1), LBK_ADRESSES: '10.66.0.2', LBK_LAN_ANNOUNCE: '127.0.0.1:' + (PA - 1), WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT_PC + 2}` }));
const pret = async (x) => { for (let i = 0; i < 100; i++) { if (await x("typeof AG !== 'undefined' && !!AG && !!document.querySelector('#tuiles')") === true) return; await sleep(200); } };
const B = await relier(PORT_PC + 2, (x) => x.url.includes('lesbauxkines')); await pret(B.evaluer);
const eb = B.evaluer, okb = (e, x) => ok(e, x, eb);
const attendre = async (qui, e, s) => { for (let i = 0; i < s * 4; i++) { if (await qui(e) === true) return i / 4; await sleep(250); } return -1; };
const clicB = (s) => eb(`[...document.querySelectorAll('.overlay:not([hidden]) button')].filter(b=>b.innerText.trim()===${JSON.stringify(s)}).pop().click()`);
const question = "!!document.querySelector('.overlay:not([hidden])') && /Reprendre l’envoi depuis cet ordinateur/.test([...document.querySelectorAll('.overlay:not([hidden])')].pop().innerText)";

// ---------- Réglage d'avant la 2.24.0 sur le premier PC : repris tel quel ----------
await ev(`(async()=>{await api.secretSet('smtp','secret-essai');S.data.settings.rappels={...rpReglages(),mail:true,sms:false,heure:'23:59',delai:1};S.data.settings.rappelsMail={actif:true,host:'127.0.0.1',port:${SMTP},ssl:false,user:'cabinet',from:'cabinet@example.com',fromNom:'',noreply:true};await persist()})()`);
const pin = await ev('api.lanStartPairing()');
await eb(`api.lanPair('127.0.0.1', ${PA}, '${pin}').then(() => apresAssociation()).then(() => 1)`);
await ev('majLanStatus().then(() => synchroniser()).then(() => 1)');
v(await attendre(eb, "AG.rdv.length > 100 && rpReglages().mail === true", 30) >= 0, 'données recopiées sur le deuxième PC');
v(await attendre(eb, "rpCompte().host === '127.0.0.1' && rpCompte().user === 'cabinet'", 15) >= 0, 'compte e-mail recopié sur le deuxième PC');
v(await attendre(eb, "api.secretHas('smtp')", 10) >= 0, 'mot de passe recopié avec lui');
v(!JSON.stringify([fs.readFileSync(path.join(D2, 'les-baux-kines-data.json'), 'utf8'), await eb('JSON.stringify(S.data.settings)')]).includes('secret-essai'), 'mot de passe absent des données et de l’interface');
await ok('rpCompte().actif === true && mpcAutre() === null', 'le premier PC reste celui qui envoie');
await okb('rpCompte().actif === false && !!mpcAutre()', 'le deuxième sait que l’autre envoie');
await eb("void ouvrirRappels('compte')"); await sleep(600);
await okb("!$('#rpActif').checked && /Envoyer les e-mails depuis cet ordinateur/.test($('#rpActif').closest('label').innerText) && /actuellement/.test($('#rpActif').closest('label').innerText)", 'option décochée, avec le PC actuel');
await B.photo('1-option'); await eb('while(fenHaut())fenHaut().close()');

// ---------- Envoi manuel sur le deuxième PC : confié au premier ----------
await eb("void (window.zEnv=0,window.zVrai=api.mailSend,api.mailSend=(o)=>{zEnv++;return zVrai(o)},window.zNotifs=[],api.notifier=async(t,x)=>{zNotifs.push(t+' '+x)})");
const pid = await eb("AG.patients.find(p=>rpMailOk(p.email)).id");
const envoyer = (t) => eb(`rpEnvoyerListe(agPatient('${pid}'),'cabinetMail','${t}','Test').then(r=>r.message,e=>'KO '+e.message)`);
const r1 = await envoyer('Essai un');
v(/^E-mail envoyé/.test(r1) || r1, 'e-mail demandé sur le deuxième PC : envoyé');
v(recus.length === 1 && recus[0].mdp === 'secret-essai' && await eb('zEnv') === 0, 'parti une seule fois, par le premier PC');

// ---------- L'option change de PC ----------
await eb("void ouvrirRappels('compte')"); await sleep(600);
await eb("(()=>{const c=$('#rpActif');c.checked=true;c.dispatchEvent(new Event('change',{bubbles:true}));document.querySelector('.overlay:not([hidden]) footer [data-ok]').click()})()");
v(await attendre(ev, "rpCompte().actif === false && !!mpcAutre()", 20) >= 0, 'cochée sur le deuxième PC : décochée sur le premier');
await okb('rpCompte().actif === true', 'le deuxième PC envoie'); await eb('while(fenHaut())fenHaut().close()');
await ev("void ouvrirRappels('compte')"); await sleep(600); await ok("!$('#rpActif').checked", 'case décochée dans la fenêtre du premier PC');
await ev("(()=>{const c=$('#rpActif');c.checked=true;document.querySelector('.overlay:not([hidden]) footer [data-ok]').click()})()");
v(await attendre(eb, "rpCompte().actif === false", 20) >= 0, 'reprise par le premier PC : décochée sur le deuxième'); await fermerTout();

// ---------- Panne nette du premier PC : envoi manuel ----------
tuer(premier.pid); await sleep(800);
await eb("void (AGX.sons = 0, window.zR = '', rpEnvoyerListe(agPatient('" + pid + "'),'cabinetMail','Essai deux','Test').then(r=>{zR=r.message},e=>{zR='KO '+e.message}))");
v(await attendre(eb, question, 15) >= 0, 'premier PC en panne : reprise proposée aussitôt');
const nomA = await eb('mpcAutre().name'), txt = await eb("[...document.querySelectorAll('.overlay:not([hidden])')].pop().innerText.replace(/\\s+/g,' ')");
v(txt.includes(`L’ordinateur ${nomA} ne répond pas. Les e-mails ne seront pas envoyés. Reprendre l’envoi depuis cet ordinateur ?`) || txt, 'texte de la question');
await okb("AGX.sons === 1 && !!agAudio && agAudio.state === 'running'", 'avec un son'); await B.photo('2-question');
await clicB('Ne pas envoyer'); await sleep(500);
v(/^KO E-mail non envoyé : l’ordinateur .* ne répond pas\.$/.test(await eb('zR')) || await eb('zR'), 'refus : e-mail non envoyé, et dit');
v(recus.length === 1 && await eb("AG.envois.filter(e=>e.texte==='Essai deux').length") === 0, 'refus : rien n’est parti, rien de noté');

// ---------- À l'heure des rappels : proposé sans rien toucher ----------
await eb("(async()=>{S.data.settings.rappels={...rpReglages(),heure:'00:00',delai:6};await persist()})()");
const prevus = await eb("rpAEnvoyer('mail').filter(x=>!x.fait&&x.contact).length");
v(prevus > 0 || prevus, `rappels par e-mail en attente (${prevus})`);
v(await attendre(eb, question, 100) >= 0, 'heure des rappels : reprise proposée toute seule');
await okb("zNotifs.some(x=>/E-mails non envoyés/.test(x))", 'et notification Windows');
v(recus.length === 1, 'rien ne part avant la réponse');
await clicB('Ne pas envoyer'); await sleep(400); await eb('rpTournee().then(()=>1)'); await sleep(600);
v(await eb(question) !== true, 'refusée : pas reposée le même jour');
await eb("(()=>{RPT.cat='mail';ouvrirRappels('liste')})()"); await sleep(600); await eb("document.querySelector('[data-rpc=mail]').click()"); await sleep(400);
await okb("/ne répond pas/.test($('#rpListe .notice').innerText) && !!$('[data-mailici]')", 'fenêtre Rappels : état et bouton de reprise'); await B.photo('3-rappels');

// ---------- Reprise ----------
await eb("$('[data-mailici]').click()");
v(await attendre(eb, "rpCompte().actif && rpAEnvoyer('mail').every(x=>x.fait||!x.contact)", 60) >= 0, 'reprise acceptée : tous les rappels partent');
v(recus.length === 1 + prevus && recus.every((x) => x.mdp === 'secret-essai') || `${recus.length} / ${1 + prevus}`, 'chacun une seule fois, avec le mot de passe recopié');
await eb('while(fenHaut())fenHaut().close()');
v(/^E-mail envoyé/.test(await envoyer('Essai trois')), 'envoi manuel : sans question');

// ---------- Retour du premier PC ----------
aFermer.push(lancerPc());
const A2 = await relier(PORT_PC, (x) => x.url.includes('lesbauxkines')); await pret(A2.evaluer);
v(await attendre(A2.evaluer, "rpCompte().actif === false && !!mpcAutre()", 40) >= 0, 'premier PC de retour : option décochée');
v(await attendre(A2.evaluer, "rpAEnvoyer('mail').every(x=>x.fait||!x.contact)", 20) >= 0, 'il sait ce qui est parti');
const total = recus.length; await sleep(22000); await A2.evaluer('rpTournee().then(()=>1)'); await sleep(800);
v(recus.length === total, 'aucun e-mail en double');
v(B.erreurs.length === 0 || B.erreurs.join('\n'), 'aucune erreur JavaScript sur le deuxième PC');
v(A2.erreurs.length === 0 || A2.erreurs.join('\n'), 'aucune erreur JavaScript au retour du premier');
smtp.close();
bilan();
