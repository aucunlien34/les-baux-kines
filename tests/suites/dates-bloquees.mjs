// 2.32.0 : dates bloquées d'une série : mises en évidence, puis déplacées une par une sur le planning
process.env.BAC = process.env.BAC || 'dates-bloquees';
const { ev, shot, ok, sleep, clic, bilan } = await import('../harnais.mjs');
const met = async (s, x) => { await ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(600); };
// Un seul kiné, 8 h à 12 h ; trois lundis pris à 8 h
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];S.data.absences=[];const rg=S.data.settings.agenda=S.data.settings.agenda||{};rg.jours=[1,2,3,4,5];rg.creneaux=[];rg.horaires={};window.T='k-hebrard';
 for(const t of agPraticiens())rg.horaires[t.id]=t.id===T?[1,2,3,4,5].reduce((o,j)=>(o[j]=[['08:00','12:00']],o),{}):{};window.PA=AG.patients[5].id;
 ['2027-02-08','2027-02-22','2027-03-01'].forEach((d,i)=>AG.rdv.push({id:'b'+i,praticienId:T,patientId:AG.patients[9+i].id,type:'',date:d,heure:'08:00',duree:30,statut:'',materiels:[],motif:'',note:'',maj:agNow()}));agIndex();await agEnregistrer();await persist();go('agenda');
 window.poser=(d,h)=>{const c=[...document.querySelectorAll('.ag-col')].find(x=>x.dataset.date===d),r=c.getBoundingClientRect();c.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+20,clientY:r.top+(agMin(h)-AGX.d0)*AG_PX+2}))}})()`); await sleep(600);
await ev("ouvrirRdv({date:'2027-02-01',patientId:PA},{option:'cher'})"); await sleep(900); await ev("(()=>{const b=document.querySelector('[data-clp=\"\"]');if(!b.classList.contains('on'))b.click()})()");
await met('#clDe', '2027-02-01'); await met('#clNb', '2'); await met('#clSem', '10');
const chip = (j, h) => `(()=>{const k=[...document.querySelectorAll('#clRes .cr-k')].find(x=>x.innerText.startsWith('${j}'));const b=[...k.querySelectorAll('[data-crh]')].find(x=>x.innerText.startsWith('${h}'));if(b)b.click();return b?b.innerText.replace(/\\s+/g,' '):''})()`;
await ok(`/8 h 6\\/9 sem/.test(${chip('Lundi', '8 h')})`, 'lundi 8 h : 6 semaines sur 9 (une fériée), proposé'); await ev(chip('Jeudi', '9 h'));
await ok("/3 dates à déplacer ensuite/.test(document.querySelector('.cr-choix').innerText)&&/08\\/02 : créneau pris/.test(document.querySelector('.cr-choix').innerText)", 'dates bloquées annoncées, avec la raison'); await shot('01-annonce');
await clic('[data-crok]'); await sleep(700);
await ok("(()=>{const t=document.querySelector('#rdvSerieConf');return !t.hidden&&/3 dates bloquées sur 19/.test(t.innerText)&&t.querySelectorAll('[data-bl]').length===3})()||document.querySelector('#rdvSerieConf').innerText", 'saisie : trois dates mises en évidence, la même heure gardée'); await shot('02-saisie');
await clic('[data-blsuite]'); await sleep(800);
await ok("/1 sur 3/.test(document.querySelector('#agDeplacer').innerText)&&/08\\/02/.test(document.querySelector('#agDeplacer').innerText)&&/pris par/.test(document.querySelector('#agDeplacer').innerText)&&!!document.querySelector('.ag-prevu.ici')&&document.querySelectorAll('.ag-dispo').length>0", 'planning de la semaine : date en évidence, créneaux libres'); await shot('03-planning-1');
await ev("poser('2027-02-09','10:00')"); await sleep(900);
await ok("/2 sur 3/.test((document.querySelector('#agDeplacer')||{}).innerText)&&/22\\/02/.test(document.querySelector('#agDeplacer').innerText)&&AGV.date>='2027-02-22'", 'posée : le planning passe à la suivante'); await shot('04-planning-2');
await clic('[data-deppasse]'); await sleep(700); await ok("/3 sur 3/.test((document.querySelector('#agDeplacer')||{}).innerText)&&/01\\/03/.test(document.querySelector('#agDeplacer').innerText)", 'Passer : date suivante');
await clic('[data-depsans]'); await sleep(900);
await ok("!AGX.deplacer&&!!document.querySelector('#rdvDates')&&fenHaut().ov.offsetParent!==undefined&&/mar.* 09\\/02(\\/2027)? à 10:00/i.test(document.querySelector('#rdvDates').innerText.replace(/\\s+/g,' '))", 'fin : retour à la saisie, séance déplacée'); await shot('05-retour');
await ok("document.querySelectorAll('#rdvDates .ag-mc-l.conf').length===1&&document.querySelectorAll('#rdvDates .ag-mc-l.acc').length===1", 'une non prise, une encore signalée'); await ok("/^1 date bloquée sur 19 · 1 non prise/.test(document.querySelector('#rdvSerieConf').innerText.trim())||document.querySelector('#rdvSerieConf').innerText", 'bandeau : seulement ce qui reste à déplacer');
await clic('[data-blsuite]'); await sleep(700); await ok("/1 sur 1/.test((document.querySelector('#agDeplacer')||{}).innerText)", 'reprise : seulement celle qui reste'); await clic('[data-depnon]'); await sleep(600); await ok("!AGX.deplacer&&document.querySelectorAll('#rdvDates .ag-mc-l').length===19", 'Arrêter : rien de perdu');
await ev("document.querySelector('[data-ok]').click()"); await sleep(900); await ev("(()=>{const b=[...document.querySelectorAll('.overlay footer button')].find(x=>/quand même/i.test(x.innerText));if(b)b.click()})()"); await sleep(900);
await ok("(()=>{const l=AG.rdv.filter(r=>r.patientId===PA);return l.length===18&&l.some(r=>r.date==='2027-02-09'&&r.heure==='10:00')&&!l.some(r=>r.date==='2027-03-01')||l.length})()", '18 rendez-vous enregistrés');
bilan();
