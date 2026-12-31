// 2.39.0 : application mobile, zoom de la page impossible (pincement, double appui) ; défilement intact. Doigts simulés, avec un témoin
import { ev, v, ok, sleep, telephone, relier, PORT_TEL, bilan } from '../harnais.mjs';
const t = await telephone('agPraticiens()[1].id'), { m } = t;
const g = await relier(PORT_TEL, (x) => x.type === 'page'), ech = () => m('visualViewport.scale');
await g.envoyer('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const doigts = (type, l = []) => g.envoyer('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
const geste = async (pas) => { await doigts('touchStart', pas(0)); for (let i = 1; i < 16; i++) { await doigts('touchMove', pas(i)); await sleep(16); } await doigts('touchEnd'); await sleep(500); };
const pince = async () => { await geste((i) => [[195, 400 - 12 * i], [195, 440 + 12 * i]]); return ech(); };
const ecrans = [["S.pile=[];aller(accueil)", 'accueil'], ['aller(ecranPatients)', 'patients'], ['monAgenda()', 'planning']];
for (const [e, n] of ecrans) { await m(e + ';1'); await sleep(900); const z = await pince(); v(z === 1 || z, n + ' : pincement sans effet'); }
await m('S.pile=[];aller(accueil);aller(ecranPatients);1'); await sleep(900);
await geste((i) => [[195, 700 - 20 * i]]); await ok('scrollY>100||scrollY', 'défilement au doigt intact', m);
await m("window.zd=0;document.addEventListener('dblclick',()=>zd++);1"); await m("scrollTo(0,0);1");
for (let k = 0; k < 2; k++) { await doigts('touchStart', [[195, 90]]); await sleep(40); await doigts('touchEnd'); await sleep(80); } await sleep(600);
let z = await ech(); v(z === 1 || z, 'double appui sans effet');
await ok("getComputedStyle(document.documentElement).touchAction==='pan-x pan-y'", 'double appui pour zoomer coupé (règle lue aussi par l’iPhone)', m);
for (const [e, n] of ecrans.slice(1)) { await m(e + ';1'); await sleep(700); await ok('document.documentElement.scrollWidth<=innerWidth', n + ' : pas de débordement', m); }
// Témoin : les mêmes doigts, réglages retirés
await m("S.pile=[];aller(accueil);aller(ecranPatients);document.querySelector('meta[name=viewport]').content='width=device-width, initial-scale=1';document.documentElement.style.touchAction='auto';window.addEventListener('touchmove',e=>e.stopImmediatePropagation(),true);1"); await sleep(900);
z = await pince(); v(z > 1.2 || z, 'témoin : sans ces réglages, le même geste zoome');
v(t.erreurs.length === 0 || t.erreurs.join('\n'), 'téléphone : aucune erreur');
bilan();
