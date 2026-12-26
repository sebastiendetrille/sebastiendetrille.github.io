/* Le CV animé :
   - « Ouvrages dimensionnés » : une coupe de principe se construit phase par phase, pour chaque ouvrage du tableau ;
   - un clic sur un logiciel montre les ouvrages où il a servi ;
   - le parcours et les compétences apparaissent au fil du défilement.
   Tout le texte reste dans la page : sans JavaScript, à l'impression ou si l'appareil demande moins d'animations, il s'affiche normalement. */
(function () {
  'use strict';
  var calme = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var observable = 'IntersectionObserver' in window;

  /* ---------- 1. les coupes ---------- */
  // tr : trait qui se dessine ; ap : apparition ; de : descend depuis le haut ; mo : monte depuis le bas ; --d : retard en secondes
  function P(d, c, r, s) { return '<path class="' + c + '" d="' + d + '"' + (c.indexOf('tr') >= 0 ? ' pathLength="1"' : '') + ' style="--d:' + (r || 0) + 's;' + (s || '') + '"/>'; }
  function R(x, y, w, h, c, r) { return P('M' + x + ' ' + y + 'h' + w + 'v' + h + 'h' + (-w) + 'z', c, r); }
  function F(x1, y1, x2, y2, r, c) {   // flèche
    var a = Math.atan2(y2 - y1, x2 - x1), k = 9, q = 0.45;
    return P('M' + x1 + ' ' + y1 + 'L' + x2 + ' ' + y2, 'tr fl ' + (c || ''), r) +
      P('M' + (x2 - k * Math.cos(a - q)).toFixed(1) + ' ' + (y2 - k * Math.sin(a - q)).toFixed(1) + 'L' + x2 + ' ' + y2 + 'L' + (x2 - k * Math.cos(a + q)).toFixed(1) + ' ' + (y2 - k * Math.sin(a + q)).toFixed(1), 'ap fl ' + (c || ''), (r || 0) + 0.35);
  }
  function T(x, y, t, r, c, a) { return '<text class="ap ' + (c || '') + '" x="' + x + '" y="' + y + '" text-anchor="' + (a || 'start') + '" style="--d:' + (r || 0) + 's">' + t + '</text>'; }
  function sol(y1, y2, a, b, c) {      // trois couches, terrain naturel à 110
    return R(0, 110, 720, y1 - 110, 's1 de', 0) + R(0, y1, 720, y2 - y1, 's2 de', 0.2) + R(0, y2, 720, 360 - y2, 's3 de', 0.4) +
      P('M0 110H720', 'tr tn', 0.1) + P('M0 ' + y1 + 'C180 ' + (y1 - 8) + ' 420 ' + (y1 + 8) + ' 720 ' + y1, 'tr li', 0.4) + P('M0 ' + y2 + 'C200 ' + (y2 + 9) + ' 460 ' + (y2 - 8) + ' 720 ' + y2, 'tr li', 0.6) +
      T(14, 131, a, 0.5) + T(14, y1 + 24, b, 0.7) + T(14, y2 + 26, c, 0.9);
  }
  function clou(y, r) { return P('M362 ' + y + 'l196 34', 'tr clou', r) + R(354, y - 7, 8, 14, 'ap acier', r + 0.5); }
  function passe(y, h, r) { return R(0, y - 2, 362, h + 2, 'vide de', r) + P('M0 ' + (y + h) + 'H362', 'tr tn', r + 0.3); }

  var SCENES = [
    [
      ['On reconnaît le sol, pour trouver la couche qui peut porter le bâtiment.',
        sol(150, 255, 'Terre végétale', 'Graves compactes', 'Moraine') + P('M640 60V300', 'tr sonde', 0.5) + T(630, 76, 'Sondage', 0.8, '', 'end')],
      ["On terrasse jusqu'au niveau d'assise, dans le bon sol et à l'abri du gel.",
        R(165, 108, 90, 74, 'vide de', 0) + R(425, 108, 90, 74, 'vide de', 0.25) + P('M165 110V182H255V110', 'tr tn', 0.3) + P('M425 110V182H515V110', 'tr tn', 0.5)],
      ['On coule les semelles, puis les murs montent.',
        R(172, 160, 76, 22, 'beton ap', 0) + R(432, 160, 76, 22, 'beton ap', 0.15) + R(201, 98, 18, 62, 'beton mo', 0.4) + R(461, 98, 18, 62, 'beton mo', 0.55)],
      ['Le poids descend et se diffuse sous la semelle : la contrainte doit rester sous la portance du sol.',
        P('M186 98V48L340 14L494 48V98Z', 'bati ap', 0) + P('M186 98V48L340 14L494 48V98Z', 'tr tn', 0.1) + F(210, 56, 210, 92, 0.5, 'ch') + F(470, 56, 470, 92, 0.6, 'ch') +
        [[46, 40], [70, 72], [96, 106]].map(function (b, i) { return [210, 470].map(function (x) { return P('M' + (x - 38) + ' 184C' + (x - b[0]) + ' ' + (184 + b[1]) + ' ' + (x + b[0]) + ' ' + (184 + b[1]) + ' ' + (x + 38) + ' 184', 'tr bulbe', 0.8 + i * 0.25); }).join(''); }).join('')]
    ],
    [
      ["En surface, le sol est trop déformable pour porter l'ouvrage.", sol(165, 255, 'Remblais', 'Limons mous', 'Graves denses : le bon sol')],
      ['On fore des micropieux jusqu\'au bon sol.',
        [300, 336, 372, 408, 444].map(function (x, i) { var p = (i - 2) * 9; return P('M' + x + ' 140L' + (x + p) + ' 326', 'tr gaine', i * 0.18) + P('M' + x + ' 140L' + (x + p) + ' 326', 'tr pieu', 0.35 + i * 0.18); }).join('')],
      ['Une semelle les relie : ils travaillent en groupe.', R(276, 122, 192, 30, 'beton ap', 0) + R(350, 62, 44, 60, 'beton mo', 0.35)],
      ["L'ouvrage s'appuie dessus et la charge passe au sol par frottement, le long des micropieux.",
        R(330, 40, 390, 20, 'beton ap', 0) + P('M330 40H720', 'tr tn', 0.1) + F(372, 4, 372, 36, 0.4, 'ch') +
        [[262, 290], [276, 318], [490, 290], [478, 318]].map(function (f, i) { return F(f[0], f[1], f[0], f[1] - 26, 0.8 + i * 0.12); }).join('')]
    ],
    [
      ['On ouvre la fouille à l\'emplacement du mur.', sol(170, 270, 'Couverture', 'Éboulis', 'Substratum') +
        P('M0 107H502L418 236H0Z', 'vide de', 0.9) + P('M500 110L418 236H0', 'tr tn', 1.2)],
      ['On coule le mur en T : le poids des terres sur le talon aide à le tenir.',
        R(238, 214, 170, 24, 'beton ap', 0) + P('M276 214L284 96H304V214Z', 'beton mo', 0.4)],
      ['On pose le drain, puis on remblaie derrière.',
        P('M304 110H500L418 236H408V214H304Z', 'remblai mo', 0) + P('M311 116V204', 'tr drain', 0.5) + P('M311 208a6 6 0 1 0 .1 0', 'ap drain', 0.9) + T(322, 132, 'Drain', 1, 'bleu')],
      ["On vérifie le glissement, le renversement, la portance et la stabilité d'ensemble, avec les surcharges voisines.",
        [350, 385, 420, 455].map(function (x, i) { return F(x, 74, x, 104, i * 0.08, 'ch'); }).join('') + T(350, 62, 'Surcharge', 0.2) +
        F(352, 142, 312, 142, 0.5) + F(376, 170, 312, 170, 0.6) + F(400, 198, 312, 198, 0.7) + P('M196 236C260 330 470 320 548 110', 'tr rupture', 1)]
    ],
    [
      ['On terrasse une première passe, de faible hauteur, pour que le sol tienne le temps des travaux.',
        sol(165, 265, 'Couverture', 'Moraine', 'Rocher altéré') + passe(110, 62, 0.9)],
      ['On scelle une ligne de clous dans le terrain, puis on projette le béton.', clou(136, 0) + R(362, 110, 9, 62, 'beton de', 0.6)],
      ['On recommence en descendant, passe après passe.',
        passe(172, 60, 0) + clou(200, 0.5) + R(362, 172, 9, 60, 'beton de', 0.9) + passe(232, 58, 1.3) + clou(260, 1.7) + R(362, 232, 9, 58, 'beton de', 2)],
      ["Les clous cousent la zone qui pourrait glisser au terrain stable. On vérifie chaque phase, pas seulement l'état final.",
        P('M362 290C410 268 470 200 490 110', 'tr rupture', 0) + T(504, 134, 'Zone stable', 0.7, 'zs') + T(384, 134, 'Zone active', 0.5, 'za')]
    ],
    [
      ['Les profilés métalliques sont mis en place avant de creuser.',
        sol(170, 270, 'Remblais', 'Limons et graves', 'Moraine') + R(364, 100, 14, 232, 'acier de', 0.9)],
      ['On terrasse par passes et on pose le blindage entre les profilés.',
        [110, 154, 198].map(function (y, i) { return passe(y, 44, i * 0.55) + R(378, y + 2, 8, 40, 'bois ap', 0.35 + i * 0.55); }).join('')],
      ["De l'eau arrive derrière la paroi : on recoupe les sources et on met en place un drainage efficace.",
        P('M720 176C600 180 500 186 394 206', 'tr eau', 0) + P('M720 204C620 208 520 210 394 222', 'tr eau', 0.2) + P('M391 116V236', 'tr drain', 0.6) + P('M391 232L340 240', 'tr drain', 1) + T(560, 166, "Venues d'eau", 0.4, 'bleu')],
      ['La poussée des terres est reprise par la partie enterrée. On contrôle les efforts et les déplacements.',
        F(446, 146, 396, 146, 0) + F(462, 184, 396, 184, 0.1) + F(478, 222, 396, 222, 0.2) + F(300, 276, 358, 276, 0.6, 'ch') + F(314, 304, 358, 304, 0.7, 'ch') + P('M346 100C350 180 362 250 371 332', 'tr rupture', 1)]
    ]
  ];

  var table = document.querySelector('#ouvrages .table');
  var lignes = table ? Array.prototype.slice.call(table.tBodies[0].rows) : [];
  if (table && lignes.length === SCENES.length) { coupes(); }
  if (table) { logiciels(); }

  function bouton(classe, texte) { var b = document.createElement('button'); b.type = 'button'; b.className = classe; if (texte) { b.textContent = texte; } return b; }

  function coupes() {
    var bloc = document.createElement('div');
    bloc.className = 'coupe';
    bloc.setAttribute('role', 'group');
    bloc.setAttribute('aria-label', 'Coupes animées des ouvrages');
    bloc.innerHTML = '<div class="coupe-choix"></div><svg viewBox="0 0 720 360" role="img"></svg><div class="coupe-bas"><div class="coupe-pas"></div><p class="coupe-texte"></p><p class="coupe-pied"></p></div>';
    table.parentNode.insertBefore(bloc, table);
    var choix = bloc.querySelector('.coupe-choix'), svg = bloc.querySelector('svg'), pas = bloc.querySelector('.coupe-pas');
    var texte = bloc.querySelector('.coupe-texte'), pied = bloc.querySelector('.coupe-pied');
    var cmd = bouton('pause-video', 'Pause'), note = document.createElement('span');
    note.textContent = 'Schémas de principe';
    pied.appendChild(cmd); pied.appendChild(note);

    var noms = lignes.map(function (l) { return l.cells[0].textContent.trim(); });
    var o = 0, k = 0, joue = !calme, visible = !observable, enchaine = true, minuterie = 0;
    var onglets = noms.map(function (n, i) { var b = bouton('', n); b.addEventListener('click', function () { enchaine = false; joue = !calme; voir(i, calme ? SCENES[i].length - 1 : 0); }); choix.appendChild(b); return b; });

    function voir(no, nk) {
      o = no; k = nk;
      var s = SCENES[o];
      svg.innerHTML = s.slice(0, k + 1).map(function (e, i) { return '<g class="' + (i === k ? 'neuf' : 'acquis') + '">' + e[1] + '</g>'; }).join('');
      svg.setAttribute('aria-label', noms[o] + ' : ' + s[k][0]);
      texte.textContent = '';
      s[k][0].split(' ').forEach(function (m, i) {
        if (i) { texte.appendChild(document.createTextNode(' ')); }
        var x = document.createElement('span'); x.className = 'mot'; x.style.setProperty('--i', i); x.textContent = m; texte.appendChild(x);
      });
      onglets.forEach(function (b, i) { b.setAttribute('aria-pressed', i === o ? 'true' : 'false'); });
      lignes.forEach(function (l, i) { l.classList.toggle('en-cours', i === o); });
      pas.textContent = '';
      s.forEach(function (e, i) {
        var b = bouton(i < k ? 'fait' : i === k ? 'ici' : ''); b.setAttribute('aria-label', 'Phase ' + (i + 1) + ' : ' + e[0]);
        b.addEventListener('click', function () { enchaine = false; joue = false; voir(o, i); });
        pas.appendChild(b);
      });
      relancer();
    }
    function fini() { return k === SCENES[o].length - 1; }
    function relancer() {
      clearTimeout(minuterie);
      cmd.textContent = joue ? 'Pause' : (fini() ? 'Revoir' : 'Lecture');
      if (!joue || !visible) { return; }
      minuterie = setTimeout(function () {
        if (!fini()) { voir(o, k + 1); } else if (enchaine) { voir((o + 1) % SCENES.length, 0); } else { joue = false; relancer(); }
      }, fini() ? 5200 : 3600);
    }
    cmd.addEventListener('click', function () {
      if (joue) { joue = false; relancer(); } else { joue = true; if (fini()) { voir(o, 0); } else { voir(o, k + 1); } }
    });
    voir(0, calme ? SCENES[0].length - 1 : 0);
    if (observable) {
      new IntersectionObserver(function (e) {
        var avant = visible; visible = e[e.length - 1].isIntersecting;
        if (visible && !avant) { if (joue && k === 0) { voir(o, 0); } else { relancer(); } } else if (!visible) { clearTimeout(minuterie); }
      }, { threshold: 0.35 }).observe(bloc);
    }
  }

  /* ---------- 2. les logiciels ---------- */
  function logiciels() {
    var actif = '', puces = [];
    lignes.forEach(function (l) {
      var c = l.querySelector('[data-l="Logiciels"]');
      if (!c) { return; }
      var liste = c.textContent.split(',').map(function (x) { return x.trim(); }).filter(Boolean);
      l.logiciels = liste;
      c.textContent = '';
      liste.forEach(function (n) {
        var b = bouton('puce', n);
        b.title = 'Voir où ' + n + ' a servi';
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () {
          actif = actif === n ? '' : n;
          table.classList.toggle('filtre', !!actif);
          lignes.forEach(function (x) { x.classList.toggle('garde', !!actif && (x.logiciels || []).indexOf(actif) >= 0); });
          puces.forEach(function (p) { p.setAttribute('aria-pressed', p.textContent === actif ? 'true' : 'false'); });
        });
        puces.push(b);
        c.appendChild(b);
      });
    });
  }

  /* ---------- 3. l'apparition au défilement ---------- */
  if (!calme && observable) {
    var cibles = document.querySelectorAll('.log .desc, #competences .cols > div, #outils .tool');
    var vu = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('vu'); vu.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -12% 0px' });
    Array.prototype.forEach.call(cibles, function (c) {
      Array.prototype.forEach.call(c.querySelectorAll('h3, .org, li, p, .tool-vignette'), function (n, i) { n.style.setProperty('--i', Math.min(i, 9)); });
      c.classList.add('a-voir');
      vu.observe(c);
    });
    window.addEventListener('beforeprint', function () { Array.prototype.forEach.call(cibles, function (c) { c.classList.add('vu'); }); });
  }
}());
