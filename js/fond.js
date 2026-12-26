/* Fond du site : la coupe géologique sur toute la hauteur, calée sur les sections du CV,
   des blocs dans les couches, un pénétromètre dynamique sur chenilles qui bat et enfonce
   son train de tiges (un manchon par mètre), dévié par les blocs et arrêté au refus dans le rocher,
   et une jauge de profondeur. Échelle : 100 px = 1 m.
   Les couches se règlent dans LOG : nom, section où la couche commence, couleur, figuré,
   épaisseur de repli (en mètres) pour les pages où la section n'existe pas, et densité de blocs. */
(function () {
  var fond = document.querySelector('.fond');
  var plan = document.querySelector('.fond-plan');
  var outil = document.querySelector('.fond-outil');
  var ticks = document.querySelector('.jauge-ticks');
  var label = document.querySelector('[data-prof]');
  if (!fond || !plan || !outil) return;

  var LOG = [
    { nom: 'Couverture', section: null, couleur: '#c2b8a4', motif: 'couverture', epaisseur: 2, blocs: 5, rayon: [8, 15], forme: 'rond' },
    { nom: 'Alluvions', section: '#ouvrages', couleur: '#d9cda4', motif: 'alluvions', epaisseur: 10, blocs: 14, rayon: [9, 20], forme: 'rond' },
    { nom: 'Moraine', section: '#competences', couleur: '#a7b2a1', motif: 'moraine', epaisseur: 16, blocs: 40, rayon: [10, 36], forme: 'anguleux' },
    { nom: 'Substratum rocheux', section: '#outils', couleur: '#9eafb5', motif: 'rocher', epaisseur: null, blocs: 0 }
  ];
  // blocs rencontrés par la tige : couche, position dans la couche (0 à 1), rayon, et ce qui se passe :
  // 'pousse' (petit bloc repoussé sur le côté), 'casse' (petit bloc brisé), 'devie' (gros bloc, la tige dévie du côté 'cote')
  var BLOCS_TIGE = [
    { couche: 1, frac: 0.55, rayon: 13, action: 'pousse', cote: -1 },
    { couche: 2, frac: 0.24, rayon: 14, action: 'casse' },
    { couche: 2, frac: 0.52, rayon: 31, action: 'devie', cote: 1 },
    { couche: 2, frac: 0.80, rayon: 12, action: 'pousse', cote: 1 }
  ];
  // blocs traversés par la foreuse : couche, position dans la couche, rayon
  var BLOCS_FORET = [
    { couche: 1, frac: 0.42, rayon: 16 },
    { couche: 2, frac: 0.48, rayon: 27 }
  ];
  var REFUS = 30;   // enfoncement dans le rocher avant le refus, en px (0,3 m)
  var COTE_TN = 480.0;   // cote NGF du terrain naturel au droit de la foreuse (marge gauche) : ses profondeurs s'affichent en cote
  var PAS_ESSAI = 1;     // un essai pressiométrique tous les PAS_ESSAI m dans le forage de gauche
  var INK = '#1c2429', ACCENT = '#1f5f6e', BLOC = '#7d8a8f', PX_M = 100;
  var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var ySurface = 0, attente = false, minuteur = null;
  var tige = null, pointe = null, onde = null, fil = null, manchons = null;
  var xTige = 0, yTige0 = 0, yRefus = 0, devs = [], etroit = false;
  var foret = null, carottier = null, manchonsF = null, filF = null, xForet = 0, yForet0 = 0;
  var blocsDyn = [], blocsEl = [];
  var limitesCourantes = null, carotte = null, carotteClip = null, tigeC = null, carottierC = null, yCarotteHaut = 0, hCarotte = 0, pieces = [];
  var yRocherF = 0, eauRemontee = null, eauReflets = null, eauHalo = null, eauJet = null, eauFaite = false;
  var essaisEl = [], fissuresEl = [], fissuresF = [];
  var EAU = '#2f7fa0';

  function haut(el) { return el.getBoundingClientRect().top + (window.scrollY || window.pageYOffset || 0); }
  function surface() {
    var els = document.querySelectorAll('.surface');
    var el = els.length ? els[els.length - 1] : document.querySelector('.site-header');
    return el ? el.getBoundingClientRect().bottom + (window.scrollY || window.pageYOffset || 0) : 0;
  }
  // générateur pseudo-aléatoire à graine fixe : les blocs ne bougent pas d'un chargement à l'autre
  function alea(graine) { var g = graine; return function () { g = (g * 1664525 + 1013904223) % 4294967296; return g / 4294967296; }; }

  function onduler(base, W, amp, phase) {
    var pts = [];
    for (var x = 0; x <= W + 40; x += 40) {
      var y = base + amp * Math.sin(2 * Math.PI * x / 900 + phase) + amp * 0.45 * Math.sin(2 * Math.PI * x / 340 + phase * 1.7);
      pts.push([x, Math.round(y * 10) / 10]);
    }
    return pts;
  }
  function yEn(pts, x) {
    for (var i = 1; i < pts.length; i++) {
      if (pts[i][0] >= x) {
        var t = (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]);
        return pts[i - 1][1] + t * (pts[i][1] - pts[i - 1][1]);
      }
    }
    return pts[pts.length - 1][1];
  }
  function ligne(pts) { return 'M' + pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' L'); }
  function dessous(pts, W, H) { return ligne(pts) + ' L' + W + ',' + H + ' L0,' + H + ' Z'; }

  // un bloc : polygone irrégulier, arrondi (galet) ou anguleux (bloc morainique)
  function sommets(cx, cy, r, forme, rnd) {
    var rond = forme === 'rond';
    var n = rond ? 14 : 5 + Math.floor(rnd() * 3), irr = rond ? 0.1 : 0.5, pts = [];
    var rx = r * (0.9 + 0.4 * rnd()), ry = r * (rond ? 0.6 + 0.3 * rnd() : 0.7 + 0.4 * rnd());
    var rot = rnd() * Math.PI;
    for (var i = 0; i < n; i++) {
      var a = (i / n) * 2 * Math.PI + (rond ? 0 : (rnd() - 0.5) * 0.6);
      var f = 1 - irr + irr * rnd();
      var px = rx * f * Math.cos(a), py = ry * f * Math.sin(a);
      pts.push([Math.round((cx + px * Math.cos(rot) - py * Math.sin(rot)) * 10) / 10, Math.round((cy + px * Math.sin(rot) + py * Math.cos(rot)) * 10) / 10]);
    }
    return pts;
  }
  function trace(pts, cls, style) {
    return '<path' + (cls ? ' class="' + cls + '"' : '') + (style ? ' style="' + style + '"' : '') + ' d="' + ligne(pts) + ' Z" fill="' + BLOC + '" fill-opacity="0.9" stroke="' + INK + '" stroke-width="1" stroke-linejoin="round"/>';
  }
  function bloc(cx, cy, r, forme, rnd) { return trace(sommets(cx, cy, r, forme, rnd)); }
  // un bloc cassé : trois morceaux taillés depuis le centre, chacun chassé vers l'extérieur
  function blocCasse(cx, cy, r, forme, rnd) {
    var pts = sommets(cx, cy, r, forme, rnd), n = pts.length, k = Math.floor(n / 3), s = '';
    s += trace(pts, 'intact');
    for (var m = 0; m < 3; m++) {
      var deb = m * k, fin = (m === 2) ? n : (m + 1) * k;
      var morceau = [[cx, cy]];
      for (var i = deb; i <= fin; i++) { morceau.push(pts[i % n]); }
      var gx = 0, gy = 0;
      morceau.forEach(function (p) { gx += p[0]; gy += p[1]; });
      gx /= morceau.length; gy /= morceau.length;
      var ux = gx - cx, uy = gy - cy, l = Math.sqrt(ux * ux + uy * uy) || 1;
      s += trace(morceau, 'morceau', '--mx:' + (ux / l * 9).toFixed(1) + 'px;--my:' + (uy / l * 6 + 5).toFixed(1) + 'px;--mr:' + ((rnd() - 0.5) * 40).toFixed(0) + 'deg');
    }
    return s;
  }

  function motifs() {
    var t = 'stroke="' + INK + '" fill="none"';
    return '<defs>' +
      '<pattern id="m-couverture" width="36" height="28" patternUnits="userSpaceOnUse">' +
        '<path d="M4 6l5 2M20 4l-4 3M10 18l6 1M30 15l-4 2M14 25l4-1" ' + t + ' stroke-width="1" stroke-opacity="0.45" stroke-linecap="round"/>' +
        '<path d="M24 21l3-4 3 4z" fill="' + INK + '" fill-opacity="0.35"/>' +
        '<circle cx="28" cy="8" r="1.1" fill="' + INK + '" fill-opacity="0.4"/><circle cx="6" cy="24" r="0.9" fill="' + INK + '" fill-opacity="0.4"/>' +
      '</pattern>' +
      '<pattern id="m-alluvions" width="46" height="34" patternUnits="userSpaceOnUse">' +
        '<g ' + t + ' stroke-width="1" stroke-opacity="0.55">' +
        '<ellipse cx="9" cy="8" rx="5.5" ry="3.2" transform="rotate(-18 9 8)" fill="#fff" fill-opacity="0.28"/>' +
        '<ellipse cx="30" cy="6" rx="4" ry="2.6" transform="rotate(12 30 6)" fill="#fff" fill-opacity="0.28"/>' +
        '<ellipse cx="22" cy="20" rx="6" ry="3.6" transform="rotate(8 22 20)" fill="#fff" fill-opacity="0.28"/>' +
        '<ellipse cx="41" cy="24" rx="3.5" ry="2.2" transform="rotate(-25 41 24)" fill="#fff" fill-opacity="0.28"/>' +
        '<ellipse cx="7" cy="27" rx="3" ry="2" transform="rotate(20 7 27)" fill="#fff" fill-opacity="0.28"/>' +
        '</g>' +
        '<g fill="' + INK + '" fill-opacity="0.4"><circle cx="18" cy="4" r="0.8"/><circle cx="38" cy="13" r="0.8"/><circle cx="3" cy="16" r="0.8"/><circle cx="33" cy="31" r="0.8"/><circle cx="14" cy="31" r="0.8"/><circle cx="26" cy="30" r="0.7"/></g>' +
      '</pattern>' +
      '<pattern id="m-moraine" width="50" height="38" patternUnits="userSpaceOnUse">' +
        '<g ' + t + ' stroke-width="1" stroke-opacity="0.6" stroke-linejoin="round" fill="#fff" fill-opacity="0.2">' +
        '<path d="M6 10l8-4 5 6-5 7-8-3z"/><path d="M28 4l8 3-2 8-9-2z"/><path d="M37 22l9 2-1 9-9-2z"/><path d="M10 26l8-2 2 8-9 2z"/><path d="M24 18l5-1 2 5-4 3-4-2z"/>' +
        '</g>' +
        '<g fill="' + INK + '" fill-opacity="0.4"><circle cx="22" cy="10" r="0.8"/><circle cx="44" cy="10" r="0.8"/><circle cx="3" cy="22" r="0.8"/><circle cx="31" cy="32" r="0.8"/><circle cx="47" cy="34" r="0.7"/></g>' +
      '</pattern>' +
      '<pattern id="m-limon" width="14" height="8" patternUnits="userSpaceOnUse"><path d="M1 2h6M8 6h5" ' + t + ' stroke-width="1" stroke-opacity="0.45" stroke-linecap="round"/></pattern>' +
      '<pattern id="m-sable" width="8" height="8" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="0.75" fill="' + INK + '" fill-opacity="0.45"/><circle cx="6" cy="6" r="0.75" fill="' + INK + '" fill-opacity="0.45"/></pattern>' +
      '<pattern id="m-argile" width="12" height="6" patternUnits="userSpaceOnUse"><path d="M0 3h12" ' + t + ' stroke-width="0.8" stroke-opacity="0.4"/></pattern>' +
      '<pattern id="m-rocher" width="40" height="24" patternUnits="userSpaceOnUse">' +
        '<path d="M0 0.5h40M0 12.5h40M10 0.5v12M30 12.5v12" ' + t + ' stroke-width="1" stroke-opacity="0.55"/>' +
        '<path d="M22 3l3 5M4 16l-2 4" ' + t + ' stroke-width="0.8" stroke-opacity="0.4"/>' +
      '</pattern>' +
      '</defs>';
  }

  function limitesDuLog(W) {
    var lims = [], pos = [];
    LOG.forEach(function (c, i) {
      var y;
      if (i === 0) { y = ySurface; }
      else {
        var el = c.section ? document.querySelector(c.section) : null;
        y = el ? haut(el) : pos[i - 1] + (LOG[i - 1].epaisseur || 10) * PX_M;
      }
      pos.push(y);
      lims.push(onduler(y, W, i === 0 ? 7 : 14, 0.9 * i + 0.4));
    });
    return lims;
  }

  // abscisse de la tige à la profondeur yy, compte tenu des déviations
  function xA(yy) {
    var x = xTige;
    for (var i = 0; i < devs.length; i++) {
      var d = devs[i];
      if (yy <= d.yHaut) break;
      if (yy >= d.yBas) { x += d.dx; continue; }
      x += d.dx * (yy - d.yHaut) / (d.yBas - d.yHaut);
      break;
    }
    return x;
  }

  // Fissures du rocher de part et d'autre d'un trou (xg : paroi gauche, xd : paroi droite), de yDeb à yFin ;
  // chaque fissure porte data-y et s'ouvre (classe « ouverte ») quand l'outil a dépassé cette profondeur.
  function fissurer(xg, xd, yDeb, yFin, graine) {
    var out = '', yy = yDeb + 16, cote = 1, rnd = alea(graine);
    while (yy < yFin - 12) {
      var x0 = cote > 0 ? xd : xg, lon = 16 + rnd() * 44, nseg = 3 + Math.floor(rnd() * 3);
      var cx = x0, cy = yy, d = 'M' + x0.toFixed(1) + ',' + yy.toFixed(1), pts = [];
      for (var k = 0; k < nseg; k++) {
        cx += cote * (lon / nseg) * (0.6 + rnd() * 0.8);
        cy += (rnd() - 0.5) * 12 + (rnd() < 0.5 ? 2.5 : -2.5);
        d += ' L' + cx.toFixed(1) + ',' + cy.toFixed(1); pts.push([cx, cy]);
      }
      out += '<path class="fissure" data-y="' + yy.toFixed(0) + '" d="' + d + '" pathLength="100" fill="none" stroke="' + INK + '" stroke-opacity="0.7" stroke-width="' + (0.9 + rnd() * 0.6).toFixed(1) + '" stroke-linejoin="round" stroke-linecap="round"/>';
      if (rnd() < 0.55 && pts.length > 1) {   // ramification
        var pb = pts[Math.floor(rnd() * (pts.length - 1))];
        var bx = pb[0] + cote * (6 + rnd() * 16), by = pb[1] + (rnd() < 0.5 ? 1 : -1) * (6 + rnd() * 14);
        out += '<path class="fissure" data-y="' + (yy + 4).toFixed(0) + '" d="M' + pb[0].toFixed(1) + ',' + pb[1].toFixed(1) + ' L' + bx.toFixed(1) + ',' + by.toFixed(1) + '" pathLength="100" fill="none" stroke="' + INK + '" stroke-opacity="0.55" stroke-width="0.8" stroke-linecap="round"/>';
      }
      if (rnd() < 0.4) {   // éclat de roche au bord du trou
        var ex = x0 + cote * 1, ey = yy + 3 + rnd() * 6, el = 3 + rnd() * 4;
        out += '<polygon class="fissure eclat" data-y="' + yy.toFixed(0) + '" points="' + ex.toFixed(1) + ',' + ey.toFixed(1) + ' ' + (ex + cote * el).toFixed(1) + ',' + (ey + el * 0.6).toFixed(1) + ' ' + ex.toFixed(1) + ',' + (ey + el * 1.4).toFixed(1) + '" fill="' + INK + '" fill-opacity="0.35"/>';
      }
      yy += 22 + rnd() * 46; cote = -cote;
    }
    return out;
  }

  function construire() {
    var vh = window.innerHeight, W = window.innerWidth;
    fond.style.display = 'none';   // sans le décor, sinon la page ne pourrait jamais raccourcir
    var H = document.documentElement.scrollHeight;
    fond.style.display = '';
    ySurface = surface();
    fond.style.height = H + 'px';
    var limites = limitesDuLog(W);
    limitesCourantes = limites;
    etroit = W < 1260;
    var cellCarotte = document.querySelector('.log .fill');
    var xCarotte = cellCarotte ? cellCarotte.getBoundingClientRect().left + cellCarotte.getBoundingClientRect().width / 2 : null;
    xTige = etroit ? W - 16 : W - 72;
    yTige0 = yEn(limites[0], xTige);
    var k = etroit ? 0.6 : 1;
    var rnd = alea(7);

    // hauts de couche au droit de la tige, et blocs rencontrés par la tige
    var tops = limites.map(function (l) { return yEn(l, xTige); });
    tops.push(H);
    devs = [];
    var blocsTige = '';   // dans le calque outil, à l'opacité de la coupe, pour pouvoir bouger ou casser
    blocsDyn = [];
    BLOCS_TIGE.forEach(function (b) {
      var yc = tops[b.couche] + b.frac * (tops[b.couche + 1] - tops[b.couche]);
      var r = b.rayon * (etroit ? 0.7 : 1);
      var forme = b.couche === 2 ? 'anguleux' : 'rond';
      if (b.action === 'devie') {
        var xAvant = xA(yc - r - 6);
        var cx = xAvant - b.cote * (r * 0.5);
        devs.push({ yHaut: yc - r - 6, yBas: yc + r * 0.6, dx: b.cote * (r + 7 - r * 0.5) });
        blocsTige += '<g class="bloc-tige">' + bloc(cx, yc, r, forme, rnd) + '</g>';
      } else {
        var xc = xA(yc) + (b.action === 'pousse' ? -b.cote * r * 0.25 : 0);
        var style = b.action === 'pousse' ? '--dx:' + (b.cote * (r + 9)).toFixed(0) + 'px;--rot:' + (b.cote * 16) + 'deg' : '';
        blocsTige += '<g class="bloc-tige ' + b.action + '" style="' + style + '">' + (b.action === 'casse' ? blocCasse(xc, yc, r, forme, rnd) : bloc(xc, yc, r, forme, rnd)) + '</g>';
        blocsDyn.push({ yHaut: yc - r * 0.9 });
      }
    });
    yRefus = yEn(limites[limites.length - 1], xA(tops[tops.length - 2])) + REFUS;
    // la foreuse, dans la marge gauche : elle passe tout, blocs et rocher
    xForet = etroit ? 10 : 36;
    yForet0 = yEn(limites[0], xForet);
    var topsF = limites.map(function (l) { return yEn(l, xForet); });
    topsF.push(H);
    yRocherF = topsF[LOG.length - 1];
    // essais pressiométriques dans le forage de gauche : un par mètre, valeurs tirées selon la couche traversée
    var essais = '';
    if (!etroit) {
      var rndE = alea(23);
      for (var pE = PAS_ESSAI; pE * PX_M < H - 40 - yForet0; pE += PAS_ESSAI) {
        var yE = yForet0 + pE * PX_M, couche = 0;
        for (var ci = 1; ci < LOG.length; ci++) { if (yE >= topsF[ci]) couche = ci; }
        var pl, em;
        if (couche === 0) { pl = 0.2 + rndE() * 0.3 + pE * 0.04; em = pl * (8 + rndE() * 4); }
        else if (couche === 1) { pl = 0.9 + rndE() * 0.7; em = pl * (9 + rndE() * 5); }
        else if (couche === 2) { pl = 1.8 + rndE() * 1.4; em = pl * (10 + rndE() * 6); }
        else { pl = null; em = 150 + rndE() * 120; }
        var t1 = pl === null ? 'pl* > 5 MPa' : 'pl* ' + pl.toFixed(1).replace('.', ',') + ' MPa';
        var t2 = 'EM ' + Math.round(em) + ' MPa';
        essais += '<g class="essai" data-y="' + yE + '" transform="translate(' + xForet + ',' + yE + ')">' +
          '<ellipse class="sonde" cx="0" cy="0" rx="4.5" ry="10" fill="' + ACCENT + '"/>' +
          '<line x1="6" y1="0" x2="15" y2="0" stroke="' + INK + '" stroke-width="1"/>' +
          '<text class="pressio" x="18" y="-1">' + t1 + '</text><text class="pressio" x="18" y="11">' + t2 + '</text></g>';
      }
    }
    var blocsForet = '';
    BLOCS_FORET.forEach(function (b) {
      var yc = topsF[b.couche] + b.frac * (topsF[b.couche + 1] - topsF[b.couche]);
      var r = b.rayon * (etroit ? 0.7 : 1);
      blocsForet += bloc(xForet + r * 0.25, yc, r, b.couche === 2 ? 'anguleux' : 'rond', rnd);
    });

    // la coupe
    var s = '<svg class="coupe-fond" xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">' + motifs();
    LOG.forEach(function (c, i) {
      var d = dessous(limites[i], W, H);
      s += '<path d="' + d + '" fill="' + c.couleur + '"/>';
      s += '<path d="' + d + '" fill="url(#m-' + c.motif + ')"/>';
    });
    // blocs épars dans les couches, hors du chemin de la tige
    LOG.forEach(function (c, i) {
      var n = c.blocs || 0;
      for (var j = 0; j < n; j++) {
        var x = 20 + rnd() * (W - 40);
        if (Math.abs(x - xTige) < 90) { x = x < xTige ? xTige - 90 - rnd() * 60 : xTige + 90; }
        if (Math.abs(x - xForet) < 70) { x = xForet + 70 + rnd() * 60; }
        if (x > W - 20 || x < 20) continue;
        var y1 = yEn(limites[i], x), y2 = (i + 1 < limites.length) ? yEn(limites[i + 1], x) : H;
        var r = c.rayon[0] + rnd() * (c.rayon[1] - c.rayon[0]);
        if (y2 - y1 < 4 * r) continue;
        var yc = y1 + r * 1.5 + rnd() * (y2 - y1 - 3 * r);
        s += bloc(x, yc, r, c.forme, rnd);
      }
    });
    s += blocsForet;
    LOG.forEach(function (c, i) {
      s += '<path d="' + ligne(limites[i]) + '" fill="none" stroke="' + INK + '" stroke-opacity="' + (i === 0 ? '0.9' : '0.5') + '" stroke-width="' + (i === 0 ? '1.5' : '1') + '"/>';
      s += '<text class="strate-nom" x="60" y="' + (limites[i][0][1] + 20) + '">' + c.nom + '</text>';
    });
    s += '</svg>';
    plan.innerHTML = s;

    // le pénétromètre sur chenilles, posé sur le terrain naturel dans la marge droite
    var x = xTige, y = yTige0;
    var o = '<svg class="coupe-fond" xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '" aria-hidden="true">';
    o += '<g class="blocs-tige" opacity="0.38">' + blocsTige + '</g>';
    o += '<g class="penetro"><g transform="translate(' + x + ',' + y + ') scale(' + k + ') translate(' + (-x) + ',' + (-y) + ')">' +
      '<rect x="' + (x - 98) + '" y="' + (y - 15) + '" width="82" height="15" rx="7.5" fill="' + INK + '"/>' +
      '<rect x="' + (x - 95) + '" y="' + (y - 12) + '" width="76" height="9" rx="4.5" fill="#8d979c"/>' +
      '<g fill="' + INK + '"><circle cx="' + (x - 88) + '" cy="' + (y - 7.5) + '" r="3"/><circle cx="' + (x - 72) + '" cy="' + (y - 7.5) + '" r="3"/><circle cx="' + (x - 56) + '" cy="' + (y - 7.5) + '" r="3"/><circle cx="' + (x - 40) + '" cy="' + (y - 7.5) + '" r="3"/><circle cx="' + (x - 24) + '" cy="' + (y - 7.5) + '" r="3"/></g>' +
      '<rect x="' + (x - 92) + '" y="' + (y - 42) + '" width="64" height="27" rx="3" fill="' + INK + '"/>' +
      '<rect x="' + (x - 86) + '" y="' + (y - 50) + '" width="22" height="8" rx="2" fill="' + INK + '"/>' +
      '<rect x="' + (x - 80) + '" y="' + (y - 58) + '" width="4" height="8" fill="' + INK + '"/>' +
      '<rect x="' + (x - 60) + '" y="' + (y - 38) + '" width="26" height="12" rx="2" fill="' + ACCENT + '"/>' +
      '<rect x="' + (x - 30) + '" y="' + (y - 44) + '" width="20" height="3" fill="' + INK + '"/>' +
      '<g stroke="' + INK + '" stroke-width="1.6"><line x1="' + (x - 26) + '" y1="' + (y - 15) + '" x2="' + (x - 26) + '" y2="' + (y - 70) + '"/><line x1="' + (x - 21) + '" y1="' + (y - 15) + '" x2="' + (x - 21) + '" y2="' + (y - 70) + '"/><line x1="' + (x - 16) + '" y1="' + (y - 15) + '" x2="' + (x - 16) + '" y2="' + (y - 70) + '"/></g>' +
      '<rect x="' + (x - 3) + '" y="' + (y - 98) + '" width="6" height="96" fill="' + INK + '"/>' +
      '<rect x="' + (x - 10) + '" y="' + (y - 103) + '" width="20" height="5" rx="1" fill="' + INK + '"/>' +
      '<circle cx="' + x + '" cy="' + (y - 100) + '" r="3.5" fill="' + ACCENT + '"/>' +
      '<line x1="' + x + '" y1="' + (y - 82) + '" x2="' + (x - 30) + '" y2="' + (y - 44) + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<line x1="' + x + '" y1="' + (y - 20) + '" x2="' + (x - 30) + '" y2="' + (y - 20) + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<rect x="' + (x - 9) + '" y="' + (y - 16) + '" width="18" height="10" fill="' + INK + '"/>' +
      '<rect class="mouton" x="' + (x - 11) + '" y="' + (y - 36) + '" width="22" height="18" rx="1" fill="' + ACCENT + '"/>' +
      '</g>' +
      '<path class="tige" d="M' + x + ',' + y + '" fill="none" stroke="' + INK + '" stroke-width="' + (etroit ? 1.5 : 2.2) + '" stroke-linejoin="round"/>' +
      '<g class="manchons" fill="' + INK + '"></g>' +
      '<g class="ondes"><path d="M-7,1 A7,7 0 0 0 7,1"/><path d="M-13,2 A13,13 0 0 0 13,2"/><path d="M-19,3 A19,19 0 0 0 19,3"/></g>' +
      '<g class="pointe"><polygon class="pointe-forme" points="-5,-10 5,-10 0,0" fill="' + ACCENT + '"/></g>' +
      '<text class="prof-fil" text-anchor="end"></text>' +
      '</g>';
    // la foreuse sur chenilles : mât haut, tête de rotation, flexible d'injection, train de tiges au carottier
    var xf = xForet, yf = yForet0;
    o += '<g class="foreuse"><g transform="translate(' + xf + ',' + yf + ') scale(' + k + ') translate(' + (-xf) + ',' + (-yf) + ')">' +
      '<rect x="' + (xf - 16) + '" y="' + (yf - 15) + '" width="82" height="15" rx="7.5" fill="' + INK + '"/>' +
      '<rect x="' + (xf - 13) + '" y="' + (yf - 12) + '" width="76" height="9" rx="4.5" fill="#8d979c"/>' +
      '<g fill="' + INK + '"><circle cx="' + (xf - 6) + '" cy="' + (yf - 7.5) + '" r="3"/><circle cx="' + (xf + 10) + '" cy="' + (yf - 7.5) + '" r="3"/><circle cx="' + (xf + 26) + '" cy="' + (yf - 7.5) + '" r="3"/><circle cx="' + (xf + 42) + '" cy="' + (yf - 7.5) + '" r="3"/><circle cx="' + (xf + 58) + '" cy="' + (yf - 7.5) + '" r="3"/></g>' +
      '<rect x="' + (xf + 4) + '" y="' + (yf - 42) + '" width="64" height="27" rx="3" fill="' + INK + '"/>' +
      '<rect x="' + (xf + 38) + '" y="' + (yf - 58) + '" width="26" height="16" rx="3" fill="' + EAU + '"/>' +
      '<rect x="' + (xf + 47) + '" y="' + (yf - 62) + '" width="8" height="4" fill="' + INK + '"/>' +
      '<rect x="' + (xf + 10) + '" y="' + (yf - 52) + '" width="4" height="10" fill="' + INK + '"/>' +
      '<rect x="' + (xf + 8) + '" y="' + (yf - 38) + '" width="26" height="12" rx="2" fill="' + ACCENT + '"/>' +
      '<rect x="' + (xf - 3) + '" y="' + (yf - 124) + '" width="6" height="122" fill="' + INK + '"/>' +
      '<rect x="' + (xf - 10) + '" y="' + (yf - 129) + '" width="20" height="5" rx="1" fill="' + INK + '"/>' +
      '<circle cx="' + xf + '" cy="' + (yf - 126) + '" r="3.5" fill="' + ACCENT + '"/>' +
      '<line x1="' + xf + '" y1="' + (yf - 100) + '" x2="' + (xf + 30) + '" y2="' + (yf - 44) + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<line x1="' + xf + '" y1="' + (yf - 20) + '" x2="' + (xf + 30) + '" y2="' + (yf - 20) + '" stroke="' + INK + '" stroke-width="2.5"/>' +
      '<rect x="' + (xf - 8) + '" y="' + (yf - 10) + '" width="16" height="7" fill="' + INK + '"/>' +
      '<g class="tete"><rect x="' + (xf - 9) + '" y="' + (yf - 72) + '" width="18" height="16" rx="1" fill="' + ACCENT + '"/><rect x="' + (xf + 9) + '" y="' + (yf - 68) + '" width="10" height="8" fill="' + INK + '"/></g>' +
      '<path class="flexible" d="M' + (xf + 19) + ',' + (yf - 64) + ' C' + (xf + 44) + ',' + (yf - 64) + ' ' + (xf + 40) + ',' + (yf - 50) + ' ' + (xf + 51) + ',' + (yf - 58) + '" fill="none" stroke="' + EAU + '" stroke-width="2.5" stroke-dasharray="5 3"/>' +
      '</g>' +
      '<g class="eau-flaque"><ellipse cx="' + xf + '" cy="' + (yf + 1) + '" rx="26" ry="4" fill="' + EAU + '" fill-opacity="0.5"/><path d="M' + (xf + 22) + ',' + (yf + 2) + ' q14,1 30,7" fill="none" stroke="' + EAU + '" stroke-opacity="0.5" stroke-width="3" stroke-linecap="round"/></g>' +
      '<line class="eau-halo" x1="' + xf + '" y1="' + yf + '" x2="' + xf + '" y2="' + yf + '" stroke="' + EAU + '" stroke-opacity="0.22" stroke-width="' + (etroit ? 18 : 30) + '" stroke-linecap="round"/>' +
      '<line class="eau-remontee" x1="' + xf + '" y1="' + yf + '" x2="' + xf + '" y2="' + yf + '" stroke="' + EAU + '" stroke-opacity="0.55" stroke-width="' + (etroit ? 9 : 14) + '"/>' +
      '<line class="eau-reflets" x1="' + xf + '" y1="' + yf + '" x2="' + xf + '" y2="' + yf + '" stroke="#ffffff" stroke-opacity="0.55" stroke-width="' + (etroit ? 3 : 5) + '" stroke-dasharray="5 11"/>' +
      '<g class="fissures-f">' + fissurer(xf - (etroit ? 1.5 : 2.5), xf + (etroit ? 1.5 : 2.5), yRocherF, H - 20, 29) + '</g>' +
      '<line class="foret" x1="' + xf + '" y1="' + yf + '" x2="' + xf + '" y2="' + yf + '" stroke="' + INK + '" stroke-width="' + (etroit ? 2.5 : 4) + '" stroke-dasharray="7 5"/>' +
      '<g class="manchons-f" fill="' + INK + '"></g>' +
      '<g class="essais">' + essais + '</g>' +
      (etroit ? '' : '<text class="pressio cote-tn" x="' + (xf + 72) + '" y="' + (yf - 4) + '">TN ' + COTE_TN.toFixed(1).replace('.', ',') + ' m NGF</text>') +
      '<g class="carottier"><rect x="-5" y="-24" width="10" height="24" fill="' + INK + '"/><path d="M-5,0 l2,5 2,-5 2,5 2,-5 2,5 2,-5z" fill="' + ACCENT + '"/></g>' +
      '<g class="eau-jet">' +
      '<ellipse class="eau-bain" cx="0" cy="2" rx="' + (etroit ? 9 : 14) + '" ry="' + (etroit ? 5 : 8) + '" fill="' + EAU + '" fill-opacity="0.45"/>' +
      '<g fill="' + EAU + '"><circle class="goutte" r="2.6" style="--gx:-16px;--gy:10px"/><circle class="goutte" r="2.2" style="--gx:15px;--gy:12px;animation-delay:0.12s"/><circle class="goutte" r="2" style="--gx:-7px;--gy:18px;animation-delay:0.24s"/><circle class="goutte" r="2.4" style="--gx:9px;--gy:17px;animation-delay:0.36s"/><circle class="goutte" r="1.8" style="--gx:-19px;--gy:4px;animation-delay:0.48s"/><circle class="goutte" r="2" style="--gx:20px;--gy:5px;animation-delay:0.6s"/></g>' +
      '<g fill="#ffffff" fill-opacity="0.8"><circle class="bulle" r="1.6" style="--bx:-4px"/><circle class="bulle" r="1.2" style="--bx:3px;animation-delay:0.3s"/><circle class="bulle" r="1.9" style="--bx:-1px;animation-delay:0.6s"/><circle class="bulle" r="1.3" style="--bx:5px;animation-delay:0.9s"/></g>' +
      '</g>' +
      '<text class="prof-fil prof-foret" text-anchor="end"></text>' +
      '</g>';
    if (xCarotte !== null) {
      // la sondeuse de carottage, posée sur le terrain naturel juste au-dessus de la carotte, avec sa caisse à carottes
      var xc = xCarotte, yc = yEn(limites[0], xc);
      o += '<g class="sondeuse"><g transform="translate(' + xc + ',' + yc + ') scale(' + k + ') translate(' + (-xc) + ',' + (-yc) + ')">' +
        '<rect x="' + (xc - 16) + '" y="' + (yc - 15) + '" width="82" height="15" rx="7.5" fill="' + INK + '"/>' +
        '<rect x="' + (xc - 13) + '" y="' + (yc - 12) + '" width="76" height="9" rx="4.5" fill="#8d979c"/>' +
        '<g fill="' + INK + '"><circle cx="' + (xc - 6) + '" cy="' + (yc - 7.5) + '" r="3"/><circle cx="' + (xc + 10) + '" cy="' + (yc - 7.5) + '" r="3"/><circle cx="' + (xc + 26) + '" cy="' + (yc - 7.5) + '" r="3"/><circle cx="' + (xc + 42) + '" cy="' + (yc - 7.5) + '" r="3"/><circle cx="' + (xc + 58) + '" cy="' + (yc - 7.5) + '" r="3"/></g>' +
        '<rect x="' + (xc + 4) + '" y="' + (yc - 42) + '" width="64" height="27" rx="3" fill="' + INK + '"/>' +
        '<rect x="' + (xc + 44) + '" y="' + (yc - 54) + '" width="20" height="12" rx="2" fill="' + INK + '"/>' +
        '<circle cx="' + (xc + 54) + '" cy="' + (yc - 48) + '" r="4" fill="#8d979c"/>' +
        '<rect x="' + (xc + 8) + '" y="' + (yc - 38) + '" width="26" height="12" rx="2" fill="' + ACCENT + '"/>' +
        '<rect x="' + (xc - 3) + '" y="' + (yc - 112) + '" width="6" height="110" fill="' + INK + '"/>' +
        '<rect x="' + (xc - 10) + '" y="' + (yc - 117) + '" width="20" height="5" rx="1" fill="' + INK + '"/>' +
        '<circle cx="' + xc + '" cy="' + (yc - 114) + '" r="3.5" fill="' + ACCENT + '"/>' +
        '<line x1="' + (xc + 54) + '" y1="' + (yc - 52) + '" x2="' + (xc + 2) + '" y2="' + (yc - 114) + '" stroke="' + INK + '" stroke-width="1.2"/>' +
        '<line x1="' + xc + '" y1="' + (yc - 92) + '" x2="' + (xc + 30) + '" y2="' + (yc - 44) + '" stroke="' + INK + '" stroke-width="2.5"/>' +
        '<line x1="' + xc + '" y1="' + (yc - 20) + '" x2="' + (xc + 30) + '" y2="' + (yc - 20) + '" stroke="' + INK + '" stroke-width="2.5"/>' +
        '<rect x="' + (xc - 8) + '" y="' + (yc - 10) + '" width="16" height="7" fill="' + INK + '"/>' +
        '<g class="tete"><rect x="' + (xc - 9) + '" y="' + (yc - 64) + '" width="18" height="16" rx="1" fill="' + ACCENT + '"/><rect x="' + (xc + 9) + '" y="' + (yc - 60) + '" width="10" height="8" fill="' + INK + '"/></g>' +
        '<line class="foret-carotte" x1="' + xc + '" y1="' + (yc - 48) + '" x2="' + xc + '" y2="' + (yc + 6) + '" stroke="' + INK + '" stroke-width="4" stroke-dasharray="7 5"/>' +
        // caisse à carottes : les carottes s'y rangent au fur et à mesure
        '<rect x="' + (xc + 74) + '" y="' + (yc - 14) + '" width="44" height="14" fill="none" stroke="' + INK + '" stroke-width="1.5"/>' +
        (function () {
          var couleurs = ['#b9a98f', '#d8cfb6', '#e0d6ad', '#cfc5a6', '#b7bcb0', '#9eafb5'], p = '';
          for (var q = 0; q < 6; q++) {
            var row = Math.floor(q / 3), col = q % 3;
            p += '<rect class="piece" x="' + (xc + 77 + col * 13) + '" y="' + (yc - 11 + row * 5) + '" width="12" height="3.5" rx="1.75" fill="' + couleurs[q] + '" stroke="' + INK + '" stroke-width="0.8" opacity="0"/>';
          }
          return p;
        })() +
        '</g></g>';
    }
    o += '</svg>';
    outil.innerHTML = o;
    foret = outil.querySelector('.foret');
    carottier = outil.querySelector('.carottier');
    manchonsF = outil.querySelector('.manchons-f');
    filF = outil.querySelector('.prof-foret');
    essaisEl = Array.prototype.slice.call(outil.querySelectorAll('.essai'));
    fissuresF = Array.prototype.slice.call(outil.querySelectorAll('.fissures-f .fissure'));
    eauRemontee = outil.querySelector('.eau-remontee');
    eauReflets = outil.querySelector('.eau-reflets');
    eauHalo = outil.querySelector('.eau-halo');
    eauJet = outil.querySelector('.eau-jet');
    blocsEl = Array.prototype.slice.call(outil.querySelectorAll('.bloc-tige.pousse, .bloc-tige.casse'));
    tige = outil.querySelector('.tige');
    pointe = outil.querySelector('.pointe');
    onde = outil.querySelector('.ondes');
    fil = outil.querySelector('.prof-fil');
    manchons = outil.querySelector('.manchons');
    nbManchons = -1; nbManchonsF = -1;
    construireCarotte(H);
    legende(limites, W);
    maj();
  }

  // Légende de la coupe dans le pied de page : un figuré par couche, avec les profondeurs lues au milieu de la page.
  function legende(limites, W) {
    var el = document.querySelector('.legende-coupe');
    if (!el) { return; }
    var s = '';
    LOG.forEach(function (c, i) {
      var y1 = (yEn(limites[i], W / 2) - ySurface) / PX_M;
      var y2 = (i + 1 < limites.length) ? (yEn(limites[i + 1], W / 2) - ySurface) / PX_M : null;
      var f = function (v) { return Math.max(0, v).toFixed(1).replace('.', ','); };
      var prof = y2 === null ? 'au-delà de ' + f(y1) + ' m' : f(y1) + ' à ' + f(y2) + ' m';
      s += '<span><svg viewBox="0 0 34 18" aria-hidden="true"><rect width="34" height="18" fill="' + c.couleur + '"/><rect width="34" height="18" fill="url(#m-' + c.motif + ')"/><rect x="0.5" y="0.5" width="33" height="17" fill="none" stroke="' + INK + '" stroke-opacity="0.6"/></svg>' + c.nom + ' <span class="prof">' + prof + '</span></span>';
    });
    el.innerHTML = s;
    // et, sous les titres de section, la couche dans laquelle la section se trouve
    var cibles = { '#parcours': 0, '#ouvrages': 1, '#competences': 2, '#outils': 3 };
    Object.keys(cibles).forEach(function (sel) {
      var sec = document.querySelector(sel + ' .section-head .strate');
      if (!sec) { return; }
      var i = cibles[sel], c = LOG[i];
      var f = function (v) { return Math.max(0, v).toFixed(1).replace('.', ','); };
      var y1 = (yEn(limites[i], W / 2) - ySurface) / PX_M;
      var y2 = (i + 1 < limites.length) ? (yEn(limites[i + 1], W / 2) - ySurface) / PX_M : null;
      sec.textContent = c.nom + ' · ' + (y2 === null ? 'au-delà de ' + f(y1) + ' m' : f(y1) + ' à ' + f(y2) + ' m');
    });
  }


  // La carotte : une colonne continue, du terrain naturel au bas du CV, dans la colonne réservée des sections.
  function construireCarotte(H) {
    var main = document.querySelector('main.avec-carotte');
    var cell = document.querySelector('.log .fill');
    if (!main || !cell || !limitesCourantes) { return; }
    if (!carotte) {
      carotte = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      carotte.setAttribute('class', 'carotte');
      carotte.setAttribute('aria-hidden', 'true');
      main.insertBefore(carotte, main.firstChild);
    }
    var sy = window.scrollY || window.pageYOffset || 0;
    var rc = cell.getBoundingClientRect(), rm = main.getBoundingClientRect();
    var x = rc.left, w = rc.width;
    var yHaut = ySurface, yBas = rm.bottom + sy;
    var h = Math.max(0, yBas - yHaut);
    var rnd = alea(11);
    var marge = 70;   // place pour les étiquettes de profondeur, à gauche
    carotte.style.left = (x - marge) + 'px';
    carotte.style.top = (yHaut - (rm.top + sy)) + 'px';
    carotte.setAttribute('width', w + marge);
    carotte.setAttribute('height', h);
    carotte.setAttribute('viewBox', (-marge) + ' 0 ' + (w + marge) + ' ' + h);
    var r = w / 2.4;
    var s = motifs() + '<defs><clipPath id="clip-carotte"><rect x="0" y="0" width="' + w + '" height="' + h + '" rx="' + r + '"/></clipPath></defs>';
    s += '<defs><clipPath id="clip-faite"><rect class="clip-faite" x="-2" y="0" width="' + (w + 4) + '" height="0"/></clipPath></defs>';
    var corps = '';
    corps += '<g clip-path="url(#clip-carotte)">';
    var tops = limitesCourantes.map(function (l) { return yEn(l, x + w / 2) - yHaut; });
    tops.push(h);
    LOG.forEach(function (c, i) {
      var y1 = Math.max(0, tops[i]), y2 = Math.max(y1, tops[i + 1]);
      corps += '<rect x="0" y="' + y1 + '" width="' + w + '" height="' + (y2 - y1) + '" fill="' + c.couleur + '"/>';
      corps += '<rect x="0" y="' + y1 + '" width="' + w + '" height="' + (y2 - y1) + '" fill="url(#m-' + c.motif + ')"/>';
      if (i === 0) {
        // sous-couches de la couverture : un faciès par étape du parcours, calé sur les lignes du tableau
        var facies = [
          { couleur: '#b9a98f', motif: 'couverture' },   // terre végétale et colluvions
          { couleur: '#d8cfb6', motif: 'limon' },        // limons
          { couleur: '#e0d6ad', motif: 'sable' },        // sables fins
          { couleur: '#cfc5a6', motif: 'alluvions' },    // graves
          { couleur: '#b7bcb0', motif: 'argile' }        // argiles
        ];
        var lignes = [];
        document.querySelectorAll('.log .layer .desc').forEach(function (d) { lignes.push(d.getBoundingClientRect().top + sy - yHaut); });
        lignes.forEach(function (ya, k) {
          var yb = (k + 1 < lignes.length) ? lignes[k + 1] : y2;
          var f = facies[k % facies.length];
          corps += '<rect x="0" y="' + ya.toFixed(1) + '" width="' + w + '" height="' + (yb - ya).toFixed(1) + '" fill="' + f.couleur + '"/>';
          corps += '<rect x="0" y="' + ya.toFixed(1) + '" width="' + w + '" height="' + (yb - ya).toFixed(1) + '" fill="url(#m-' + f.motif + ')"/>';
          corps += '<line x1="0" y1="' + ya.toFixed(1) + '" x2="' + w + '" y2="' + ya.toFixed(1) + '" stroke="' + INK + '" stroke-opacity="0.7" stroke-width="1"/>';
        });
      }
      // fractures de la carotte : rapprochées dans les sols, espacées dans le rocher
      var roche = (i === LOG.length - 1);
      var yy = y1 + 20 + rnd() * 40;
      while (yy < y2 - 10) {
        var d = 'M0,' + yy.toFixed(1);
        for (var xx = w / 4; xx <= w; xx += w / 4) { d += ' L' + xx.toFixed(1) + ',' + (yy + (rnd() - 0.5) * (roche ? 2 : 5)).toFixed(1); }
        corps += '<path d="' + d + '" fill="none" stroke="' + INK + '" stroke-opacity="' + (roche ? 0.55 : 0.4) + '" stroke-width="1"/>';
        if (!roche && rnd() < 0.25) {   // petite perte de carotte
          corps += '<rect x="0" y="' + (yy + 1).toFixed(1) + '" width="' + w + '" height="' + (4 + rnd() * 5).toFixed(1) + '" fill="#edefea" fill-opacity="0.85"/>';
        }
        if (roche && rnd() < 0.3) {     // diaclase oblique
          corps += '<path d="M' + (rnd() * w * 0.4).toFixed(1) + ',' + (yy + 8).toFixed(1) + ' l' + (w * 0.5).toFixed(1) + ',' + (18 + rnd() * 30).toFixed(1) + '" fill="none" stroke="' + INK + '" stroke-opacity="0.45" stroke-width="1"/>';
        }
        yy += roche ? 90 + rnd() * 90 : 45 + rnd() * 70;
      }
      if (i > 0) { s += '<line x1="0" y1="' + y1 + '" x2="' + w + '" y2="' + y1 + '" stroke="' + INK + '" stroke-opacity="0.8" stroke-width="1.2"/>'; }
    });
    corps += '</g>';
    // le rocher se fissure autour du trou de carottage, au passage du carottier
    var fiss = fissurer(0, w, Math.max(0, tops[LOG.length - 1]), h, 17);
    // à venir : la carotte en fantôme ; faite : la carotte en vrai, révélée au fur et à mesure du carottage
    s += '<g opacity="0.16">' + corps + '</g>';
    s += '<g clip-path="url(#clip-faite)">' + corps + '<rect x="0.6" y="0.6" width="' + (w - 1.2) + '" height="' + (h - 1.2) + '" rx="' + r + '" fill="none" stroke="' + INK + '" stroke-width="1.2"/></g>';
    s += '<rect x="0.6" y="0.6" width="' + (w - 1.2) + '" height="' + (h - 1.2) + '" rx="' + r + '" fill="none" stroke="' + INK + '" stroke-opacity="0.35" stroke-width="1" stroke-dasharray="4 4"/>';
    s += '<g class="fissures">' + fiss + '</g>';
    // train de tiges et carottier, au front du carottage
    s += '<line class="tige-c" x1="' + (w / 2) + '" y1="0" x2="' + (w / 2) + '" y2="0" stroke="' + INK + '" stroke-opacity="0.75" stroke-width="2.5" stroke-dasharray="7 5"/>';
    s += '<g class="carottier-c"><rect x="' + (-w / 2 + 3) + '" y="-30" width="' + (w - 6) + '" height="30" rx="2" fill="' + INK + '" fill-opacity="0.9"/><path d="M' + (-w / 2 + 3) + ',0 l3,5 3,-5 3,5 3,-5 3,5 3,-5 3,5 3,-5 2,5 1,-5z" fill="' + ACCENT + '"/></g>';
    yCarotteHaut = yHaut; hCarotte = h;
    // profondeurs des limites, à gauche de la carotte
    LOG.forEach(function (c, i) {
      var yl = Math.max(0, tops[i]);
      var prof = (yl / PX_M).toFixed(1).replace('.', ',') + ' m';
      s += '<text x="-10" y="' + (yl + 4.5) + '" text-anchor="end">' + prof + '</text>';
      s += '<line x1="-6" y1="' + yl + '" x2="0" y2="' + yl + '" stroke="' + INK + '" stroke-opacity="0.6"/>';
    });
    carotte.innerHTML = s;
    carotteClip = carotte.querySelector('.clip-faite');
    tigeC = carotte.querySelector('.tige-c');
    carottierC = carotte.querySelector('.carottier-c');
    fissuresEl = Array.prototype.slice.call(carotte.querySelectorAll('.fissure'));
  }

  var nbManchons = -1, nbManchonsF = -1;
  function maj() {
    var y = window.scrollY || window.pageYOffset || 0;
    var vh = window.innerHeight;
    var docH = document.documentElement.scrollHeight, maxS = Math.max(1, docH - vh);
    // front d'avancement : au centre de l'écran, mais étiré pour atteindre le fond quand la page est tout en bas
    function front(yTop, yBottom) {
      var s0 = yTop - vh / 2;
      var f = (y - s0) / Math.max(1, maxS - s0);
      f = Math.max(0, Math.min(1, f));
      return yTop + f * (yBottom - yTop);
    }
    if (ticks) { ticks.style.transform = 'translate3d(0,' + (-(y % PX_M)) + 'px,0)'; }
    // la pointe suit le centre de l'écran, une fois la surface passée, jusqu'au refus dans le rocher
    var yPointe = front(yTige0, docH);
    var refus = yPointe >= yRefus;
    if (refus) { yPointe = yRefus; }
    fond.classList.toggle('refus', refus);
    var prof = (yPointe - yTige0) / PX_M;
    var xP = xA(yPointe);
    for (var bi = 0; bi < blocsEl.length; bi++) { blocsEl[bi].classList.toggle('atteint', yPointe > blocsDyn[bi].yHaut); }
    // tracé de la tige, avec ses déviations
    if (tige) {
      var d = 'M' + xTige + ',' + yTige0, yPrec = yTige0, xPrec = xTige;
      for (var i = 0; i < devs.length; i++) {
        var dv = devs[i];
        if (dv.yHaut >= yPointe) break;
        d += ' L' + xA(dv.yHaut) + ',' + dv.yHaut;
        var yb = Math.min(dv.yBas, yPointe);
        d += ' L' + xA(yb) + ',' + yb;
        xPrec = xA(dv.yHaut); yPrec = dv.yHaut;
      }
      d += ' L' + xP + ',' + yPointe;
      tige.setAttribute('d', d);
    }
    // orientation de la pointe selon le dernier tronçon
    var xAv = xA(yPointe - 12);
    var angle = Math.atan2(xP - xAv, 12) * 180 / Math.PI;
    var tr = 'translate(' + xP + ',' + yPointe + ') rotate(' + angle.toFixed(1) + ')';
    if (pointe) { pointe.setAttribute('transform', tr); }
    if (onde) { onde.setAttribute('transform', tr); }
    // manchons : une tige de 1 m, raccordée tous les mètres depuis la pointe
    if (manchons) {
      var n = Math.floor(prof);
      if (n !== nbManchons) {
        nbManchons = n;
        var m = '';
        for (var j = 1; j <= n; j++) { m += '<rect width="7" height="6" rx="1"/>'; }
        manchons.innerHTML = m;
      }
      var rects = manchons.children;
      for (var r = 0; r < rects.length; r++) {
        var ym = yPointe - (r + 1) * PX_M;
        rects[r].setAttribute('x', xA(ym) - 3.5);
        rects[r].setAttribute('y', ym - 3);
      }
    }
    var texte = prof.toFixed(1).replace('.', ',') + ' m';
    if (refus) { texte = 'refus à ' + texte; }
    if (label) { label.textContent = texte; }
    if (fil) {
      fil.textContent = prof > 0.05 ? texte : '';
      fil.setAttribute('x', xP - 6);
      fil.setAttribute('y', yPointe - 14);
      fil.setAttribute('transform', 'rotate(-90 ' + (xP - 6) + ' ' + (yPointe - 14) + ')');
    }
    // le carottage : la carotte se révèle jusqu'au front, au centre de l'écran
    if (carotteClip) {
      var yC = front(yCarotteHaut, yCarotteHaut + hCarotte) - yCarotteHaut;
      carotteClip.setAttribute('height', yC);
      if (tigeC) { tigeC.setAttribute('y2', Math.max(0, yC - 30)); }
      if (carottierC) { carottierC.setAttribute('transform', 'translate(' + (carotte.getAttribute('width') - 70) / 2 + ',' + yC + ')'); }
      for (var jf = 0; jf < fissuresEl.length; jf++) { fissuresEl[jf].classList.toggle('ouverte', yC >= +fissuresEl[jf].getAttribute('data-y') - 6); }
      var nP = Math.min(pieces.length, Math.floor(yC / PX_M / 4));
      for (var pi = 0; pi < pieces.length; pi++) { pieces[pi].setAttribute('opacity', pi < nP ? 1 : 0); }
    }
    // la foreuse : tout droit, à travers les blocs et dans le rocher
    var yF = front(yForet0, docH - 20);
    var profF = (yF - yForet0) / PX_M;
    var enRocher = yF >= yRocherF;
    if (enRocher) { eauFaite = true; }   // une fois le rocher foré à l'eau, la plateforme reste mouillée
    fond.classList.toggle('eau', enRocher);
    fond.classList.toggle('mouille', eauFaite);
    if (foret) { foret.setAttribute('y2', yF); }
    if (carottier) { carottier.setAttribute('transform', 'translate(' + xForet + ',' + yF + ')'); }
    if (eauRemontee) { eauRemontee.setAttribute('y2', yF); }
    if (eauReflets) { eauReflets.setAttribute('y2', yF); }
    if (eauHalo) { eauHalo.setAttribute('y1', Math.max(yRocherF, yForet0)); eauHalo.setAttribute('y2', Math.max(yRocherF, yF)); }
    if (eauJet) { eauJet.setAttribute('transform', 'translate(' + xForet + ',' + (yF + 4) + ')'); }
    for (var ie = 0; ie < essaisEl.length; ie++) { essaisEl[ie].classList.toggle('fait', yF >= +essaisEl[ie].getAttribute('data-y') + 12); }
    for (var jg = 0; jg < fissuresF.length; jg++) { fissuresF[jg].classList.toggle('ouverte', yF >= +fissuresF[jg].getAttribute('data-y') - 6); }
    if (manchonsF) {
      var nF = Math.floor(profF / 3);
      if (nF !== nbManchonsF) {
        nbManchonsF = nF;
        var mf = '';
        for (var q = 1; q <= nF; q++) { mf += '<rect width="9" height="7" rx="1"/>'; }
        manchonsF.innerHTML = mf;
      }
      var rf = manchonsF.children;
      for (var u = 0; u < rf.length; u++) { rf[u].setAttribute('x', xForet - 4.5); rf[u].setAttribute('y', yF - 24 - (u + 1) * 3 * PX_M); }
    }
    if (filF) {
      filF.textContent = profF > 0.05 ? (COTE_TN - profF).toFixed(1).replace('.', ',') + ' m NGF' + (enRocher ? ', à l\'eau' : '') : '';
      filF.setAttribute('x', xForet + 18);
      filF.setAttribute('y', yF - 30);
      filF.setAttribute('transform', 'rotate(-90 ' + (xForet + 18) + ' ' + (yF - 30) + ')');
    }
    attente = false;
  }

  function defilement() {
    if (!attente) { attente = true; window.requestAnimationFrame(maj); }
    if (!reduit) {
      fond.classList.add('bat');
      clearTimeout(minuteur);
      minuteur = setTimeout(function () { fond.classList.remove('bat'); }, 320);
    }
  }

  window.addEventListener('scroll', defilement, { passive: true });
  window.addEventListener('resize', construire);
  window.addEventListener('load', construire);
  construire();
})();
