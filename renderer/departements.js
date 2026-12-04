// Départements français avec leur article, pour écrire correctement
// « conseil départemental de l’ordre de l’Hérault / de la Lozère / du Gard / des Landes / de Paris ».
// La valeur enregistrée est la forme avec article (« l’Hérault », « le Gard »…).
(function () {
  const LISTE = [
    ['01', 'l’Ain'], ['02', 'l’Aisne'], ['03', 'l’Allier'], ['04', 'les Alpes-de-Haute-Provence'], ['05', 'les Hautes-Alpes'],
    ['06', 'les Alpes-Maritimes'], ['07', 'l’Ardèche'], ['08', 'les Ardennes'], ['09', 'l’Ariège'], ['10', 'l’Aube'],
    ['11', 'l’Aude'], ['12', 'l’Aveyron'], ['13', 'les Bouches-du-Rhône'], ['14', 'le Calvados'], ['15', 'le Cantal'],
    ['16', 'la Charente'], ['17', 'la Charente-Maritime'], ['18', 'le Cher'], ['19', 'la Corrèze'], ['2A', 'la Corse-du-Sud'],
    ['2B', 'la Haute-Corse'], ['21', 'la Côte-d’Or'], ['22', 'les Côtes-d’Armor'], ['23', 'la Creuse'], ['24', 'la Dordogne'],
    ['25', 'le Doubs'], ['26', 'la Drôme'], ['27', 'l’Eure'], ['28', 'l’Eure-et-Loir'], ['29', 'le Finistère'],
    ['30', 'le Gard'], ['31', 'la Haute-Garonne'], ['32', 'le Gers'], ['33', 'la Gironde'], ['34', 'l’Hérault'],
    ['35', 'l’Ille-et-Vilaine'], ['36', 'l’Indre'], ['37', 'l’Indre-et-Loire'], ['38', 'l’Isère'], ['39', 'le Jura'],
    ['40', 'les Landes'], ['41', 'le Loir-et-Cher'], ['42', 'la Loire'], ['43', 'la Haute-Loire'], ['44', 'la Loire-Atlantique'],
    ['45', 'le Loiret'], ['46', 'le Lot'], ['47', 'le Lot-et-Garonne'], ['48', 'la Lozère'], ['49', 'le Maine-et-Loire'],
    ['50', 'la Manche'], ['51', 'la Marne'], ['52', 'la Haute-Marne'], ['53', 'la Mayenne'], ['54', 'la Meurthe-et-Moselle'],
    ['55', 'la Meuse'], ['56', 'le Morbihan'], ['57', 'la Moselle'], ['58', 'la Nièvre'], ['59', 'le Nord'],
    ['60', 'l’Oise'], ['61', 'l’Orne'], ['62', 'le Pas-de-Calais'], ['63', 'le Puy-de-Dôme'], ['64', 'les Pyrénées-Atlantiques'],
    ['65', 'les Hautes-Pyrénées'], ['66', 'les Pyrénées-Orientales'], ['67', 'le Bas-Rhin'], ['68', 'le Haut-Rhin'], ['69', 'le Rhône'],
    ['70', 'la Haute-Saône'], ['71', 'la Saône-et-Loire'], ['72', 'la Sarthe'], ['73', 'la Savoie'], ['74', 'la Haute-Savoie'],
    ['75', 'Paris'], ['76', 'la Seine-Maritime'], ['77', 'la Seine-et-Marne'], ['78', 'les Yvelines'], ['79', 'les Deux-Sèvres'],
    ['80', 'la Somme'], ['81', 'le Tarn'], ['82', 'le Tarn-et-Garonne'], ['83', 'le Var'], ['84', 'le Vaucluse'],
    ['85', 'la Vendée'], ['86', 'la Vienne'], ['87', 'la Haute-Vienne'], ['88', 'les Vosges'], ['89', 'l’Yonne'],
    ['90', 'le Territoire de Belfort'], ['91', 'l’Essonne'], ['92', 'les Hauts-de-Seine'], ['93', 'la Seine-Saint-Denis'], ['94', 'le Val-de-Marne'],
    ['95', 'le Val-d’Oise'], ['971', 'la Guadeloupe'], ['972', 'la Martinique'], ['973', 'la Guyane'], ['974', 'La Réunion'],
    ['976', 'Mayotte'],
  ];

  // Clé de comparaison : sans accents, sans article, sans ponctuation
  const cle = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[’'`´]/g, ' ').replace(/^\s*(\d{1,3}|2a|2b)\s*[-–—·:.]?\s+(?=\D)/, '')
    .replace(/^\s*(l|la|le|les|du|de|des|d)\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const sansArticle = (nom) => nom.replace(/^(l’|la |le |les |La )/, '');

  const parCode = new Map(LISTE.map(([c, n]) => [c.toLowerCase(), n]));
  const parNom = new Map(LISTE.map(([, n]) => [cle(sansArticle(n)), n]));
  const codeDe = new Map(LISTE.map(([c, n]) => [n, c]));

  // Trouve le département à partir d'un numéro (« 34 »), d'un nom (« herault », « l'Hérault »)
  // ou d'une suggestion (« 34 · l’Hérault »). Renvoie la forme avec article, ou null.
  function trouver(saisie) {
    const s = String(saisie || '').trim();
    if (!s) return null;
    const code = s.match(/^(\d{1,3}|2[ab])\b/i);
    if (code) {
      const c = code[1].toLowerCase();
      const n = parCode.get(c.length === 1 ? '0' + c : c);
      if (n) return n;
    }
    const k = cle(s);
    if (parNom.has(k)) return parNom.get(k);
    // Début de nom sans ambiguïté (« pyrenees o » → les Pyrénées-Orientales)
    const cands = [...parNom.keys()].filter((x) => x.startsWith(k));
    return k.length >= 3 && cands.length === 1 ? parNom.get(cands[0]) : null;
  }

  // Forme canonique si reconnue, sinon la saisie telle quelle
  const canon = (s) => trouver(s) || String(s || '').trim();

  // « de » + département, avec contraction : du Gard, des Landes, de l’Hérault, de la Lozère, de Paris
  function de(s) {
    const n = canon(s);
    if (!n) return '';
    if (/^le /.test(n)) return 'du ' + n.slice(3);
    if (/^les /.test(n)) return 'des ' + n.slice(4);
    return 'de ' + n;
  }

  window.DEP = {
    liste: LISTE, trouver, canon, de,
    code: (s) => codeDe.get(canon(s)) || '',
    suggestions: () => LISTE.map(([c, n]) => `${c} · ${n}`),
    DEFAUT: 'l’Hérault',
  };
})();
