// « À prévenir » par groupes, archive des rappels, annulés masqués puis affichés, « Rdv personnel »
import { ev, shot, ok, sleep, clic, mettre, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const R = (id) => `AG.rdv.find(r=>r.id==='${id}')`, lig = (n, k = '') => `$$('.rp-l').filter(t=>/${n}/i.test(t.innerText)&&(!'${k}'||t.dataset.gr==='${k}'))[0]`, titres = "$$('.rp-g').filter(t=>t.offsetParent).map(t=>t.querySelector('.rp-plier b').textContent+' : '+t.querySelector('.rp-g-n').textContent).join('|')";
const bouton = async (n, quoi) => { await ev(`${lig(n)}.querySelector('[data-rpa^="${quoi}|"]').click()`); await sleep(600); }, menu = async (date) => { await ev(`menuJour({clientX:400,clientY:150},${date},K[0])`); await sleep(200); };
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];AG.supprimes={};const A=S.data.settings.agenda;A.horaires={};A.creneaux=[];A.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];
window.K=agPraticiens().map(t=>t.id);window.z_env=[];api.mailSend=async(x)=>{z_env.push(x);return{ok:true}};
S.data.settings.rappels={...rpReglages(),sms:true,mail:true,heure:'23:59',delai:1,smsHeure:'23:59',smsSoir:'',tel:'0465710000'};S.data.settings.rappelsMail={actif:false,host:'smtp.x',from:'a@b.fr'};
AG.patients.forEach(p=>{p.tel='';p.tel2='';p.email='';p.sansRappel=false;p.chronique=false});window.ZP=AG.patients;
['Alpha','Bravo','Charly','Delta','Echo','Fox','Golf','Hotel'].forEach((n,i)=>{ZP[i].nom=n;ZP[i].prenom='Test'});
ZP[0].tel='0639980001';ZP[1].tel='0639980002';ZP[2].email='deux@example.com';ZP[5].tel='0639980005';ZP[5].email='cinq@example.com';
window.DM=D.addDays(D.today(),1);window.AB=D.addDays(D.today(),10);const vieux='2026-01-01T08:00:00.000Z',mk=(id,i,date,heure,k=0)=>({id,praticienId:K[k],patientId:ZP[i].id,type:'',date,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:vieux,creePar:'Secrétariat',maj:vieux});
for(let i=0;i<5;i++)AG.rdv.push(mk('a'+i,i,AB,agHm(540+30*i)));AG.rdv.push(mk('s0',7,D.addDays(AB,1),'09:00'),mk('d5',5,DM,'09:00'),mk('d6',6,DM,'10:00'));
JM.delai=300;agIndex();await persist();await agEnregistrer();AGV.date=AB;AGV.vue='semaine';AGV.prat=K[0];go('agenda');render();
await aiAnnuler({prat:K[0],du:AB,hd:'',au:AB,hf:'',motif:'Maladie',bloquer:true,ids:['a0','a1','a2','a3','a4'],canaux:{[ZP[0].id]:'sms',[ZP[1].id]:'sms',[ZP[2].id]:'appel',[ZP[3].id]:'appel',[ZP[4].id]:'appel'}},'x');
await aiAnnulerRdvs([${R('s0')}],{genre:'annulation',moyens:{[ZP[7].id]:[]}},'x');window.OP=${R('a0')}.annulationId;render();ouvrirRappels()})()`); await sleep(1300);

// 1. Une seule liste, par groupes
await shot('01-groupes'); const t1 = await ev("'Absence '+nomCourt(P.get(K[0]))+' le '+rpJJ(AB)");
await ok(`${titres}.startsWith('${t1} : 5 sur 5 à prévenir|Annulations : 1 à prévenir|Rappels du ')&&/: 2 à prévenir$/.test(${titres})||${titres}`, 'groupes : absence, annulations, rappels du jour'); await ok("/\\d\\d\\/\\d\\d\\/\\d\\d$/.test($('.rp-plier b').textContent)", 'date en jj/mm/aa');
await ok("$$('[data-rg]').map(b=>b.innerText.replace(/\\s*\\d+$/,'').trim()).join('|').startsWith('À prévenir|Archive rappels|Envoi')", 'menu : « Archive rappels » remplace Annulations et Historique');
await ok("$$('[data-rpc]').map(b=>b.dataset.rpc+b.querySelector('.rp-nb').textContent).join()==='8,sms3,mail1,tel5'||$$('[data-rpc]').map(b=>b.dataset.rpc+b.querySelector('.rp-nb').textContent).join()", 'filtres : tous, SMS, e-mails, secrétariat'); await ok(`${lig('Fox')}.querySelectorAll('.rp-et').length===2&&$$('.rp-l').filter(t=>/Fox/i.test(t.innerText)).length===1`, 'SMS et e-mail du même rendez-vous : une seule ligne'); await sansDebord('sans débordement');
await ok("(()=>{const l=[...$$('.rp-prev tr.as-tete,.rp-prev tr.rp-l')].map(r=>[...r.querySelectorAll('.as-b button')].map(b=>Math.round(b.getBoundingClientRect().x+b.offsetWidth/2)).join());return new Set(l).size===1||l})()", 'icônes alignées d’un groupe à l’autre');
await clic('[data-rpplier^="op|"]'); await ok("$$('.rp-l').filter(t=>t.offsetParent).length===3&&$$('.rp-g').length===3", 'groupe replié'); await clic('[data-rpgc^="op|"]'); await ok("RPT.coches.size===5&&/5 cochés/.test($('[data-rpn]').textContent)&&$('[data-rptout]').indeterminate", 'case du groupe : ses 5 patients'); await shot('02-replie');
await clic('[data-rpgc^="op|"]'); await clic('[data-rpplier^="op|"]'); await ok("RPT.coches.size===0&&$$('.rp-l').filter(t=>t.offsetParent).length===8", 'décoché, déplié');
await clic('[data-rpc="sms"]'); await sleep(300); await ok(`$$('.rp-l').length===3&&/5 sur 5/.test($('.rp-g').innerText)`, 'filtre SMS : mêmes groupes'); await clic('[data-rpc=""]'); await sleep(300);

// 2. Traités : vers l'archive, même groupe
await bouton('Charly', 'tel'); await bouton('Delta', 'pers'); await bouton('Echo', 'sans'); await ok("/2 sur 5 à prévenir/.test($('.rp-g').innerText)&&$$('.rp-l').length===5", 'trois traités : ils quittent le groupe');
await ev("rpMarquer([AG.envois.find(e=>e.patientId===ZP[0].id).id],'sms')"); await sleep(3500); await ok("/2 sur 5 à prévenir/.test($('.rp-g').innerText)", 'SMS parti sans accusé : encore à prévenir'); await ev("rappelsMobile({action:'rappelSmsStatut',id:AG.envois.find(e=>e.patientId===ZP[0].id).id,statut:'recu'})"); await sleep(3500); await ok("/1 sur 5 à prévenir/.test($('.rp-g').innerText)", 'SMS remis : compteur à jour'); await bouton('Fox', 'sans'); await ok("rpRetire(AG.rdv.find(r=>r.id==='d5'))&&AG.rdv.find(r=>r.id==='d5').rappelRetire&&!$$('.rp-l').some(t=>/Fox/i.test(t.innerText))", 'poubelle : ni SMS ni e-mail'); await shot('03-reste');
await clic('[data-rg="historique"]'); await sleep(500); await shot('04-archive');
await ok(`${titres}.includes('${t1} : 4 sur 5 patients')||${titres}`, 'archive : même groupe, 4 sur 5'); await ok("$$('#rpHisto .rp-l').filter(t=>/^op/.test(t.dataset.gr)).length===4", 'ses quatre patients');
const nb = "$$('[data-hg]').map(b=>b.dataset.hg+b.querySelector('.small').textContent).join()"; await ok(`${nb}==='tous5,sms1,mail0,tel1,pers1,corb2,echec0,non0'||${nb}`, 'filtres par moyen');
for (const [g, n] of [['sms', 'Alpha'], ['tel', 'Charly'], ['pers', 'Delta'], ['corb', 'Echo']]) { await clic(`[data-hg="${g}"]`); await sleep(200); await ok(`$$('.rp-l').some(t=>/${n}/i.test(t.innerText))&&!$$('.rp-l').some(t=>/${n === 'Alpha' ? 'Delta' : 'Alpha'}/i.test(t.innerText))`, 'filtre ' + g); } await clic('[data-hg="tous"]'); await sansDebord('archive : sans débordement');
await clic('[data-hplier^="op|"]'); await ok("$$('.rp-l').filter(t=>/^op/.test(t.dataset.gr)&&t.offsetParent).length===0", 'archive : groupe replié'); await clic('[data-hplier^="op|"]');
await clic('#rpHisto [data-rpop]'); await sleep(500); await ok("$$('[data-lp]').length===5&&!$('[data-ret]').hidden", '« Ouvrir » : tous les patients, rétablir possible'); await clic('[data-asc^="tel|"]'); await sleep(500); await ev('fenQuitter(fenHaut())'); await sleep(500);
await clic('[data-rg="liste"]'); await sleep(400); await ok("!$('#rpListe [data-rpop]')||$('#rpListe .rp-g').innerText", 'groupe terminé : il quitte la liste'); await clic('[data-rg="historique"]'); await sleep(300); await ok(`${titres}.includes('${t1} : 5 sur 5 patients')||${titres}`, 'groupe complet en archive');
await ev("document.body.classList.add('sombre')"); await sleep(200); await shot('05-sombre'); await ev("document.body.classList.remove('sombre')"); await fermerTout();

// 3. Beaucoup de lignes : groupes repliés
await ev("(async()=>{for(let i=8;i<30;i++)AG.rdv.push({...AG.rdv.find(r=>r.id==='d6'),id:'m'+i,patientId:ZP[i].id,heure:agHm(480+20*i)});agIndex();await agEnregistrer();ouvrirRappels()})()"); await sleep(900); await ok("$$('.rp-l').length>15&&$$('.rp-l').every(t=>t.hidden)", 'plus de 15 lignes : repliés'); await shot('06-beaucoup'); await clic('[data-rpplier]'); await sleep(3300); await ok("$('[data-rpplier]').getAttribute('aria-expanded')==='true'", 'le choix reste après mise à jour'); await fermerTout();

// 4. En-tête du planning
await ev("(()=>{for(const id of ['a0','a1'])delete AG.rdv.find(r=>r.id===id).annuleEfface;render()})()"); await sleep(200); await menu('AB'); await shot('07-menu');
await ok("/Masquer les annulés/.test($('.menu-tel').innerText)&&!/Afficher les annulés/.test($('.menu-tel').innerText)&&/Rdv personnel/.test($('.menu-tel').innerText)&&!/Bloquer/.test($('.menu-tel').innerText)", 'menu : masquer, « Rdv personnel »'); await clic('.menu-tel [data-mr="effacer"]'); await sleep(500); await ok(`!$('.ag-ev[data-rdv="a0"]')`, 'masqués');
await menu('AB'); await ok("/Afficher les annulés\\s*5/.test($('.menu-tel').innerText)&&!/Masquer les annulés/.test($('.menu-tel').innerText)", '« Afficher les annulés », avec leur nombre'); await shot('08-afficher'); await clic('.menu-tel [data-mr="montrer"]'); await sleep(500); await ok(`$$('.ag-ev').filter(e=>/^a\\d/.test(e.dataset.rdv)).length===5&&${R('a0')}.statut==='annule'`, 'affichés, toujours annulés');
await menu('AB'); await clic('.menu-tel [data-mr="bloquer"]'); await sleep(500); await ok("!!$('#rdvLibelle')&&$('#rdvLibelle').offsetParent!==null", '« Rdv personnel » : la fenêtre s’ouvre'); await fermerTout();
bilan();
