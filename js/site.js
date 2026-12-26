/* Navigation du site :
   - le menu souligne la section qu'on est en train de lire (accueil) ;
   - sur la page des outils, une barre apparaît une fois les fiches atteintes et souligne l'outil en cours ;
   - sur petit écran, un bouton ramène en haut de la page.
   Sans JavaScript, rien de tout cela n'apparaît et le site reste entièrement utilisable. */
(function () {
  'use strict';

  var suivis = [];      // paires { cible, lien } : la dernière cible passée sous le repère désigne le lien actif
  var barre = document.querySelector('.sous-nav');
  var premiereFiche = document.querySelector('.project');
  var remonter = null;

  function ajouter(cible, lien) { if (cible && lien) { suivis.push({ cible: cible, lien: lien }); } }

  // accueil : sections de la page -> liens du menu
  var menu = document.querySelector('.site-header .nav');
  if (menu && document.getElementById('parcours')) {
    ['parcours', 'ouvrages', 'competences', 'contact'].forEach(function (id) {
      ajouter(document.getElementById(id), menu.querySelector('a[href="#' + id + '"]'));
    });
    ajouter(document.getElementById('outils'), menu.querySelector('a[href="projets.html"]'));
  }

  // page des outils : fiches -> liens de la barre
  if (barre) {
    Array.prototype.forEach.call(barre.querySelectorAll('a[href^="#"]'), function (lien) {
      ajouter(document.getElementById(lien.getAttribute('href').slice(1)), lien);
    });
  }

  // bouton « haut de page »
  remonter = document.createElement('button');
  remonter.type = 'button';
  remonter.className = 'remonter';
  remonter.setAttribute('aria-label', 'Revenir en haut de la page');
  remonter.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" ' +
    'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  remonter.addEventListener('click', function () { window.scrollTo(0, 0); });
  document.body.appendChild(remonter);

  // cibles rangées dans l'ordre de la page
  suivis.sort(function (a, b) { return a.cible.getBoundingClientRect().top - b.cible.getBoundingClientRect().top; });

  var actif = null, attente = false, dernierY = window.scrollY || window.pageYOffset || 0;

  function maj() {
    attente = false;
    var h = window.innerHeight || document.documentElement.clientHeight;
    var y = window.scrollY || window.pageYOffset || 0;
    var repere = h * 0.35, trouve = null;

    // la dernière cible passée sous le repère désigne le lien actif ; tout en bas de page, c'est la dernière
    for (var i = 0; i < suivis.length; i++) {
      if (suivis[i].cible.getBoundingClientRect().top <= repere) { trouve = suivis[i].lien; }
    }
    if (suivis.length && y > 0 && y + h >= document.documentElement.scrollHeight - 4) { trouve = suivis[suivis.length - 1].lien; }
    if (trouve !== actif) {
      if (actif) { actif.classList.remove('ici'); }
      if (trouve) {
        trouve.classList.add('ici');
        // dans une barre qui défile (téléphone), le lien actif est ramené dans la partie visible
        var cadre = trouve.parentNode;
        if (cadre && cadre.scrollWidth > cadre.clientWidth) {
          cadre.scrollLeft = Math.max(0, trouve.offsetLeft - cadre.offsetLeft - 24);
        }
      }
      actif = trouve;
    }

    if (barre && premiereFiche) {
      barre.classList.toggle('visible', premiereFiche.getBoundingClientRect().top <= repere);
    }
    // le bouton « haut de page » ne se montre que lorsqu'on remonte, pour ne pas gêner la lecture
    if (y < h * 1.5 || y > dernierY + 4) { remonter.classList.remove('visible'); }
    else if (y < dernierY - 4) { remonter.classList.add('visible'); }
    dernierY = y;
  }

  function demander() { if (!attente) { attente = true; window.requestAnimationFrame(maj); } }

  window.addEventListener('scroll', demander, { passive: true });
  window.addEventListener('resize', demander);
  window.addEventListener('load', demander);
  maj();
})();

/* Fiches des outils sur téléphone : chacune montre l'essentiel et se déplie d'un appui.
   Un lien vers une fiche (vignette, menu, « Voir la fiche ») l'ouvre directement. */
(function () {
  'use strict';
  var mq = window.matchMedia && window.matchMedia('(max-width: 760px)');
  var fiches = Array.prototype.slice.call(document.querySelectorAll('.page-outils .project'));
  if (!mq || !fiches.length) { return; }
  function prevenir() { window.dispatchEvent(new Event('resize')); }
  function regler(f, repli) {
    f.classList.toggle('repliee', repli);
    f.bouton.textContent = repli ? 'Lire la fiche complète' : 'Replier la fiche';
    f.bouton.setAttribute('aria-expanded', repli ? 'false' : 'true');
  }
  fiches.forEach(function (f) {
    var corps = f.querySelector('.wrap > div:last-child'), b = document.createElement('button');
    b.type = 'button'; b.className = 'lire-suite';
    corps.id = corps.id || f.id + '-fiche'; b.setAttribute('aria-controls', corps.id);
    f.appendChild(b); f.bouton = b;
    regler(f, mq.matches);
    b.addEventListener('click', function () {
      var repli = !f.classList.contains('repliee');
      regler(f, repli); prevenir();
      if (repli) { f.scrollIntoView({ block: 'start', behavior: 'instant' }); }
    });
  });
  function ouvrir(cle) {
    var c = cle && document.getElementById(cle), f = c && c.closest('.project');
    if (mq.matches && f && f.classList.contains('repliee')) { regler(f, false); prevenir(); return f; }
    return null;
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (a) { ouvrir(a.getAttribute('href').slice(1)); }
  });
  var f = ouvrir(location.hash.slice(1));
  if (f) { window.addEventListener('load', function () { f.scrollIntoView({ block: 'start', behavior: 'instant' }); }); }
  (mq.addEventListener ? mq.addEventListener.bind(mq, 'change') : mq.addListener.bind(mq))(function () { fiches.forEach(function (x) { regler(x, mq.matches); }); prevenir(); });
}());
