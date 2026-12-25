/* VentiSim — navigation, thème, démarrage. */
(function () {
  'use strict';
  const VS = window.VS, UI = VS.UI, { h, vider, icone, Store } = UI; let menage = [];
  UI.nettoyage = (f) => menage.push(f);
  const PAGES = { '': ['Accueil', UI.pageAccueil], simulateur: ['Simulateur', pageSim], cas: ['Cas cliniques', UI.pageCas], qcm: ['QCM', UI.pageQcm], cours: ['Cours', UI.pageCours], calculs: ['Calculs', UI.pageCalculs], suivi: ['Suivi', UI.pageSuivi] };
  const NAV = [['', 'accueil', 'Accueil'], ['simulateur', 'sim', 'Simulateur'], ['cas', 'cas', 'Cas'], ['qcm', 'qcm', 'QCM'], ['cours', 'cours', 'Cours'], ['suivi', 'suivi', 'Suivi']];

  function pageSim(z, params) {
    const e = params.essai && UI.essai; const s = new UI.Simulateur(e ? { profil: e.profil, patient: e.patient, reglages: e.reglages } : { profil: params.profil || 'sdra-modere' }); UI.nettoyage(() => s.detruire());
    UI.poser(z, h('h1.invisible', 'Simulateur'), e ? h('section.carte.consigne', h('strong', e.titre || 'Expérience'), UI.riche(e.consigne)) : null, s.el); UI.simCourant = s;
  }
  function route() {
    const [chemin, q] = (location.hash.replace(/^#\/?/, '') || '').split('?'); const params = Object.fromEntries(new URLSearchParams(q || '')); const P = PAGES[chemin] || PAGES[''];
    menage.forEach((f) => f()); menage = []; const z = vider(document.getElementById('page')); z.className = 'page p-' + (chemin || 'accueil'); document.title = P === PAGES[''] ? 'VentiSim' : P[0] + ' · VentiSim';
    const actif = chemin === 'calculs' ? 'qcm' : chemin; document.querySelectorAll('[data-nav]').forEach((a) => { if (a.dataset.nav === actif) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    try { P[1](z, params); } catch (e) { console.error(e); UI.poser(z, h('div.encart', h('strong', 'Cette page n’a pas pu s’afficher.'), h('p', 'Recharge la page. Si le problème persiste, efface les données depuis « Suivi ».'))); }
    window.scrollTo(0, 0);
  }
  UI.rafraichir = route;
  function theme(t) { const r = document.documentElement; if (t === 'auto') r.removeAttribute('data-theme'); else r.dataset.theme = t; }
  function demarrer() {
    theme(Store.d.theme); const lien = ([k, i, n]) => h('a', { href: '#/' + k, 'data-nav': k }, icone(i, 21), h('span', n));
    document.getElementById('nav').append(...NAV.map(lien));
    const bt = document.getElementById('theme'); const sombre = () => (Store.d.theme === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : Store.d.theme === 'sombre'); const maj = () => { bt.replaceChildren(icone(sombre() ? 'soleil' : 'lune', 19)); bt.setAttribute('aria-label', sombre() ? 'Passer en thème clair' : 'Passer en thème sombre'); };
    bt.addEventListener('click', () => { Store.d.theme = sombre() ? 'clair' : 'sombre'; Store.sauver(); theme(Store.d.theme); maj(); }); maj();
    window.addEventListener('hashchange', route); route();
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  }
  demarrer();
})();
