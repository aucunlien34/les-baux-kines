// 2.35.0 : un seul SMS par numéro et par jour (famille), SIM retenue par numéro, contacts par mois civil, rappels étalés, message « Rappel groupé »
process.env.LBK_HEURE = 'reelle';
const { ev, ok, shot, sleep, bilan, clic, taper, sansDebord } = await import('../harnais.mjs');
await ev(`(async()=>{RP_PAS=0;AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];S.data.absences=[];S.data.contrats=[];S.data.settings.agenda={...S.data.settings.agenda,horaires:{},creneaux:[],jours:[0,1,2,3,4,5,6]};
window.K=agPraticiens().map(t=>t.id);window.DM=D.addDays(D.today(),1);AG.patients.forEach(p=>{p.tel='';p.tel2='';p.email='';p.sansRappel=false});
window.pat=(id,prenom,tel,x={})=>AG.patients.push({id,nom:'ESSAI'+(x.n||''),prenom,civilite:'',tel,tel2:x.tel2||'',email:x.email||'',maj:agNow()});
window.rdv=(id,pid,heure,x={})=>AG.rdv.push({id,praticienId:K[0],patientId:pid,type:'',date:DM,heure,duree:30,materiels:[],motif:'',note:'',statut:'',creeLe:'2026-01-01T08:00:00Z',creePar:'Secrétariat',maj:agNow(),...x});
pat('lea','Léa','0612000001',{email:'famille@exemple.fr'});pat('tom','Tom','06 12 00 00 01',{email:'Famille@exemple.fr'});pat('zoe','Zoé','+33612000001');pat('seul','Marc','0612000002',{n:'B',email:'marc@exemple.fr'});pat('deux','Anne','0612000003',{n:'C'});
rdv('r1','lea','14:00');rdv('r2','tom','14:30',{praticienId:K[1]});rdv('r3','seul','09:00');rdv('r4','deux','10:00');rdv('r5','deux','11:00');rdv('r6','zoe','15:00',{date:D.addDays(DM,1)});
S.data.settings.rappels={sms:true,mail:false,delai:2,smsHeure:'00:00',smsSoir:'',cabinet:'Cabinet Test',tel:'0465710000'};agIndex();await persist();await agEnregistrer();
window.DEUX=[{p:1,nom:'Opérateur A',ok:true},{p:2,nom:'Opérateur B',ok:true}];window.R=(id)=>AG.rdv.find(r=>r.id===id);
window.tel=(d={})=>rappelsMobile({client:'android',action:'rappelsSms',version:'1.14',sims:2,cartes:DEUX,...d});window.att=()=>tel().liste.filter(x=>!x.fait);window.li=(id)=>att().find(x=>x.id===id);window.prets=()=>att().filter(x=>x.libere);
window.dire=(id,statut,cle,sim=1)=>rappelsMobile({client:'android',action:'rappelSmsStatut',id,statut,cle,sim});window.fait=(x,p={})=>rappelsMobile({client:'android',action:'rappelSmsFait',id:x.id,ref:'z'+x.id,sim:x.sim,...p});go('agenda')})()`); await sleep(500);
// ---------- Un seul SMS ----------
await ok("att().map(x=>x.id).sort().join()==='r1,r3,r4,r6'||att().map(x=>x.id).join()", 'un SMS par numéro et par jour');
await ok("(()=>{const t=li('r1').texte;return /^Bonjour, rappel de vos RDV kin. du .+ : Léa à 14 h, Tom à 14 h 30\\. Imprévu : .+\\. Cabinet Test$/.test(t)&&!/ESSAI/.test(t)&&rpNbSms(t)===1||t})()", 'texte : prénoms et heures, un seul SMS');
await ok("(()=>{const t=li('r4').texte;return / : 10 h, 11 h\\./.test(t)&&!/Anne/.test(t)||t})()", 'deux rendez-vous d’un même patient : les heures seulement');
await ok("li('r3').texte===rpTexte(rpReglages().modeleSms,R('r3'))&&/Bonjour/.test(li('r3').texte)&&li('r3').cle==='r3|0|'+DM+'09:00'", 'un seul rendez-vous : rappel habituel');
await ok("/Léa/.test(li('r1').patient)&&/Tom/.test(li('r1').patient)||li('r1').patient", 'les deux noms sur le téléphone');
await ok("(()=>{const noms=['Maximilienne','Bartholomée','Anne-Sophie','Jean-Christophe','Marie-Antoinette'].map((n,i)=>{pat('g'+i,n,'0612000009');return {date:DM,heure:'1'+i+':15',patientId:'g'+i,praticienId:K[0]}});agIndex();const t=rpTexteGroupe(noms);AG.patients=AG.patients.filter(p=>!/^g\\d/.test(p.id));agIndex();return /^Rappel RDV kin. /.test(t)&&/Marie-Antoinette à 14 h 15/.test(t)||t})()", 'texte trop long : version courte, personne n’est oublié');
await ok("rpAPrevenir()===0&&rpTaches().filter(x=>x.cat==='sms').length===6&&rpAvecQui(rpPaquetsSms().items.find(x=>x.r.id==='r2'))===', même SMS que Léa'", '« À prévenir » : chaque patient, et avec qui');
// ---------- Contenu changé avant le départ ----------
await ok("(async()=>{const x=li('r1');rdv('r7','zoe','16:00');agIndex();const n=(await fait(x)).n;return n===0&&!R('r1').rappelSms&&/Zoé à 16 h/.test(li('r1').texte)})()", 'rendez-vous ajouté entre-temps : le texte est refait avant de partir');
await ev("(async()=>{AG.rdv=AG.rdv.filter(r=>r.id!=='r7');agIndex();await agEnregistrer();window.X=li('r1');await fait(X)})()");
await ok("R('r1').rappelSms&&R('r2').rappelSms===R('r1').rappelSms&&R('r2').rappelSmsAvec==='r1|0'&&!R('r1').rappelSmsAvec&&!R('r6').rappelSms", 'parti : noté sur chaque rendez-vous du jour');
await ok("rpCompteur()===1&&rpParSim().reduce((n,x)=>n+x.jour,0)===1&&[...rpContacts().values()].reduce((n,s)=>n+s.size,0)===1", 'compté comme un SMS et un contact');
await ok("(async()=>(await fait(X)).n===1&&rpCompteur()===1)()", 'réponse perdue : la même demande est acceptée, sans double');
await ev("(async()=>{await dire('r1','envoye',X.cle);await dire('r1','recu',X.cle)})()");
await ok("['r1','r2'].every(i=>rmEtat(R(i))==='recu')&&rpAPrevenir()===0&&!rmListe().length", 'accusé de réception : remis pour toute la famille');
// Accusé reçu par un PC qui n'a pas encore l'envoi
await ok("(async()=>{const x=li('r4');for(const s of ['envoye','recu'])await dire('r4',s,x.cle);const ok=['r4','r5'].every(i=>R(i).rappelSmsEtat==='recu');const a={...R('r5'),rappelSms:agNow(),rappelSmsAvec:'r4|0',rappelSmsEtat:'envoye',maj:'2026-01-02T00:00:00Z'};const f=rmFusion(R('r5'),a);return ok&&f.rappelSmsEtat==='recu'&&!!f.rappelSms&&f.rappelSmsAvec==='r4|0'})()", 'accusé arrivé sur l’autre PC : noté pour tous');
// Un rendez-vous de la famille déplacé après l'envoi
await ev("(async()=>{for(const i of ['r1','r2'])for(const k of Object.keys(R(i)))if(/^rappel/.test(k))delete R(i)[k];window.X=li('r1');await fait(X);agRappelAZero(R('r1'),R('r1').date+'08:00');await dire('r1','recu',X.cle)})()");
await ok("!R('r1').rappelSmsEtat&&R('r1').rappelTour===1&&R('r2').rappelSmsEtat==='recu'&&li('r1').texte===rpTexte(rpReglages().modeleSms,R('r1'))", 'l’un est déplacé : nouveau rappel pour lui seul, l’accusé vaut pour l’autre');
await ev("(async()=>{for(const i of ['r1','r2'])for(const k of Object.keys(R(i)))if(/^rappel/.test(k))delete R(i)[k];window.X=li('r1');await fait(X);await rappelsMobile({action:'rappelSmsEchec',id:'r1',erreur:'pas de réseau'})})()");
await ok("['r1','r2'].every(i=>!R(i).rappelSms&&R(i).rappelSmsEssais===1&&!R(i).rappelSmsAvec)&&li('r1').texte.includes('Tom')", 'échec : tout le groupe repart');
await ok("(async()=>{const x=rappelsMobile({action:'rappelsSms'}).liste.find(y=>y.id==='r1');const n=await rappelsMobile({action:'rappelSmsFait',id:'r1'});return x.texte.includes('Tom')&&n.n===2&&rmEtat(R('r2'))==='main'&&!li('r1')&&!li('r2')||JSON.stringify(n)})()", 'envoi depuis l’appli mobile : pareil');
// ---------- SIM par numéro ----------
await ev("(async()=>{AG.rdv=[];AG.envois=[];AG.patients.forEach(p=>{delete p.smsSim;delete p.smsKo});agPatient('seul').tel2='0612000001';rdv('a','lea','09:00');rdv('b','tom','09:00',{date:D.addDays(DM,1)});agIndex();window.X=[li('a'),li('b')];for(const x of X)await fait(x,{sim:1});await dire('a','nonrecu',X[0].cle)})()");
await ok("['lea','tom','zoe'].every(i=>agPatient(i).smsKo.n===1)&&!agPatient('seul').smsKo", 'non remis : noté pour le numéro');
await ev("dire('b','nonrecu',X[1].cle)");
await ok("['lea','tom','zoe'].every(i=>agPatient(i).smsSim===2&&!agPatient(i).smsKo)&&rpSimDe('0612000001')===2&&agPatient('seul').smsSim!==2", 'deux non remis, chez deux enfants : la SIM change pour toute la famille');
// ---------- Mois civil ----------
await ok("(()=>{const deb=new Date(D.today().slice(0,8)+'01T00:00:00').getTime(),e=(i,le)=>({id:'m'+i,type:'sms',patientId:'',tel:'061300000'+i,texte:'x',le,maj:le,rappelSms:le,rappelSmsSim:1});AG.rdv=[];AG.envois=[e(1,new Date(deb-60000).toISOString()),e(2,new Date(deb+1000).toISOString()),e(3,agNow())];agIndex();return rpContacts().get(1).size===2||rpContacts().get(1).size})()", 'contacts : depuis le 1er du mois');
await ok("(()=>{localStorage.setItem('lbk-sms-contacts',JSON.stringify({mois:'2020-01',sims:[1]}));for(let i=0;i<228;i++)AG.envois.push({id:'p'+i,type:'sms',patientId:'',tel:'0614'+(100000+i),texte:'x',le:agNow(),maj:agNow(),rappelSms:agNow(),rappelSmsSim:1});const l=rpCtNotifs();return l.length===1&&l[0].titre.endsWith('230 contacts en '+rpMois())&&!rpCtNotifs().length||JSON.stringify(l)})()", 'prévenu à 230, une fois par mois');
await ev("ouvrirRappels('liste')"); await sleep(700); await shot('01-compteur'); await ok("new RegExp('230 contacts.*en '+rpMois()+'$').test($('.rp-sims').innerText.replace(/\\s+/g,' ').trim())||$('.rp-sims').innerText", 'compteur : le mois est indiqué'); await sansDebord('rappels'); await ev('while(fenHaut())fenHaut().close()');
// ---------- Rappels étalés ----------
await ev("(async()=>{RP_PAS=30000;RPX.reliee=true;AG.envois=[];AG.rdv=[];AG.patients.forEach(p=>delete p.smsSim);for(let i=0;i<60;i++){pat('e'+i,'P','06150000'+String(i).padStart(2,'0'),{n:'E'+i});rdv('e'+i,'e'+i,agHm(480+i*5))}agIndex();window.api={...api,mobileReliee:async()=>true}})()").catch(() => {});
const plan = "(()=>{const t=Date.now(),p=rpPlanSms(t),l=[...p].map(([id,h])=>({id,s:Math.round((h-t)/1000),sim:p.sims.get(id)})).sort((a,b)=>a.s-b.s);";
await ok(plan + "const d=l.slice(0,44);return l.length===60&&d.every((x,i)=>Math.abs(x.s-i*30)<=20&&(!i||x.sim!==d[i-1].sim&&x.s-d[i-1].s>=9&&x.s-d[i-1].s<=51))||JSON.stringify(d.slice(0,50).map(x=>[x.s,x.sim]))})()", 'un rappel toutes les 30 secondes, à 10 secondes près, une SIM puis l’autre');
await ok(plan + "const f=(s)=>l.filter(x=>x.sim===s).map(x=>x.s);return [1,2].every(s=>f(s).every(a=>f(s).filter(b=>b<=a&&a-b<1800).length<=25))&&l[59].s>=1800&&l[59].s<3000||JSON.stringify(l.slice(40).map(x=>x.s))})()", 'au-delà : pause à 25 par SIM sur 30 minutes, puis reprise');
await ok("(RPX.reliee=true,prets().length)===1", 'le téléphone n’en reçoit qu’un');
await ok("(async()=>{RPX.reliee=true;const x=prets()[0];await fait(x);RPX.reliee=true;return prets().length===0&&(()=>{const t=Date.now(),h=Math.min(...rpPlanSms(t).values())-Date.parse(R(x.id).rappelSms);return h>=9000&&h<=51000||'écart '+h})()})()", 'le suivant 30 secondes après, à 10 secondes près');
await ok("(async()=>{await rpEnvoyerListe(agPatient('e50'),'cabinetSms','À la main','Secrétariat');RPX.reliee=true;const l=prets();return l.length===1&&l[0].envoi})()", 'SMS à la main : tout de suite');
await ok("(()=>{RPX.reliee=false;AG.envois=[];AG.rdv.forEach(r=>{delete r.rappelSms});agIndex();RPX.smsApp={...RPX.smsApp,vu:new Date(Date.now()-300000).toISOString()};const n=prets().length;return n===9||n===10||n})()", 'liaison coupée : le téléphone rattrape 5 minutes de rappels (9 ou 10 selon le variateur du jour)');
await ok("(()=>{rpNoterCartes([DEUX[0]]);rpNoterSims(1);const t=Date.now(),h=[...rpPlanSms(t).values()].sort((a,b)=>a-b);const r=(h[1]-h[0])/1000;return r>=39&&r<=81||r})()", 'une seule SIM : un par minute, à 10 secondes près');
await ok("(()=>{RP_PAS=30000;RPX.reliee=true;const n=rpPaquetsSms().aEnvoyer.length,t0=performance.now();for(let i=0;i<20;i++)rpPlanSms();const ms=(performance.now()-t0)/20;return n>50&&ms<60||ms})()", 'calcul rapide');
await ev("RPT.cat='';ouvrirRappels('liste')"); await sleep(700); await ev("[...document.querySelectorAll('.modal button')].find(b=>/^SMS/.test(b.innerText.trim())).click()"); await sleep(400); await shot('02-etale'); await ok("/prochain à/.test($('#rpCompteur').innerText)&&!$('#rpCompteur').classList.contains('plein')||$('#rpCompteur').outerHTML", 'compteur : prochain départ, sans alerte'); await ev('while(fenHaut())fenHaut().close()');
// ---------- E-mail groupé ----------
await ok(`(async()=>{RP_PAS=0;AG.rdv=[];rdv('r1','lea','14:00');rdv('r2','tom','14:30');rdv('r3','seul','09:00');agIndex();window.M=[];rpEnvoyerMail=async(...a)=>{M.push(a);return{ok:true}};S.data.settings.rappels.mail=true;S.data.settings.rappelsMail={actif:true,host:'x',from:'a@b.fr',port:587};
const r=await rpTournee({force:true});const g=M.find(m=>/famille/i.test(m[0]));window.G=g;return M.length===2&&r.envoyes===2&&/Léa à 14 h avec /.test(g[2])&&/Tom à 14 h 30 avec /.test(g[2])&&/vos rendez-vous/.test(g[1])&&!/[{}]/.test(g[1]+g[2])&&!!R('r1').rappelMail&&!!R('r2').rappelMail||JSON.stringify(M)})()`, 'e-mail : un seul pour la famille');
console.log(await ev('G[1]+"\\n"+G[2]'));
// ---------- Réglages › Messages ----------
await ev("S.data.settings.rappels.mail=false;MS_VUE.canal='sms';ouvrirRappels('messages')"); await sleep(800); await clic('[data-msg="groupe|sms"] summary'); await sleep(300); await shot('03-message-groupe'); await sansDebord('messages');
await ok("(()=>{const c=$('[data-msg=\"groupe|sms\"]');return /Rappel groupé \\(famille\\)/.test(c.innerText)&&/\\{Rendez-vous\\}/.test($('textarea',c).value)&&/Léa à 14 h, Tom à 14 h 30/.test($('[data-msex]',c).textContent)&&/1 SMS/.test($('[data-msnb]',c).textContent)||c.innerText})()", 'message réglable, exemple avec deux enfants');
await ev("(()=>{const t=$('#ms-groupeSms');t.focus();t.value='';t.dispatchEvent(new Event('input',{bubbles:true}))})()"); await clic('#ms-groupeSms'); await taper('Rappel {ren'); await sleep(150);
await ok("$$('.ms-prop button b').map(b=>b.textContent).join()==='{Rendez-vous}'||$$('.ms-prop button b').map(b=>b.textContent).join()", 'mot clé proposé'); await clic('.ms-prop button'); await taper(' le {jour}'); await sleep(200);
await clic('[data-msc="mail"]'); await clic('[data-msg="groupe|mail"] summary'); await sleep(300); await shot('04-mail-groupe'); await ok("/Léa à 14 h.*avec/.test($('[data-msg=\"groupe|mail\"] [data-msex]').textContent)", 'e-mail : exemple');
await clic('.modal footer [data-ok]'); await sleep(600); await ok("S.data.settings.rappels.groupeSms==='Rappel {rdv} le {jour}'&&/^Rappel Léa à 14 h, Tom à 14 h 30 le /.test(rpTexteGroupe([R('r1'),R('r2')]))||S.data.settings.rappels.groupeSms", 'texte personnalisé enregistré et utilisé');
bilan();
