// 2.31.0 : « Trouver un créneau » range les propositions par kiné : un seul kiné, puis deux, puis trois ; une séance : kiné par kiné
process.env.BAC = process.env.BAC || 'creneaux-kines';
const { ev, shot, v, ok, sleep, clic, bilan } = await import('../harnais.mjs');
const met = async (s, x) => { await ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(700); };
// Trois kinés : A lundi à vendredi, B lundi et mardi, C mercredi à vendredi. A n'a que le matin
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];S.data.absences=[];const rg=S.data.settings.agenda=S.data.settings.agenda||{};rg.jours=[1,2,3,4,5];rg.creneaux=[];window.K=agPraticiens().map(t=>t.id).slice(0,3);rg.horaires={};
 for(const t of agPraticiens())rg.horaires[t.id]={};const h=(js,a,b)=>js.reduce((o,j)=>(o[j]=[[a,b]],o),{});
 rg.horaires[K[0]]=h([1,2,3,4,5],'08:00','12:00');rg.horaires[K[1]]=h([1,2],'08:00','18:00');rg.horaires[K[2]]=h([3,4,5],'08:00','18:00');
 window.DE='2027-02-01';window.PA=AG.patients[5].id;window.crit=(o={})=>({...crCriteres({patientId:PA}),nb:3,semaines:4,de:DE,...o});window.sols=(o)=>crSolutions(crit(o));window.nk=(p)=>new Set(p.l.map(x=>x.prat)).size;agIndex();await agEnregistrer();await persist()})()`);
await ok("sols().map(s=>s.nb).join()==='1,2,3'||sols().map(s=>s.nb).join()", 'ordre : un kiné, puis deux, puis trois');
await ok('sols().every(s=>s.l.length>0&&s.l.length<=3&&s.l.every(p=>nk(p)===s.nb))', 'chaque rubrique a le bon nombre de kinés');
await ok('sols().every(s=>s.l.every(p=>p.l.length===3&&new Set(p.l.map(x=>x.dow)).size===3&&p.exact&&p.l.every(x=>x.dates.length===4)))', 'solutions complètes : 3 jours différents, toutes les semaines');
await ok("(()=>{const s=sols()[0].l;return new Set(s.map(p=>p.l[0].prat)).size===2})()", 'un seul kiné : ceux qui peuvent faire toute la semaine (A et C, pas B)');
await ok("sols({nb:5})[0].nb===1&&sols({nb:5})[0].l[0].l.every(x=>x.prat===K[0])", '5 séances : A seul');
await ok("(()=>{const s=sols({nb:5,dispos:[{jours:[],type:'apres',a:'14:00',b:''}]});return s.length===1&&s[0].nb===2&&s[0].l[0].l.every(x=>x.prat===(x.dow<3?K[1]:K[2]))||JSON.stringify(s.map(x=>x.nb))})()", '5 après-midi : personne seul, B et C à deux');
await ok("sols({prats:[K[0]]}).map(s=>s.nb).join()==='1'&&sols({nb:2}).every(s=>s.nb<=2)&&sols({nb:1}).length===0", 'un kiné choisi, 2 séances, 1 séance');
await ok("(()=>{const t=performance.now();const h=agReglages().horaires,a=JSON.stringify(h);for(const t of agPraticiens())h[t.id]=[1,2,3,4,5].reduce((o,j)=>(o[j]=[['08:00','19:00']],o),{});const r=[2,3,4,5].map(nb=>{const t=performance.now();sols({nb,semaines:10});return Math.round(performance.now()-t)});S.data.settings.agenda.horaires=JSON.parse(a);console.log(r);return Math.max(...r)<1500||r.join()})()", 'tous les kinés, 10 semaines : réponse rapide');
// ---------- À l'écran ----------
await ev("ouvrirRdv({date:DE,patientId:PA},{option:'cher'})"); await sleep(900); await ev("(()=>{const b=document.querySelector('[data-clp=\"\"]');if(!b.classList.contains('on'))b.click()})()"); await met('#clNb', '3'); await met('#clSem', '4');
await ok("[...document.querySelectorAll('#clRes h3')].map(h=>h.innerText).join('|')==='Avec un seul kiné|Avec 2 kinés|Avec 3 kinés'||[...document.querySelectorAll('#clRes h3')].map(h=>h.innerText).join('|')", 'écran, par kiné : trois rubriques, dans l’ordre'); await shot('01-solutions');
await clic('[data-crv="jour"]'); await sleep(700); await ok("[...document.querySelectorAll('#clRes h3')][0].innerText==='Horaires libres, jour par jour'&&!document.querySelector('#clRes .cr-carte')&&document.querySelectorAll('#clRes .cr-jour').length===5&&[...document.querySelectorAll('#clRes .cr-jour')].every(j=>j.querySelectorAll('.cr-k').length===2)", 'par jour : chaque jour, les deux kinés libres'); await shot('06-par-jour');
await clic('[data-crv="kine"]'); await sleep(700);
await ev("document.querySelector('#clRes .cr-carte').scrollIntoView()"); await shot('02-solutions-bas');
await clic('#clRes [data-cr="exact|1|0"]'); await sleep(700);
await ok("document.querySelectorAll('#rdvDates .ag-mc-l').length===12||document.querySelectorAll('#rdvDates .ag-mc-l').length", 'choisir une solution à 2 kinés : 12 séances dans la saisie'); await shot('03-choisie');
await ev('fenHaut().fen=0;while(fenHaut())fenHaut().close()');
// Une séance par semaine, puis une seule séance
await ev("ouvrirRdv({date:DE,patientId:PA},{option:'cher'})"); await sleep(900); await ev("(()=>{const b=document.querySelector('[data-clp=\"\"]');if(!b.classList.contains('on'))b.click()})()"); await met('#clSem', '4');
const noms = "[...document.querySelectorAll('#clRes .cr-jour-t b')].map(b=>b.innerText).join()", attendus = "K.map(t=>nomCourt(P.get(t)))";
await ok(`(()=>{const l=${noms}.split(',');return l.length===3&&${attendus}.every(n=>l.includes(n))&&l[2]===nomCourt(P.get(K[2]))||l.join()})()`, 'une séance par semaine : par kiné, le premier disponible d’abord');
await ok("(()=>{const j=[...document.querySelectorAll('#clRes .cr-jour')].find(x=>x.innerText.startsWith(nomCourt(P.get(K[0]))));return [...j.querySelectorAll('.cr-k-n')].map(x=>x.innerText).join()==='Lundi,Mardi,Mercredi,Jeudi,Vendredi'})()", 'un horaire par jour de la semaine pour ce kiné'); await shot('04-une-par-semaine');
await clic('#clRes .cr-h'); await ok("!document.querySelector('.cr-choix').hidden", 'horaire choisi : barre d’ajout');
await met('#clSem', '1'); await ok(`${noms}.split(',').length===3`, 'une seule séance : par kiné'); await shot('05-une-seance');
await clic('[data-crv="jour"]'); await sleep(700); await ok("(()=>{const l=[...document.querySelectorAll('#clRes .ag-cl-jour')];return l.length>=4&&new Set([...l[0].querySelectorAll('[data-cl]')].map(b=>b.dataset.cl.split('|')[1])).size===2})()", 'une seule séance, par jour : tous les kinés du jour'); await shot('07-une-seance-par-jour');
await clic('#clRes [data-cl]'); await sleep(500); await ok("document.querySelectorAll('.rdv-lg').length>=1&&document.querySelector('#rdvKine,[data-lgc=\"heure\"]')!==null", 'créneau repris dans la saisie');
bilan();
