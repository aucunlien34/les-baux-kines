import { spawn, execSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path';
import { ev, shot, v, sleep, OUT, send, errs, fin, bilan } from '../harnais.mjs';
const J = (o) => JSON.stringify(o);

await ev(`window.crit=(o)=>({patientId:(AG.patients.find(p=>p.nom==='GAUDRY')||{}).id||'',prats:[],dispos:[{jour:'',type:''}],nb:1,semaines:1,duree:30,de:'2027-01-01',materiels:[],...o});
window.res=(o)=>{const r=crChercher(crit(o));return [r.exact.length+' exactes, '+r.proche.length+' approchantes',...r.exact.concat(r.proche).slice(0,4).map(p=>(p.note||'')+' '+p.l.map(x=>x.prat.slice(0,9)+' '+x.dow+' '+agHm(x.m)+' '+x.dates.length+'/'+(x.dates.length+x.manque.length+x.feries.length)+(x.raisons.length?'['+x.raisons+']':'')).join(' + '))].join('\\n   ')}`);
for (const o of ["{nb:5,semaines:5}","{nb:4,semaines:5}","{nb:3,semaines:5}","{nb:5,semaines:1}","{nb:5,semaines:5,de:'2027-01-04'}"]) console.log(o, await ev('res('+o+')'));
console.log('occupation par kiné, semaine du 4/1 :', await ev(`agPraticiens().map(t=>{let cap=0,pris=0;for(let i=0;i<6;i++){const d=D.addDays('2027-01-04',i);cap+=agPlages(t.id,d).reduce((s,[a,b])=>s+b-a,0);pris+=agRdvDuJour(d,t.id).reduce((s,r)=>s+r.duree,0)}return P.display(t)+' '+Object.keys(agReglages().horaires[t.id]||{}).length+' j, '+Math.round(100*pris/cap)+'%'}).join(' | ')`));
console.log('détail jour par jour, nb de créneaux libres les 5 semaines (kiné : lun..sam)', await ev(`(()=>{const c=crit({nb:5,semaines:5}),M=crMoteur(c);return agPraticiens().map(t=>{const x=crCases(M,c,t.id,c.de).filter(x=>x.exact);return P.display(t)+' : '+[1,2,3,4,5,6].map(j=>x.filter(y=>y.dow===j).length).join(' ')}).join(' | ')})()`));
bilan();
