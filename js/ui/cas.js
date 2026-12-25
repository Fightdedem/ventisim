/* VentiSim — cas cliniques : histoire, QCM, réglages à adapter en autonomie, incidents, synthèse. */
(function () {
  'use strict';
  const VS = window.VS, UI = VS.UI, { h, vider, riche, nb, icone, Store, etiq, NIV, message } = UI;
  const UNITES = { vtkg: ['mL/kg', 1], vt: ['mL', 0], fr: ['/min', 0], ve: ['L/min', 1], ppic: ['cmH2O', 0], pplat: ['cmH2O', 1], dp: ['cmH2O', 1], pep: ['cmH2O', 0], peptot: ['cmH2O', 1], pepi: ['cmH2O', 1], pmoy: ['cmH2O', 1], crs: ['mL/cmH2O', 0], res: ['cmH2O/L/s', 0], si: ['', 2], pm: ['J/min', 0], dpfr: ['', 0], ie: ['', 1], plEI: ['cmH2O', 1], plEE: ['cmH2O', 1], plRatio: ['cmH2O', 1], dpl: ['cmH2O', 1], plDyn: ['cmH2O', 1], pplEE: ['cmH2O', 1], fio2: ['%', 0], pao2: ['mmHg', 0], sao2: ['%', 0], spo2: ['%', 0], paco2: ['mmHg', 0], ph: ['', 2], hco3: ['mmol/L', 0], pf: ['', 0], etco2: ['mmHg', 0], shunt: ['%', 0], svo2: ['%', 0], vdvt: ['', 2], vr: ['', 2], co: ['L/min', 1], ic: ['L/min/m²', 1], pam: ['mmHg', 0], fc: ['/min', 0], pic: ['mmHg', 0], ppc: ['mmHg', 0], effort: ['cmH2O', 0], frNeurale: ['/min', 0], indexAsyn: ['%', 0], rsbi: ['', 0], recrCourant: ['', 2], aEE: ['', 2] };
  const TRT = { position: ['Position', { DD: 'décubitus dorsal', proclive: 'proclive', DV: 'décubitus ventral' }], humid: ['Humidification', { ECH: 'filtre échangeur', HC: 'humidificateur chauffant' }], curare: ['Curarisation', { true: 'oui', false: 'non' }], rass: ['RASS visé', null], norad: ['Noradrénaline', null], volemie: ['Volémie', null], beta2: ['Bronchodilatateurs', { true: 'oui', false: 'non' }], no: ['NO inhalé', { true: 'oui', false: 'non' }], sondeID: ['Sonde', null], temp: ['Température', null] };

  UI.pageCas = function (z, params) {
    const C = VS.CONTENU.cas; if (params.id) { const c = C.find((x) => x.id === params.id); if (c) return jouer(z, c); }
    const themes = ['Tous', ...new Set(C.map((c) => c.theme))]; let th = 'Tous'; const liste = h('div.grille-cas');
    const maj = () => UI.poser(vider(liste), ...C.filter((c) => th === 'Tous' || c.theme === th).map((c) => { const f = Store.d.cas[c.id]; return h('a.carte.cas-carte', { href: '#/cas?id=' + c.id }, h('div.q-tete', etiq(c.theme), etiq(NIV[c.niveau], 'douce'), c.horsCours ? etiq('Hors cours', 'hors') : null), h('h2', c.titre), h('p', c.resume), h('p.cas-pied', `${c.etapes.filter((e) => e.type !== 'info').length} étapes · ${c.duree} min`, f ? h('span.fait', icone('ok', 14), `Meilleur score ${Math.round(100 * f.m)} %`) : null)); }));
    UI.poser(z, h('header.page-tete', h('h1', 'Cas cliniques'), h('p', 'Tu règles le ventilateur seul, tu valides, puis tu reçois la correction argumentée. Les objectifs ne sont dévoilés qu’à ce moment-là.')), h('div.puces', themes.map((t) => h('button.puce', { type: 'button', 'aria-pressed': String(t === th), onclick: (e) => { th = t; [...e.currentTarget.parentNode.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); maj(); } }, t))), liste); maj();
  };

  function jouer(z, c) {
    let i = -1, sim = null; const notes = []; const P0 = VS.Patient.profil(c.profil); const fus = (a, b) => Object.assign({}, a, b || {}, { atcd: Object.assign({}, (a || {}).atcd, (b || {}).atcd) });
    const baseP = fus(P0, c.patient), baseR = Object.assign(VS.reglagesDepart(c.profil), c.reglages); let P = baseP, R = baseR; const n = c.etapes.length;
    const fermer = () => { if (sim) { sim.detruire(); sim = null; } }; UI.nettoyage(fermer);
    const tete = () => h('div.barre-serie', h('a.bouton.discret', { href: '#/cas' }, icone('retour', 16), 'Tous les cas'), h('progress', { max: String(n), value: String(Math.max(0, i)), 'aria-label': 'Progression dans le cas' }), h('span', i < 0 ? 'Présentation' : `Étape ${Math.min(i + 1, n)} / ${n}`));
    const histoire = (ouvert) => h('details.carte.histoire', { open: ouvert }, h('summary', 'Histoire du patient'), riche(c.histoire));
    const suivant = (t) => h('button.bouton.principal', { type: 'button', onclick: () => { i++; etape(); } }, t || (i + 1 < n ? 'Étape suivante' : 'Voir la synthèse'), icone('fleche', 16));
    function etape() {
      fermer(); UI.poser(vider(z), tete()); window.scrollTo(0, 0); if (i >= n) return fin(); const e = c.etapes[i];
      UI.poser(z, i === 0 ? h('div.puces', etiq(c.titre)) : null, histoire(false)); if (e.type === 'info') UI.poser(z, h('section.carte', riche(e.texte)), h('div.barre-bas', suivant()));
      else if (e.type === 'qcm') { const q = UI.question(Object.assign({ cours: null, theme: null }, e)); const b = h('button.bouton.principal', { type: 'button', onclick: () => { const r = q.correction(true); notes.push({ t: 'QCM', n: r.note, x: e.question.split('\n')[0] }); b.replaceWith(suivant()); } }, 'Valider ma réponse'); UI.poser(z, q.el, h('div.barre-bas', b)); }
      else if (e.type === 'incident') incident(e); else reglage(e);
    }
    function reglage(e) {
      let inc = {}; if (e.depart) { P = fus(baseP, e.depart.patient); R = Object.assign({}, baseR, e.depart.reglages); inc = e.depart.incidents || {}; }
      const P1 = fus(P), R1 = Object.assign({}, R); sim = new UI.Simulateur({ cas: true, traitements: e.traitements, profil: c.profil, patient: P1, reglages: R1, incidents: inc });
      const zc = h('section.correction-cas', { hidden: true, tabindex: '-1' }); let essai = 0;
      const b = h('button.bouton.principal.grand', { type: 'button', onclick: () => {
        const k = sim.e.copie(); k.p = fus(sim.e.p); k.majPatient(); const etat = k.equilibrer(), ev = VS.evaluer(etat, e.objectifs); essai++; if (essai === 1) notes.push({ t: 'Réglage', n: ev.score, x: e.titre }); sim.reveler(); corriger(ev, etat); b.textContent = 'Valider à nouveau';
      } }, 'Valider mes réglages');
      function corriger(ev, etat) {
        const s = e.solution || {}, rows = []; for (const [k, v] of Object.entries(s.reglages || {})) { const G = k === 'mode' ? { l: 'Mode' } : UI.REG[k] || { l: k === 'trigDebit' ? 'Trigger en débit' : k === 'trigPression' ? 'Trigger en pression' : k }; const f = (x) => (k === 'mode' ? UI.MODES[x].nom : typeof x === 'number' ? nb(x, G.d || 0) + ' ' + (G.u || '') : G.choix ? G.choix[x] : x); rows.push([G.l, f(sim.e.s[k]), f(v)]); }
        for (const [k, v] of Object.entries(s.patient || {})) { const T = TRT[k]; const f = (x) => (T[1] ? T[1][String(x)] : nb(x, k === 'norad' ? 2 : 0)); rows.push([T[0], f(sim.e.p[k]), f(v)]); }
        const ok = ev.lignes.filter((l) => l.ok).length; zc.hidden = false;
        UI.poser(vider(zc), h('h2', ev.score >= 1 ? 'Tous les objectifs sont atteints' : `${ok} objectif${ok > 1 ? 's' : ''} sur ${ev.lignes.length}`), h('p.aide', `Valeurs obtenues avec tes réglages après 30 minutes. pH ${nb(etat.ph, 2)}, PaCO2 ${nb(etat.paco2)} mmHg, PaO2 ${nb(etat.pao2)} mmHg, Pplat ${nb(etat.pplat)} cmH2O, PAM ${nb(etat.pam)} mmHg.`),
          h('ul.objectifs', ev.lignes.map((l) => { const U = UNITES[l.objectif.m] || ['', 1]; return h('li.' + (l.ok ? 'ok' : 'non'), icone(l.ok ? 'ok' : 'non', 18), h('div', h('strong', l.objectif.label), h('span.obtenu', ` Obtenu\u00a0: ${nb(l.valeur, U[1])}\u00a0${U[0]}`), h('p', l.objectif.pourquoi))); })),
          h('h3', 'Raisonnement'), riche(e.explication), rows.length ? [h('h3', 'Tes réglages et la proposition'), h('div.defile', h('table.tab', h('thead', h('tr', ['Paramètre', 'Toi', 'Proposition'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', rows.map((r) => h('tr', h('th', { scope: 'row' }, r[0]), h('td', r[1]), h('td', r[2]))))))] : null,
          h('p.aide', 'D’autres combinaisons peuvent atteindre les mêmes objectifs : seuls les résultats sont notés, et seule la première validation compte.'),
          h('div.rang', h('button.bouton', { type: 'button', onclick: () => { for (const [k, v] of Object.entries(s.reglages || {})) sim.e.s[k] = v; Object.assign(sim.e.p, s.patient || {}); sim.e.pinspReg = null; sim.e.majPatient(); sim.modifie(); sim.avancer(); sim._tout(); sim.el.scrollIntoView({ behavior: 'smooth' }); } }, 'Voir la proposition sur le ventilateur'), h('button.bouton.principal', { type: 'button', onclick: () => { P = fus(P, s.patient); R = Object.assign({}, R, s.reglages); i++; etape(); } }, i + 1 < n ? 'Étape suivante' : 'Voir la synthèse', icone('fleche', 16))));
        zc.focus({ preventScroll: true }); zc.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      UI.poser(z, h('section.carte.consigne', h('h1', e.titre), riche(e.consigne)), sim.el, h('div.barre-bas', b), zc);
    }
    function incident(e) {
      sim = new UI.Simulateur({ cas: true, profil: c.profil, patient: fus(P), reglages: Object.assign({}, R), incidents: { [e.incident]: true }, surGeste: (k, res) => geste(k, res) }); let rates = 0, fini = false; const zc = h('section.correction-cas', { hidden: true });
      function geste(k, res) { if (fini) return; if (e.attendus.includes(k) || res.length) { fini = true; const nt = rates === 0 ? 1 : rates === 1 ? 0.5 : 0.2; notes.push({ t: 'Incident', n: nt, x: VS.INCIDENTS[e.incident].nom }); message('Geste efficace.', 'ok'); sim.reveler(); zc.hidden = false; UI.poser(zc, h('h2', 'Résolu : ' + VS.INCIDENTS[e.incident].nom), h('p', rates ? `Gestes inutiles avant le bon : ${rates}.` : 'Bon geste du premier coup.'), h('h3', 'Raisonnement'), riche(e.explication), h('div.rang', suivant())); zc.scrollIntoView({ behavior: 'smooth' }); } else { rates++; message(VS.GESTES[k].retour + ' Aucune amélioration.', 'alerte'); } }
      sim.onglet = 'traitements'; sim._onglets(); UI.poser(z, h('section.carte.consigne', h('h1', 'Incident'), riche(e.texte), h('p.aide', 'Analyse les courbes, fais les pauses utiles, puis choisis un geste dans l’onglet Traitements.')), sim.el, zc);
    }
    function fin() {
      const m = notes.length ? notes.reduce((a, b) => a + b.n, 0) / notes.length : 1, d = Store.d.cas[c.id] || { m: 0, n: 0 }; d.n++; d.m = Math.max(d.m, m); d.t = Date.now(); Store.d.cas[c.id] = d; Store.sauver();
      UI.poser(z, h('header.page-tete', h('h1', c.titre), h('p.score', h('strong', Math.round(100 * m) + ' %'))), h('section.carte', h('h2', 'À retenir'), riche(c.synthese), h('p.source', 'Source : ' + c.source)), h('section.carte', h('h2', 'Ton parcours'), h('ul.barres', notes.map((x) => UI.barre(x.t + ' : ' + (x.x.length > 70 ? x.x.slice(0, 68) + '…' : x.x), x.n, Math.round(100 * x.n) + ' %')))), h('div.rang', h('a.bouton.principal', { href: '#/cas' }, 'Autres cas'), h('button.bouton', { type: 'button', onclick: () => UI.rafraichir() }, 'Recommencer')));
    }
    UI.poser(z, tete(), h('header.page-tete', h('div.q-tete', etiq(c.theme), etiq(NIV[c.niveau], 'douce'), c.horsCours ? etiq('Hors cours', 'hors') : null), h('h1', c.titre)), h('section.carte.histoire', riche(c.histoire)), h('div.barre-bas', h('button.bouton.principal.grand', { type: 'button', onclick: () => { i = 0; etape(); } }, 'Commencer le cas')));
  }
})();
