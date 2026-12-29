const { ev, shot, v, sleep, bilan } = await import('../harnais.mjs');
const ok = async (e, t) => { const x = await ev(e); v(x === true || JSON.stringify(x), t); };
const met = async (s, x) => { await ev("(()=>{const e=document.querySelector(" + JSON.stringify(s) + ");e.value=" + JSON.stringify(x) + ";e.dispatchEvent(new Event('change',{bubbles:true}))})()"); await sleep(700); };
// K0 le plus rempli … K3 vide. Patient 0 : a vu K1 il y a 60 jours, K0 il y a 10 jours ; K2 annulé hier ; K3 jamais.
await ev("crVue('jour')"); // cet essai lit l'affichage jour par jour
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];S.data.settings.agenda.horaires={};S.data.settings.agenda.creneaux=[];S.data.absences=[];S.data.contrats=[];window.K=agPraticiens().map(t=>t.id);window.PA=AG.patients[0].id;let n=0;
window.aj=(t,d,h,o)=>AG.rdv.push({id:'x'+(n++),praticienId:t,patientId:AG.patients[5+n%100].id,date:d,heure:h,duree:30,statut:'',materiels:[],motif:'',...o});
for(let i=0;i<14;i++){const d=D.addDays(D.today(),i);if(!agOuvert(d))continue;[6,4,2].forEach((q,k)=>{for(let j=0;j<q;j++)aj(K[k],d,agHm(480+30*j))})}
aj(K[1],D.addDays(D.today(),-60),'09:00',{patientId:PA});aj(K[0],D.addDays(D.today(),-10),'09:00',{patientId:PA});aj(K[2],D.addDays(D.today(),-1),'09:00',{patientId:PA,statut:'annule'});
window.DE=D.addDays(chLundi(D.today()),35);agIndex();await agEnregistrer();go('agenda');AGV.onglet='agenda';AGV.vue='cabinet';render()})()`); await sleep(900);
await ev("window.ORD=(p,o={})=>{const c={...crCriteres({patientId:p}),prats:K.slice(0,4),nb:2,semaines:4,de:DE,...o};return [...new Set(crJours(c).jours.map(j=>j.kines.map(k=>K.indexOf(k.prat)).join('')))].join()}");
await ok("ORD(PA)==='0132'||ORD(PA)", 'déjà vus d’abord (le plus récent), puis le moins rempli ; annulé ignoré');
await ok("ORD(AG.patients[1].id)==='3210'||ORD(AG.patients[1].id)", 'patient sans historique : le moins rempli');
await ok("ORD('')==='3210'||ORD('')", 'sans patient : le moins rempli');
await ok("(()=>{const l=crListe({...crCriteres({patientId:PA}),prats:K.slice(0,4),de:DE});const d=l[0].d;const o=[...new Set(l.filter(x=>x.d===d).map(x=>K.indexOf(x.t)))].join('');return o==='0132'||o})()", 'une séance : même ordre dans la journée');
await ok("[1,2,3,5].every(nb=>{const r=crChercher({...crCriteres({patientId:PA}),prats:K.slice(0,4),nb,semaines:4,de:DE});return r.exact[0].l.every(x=>x.prat===K[0])})", 'solutions combinées : le dernier kiné vu en premier');
await ok("(()=>{agReglages().remplissage;S.data.settings.agenda.remplissage=false;const x=ORD(PA);delete S.data.settings.agenda.remplissage;return x.startsWith('01')||x})()", 'option de remplissage décochée : déjà vus toujours d’abord');
await ok("(()=>{aj(K[2],D.addDays(D.today(),25),'17:00',{patientId:PA});agIndex();const x=ORD(PA);AG.rdv.pop();agIndex();return x==='2013'||x})()", 'rendez-vous à venir : avant les kinés déjà vus');
await ok("(()=>{aj(K[3],D.addDays(D.today(),20),'17:00',{patientId:PA});aj(K[2],D.addDays(D.today(),25),'17:00',{patientId:PA});aj(K[1],D.addDays(D.today(),22),'17:00',{patientId:PA,statut:'annule'});agIndex();const x=ORD(PA);const r=crChercher({...crCriteres({patientId:PA}),prats:K.slice(0,4),nb:2,semaines:4,de:DE}).exact[0].l.every(y=>y.prat===K[3]);AG.rdv.splice(-3);agIndex();return (x==='3201'&&r)||[x,r].join()})()", 'plusieurs à venir : le plus proche d’abord, annulé ignoré');
await ok("(()=>{S.data.absences.push({id:'ab',titulaireId:K[0],debut:DE,fin:D.addDays(DE,6)});const x=ORD(PA);S.data.absences.pop();return x==='1320'||x})()", 'dernier kiné vu commençant plus tard : il passe après');
await ev("ouvrirRdv({date:DE,patientId:PA},{option:'cher'})"); await sleep(1000);
await ev("(()=>{const b=document.querySelector('[data-clp=\"\"]');if(!b.classList.contains('on'))b.click()})()"); await met('#clNb', '2'); await met('#clSem', '4');
await ok("(()=>{const l=[...document.querySelectorAll('#clRes .cr-jour')].map(j=>[...j.querySelectorAll('.cr-k-n')].slice(0,2).map(x=>x.innerText.trim()));const o=[0,1].map(i=>nomCourt(P.get(K[i])));return l.length>0&&l.every(x=>x[0].startsWith(o[0])&&x[1].startsWith(o[1]))||JSON.stringify(l)})()", 'à l’écran : tous les kinés, déjà vus en tête');
await ev("document.querySelector('#clRes').scrollIntoView()"); await shot('01-deja-vus');
bilan();
