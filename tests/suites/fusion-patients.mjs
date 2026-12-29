// Doublons de patients : recherche, fusion sans perte, dernier contact utile, annulation, import sans doublon, liste des patients
import { ev, shot, ok, sleep, clic, mettre, fermerTout, sansDebord, bilan } from '../harnais.mjs';
const P0 = (id) => `AG.patients.find(p=>p.id==='${id}')`;
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];AG.supprimes={};S.data.domiciles=[];S.data.settings.agenda.jours=[0,1,2,3,4,5,6];window.K=agPraticiens().map(t=>t.id);
const v='2026-01-01T08:00:00.000Z',pt=(id,nom,prenom,x={})=>({id,civilite:'',nom,prenom,naissance:'',tel:'',tel2:'',email:'',adresse:'',kineId:'',note:'',creeLe:v,maj:v,...x});window.J=D.addDays(D.today(),20);
AG.patients=[pt('a1','DUVAL','Marc',{naissance:'1970-05-04',tel:'0639980101',tel2:'0465710101',email:'ancien@example.com',adresse:'1 rue du Test',note:'Vient en taxi'}),
pt('a2','DUVAL','Marc',{tel:'06 39 98 01 02',email:'neuf@example.com',adresse:'9 avenue du Modèle',sansRappel:true,maj:'2026-06-01T08:00:00.000Z'}),
pt('b1','MARTINEZ','Hélène',{tel:'0639980201'}),pt('b2','MARTINES','Helene',{tel:'+33639980201'}),
pt('c1','ROUX','Léa',{naissance:'2010-01-01',tel:'0639980301'}),pt('c2','ROUX','Tom',{naissance:'2010-01-01',tel:'0639980301'}),
pt('d1','PETIT','Anne',{naissance:'1950-01-01'}),pt('d2','PETIT','Anne',{naissance:'1980-01-01'}),pt('e1','SEUL','Paul',{email:'p@example.com'}),pt('f1','D.','Marc',{icals:['marc d'],ical:true})];
const r=(id,p,d,h,x={})=>({id,praticienId:K[0],patientId:p,type:'',date:d,heure:h,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:v,creePar:'Secrétariat',maj:v,...x});
AG.rdv=[r('r1','a1',J,'09:00',{note:'porte ses radios'}),r('r2','a1',D.addDays(J,1),'09:00'),r('r3','a2',J,'09:00',{motif:'Genou',note:'béquilles'}),r('r4','a2',D.addDays(J,2),'10:00'),r('r5','f1',D.addDays(J,3),'11:00',{ical:{cal:'x',cle:'y',sig:'z'}})];
AG.envois=[{id:'e1',type:'sms',patientId:'a2',tel:'0639980102',le:'2026-12-01T09:00:00.000Z',rappelSms:'2026-12-01T09:00:00.000Z',rappelSmsEtat:'recu',maj:v},{id:'e2',type:'sms',patientId:'a1',tel:'0639980101',le:'2026-12-10T09:00:00.000Z',rappelSms:'2026-12-10T09:00:00.000Z',rappelSmsEtat:'nonrecu',maj:v},{id:'e3',type:'mail',patientId:'a1',email:'ancien@example.com',le:'2026-11-01T09:00:00.000Z',rappelMail:'2026-11-01T09:00:00.000Z',maj:v}];
S.data.domiciles=[{id:'do1',patient:'DUVAL Marc',patientId:'a2',jours:{},frequence:1}];await persist();await agEnregistrer();AGV.onglet='patients';AGV.recherche='';go('agenda')})()`); await sleep(1000);
await shot('01-liste');
await ok("[...document.querySelectorAll('table.list th')].map(t=>t.textContent).join()==='Patient,Téléphone,E-mail,Kiné habituel,Prochain rendez-vous'", 'liste : téléphone et e-mail, plus de naissance');
await ok("[...document.querySelectorAll('tr.sans-contact')].map(t=>t.dataset.pat).sort().join()==='d1,d2,f1'", 'sans aucun contact : ligne rouge pâle');
await ok("fuDoublons().map(d=>[d.a.id,d.b.id].sort().join('+')+d.force).sort().join()==='a1+a22,b1+b22,d1+d21'||fuDoublons().map(d=>d.a.id+d.b.id+d.force).join()", 'doublons : même nom et téléphone proche, frères et sœurs écartés');
await ok("$('[data-doublons] .nav-nb').textContent==='3'", 'nombre sur le bouton « Doublons »');
await clic('[data-doublons]'); await sleep(500); await shot('02-doublons'); await ok("$$('#fuListe .fu-l').length===3", 'fenêtre : trois paires'); await ok("fuDoublons().map(d=>d.a.nom+'/'+d.b.nom).join()==='DUVAL/DUVAL,MARTINES/MARTINEZ,PETIT/PETIT'||fuDoublons().map(d=>d.a.nom+'/'+d.b.nom).join()", 'par ordre alphabétique du nom'); await sansDebord();
await ev("$$('#fuListe .fu-l').find(l=>/PETIT/.test(l.innerText)).querySelector('[data-fun]').click()"); await sleep(500); await ok("$$('#fuListe .fu-l').length===2&&fuDoublons().length===2", '« Pas un doublon » : ne revient pas');
await ev("$$('#fuListe .fu-l').find(l=>/DUVAL/.test(l.innerText)).querySelector('[data-fuo]').click()"); await sleep(500); await shot('03-fusion');
await ok("/SMS reçu/.test($('[data-fuc=\"tel\"]').selectedOptions[0].text)&&/39 98 01 02/.test($('[data-fuc=\"tel\"]').selectedOptions[0].text)", 'téléphone proposé : le dernier SMS reçu');
await ok("/ancien@/.test($('[data-fuc=\"email\"]').selectedOptions[0].text)", 'e-mail proposé : le dernier envoyé');
await ok("/04 65 71 01 01/.test($('#fuNote').textContent.replace(/\\./g,' '))&&/neuf@/.test($('#fuNote').textContent)&&/adresse/.test($('#fuNote').textContent)||$('#fuNote').textContent", 'informations écartées annoncées');
await clic('.overlay:last-of-type footer [data-ok]'); await sleep(900);
await ok(`(()=>{const p=${P0('a1')},q=${P0('a2')};return !!p!==!!q&&!!p})()`, 'une seule fiche reste');
await ok(`(()=>{const p=${P0('a1')};return fuTel(p.tel)==='0639980102'&&fuTel(p.tel2)==='0639980101'&&p.email==='ancien@example.com'&&p.naissance==='1970-05-04'&&p.sansRappel&&/taxi/.test(p.note)&&/neuf@example/.test(p.note)&&/71/.test(p.note)&&/rue du Test|avenue du Mod/.test(p.note)||JSON.stringify(p)})()`, 'fiche : coordonnées utiles, le reste en note');
await ok(`${P0('a1')}.fusions[0].fiche.email==='neuf@example.com'&&${P0('a1')}.fusions[0].id==='a2'`, 'fiche retirée conservée entière');
await ok("agRdvPatient('a1').map(r=>r.id).sort().join()==='r1,r2,r4'&&(()=>{const r=AG.rdv.find(r=>r.id==='r1');return r.motif==='Genou'&&/radios/.test(r.note)&&/béquilles/.test(r.note)})()||JSON.stringify(agRdvPatient('a1'))", 'rendez-vous réunis, celui en double une seule fois avec ses deux notes');
await ok("AG.envois.every(e=>e.patientId==='a1')&&domDuPatient('a1').length===1&&agPatient('a2').id==='a1'", 'messages, domicile et ancien identifiant suivent');
await ev("(()=>{AG.rdv.push({...AG.rdv[0],id:'tard',patientId:'a2',date:D.addDays(J,9)});agIndex()})()"); await ok("AG.rdv.find(r=>r.id==='tard').patientId==='a1'", 'rendez-vous encore noté ailleurs sur l’ancienne fiche : relié'); await ev("AG.rdv=AG.rdv.filter(r=>r.id!=='tard')");
await ev("$$('.toast button').filter(b=>b.textContent==='Annuler').pop().click()"); await sleep(900);
await ok(`!!${P0('a1')}&&!!${P0('a2')}&&${P0('a1')}.tel==='0639980101'&&!${P0('a1')}.fusions&&agRdvPatient('a2').map(r=>r.id).sort().join()==='r3,r4'&&domDuPatient('a2').length===1`, '« Annuler » : tout redevient comme avant');
// Calendrier partagé : à la demande
await clic('[data-rg="ical"]'); await sleep(300); await shot('04-rapprocher'); await ok("$$('#fuIcal .fu-l').length===1&&$('[data-fus=\"0\"]').options.length===3&&$('[data-fus=\"0\"]').value===''", '« Marc D. » : deux fiches possibles, aucune choisie d’avance');
await mettre('[data-fus="0"]', 'a1'); await clic('[data-fur="0"]'); await sleep(400); await clic('.overlay:last-of-type footer [data-ok]'); await sleep(800);
await ok(`!${P0('f1')}&&${P0('a1')}.nom==='DUVAL'&&${P0('a1')}.icals.join()==='marc d'&&!${P0('a1')}.ical&&agRdvPatient('a1').some(r=>r.id==='r5')`, 'rapproché : nom complet gardé, nom du calendrier retenu');
await clic('[data-rg="choisir"]'); await sleep(300); await ok("$$('[data-fuq]').length===2&&$('[data-fug]').disabled", 'choisir deux fiches'); await fermerTout();
// Import
const importer = async (texte) => { await ev(`(()=>{api.pickImport=async()=>'x';api.lireTexte=async()=>({texte:${JSON.stringify(texte)},nom:'essai.csv',encodage:'UTF-8'});return ouvrirImportAgenda()})()`); await sleep(500); };
const csv = 'Nom;Prénom;Date de naissance;Portable;Email;Date;Heure;Kiné\nDuval;Marc;;0639980101;;' + '05/04/2027;14:00;KINE\nROUX;Lea;01/01/2010;0639980399;lea@example.com;06/04/2027;15:00;KINE\nNOUVEAU;Zoé;;0639980500;;07/04/2027;09:00;KINE\nNouveau;Zoe;02/02/1990;;zoe@example.com;08/04/2027;09:00;KINE\n';
const nom = await ev("P.get(K[0]).nom"); const avant = await ev('AG.patients.length+"|"+AG.rdv.length');
await importer(csv.replaceAll('KINE', nom)); await shot('05-import'); await ok("/dont 1 nouveau/.test($('#impBilan').textContent)||$('#impBilan').textContent", 'import : un seul nouveau patient annoncé');
await clic('.overlay:last-of-type footer [data-ok]'); await sleep(900);
await ok(`(()=>{const [p,r]='${avant}'.split('|').map(Number);return AG.patients.length===p+1&&AG.rdv.length===r+4&&AG.rdv.some(x=>x.date==='2027-04-05'&&x.patientId==='a1')||[AG.patients.length,p,AG.rdv.length,r].join()})()`, 'import : DUVAL Marc reconnu à son numéro, NOUVEAU Zoé créé une fois');
await ok(`(()=>{const c=${P0('c1')};return fuTels(c).map(fuTel).join()==='0639980301,0639980399'&&c.email==='lea@example.com'})()`, 'fiche existante complétée, l’autre numéro gardé');
const n = await ev('AG.patients.length+"|"+AG.rdv.length+"|"+AG.patients.map(p=>p.note).join()'); await importer(csv.replaceAll('KINE', nom)); await clic('.overlay:last-of-type footer [data-ok]'); await sleep(900); await ok(`AG.patients.length+"|"+AG.rdv.length+"|"+AG.patients.map(p=>p.note).join()===${JSON.stringify(n)}`, 'même fichier importé deux fois : rien en double');
bilan();
