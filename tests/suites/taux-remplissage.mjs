const { ev, shot, v, sleep, clic, bilan } = await import('../harnais.mjs');
const ok = async (e, t) => { const x = await ev(e); v(x === true || JSON.stringify(x), t); };
const met = async (s, x) => { await ev("(()=>{const e=document.querySelector(" + JSON.stringify(s) + ");e.value=" + JSON.stringify(x) + ";e.dispatchEvent(new Event('change',{bubbles:true}))})()"); await sleep(700); };
// 3 kinés : K0 rempli à plus de 100 % (piscine), K1 à moitié, K2 presque vide ; rendez-vous au-delà de 14 jours ignorés
await ev("crVue('jour')"); // cet essai lit l'affichage jour par jour
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.absences=[];S.data.contrats=[];window.K=agPraticiens().map(t=>t.id);let n=0;const aj=(t,d,h,o)=>AG.rdv.push({id:'x'+(n++),praticienId:t,patientId:AG.patients[5+n%100].id,date:d,heure:h,duree:30,statut:'',materiels:[],motif:'',...o});
for(let i=0;i<14;i++){const d=D.addDays(D.today(),i);if(!agOuvert(d))continue;for(const [a,b] of agPlages(K[0],d))for(let m=a;m+30<=b;m+=30){if(m<17*60)for(let j=0;j<2;j++)aj(K[0],d,agHm(m));if(m<13*60)aj(K[1],d,agHm(m))}aj(K[2],d,'09:00');aj(K[2],d,'08:00',{statut:'annule'})}
for(let i=20;i<60;i++){const d=D.addDays(D.today(),i);if(agOuvert(d))aj(K[2],d,'08:00')}
agIndex();await agEnregistrer();go('agenda');AGV.onglet='agenda';AGV.vue='cabinet';render()})()`); await sleep(900);
console.log(await ev("JSON.stringify(K.map(t=>nomCourt(P.get(t))+' '+Math.round(crTaux(t)*100)))"));
await ok("crTaux(K[0])>1&&crTaux(K[1])>0.3&&crTaux(K[1])<0.6&&crTaux(K[2])<0.1&&crTaux(K[2])>0&&crTaux(K[3])===0", 'taux : plus de 100 %, moitié, presque vide, vide');
await ok("(()=>{let p=0,t=0;for(let i=0;i<14;i++){const d=D.addDays(D.today(),i);if(!agOuvert(d))continue;p++;t+=agPlages(K[2],d).reduce((s,[a,b])=>s+(b-a),0)}return Math.abs(crTaux(K[2])-p/Math.floor(t/agReglages().duree))<1e-9})()", 'taux exact : annulés et au-delà de 14 jours non comptés');
await ok("(()=>{const ab=(n,o)=>{S.data.absences.push({id:'ab',titulaireId:K[1],debut:D.today(),fin:D.addDays(D.today(),n),...o});const x=[crTaux(K[1])];S.data.absences.pop();return x};const a=crTaux(K[1]),[s]=ab(6),[l]=ab(30),[p]=ab(6,{pourvu:true});return (Math.abs(s-a)<0.08&&s>0.3&&l===Infinity&&p===a)||JSON.stringify([a,s,String(l),p])})()", 'vacances non remplacées hors calcul ; remplacées : comptées');
await ok("(()=>{const h=S.data.settings.agenda.horaires;h[K[1]]={};const x=crTaux(K[1]);delete h[K[1]];return x===Infinity})()", 'ne travaille jamais : en dernier');
await ev("ouvrirRdv({date:D.addDays(D.today(),30),patientId:AG.patients[0].id},{option:'cher'})"); await sleep(1000);
for (const i of [0, 1, 2]) await ev("(()=>{const b=document.querySelector('[data-clp=\"'+K["+i+"]+'\"]');if(!b.classList.contains('on'))b.click()})()");
await ev("[...document.querySelectorAll('[data-clp].on')].filter(b=>b.dataset.clp&&!K.slice(0,3).includes(b.dataset.clp)).forEach(b=>b.click())"); await sleep(500);
await met('#clNb', '2'); await met('#clSem', '4');
await ok("(()=>{const l=[...document.querySelectorAll('#clRes .cr-jour')].map(j=>[...j.querySelectorAll('.cr-k-n')].map(x=>x.innerText.trim()));const o=[2,1,0].map(i=>nomCourt(P.get(K[i])));return l.length>0&&l.every(x=>{const n=x.map(y=>o.findIndex(z=>y.startsWith(z)));return n.every((y,i)=>!i||y>n[i-1])})&&l.some(x=>x.length===3)||JSON.stringify(l)})()", 'jour par jour : du moins au plus rempli');
await ok("!/%|rempli/i.test(document.querySelector('#clRes').innerText)", 'taux jamais affiché'); await ev("document.querySelector('#clRes').scrollIntoView()"); await shot('01-taux');
await met('#clNb', '1'); await met('#clSem', '1'); await ok("(()=>{const l=[...new Set([...document.querySelectorAll('#clRes [data-cl]')].map(b=>b.dataset.cl.split('|')[1]))];return l.join()===[K[2],K[1],K[0]].join()||l.join()})()", 'une séance : même ordre'); await shot('02-une-seance');
await ok("(()=>{const b=[...document.querySelectorAll('[data-clp]')].slice(1).map(e=>norm(e.innerText));return b.join()===[...b].sort((a,c)=>a.localeCompare(c)).join()})()", 'boutons : toujours alphabétiques');
await ok("(()=>{const r=crChercher({...crCriteres({patientId:AG.patients[0].id}),prats:K.slice(0,3),nb:2,semaines:4,de:D.addDays(D.today(),30)});return r.exact.length>0&&r.exact[0].l.every(x=>x.prat===K[2])})()", 'solutions combinées : le moins rempli d’abord');
// le taux passe en dernier : début des soins, puis disponibilité
const ordre = "(()=>{const c={...crCriteres({patientId:AG.patients[0].id}),prats:K.slice(0,3),nb:2,semaines:4,de:DE};return crJours(c).jours.map(j=>j.kines.map(k=>K.indexOf(k.prat)).join(''))})()";
await ev("window.DE=D.addDays(chLundi(D.today()),35);S.data.absences.push({id:'ab',titulaireId:K[2],debut:DE,fin:D.addDays(DE,6)})");
await ok("(()=>{const l=" + ordre + ";return l.length>0&&l.every(x=>x==='102')||l.join()})()", 'le moins rempli commence une semaine plus tard : il passe après');
await ev("Object.assign(S.data.absences[S.data.absences.length-1],{debut:D.addDays(DE,14),fin:D.addDays(DE,20)})");
await ok("(()=>{const l=" + ordre + ";return l.length>0&&l.every(x=>x==='102')||l.join()})()", 'même début, moins de semaines libres : il passe après');
await ev("S.data.absences.pop()"); await ok("(()=>{const l=" + ordre + ";return l.length>0&&l.every(x=>x==='210')||l.join()})()", 'à égalité : le moins rempli d’abord');
// réglage : coché par défaut ; décoché, plus de taux et ordre alphabétique
await ev("[...document.querySelectorAll('.overlay')].forEach(()=>fenHaut()&&fenHaut().close())"); await sleep(300); await ev("[...document.querySelectorAll('.overlay:not([hidden]) button')].filter(b=>/Fermer sans/.test(b.innerText)).forEach(b=>b.click())"); await sleep(300);
await ev("ouvrirReglagesAgenda('affichage')"); await sleep(500); await ok("document.querySelector('#rgRempli').checked", 'réglage coché par défaut'); await shot('03-reglage');
await clic('#rgRempli'); await clic('.overlay:not([hidden]) [data-ok]'); await sleep(900); await ok("agReglages().remplissage===false", 'réglage enregistré');
await ev("ouvrirRdv({date:D.addDays(D.today(),30),patientId:AG.patients[0].id},{option:'cher'})"); await sleep(1000); await ev("document.querySelector('[data-clp=\"\"]').click()"); await met('#clNb', '2'); await met('#clSem', '4');
await ok("(()=>{const l=[...document.querySelectorAll('#clRes .cr-jour')].map(j=>[...j.querySelectorAll('.cr-k-n')].map(x=>norm(x.innerText.trim())));return l.length>0&&l.every(x=>x.length>2&&x.join()===[...x].sort((a,b)=>a.localeCompare(b)).join())||JSON.stringify(l)})()", 'décoché : ordre alphabétique');
await ok("(()=>{const r=crChercher({...crCriteres({patientId:AG.patients[0].id}),nb:2,semaines:4,de:D.addDays(D.today(),30)});return r.exact.length>0&&r.exact.every(x=>Number.isFinite(x.cout))})()", 'décoché : recherche combinée correcte');
await ev("fenHaut().close()"); await sleep(300); await ev("[...document.querySelectorAll('.overlay:not([hidden]) button')].filter(b=>/Fermer sans/.test(b.innerText)).forEach(b=>b.click())"); await ev("AGV.onglet='chroniques';render()"); await sleep(600); await ok("!!document.querySelector('.ch-taux')", 'taux des chroniques : toujours affiché');
bilan();
