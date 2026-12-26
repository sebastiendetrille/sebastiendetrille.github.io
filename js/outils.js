/* La page des outils, animée comme l'accueil :
   - chaque schéma se construit étape par étape, avec une phrase par étape, puis des points circulent le long des flèches ;
   - les textes et les captures apparaissent au fil du défilement ;
   - les vidéos du simulateur se lancent quand elles sont à l'écran.
   Tout reste dans la page : sans JavaScript, à l'impression ou si l'appareil demande moins d'animations, rien n'est caché. */
(function () {
  'use strict';
  var calme = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var eco = !!(navigator.connection && navigator.connection.saveData);
  var observable = 'IntersectionObserver' in window;
  if (calme || !observable) { return; }
  var NS = 'http://www.w3.org/2000/svg';
  function tous(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* ---------- 1. les schémas ----------
     Pour chacun : les phrases, et la fonction qui donne l'étape d'un élément d'après son centre (x, y), dans le repère du dessin. */
  var SCHEMAS = {
    'sch-intro': {
      dit: ["Les données d'un terrain sont publiques, mais dispersées : IGN, BRGM, cadastre, sites des communes.",
        'Mes outils les rassemblent, les calent et les mettent en forme.',
        "Elles arrivent prêtes pour l'étude : cartes, coupes, modèle 3D, rapport.",
        "À la main, l'essentiel du temps part à chercher et à mettre en forme.",
        "Avec les outils, ce temps passe à l'analyse et au conseil. Proportions indicatives."],
      etape: function (x, y) { return y < 120 ? (x < 281 ? 0 : x < 641 ? 1 : 2) : (y < 212 || y > 270 ? 3 : 4); }
    },
    'sch-flux': {
      dit: ['Six sources publiques, interrogées en direct depuis le navigateur.',
        "Les cartes des communes passent d'abord par l'API PPRN, qui les a calées à l'avance.",
        'Diachrone les assemble, les cale, analyse et dessine, dans le navigateur.',
        'Il en sort les pièces du dossier, prêtes à coller dans le rapport.'],
      etape: function (x, y, n) { return x > 660 ? 3 : (y > 490 || (n === 'path' && x < 370) || (n === 'line' && y > 474)) ? 1 : x > 320 ? 2 : 0; }
    },
    'sch-etapes': {
      dit: ["On clique sur la parcelle : commune, altitude et pente s'affichent.",
        'Le contexte se charge : géologie, argiles, aléas, études voisines.',
        'On remonte le temps, millésime par millésime.',
        'On cale le projet sur le terrain : coupes de terrassement et modèle 3D.',
        'On termine par le rapport Word et la fiche de terrain.'],
      etape: function (x, y, n) { return n === 'line' ? 0 : Math.min(Math.floor(x / 200), 4); }
    },
    'sch-change': {
      dit: ['Sans outil dédié, chaque donnée se cherche, se cale et se recopie à la main.',
        "Avec Diachrone, tout arrive au droit de la parcelle, avec l'écart de calage affiché."],
      etape: function (x) { return x < 482 ? 0 : 1; }
    },
    'sch-calage': {
      dit: ['La carte de la commune est un PDF : une image, sans coordonnées. On y lit son échelle.',
        "Le cadastre glisse, tourne et change d'échelle jusqu'à retrouver ses propres contours dans l'image.",
        "Des points communs affinent le calage et mesurent l'écart. Au-delà de 8 m, la carte n'est pas publiée.",
        'La carte est servie au droit de la parcelle, en une requête.'],
      etape: function (x, y, n, e) {
        if (e.hasAttribute('data-site')) { return 3; }
        if (x < 575) { return y < 212 ? 0 : y < 372 ? 1 : y < 532 ? 2 : 3; }
        return y < 236 ? 0 : y < 432 ? 1 : 2;
      }
    },
    'sch-regions': {
      dit: ['Les données de départ sont les mêmes dans tous les départements.',
        "La chaîne de calage ne dépend d'aucune région.",
        "Elle s'étend donc de proche en proche : Haute-Savoie, Savoie, Pays de Gex, puis ailleurs."],
      etape: function (x, y, n) { return x < 301 ? 0 : x < 612 ? (n === 'path' && x > 600 ? 2 : 1) : 2; }
    }
  };

  function bouton(classe, texte) { var b = document.createElement('button'); b.type = 'button'; b.className = classe; if (texte) { b.textContent = texte; } return b; }

  tous('.explic > svg').forEach(function (svg) {
    var cle = svg.getAttribute('aria-labelledby'), S = SCHEMAS[cle];
    if (S) { schema(svg, S, cle); }
  });

  function schema(svg, S, cle) {
    var fig = svg.parentNode, fin = S.dit.length - 1;
    var boite = svg.getBoundingClientRect(), k0 = svg.viewBox.baseVal.width / boite.width;

    // la carte calée du schéma de calage : on détache les points de contrôle et « le site » pour les poser après
    if (cle === 'sch-calage') {
      var calee = tous('g[clip-path="url(#clip-calee)"]', svg)[0];
      if (calee) {
        tous('circle', calee).forEach(function (c, i) { c.classList.add('sch-point'); c.style.setProperty('--d', (0.5 + i * 0.09) + 's'); });
        var site = calee.querySelector('polygon[stroke-dasharray]');
        for (var s = site; s; s = s.nextElementSibling) { s.setAttribute('data-site', ''); }
      }
      var cherche = tous('g[clip-path="url(#clip-recherche)"] > g[transform]', svg)[0];
      if (cherche) {   // un groupe de plus, pour bouger sans toucher à la position d'origine
        var enveloppe = document.createElementNS(NS, 'g');
        enveloppe.setAttribute('class', 'sch-glisse');
        cherche.parentNode.insertBefore(enveloppe, cherche);
        enveloppe.appendChild(cherche);
      }
    }

    var elements = tous('*', svg).filter(function (e) {
      return (e.parentNode === svg && !/^(title|defs)$/.test(e.tagName) && !e.classList.contains('t-head')) || e.hasAttribute('data-site');
    }).map(function (e) {
      var r = e.getBoundingClientRect(), n = e.tagName;
      var x = (r.left + r.width / 2 - boite.left) * k0, y = (r.top + r.height / 2 - boite.top) * k0, w = r.width * k0, h = r.height * k0;
      var type = 'parait';
      if ((n === 'line' || n === 'path') && !e.getAttribute('stroke-dasharray')) { type = 'trace'; e.setAttribute('pathLength', '1'); }
      else if (n === 'rect' && Math.abs(parseFloat(e.getAttribute('height')) - 30) < 0.1) { type = 'barre'; }
      else if (n === 'rect') { type = 'pose'; }
      else if (n === 'circle') { type = 'rond'; }
      return { e: e, x: x, y: y, w: w, h: h, type: type, etape: Math.min(S.etape(x, y, n, e), fin) };
    });
    // dans une étape : de gauche à droite puis de haut en bas, dans l'ordre du dessin pour ce qui va ensemble
    S.dit.forEach(function (t, k) {
      var lot = elements.filter(function (o) { return o.etape === k; }), pas = Math.min(0.09, 1.5 / Math.max(lot.length, 1));
      lot.forEach(function (o, i) { o.e.style.setProperty('--d', (i * pas).toFixed(2) + 's'); });
    });

    // la barre de commande, la même que sous les coupes de l'accueil
    var bas = document.createElement('div');
    bas.className = 'coupe-bas sch-bas';
    bas.innerHTML = '<div class="coupe-pas"></div><p class="coupe-texte"></p><p class="coupe-pied"></p>';
    svg.insertAdjacentElement('afterend', bas);
    var pas = bas.querySelector('.coupe-pas'), texte = bas.querySelector('.coupe-texte');
    var cmd = bouton('pause-video', 'Pause'), rang = document.createElement('span');
    bas.querySelector('.coupe-pied').appendChild(cmd);
    bas.querySelector('.coupe-pied').appendChild(rang);
    var jalons = S.dit.map(function (d, i) {
      var b = bouton(''); b.setAttribute('aria-label', 'Étape ' + (i + 1) + ' : ' + d);
      b.addEventListener('click', function () { joue = false; voir(i); });
      pas.appendChild(b); return b;
    });
    var flux = [], k = -1, joue = true, visible = false, minuterie = 0, suite = 0;

    function voir(n) {
      k = n;
      elements.forEach(function (o) {
        var c = o.e.classList;
        c.remove('sch-attend', 'sch-neuf', 'sch-parait', 'sch-trace', 'sch-pose', 'sch-rond', 'sch-barre');
        if (o.etape > k) { c.add('sch-attend'); }
        else if (o.etape === k) { void o.e.getBoundingClientRect(); c.add('sch-neuf', 'sch-' + o.type); }
      });
      svg.classList.toggle('sch-cherche', cle === 'sch-calage' && k === 1);
      svg.classList.toggle('sch-controle', cle === 'sch-calage' && k === 2);
      texte.textContent = '';
      S.dit[k].split(' ').forEach(function (m, i) {
        if (i) { texte.appendChild(document.createTextNode(' ')); }
        var x = document.createElement('span'); x.className = 'mot'; x.style.setProperty('--i', i); x.textContent = m; texte.appendChild(x);
      });
      jalons.forEach(function (b, i) { b.className = i < k ? 'fait' : i === k ? 'ici' : ''; });
      rang.textContent = 'Étape ' + (k + 1) + ' sur ' + S.dit.length;
      circuler(k === fin);
      // sur téléphone, le schéma est plus large que l'écran : il se cale sur ce qui apparaît
      if (fig.scrollWidth > fig.clientWidth + 4) {
        var lot = elements.filter(function (o) { return o.etape === k && o.w < 500; });
        if (lot.length) {
          var ech = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
          var g = Math.min.apply(null, lot.map(function (o) { return o.x - o.w / 2; })) * ech;
          var dr = Math.max.apply(null, lot.map(function (o) { return o.x + o.w / 2; })) * ech;
          fig.scrollTo({ left: Math.max(0, g - 12), behavior: 'smooth' });
          clearTimeout(suite);
          if (joue && dr - g > fig.clientWidth) { suite = setTimeout(function () { fig.scrollTo({ left: dr - fig.clientWidth + 12, behavior: 'smooth' }); }, 2300); }
        }
      }
      relancer();
    }

    // des points circulent le long des flèches une fois le schéma complet
    function circuler(oui) {
      if (oui && !flux.length) {
        elements.filter(function (o) { return o.type === 'trace' && o.e.getAttribute('marker-end'); }).forEach(function (o, i) {
          var e = o.e, d = e.tagName === 'path' ? e.getAttribute('d') : 'M' + e.getAttribute('x1') + ',' + e.getAttribute('y1') + ' L' + e.getAttribute('x2') + ',' + e.getAttribute('y2');
          var long = e.getTotalLength ? e.getTotalLength() : 60, c = document.createElementNS(NS, 'circle'), a = document.createElementNS(NS, 'animateMotion');
          c.setAttribute('r', '4.5'); c.setAttribute('class', 'sch-flux');
          a.setAttribute('path', d); a.setAttribute('dur', Math.max(1.6, long / 150).toFixed(2) + 's');
          a.setAttribute('begin', (-(i * 0.37) % 1.6).toFixed(2) + 's'); a.setAttribute('repeatCount', 'indefinite');
          c.appendChild(a); e.insertAdjacentElement('afterend', c); flux.push(c);
        });
      }
      flux.forEach(function (c) { c.classList.toggle('la', !!oui); });
    }

    function relancer() {
      clearTimeout(minuterie);
      cmd.textContent = k === fin ? 'Revoir' : joue ? 'Pause' : 'Lecture';
      if (joue && visible && k < fin) { minuterie = setTimeout(function () { voir(k + 1); }, 1700 + S.dit[k].length * 34 + (cle === 'sch-calage' ? 1200 : 0)); }
    }
    cmd.addEventListener('click', function () {
      if (k === fin) { joue = true; voir(0); } else if (joue) { joue = false; relancer(); } else { joue = true; voir(k + 1); }
    });

    elements.forEach(function (o) { o.e.classList.add('sch-attend'); });
    texte.textContent = S.dit[0];
    rang.textContent = 'Étape 1 sur ' + S.dit.length;
    new IntersectionObserver(function (e) {
      visible = e[e.length - 1].isIntersecting;
      if (visible && svg.unpauseAnimations) { svg.unpauseAnimations(); } else if (svg.pauseAnimations) { svg.pauseAnimations(); }
      if (visible && k < 0) { voir(0); } else if (k >= 0) { relancer(); }
    }, { rootMargin: '0px 0px -22% 0px', threshold: 0.12 }).observe(svg);
    window.addEventListener('beforeprint', function () { joue = false; voir(fin); });
  }

  /* ---------- 2. les textes et les captures, au défilement ---------- */
  var vu = new IntersectionObserver(function (es) {
    var rang = 0;
    es.forEach(function (e) {
      if (!e.isIntersecting) { return; }
      e.target.style.setProperty('--i', Math.min(rang++, 6));
      e.target.classList.add('vu');
      vu.unobserve(e.target);
    });
  }, { rootMargin: '0px 0px -9% 0px' });
  var cibles = tous('.project h2, .project .status, .project .spec, .project .wrap > div:last-child > p, .project .wrap > div:last-child li, .project h3, .etape h4, .etape > p, .explic.intro figcaption');
  cibles.forEach(function (c) { c.classList.add('glisse'); });
  var images = tous('.project .capture, .project .vue');
  images.forEach(function (c) { c.classList.add('devoile'); });
  cibles.concat(images).forEach(function (c) { vu.observe(c); });
  window.addEventListener('beforeprint', function () { cibles.concat(images).forEach(function (c) { c.classList.add('vu'); }); });

  /* ---------- 3. les vidéos du simulateur ---------- */
  if (!eco) {
    var film = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        var v = e.target;
        if (e.isIntersecting) {
          if (v.arret) { return; }
          v.auto = true;
          var p = v.play(); if (p && p.catch) { p.catch(function () { v.auto = false; }); }
        } else if (!v.paused) { v.auto = true; v.pause(); }
      });
    }, { threshold: 0.5 });
    tous('.project video').forEach(function (v) {
      v.addEventListener('pause', function () { if (!v.auto) { v.arret = true; } v.auto = false; });   // mise en pause à la main : on la respecte
      v.addEventListener('play', function () { v.auto = false; v.arret = false; });
      film.observe(v);
    });
  }
}());
