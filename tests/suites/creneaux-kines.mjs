// 2.32.0 : « Trouver un créneau » par kiné : le moins de kinés possible, chacun avec ses jours et ses heures ; ou par jour
process.env.BAC = process.env.BAC || 'creneaux-kines';
const { ev, shot, ok, sleep, clic, bilan } = await import('../harnais.mjs');
const met = async (s, x) => { await ev(`(()=>{const e=document.querySelector(${JSON.stringify(s)});e.value=${JSON.stringify(x)};e.dispatchEvent(new Event('change',{bubbles:true}))})()`); await sleep(700); };
// A : lundi à vendredi matin ; B : lundi et mardi ; C : mercredi à vendredi ; les autres ne travaillent pas
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];S.data.absences=[];const rg=S.data.settings.agenda=S.data.settings.agenda||{};rg.jours=[1,2,3,4,5];rg.creneaux=[];window.K=agPraticiens().map(t=>t.id).slice(0,3);rg.horaires={};
 for(const t of agPraticiens())rg.horaires[t.id]={};const h=(js,a,b)=>js.reduce((o,j)=>(o[j]=[[a,b]],o),{});
 rg.horaires[K[0]]=h([1,2,3,4,5],'08:00','12:00');rg.horaires[K[1]]=h([1,2],'08:00','18:00');rg.horaires[K[2]]=h([3,4,5],'08:00','18:00');
 window.DE='2027-02-01';window.PA=AG.patients[5].id;window.crit=(o={})=>({...crCriteres({patientId:PA}),nb:3,semaines:4,de:DE,...o});window.gr=(o={})=>{const c=crit(o);return crGroupes(crJours(c).jours,c.nb).map(g=>g.nb+':'+g.l.map(l=>l.map(t=>'ABC'[K.indexOf(t)]).sort().join('')).sort().join(','))};agIndex();await agEnregistrer();await persist()})()`);
await ok("gr().join(' ')==='1:A,C 2:AB,AC,BC 3:ABC'||gr().join(' ')", '3 séances : A ou C seul ; B, deux jours seulement, jamais seul');
await ok("gr({nb:5})[0]==='1:A'||gr({nb:5}).join(' ')", '5 séances : A seul');
await ok("(()=>{const r=gr({nb:5,dispos:[{jours:[],type:'apres',a:'14:00',b:''}]}).join(' ');return r==='2:BC'||r})()", '5 après-midi : personne seul, B et C à deux');
await ok("gr({prats:[K[0]]}).join(' ')==='1:A'&&gr({nb:1}).join(' ')==='1:A,B,C'", 'un kiné choisi ; une séance par semaine');
await ok("(()=>{const h=S.data.settings.agenda.horaires,a=JSON.stringify(h);for(const t of agPraticiens())h[t.id]=[1,2,3,4,5].reduce((o,j)=>(o[j]=[['08:00','19:00']],o),{});const r=[2,3,4,5].map(nb=>{const t=performance.now();gr({nb,semaines:10});return Math.round(performance.now()-t)});S.data.settings.agenda.horaires=JSON.parse(a);return Math.max(...r)<1500||r.join()})()", 'tous les kinés, 10 semaines : réponse rapide');
// Une semaine bloquée sur quatre : encore proposé, avec la raison ; deux sur quatre : plus « par kiné »
await ok("(()=>{const f=(l)=>{AG.rdv=l.map((d,i)=>({id:'b'+i,praticienId:K[0],patientId:AG.patients[9].id,date:d,heure:'08:00',duree:240,statut:'',materiels:[]}));agIndex();const r=gr({nb:5,prats:[K[0]]});const x=crJours(crit({nb:5,prats:[K[0]]})).jours[0].kines[0].tous[0].bloque.map(y=>y.date+y.raison).join();AG.rdv=[];agIndex();return (r[0]||'aucun')+'/'+x};const a=f(['2027-02-08']),b=f(['2027-02-08','2027-02-15']);return a==='1:A/2027-02-08créneau pris'&&b.startsWith('aucun')||[a,b].join(' ; ')})()", 'quelques dates bloquées : proposé, avec leur raison');
// Le cas du cabinet : A et B suffisent chacun seul, mais B n'est libre que 3 mercredis sur 4 ; ensemble, libres toutes les semaines : devant la paire C + D, où il manque une semaine
await ok(`(()=>{const t=agPraticiens().map(x=>x.id),h=S.data.settings.agenda.horaires,av=JSON.stringify(h),m=(js)=>js.reduce((o,j)=>(o[j]=[['08:00','12:00']],o),{});
 h[t[0]]=m([1,3,5]);h[t[1]]=m([2,3,5]);h[t[2]]=m([1]);h[t[3]]=m([2,5]);AG.rdv=[[t[1],'2027-02-10'],[t[3],'2027-02-09']].map(([p,d],i)=>({id:'z'+i,praticienId:p,patientId:AG.patients[9].id,date:d,heure:'08:00',duree:240,statut:'',materiels:[]}));agIndex();
 const c=crit(),g=crGroupes(crJours(c).jours,3),nom=(l)=>l.map(x=>x.map(y=>'ABCD'[t.indexOf(y)]).sort().join('')).join(),r=[nom(g[0].l),g[0].ideal,nom(g[1].l.slice(0,1)),nom(g[1].l).split(',').includes('CD')||nom(g[1].plus).split(',').includes('CD'),g[1].l.length+g[1].plus.length].join('/');
 S.data.settings.agenda.horaires=JSON.parse(av);AG.rdv=[];agIndex();return r==='A,B/1/AB/true/6'||r})()`, 'deux kinés qui suffisent seuls : leur association libre toutes les semaines en premier, aucune cachée');
// ---------- À l'écran ----------
const ouvrir = async () => { await ev("ouvrirRdv({date:DE,patientId:PA},{option:'cher'})"); await sleep(900); await ev("(()=>{const b=document.querySelector('[data-clp=\"\"]');if(!b.classList.contains('on'))b.click()})()"); };
const H3 = "[...document.querySelectorAll('#clRes h3')].map(h=>h.innerText).join('|')", carte = (g) => `document.querySelector('[data-crcarte="${g}"]')`;
await ouvrir(); await met('#clNb', '3'); await met('#clSem', '4');
await ok(`${H3}==='Avec un seul kiné'&&document.querySelectorAll('#clRes [data-crcarte]').length===2||${H3}`, 'un seul kiné suffit : seulement ceux-là'); await shot('01-un-kine');
await ok(`(()=>{const n=[...${carte('1-0')}.querySelectorAll('.cr-k-n')].map(x=>x.innerText).join();return /Mercredi,Jeudi,Vendredi$/.test(n)&&${carte('1-0')}.querySelectorAll('[data-crh]').length>10||n})()`, 'ses jours, avec toutes ses heures');
await clic('[data-crplus]'); await sleep(300); await ok(`${H3}==='Avec un seul kiné|Avec 2 kinés'||${H3}`, 'voir aussi avec 2 kinés'); await ev("document.querySelector('[data-crcarte^=\"2-\"]').scrollIntoView()"); await shot('02-deux-kines');
const prendre = (g, l) => ev(`(()=>{for(const [j,n] of ${JSON.stringify(l)}){const k=[...${carte(g)}.querySelectorAll('.cr-k')].filter(x=>x.innerText.startsWith(j))[0];k.querySelectorAll('[data-crh]')[n].click()}})()`);
await ev(`${carte('2-0')}.querySelector('[data-crh]').click()`); await prendre('1-0', [['Mercredi', 0], ['Jeudi', 1], ['Vendredi', 2]]);
await ok("document.querySelectorAll('.cr-choix-l .chip').length===3&&new Set([...document.querySelectorAll('.cr-choix-l .chip')].map(x=>x.innerText.split('·')[1].replace('×','').trim())).size===1&&document.querySelectorAll('#clRes .cr-h.on').length===3", 'changer de carte repart de zéro : un seul kiné gardé'); await shot('03-choix');
await clic('[data-crok]'); await sleep(700); await ok("document.querySelectorAll('#rdvDates .ag-mc-l').length===12&&document.querySelectorAll('.rdv-lg').length===3||document.querySelectorAll('#rdvDates .ag-mc-l').length", '12 séances dans la saisie, 3 jours');
await ev('fenHaut().fen=0;while(fenHaut())fenHaut().close()');
// Six associations ou plus : les cinq premières, puis toutes
await ev("(async()=>{window.HS=JSON.stringify(S.data.settings.agenda.horaires);const h=S.data.settings.agenda.horaires;agPraticiens().slice(0,5).forEach(t=>h[t.id]=[1,2,3,4,5].reduce((o,j)=>(o[j]=[['08:00','12:00']],o),{}));agIndex()})()"); await ouvrir(); await met('#clNb', '3'); await met('#clSem', '4'); await clic('[data-crplus]'); await sleep(300);
await ok("document.querySelectorAll('[data-crcarte^=\"2-\"]').length===5&&/autres associations \\(5\\)/.test(document.querySelector('[data-crautres]').innerText)", 'cinq associations, et le nombre des autres'); await clic('[data-crautres]'); await sleep(300);
await ok("document.querySelectorAll('[data-crcarte^=\"2-\"]').length===10&&!document.querySelector('[data-crautres=\"2\"]')", 'toutes les associations'); await ev("document.querySelector('[data-crcarte=\"2-9\"] [data-crh]').click()"); await ok("document.querySelectorAll('.cr-choix-l .chip').length===1", 'choix possible dans une association ajoutée'); await ev("fenHaut().fen=0;while(fenHaut())fenHaut().close();S.data.settings.agenda.horaires=JSON.parse(HS);agIndex()");
// Par jour : comme avant
await ouvrir(); await met('#clNb', '3'); await met('#clSem', '4'); await clic('[data-crv="jour"]'); await sleep(700);
await ok(`${H3}==='Horaires libres, jour par jour'&&[...document.querySelectorAll('#clRes .cr-jour')].length===5&&[...document.querySelectorAll('#clRes .cr-jour')].every(j=>j.querySelectorAll('.cr-k').length===2)||${H3}`, 'par jour : chaque jour, les deux kinés libres'); await shot('04-par-jour');
await clic('[data-crv="kine"]'); await met('#clNb', '1'); await ok("document.querySelectorAll('#clRes [data-crcarte]').length===3&&!document.querySelector('[data-crplus]')", 'une séance par semaine : chaque kiné, ses jours'); await shot('05-une-par-semaine');
await met('#clSem', '1'); await ok("document.querySelectorAll('#clRes .cr-par-kine').length===3", 'une seule séance : par kiné');
await clic('[data-crv="jour"]'); await sleep(700); await ok("(()=>{const l=[...document.querySelectorAll('#clRes .ag-cl-jour')];return l.length>=4&&new Set([...l[0].querySelectorAll('[data-cl]')].map(b=>b.dataset.cl.split('|')[1])).size===2})()", 'une seule séance, par jour : tous les kinés du jour');
await clic('#clRes [data-cl]'); await sleep(500); await ok("document.querySelectorAll('.rdv-lg').length>=1", 'créneau repris dans la saisie');
bilan();
