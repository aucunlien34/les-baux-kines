const { ev, shot, v, sleep, clic, clicXY, touche, bilan } = await import('../harnais.mjs');
const ok = async (e, t) => { const x = await ev(e); v(x === true || JSON.stringify(x), t); };
const met = async (s, x) => { await ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(700); };
const fermer = async () => { await ev(`fenHaut()&&fenHaut().close()`); await sleep(300); await ev(`[...document.querySelectorAll('.overlay:not([hidden]) button')].filter(b=>/Fermer sans/.test(b.innerText)).forEach(b=>b.click())`); await sleep(300); };
const heure = async (h, col = 0) => { const p = JSON.parse(await ev(`(()=>{const c=document.querySelectorAll('.ag-col')[${col}],k=document.querySelector('#agCorps');k.scrollTop=Math.max(0,(agMin('${h}')-agBornes()[0])*AG_PX-150);const r=c.getBoundingClientRect();return JSON.stringify({x:r.x+r.width/2,y:r.y+(agMin('${h}')-agBornes()[0])*AG_PX+4})})()`)); await clicXY(p.x, p.y); await sleep(600); };
const J = `[...document.querySelectorAll('#clRes .cr-jour-t b')].map(b=>b.innerText).join()`;
await ev("crVue('jour')"); // cet essai lit l'affichage jour par jour
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.settings.agenda.materiels=[{id:'mpis',nom:'Piscine',quantite:5,duree:45,favori:true},{id:'mpre',nom:'Pressothérapie',quantite:1,duree:20}];S.data.absences=[];agIndex();await agEnregistrer();go('agenda');AGV.onglet='agenda';AGV.vue='cabinet';AGV.date='2027-02-01';render();ouvrirRdv({praticienId:'k-hebrard',date:'2027-02-01',patientId:AG.patients[0].id},{option:'cher'})})()`); await sleep(1200);
if (process.env.SOMBRE) await ev("localStorage.setItem('lbk-sombre','1');document.body.classList.add('sombre')");
console.log('jours ouverts', await ev(`JSON.stringify([agReglages().jours,agBornes()])`)); await shot('01-ouvert');
// --- plusieurs jours sur une ligne : lundi, mardi, vendredi après 17 h
await clic('[data-dj="0"][value="1"]'); await ok(`document.activeElement.matches('[data-dj="0"][value="1"]')&&!document.querySelector('[data-djt="0"]').checked`, 'jour coché, « Tous les jours » décoché, focus gardé');
await clic('[data-dj="0"][value="2"]'); await clic('[data-dj="0"][value="5"]'); await met('[data-dt="0"]', 'apres'); await met('[data-da="0"]', '17:00');
await met('#clNb', '3'); await met('#clSem', '4');
await ok(`${J}==='Lundi,Mardi,Vendredi'||${J}`, 'lundi, mardi, vendredi seulement');
await ok(`[...document.querySelectorAll('#clRes .cr-h')].every(b=>parseInt(b.innerText)>=17)||false`, 'tous après 17 h');
await ok(`/^Mercredi, jeudi/.test(document.querySelector('.cr-oublies').innerText)||document.querySelector('.cr-oublies').innerText`, 'jours sans condition signalés'); await shot('02-trois-jours'); await ok(`(()=>{const a=document.querySelector('.cr-dj').getBoundingClientRect(),b=document.querySelector('.cr-hor').getBoundingClientRect();return b.top>=a.bottom&&Math.abs(a.left-b.left)<1})()`, 'heure sous les jours');
// 5 séances : pas assez de jours -> mercredi et jeudi en « autres »
await met('#clNb', '5'); console.log(await ev(J)); await ok(`/Autres possibilités/.test(document.querySelector('#clRes').innerText)&&/Mercredi/.test(${J})&&/Jeudi/.test(${J})`, 'sans indisponibilité : mercredi et jeudi en repli');
// --- indisponibilité : mercredi
await clic('[data-clnplus]'); await ok(`/cochez au moins un jour/.test(document.querySelector('.cr-dispo.non').innerText)&&document.activeElement.dataset.dj==='n0'`, 'indisponibilité ajoutée, à cocher');
await clic('[data-dj="n0"][value="3"]'); await sleep(600); await ok(`!/Mercredi/.test(${J})&&/Jeudi/.test(${J})||${J}`, 'mercredi : plus jamais proposé'); await ok(`!/mercredi/i.test(document.querySelector('.cr-oublies').innerText)`, 'mercredi : plus signalé'); await shot('03-indispo');
// partielle : lundi 17 h à 18 h 30
await clic('[data-clnplus]'); await clic('[data-dj="n1"][value="1"]'); await met('[data-dt="n1"]', 'entre'); await met('[data-da="n1"]', '17:00'); await met('[data-db="n1"]', '18:00');
await ok(`(()=>{const c=[...document.querySelectorAll('#clRes .cr-jour')].filter(x=>/^Lundi/.test(x.innerText)).flatMap(x=>[...x.querySelectorAll('.cr-h')].map(b=>b.innerText));return c.length>0&&!c.some(x=>/^17/.test(x))||c.join()})()`, 'lundi 17 h à 18 h : exclu, 18 h encore proposé'); await shot('04-partielle');
// valider / modifier / supprimer
const av = await ev(J), l1 = await ev("document.querySelector('[data-dok=\"n1\"]').getBoundingClientRect().width");
await ok("document.querySelectorAll('.cr-resume').length===2&&document.querySelector('[data-dok=\"n1\"]').innerText==='Valider'", 'ajouter une ligne valide les précédentes'); await clic('[data-dok="0"]'); await clic('[data-dok="0"]'); await ok("document.querySelector('.cr-resume').innerText==='Lundi, mardi, vendredi après 17 h'&&!document.querySelector('[data-dj=\"0\"]')&&document.activeElement.innerText==='Modifier'||document.querySelector('.cr-resume').innerText", 'validée : résumé et « Modifier »');
await clic('[data-dok="n1"]'); await ok("[...document.querySelectorAll('.cr-resume')].pop().innerText==='Lundi entre 17 h et 18 h'", 'indisponibilité validée'); await shot('04b-validees');
await ok("document.querySelector('[data-dok=\"0\"]').getBoundingClientRect().width==="+l1, 'boutons de même taille'); await ok("(()=>{const x=[...document.querySelectorAll('.cr-suppr')].map(b=>Math.round(b.getBoundingClientRect().right));return new Set(x).size===1})()", 'boutons alignés en bout de ligne'); await ok(J+'==='+JSON.stringify(av), 'propositions inchangées');
await clic('[data-dok="0"]'); await ok("document.querySelectorAll('[data-dj=\"0\"]:checked').length===3&&document.querySelector('[data-dok=\"0\"]').innerText==='Valider'", '« Modifier » : saisie retrouvée');
await clic('[data-clnplus]'); await ok("document.querySelector('[data-dok=\"n2\"]').disabled", 'sans jour : « Valider » grisé'); await ok("document.querySelector('[data-dok=\"0\"]').innerText==='Modifier'", 'ligne modifiée validée par l’ajout'); await clic('[data-cldplus]'); await ok("document.querySelector('[data-dok=\"n2\"]').innerText==='Valider'", 'indisponibilité sans jour : reste à remplir'); await clic('[data-dx="1"]'); await clic('[data-dx="n2"]');
// moteur : aucune séance interdite, tous les chemins (jours, liste, approchantes)
await ok(`(()=>{const base=crCriteres({patientId:AG.patients[0].id});const I=[{jours:[3],tous:false,type:''},{jours:[1],tous:false,type:'entre',a:'17:00',b:'18:00'}];const mal=(d,m,du)=>{const w=D.parse(d).getDay();return w===3||(w===1&&m<1080&&m+du>1020)};let n=0,bad=0;for(const disp of [[],[{jours:[3],type:'',a:'17:00',b:'10:00'}],[{jours:[1,2,5],type:'apres',a:'17:00',b:'10:00'}],[{jours:[1],type:'entre',a:'17:00',b:'18:00'}]])for(const nb of [1,2,5])for(const s of [1,4]){const c={...base,de:'2027-02-01',dispos:disp,indispos:I,nb,semaines:s,duree:30};const l=[];crJours(c).jours.concat(crJours(c).autres).forEach(j=>j.kines.forEach(k=>k.tous.forEach(x=>x.seances.forEach(y=>l.push([y.date,y.m])))));crListe(c).forEach(x=>l.push([x.d,agMin(x.h)]));const r=crChercher(c);[...r.exact,...r.proche].forEach(p=>p.l.forEach(x=>x.seances.forEach(y=>l.push([y.date,y.m]))));n+=l.length;bad+=l.filter(([d,m])=>mal(d,m,30)).length}return n>100&&bad===0||n+' '+bad})()`, 'aucun horaire interdit, quel que soit le chemin');
await clic('[data-dx="n1"]'); await ok(`document.querySelectorAll('.cr-dispo.non').length===1`, 'indisponibilité retirée');
await clic('[data-cldplus]'); await ok(`document.querySelector('[data-dj="1"][value="4"]').checked&&!document.querySelector('[data-dj="1"][value="3"]').checked`, 'disponibilité ajoutée : jours restants, sauf mercredi'); await shot('05-dispo2');
await ok(`(()=>{const p=document.querySelector('#clDispos').getBoundingClientRect();return [...document.querySelectorAll('#clDispos *')].every(e=>e.getBoundingClientRect().right<=p.right+1)})()`, 'rien ne dépasse');
// clavier : espace sur une case
await ev(`document.querySelector('[data-djt="1"]').focus()`); await clic('[data-djt="1"]'); await ok(`document.querySelector('[data-djt="1"]').checked&&!document.querySelector('[data-dj="1"]:checked')`, '« Tous les jours » décoche les jours');
await clic('[data-dx="1"]'); await met('#clNb', '2');
// --- choix d'un lundi, et retour à la saisie
await ev(`document.querySelector('#clRes .cr-h').scrollIntoView({block:'center'})`); await clic('#clRes .cr-h'); await shot('06-choisi'); await clic('[data-crok]'); await sleep(600);
await ok(`document.querySelectorAll('.rdv-lg').length===1&&document.querySelectorAll('#rdvDates .ag-mc-l').length===4||document.querySelectorAll('#rdvDates .ag-mc-l').length`, 'lundi pendant 4 semaines dans la saisie');
// --- la planification à la main n'est pas bloquée : ajout d'un jour, le mercredi
await clic('#rdvPlus'); await sleep(700); await ok(`AGV.vue==='semaine'&&!!document.querySelector('#agDeplacer')`, 'Ajouter un jour : planning en semaine'); await shot('07-ajout');
await heure('11:00', 2); await ok(`(()=>{const l=[...document.querySelectorAll('.rdv-lg')].map(e=>e.querySelector('.rdv-lg-j').innerText+' '+e.querySelector('[data-lgc="heure"]').value);return l.length===2&&l.includes('Mercredi 11:00')||l.join()})()`, 'mercredi ajouté'); await shot('08-deux-jours');
// même jour deux fois : avertit, sans bloquer
await clic('#rdvPlus'); await sleep(700); await heure('14:00', 2); await ok(`/Mettre quand même/.test(document.body.innerText)&&/Déjà un rendez-vous ce jour-là/.test(document.body.innerText)`, 'même jour : avertissement'); await shot('09-meme-jour');
await ev(`[...document.querySelectorAll('.overlay:not([hidden]) button')].find(b=>b.innerText==='Mettre quand même').click()`); await sleep(700); await ok(`document.querySelectorAll('.rdv-lg').length===3||document.querySelectorAll('.rdv-lg').length`, '« Mettre quand même » : ajouté');
// --- enregistrer et imprimer : vrai PDF, sans ouvrir le lecteur
await ev(`(()=>{window.PDFS=[];const v=api.generatePdf.bind(api);api.generatePdf=async(o)=>{const r=await v({...o,open:false});PDFS.push({r,html:o.html});return r}})()`).catch(()=>{});
await clic('[data-okimp]'); await sleep(1500); await shot('10-imprimer');
await ok(`AG.rdv.length===12||AG.rdv.length`, '12 rendez-vous enregistrés');
await ok(`/Nouveaux rendez-vous\\s*\\(12\\)/.test(fenHaut().ov.innerText)&&/à venir\\s*\\(12\\)/.test(fenHaut().ov.innerText)&&/passés\\s*\\(0\\)/.test(fenHaut().ov.innerText)||fenHaut().ov.innerText`, 'choix de l’impression');
await clic('[name="ipQuoi"][value="passes"]'); await ok(`fenHaut().ov.querySelector('[data-ok]').disabled`, 'aucun passé : Imprimer grisé');
await clic('[name="ipQuoi"][value="periode"]'); await met('#ipAu', '2027-02-14'); await ev(`(()=>{const e=document.querySelector('#ipDu');e.value='2027-02-08';e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(300); await shot('11-periode'); await ok(`/période\\s*\\(3\\)/.test(fenHaut().ov.innerText)||fenHaut().ov.innerText`, 'période : 3 rendez-vous');
await clic('[name="ipQuoi"][value="avenir"]'); await clic('.overlay:not([hidden]) [data-ok]'); await sleep(4000);
console.log('PDF', await ev(`JSON.stringify(PDFS.map(x=>x.r))`)); await ok(`PDFS.length===1&&PDFS[0].r.ok===true&&(PDFS[0].html.match(/<tr class/g)||[]).length===12`, 'PDF créé, 12 lignes');
// --- déplacer : même panneau
await ev(`ouvrirCreneauLibre({deplacer:AG.rdv[0]})`); await sleep(900); await clic('[data-clnplus]'); await clic('[data-djt="n0"]'); await sleep(500); await ok(`!document.querySelector('#clRes [data-cl], #clRes [data-crh], #clRes [data-cr]')`, 'déplacer : indisponible tous les jours, rien de proposé'); await shot('12-deplacer');
await ok(`document.querySelectorAll('.cr-dispo.oui .cr-etat').length>0&&getComputedStyle(document.querySelector('.cr-dispo.oui')).borderLeftWidth==='3px'`, 'Disponible : barre verte');
await ev("document.body.classList.add('sombre')"); await shot('13-sombre');
await ev(`document.querySelector('[data-dx="0"]').click()`); await sleep(500); await ok(`!document.querySelector('.cr-dispo.oui')&&!document.querySelector('.cr-oublies')`, 'dernière disponibilité supprimée : tous les jours');

bilan();
