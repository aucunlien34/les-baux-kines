// 2.33.0 : annuler et rétablir la dernière action sur le planning
process.env.BAC = process.env.BAC || 'annuler-retablir';
const { ev, shot, ok, sleep, clic, bilan, clicXY } = await import('../harnais.mjs');
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.notes=[];S.data.absences=[];const rg=S.data.settings.agenda=S.data.settings.agenda||{};rg.horaires={};rg.creneaux=[];window.T=agPraticiens()[0].id;window.U=agPraticiens()[1].id;window.D0='2027-02-08';
 [0,1,2].forEach(i=>AG.rdv.push({id:'r'+i,praticienId:T,patientId:AG.patients[5+i].id,type:'',date:D0,heure:'1'+i+':00',duree:30,statut:'',materiels:[],motif:'',note:'',creeLe:agNow(),maj:agNow()}));
 agIndex();await agEnregistrer({auto:true});await persist();AGV.vue='jour';AGV.prat=T;AGV.date=D0;AGV.onglet='agenda';go('agenda');AN.faits=[];AN.defaits=[];anBoutons();
 window.r=(id)=>AG.rdv.find(x=>x.id===id);window.b=(s)=>document.querySelector(s)})()`); await sleep(700);
await ok("b('[data-defaire]').disabled&&b('[data-refaire]').disabled&&!b('[data-absence]')&&b('[data-refaire]').getBoundingClientRect().left-b('[data-defaire]').getBoundingClientRect().right<10", 'deux boutons côte à côte, éteints au départ ; plus de bouton Annulation'); await shot('01-barre');
await ev("(()=>{const c=b('.ag-th');c.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:400,clientY:200}))})()"); await sleep(300); await ok("/Annuler…/.test(b('.menu-tel').innerText)", 'annuler une journée : clic droit en tête de colonne'); await shot('02-clic-droit'); await ev("document.querySelectorAll('.menu-tel').forEach(x=>x.remove())"); await clicXY(5, 400); await sleep(200);
const geste = "document.dispatchEvent(new Event('pointerdown'));";
// Déplacement
await ev(`(async()=>{${geste}await deplacerRdv(r('r0'),{date:D0,heure:'15:00',praticienId:U})})()`); await sleep(400);
await ok("r('r0').heure==='15:00'&&!b('[data-defaire]').disabled&&/Déplacement/.test(b('[data-defaire]').title)", 'déplacé : annulable, dit dans l’info-bulle');
await clic('[data-defaire]'); await sleep(500); await ok("r('r0').heure==='10:00'&&r('r0').praticienId===T&&b('[data-defaire]').disabled&&!b('[data-refaire]').disabled", 'annulé : revenu à sa place'); await shot('03-annule');
await clic('[data-refaire]'); await sleep(500); await ok("r('r0').heure==='15:00'&&r('r0').praticienId===U&&b('[data-refaire]').disabled", 'rétabli');
await ok("(r('r0').histo||[]).filter(x=>x.q==='dep').length>=1", 'historique du rendez-vous gardé');
// Plusieurs actions, dans l'ordre, au clavier
await ev(`(async()=>{${geste}AG.rdv=AG.rdv.filter(x=>x.id!=='r1');AG.supprimes.r1=agNow();await agEnregistrer();${geste}const n=agNow();AG.rdv.push({id:'neuf',praticienId:T,patientId:AG.patients[9].id,type:'',date:D0,heure:'17:00',duree:30,statut:'',materiels:[],motif:'',note:'',creeLe:n,maj:n});await agEnregistrer();${geste}agMarquerAnnules([r('r2')],'cabinet');await agEnregistrer();document.activeElement.blur()})()`); await sleep(300);
const ctrl = (k) => ev(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'${k}',ctrlKey:true,bubbles:true,cancelable:true}))`);
await ctrl('z'); await sleep(500); await ok("r('r2').statut===''&&!!r('neuf')&&!r('r1')", 'Ctrl+Z : annulation du rendez-vous reprise');
await ctrl('z'); await sleep(500); await ok("!r('neuf')&&!!AG.supprimes.neuf&&!r('r1')", 'Ctrl+Z : rendez-vous pris retiré');
await ctrl('z'); await sleep(500); await ok("r('r1')&&r('r1').heure==='11:00'&&!AG.supprimes.r1", 'Ctrl+Z : rendez-vous supprimé revenu');
await ctrl('y'); await sleep(500); await ctrl('y'); await sleep(500); await ok("!r('r1')&&!!r('neuf')&&r('r2').statut===''", 'Ctrl+Y deux fois : refait dans l’ordre');
await ev(`(async()=>{${geste}await deplacerRdv(r('neuf'),{date:D0,heure:'18:00',praticienId:T})})()`); await sleep(300); await ok("AN.defaits.length===0&&b('[data-refaire]').disabled", 'nouvelle action : plus rien à rétablir');
// « Annuler » de la notification
await ev("[...document.querySelectorAll('.toasts button')].filter(x=>x.innerText.trim()==='Annuler').pop().click()"); await sleep(500); await ok("r('neuf').heure==='17:00'&&!b('[data-refaire]').disabled", 'annulé depuis la notification : rétablissable');
// Même geste, plusieurs enregistrements : une seule action
await ev(`(async()=>{AN.faits=[];${geste}for(const i of ['r0','neuf']){r(i).note='x';r(i).maj=agNow();await agEnregistrer()}})()`); await ok("AN.faits.length===1&&AN.faits[0].l.length===2", 'un geste, une action');
// SMS : jamais deux fois, prévenu si déjà parti ; message en attente retiré
await ev(`(async()=>{AN.faits=[];r('r0').rappelSms=agNow();r('r0').maj=agNow();await agEnregistrer();${geste}r('r0').motif='genou';r('r0').maj=agNow();await agEnregistrer();r('r0').rappelMail=agNow();r('r0').maj=agNow();await agEnregistrer();await anAppliquer('av')})()`); await sleep(300);
await ok("r('r0').motif===''&&!!r('r0').rappelSms&&!!r('r0').rappelMail", 'modification annulée : rappels déjà partis toujours notés');
await ev(`(async()=>{AN.faits=[];${geste}const n=agNow();r('r2').heure='16:00';r('r2').maj=n;AG.envois.push({id:'e1',type:'sms',genre:'deplacement',rdvId:'r2',patientId:r('r2').patientId,texte:'x',maj:n},{id:'e2',type:'sms',genre:'deplacement',rdvId:'r2',patientId:r('r2').patientId,texte:'x',rappelSms:n,maj:n});await agEnregistrer();await anAppliquer('av')})()`); await sleep(300);
await ok("!AG.envois.some(e=>e.id==='e1')&&AG.envois.some(e=>e.id==='e2')&&/déjà reçu un message/.test(document.querySelector('.toasts').innerText)", 'message en attente retiré ; déjà parti : signalé'); await shot('04-deja-parti');
// Autre PC, téléphone, report automatique : rien à annuler ici ; changé entre-temps : laissé
await ev(`(async()=>{AN.faits=[];${geste}r('r2').note='tel';r('r2').maj=agNow();AN.tel++;await agEnregistrer();AN.tel--;r('r2').note='auto';r('r2').maj=agNow();await agEnregistrer({auto:true});r('r2').note='pc2';r('r2').maj=agNow();await agEnregistrer({sync:false})})()`); await ok('AN.faits.length===0', 'téléphone, autre PC, report automatique : pas dans la liste');
await ev(`(async()=>{${geste}r('r2').heure='14:00';r('r2').maj=agNow();await agEnregistrer();r('r2').heure='14:30';r('r2').maj=agNow();await agEnregistrer({sync:false});await anAppliquer('av')})()`); await ok("r('r2').heure==='14:30'&&/laissé tel quel/.test(document.querySelector('.toasts').innerText)", 'changé entre-temps : laissé tel quel');
// Journée annulée : rendez-vous et absence reviennent ensemble
await ev(`(async()=>{AN.faits=[];${geste}S.data.absences.push({id:'abx',titulaireId:T,debut:D0,fin:D0,motif:'Maladie'});await persist();agMarquerAnnules(AG.rdv.filter(x=>x.praticienId===T),'cabinet');await agEnregistrer()})()`); await ok("AN.faits.length===1&&AG.rdv.some(x=>x.statut==='annule')", 'journée annulée : une action');
await ev("anAppliquer('av')"); await sleep(400); await ok("!S.data.absences.some(x=>x.id==='abx')&&AG.rdv.every(x=>x.statut==='')", 'rendez-vous et absence remis'); await ev("anAppliquer('ap')"); await sleep(400); await ok("S.data.absences.some(x=>x.id==='abx')&&AG.rdv.some(x=>x.statut==='annule')", 'et rétabli');
bilan();
