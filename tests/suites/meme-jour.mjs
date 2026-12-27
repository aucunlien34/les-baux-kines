process.env.BAC = process.env.BAC || 'bac-390';
const { ev, shot, v, sleep, clic, clicXY, taper, bilan, send } = await import('../harnais.mjs');
const J = JSON.stringify, d1 = (x) => (typeof x === 'string' && /Error/.test(x) ? x : x === true || J(x));
const ok = async (e, t) => v(d1(await ev(e)), t);
const bouton = (txt) => clic(`([...document.querySelectorAll('.overlay:not([hidden]) button')].filter((b)=>b.innerText.trim()===${J(txt)}).pop())`);
if (process.env.SOMBRE) await ev("localStorage.setItem('lbk-sombre','1');document.body.classList.add('sombre')");
const T = JSON.parse(await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];agIndex();window.z_pdf=[];api.generatePdf=async(o)=>{z_pdf.push(o);return{ok:true}};
 const k='k-hebrard',rg=S.data.settings.agenda,L=[1,2,3,4,5].reduce((o,j)=>(o[j]=[['08:00','19:00']],o),{});const k2=agPraticiens().find(x=>x.id!==k).id;rg.horaires=rg.horaires||{};rg.horaires[k]=L;rg.horaires[k2]=L;
 const [A,B,C]=AG.patients.slice(0,3);A.tel='0612345678';
 const mk=(id,p,date,heure,x={})=>AG.rdv.push({id,praticienId:k,patientId:p.id,date,heure,duree:30,materiels:[],motif:'',note:'',type:'',statut:'',creeLe:'2026-01-01T08:00:00Z',maj:agNow(),...x});window.z_mk=mk;
 const M='2027-02-02',m=rg.materiels[0].id;
 mk('a1',A,M,'10:00');mk('a2',A,'2027-02-09','10:00');mk('a3',A,'2027-02-16','11:00',{statut:'annule',annulePar:'patient',annuleLe:'2026-12-20T09:00:00Z'});mk('a4',A,'2027-02-23','11:00',{statut:'annule',annulePar:'cabinet',annuleLe:'2026-12-21T09:00:00Z',annulationId:'op9'});
 mk('p1',A,'2026-11-03','10:00',{statut:'venu'});mk('p2',A,'2026-11-10','10:00',{statut:'absent'});mk('p3',A,'2026-11-17','10:00',{statut:'annule',annulePar:'patient',annuleLe:'2026-11-17T07:00:00Z'});
 mk('b1',B,M,'14:00',{materiels:[m]});mk('b2',B,M,'15:00');agIndex();await agEnregistrer();return JSON.stringify({k,k2,M,A:A.id,B:B.id,C:C.id})})()`));
console.log(J(T));
await ev(`go('agenda')`); await ev(`AGV.onglet='agenda';AGV.vue='cabinet';AGV.date='${T.M}';render()`); await sleep(500);

// --- 1. même jour, même heure
await ev(`ouvrirRdv({praticienId:'${T.k2}',patientId:'${T.A}',date:'${T.M}',heure:'10:00',duree:30})`); await sleep(500);
await ok(`document.querySelector('#rdvMemeJour').classList.contains('rouge')`, 'fiche : bandeau rouge à la même heure');
await clic('.modal footer [data-ok]'); await sleep(500);
await ok(`/Patient déjà pris à la même heure/.test(fenHaut().ov.innerText)&&AG.rdv.length===9`, 'enregistrer : confirmation, rien de pris'); await shot('01-confirmation');
await bouton('Revenir'); await sleep(300); await ev(`fenHaut().close()`);
await ev(`void deplacerRdv(AG.rdv.find(r=>r.id==='a2'),{date:'${T.M}',praticienId:'${T.k2}',heure:'10:15',duree:30})`); await sleep(400); await bouton('Déplacer les rdv choisis'); await sleep(500);
await ok(`[...document.querySelectorAll('.toast.rouge')].some(t=>/à la même heure/.test(t.innerText))`, 'déplacement : notification rouge');
await ev(`(async()=>{Object.assign(AG.rdv.find(r=>r.id==='a2'),{date:'2027-02-09',praticienId:'${T.k}',heure:'10:00'});agIndex();await agEnregistrer();document.querySelectorAll('.toast').forEach(t=>t.remove());render()})()`);
await ok(`(async()=>{const p=agConfirmerPose(AG.rdv.find(r=>r.id==='a2'),{date:'${T.M}',praticienId:'${T.k2}',heure:'10:00'});await new Promise(r=>setTimeout(r,200));const t=fenHaut()&&/même heure/.test(fenHaut().ov.innerText);if(fenHaut())fenHaut().close();await p;return !!t})()`, 'glisser-déposer : question avant de poser');
await ev(`{AGV.selection={slots:[{date:'${T.M}',prat:'${T.k2}',heure:'10:00'}],patientId:'${T.A}',duree:30,materiels:[]};render();validerSelection()}`); await sleep(500);
await ok(`!!document.querySelector('#vsListe .ag-meme-jour.rouge')&&/même heure/.test(document.querySelector('#vsListe .ag-mc-pb').innerText)`, 'résumé d’une série : bandeau rouge et conflit'); await shot('02-resume');
await bouton('Revenir au planning'); await sleep(400); await ok(`!fenHaut()&&!!AGV.selection`, 'résumé : « Revenir au planning » marche'); await ev(`{AGV.selection=null;render()}`);

// --- 3. pas de sélection de texte
await ok(`getComputedStyle(document.querySelector('.ag-ev')).userSelect==='none'`, 'planning : texte non sélectionnable');
{ const p = JSON.parse(await ev(`(()=>{const e=document.querySelector('.ag-ev[data-rdv="b2"]');e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();return JSON.stringify({x:r.x+30,y:r.y+8})})()`));
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount: 1 }); for (let i = 1; i < 8; i++) await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x + 8 * i, y: p.y + 9 * i, button: 'left', buttons: 1 }); await sleep(200);
  await ok(`String(getSelection())===''`, 'glisser un rendez-vous : aucun texte sélectionné'); await shot('03-glisser');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: p.x, y: p.y, button: 'left', buttons: 1 }); await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount: 1 }); await sleep(500); await ev(`while(fenHaut())fenHaut().close()`); }

// --- 4/5. liste des rdv
await ev(`localStorage.removeItem('lbk-liste-rdv');ouvrirPatient(agPatient('${T.A}'))`); await sleep(500);
await ok(`/Liste des rdv/.test(document.querySelector('[data-rg="liste"]').innerText)&&!document.querySelector('[data-rg="avenir"]')&&document.querySelectorAll('#ptListe tbody tr').length===4`, 'fiche patient : « Liste des rdv », à venir');
await ok(`(()=>{const t=document.querySelector('#ptListe').innerText;return /11:00[\\s\\S]*Annulé par le patient/.test(t)&&/Annulé par le cabinet/.test(t)})()`, 'annulés : date, heure, par qui');
await clic('[data-lrf="passes"]'); await sleep(300); await ok(`document.querySelectorAll('#ptListe .lr-table').length===2&&document.querySelectorAll('#ptListe tbody tr').length===7&&!!document.querySelector('#ptStats')`, 'les deux cochés : à venir et passés'); await shot('04-liste');
await clic('[data-lrf="avenir"]'); await sleep(300); await ok(`document.querySelectorAll('#ptListe tbody tr').length===3`, 'passés seulement');
await clic('[data-lrf="passes"]'); await sleep(300); await ok(`document.querySelectorAll('#ptListe tbody tr').length===4`, 'jamais une liste vide : à venir revient');
await clic('[data-ck="a1"]'); await clic('[data-ck="a3"]'); await clic('[data-lrimp]'); await sleep(400); await shot('05-imprimer'); await ok(`/2 rendez-vous/.test(fenHaut().ov.innerText)`, 'imprimer : 2 cochés'); await bouton('Imprimer'); await sleep(500);
await ok(`z_pdf.length===1&&(z_pdf[0].html.match(/<tr class/g)||[]).length===2&&/Annulé par le patient/.test(z_pdf[0].html)`, 'PDF : les 2 rendez-vous cochés');
await ev(`fenHaut().close()`); await ev(`ouvrirRdv(AG.rdv.find(r=>r.id==='a1'),{onglet:'liste'})`); await sleep(500);
await ok(`document.querySelectorAll('#rdvListe tbody tr').length===4&&!!document.querySelector('#rdvListe [data-lrimp]')&&/ce rendez-vous/.test(document.querySelector('#rdvListe tr.ici').innerText)`, 'fiche du rendez-vous : même liste, même impression'); await shot('06-rdv-liste');

// --- 7. précédent / suivant
await clic('[data-rg="fiche"]'); await sleep(300); await clic('.overlay:not([hidden]) [data-prec]'); await sleep(300); await ok(`!document.querySelector('[data-rg-cat="liste"]').hidden`, 'précédent : rubrique précédente');
await clic('.overlay:not([hidden]) [data-suiv]'); await sleep(300); await ok(`!document.querySelector('[data-rg-cat="fiche"]').hidden`, 'suivant : rubrique suivante');
await bouton('Fiche complète'); await sleep(500); await ok(`fenVisibles().length===2`, 'fiche complète au-dessus');
await clic('.overlay:not([hidden]):not(.dessous) [data-prec]'); await sleep(400); await ok(`fenVisibles().length===1&&!!document.querySelector('#rdvFiche')`, 'précédent : fenêtre du dessous');
await clic('.overlay:not([hidden]) [data-suiv]'); await sleep(500); await ok(`fenVisibles().length===2&&!!document.querySelector('#ptListe')`, 'suivant : la fiche patient se rouvre');
await ev(`while(fenHaut())fenHaut().close()`); await sleep(800);
await ev(`{S.data.settings.rappels=Object.assign({},rpReglages(),{sms:true,mail:false,smsHeure:'23:45',cabinet:'Les Baux Kinés',tel:'0490000000'});for(const x of ['a3','a4'])AG.rdv.find(r=>r.id===x).absPrevenu='';agIndex();ouvrirAbsenceImprevue()}`); await sleep(500);
await ok(`!!document.querySelector('[data-aiop]')`, 'menu Annulation : annulations récentes');
await clic('[data-aiop]'); await sleep(500); await ok(`!document.querySelector('#asCorps').hidden&&document.querySelector('#aiForm').hidden&&!!document.querySelector('[data-lp]')&&FEN.length===1`, 'annulation récente : suivi dans la même fenêtre'); await shot('07-annulation');
await clic('[data-asimp]'); await sleep(400); await ok(`z_pdf.length===2&&/Rendez-vous annulés/.test(z_pdf[1].html)`, 'annulation : liste imprimée');
await clic('[data-aineuf]'); await sleep(500); await ok(`!document.querySelector('#aiForm').hidden&&document.querySelector('#asCorps').hidden&&FEN.length===1`, 'nouvelle annulation : sans changer de fenêtre');
await ev(`while(fenHaut())fenHaut().close()`); await sleep(800);
await ev(`go('agenda')`); await clic('[data-onglet="patients"]'); await sleep(300); await ev(`go('annuaire')`); await sleep(300); await clic('#pagePrec'); await sleep(400); await ok(`S.view==='agenda'&&AGV.onglet==='patients'`, 'écrans : précédent'); await clic('#pageSuiv'); await sleep(400); await ok(`S.view==='annuaire'`, 'écrans : suivant');
await ev(`go('parametres')`); await sleep(300); await ev(`document.querySelectorAll('[data-pm]')[2].click()`); await sleep(200); await clic('#pagePrec'); await sleep(300); await ok(`S.view==='parametres'&&document.querySelectorAll('[data-pm]')[0].classList.contains('on')`, 'paramètres : rubrique précédente');

// --- 9/10. patients
await ev(`{go('agenda');AGV.onglet='patients';AGV.recherche='';render()}`); await sleep(400);
await ok(`(()=>{const n=[...document.querySelectorAll('[data-pat]')].map(t=>agPatient(t.dataset.pat));return n.length>=140&&n.every((p,i)=>!i||agParNom(n[i-1],p)<=0)})()`, 'patients : ordre alphabétique des noms');
await ok(`/inactif/.test(document.querySelector('#agContenu table').innerText)`, 'patients : « inactif »'); await shot('08-patients');
await clic('#agCherche'); const lettre = await ev(`agPatient('${T.A}').nom.slice(0,1)`); await taper(lettre.toLowerCase());
const n1 = await ev(`document.querySelectorAll('[data-pat]').length`); await taper((await ev(`agPatient('${T.A}').nom.slice(1,2)`)).toLowerCase()); const n2 = await ev(`document.querySelectorAll('[data-pat]').length`);
v(n1 < 150 && n2 <= n1 && n2 > 0 || J([n1, n2]), 'la liste se réduit à chaque frappe (' + n1 + ' puis ' + n2 + ')');
await ok(`document.querySelector('#agResultats').hidden&&document.activeElement.id==='agCherche'&&[...document.querySelectorAll('[data-pat]')].some(x=>x.dataset.pat==='${T.A}')`, 'sans suggestions'); await shot('09-filtre');
await ev(`{AGV.recherche='';AGV.onglet='agenda';render()}`); await sleep(300); await clic('#agCherche'); await taper(lettre.toLowerCase()); await sleep(200);
await ok(`(()=>{const l=[...document.querySelectorAll('.ag-res')].map(x=>x.innerText);const i=l.findIndex(x=>/inactif/.test(x));return l.length>1&&/prochain/.test(l[0])&&i>0&&l.slice(i).every(x=>!/prochain/.test(x))})()`, 'suggestions : actifs d’abord, puis « inactif »'); await shot('10-suggestions'); await ev(`{AGV.recherche='';render()}`);

// --- 8. autre fenêtre alors qu'une est masquée
await ev(`ouvrirPatient(agPatient('${T.B}'))`); await sleep(400); await clic('.overlay:not([hidden]) [data-masquer]'); await sleep(400); await ev(`ouvrirRappels('liste')`); await sleep(500);
await ok(`FEN.length===1&&/Rappels/.test(fenHaut().ov.innerText)&&!document.querySelector('#fenetre')`, 'rien à perdre : la masquée disparaît');
await clic('.overlay:not([hidden]) [data-prec]'); await sleep(500); await ok(`FEN.length===1&&fenHaut().nav.cle==='pt:${T.B}'`, 'précédent : elle peut revenir'); await ev(`while(fenHaut())fenHaut().close()`); await sleep(700);
const salir = async () => { await ev(`ouvrirPatient(agPatient('${T.B}'),{onglet:'fiche'})`); await sleep(400); await clic('#ptNote'); await taper('à garder'); await clic('.overlay:not([hidden]) [data-masquer]'); await sleep(400); };
await salir(); await ev(`ouvrirRappels('liste')`); await sleep(700); await ok(`fenVisibles().length===1&&/Rappels/.test(fenHaut().ov.innerText)&&fenMasquees().length===1&&document.querySelector('#ptNote').value==='à garder'`, 'saisie en cours : la fenêtre demandée s’ouvre, la masquée attend'); await shot('11-attend');
await ev(`fenHaut().close()`); await sleep(300); await clic('#fenetre .fen-voir'); await sleep(400); await ok(`fenHaut().nav.cle==='pt:${T.B}'&&document.querySelector('#ptNote').value==='à garder'`, 'reprise : saisie gardée');
await clic('.overlay:not([hidden]) [data-masquer]'); await sleep(400); await clic('#fenetre .fen-x'); await sleep(400); await bouton('Fermer sans enregistrer'); await sleep(400); await ok(`FEN.length===0&&!document.querySelector('#fenetre')`, 'croix : fermée après confirmation'); await ev(`ouvrirRappels('liste')`); await sleep(600); await shot('12-rappels');

// --- 11 à 13. rappels › envoi
await clic('[data-rg="reglages"]'); await sleep(400);
await ok(`!!document.querySelector('#rpBlocSms')&&!!document.querySelector('#rpBlocMail')&&(document.querySelector('#rpBlocSms [data-testappli]').compareDocumentPosition(document.querySelector('#rpBlocSms [data-qrsms]'))&4)===4`, 'envoi : SMS et e-mail séparés, « Tester » avant « Installer »'); await shot('13-envoi'); await ok(`!document.querySelector('[data-rg-cat="reglages"] .rp-codes')`, 'mots clés : plus dans « Envoi »'); await clic('[data-rg="messages"]'); await sleep(300); await clic('[data-motscles]'); await sleep(200);
await ev(`(()=>{const s=(k,x)=>{const e=document.querySelector('[data-fmt="'+k+'"]');e.value=x;e.dispatchEvent(new Event('change',{bubbles:true}))};s('heure','points');s('jour','court');s('civilite','long');const c=document.querySelector('#rpCab');c.value='Cabinet X';c.dispatchEvent(new Event('input',{bubbles:true}))})()`);
await ok(`(()=>{const x=(k)=>document.querySelector('[data-ex="'+k+'"]').textContent;return /^\\d\\d:\\d\\d$/.test(x('heure'))&&/^\\S{3}\\. \\d\\d\\/\\d\\d$/.test(x('jour'))&&/^(Monsieur|Madame)$/.test(x('civilite'))&&x('cabinet')==='Cabinet X'})()`, 'mots : valeur modifiée, exemple à jour'); await ev(`document.querySelector('.rp-codes').scrollIntoView({block:'end'})`); await shot('14-mots');
await clic('.modal footer [data-ok]'); await sleep(600); await ok(`rpReglages().cabinet==='Cabinet X'&&rpReglages().formats.heure==='points'&&rpTexte('{jour} {heure} {cabinet}',AG.rdv.find(r=>r.id==='a1'))==='mar. 02/02 10:00 Cabinet X'`, 'enregistré, et utilisé dans les messages');
// --- 2. toc toc (téléphone simulé)
await ev(`(async()=>{window.z_toc=0;const o=agToc;agToc=()=>{z_toc++;o()};rappelsMobile({action:'rappelsSms',client:'android',version:'1.7',telephone:'Test'});document.querySelector('[data-rg="reglages"]').click()})()`); await sleep(400);
await clic('#rpBlocSms [data-testappli]'); await ev(`(()=>{const r=rappelsMobile({action:'rappelsSms',client:'android',version:'1.7',telephone:'Test'});rappelsMobile({action:'rappelsTest',id:r.test})})()`); await sleep(600);
await ok(`z_toc===1&&/✓/.test(document.querySelector('#rpBlocSms [data-testappli]').textContent)`, 'toc toc du PC, puis coche'); await shot('15-test'); await ev(`fenHaut().close()`);
// --- 6. teintes
await ev(`{AGV.onglet='agenda';AGV.vue='cabinet';AGV.date='${T.M}';AGX.scrollGarde=300;render();agSurvolPatient('${T.B}')}`); await sleep(400); await shot('16-teintes');
bilan();
