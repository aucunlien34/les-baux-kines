// 2.39.0 : application mobile, fiche du patient modifiable
import { ev, v, ok, sleep, clic, mettre, fermerTout, telephone, bilan } from '../harnais.mjs';
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.messages=[];const h='2026-01-01T08:00:00.000Z',pt=(id,nom,x={})=>({id,civilite:'',nom,prenom:'Test',naissance:'1960-02-03',tel:'0639980777',tel2:'',email:'',adresse:'',kineId:'',note:'',creeLe:h,maj:h,...x});
AG.patients.push(pt('f1','FICHIER',{adresse:'1 rue Ancienne'}),pt('f2','INTACT'));agIndex();await persist();await agEnregistrer();go('agenda')})()`); await sleep(600);
const t = await telephone('agPraticiens()[1].id'), { m, photo, attendre } = t;
const F = "agPatient('f1')", champ = (k, x) => mettre(`[data-f=${k}]`, x, m), envoi = () => m("$('#pfOk').click()"), ouvre = async () => { await attendre("!!$('#pModif')"); await m("$('#pModif').click()"); await attendre("!!$('#pfOk')"); };
await m("aller(ecranPatient,'f1')"); await attendre("!!$('#pModif')"); await photo('01-fiche');
await ouvre(); await photo('02-formulaire');
await ok("$('[data-f=tel]').value==='0639980777'&&$('[data-f=adresse]').value==='1 rue Ancienne'&&$('[data-f=naissance]').value==='1960-02-03'&&document.documentElement.scrollWidth<=innerWidth", 'formulaire rempli, sans débordement', m);
await ok("$('[data-f=kineId]').options.length>2&&!/SECRET/.test($('#ecran').innerText)", 'kinés proposés', m);
// Coordonnées ; adresse changée entre-temps sur le PC
await ev(`(async()=>{${F}.adresse='2 rue du PC';await agEnregistrer()})()`);
await champ('tel', '0639980888'); await champ('tel2', '0465710199'); await champ('email', 'essai@exemple.fr'); await envoi(); await attendre("/0639980888/.test($('#ecran').innerText)"); await photo('03-modifiee');
await ok(`(()=>{const p=${F};return p.tel==='0639980888'&&p.tel2==='0465710199'&&p.email==='essai@exemple.fr'&&p.maj>'2026-02'||JSON.stringify(p)})()`, 'coordonnées enregistrées sur le PC');
await ok(`${F}.adresse==='2 rue du PC'&&${F}.nom==='FICHIER'&&${F}.naissance==='1960-02-03'`, 'champs non touchés : la modification du PC est gardée');
await ok("agChercher('0639980888',5).some(p=>p.id==='f1')", 'retrouvé par son nouveau numéro');
// Identité, kiné, rappels
await ouvre(); await champ('nom', 'nouveau-nom'); await champ('prenom', 'jean-paul'); await champ('civilite', 'M.'); await m("$('[data-f=kineId]').selectedIndex=2;$('[data-f=sansRappel]').checked=true;1"); await envoi(); await attendre("/NOUVEAU-NOM/.test($('#titre').textContent)");
await ok(`(()=>{const p=${F};return p.nom==='NOUVEAU-NOM'&&p.prenom==='Jean-Paul'&&p.civilite==='M.'&&!!P.get(p.kineId)&&p.sansRappel===true||JSON.stringify(p)})()`, 'nom mis en forme, civilité, kiné, sans rappel');
// Refus
await ouvre(); await champ('nom', ' '); await envoi(); await sleep(400); await ok("!!$('#pfOk')", 'nom vide : refusé', m); await champ('nom', 'NOUVEAU-NOM'); await champ('email', 'pas-une-adresse'); await envoi(); await sleep(400); await ok("!!$('#pfOk')", 'e-mail incorrect : refusé', m);
const nb = t.dialogues.length; await m("$('#retour').click()"); await sleep(500); v(t.dialogues.length === nb + 1, 'retour avec une saisie : confirmation'); await ok(`${F}.email==='essai@exemple.fr'`, 'saisie abandonnée : rien d’enregistré');
await ouvre(); const m0 = await ev(`${F}.maj`); await envoi(); await attendre("!!$('#pModif')"); await ok(`${F}.maj==='${m0}'`, 'sans changement : rien de modifié'); v(t.dialogues.length === nb + 1, 'sans changement : aucune question');
await ok("agendaMobile({action:'patientModifier',id:'f1',champs:{naissance:'2999-01-01'}}).then(()=>false,()=>true)", 'date de naissance future : refusée');
await ok("agendaMobile({action:'patientModifier',id:'f1',champs:{id:'zz',creeLe:'x',note:'x'}}).then(()=>agPatient('f1').id==='f1'&&agPatient('f1').creeLe!=='x'&&agPatient('f1').note==='')", 'autres champs : ignorés');
// Champ effacé
await ouvre(); await champ('tel2', ''); await envoi(); await attendre("!!$('#pModif')"); await ok(`${F}.tel2===''`, 'numéro effacé');
// Fiche déjà ouverte sur le PC pendant la modification au téléphone
await ev(`ouvrirPatient(${F},{onglet:'fiche'})`); await sleep(500); await mettre('#ptAdr', '3 rue Neuve'); await ouvre(); await champ('tel', '0639980999'); await envoi(); await attendre("/0639980999/.test($('#ecran').innerText)");
await clic('.overlay [data-ok]'); await sleep(700); await ok(`${F}.tel==='0639980999'&&${F}.adresse==='3 rue Neuve'||JSON.stringify(${F})`, 'fiche ouverte sur le PC puis enregistrée : les deux modifications restent'); await fermerTout();
await ev(`ouvrirPatient(${F},{onglet:'fiche'})`); await sleep(400); await mettre('#ptTel', ''); await clic('.overlay [data-ok]'); await sleep(600); await ok(`${F}.tel===''`, 'PC : numéro effacé'); await fermerTout();
// Saisie du PC reprise après une réouverture (brouillon)
await ev(`ouvrirPatient(${F},{onglet:'fiche',brouillon:{email:'reprise@exemple.fr'}})`); await sleep(400); await clic('.overlay [data-ok]'); await sleep(600); await ok(`${F}.email==='reprise@exemple.fr'&&${F}.adresse==='3 rue Neuve'`, 'PC : saisie reprise bien enregistrée'); await fermerTout();
await ok("agPatient('f2').tel==='0639980777'&&agPatient('f2').nom==='INTACT'", 'autre patient intact');
// PC plus ancien
await m("window.zApi=agApi;agApi=async c=>{const r=await zApi(c);delete r.fiche;return r};S.pile=[];aller(ecranPatient,'f1')"); await attendre("!!$('#pNote')"); await ok("!$('#pModif')", 'PC plus ancien : pas de bouton', m); await m("agApi=zApi;1");
v(t.erreurs.length === 0 || t.erreurs.join('\n'), 'téléphone : aucune erreur');
bilan();
