// Un SMS n'est réglé qu'à l'accusé de réception ; remise inconnue après 2 h ; alerte si plus rien n'arrive ; rappel en un seul SMS.
const { ev, ok, shot, sleep, bilan, clic } = await import('../harnais.mjs');
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];S.data.absences=[];S.data.settings.agenda={...S.data.settings.agenda,horaires:{},creneaux:[],jours:[0,1,2,3,4,5,6]};
window.K=agPraticiens().map(t=>t.id);window.DM=D.addDays(D.today(),1);window.R=(id)=>AG.rdv.find(r=>r.id===id);window.ilya=(mn)=>new Date(Date.now()-mn*60000).toISOString();
for(let i=0;i<8;i++){AG.patients.push({id:'q'+i,nom:'ESSAI'+i,prenom:'P',civilite:'Mme',tel:'061200010'+i,tel2:'',email:'',maj:agNow()});AG.rdv.push({id:'q'+i,praticienId:K[0],patientId:'q'+i,type:'',date:DM,heure:agHm(540+i*15),duree:15,materiels:[],motif:'',note:'',statut:'',creeLe:'2026-01-01T08:00:00Z',creePar:'Secrétariat',maj:agNow()})}
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1,smsHeure:'00:00',smsSoir:'',tel:'0465710000'};agIndex();await persist();await agEnregistrer();
window.tel=(d)=>rappelsMobile({client:'android',...d});window.liste=()=>tel({action:'rappelsSms',version:'1.13',sims:1,cartes:[{p:1,nom:'Opérateur A',ok:true}]}).liste;
window.partir=async(id)=>{const x=liste().find(y=>y.id===id);await tel({action:'rappelSmsFait',id,ref:'r'+id,sim:1});await tel({action:'rappelSmsStatut',id,statut:'envoye',sim:1,cle:x.cle});return x.cle};window.ligne=(id)=>rpTaches().find(x=>x.cle==='sms|'+id);window.archive=(id)=>rpHistorique(7).find(x=>(x.r||x.envoi).id===id)})()`);
// ---------- Texte ----------
await ok("liste().length===8&&liste().every(x=>rpNbSms(x.texte)===1&&/^Bonjour Mme ESSAI/.test(x.texte)&&/En cas d'imprévu : /.test(x.texte))||liste()[0].texte", 'rappel proposé : un seul SMS');
await ok(`(()=>{const l=['mercredi','x'].flatMap(()=>[['Mme','DE LA FONTAINE-MARTINEZ DUPRÉ']]).map(([c,n])=>rpTexte(RP_SMS,{date:'2026-09-30',heure:'10:15',praticienId:K[0],patientId:'',_p:{civilite:c,nom:n}}));return l.every(t=>rpNbSms(t)===1)||l[0]})()`, 'nom long : toujours un seul SMS');
await ok("(()=>{const t=rpTexte(RP_SMS,{date:DM,heure:'10:15',praticienId:K[0],_p:{civilite:'Mme',nom:'Ençel-Prêt'}});return rpNbSms(t)===1&&RP_GSM.test(t)&&/PRET/.test(t)||t})()", 'nom accentué : un seul SMS');
await ok("(()=>{const t=rpTexte(RP_SMS,R('q0'),{...rpReglages(),tel:''});return !/imprévu|:\\s*\\./i.test(t)&&/\\. Les Baux/.test(t)||t})()", 'sans téléphone du cabinet : tournure retirée');
await ok("(()=>{const s=S.data.settings.rappels,g=s.modeleSms,x=RP_SMS_ANCIENS.map(m=>{s.modeleSms=m;return rpReglages().modeleSms===RP_SMS});s.modeleSms='Perso {heure}';x.push(rpReglages().modeleSms==='Perso {heure}');s.modeleSms=g;return x.every(Boolean)})()", 'ancien texte proposé remplacé, texte personnalisé gardé');
// ---------- Parti, puis remis ----------
await ev("partir('q0')"); await ok("ligne('q0').remise==='attente'&&/remise en attente/.test(ligne('q0').etat)&&!archive('q0')", 'parti : reste dans « À prévenir », pas dans l’archive');
await ok("!liste().find(x=>x.id==='q0'&&!x.fait)&&!rpAEnvoyer('sms').find(x=>x.r.id==='q0'&&!x.fait)", 'jamais renvoyé tout seul');
await ev("tel({action:'rappelSmsStatut',id:'q0',statut:'recu',sim:1})"); await ok("!ligne('q0')&&archive('q0').etat==='SMS reçu'", 'accusé : quitte la liste, archivé');
await ev("tel({action:'rappelSmsStatut',id:'q0',statut:'nonrecu',sim:1})"); await ok("R('q0').rappelSmsEtat==='recu'", 'remis une fois pour toutes');
// ---------- Remise inconnue ----------
await ev("(async()=>{for(const i of ['q1','q2','q3']){await partir(i);R(i).rappelSms=ilya(125)}await agEnregistrer();RPT.cat='';ouvrirRappels()})()"); await sleep(900);
await ok("ligne('q1').remise==='inconnue'&&ligne('q1').alerte&&!archive('q1')&&/remise inconnue/i.test($('.rp-prev').innerText)&&/remise/.test(pvRappelRouge(R('q1')))&&rmPannes().length===0", 'après 2 h : remise inconnue'); await shot('1-inconnue');
await clic('[data-rpa="tel|sms|q1"]'); await sleep(500); await ok("!ligne('q1')&&rpTraite(R('q1'))", 'prévenu par téléphone : ligne réglée');
await clic('[data-rpa="sans|sms|q2"]'); await sleep(500); await ok("!ligne('q2')&&archive('q2').etat==='SMS envoyé, remise inconnue'", 'retirée à la main : archivée « remise inconnue »');
await ev("[...document.querySelectorAll('.toast button')].filter(b=>/Annuler/.test(b.innerText)).pop().click()"); await sleep(500); await ok("!!ligne('q2')", '« Annuler » remet la ligne');
await clic('[data-rpa="sms|sms|q3"]'); await sleep(400); await ok("/deux fois/.test(fenHaut().ov.innerText)", 'renvoyer : confirmation'); await shot('2-renvoyer'); await clic('.overlay:last-of-type [data-ok]'); await sleep(700);
await ok("(()=>{const e=rpEnvoisSms();return e.length===1&&AG.envois[0].rdvId==='q3'&&rpTaches().filter(x=>(x.p||{}).id==='q3').length===1&&liste().some(x=>x.id===e[0].id&&x.libere)})()", 'renvoyé : un nouveau SMS, une seule ligne');
await ev("(async()=>{const id=AG.envois[0].id;await partir(id);window.EN=id})()"); await ok("ligne(EN).remise==='attente'&&!archive(EN)", 'message envoyé à la main : même règle'); await ev("tel({action:'rappelSmsStatut',id:EN,statut:'recu',sim:1})"); await ok("!ligne(EN)&&archive(EN).etat==='SMS reçu'", 'message remis : archivé');
await ok("(()=>{const m=rappelsMobile({action:'rappelsSms'});return m.remises.length===1&&m.remises[0].id==='q2'&&m.remises[0].inconnue&&!rappelsMobile({action:'rappelsHistorique'}).liste.some(x=>/ESSAI2/.test(x.patient))||JSON.stringify(m.remises)})()", 'mobile : remises à confirmer');
// ---------- Fin de vie, autre téléphone, déplacement ----------
await ok("(()=>{const e={id:'z',type:'sms',patientId:'q5',le:ilya(200),rappelSms:ilya(200),rappelSmsEtat:'envoye'},q=(p)=>rmEnvoi({...e,...p});return q({})&&!q({rappelSms:ilya(8*1440)})&&!q({rdvs:['q5|2026-01-0108:00']})&&q({rdvs:['q5|'+DM+'10:00']})&&!q({parMain:'x'})&&!q({test:true})&&rmEtat({rappelSms:ilya(200),rappelSmsNb:0})==='main'})()", 'rendez-vous passé, message ancien, autre téléphone : pas gardés');
await ev("(async()=>{window.CLE=await partir('q4');await deplacerRdv(R('q4'),{date:DM,heure:'15:00',praticienId:K[0]})})()"); await sleep(700); await ev('while(FEN.length>1)fenHaut().close()'); await ev("(async()=>{await partir('q4');await tel({action:'rappelSmsStatut',id:'q4',statut:'recu',cle:CLE})})()"); await ok("R('q4').rappelSmsEtat==='envoye'&&R('q4').rappelTour===1", 'accusé d’avant un déplacement : ignoré pour le nouveau rappel');
await ok("(()=>{const b={id:'y',type:'sms',patientId:'q5',le:ilya(200),rappelSms:ilya(200)},q=(p)=>rmEnvoi({...b,...p}),r=R('q5');return q({genre:'ce',rdvId:'q5',rdvQuand:r.date+r.heure})&&!q({genre:'ce',rdvId:'q5',rdvQuand:r.date+'06:00'})&&!q({genre:'annulation',pourRdv:'q5'})&&!q({annulation:'rien'})})()", 'rendez-vous changé depuis : message plus suivi');
// ---------- Panne ----------
await ev("(async()=>{AG.envois=[];AG.rdv.forEach((r,i)=>{for(const k of ['rappelSmsEtat','remiseClasse','rappelTraite','rappelRetire'])delete r[k];Object.assign(r,{rappelSms:ilya(20+i),rappelSmsSim:i%2+1,rappelSmsEtat:'envoye'})});agIndex();await agEnregistrer()})()");
await ok("rmPannes().length===0", '4 SMS par SIM : pas encore d’alerte'); await ev("(async()=>{AG.rdv.forEach(r=>{r.rappelSmsSim=1});await agEnregistrer();RPT.cat='';rpRenderPrevenir($('#rpListe'))})()"); await sleep(400);
await ok("rmPannes()[0].n===8&&/n’arrivent peut-être plus/.test($('#rmPanne').innerText)&&/SIM 1 Opérateur A/.test($('#rmPanne').innerText)", 'plus aucun accusé : bandeau'); await shot('3-panne');
await ok("(()=>{localStorage.removeItem('lbk-sms-panne');const n=RPX.notifs.filter(x=>/plus/.test(x.titre)).length+rmNotifs().length;return n>=1&&rmNotifs().length===0})()", 'une seule notification par jour');
await ok("(()=>{localStorage.removeItem('lbk-sms-vagues');const v=rpVagues();return v.length===1&&v[0].titre==='SMS remis : 0/8'&&/Remise pas confirmée/.test(v[0].texte)||JSON.stringify(v)})()", 'notification de la vague : SMS remis');
await ev("(async()=>{AG.rdv[0].rappelSmsEtat='recu';await agEnregistrer()})()"); await ok("rmPannes().length===0", 'un accusé arrive : fin de l’alerte');
await ev("ouvrirRappels('historique')"); await sleep(500); await shot('4-archive');
bilan();
