/* VentiSim — QCM à réponses multiples : entraînement, examen blanc chronométré, révision espacée. */
(function () {
  'use strict';
  const VS = window.VS, UI = VS.UI, { h, vider, riche, nb, icone, Store, noter, COURS, HORS, melanger, etiq, NIV } = UI;
  const L5 = 'ABCDE';

  /** Une question. correction() affiche la correction détaillée. */
  function question(q, o) {
    o = o || {}; const choix = o.choix || [false, false, false, false, false]; let corrige = false;
    const props = q.propositions.map((p, i) => {
      const inp = h('input', { type: 'checkbox', onchange: () => { choix[i] = inp.checked; if (o.surChoix) o.surChoix(choix); } }); inp.checked = choix[i];
      const li = h('li.prop', h('label', inp, h('span.lettre', L5[i]), h('span.prop-t', UI.enligne(p.t)))); return { li, inp, p };
    });
    const zc = h('div.correction', { hidden: true, tabindex: '-1' });
    const el = h('article.question', h('div.q-tete', o.rang ? h('span.rang-q', o.rang) : null, q.cours ? etiq(COURS[q.cours] || q.cours) : null, q.theme ? etiq(q.theme, 'douce') : null, q.niveau ? etiq(NIV[q.niveau], 'douce') : null, q.horsCours ? etiq('Hors cours', 'hors') : null), h('div.enonce', riche(q.question)), h('ul.props', props.map((p) => p.li)), zc);
    function correction(foc) {
      if (corrige) return noter(q, choix); corrige = true; const r = noter(q, choix);
      props.forEach(({ li, inp, p }, i) => {
        inp.disabled = true; const bon = !!choix[i] === p.v; li.classList.add(p.v ? 'juste' : 'faux', bon ? 'bien' : 'mal');
        li.append(h('div.prop-e', h('span.verdict', icone(p.v ? 'ok' : 'non', 15), p.v ? 'Vrai' : 'Faux', bon ? null : h('em', choix[i] ? ' (tu l’avais cochée)' : ' (tu ne l’avais pas cochée)')), h('div', riche(p.e))));
      });
      const bonnes = q.propositions.map((p, i) => (p.v ? L5[i] : '')).filter(Boolean).join(', ');
      zc.hidden = false; UI.poser(zc, h('p.note.' + (r.note === 1 ? 'ok' : r.note > 0 ? 'moyen' : 'non'), h('strong', r.note === 1 ? 'Réponse exacte' : r.discordances + (r.discordances > 1 ? ' erreurs' : ' erreur')), ` · ${nb(r.note, r.note % 1 ? 1 : 0)} point${r.note > 1 ? 's' : ''} · Réponse attendue : ${bonnes}`), h('h4', 'Raisonnement'), riche(q.explication), q.exemple ? h('div.exemple', h('h4', 'Exemple'), riche(q.exemple)) : null, q.source ? h('p.source', 'Source : ' + q.source) : null);
      if (foc) zc.focus({ preventScroll: true }); return r;
    }
    return { el, choix, correction, get corrige() { return corrige; } };
  }

  function pageQcm(z, params) {
    const T = VS.CONTENU.qcm, rev = Store.aRevoir().filter((id) => T.some((q) => q.id === id));
    if (params.mode === 'reviser' && rev.length) return serie(z, melanger(T.filter((q) => rev.includes(q.id))), { titre: 'Révision du jour' });
    const etat = { cours: new Set(params.cours ? [params.cours] : []), niveau: 0, n: 10, mode: params.mode === 'examen' ? 'examen' : 'entrainement', neufs: false };
    const compte = h('strong'), bt = h('button.bouton.principal.grand', { type: 'button' }, 'Commencer');
    const pool = () => T.filter((q) => (!etat.cours.size || etat.cours.has(q.cours)) && (!etat.niveau || q.niveau === etat.niveau) && (!etat.neufs || !Store.d.qcm[q.id]));
    const maj = () => { const k = pool().length; compte.textContent = k + (k > 1 ? ' questions disponibles' : ' question disponible'); bt.disabled = !k; };
    const puce = (id) => { const k = T.filter((q) => q.cours === id).length; if (!k) return null; const b = h('button.puce', { type: 'button', 'aria-pressed': String(etat.cours.has(id)), onclick: () => { etat.cours.has(id) ? etat.cours.delete(id) : etat.cours.add(id); b.setAttribute('aria-pressed', String(etat.cours.has(id))); maj(); } }, COURS[id], h('span.nbq', k)); return b; };
    bt.addEventListener('click', () => { const s = melanger(pool()).slice(0, etat.n); etat.mode === 'examen' ? examen(z, s) : serie(z, s, { titre: 'Entraînement' }); });
    UI.poser(z, h('header.page-tete', h('h1', 'QCM'), h('p', 'Cinq propositions, une à quatre justes. Chaque proposition est corrigée et expliquée.')),
      rev.length ? h('a.encart.lien', { href: '#/qcm?mode=reviser' }, h('strong', `${rev.length} question${rev.length > 1 ? 's' : ''} à réviser aujourd’hui`), h('span', 'Les questions ratées reviennent vite, les réussies s’espacent (1, 3, 7, 16 puis 35 jours).')) : null,
      h('section.carte.reglages-qcm', h('div.champ', h('span', 'Mode'), UI.segment({ entrainement: 'Entraînement', examen: 'Examen blanc' }, etat.mode, (v) => { etat.mode = v; aide.textContent = AIDE[v]; })), h('p.aide'),
        h('div.champ', h('span', 'Nombre de questions'), UI.segment({ 5: '5', 10: '10', 20: '20', 40: '40' }, '10', (v) => { etat.n = Number(v); })),
        h('div.champ', h('span', 'Difficulté'), UI.segment({ 0: 'Toutes', 1: 'Connaissance', 2: 'Raisonnement', 3: 'Difficile' }, '0', (v) => { etat.niveau = Number(v); maj(); })),
        h('div.champ', h('span', 'Tes cours (aucun choix = tous)'), h('div.puces', Object.keys(COURS).filter((c) => !HORS.has(c)).map(puce))), h('div.champ', h('span', 'Hors cours'), h('div.puces', [...HORS].map(puce))),
        UI.bascule('Seulement les questions jamais vues', false, (v) => { etat.neufs = v; maj(); }), h('div.rang.fin', compte, bt)),
      h('section.carte.duo', h('div', h('h2', 'Exercices de calcul'), h('p', 'Énoncés générés à l’infini : compliance, pression motrice, gaz alvéolaire, puissance mécanique, espace mort… avec la résolution pas à pas.')), h('a.bouton', { href: '#/calculs' }, icone('calcul', 16), 'S’entraîner aux calculs')));
    const AIDE = { entrainement: 'La correction s’affiche après chaque question.', examen: 'Temps limité (90 secondes par question en moyenne), correction à la fin.' }; const aide = z.querySelector('.reglages-qcm .aide'); aide.textContent = AIDE[etat.mode]; maj();
  }

  function serie(z, S, o) {
    let i = 0, tot = 0; const res = [];
    const suite = () => {
      vider(z); if (i >= S.length) return bilan(z, S, res, tot, o.titre); const c = question(S[i], { rang: `${i + 1} / ${S.length}` });
      const bt = h('button.bouton.principal', { type: 'button' }, 'Valider ma réponse'); bt.addEventListener('click', () => { if (!c.corrige) { const r = c.correction(true); res.push({ q: S[i], choix: c.choix.slice(), note: r.note }); tot += r.note; Store.noterQcm(S[i].id, r.note); bt.replaceChildren(i + 1 < S.length ? 'Question suivante' : 'Voir le bilan', icone('fleche', 16)); } else { i++; suite(); } });
      UI.poser(z, h('div.barre-serie', h('a.bouton.discret', { href: '#/qcm', onclick: (e) => { if (location.hash === '#/qcm') { e.preventDefault(); UI.rafraichir(); } } }, icone('retour', 16), 'Quitter'), h('progress', { max: String(S.length), value: String(i), 'aria-label': 'Progression' })), c.el, h('div.barre-bas', bt)); window.scrollTo(0, 0);
    }; suite();
  }

  function examen(z, S) {
    vider(z); const fin = Date.now() + S.length * 90e3, cs = S.map((q, i) => question(q, { rang: `${i + 1} / ${S.length}`, surChoix: () => maj() })); let fait = false;
    const chrono = h('span.chrono', { role: 'timer' }), rep = h('span'), bt = h('button.bouton.principal', { type: 'button', onclick: () => { const v = cs.filter((c) => !c.choix.some(Boolean)).length; if (v && !confirm(`${v} question(s) sans réponse. Rendre la copie ?`)) return; rendre(); } }, 'Rendre la copie');
    const maj = () => { rep.textContent = `${cs.filter((c) => c.choix.some(Boolean)).length} / ${S.length} répondues`; }; maj();
    const tic = setInterval(battre, 500); function battre() { if (!z.isConnected || !chrono.isConnected) { clearInterval(tic); return; } const s = Math.max(0, Math.round((fin - Date.now()) / 1000)); chrono.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); chrono.classList.toggle('urgent', s < 60); if (!s) { UI.message('Temps écoulé : copie rendue.', 'alerte'); rendre(); } }
    function rendre() { if (fait) return; fait = true; clearInterval(tic); let tot = 0; const res = cs.map((c, i) => { const r = c.correction(); tot += r.note; Store.noterQcm(S[i].id, r.note); return { q: S[i], choix: c.choix, note: r.note }; }); Store.d.examens.push({ t: Date.now(), n: S.length, note: tot }); if (Store.d.examens.length > 100) Store.d.examens.shift(); Store.sauver(); vider(z); bilan(z, S, res, tot, 'Examen blanc', cs); }
    UI.poser(z, h('div.barre-serie.collante', chrono, rep, bt), h('div.pile', cs.map((c) => c.el))); battre(); window.scrollTo(0, 0);
  }

  function bilan(z, S, res, tot, titre, cs) {
    const parC = {}; res.forEach((r) => { const c = r.q.cours; (parC[c] = parC[c] || { n: 0, s: 0 }).n++; parC[c].s += r.note; }); const rates = res.filter((r) => r.note < 1);
    UI.poser(z, h('header.page-tete', h('h1', titre + ' : bilan'), h('p.score', h('strong', nb((20 * tot) / S.length, 1)), ' / 20')), h('p', `Réponses parfaites : ${res.filter((r) => r.note === 1).length} sur ${S.length}. Barème : 1 point sans erreur, 0,5 avec une erreur, 0,2 avec deux erreurs, 0 au-delà.`),
      h('section.carte', h('h2', 'Par cours'), h('ul.barres', Object.entries(parC).map(([c, v]) => UI.barre(COURS[c], v.s / v.n, `${Math.round((100 * v.s) / v.n)} %`)))),
      h('div.rang', h('a.bouton.principal', { href: '#/qcm', onclick: (e) => { if (location.hash === '#/qcm') { e.preventDefault(); UI.rafraichir(); } } }, 'Nouvelle série'), rates.length && !cs ? h('button.bouton', { type: 'button', onclick: () => serie(z, rates.map((r) => r.q), { titre: 'Questions ratées' }) }, `Refaire les ${rates.length} ratées`) : null));
    if (cs) UI.poser(z, h('h2', 'Correction détaillée'), h('div.pile', cs.map((c) => c.el)));
    else if (rates.length) UI.poser(z, h('h2', 'À revoir'), h('ul.liste-simple', rates.map((r) => h('li', etiq(COURS[r.q.cours]), ' ', r.q.question.split('\n')[0].slice(0, 160))))); window.scrollTo(0, 0);
  }
  UI.barre = (nom, x, txt) => h('li', h('span.b-nom', nom), h('span.b-piste', h('span.b-rempli', { style: `width:${Math.round(100 * Math.min(1, Math.max(0, x)))}%` })), h('span.b-val', txt));
  UI.question = question; UI.pageQcm = pageQcm;
})();
