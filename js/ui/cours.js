/* VentiSim — fiches de cours, page de suivi, accueil. */
(function () {
  'use strict';
  const VS = window.VS, UI = VS.UI, { h, vider, riche, nb, icone, Store, COURS, HORS, etiq, message } = UI;

  UI.pageCours = function (z, params) {
    const F = VS.CONTENU.fiches; const f = params.id && F.find((x) => x.id === params.id); if (f) return fiche(z, f);
    const bloc = (t, l) => [h('h2', t), h('ul.liste-fiches', l.map((x) => { const n = VS.CONTENU.qcm.filter((q) => q.cours === x.id).length; return h('li', h('a.carte.fiche-carte', { href: '#/cours?id=' + x.id }, h('strong', x.titre), h('span', x.resume), h('span.cas-pied', `${n} QCM associés`))); }))];
    UI.poser(z, h('header.page-tete', h('h1', 'Cours'), h('p', 'Une fiche par cours : l’essentiel, les formules, les pièges et des expériences à faire dans le simulateur.')), ...bloc('Cours du DIU', F.filter((x) => !x.horsCours)), ...bloc('Compléments hors cours', F.filter((x) => x.horsCours)));
  };
  function fiche(z, f) {
    const n = VS.CONTENU.qcm.filter((q) => q.cours === f.id).length;
    UI.poser(z, h('article.lecture-fiche', h('header.page-tete', h('a.retour', { href: '#/cours' }, icone('retour', 16), 'Cours'), f.horsCours ? etiq('Hors cours', 'hors') : null, h('h1', f.titre), h('p', f.resume)),
      h('section.essentiel', h('h2', 'L’essentiel'), h('ul', f.essentiel.map((x) => h('li', UI.enligne(x))))), ...f.sections.map((s) => h('section', h('h2', s.titre), riche(s.texte))),
      f.formules && f.formules.length ? h('section', h('h2', 'Formules et valeurs'), h('div.defile', h('table.tab.formules', h('thead', h('tr', ['Grandeur', 'Formule', 'Repère'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', f.formules.map((x) => h('tr', h('th', { scope: 'row' }, x.nom), h('td', h('span.formule', x.formule), x.unite ? h('span.unite', x.unite) : null), h('td', x.repere || ''))))))) : null,
      f.pieges && f.pieges.length ? h('section', h('h2', 'Pièges à éviter'), h('ul', f.pieges.map((x) => h('li', UI.enligne(x))))) : null,
      f.essais && f.essais.length ? h('section', h('h2', 'À essayer dans le simulateur'), h('div.pile', f.essais.map((e) => h('div.carte.essai', h('strong', e.titre || 'Expérience'), riche(e.consigne), h('button.bouton', { type: 'button', onclick: () => { UI.essai = e; location.hash = '#/simulateur?essai=1'; } }, icone('sim', 16), 'Ouvrir dans le simulateur'))))) : null,
      h('p.source', 'Source : ' + f.source), n ? h('div.rang', h('a.bouton.principal', { href: '#/qcm?cours=' + f.id }, `S’entraîner : ${n} QCM sur ce cours`)) : null));
  }

  UI.pageSuivi = function (z) {
    const Q = VS.CONTENU.qcm, d = Store.d, vus = Object.keys(d.qcm).filter((id) => Q.some((q) => q.id === id)), rev = Store.aRevoir().filter((id) => vus.includes(id));
    const st = (n, v, s) => h('div.stat', h('strong', v), h('span', n), s ? h('small', s) : null); const casF = Object.keys(d.cas).filter((k) => VS.CONTENU.cas.some((c) => c.id === k)); const dern = d.examens.slice(-8);
    UI.poser(z, h('header.page-tete', h('h1', 'Suivi'), h('p', 'Tes résultats restent sur cet appareil. Exporte-les pour les retrouver sur un autre.')),
      h('div.stats', st('Questions vues', `${vus.length} / ${Q.length}`), st('À réviser', rev.length, 'aujourd’hui'), st('Cas terminés', `${casF.length} / ${VS.CONTENU.cas.length}`), st('Dernier examen', dern.length ? nb((20 * dern[dern.length - 1].note) / dern[dern.length - 1].n, 1) : '—', dern.length ? 'sur 20' : 'aucun')), rev.length ? h('div.rang', h('a.bouton.principal', { href: '#/qcm?mode=reviser' }, 'Lancer la révision du jour')) : null,
      h('section.carte', h('h2', 'Maîtrise par cours'), h('p.aide', 'Moyenne de tes dernières réponses, sur les questions déjà vues.'), h('ul.barres', Object.keys(COURS).filter((c) => Q.some((q) => q.cours === c)).map((c) => { const l = vus.filter((id) => Q.find((q) => q.id === id).cours === c), n = Q.filter((q) => q.cours === c).length, m = l.length ? l.reduce((a, id) => a + d.qcm[id].d, 0) / l.length : 0; return UI.barre(COURS[c], m, l.length ? `${Math.round(100 * m)} % (${l.length}/${n})` : 'pas commencé'); }))),
      dern.length ? h('section.carte', h('h2', 'Examens blancs'), h('div.defile', h('table.tab', h('thead', h('tr', ['Date', 'Questions', 'Note'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', dern.slice().reverse().map((e) => h('tr', h('td', new Date(e.t).toLocaleDateString('fr-FR')), h('td', e.n), h('td', nb((20 * e.note) / e.n, 1) + ' / 20'))))))) : null,
      h('section.carte', h('h2', 'Changer d’appareil'), h('p', 'Exporte un fichier ici, puis importe-le sur l’autre appareil. L’import remplace les résultats présents.'), h('div.rang', h('button.bouton', { type: 'button', onclick: () => { const a = h('a', { href: URL.createObjectURL(new Blob([Store.exporter()], { type: 'application/json' })), download: 'ventisim-progression.json' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); } }, 'Exporter ma progression'), h('label.bouton', 'Importer', h('input.cache', { type: 'file', accept: '.json,application/json', onchange: async (e) => { const f = e.target.files[0]; if (!f) return; try { Store.importer(await f.text()); message('Progression importée.', 'ok'); UI.rafraichir(); } catch (x) { message('Import impossible : ce fichier n’est pas une progression VentiSim.', 'alerte'); } } })), h('button.bouton.discret', { type: 'button', onclick: () => { if (confirm('Effacer tous les résultats, cas en cours et patients enregistrés sur cet appareil ?')) { Store.effacer(); UI.rafraichir(); } } }, 'Tout effacer'))));
  };

  UI.pageAccueil = function (z) {
    const C = VS.CONTENU, cours = UI.EnCours.liste()[0], rev = Store.aRevoir().filter((id) => C.qcm.some((q) => q.id === id)).length; const e = new VS.Moteur(VS.Patient.profil('sdra-modere'), VS.reglagesDepart('sdra-modere')); e.avancer(14);
    const o = new UI.Ondes({ muet: true, series: ['paw', 'q', 'v'] }); let mort = false, tp = 0, r = 0; const fixe = matchMedia('(prefers-reduced-motion: reduce)').matches; for (let i = 0; i < 2400; i++) { e.pas(VS.DT); if (i % 3 === 0) o.ajouter(e); }
    const b = (t) => { if (mort) return; requestAnimationFrame(b); const dt = Math.min(0.1, (t - (tp || t)) / 1000); tp = t; if (!fixe && !document.hidden) { r += dt; let i = 0; while (r >= VS.DT) { e.pas(VS.DT); r -= VS.DT; if (++i % 3 === 0) o.ajouter(e); } } o.dessiner(); }; requestAnimationFrame(b); UI.nettoyage(() => { mort = true; o.detruire(); });
    const ent = (href, ic, t, s) => h('a.entree', { href }, icone(ic, 24), h('span', h('strong', t), h('span', s)), icone('fleche', 18));
    UI.poser(z, h('section.hero', h('div.hero-txt', h('h1', 'Régler un ventilateur, comprendre le patient.'), h('p', 'Simulateur de ventilation mécanique, cas cliniques et QCM corrigés, construits à partir des cours du DIU de ventilation artificielle.'), h('a.bouton.principal.grand', { href: '#/simulateur' }, 'Ouvrir le simulateur', icone('fleche', 18))), h('div.hero-ecran', { 'aria-hidden': 'true' }, o.el)),
      cours ? h('a.encart.lien', { href: '#/cas?id=' + cours.c.id }, h('strong', 'Cas en cours\u00a0: ' + cours.c.titre), h('span', `Reprends à l’étape ${cours.x.i + 1} sur ${cours.c.etapes.length}.`)) : null,
      rev ? h('a.encart.lien', { href: '#/qcm?mode=reviser' }, h('strong', `${rev} question${rev > 1 ? 's' : ''} à réviser aujourd’hui`), h('span', 'Reprends là où tu t’étais arrêté.')) : null,
      h('nav.entrees', { 'aria-label': 'Sections' }, ent('#/cas', 'cas', 'Cas cliniques', `${C.cas.length} situations à résoudre sur le ventilateur`), ent('#/qcm', 'qcm', 'QCM', `${C.qcm.length} questions, chaque proposition expliquée`), ent('#/cours', 'cours', 'Cours', `${C.fiches.length} fiches de synthèse`), ent('#/calculs', 'calcul', 'Calculs', 'Compliance, espace mort, puissance mécanique…'), ent('#/suivi', 'suivi', 'Suivi', 'Progression, examens et révisions')));
  };
})();
