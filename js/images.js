/* Visionneuse d'images : un clic sur une photo ou une capture l'affiche en grand par-dessus la page,
   au lieu de quitter le site. On passe à l'image précédente ou suivante avec les flèches (boutons,
   clavier) ou en balayant l'écran. Sans JavaScript, le lien ouvre l'image dans un nouvel onglet. */
(function () {
  'use strict';
  var liens = Array.prototype.slice.call(
    document.querySelectorAll('.capture a[href$=".jpg"], .capture a[href$=".png"], .bande a[href$=".jpg"]'));
  if (!liens.length) { return; }

  var boite = null, image = null, texte = null, bouton = null, pleine = null,
      compteur = null, prec = null, suiv = null, origine = null, courant = -1, depart = null;

  var CHEVRON = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="{d}" fill="none" ' +
    'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  function construire() {
    boite = document.createElement('div');
    boite.className = 'visionneuse';
    boite.setAttribute('role', 'dialog');
    boite.setAttribute('aria-modal', 'true');
    boite.setAttribute('aria-label', 'Image en grand');
    boite.hidden = true;
    boite.innerHTML = '<p class="compteur" aria-live="polite"></p>' +
      '<div class="outils-vis">' +
      '<a class="pleine" target="_blank" rel="noopener">Taille r\u00e9elle \u2197</a>' +
      '<button type="button" class="fermer">Fermer \u2715</button></div>' +
      '<button type="button" class="nav-vis prec" aria-label="Image pr\u00e9c\u00e9dente">' + CHEVRON.replace('{d}', 'M15 5l-7 7 7 7') + '</button>' +
      '<figure><img alt=""><figcaption></figcaption></figure>' +
      '<button type="button" class="nav-vis suiv" aria-label="Image suivante">' + CHEVRON.replace('{d}', 'M9 5l7 7-7 7') + '</button>';
    document.body.appendChild(boite);
    image = boite.querySelector('img');
    texte = boite.querySelector('figcaption');
    bouton = boite.querySelector('.fermer');
    pleine = boite.querySelector('.pleine');
    compteur = boite.querySelector('.compteur');
    prec = boite.querySelector('.prec');
    suiv = boite.querySelector('.suiv');
    if (liens.length < 2) { prec.hidden = true; suiv.hidden = true; compteur.hidden = true; }

    boite.addEventListener('click', function (e) {
      // clic sur le fond ou sur le bouton : on ferme ; clic sur l'image : on ne fait rien
      if (e.target === boite || e.target === bouton) { fermer(); }
    });
    prec.addEventListener('click', function () { montrer(courant - 1); });
    suiv.addEventListener('click', function () { montrer(courant + 1); });

    // balayage horizontal sur écran tactile
    boite.addEventListener('touchstart', function (e) {
      depart = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    }, { passive: true });
    boite.addEventListener('touchend', function (e) {
      if (!depart || !e.changedTouches.length) { return; }
      var dx = e.changedTouches[0].clientX - depart.x, dy = e.changedTouches[0].clientY - depart.y;
      depart = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(dy)) { montrer(courant + (dx < 0 ? 1 : -1)); }
    }, { passive: true });
  }

  function figureDe(lien) {
    var n = lien.parentNode;
    while (n && n.tagName !== 'FIGURE') { n = n.parentNode; }
    return n;
  }

  function montrer(i) {
    courant = (i + liens.length) % liens.length;
    var lien = liens[courant], vignette = lien.querySelector('img'), fig = figureDe(lien);
    var legende = fig ? fig.querySelector('figcaption') : null;
    image.setAttribute('src', lien.getAttribute('href'));
    pleine.setAttribute('href', lien.getAttribute('href'));
    image.setAttribute('alt', vignette ? vignette.getAttribute('alt') || '' : '');
    texte.innerHTML = legende ? legende.innerHTML : '';
    compteur.textContent = (courant + 1) + ' / ' + liens.length;
    // l'image suivante est chargée d'avance, pour un passage sans attente
    if (liens.length > 1) { new Image().src = liens[(courant + 1) % liens.length].getAttribute('href'); }
  }

  function ouvrir(lien) {
    if (!boite) { construire(); }
    origine = lien;
    montrer(liens.indexOf(lien));
    boite.hidden = false;
    document.documentElement.classList.add('visionneuse-ouverte');
    bouton.focus();
  }

  function fermer() {
    if (!boite || boite.hidden) { return; }
    boite.hidden = true;
    image.removeAttribute('src');
    document.documentElement.classList.remove('visionneuse-ouverte');
    if (origine) { origine.focus(); }
  }

  document.addEventListener('keydown', function (e) {
    if (!boite || boite.hidden) { return; }
    if (e.key === 'Escape' || e.key === 'Esc') { fermer(); return; }
    if (liens.length > 1 && (e.key === 'ArrowRight' || e.key === 'Right')) { e.preventDefault(); montrer(courant + 1); return; }
    if (liens.length > 1 && (e.key === 'ArrowLeft' || e.key === 'Left')) { e.preventDefault(); montrer(courant - 1); return; }
    if (e.key === 'Tab') {
      // la tabulation reste dans la visionneuse tant qu'elle est ouverte
      var cibles = Array.prototype.filter.call(boite.querySelectorAll('a[href], button'), function (c) { return !c.hidden; });
      var premier = cibles[0], dernier = cibles[cibles.length - 1];
      if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
      else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
    }
  });

  liens.forEach(function (lien) {
    lien.addEventListener('click', function (e) {
      // on laisse passer les clics « ouvrir dans un nouvel onglet »
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || (e.button && e.button !== 0)) { return; }
      e.preventDefault();
      ouvrir(lien);
    });
  });
})();
