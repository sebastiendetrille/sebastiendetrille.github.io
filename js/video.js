/* Vidéo de fond de l'accueil et de la page des outils, et son récit : le texte suit ce qui est affiché.
   Sans JavaScript, ou si l'appareil demande moins d'animations, le premier texte reste affiché sans mouvement. */
(function () {
  'use strict';
  var v = document.querySelector('.fond-video'), r = document.querySelector('.recit');
  if (!v || !r) { return; }
  var b = r.querySelector('.pause-video'), pas = r.querySelector('.recit-pas');
  var calme = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var eco = !!(navigator.connection && navigator.connection.saveData);
  var e = {};
  Array.prototype.forEach.call(r.querySelectorAll('[data-r]'), function (n) { e[n.getAttribute('data-r')] = n; });

  // début de chaque plan en secondes, couleur, titre, chiffre, légende du chiffre, explication (*mot* : mis en avant)
  var outils = r.getAttribute('data-recit') === 'outils', nom = outils ? 'Outil ' : 'Simulation ';
  var plans = outils ? [
    [0, '#8a5a00', 'Diachrone', 78, "ans d'images d'une même carrière", "Elle s'ouvre, s'arrête, puis disparaît sous les arbres. Depuis le sol, *plus rien ne la signale*.", '#diachrone'],
    [7, '#1f5f6e', 'API PPRN 74', 8, "m d'écart au plus pour être publiée", 'La carte de la commune arrive *sans coordonnées*. Elle glisse et tourne sur le *cadastre* jusqu’à se caler.', '#api-pprn'],
    [13.4, '#1b5f94', 'Le sous-sol de Genève', 38, 'sondages publics dans cet exemple', 'Les sondages donnent la *coupe*, puis le *bloc 3D*. L’outil chiffre aussi *l’erreur à attendre*.', '#modele-3d-geneve'],
    [20.6, '#8a5a00', 'Carnet de sondages', 5, 'types de sondage, même sans réseau', 'La coupe *se dessine pendant la saisie*, sur le terrain. Rien à recopier le soir.', '#carnet-sondages'],
    [27.2, '#3f6b2a', 'Lotimont', 268, 'logements sur cet exemple', 'Du *plan masse* à la vue 3D, puis l’intérieur *étage par étage*, jusqu’au sous-sol.', '#lotimont'],
    [34.8, '#7a4522', 'Simulateur de coulées', 15000, 'm³ de boue et de blocs', 'Coulée ou chute de blocs : on change *une hypothèse* et on regarde *ce qui bouge*. Scénarios d’essai, non calés.', '#simulateur-coulees']
  ] : [
    [0, '#a3341a', 'Chute de blocs', 19950, 'blocs calculés, une partie dessinée', "Chaque trait est la *trajectoire* d'un bloc. Plus la couleur est sombre, plus il a d'*énergie*."],
    [6.6, '#a3341a', 'Le versant en coupe', 14, 'tonnes pour chaque bloc', 'La loupe suit un bloc et donne sa *vitesse*, son énergie et la *hauteur* de ses sauts.'],
    [12.5, '#7a4522', 'Lave torrentielle', 15000, 'm³ de boue et de blocs', "La coulée descend le ravin. Le calcul suit son *épaisseur* et sa *vitesse* jusqu'à l'arrêt."],
    [18.9, '#7a4522', 'Glissement de terrain', 500000, 'm³ de roche en mouvement', "Un pan de versant se détache, puis s'étale à son pied. On cherche *jusqu'où il va*."],
    [25.3, '#8a5a00', 'Carte des aléas', 3, 'phénomènes superposés', 'Blocs, glissements, torrents : les couches se posent une à une. Plus la teinte est foncée, plus l’*aléa est fort*.'],
    [32.2, '#a02c3a', 'Zonage de type PPRN', 1243, 'zones tracées par le calcul', 'En *rouge*, les secteurs les plus exposés. Simulation, *sans valeur réglementaire*.']
  ];
  var vignettes = Array.prototype.slice.call(document.querySelectorAll('.hero-outils .sommaire a'));
  var actuel = -1, compte = 0, barres = [];

  function nombre(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'); }

  function mots(cible, texte, cache) {
    cible.textContent = '';
    var fort = false;
    texte.split(' ').forEach(function (m, i) {
      if (i) { cible.appendChild(document.createTextNode(' ')); }
      var boite = document.createElement('span'), dedans = boite;
      boite.className = 'mot';
      boite.style.setProperty('--i', i);
      if (cache) { dedans = document.createElement('span'); boite.appendChild(dedans); }
      m.split('*').forEach(function (bout, k) {
        if (k) { fort = !fort; }
        if (!bout) { return; }
        var s = document.createElement('span');
        if (fort) { s.className = 'cle'; }
        s.textContent = bout;
        dedans.appendChild(s);
      });
      cible.appendChild(boite);
    });
  }

  function compter(fin) {
    cancelAnimationFrame(compte);
    if (calme) { e.val.textContent = nombre(fin); return; }
    var debut = performance.now();
    (function tic(t) {
      var q = Math.min(Math.max((t - debut) / 1100, 0), 1);
      e.val.textContent = nombre(Math.round(fin * (1 - Math.pow(1 - q, 3))));
      if (q < 1) { compte = requestAnimationFrame(tic); }
    }(debut));
  }

  function montrer(k) {
    if (k === actuel) { return; }
    actuel = k;
    var p = plans[k];
    r.style.setProperty('--ton', p[1]);
    e.num.textContent = nom + (k + 1) + ' sur ' + plans.length;
    mots(e.titre, p[2], true);
    compter(p[3]);
    e.unite.className = '';
    void e.unite.offsetWidth;
    e.unite.className = 'entre';
    e.unite.textContent = p[4];
    mots(e.texte, p[5], false);
    if (e.lien && p[6]) { e.lien.href = p[6]; }
    vignettes.forEach(function (a) { a.classList.toggle('en-cours', a.getAttribute('href') === p[6]); });
    barres.forEach(function (x, i) {
      if (i === k) { x.b.setAttribute('aria-current', 'true'); } else { x.b.removeAttribute('aria-current'); }
    });
  }

  function suivre() {
    var t = v.currentTime, k = 0;
    plans.forEach(function (p, i) { if (t >= p[0]) { k = i; } });
    montrer(k);
    barres.forEach(function (x, i) {
      var a = plans[i][0], z = i + 1 < plans.length ? plans[i + 1][0] : (v.duration || 38.4);
      x.i.style.transform = 'scaleX(' + Math.min(Math.max((t - a) / (z - a), 0), 1) + ')';
    });
  }

  function boucle() { suivre(); if (!v.paused) { requestAnimationFrame(boucle); } }
  function texte() { b.textContent = v.paused ? 'Lecture' : 'Pause'; }
  function jouer() { var p = v.play(); if (p && p.catch) { p.catch(texte); } }

  plans.forEach(function (p) {
    var x = document.createElement('button'), i = document.createElement('i');
    x.type = 'button';
    x.title = p[2];
    x.setAttribute('aria-label', 'Voir : ' + p[2]);
    x.appendChild(i);
    x.addEventListener('click', function () { v.currentTime = p[0] + (p[0] ? 0.4 : 0.05); suivre(); });
    pas.appendChild(x);
    barres.push({ b: x, i: i });
  });
  b.hidden = false;
  if (calme || eco) { v.autoplay = false; v.pause(); }
  v.addEventListener('play', function () { texte(); boucle(); });
  v.addEventListener('pause', texte);
  v.addEventListener('seeked', suivre);
  b.addEventListener('click', function () { if (v.paused) { jouer(); } else { v.pause(); } });
  texte();
  suivre();
  if (!v.paused) { boucle(); }
}());
