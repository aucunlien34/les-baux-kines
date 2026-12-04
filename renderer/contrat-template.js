// Gabarit du contrat — reprend le contrat-type de remplacement (remplaçant libéral)
// du Conseil national de l'ordre des masseurs-kinésithérapeutes, version du 28/03/2023.
// Les clauses essentielles (en violet dans le modèle) sont toutes reprises à l'identique.
// Seuls les accords en genre (Né/Née, Inscrit/Inscrite…) sont adaptés à la civilité saisie.

(function () {
  const BLANK = '<span class="blank">&nbsp;</span>';
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const v = (s) => (s && String(s).trim() ? `<b class="fill">${esc(String(s).trim())}</b>` : BLANK);
  const ml = (s) => (s && String(s).trim() ? `<b class="fill">${esc(String(s).trim()).replace(/\n/g, '<br>')}</b>` : BLANK);

  const isF = (p) => p && p.civilite === 'Madame';
  const civ = (p) => (p && p.civilite) || 'Madame ou Monsieur';
  const nom = (p) => [p?.prenom, (p?.nom || '').toUpperCase()].filter(Boolean).join(' ');
  const qui = (p) => `${civ(p)} ${v(nom(p))}`;
  const e = (p) => (isF(p) ? 'e' : '');
  // « de l’Hérault », « du Gard », « des Landes »… (voir departements.js)
  const deDep = (s) => {
    const t = window.DEP ? DEP.de(s) : (s && String(s).trim() ? `de ${String(s).trim()}` : '');
    const m = t.match(/^(du|des|de) (.+)$/);
    return m ? `${m[1]} ${v(m[2])}` : `de ${BLANK}`;
  };

  function identite(p, role) {
    const inscription = p.transfert
      ? `Ayant présenté au Conseil départemental de l’ordre ${deDep(p.cdo)} une demande d’inscription dans le cadre d’un transfert de résidence professionnelle et s’engageant à tenir informé son cocontractant de la décision y afférant dès qu’elle sera portée à sa connaissance,`
      : `Inscrit${e(p)} au tableau du Conseil départemental de l’ordre ${deDep(p.cdo)} sous le numéro ${v(p.numeroOrdre)},`;
    const adresseLbl = role === 'remplace' ? 'Adresse professionnelle :' : 'Demeurant';
    return `
      <div class="party">
        <p>${qui(p)}, masseur-kinésithérapeute,</p>
        <p>Né${e(p)} le ${v(p.naissanceDate ? D.longNoDay(p.naissanceDate) : '')} à ${v(p.naissanceLieu)},</p>
        <p>${inscription}</p>
        <p>${adresseLbl} ${ml(p.adresse)}</p>
        <p>Adresse électronique : ${v(p.email)}</p>
        <p class="right"><i>Ci-après dénommé${e(p)} : « <b>${role === 'remplace' ? 'le remplacé' : 'le remplaçant'}</b> »</i></p>
      </div>`;
  }

  function signatureBox(p, label, img) {
    return `
      <div class="sig">
        <div class="sig-role">${label}</div>
        <div class="sig-name">${esc(civ(p))} ${esc(nom(p))}</div>
        <div class="sig-mention">« Lu et approuvé »</div>
        <div class="sig-img">${img ? `<img src="${img}" alt="">` : ''}</div>
      </div>`;
  }

  window.buildContratHTML = function (c) {
    const T = c.remplace || {};
    const R = c.remplacant || {};
    const penale = c.penalite && String(c.penalite).trim()
      ? `<p>En cas de non-respect par le remplaçant de la présente clause de non-installation, celui-ci sera redevable envers le remplacé, à titre de clause pénale, d’une indemnité forfaitaire de ${v(c.penalite)} euros.</p>`
      : '';
    const rayon = c.rayon && String(c.rayon).trim() ? `${String(c.rayon).trim()} km` : '';

    return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><title>Contrat de remplacement</title>
<style>
  @page { size: A4; }
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; font-size: 10.3pt; line-height: 1.42; color: #111; margin: 0; }
  h1 { font-family: Georgia, 'Times New Roman', serif; font-size: 15pt; text-align: center; letter-spacing: .04em; margin: 0 0 2pt; }
  .subtitle { text-align: center; font-size: 9pt; color: #444; margin-bottom: 16pt; }
  p { margin: 0 0 6pt; text-align: justify; }
  .right { text-align: right; }
  .party { margin: 6pt 0 10pt; }
  .party p { margin-bottom: 3pt; text-align: left; }
  .sep { font-weight: bold; margin: 10pt 0 4pt; }
  .fill { font-weight: bold; }
  .blank { display: inline-block; min-width: 42mm; border-bottom: 1px dotted #555; }
  .preambule p { font-weight: bold; }
  .convenu { text-align: center; font-weight: bold; text-decoration: underline; font-variant: small-caps; margin: 14pt 0 10pt; }
  .art { margin-bottom: 8pt; }
  .art p { orphans: 3; widows: 3; }
  .art h2 { font-size: 10.3pt; margin: 10pt 0 4pt; text-decoration: underline; break-after: avoid; page-break-after: avoid; }
  .final { break-inside: avoid; page-break-inside: avoid; margin-top: 14pt; }
  .final p { margin-bottom: 3pt; }
  .sigs { display: flex; gap: 14mm; margin-top: 10pt; }
  .sig { flex: 1; border: 1px solid #bbb; border-radius: 3pt; padding: 7pt 9pt; min-height: 44mm; }
  .sig-role { font-weight: bold; text-transform: uppercase; font-size: 9pt; letter-spacing: .05em; }
  .sig-name { margin-top: 2pt; }
  .sig-mention { font-style: italic; color: #333; margin-top: 4pt; font-size: 9pt; }
  .sig-img { height: 28mm; display: flex; align-items: center; }
  .sig-img img { max-height: 28mm; max-width: 100%; object-fit: contain; }
</style></head>
<body>
  <h1>CONTRAT DE REMPLACEMENT</h1>
  <div class="subtitle">Masseur-kinésithérapeute — remplaçant libéral<br>Établi conformément au contrat-type du Conseil national de l’ordre des masseurs-kinésithérapeutes (version du 28/03/2023)</div>

  <div class="sep">ENTRE :</div>
  ${identite(T, 'remplace')}
  <div class="sep">ET</div>
  ${identite(R, 'remplacant')}
  <p><b>D’AUTRE PART,</b></p>

  <div class="preambule">
    <p>${qui(T)} déclare être dans l’impossibilité temporaire d’exercer son activité.</p>
    <p>${isF(T) ? 'Elle' : 'Il'} propose à ${qui(R)}, masseur-kinésithérapeute, de ${isF(T) ? 'la' : 'le'} remplacer pendant la durée de son absence.</p>
    <p>Conformément à l’article R. 4321-107 alinéa 3 du code de la santé publique, ${qui(T)} s’engage à cesser toute activité de soin pendant la durée du remplacement, sauf accord préalable du conseil départemental de l’ordre.</p>
    <p>${qui(T)} s’engage à informer ses patients, dès que possible, de la présence de son remplaçant.</p>
  </div>

  <div class="convenu">Il a été convenu ce qui suit :</div>

  <div class="art"><h2>Article 1<sup>er</sup> - Objet du contrat</h2>
    <p>${qui(R)} (le remplaçant) s'engage à exercer temporairement la profession de masseur-kinésithérapeute en lieu et place de ${qui(T)} (le remplacé) pendant la durée de son absence.</p>
  </div>

  <div class="art"><h2>Article 2 - Durée du contrat</h2>
    <p>Le présent contrat prendra effet le ${v(D.long(c.debut))} et se terminera le ${v(D.long(c.fin))}.</p>
  </div>

  <div class="art"><h2>Article 3 - Respect des règles professionnelles</h2>
    <p>Durant la durée du remplacement, le remplaçant s’engage à respecter les dispositions législatives et réglementaires relatives à l'exercice de sa profession et à maintenir son activité dans des limites telles que les patients bénéficient de soins consciencieux, éclairés, attentifs et prudents, conformes aux données acquises de la science. Le cas échéant le remplaçant s’engage à prendre la situation conventionnelle du remplacé.</p>
  </div>

  <div class="art"><h2>Article 4 - Mise à disposition des locaux et installations</h2>
    <p>Pour les besoins d'exécution du présent contrat, le remplaçant a l'usage des locaux professionnels, installations et appareils du remplacé.</p>
    <p>Il en fera usage raisonnablement.</p>
    <p>Le remplaçant s’abstient de toute dégradation, comme de toute modification ou changement de destination des lieux sans l’approbation du remplacé.</p>
    <p>Tous les frais incombant au fonctionnement de l'installation technique de kinésithérapie (réparation, assurance, entretien…) ainsi que les frais afférents aux locaux susmentionnés (loyer, charges, chauffage, eau, électricité, gaz, entretien et réparations…) sont à la charge exclusive du remplacé.</p>
    <p>Le remplaçant s’interdit toute utilisation illégale d’internet.</p>
    <p>Le remplaçant assume ses dépenses personnelles (frais de déplacement, d'hébergement et nourriture, assurance maladie, vieillesse…).</p>
    <p>Au terme du présent contrat, le remplaçant devra restituer les locaux, le matériel et le mobilier professionnel dans l'état où il les aura trouvés lors du début du remplacement.</p>
    <p>Un inventaire, faisant preuve de l’état des lieux et du matériel, peut être contradictoirement dressé et annexé au contrat dès sa signature.</p>
  </div>

  <div class="art"><h2>Article 5 - Indépendance / responsabilité / assurance</h2>
    <p>Le remplaçant exerce son activité en toute indépendance et demeure seul responsable des actes professionnels qu’il effectue.</p>
    <p>Il doit à ce titre être assuré en matière de responsabilité civile professionnelle auprès d’une compagnie notoirement solvable.</p>
    <p>Il doit apporter la preuve de cette assurance avant le début du remplacement.</p>
  </div>

  <div class="art"><h2>Article 6 - Identification du remplaçant / perception des honoraires / rétrocession</h2>
    <p>Le remplaçant identifie ses actes dans le logiciel métier utilisé dans le cabinet au moyen de sa carte de professionnel de santé (CPS). Toutefois, si le remplaçant ne dispose pas d’une CPS, il utilise, pour identifier ses actes, les feuilles de soins du remplacé après avoir rayé le nom du remplacé, en y indiquant son nom ainsi que la mention « <i>remplaçant</i> ».</p>
    <p>Les parties conviennent librement des modalités de facturation des actes.</p>
    <p>Le remplaçant reçoit lui-même pour le compte du remplacé les honoraires correspondant aux actes qu’il a accomplis sur les patients du remplacé.</p>
    <p>Sur le total des honoraires perçus et facturés pendant le remplacement, le remplacé en reversera ${v(c.retro)} % au remplaçant au titre des soins que le remplaçant a effectivement accomplis. Ce reversement correspond fiscalement à une rétrocession. Le versement du montant total de cette rétrocession devra intervenir avant le ${v(D.longNoDay(c.dateVersement))}.</p>
    <p>Les indemnités de déplacement restent intégralement affectées au remplaçant, ainsi que les majorations nuit, dimanche et jours fériés.</p>
    <p>Les suppléments de cotation pour balnéothérapie restent intégralement affectés au remplacé.</p>
  </div>

  <div class="art"><h2>Article 7 - Obligations fiscales et sociales</h2>
    <p>Le remplaçant déclare être immatriculé auprès de l’URSSAF, sauf s’il dépend d’un régime de sécurité sociale d’un autre Etat membre de l’Union européenne.</p>
    <p>Le remplacé et le remplaçant acquittent chacun les impôts et charges qui leur incombent dans le cadre du remplacement.</p>
    <p>La taxe foncière demeure entièrement à la charge du remplacé lorsqu’il est propriétaire du local.</p>
  </div>

  <div class="art"><h2>Article 8 - Fin du contrat</h2>
    <p>Conformément aux dispositions de l'article R.4321-108 du code de la santé publique, une fois le remplacement terminé, le remplaçant cessera toute activité s'y rapportant et transmettra, dès la fin du remplacement, toutes informations nécessaires à la continuité des soins ainsi que tous documents administratifs s’y référant.</p>
  </div>

  <div class="art"><h2>Article 9 - Clause de non-installation</h2>
    <p>Conformément à l’article R.4321-130 du code de la santé publique, si au moment où le présent contrat prend fin, le remplaçant a remplacé son confrère, pendant au moins trois mois, consécutifs ou non, il ne devra pas, pendant une période de 2 (deux) ans, s'installer dans un cabinet où il puisse entrer en concurrence directe avec le remplacé et avec les masseurs-kinésithérapeutes qui, le cas échéant, exercent avec ce dernier, à moins qu'il n'y ait entre les intéressés un accord qui doit être notifié au conseil départemental.</p>
    <p>Par conséquent, le remplaçant s’interdit toute installation, à titre libéral, dans un rayon de ${v(rayon)} autour du cabinet du remplacé ou des associés de ce dernier, tout au long de la période définie à l’alinéa ci-dessus.</p>
    ${penale}
  </div>

  <div class="art"><h2>Article 10 - Conciliation</h2>
    <p>En cas de difficultés soulevées par l'application ou l'interprétation du présent acte, les parties s'engagent, conformément à l’article R. 4321-99 alinéa 2 du code de la santé publique, préalablement à toute action contentieuse, à soumettre leur différend à une tentative de conciliation confiée au besoin au conseil départemental de l’ordre des masseurs-kinésithérapeutes ${deDep(c.cdoConciliation)}.</p>
    <p>La procédure de conciliation ici présentée en application de l’article R.4321-99 alinéa 2 du code de la santé publique se distingue de la conciliation préalable à l’action disciplinaire sur dépôt de plainte.</p>
  </div>

  <div class="art"><h2>Article 11 - Contentieux</h2>
    <p>En cas d’échec de la conciliation, les litiges ou différends relatifs à la validité, l’interprétation, l’exécution du présent contrat, peuvent être soumis à la juridiction compétente.</p>
  </div>

  <div class="art"><h2>Article 12 - Absence de contre-lettre</h2>
    <p>Les cocontractants certifient sur l'honneur qu'il n'existe aucune contre-lettre au présent contrat.</p>
  </div>

  <div class="art"><h2>Article 13 - Communication à l’Ordre</h2>
    <p>Conformément aux articles L. 4113-9, R. 4321-107, R. 4321-127 et R. 4321-134 du code de la santé publique, le présent contrat ainsi que tout avenant sera communiqué par chaque partie au conseil départemental de l’ordre des masseurs-kinésithérapeutes dont elle relève.</p>
    <p>Son renouvellement sera soumis à ces même dispositions.</p>
  </div>

  <div class="final">
    <p>Fait le ${v(D.longNoDay(c.faitLe))}</p>
    <p>À ${v(c.faitA)}</p>
    <p>En deux exemplaires</p>
    <p style="text-align:center;margin-top:8pt">Signatures précédées de la mention « <i>Lu et approuvé</i> » :</p>
    <div class="sigs">
      ${signatureBox(T, 'Le remplacé', c.signRemplace)}
      ${signatureBox(R, 'Le remplaçant', c.signRemplacant)}
    </div>
  </div>
</body></html>`;
  };

  window.nomComplet = nom;
})();
