// Une SIM par patient, choisie par le PC ; SMS demandés à la main tout de suite, 5 places gardées ; nom du secrétariat ; matériels contrastés.
process.env.LBK_HEURE = 'reelle';
const { ev, ok, shot, v, sleep, bilan, clic } = await import('../harnais.mjs');
const DEUX = "[{p:1,nom:'Opérateur A',ok:true},{p:2,nom:'Opérateur B',ok:true}]";
await ev(`(async()=>{RP_PAS=0;AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];S.data.absences=[];S.data.contrats=[];S.data.settings.agenda={...S.data.settings.agenda,horaires:{},creneaux:[],jours:[0,1,2,3,4,5,6]};
window.K=agPraticiens().map(t=>t.id);window.DM=D.addDays(D.today(),1);AG.patients.forEach(p=>{p.tel='';p.tel2='';p.sansRappel=false});
for(let i=0;i<100;i++){AG.patients.push({id:'q'+i,nom:'ESSAI'+i,prenom:'P',civilite:'Mme',tel:'06120001'+String(i).padStart(2,'0'),tel2:'',email:'',maj:agNow()});AG.rdv.push({id:'q'+i,praticienId:K[0],patientId:'q'+i,type:'',date:DM,heure:agHm(480+Math.floor(i/4)*15),duree:15,materiels:[],motif:'',note:'',statut:'',creeLe:'2026-01-01T08:00:00Z',creePar:'Secrétariat',maj:agNow()})}
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:1,smsHeure:'00:00',smsSoir:'',smsLimite:25,modeleSms:'Rappel {heure}'};agIndex();await persist();await agEnregistrer();
window.tel=(cartes,plus={})=>rappelsMobile({action:'rappelsSms',client:'android',version:'1.11',sims:cartes?cartes.filter(c=>c.ok).length:1,cartes,...plus});
window.prets=(r)=>r.liste.filter(x=>x.libere&&!x.fait);window.DEUX=${DEUX};window.nbSim=(l)=>[1,2].map(n=>l.filter(x=>x.sim===n).length)})()`);
// ---------- Répartition ----------
await ok("(()=>{const l=prets(tel(DEUX));return l.length===45&&nbSim(l).join()==='22,23'||nbSim(l)})()", 'rappels : 45 au plus sur 50, 5 places gardées sur l’ensemble des deux SIM');
await ok("(()=>{const l=tel(DEUX).liste;return nbSim(l).join()==='50,50'&&l.every(x=>x.sim===rpSimDe(x.tel))||nbSim(l)})()", '100 patients : 50 par SIM');
await ev("window.avant=JSON.stringify(tel(DEUX).liste.map(x=>[x.id,x.sim]).sort())");
await ok("(()=>{const l=tel([DEUX[0],{...DEUX[1],ok:false}]).liste;return l.every(x=>x.sim===1)&&rpMax()===25})()", 'une SIM en panne : tout passe par l’autre');
await ok("JSON.stringify(tel(DEUX).liste.map(x=>[x.id,x.sim]).sort())===avant", 'SIM revenue : chaque patient retrouve la sienne');
await ok("(()=>{const l=tel(undefined).liste;return l.every(x=>x.sim===undefined)&&prets(tel(undefined)).length===20})()", 'appli SMS plus ancienne : elle choisit elle-même');
// ---------- SMS à la main ----------
await ev("(async()=>{tel(DEUX);for(const x of prets(tel(DEUX))){await rappelsMobile({action:'rappelSmsFait',client:'android',id:x.id,ref:'r'+x.id,sim:x.sim});await rappelsMobile({action:'rappelSmsStatut',id:x.id,statut:'envoye',sim:x.sim})}})()");
await ok("rpCompteur()===45&&prets(tel(DEUX)).length===0&&rpCompteurSims()==='SIM 1 Opérateur A : 22 · SIM 2 Opérateur B : 23'||rpCompteurSims()", '45 rappels partis, les autres attendent');
await ev("(async()=>{for(const i of [0,1,2,3,4])await rpEnvoyerListe(agPatient('q'+i),'cabinetSms','Message '+i,'Secrétariat')})()");
await ok("(()=>{const l=prets(tel(DEUX));return l.length===5&&l.every(x=>x.envoi&&x.sim===rpSimDe(x.tel))&&tel(DEUX).liste.slice(0,5).every(x=>x.envoi)||JSON.stringify(l)})()", '5 SMS à la main : tout de suite, en tête, par la SIM du patient');
await ev("window.partir=async()=>{for(const x of prets(tel(DEUX)))await rappelsMobile({action:'rappelSmsFait',client:'android',id:x.id,ref:'r'+x.id,sim:x.sim})};partir()");
// SIM 1 pleine pour Android (30) : la 11e demande passe par l'autre
await ev("(async()=>{for(let i=0;i<5;i++)await rpEnvoyerListe(agPatient('q'+(10+2*i)),'cabinetSms','Suite '+i,'Secrétariat');await partir();const e=await rpEnvoyerListe(agPatient('q40'),'cabinetSms','Débordement','Secrétariat');window.deb=e.id})()");
await ok("(()=>{const n=[1,2].map(s=>rpPartis().reduce((a,x)=>a+(x[2]===s?x[1]:0),0)),x=prets(tel(DEUX)).find(y=>y.id===deb);return n.join()==='30,25'&&!!x&&rpSimDe(x.tel)===1&&x.sim===2||JSON.stringify([n,x])})()", 'SIM pleine : le SMS demandé part quand même, par l’autre');
await ev("(async()=>{await partir();for(let i=0;i<8;i++)await rpEnvoyerListe(agPatient('q'+(11+2*i)),'cabinetSms','Lot '+i,'Secrétariat');rpLimite()})()"); await sleep(300);
await ok("!fenHaut()&&prets(tel(DEUX)).length===4&&rpRetenus().filter(([id])=>/^en/.test(id)).length===4&&/4 SMS partiront d’eux-mêmes/.test(document.body.innerText)||JSON.stringify([prets(tel(DEUX)).length,rpRetenus().length])", 'téléphone plein : aucune question, la suite part seule');
await ok("(()=>{const r=rpReponse({ok:true,message:'x'},rpRetenus().filter(([id])=>/^en/.test(id)).map(x=>x[0]));return !r.limite&&/départ à \\d\\d:\\d\\d/.test(r.message)})()", 'mobile : heure de départ, aucune question');
await ok("(async()=>{const id=prets(tel(DEUX))[0].id;await rappelsMobile({action:'rappelSmsEchec',id,erreur:'trop de SMS (limite d’Android)'});return !prets(tel(DEUX)).some(x=>x.id===id)&&rpObjet(id).rappelSmsEssais===0})()", 'refus d’Android : pas de nouvel essai immédiat');
// ---------- SMS non remis ----------
await ev("(async()=>{AG.envois=[];AG.rdv.forEach(r=>{delete r.rappelSms});agIndex();window.dire=async(statut)=>{const e=await rpEnvoyerListe(agPatient('q6'),'cabinetSms','Essai','Secrétariat'),x=prets(tel(DEUX)).find(y=>y.id===e.id);await rappelsMobile({action:'rappelSmsFait',client:'android',id:x.id,sim:x.sim});for(let i=0;i<2;i++)await rappelsMobile({action:'rappelSmsStatut',id:x.id,statut,sim:x.sim});return x.sim}})()");
await ok("(async()=>[await dire('nonrecu'),await dire('recu'),await dire('nonrecu'),await dire('nonrecu'),await dire('recu')].join()==='1,1,1,1,2'&&agPatient('q6').smsSim===2)()", 'deux SMS de suite non remis : le patient passe sur l’autre SIM');
await ok("[...Array(100).keys()].filter(i=>i!==6).every(i=>{const s=agPatient('q'+i).smsSim;return !s||s===i%2+1})", 'les autres patients gardent leur SIM');
// ---------- SMS de test : un par SIM ----------
await ev("AG.envois=[];void rpTestSms()").catch(() => {}); await sleep(400);
if (await ev("!!$('#tsNum')") === true) { await ev("$('#tsNum').value='0612000199';1"); await clic('.overlay:not([hidden]) footer [data-ok]'); await sleep(600); await ok("AG.envois.map(e=>e.sim).join()==='1,2'&&prets(tel(DEUX)).filter(x=>x.envoi).map(x=>x.sim).sort().join()==='1,2'&&$$('#tsEtat .notice').length===2", 'SMS de test : un par SIM'); await shot('1-test'); } else v('fenêtre absente', 'SMS de test');
await ev('while(fenHaut())fenHaut().close()');
// ---------- Nom du secrétariat ----------
const secr = (x) => ev(`go('annuaire',{tab:'secretariat'}).then(()=>{const e=$('#seNom');e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change',{bubbles:true}))})`);
await ev("go('annuaire',{tab:'secretariat'})"); await sleep(400); await ok("$('#seNom').value===''&&$('#seNom').placeholder==='Secrétariat'", 'dans l’annuaire'); await secr('  Accueil   du cabinet '); await sleep(500); await shot('2-reglage');
await ok("agSecretariat()==='Accueil du cabinet'&&msgParticipants()[0].nom==='Accueil du cabinet'&&msgParticipants()[0].id==='secretariat'&&agMoiNom()==='Secrétariat'", 'nouveau nom ; données inchangées');
await ok("agQui('Secrétariat (téléphone)')==='Accueil du cabinet (téléphone)'&&agQui('Autre')==='Autre'&&jmAuteur({modifiePar:'Secrétariat'})==='secretariat'", 'téléphone et auteur reconnus');
await ev("go('messages')"); await sleep(500); await ok("/Accueil du cabinet/.test($('main').innerText)&&!/Secrétariat/.test($('main').innerText)", 'messagerie'); await shot('3-messagerie');
await ev("AGV.date=DM;AGV.vue='cabinet';go('agenda')"); await sleep(600); await ev("ouvrirRdv(AG.rdv.find(r=>r.id==='q0'))"); await sleep(600); await ok("/Accueil du cabinet/.test(fenHaut().ov.innerText)&&!/Secrétariat/.test(fenHaut().ov.innerText)", 'ancien rendez-vous : nouveau nom'); await shot('4-fiche'); await ev('while(fenHaut())fenHaut().close()');
await secr(''); await sleep(400); await ok("agSecretariat()==='Secrétariat'", 'champ vidé : « Secrétariat »');
// ---------- Matériels ----------
await ev("(async()=>{S.data.settings.agenda.materiels=['Onde de choc','Presso','Tecar','Piscine','Laser'].map((nom,i)=>({id:'m'+i,nom,quantite:9,duree:30,couleur:i===4?'#ffe600':AG_COUL_MAT[i],...(i===3?{groupe:true,seances:[{prat:K[1],jours:[0,1,2,3,4,5,6],horaires:'11h-12h'}]}:{})}));AG.rdv=[];for(let i=0;i<14;i++)AG.rdv.push({id:'w'+i,praticienId:K[i%2],patientId:'q'+i,type:'',date:DM,heure:agHm(480+Math.floor(i/2)*30),duree:30,materiels:i%7===6?[]:['m'+(i%5)],motif:'',note:'',statut:'',creeLe:'2026-01-01T08:00:00Z',maj:agNow()});agIndex();await persist();go('agenda')})()"); await sleep(600);
await shot('5-materiels');
const contraste = "(()=>{const lum=(c)=>{const m=c.match(/[\\d.]+/g).slice(0,3).map(Number).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*m[0]+.7152*m[1]+.0722*m[2]};const l=$$('.ag-ev .ag-mat').map(e=>{const s=getComputedStyle(e),a=lum(s.color),b=lum(s.backgroundColor);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)});return l.length>8&&Math.min(...l)>=3||JSON.stringify(l)})()";
await ok(contraste, 'nom du matériel lisible sur chaque couleur'); await ok("getComputedStyle($('.ag-ev.avec-mat')).borderRightWidth==='5px'||getComputedStyle($('.ag-ev.avec-mat')).borderRightWidth", 'bande du matériel');
await ev("document.body.classList.add('sombre')"); await sleep(300); await shot('6-materiels-sombre'); await ok(contraste, 'lisible aussi en mode sombre'); await ev("document.body.classList.remove('sombre')");
bilan();
