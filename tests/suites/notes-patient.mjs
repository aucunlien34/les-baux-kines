// Notes d'un patient : datées, modifiées, supprimées, sur PC et téléphone ; ancien texte de la fiche, autre PC, fusion, suppression
import { ev, v, ok, shot, sleep, clic, taper, fermerTout, telephone, bilan } from '../harnais.mjs';
const L = "pnNotes('n1')", HIER = "new Date(Date.now()-864e5).toISOString()";
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.messages=[];AG.envois=[];AG.notes=AG.notes.filter(n=>!n.patientId);const v='2026-01-01T08:00:00.000Z',pt=(id,nom,x={})=>({id,civilite:'',nom,prenom:'Test',naissance:'',tel:'',tel2:'',email:'',adresse:'',kineId:'',note:'',creeLe:v,maj:v,...x});
AG.patients.push(pt('n1','NOTAIRE',{note:'Ancien texte'}),pt('n2','NOTAIRE',{tel:'0639980777'}),pt('n3','AUTRE'));agIndex();await persist();await agEnregistrer();go('agenda')})()`); await sleep(700);
// PC : onglet Notes
await ev("ouvrirPatient(agPatient('n1'),{onglet:'notes'})"); await sleep(500);
await ok("$('[data-rgnb=notes]').textContent==='1'&&$$('[data-pnotes] .ag-notes-liste button').length===1&&/Ancien texte/.test($('[data-pnotes]').innerText)&&!$('#ptNote')", 'ancien texte de la fiche : en tête de l’onglet Notes');
await clic('[data-pnotes] [data-pn=""]'); await sleep(200); await taper('Préfère le matin'); await clic('.overlay:last-of-type [data-ok]'); await sleep(600);
await ok(`${L}.length===1&&${L}[0].texte==='Préfère le matin'&&${L}[0].par===agMoiNom()&&agLocal(${L}[0].cree).slice(0,10)===D.today()`, 'note ajoutée : date du jour et auteur');
await ok("$('[data-rgnb=notes]').textContent==='2'&&$('[data-pnotes]').innerText.includes(D.fr(D.today())+' · Secrétariat')&&!/modifié/.test($('[data-pnotes]').innerText)", 'affichée aussitôt, avec le nombre'); await shot('01-notes');
// Note d'hier modifiée
await ev(`(async()=>{const n=${L}[0];n.cree=n.maj=${HIER};await agEnregistrer()})()`); await sleep(200); await clic('.ag-notes-liste [data-pn^=np]'); await sleep(200); await taper(' (avant 10 h)'); await shot('02-modifier'); await clic('.overlay:last-of-type [data-ok]'); await sleep(600);
await ok(`(()=>{const n=${L}[0],t=$('.ag-notes-liste [data-pn^=np] small').innerText;return n.texte==='Préfère le matin (avant 10 h)'&&agLocal(n.cree).slice(0,10)===D.addDays(D.today(),-1)&&t.includes(D.fr(D.addDays(D.today(),-1)))&&t.includes('modifié le '+D.fr(D.today()))||t})()`, 'note modifiée : date d’origine gardée, « modifié le » aujourd’hui'); await shot('03-modifiee');
await clic('.ag-notes-liste [data-pn^=np]'); await sleep(200); await clic('.overlay:last-of-type [data-ok]'); await sleep(300); const m0 = await ev(`${L}[0].maj`); await ok(`${L}[0].maj==='${m0}'`, 'rouverte sans changement : rien de modifié');
// Ancien texte modifié : devient une note
await clic('[data-pn=ancienne]'); await sleep(200); await taper(' complété'); await clic('.overlay:last-of-type [data-ok]'); await sleep(600);
await ok(`agPatient('n1').note===''&&${L}.length===2&&${L}[0].texte==='Ancien texte complété'&&/^modifié le /.test(pnDit(${L}[0]))`, 'ancien texte modifié : daté du jour');
// Suppression et retour
await clic('.ag-notes-liste [data-pn^=np]'); await sleep(200); await clic('.overlay:last-of-type [data-suppr]'); await sleep(500); await ok(`${L}.length===1`, 'note supprimée'); await ev("$$('.toast button').filter(b=>b.textContent==='Annuler').pop().click()"); await sleep(500); await ok(`${L}.length===2&&${L}[0].texte==='Ancien texte complété'`, '« Annuler » : note remise');
// Saisie abandonnée : question
await clic('[data-pnotes] [data-pn=""]'); await sleep(200); await taper('brouillon'); await clic('.overlay:last-of-type [data-c]'); await sleep(400); await ok("/sans enregistrer/i.test(document.body.innerText)&&pnNotes('n1').length===2", 'saisie abandonnée : confirmation'); await shot('04-abandon'); await fermerTout();
// Annuler / Rétablir du planning : les notes de patient n'y sont pas ; notes de journée intactes
await ok("AN.faits.every(f=>f.l.every(x=>!(JSON.parse(x.ap||x.av)||{}).patientId||x.c!=='notes'))&&agNotes(D.today(),'').every(n=>!n.patientId)", 'planning : ni dans « Annuler », ni dans les notes de journée');
// Fiche dans un rendez-vous ; nouveau patient
await ev("(async()=>{AG.rdv.push({id:'zr',praticienId:agPraticiens()[0].id,patientId:'n1',type:'',date:D.today(),heure:'11:00',duree:30,statut:'',materiels:[],motif:'',note:'',creeLe:agNow(),maj:agNow()});await agEnregistrer();ouvrirRdv(AG.rdv.find(r=>r.id==='zr'),{option:'fiche'})})()"); await sleep(700); await clic('[data-rg="fiche"]'); await sleep(300);
await ok("$$('#rdvFiche .ag-notes-liste button').length===2", 'mêmes notes depuis la fiche du rendez-vous'); await shot('05-rdv'); await fermerTout();
await ev("ouvrirPatient(null)"); await sleep(400); await ev("$('#ptNom').value='NOUVEAU';$('#ptNote').value='Première note'"); await clic('.overlay [data-ok]'); await sleep(600);
await ok("(()=>{const p=AG.patients.find(p=>p.nom==='NOUVEAU'),l=pnNotes(p.id);return p.note===''&&l.length===1&&l[0].texte==='Première note'&&!!l[0].cree})()", 'nouveau patient : sa note est datée'); await fermerTout();
// Téléphone
await ev("telQui&&1"); const t = await telephone('agPraticiens()[1].id'), { m, photo, attendre } = t;
await m("aller(ecranPatient,'n1')"); await attendre("!!$('#pNote')"); await ok("$$('.note-p').length===2&&/modifié le/.test($('.note-p').innerText)", 'téléphone : notes affichées', m); await photo('06-tel');
await m("$('#pNote').click()"); await attendre("!!$('#nTxt')"); await m("$('#nOk').click()"); await ok("!!$('#nTxt')", 'note vide : rien ne part', m); await m("$('#nTxt').value='Code porte 12B\\nSonner deux fois'"); await photo('07-tel-saisie'); await m("$('#nOk').click()"); await attendre("$$('.note-p').length===3");
await ok(`(()=>{const n=${L}.find(n=>/12B/.test(n.texte));return n.par===agNomPrat(agPraticiens()[1].id)+' (téléphone)'&&!n.modif||JSON.stringify(n)})()`, 'ajoutée du téléphone : date et auteur');
await ev("ouvrirPatient(agPatient('n1'),{onglet:'notes'})"); await sleep(400);
await m("[...$$('.note-p')].find(b=>/12B/.test(b.innerText)).click()"); await attendre("!!$('#nSup')"); await m("$('#nTxt').value='Code porte 14C'"); await m("$('#nOk').click()"); await attendre("/14C/.test($('#ecran').innerText)"); await photo('08-tel-modifiee');
await ok(`(()=>{const n=${L}.find(n=>/14C/.test(n.texte));return !!n.modif&&${L}.length===3})()`, 'modifiée du téléphone'); await ok("/14C/.test($('[data-pnotes]').innerText)", 'fiche ouverte sur le PC : à jour toute seule'); await fermerTout();
await m("[...$$('.note-p')].find(b=>/14C/.test(b.innerText)).click()"); await attendre("!!$('#nSup')"); await m("$('#nSup').click()"); await attendre("$$('.note-p').length===2"); await ok(`${L}.length===2`, 'supprimée du téléphone');
await ok("fetch&&agendaMobile({action:'patientNote',patientId:'n3',id:'inconnue',texte:'gardée'}).then(()=>pnNotes('n3').length===1)", 'note supprimée entre-temps ailleurs : le texte n’est pas perdu');
// PC plus ancien : pas de liste de notes, l'écran garde l'ancien affichage
await m("window.zApi=agApi;agApi=async c=>{const r=await zApi(c);if(r.patient){delete r.patient.notes;r.patient.note='Vieux PC'}return r};S.pile=[];aller(ecranPatient,'n1')"); await attendre("/Vieux PC/.test($('#ecran').innerText)"); await ok("!$('#pNote')", 'PC plus ancien : note lue, sans bouton', m); await m("agApi=zApi;1");
v(t.erreurs.length === 0 || t.erreurs.join('\n'), 'téléphone : aucune erreur');
// Autre PC : une note ajoutée des deux côtés, les deux restent
await ok(`(()=>{const paq=JSON.parse(JSON.stringify(agendaPaquet('autre')));if(!paq.notes.some(n=>n.patientId==='n1'))return 'absente du paquet';const now=new Date(Date.now()+1000).toISOString();agendaRecevoir('autre',{...paq,now,notes:[...paq.notes,{id:'npX',patientId:'n1',texte:'De l’autre PC',par:'Secrétariat',cree:now,maj:now}]});return ${L}.length===3})()`, 'autre PC : les notes s’ajoutent');
// Fusion, annulation, suppression du patient
await ev("(async()=>{await pnEcrire('n2','','Sur l’autre fiche','Secrétariat');fuFusionner(fuPreparer?fuPreparer(agPatient('n1'),agPatient('n2')):null)})().catch(()=>0)"); await sleep(900);
await ok("agPatient('n2').id==='n1'&&pnNotes('n1').length===4", 'fiches réunies : toutes les notes suivent'); await ev("$$('.toast button').filter(b=>b.textContent==='Annuler').pop().click()"); await sleep(900); await ok("agPatient('n2').id==='n2'&&pnNotes('n1').length===3&&pnNotes('n2').length===1", 'fusion annulée : chaque fiche reprend les siennes');
await ev("ouvrirPatient(agPatient('n1'))"); await sleep(400); await clic('.overlay [data-suppr]'); await sleep(300); await clic('.overlay:last-of-type [data-ok]'); await sleep(700); await ok("!agPatient('n1')&&!AG.notes.some(n=>n.patientId==='n1')&&!!AG.supprimes.npX", 'patient supprimé : ses notes aussi');
bilan();
