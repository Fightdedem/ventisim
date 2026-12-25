/* VentiSim — cas cliniques : histoire, QCM, réglages à adapter en autonomie, incidents, synthèse. */
(function () {
  'use strict';
  const VS = window.VS, UI = VS.UI, { h, vider, riche, nb, icone, Store, EnCours, etiq, NIV, message } = UI;
  const UNITES = { vtkg: ['mL/kg', 1], vt: ['mL', 0], fr: ['/min', 0], ve: ['L/min', 1], ppic: ['cmH2O', 0], pplat: ['cmH2O', 1], dp: ['cmH2O', 1], pep: ['cmH2O', 0], peptot: ['cmH2O', 1], pepi: ['cmH2O', 1], pmoy: ['cmH2O', 1], crs: ['mL/cmH2O', 0], res: ['cmH2O/L/s', 0], si: ['', 2], pm: ['J/min', 0], dpfr: ['', 0], ie: ['', 1], plEI: ['cmH2O', 1], plEE: ['cmH2O', 1], plRatio: ['cmH2O', 1], dpl: ['cmH2O', 1], plDyn: ['cmH2O', 1], pplEE: ['cmH2O', 1], fio2: ['%', 0], pao2: ['mmHg', 0], sao2: ['%', 0], spo2: ['%', 0], paco2: ['mmHg', 0], ph: ['', 2], hco3: ['mmol/L', 0], pf: ['', 0], etco2: ['mmHg', 0], shunt: ['%', 0], svo2: ['%', 0], vdvt: ['%', 0, 100], vr: ['', 2], co: ['L/min', 1], ic: ['L/min/m²', 1], pam: ['mmHg', 0], fc: ['/min', 0], pic: ['mmHg', 0], ppc: ['mmHg', 0], effort: ['cmH2O', 0], frNeurale: ['/min', 0], indexAsyn: ['%', 0], rsbi: ['', 0], recrCourant: ['', 2], aEE: ['', 2] };
  const TRT = { position: ['Position', { DD: 'décubitus dorsal', proclive: 'proclive', DV: 'décubitus ventral' }], humid: ['Humidification', { ECH: 'filtre échangeur', HC: 'humidificateur chauffant' }], curare: ['Curarisation', { true: 'oui', false: 'non' }], rass: ['RASS visé', null], norad: ['Noradrénaline', null], volemie: ['Volémie', null], beta2: ['Bronchodilatateurs', { true: 'oui', false: 'non' }], no: ['NO inhalé', { true: 'oui', false: 'non' }], sondeID: ['Sonde', null], temp: ['Température (°C)', null] };

  UI.pageCas = function (z, params) {
    const C = VS.CONTENU.cas; if (params.id) { const c = C.find((x) => x.id === params.id); if (c) return jouer(z, c); }
    const themes = ['Tous', ...new Set(C.map((c) => c.theme))]; let th = 'Tous'; const encours = Object.fromEntries(EnCours.liste().map((k) => [k.c.id, k.x])); const liste = h('div.grille-cas');
    const maj = () => UI.poser(vider(liste), ...C.filter((c) => th === 'Tous' || c.theme === th).map((c) => { const f = Store.d.cas[c.id], x = encours[c.id]; return h('a.carte.cas-carte', { href: '#/cas?id=' + c.id }, h('div.q-tete', etiq(c.theme), etiq(NIV[c.niveau], 'douce'), c.horsCours ? etiq('Hors cours', 'hors') : null, x ? etiq('En cours', 'encours') : null), h('h2', c.titre), h('p', c.resume), h('p.cas-pied', x ? h('strong', `Étape ${x.i + 1} sur ${c.etapes.length}`) : `${c.etapes.length} étapes · ${c.duree} min`, f ? h('span.fait', icone('ok', 14), `Meilleur score ${Math.round(100 * f.m)} %`) : null)); }));
    UI.poser(z, h('header.page-tete', h('h1', 'Cas cliniques'), h('p', 'Tu règles le ventilateur seul, tu valides, puis tu reçois la correction argumentée. Les objectifs ne sont dévoilés qu’à ce moment-là.')), h('div.puces', themes.map((t) => h('button.puce', { type: 'button', 'aria-pressed': String(t === th), onclick: (e) => { th = t; [...e.currentTarget.parentNode.children].forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget))); maj(); } }, t))), liste); maj();
  };

  function jouer(z, c) {
    let i = -1, sim = null, etatEtape = null, alerte = false, dernier = ''; const notes = [], sig = EnCours.empreinte(c); const P0 = VS.Patient.profil(c.profil); const fus = (a, b) => Object.assign({}, a, b || {}, { atcd: Object.assign({}, (a || {}).atcd, (b || {}).atcd) });
    const baseP = fus(P0, c.patient), baseR = Object.assign(VS.reglagesDepart(c.profil), c.reglages); let P = baseP, R = baseR; const n = c.etapes.length;
    const fermer = () => { if (sim) { sim.detruire(); sim = null; } };
    // --- sauvegarde : à chaque étape, réponse et validation, toutes les 10 secondes, et quand la page se cache ou se ferme
    const ouvert = () => i >= 0 && i < n;
    function garder() {
      if (!ouvert()) return false; const x = { v: 1, sig, i, notes, P, R, e: etatEtape ? etatEtape() : null }, trace = JSON.stringify(x);
      if (trace === dernier) return true; // rien de neuf : un onglet oublié n'écrase pas une progression plus récente
      const ok = EnCours.ecrire(c.id, Object.assign(x, { t: Date.now() })); if (ok) dernier = trace;
      if (!ok && !alerte) { alerte = true; message('Enregistrement impossible sur cet appareil : ce cas ne pourra pas être repris.', 'alerte'); } return ok;
    }
    const cache = () => { if (document.hidden) garder(); }, rythme = setInterval(garder, 10000); document.addEventListener('visibilitychange', cache); window.addEventListener('pagehide', garder);
    UI.nettoyage(() => { if (garder()) message(`Progression enregistrée : tu reprendras à l’étape ${i + 1}.`, 'ok'); clearInterval(rythme); document.removeEventListener('visibilitychange', cache); window.removeEventListener('pagehide', garder); fermer(); });
    const tete = () => h('div.barre-serie', h('a.bouton.discret', { href: '#/cas' }, icone('retour', 16), ouvert() ? 'Quitter' : 'Tous les cas'), h('progress', { max: String(n), value: String(Math.max(0, i)), 'aria-label': 'Progression dans le cas' }), h('span', i < 0 ? 'Présentation' : `Étape ${Math.min(i + 1, n)} / ${n}`));
    const histoire = (ouvert) => h('details.carte.histoire', { open: ouvert }, h('summary', 'Histoire du patient'), riche(c.histoire));
    const suivant = (t) => h('button.bouton.principal', { type: 'button', onclick: () => { i++; etape(); } }, t || (i + 1 < n ? 'Étape suivante' : 'Voir la synthèse'), icone('fleche', 16));
    /** Affiche l'étape i ; r : état enregistré de cette étape, en cas de reprise. */
    function etape(r) {
      etatEtape = null; fermer(); UI.poser(vider(z), tete()); window.scrollTo(0, 0); if (i >= n) return fin(); const e = c.etapes[i];
      UI.poser(z, i === 0 ? h('div.puces', etiq(c.titre)) : null, histoire(false), e.contexte ? h('section.carte.contexte', riche(e.contexte)) : null);
      if (e.type === 'qcm') {
        const q = UI.question(Object.assign({ cours: null, theme: null }, e), { choix: r ? r.choix : null, surChoix: () => garder() }); etatEtape = () => ({ choix: q.choix, valide: q.corrige });
        const b = h('button.bouton.principal', { type: 'button', onclick: () => { const k = q.correction(true); notes.push({ t: 'QCM', n: k.note, x: e.question.split('\n')[0] }); b.replaceWith(suivant()); garder(); } }, 'Valider ma réponse');
        UI.poser(z, q.el, h('div.barre-bas', b)); if (r && r.valide) { q.correction(false); b.replaceWith(suivant()); }
      } else if (e.type === 'incident') incident(e, r); else reglage(e, r);
      garder();
    }
    function reglage(e, r) {
      let inc = {}; if (e.depart) { P = fus(baseP, e.depart.patient); R = Object.assign({}, baseR, e.depart.reglages); inc = e.depart.incidents || {}; }
      const P1 = fus(P), R1 = Object.assign({}, R); sim = new UI.Simulateur({ cas: true, traitements: e.traitements, profil: c.profil, patient: P1, reglages: R1, incidents: inc, fievre: e.tempCible == null ? null : { depart: P1.temp, cible: e.tempCible }, reprise: r && r.sim });
      const zc = h('section.correction-cas', { hidden: true, tabindex: '-1' }); let essai = 0, valide = null; etatEtape = () => ({ sim: sim.instantane(), essai, valide });
      const b = h('button.bouton.principal.grand', { type: 'button', onclick: () => {
        const k = sim.e.copie(); k.p = fus(sim.e.p); k.majPatient(); const tout = k.equilibrer(), etat = {}; for (const m of ['ph', 'paco2', 'pao2', 'pplat', 'pam', ...e.objectifs.map((o) => o.m)]) etat[m] = tout[m];
        valide = { etat, s: Object.assign({}, sim.e.s), p: fus(sim.e.p) }; essai++; if (essai === 1) notes.push({ t: 'Réglage', n: VS.evaluer(etat, e.objectifs).score, x: e.titre }); corriger(); garder();
      } }, 'Valider mes réglages');
      /** Correction de la dernière validation, avec les réglages de ce moment-là. */
      function corriger() {
        const etat = valide.etat, ev = VS.evaluer(etat, e.objectifs); sim.reveler(); b.textContent = 'Valider à nouveau'; const s = e.solution || {}, rows = []; for (const [k, v] of Object.entries(s.reglages || {})) { const G = k === 'mode' ? { l: 'Mode' } : UI.REG[k] || { l: k === 'trigDebit' ? 'Trigger en débit' : k === 'trigPression' ? 'Trigger en pression' : k }; const f = (x) => (k === 'mode' ? UI.MODES[x].nom : typeof x === 'number' ? nb(x, G.d || 0) + ' ' + (G.u || '') : G.choix ? G.choix[x] : x); rows.push([G.l, f(valide.s[k]), f(v)]); }
        for (const [k, v] of Object.entries(s.patient || {})) { const T = TRT[k]; const f = (x) => (T[1] ? T[1][String(x)] : nb(x, k === 'norad' ? 2 : k === 'temp' ? 1 : 0)); rows.push([T[0], f(valide.p[k]), f(v)]); }
        const ok = ev.lignes.filter((l) => l.ok).length; zc.hidden = false;
        UI.poser(vider(zc), h('h2', ev.score >= 1 ? 'Tous les objectifs sont atteints' : `${ok} objectif${ok > 1 ? 's' : ''} sur ${ev.lignes.length}`), h('p.aide', `Valeurs obtenues avec tes réglages après 30 minutes. pH ${nb(etat.ph, 2)}, PaCO2 ${nb(etat.paco2)} mmHg, PaO2 ${nb(etat.pao2)} mmHg, Pplat ${nb(etat.pplat)} cmH2O, PAM ${nb(etat.pam)} mmHg.`),
          h('ul.objectifs', ev.lignes.map((l) => { const U = UNITES[l.objectif.m] || ['', 1]; return h('li.' + (l.ok ? 'ok' : 'non'), icone(l.ok ? 'ok' : 'non', 18), h('div', h('strong', l.objectif.label), h('span.obtenu', ` Obtenu\u00a0: ${nb(l.valeur == null ? null : l.valeur * (U[2] || 1), U[1])}\u00a0${U[0]}`), h('p', l.objectif.pourquoi))); })),
          h('h3', 'Raisonnement'), riche(e.explication), rows.length ? [h('h3', 'Tes réglages et la proposition'), h('div.defile', h('table.tab', h('thead', h('tr', ['Paramètre', 'Toi', 'Proposition'].map((t) => h('th', { scope: 'col' }, t)))), h('tbody', rows.map((r) => h('tr', h('th', { scope: 'row' }, r[0]), h('td', r[1]), h('td', r[2]))))))] : null,
          h('p.aide', 'D’autres combinaisons peuvent atteindre les mêmes objectifs : seuls les résultats sont notés, et seule la première validation compte.'),
          h('div.rang', h('button.bouton', { type: 'button', onclick: () => { for (const [k, v] of Object.entries(s.reglages || {})) sim.e.s[k] = v; Object.assign(sim.e.p, s.patient || {}); sim.e.pinspReg = null; sim.e.majPatient(); sim.modifie(); sim.avancer(); sim._tout(); sim.el.scrollIntoView({ behavior: 'smooth' }); } }, 'Voir la proposition sur le ventilateur'), h('button.bouton.principal', { type: 'button', onclick: () => { P = fus(P, s.patient); R = Object.assign({}, R, s.reglages); i++; etape(); } }, i + 1 < n ? 'Étape suivante' : 'Voir la synthèse', icone('fleche', 16))));
        zc.focus({ preventScroll: true }); zc.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      UI.poser(z, h('section.carte.consigne', h('h1', e.titre), riche(e.consigne)), sim.el, h('div.barre-bas', b), zc); if (r) { essai = r.essai; valide = r.valide; if (valide) corriger(); }
    }
    function incident(e, r) {
      sim = new UI.Simulateur({ cas: true, profil: c.profil, patient: fus(P), reglages: Object.assign({}, R), incidents: { [e.incident]: true }, surGeste: (k, res) => geste(k, res), reprise: r && r.sim }); let rates = r ? r.rates : 0, fini = false; const zc = h('section.correction-cas', { hidden: true }); etatEtape = () => ({ sim: sim.instantane(), rates, fini });
      function geste(k, res) { if (fini) return; if (e.attendus.includes(k) || res.length) { const nt = rates === 0 ? 1 : rates === 1 ? 0.5 : 0.2; notes.push({ t: 'Incident', n: nt, x: VS.INCIDENTS[e.incident].nom }); message('Geste efficace.', 'ok'); resolu(); } else { rates++; message(VS.GESTES[k].retour + ' Aucune amélioration.', 'alerte'); } garder(); }
      function resolu() { fini = true; sim.reveler(); zc.hidden = false; UI.poser(zc, h('h2', 'Résolu : ' + VS.INCIDENTS[e.incident].nom), h('p', rates ? `Gestes inutiles avant le bon : ${rates}.` : 'Bon geste du premier coup.'), h('h3', 'Raisonnement'), riche(e.explication), h('div.rang', suivant())); zc.scrollIntoView({ behavior: 'smooth' }); }
      sim.onglet = 'traitements'; sim._onglets(); UI.poser(z, h('section.carte.consigne', h('h1', 'Incident'), riche(e.texte), h('p.aide', 'Analyse les courbes, fais les pauses utiles, puis choisis un geste dans l’onglet Traitements.')), sim.el, zc); if (r && r.fini) resolu();
    }
    function fin() {
      EnCours.oter(c.id); const m = notes.length ? notes.reduce((a, b) => a + b.n, 0) / notes.length : 1, d = Store.d.cas[c.id] || { m: 0, n: 0 }; d.n++; d.m = Math.max(d.m, m); d.t = Date.now(); Store.d.cas[c.id] = d; Store.sauver();
      UI.poser(z, h('header.page-tete', h('h1', c.titre), h('p.score', h('strong', Math.round(100 * m) + ' %'))), h('section.carte', h('h2', 'À retenir'), riche(c.synthese), h('p.source', 'Source : ' + c.source)), h('section.carte', h('h2', 'Ton parcours'), h('ul.barres', notes.map((x) => UI.barre(x.t + ' : ' + (x.x.length > 70 ? x.x.slice(0, 68) + '…' : x.x), x.n, Math.round(100 * x.n) + ' %')))), h('div.rang', h('a.bouton.principal', { href: '#/cas' }, 'Autres cas'), h('button.bouton', { type: 'button', onclick: () => UI.rafraichir() }, 'Recommencer')));
    }
    function reprendre(x) {
      i = x.i; notes.push(...x.notes); P = x.P; R = x.R;
      try { etape(x.e); } catch (err) { console.error(err); i = -1; EnCours.oter(c.id); message('Sauvegarde illisible : ce cas reprend au début.', 'alerte'); UI.rafraichir(); }
    }
    const brut = EnCours.tous()[c.id], sauve = EnCours.lire(c), debut = () => { i = 0; etape(); };
    const quand = (t) => { const d = new Date(t); return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' }) + ' à ' + d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
    UI.poser(z, tete(), h('header.page-tete', h('div.q-tete', etiq(c.theme), etiq(NIV[c.niveau], 'douce'), c.horsCours ? etiq('Hors cours', 'hors') : null), h('h1', c.titre)), sauve ? h('section.encart.ok.reprise', h('div', h('strong', `Tu en étais à l’étape ${sauve.i + 1} sur ${n}`), h('p', `Enregistré le ${quand(sauve.t)}.`)), h('div.rang',
        h('button.bouton', { type: 'button', onclick: () => { if (confirm('Recommencer ce cas au début ? Ta progression en cours sera effacée.')) debut(); } }, 'Recommencer'), h('button.bouton.principal', { type: 'button', onclick: () => reprendre(sauve) }, 'Reprendre', icone('fleche', 16)))) : null,
      h('section.carte.histoire', riche(c.histoire)), sauve ? null : [h('div.barre-bas', h('button.bouton.principal.grand', { type: 'button', onclick: debut }, 'Commencer le cas')),
        h('p.aide.note-sauve', brut ? 'Ce cas a été modifié depuis ta dernière visite : il reprend au début.' : 'Ta progression s’enregistre toute seule sur cet appareil : tu peux quitter le cas et le reprendre plus tard.')]);
  }
})();
