// Numéro ou e-mail manquant : annulation, bandeau, suivi, « À prévenir », clic sur un numéro fixe
import { ev, shot, ok, sleep, clic, fermerTout, bilan } from '../harnais.mjs';
const R = (id) => `AG.rdv.find(r=>r.id==='${id}')`, haut = (s) => `.overlay:last-of-type ${s}`, P = (i) => `agPatient(ZID[${i}])`;
const ote = () => ev("$$('.toast,.menu-tel').forEach(t=>t.remove())");
const mettre = (s, v) => ev(`(()=>{const i=document.querySelector('${haut(s)}');i.value=${JSON.stringify(v)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
await ev(`(async()=>{AG.rdv=[];AG.chroniques=[];AG.envois=[];AG.messages=[];const A=S.data.settings.agenda;A.horaires={};A.creneaux=[];A.jours=[0,1,2,3,4,5,6];S.data.absences=[];S.data.contrats=[];
window.K=agPraticiens().map(t=>t.id);window.z_env=[];api.mailSend=async(o)=>{z_env.push(o);return{ok:true}};window.z_pdf=[];api.generatePdf=async(o)=>{z_pdf.push(o);return{ok:true}};
S.data.settings.rappels={...rpReglages(),sms:true,mail:false,delai:3,smsHeure:'23:59',smsSoir:'',tel:'0465710000',depPrevenir:'propose'};S.data.settings.rappelsMail={actif:false,host:'smtp.x',from:'a@b.fr'};
AG.patients.forEach(p=>{p.tel='';p.tel2='';p.email='';p.note='';p.sansRappel=false;p.chronique=false});window.ZID=AG.patients.slice(0,12).map(p=>p.id);
agPatient(ZID[1]).tel='0465710001';agPatient(ZID[2]).tel='0465710002';agPatient(ZID[2]).tel2='0465710003';agPatient(ZID[2]).note='Étage 2';
window.J=D.addDays(D.today(),9);const vieux='2026-01-01T08:00:00.000Z';window.mk=(id,i,date,heure,k=0,x={})=>({id,praticienId:K[k],patientId:ZID[i],type:'',date,heure,duree:30,motif:'',note:'',statut:'',materiels:[],creeLe:vieux,creePar:'Secrétariat',maj:vieux,...x});
for(let i=0;i<11;i++)AG.rdv.push(mk('r'+i,i,J,String(8+i).padStart(2,'0')+':00'));AG.rdv.push(mk('v1',0,D.addDays(D.today(),-7),'09:00'));
JM.delai=300;agIndex();await persist();await agEnregistrer();AGV.date=J;AGV.vue='cabinet';go('agenda')})()`); await sleep(1200);

// 6. Annulation par le cabinet, bandeau, suivi, « À prévenir »
await ev(`void demanderAnnulation([${R('r6')}])`); await sleep(400); await clic('[data-anp="cabinet"]'); await clic('[data-anm="sms"]'); await sleep(400); await ok("fenHaut().ov.querySelector('[data-ok]').innerText.trim()==='Enregistrer'", 'annulation : numéro demandé'); await mettre('#ctTel', '0639980022'); await clic(haut('[data-ok]')); await sleep(500);
await shot('07-annulation'); await ok("$('[data-anm=\"sms\"]').classList.contains('on')&&/06 ?39 ?98 ?00 ?22/.test($('[data-anvers=\"sms\"]').textContent)&&$('#anTxt-sms').value.length>20", 'SMS choisi, au bon numéro'); await clic(haut('[data-ok]')); await sleep(700); await ok("AG.envois.some(e=>e.patientId===ZID[6]&&e.type==='sms')", 'SMS d’annulation confié'); await fermerTout();
for (const [id, n] of [['r7', 7], ['r8', 8]]) await ev(`(async()=>{await aiAnnulerRdvs([${R(id)}],{genre:'annulation',motif:'',moyens:{[ZID[${n}]]:[]},textes:{}},'Secrétariat',()=>false);return 1})()`); await sleep(500); await ote();
await ev(`ouvrirRdv(${R('r7')})`); await sleep(500); await ok("!$('[data-pva=\"sms\"]').disabled", 'bandeau : SMS cliquable'); await clic('[data-pva="sms"]'); await sleep(400); await mettre('#ctTel', '0639980023'); await clic(haut('[data-ok]')); await sleep(800); await ok("AG.envois.filter(e=>e.patientId===ZID[7]&&e.type==='sms').length===1", 'bandeau : SMS parti'); await fermerTout();
await ev(`void ouvrirSuiviAbsence(${R('r8')}.annulationId)`); await sleep(500); await clic("(document.querySelector('[data-asc=\"mail|'+ZID[8]+'\"]'))"); await sleep(400); await mettre('#ctMail', 'huit@example.com'); await clic(haut('[data-ok]')); await sleep(900); await ok("z_env.length===1&&AG.envois.some(e=>e.patientId===ZID[8]&&e.type==='mail')", 'suivi : e-mail parti'); await fermerTout();
await ev(`(async()=>{for(const id of ['r9','r10']){const r=${R('r9').replace("'r9'", 'id')};r.date=D.addDays(D.today(),1);r.heure=id==='r9'?'09:00':'10:00'}agIndex();await agEnregistrer();ouvrirRappels()})()`); await sleep(800);
await ok("!!$('[data-rpa=\"sms|tel|r9\"]')&&!$('[data-rpa=\"sms|tel|r9\"]').disabled", '« À prévenir » : SMS cliquable sans numéro'); await shot('08-a-prevenir');
{ const n = await ev('AG.envois.length'); await clic('[data-rpa="sms|tel|r9"]'); await sleep(400); await mettre('#ctTel', '0639980024'); await clic(haut('[data-ok]')); await sleep(900); await ok(`rpMobileNum(${P(9)}.tel)==='0639980024'&&(!!${R('r9')}.smsForce||AG.envois.length===${n}+1)`, '« À prévenir » : SMS demandé une seule fois'); await ok("!$('[data-rpa=\"sms|tel|r9\"]')", 'plus dans « Secrétariat »'); await shot('09-apres'); }
await fermerTout();

// 7. Clic sur un numéro fixe, ordonnance
await ev(`${P(10)}.tel='0465710010';rpMenuTel(Object.assign(document.body.appendChild(document.createElement('a')),{textContent:'x'}).dataset.telP?null:(()=>{const a=document.body.lastElementChild;a.dataset.telP=ZID[10];a.dataset.tel='0465710010';return a})())`); await sleep(200); await ok("!$('[data-mt=\"libre\"]').disabled", 'numéro fixe : SMS à compléter possible'); await clic('[data-mt="libre"]'); await sleep(400); await mettre('#ctTel', '0639980025'); await clic(haut('[data-ok]')); await sleep(500); await ok("!!$('#slTxt')&&/06 ?39 ?98 ?00 ?25/.test(fenHaut().ov.innerText)", 'SMS à compléter ouvert'); await fermerTout();
await bilan();
