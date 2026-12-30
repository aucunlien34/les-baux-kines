const { ev, shot, v, sleep, bilan, send, clic, clicXY, pos, survol } = await import('../harnais.mjs');
const ok = async (e, x) => { const r = await ev(e); v(r === true || JSON.stringify(r), x); };
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.settings.agenda.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];
window.K=agPraticiens().map(t=>t.id);window.z_env=[];api.mailSend=async(o)=>{z_env.push(o);return{ok:true}};
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1,smsHeure:'23:59',smsSoir:'',tel:'0490000000'};S.data.settings.rappelsMail={actif:false,host:'smtp.x',from:'a@b.fr'};
AG.patients.forEach((p,i)=>{p.tel='';p.tel2='';p.email='';p.sansRappel=false});const pp=AG.patients;window.ZP=pp;
pp[0].tel='0611111111';pp[0].email='zero@x.fr';pp[1].tel='0622222222';pp[2].tel='0490112233';pp[3].email='trois@x.fr';pp[4].tel='0490445566';pp[5].tel='0633333333';
window.DM=D.addDays(D.today(),1);const vieux='2026-01-01T08:00:00.000Z';const mk=(id,i,date,heure,k=0,x={})=>({id,praticienId:K[k],patientId:pp[i].id,type:'',date,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:vieux,creePar:'Secrétariat',maj:vieux,...x});window.mk=mk;
AG.rdv.push(mk('r0',0,DM,'09:00'),mk('r1',1,DM,'09:30'),mk('r2',2,DM,'10:00'),mk('r3',3,DM,'10:30'),mk('r4',4,DM,'11:00'),mk('r5',5,DM,'11:30',1));
AG.rdv.push(mk('a0',0,D.addDays(DM,3),'09:00'),mk('a1',4,D.addDays(DM,3),'10:00'),mk('a2',2,D.addDays(DM,4),'10:00'));JM.delai=300;JM.calme=200;agIndex();await persist();await agEnregistrer();AGV.date=DM;AGV.vue='cabinet';go('agenda')})()`); await sleep(1500);
// 1. Cadre sous la souris
const c = JSON.parse(await ev("(()=>{$('#agCorps').scrollTop=0;const r=$('.ag-col').getBoundingClientRect(),d0=agBornes()[0];return JSON.stringify({x:r.x+r.width/2,y:r.y+(8*60+35-d0)*AG_PX})})()"));
await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: c.x, y: c.y }); await sleep(200);
await ok("(()=>{const f=$('.ag-vise');return !!f&&f.textContent==='08:30'&&Math.abs(f.offsetHeight-(30*AG_PX-1))<=1.5||(f&&f.outerHTML)})()", 'cadre de 30 min à 08:30'); await shot('01-cadre');
await survol('.ag-ev[data-rdv="r0"]'); await ok("!$('.ag-vise')&&getComputedStyle($('.ag-ev[data-rdv=\"r0\"]')).outlineWidth==='2px'", 'rendez-vous survolé : surbrillance, plus de cadre'); await shot('02-survol');
// 2. Annulé par le patient, motif
ev("demanderAnnulation([AG.rdv.find(r=>r.id==='a0')])"); await sleep(500); await ok("!$('#anMotifBloc').hidden&&$('#anMsg').hidden&&!!$('#anMotifs option')", 'motif proposé pour le patient'); await ev("$('#anMotif').value='Malade'"); await shot('03-motif'); await clic('.overlay:last-of-type [data-ok]'); await sleep(500);
await ok("(()=>{const r=AG.rdv.find(r=>r.id==='a0');return r.annuleMotif==='Malade'&&agAnnulePar(r)==='patient'&&/Malade/.test(agRdvMobile(r).statutTexte)})()", 'motif enregistré');
// 3. Cabinet : ne pas prévenir
ev("demanderAnnulation([AG.rdv.find(r=>r.id==='a1')])"); await sleep(500); await clic('[data-anp="cabinet"]'); await clic('[data-anm="sans"]'); await ok("!$('#anMotifBloc').hidden&&$('#anTxt-sms-bloc').hidden&&$('#anTxt-mail-bloc').hidden", 'ne pas prévenir : pas de message'); await shot('04-sans'); await clic('.overlay:last-of-type [data-ok]'); await sleep(500);
await ok("aiAAppeler()===0&&AG.envois.length===0&&aiEtatRdv(AG.rdv.find(r=>r.id==='a1')).sans===true", 'annulé, personne à appeler');
// 4. À appeler puis « Prévenu » : compte immédiat
console.log('A2', await ev("aiAnnulerRdvs([AG.rdv.find(r=>r.id==='a2')],{canaux:{[ZP[2].id]:'appel'}},'x').then(()=>{render();return ouvrirRappels('annulations')})")); await sleep(900);
await ok("$('[data-rgnb=\"liste\"]').textContent==='4'&&/Annulations.*1 à prévenir/s.test($('#rpListe .rp-g').innerText)&&!$('[data-rg=\"annulations\"]')", 'une annulation à annoncer');
await ev("(()=>{window.z_save=api.agendaSave;api.agendaSave=(t)=>new Promise(r=>setTimeout(()=>r(z_save(t)),4000));ouvrirSuiviAbsence(AG.rdv.find(r=>r.id==='a2').annulationId)})()"); await sleep(600); await shot('05-suivi');
await ok("!!$('[data-lptout]')", 'suivi : Tout sélectionner'); await clic('[data-asc^="tel|"]'); await sleep(150);
await ok("$('[data-rgnb=\"liste\"]').textContent==='3'&&/ont été prévenus/.test($('#asCorps').innerText)", '« Prévenu » : le compte baisse aussitôt, avant l’écriture du fichier');
await ev("(()=>{api.agendaSave=z_save})()"); await sleep(4200); await ev("$$('.overlay').forEach(o=>o.remove())"); await ev("(()=>{FEN.length=0;render()})()");
// 5. Pas de rendez-vous fantôme
await ev("(()=>{AGV.vue='semaine';AGV.prat=K[2];AGV.date=DM;render();ouvrirRdv({praticienId:K[2],date:DM,heure:'15:00'})})()"); await sleep(900); await ev("AGX.prisePat=ZP[0].id;agMarquerPatient()"); await sleep(200);
await ok("!$('.ag-autre')&&!!$('.ag-th-pris')", 'aucun fantôme, avertissement gardé en tête du jour'); await shot('06-sans-fantome'); await ev("$$('.overlay').forEach(o=>o.remove());FEN.length=0;AGX.prisePat='';AGV.vue='cabinet';render()");
// 6. À prévenir
await ev("ouvrirRappels()"); await sleep(900); await shot('07-prevenir');
await ok("(()=>{const n=k=>rpTaches().filter(x=>x.cat===k).length;return [n('sms'),n('mail'),n('tel')].join()==='3,0,3'||[n('sms'),n('mail'),n('tel')].join()})()", '3 SMS, 3 à appeler');
await ok("$$('[data-rpc]').map(b=>b.querySelector('.rp-nb').textContent).join()==='6,3,0,3'&&$('[data-rpc].on').dataset.rpc===''", 'pastilles : tous, puis les trois moyens'); await clic('[data-rpc="tel"]'); await sleep(300); await ok("$$('.rp-prev tbody tr.rp-l').map(t=>['sms','mail'].map(k=>t.querySelector('[data-rpa^=\"'+k+'|\"]').disabled?0:1).join('')).join()==='11,11,11'", 'contact manquant : SMS et e-mail cliquables, à saisir');
await ok("(()=>{const b=document.querySelector('.modal .body');return b.scrollWidth<=b.clientWidth})()", 'pas de débordement');
const tel = (h, q) => `[data-rpa="${q}|tel|${h}"]`;
await clic(tel('r2', 'tel')); await sleep(400); await clic(tel('r4', 'sans')); await sleep(400); await ok("$$('.rp-prev tbody tr.rp-l').length===1&&rpAPrevenir()===1", 'déjà prévenu et ne pas prévenir : lignes parties');
await clic(tel('r3', 'mail')); await sleep(700); await ok("z_env.length===1&&z_env[0].to==='trois@x.fr'&&rpAPrevenir()===0", 'patient sans portable : e-mail envoyé');
await clic('[data-rpc="sms"]'); await sleep(300); await shot('08-sms'); await clic('[data-rpa="sms|sms|r0"]'); await sleep(600); await ok("FEN.length===1&&z_env.length===1", 'SMS seul : rien d’autre n’est demandé'); await ev("$$('.toast').forEach(t=>t.remove())"); await clic('[data-rpa="mail|sms|r0"]'); await sleep(700); await ok("$('[data-rpa=\"mail|sms|r0\"]').disabled", 'e-mail parti : son icône est grisée');
await ok("(()=>{const r=AG.rdv.find(r=>r.id==='r0'),m=rappelsMobile({action:'rappelsSms',client:'android'}).liste.find(x=>x.id==='r0');return z_env.length===2&&!!r.smsForce&&m.libere===true&&m.force===true||JSON.stringify([z_env.length,r.smsForce,m])})()", 'SMS libéré tout de suite, e-mail parti');
await ok("rappelsMobile({action:'rappelsSms',client:'android'}).liste.find(x=>x.id==='r1').libere===false", 'les autres SMS gardent leur heure');
await ev("rpMarquer(['r0'],'sms')"); await sleep(3500); await ok("/remise en attente/.test($('[data-rpa=\"sms|sms|r0\"]').closest('tr').innerText)", 'SMS parti : la ligne reste jusqu’à l’accusé'); await ev("rappelsMobile({action:'rappelSmsStatut',id:'r0',statut:'recu'})"); await sleep(3500); await ok("!$('[data-rpa=\"sms|sms|r0\"]')&&$('[data-rpc=\"sms\"] .rp-nb').textContent==='2'", 'SMS remis : la ligne quitte la liste seule');
await clic('[data-rpa="sans|sms|r1"]'); await sleep(400); await ok("rpRetire(AG.rdv.find(r=>r.id==='r1'),'sms')&&$('[data-rpc=\"sms\"] .rp-nb').textContent==='1'", 'ne pas envoyer');
await ev("[...document.querySelectorAll('.toast button')].filter(b=>/Annuler/.test(b.innerText)).pop().click()"); await sleep(500); await ok("$('[data-rpc=\"sms\"] .rp-nb').textContent==='2'&&!rpRetire(AG.rdv.find(r=>r.id==='r1'))", '« Annuler » remet la ligne'); await clic('[data-rpa="sans|sms|r1"]'); await sleep(400);
// Message d'annulation en attente : traité
console.log('R5', await ev("aiAnnulerRdvs([AG.rdv.find(r=>r.id==='r5')],{canaux:{[ZP[5].id]:'sms'}},'x').then(JSON.stringify)")); await sleep(3500); await ok("$('.rp-prev').innerText.includes('Annulation kiné')", 'SMS d’annulation dans la liste'); await clic('.rp-prev [data-rpa^="pers|sms|en"]'); await sleep(500); await ok("rpEnvoisSms().length===0&&aiEtatRdv(AG.rdv.find(r=>r.id==='r5')).main===true&&AG.rdv.find(r=>r.id==='r5').absMoyen==='pers'", 'prévenu en personne : SMS retiré');
// 7. Historique et purge
await clic('[data-rg="historique"]'); await sleep(500); await shot('10-histo'); console.log(await ev("$$('.rp-histo tbody tr.rp-l').map(t=>t.innerText.replace(/\\s+/g,' ').slice(0,120)).join('\\n')"));
await ok("(()=>{const h=rpHistorique(7),g=k=>h.filter(x=>x.genre===k).length;return h.length===9&&g('traite')===3&&g('efface')===3&&g('envoye')===3||JSON.stringify(h.map(x=>[x.nom,x.genre,x.etat]))})()", 'historique : envoyés, non envoyés, traités');
const nb = await ev('rpHistorique(7).length'); await clic('[data-hc]'); await clic('[data-hpurge]'); await ok("/cette ligne/.test(document.querySelector('.overlay:last-of-type').innerText)", 'purge de la ligne cochée'); await clic('.overlay:last-of-type [data-ok]'); await sleep(500); await ok(`rpHistorique(7).length===${nb - 1}`, 'une ligne effacée');
await clic('[data-hpurge]'); await ok("/Purger toute l’archive/.test(document.querySelector('.overlay:last-of-type').innerText)", 'rien de coché : tout l’historique ?'); await shot('11-purge'); await clic('.overlay:last-of-type [data-ok]'); await sleep(500); await ok("rpHistorique(30).length===0&&AG.rdv.length===9&&!!AG.rdv.find(r=>r.id==='r0').rappelSms", 'historique vide, rendez-vous et envois gardés');
await ev("$$('.overlay').forEach(o=>o.remove());FEN.length=0");
// 8. Patients par ordre alphabétique
await ev("AGV.onglet='patients';AGV.recherche='';render()"); await sleep(300); await ok("(()=>{const l=$$('[data-pat]').map(t=>agPatient(t.dataset.pat));return l.length>50&&l.every((p,i)=>!i||agParNom(l[i-1],p)<=0)})()", 'liste des patients alphabétique'); await ev("AGV.recherche='ma';render()"); await sleep(200); await ok("(()=>{const l=$$('[data-pat]').map(t=>agPatient(t.dataset.pat));return l.length>2&&l.every((p,i)=>!i||agParNom(l[i-1],p)<=0)})()", 'recherche : alphabétique aussi');
// 9. Changements du jour
await ev("(async()=>{AGV.onglet='agenda';AGV.recherche='';AG.messages=[];AG.rdv=[mk('j1',0,D.today(),'23:00'),mk('j2',1,D.today(),'23:10',1),mk('j3',2,D.today(),'00:00')];agIndex();jmReprendre();await agEnregistrer()})()"); await sleep(1400); await ok('AG.messages.length===0', 'rien de changé : pas de message');
await ev("(async()=>{AG.rdv.push({...mk('j4',3,D.today(),'22:30'),creeLe:agNow()});AG.rdv.find(r=>r.id==='j2').heure='22:45';agMarquerAnnules([AG.rdv.find(r=>r.id==='j1')],'patient','Secrétariat','Malade');agMarquerAnnules([AG.rdv.find(r=>r.id==='j3')],'patient');await agEnregistrer()})()"); await sleep(1400);
console.log(await ev("AG.messages.map(m=>m.conv+' '+m.texte).join('\\n--\\n')")); await ok("AG.messages.length===2&&AG.messages.every(m=>m.auto&&m.de==='secretariat')&&/annulé par le patient \\(Malade\\)/.test(AG.messages.map(m=>m.texte).join())&&/nouveau rendez-vous/.test(AG.messages.map(m=>m.texte).join())&&/était à 23:10/.test(AG.messages.map(m=>m.texte).join())&&!/00:00/.test(AG.messages.map(m=>m.texte).join())&&msgNonLus(msgConvId('secretariat',K[0]),K[0])===1", 'un message par kiné ; heure passée depuis longtemps ignorée');
await ev("(async()=>{const r=AG.rdv.find(r=>r.id==='j4');r.heure='22:00';r.modifiePar=agNomPrat(K[0])+' (téléphone)';await agEnregistrer()})()"); await sleep(1400); await ok('AG.messages.length===2', 'changement fait par le kiné lui-même : rien');
await ev("(async()=>{const r=AG.rdv.find(r=>r.id==='j4');r.modifiePar='Secrétariat';r.heure='21:00';agEnregistrer();await new Promise(s=>setTimeout(s,80));r.heure='22:00';await agEnregistrer()})()"); await sleep(1400); await ok('AG.messages.length===2', 'geste annulé aussitôt : rien');
await ev("(async()=>{const r=AG.rdv.find(r=>r.id==='j4');r.praticienId=K[2];await agEnregistrer()})()"); await sleep(1400); await ok("AG.messages.length===4&&AG.messages.slice(2).some(m=>/confié à/.test(m.texte))&&AG.messages.slice(2).some(m=>/repris de/.test(m.texte))", 'changement de kiné : les deux sont prévenus');
await ev("MSGV.conv=msgConvId('secretariat',K[0]);go('messages')"); await shot('12-messagerie');
await ok("(()=>{const x={prat:K[0],heure:'11:00',pat:ZP[0].id},f=(h,m)=>jmDifferences(new Map([['zz',x]]),new Map(),D.today(),new Date(2026,11,26,h,m)).length;return [f(10,0),f(11,20),f(11,30),f(11,31),f(21,43)].join()==='1,1,1,0,0'})()", 'limite : 30 minutes après l’heure');
bilan();
