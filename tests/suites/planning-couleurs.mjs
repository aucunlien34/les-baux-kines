// 2.31.0 : planning contrasté dans les deux thèmes, case entière à la couleur du matériel
process.env.BAC = process.env.BAC || 'planning-couleurs';
const { ev, shot, ok, sleep, bilan } = await import('../harnais.mjs');
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];S.data.absences=[];S.data.settings.agenda.jours=[1,2,3,4,5,6,0];const T=agPraticiens().slice(0,4).map(t=>t.id),t=D.today(),mats=agReglages().materiels.map(x=>x.id);
 const noms=['ROCHE Élodie','POUJOL Nicolas','VERGNES Sylvie','DELMAS Brigitte','FABRE Guy','MOREL Yves','GIRARD Léa','BLANC Luc'];noms.forEach((n,i)=>AG.patients.push({id:'z'+i,nom:n.split(' ')[0],prenom:n.split(' ')[1],tel:'06399800'+(10+i),maj:agNow()}));
 T.forEach((k,c)=>{for(let i=0;i<12;i++){const s=c===1&&i===3?'absent':c===1&&i===5?'excuse':'';AG.rdv.push({id:'c'+c+'-'+i,praticienId:k,patientId:'z'+(i+c)%8,type:'',date:t,heure:agHm(540+30*i),duree:30,motif:'',note:'',materiels:(i+c)%2?[mats[((i+c)>>1)%mats.length]]:[],statut:s,maj:agNow()})}});
 AG.rdv.push({id:'cp',praticienId:T[0],type:'perso',libelle:'Réunion',date:t,heure:'15:30',duree:60,materiels:[],statut:'',maj:agNow()});
 agIndex();await agEnregistrer();AGV.date=t;AGV.vue='cabinet';AGV.onglet='agenda';go('agenda')})()`); await sleep(1200);
// Contraste (WCAG) entre deux couleurs lues à l'écran, par un canvas : color-mix compris
await ev(`(()=>{const g=document.createElement('canvas').getContext('2d',{willReadFrequently:true});window.rgb=(c)=>{g.fillStyle=c;g.fillRect(0,0,1,1);return [...g.getImageData(0,0,1,1).data].slice(0,3)};
 const L=(c)=>{const [r,v,b]=rgb(c).map(x=>{x/=255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4});return .2126*r+.7152*v+.0722*b};window.ctr=(a,b)=>{const x=L(a),y=L(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
 window.cs=(s,p='backgroundColor')=>getComputedStyle(typeof s==='string'?document.querySelector(s):s)[p];window.ecart=(a,b)=>Math.hypot(...rgb(a).map((x,i)=>x-rgb(b)[i]))})()`);
for (const sombre of [false, true]) {
  const t = sombre ? 'sombre' : 'clair';
  await ev(`document.body.classList.toggle('sombre',${sombre})`); await sleep(400); await shot(sombre ? '02-sombre' : '01-clair');
  await ok(`(()=>{const x=ctr(cs('.ag-ev:not(.avec-mat):not(.st-perso)'),cs('.ag-col'));return x>=${sombre ? 4 : 1.28}||x})()`, t + ' : rendez-vous détachés du fond');
  await ok("(()=>{const n=cs('.ag-ev:not(.avec-mat):not(.st-perso)'),l=[...document.querySelectorAll('.ag-ev.avec-mat.st-prevu')].map(e=>Math.round(ecart(cs(e),n)));return l.length>5&&Math.min(...l)>=60||l.join()})()", t + ' : matériels nettement colorés');
  await ok("(()=>{const l=[...document.querySelectorAll('.ag-ev:not(.st-perso)')].flatMap(e=>[e,...e.querySelectorAll('.ag-ev-h,.ag-ev-m')].map(x=>[ctr(cs(x,'color'),cs(e)),e.className]));const m=l.sort((a,b)=>a[0]-b[0])[0];return m[0]>=4||m.join()})()", t + ' : texte lisible partout');
}
await ev("(()=>{const l=document.querySelectorAll('.ag-ev');document.body.classList.add('sombre');l[2].classList.add('surligne');l[4].classList.add('doublon');l[14].classList.add('du-patient');document.querySelector('.ag-corps').scrollTop=0})()"); await sleep(300); await shot('03-sombre-evidence');
await ev("document.body.classList.remove('sombre')"); await sleep(300); await shot('04-clair-evidence');
bilan();
