/* VentiSim — composant simulateur : écran du ventilateur, réglages, manœuvres, patient, gaz du sang, incidents. */
(function () {
  'use strict';
  const VS = window.VS, UI = VS.UI, { h, vider, nb, icone, message, fenetre, Store } = UI;

  const MODES = {
    VAC: { nom: 'VAC', long: 'Volume assisté contrôlé', txt: 'Le volume courant et le débit sont imposés, la pression dépend du patient. Chaque effort détecté déclenche un cycle complet.', r: ['vt', 'fr', 'debit', 'tplat', 'pep', 'fio2'], plus: ['forme', 'trig', 'pmax'] },
    VPC: { nom: 'VPC', long: 'Pression assistée contrôlée', txt: 'La pression et le temps inspiratoire sont imposés, le volume dépend de la mécanique et de l’effort du patient.', r: ['pinsp', 'ti', 'fr', 'pente', 'pep', 'fio2'], plus: ['trig', 'pmax'] },
    VCRP: { nom: 'VCRP', long: 'Volume contrôlé à régulation de pression', txt: 'Cycles en pression dont le niveau est ajusté cycle après cycle pour atteindre le volume cible (noms commerciaux : PRVC, Autoflow, VC+).', r: ['vt', 'ti', 'fr', 'pente', 'pep', 'fio2'], plus: ['trig', 'pmax'] },
    AI: { nom: 'AI-PEP', long: 'Aide inspiratoire', txt: 'Le patient déclenche chaque cycle. La machine l’aide par une pression constante et arrête l’insufflation quand le débit chute.', r: ['ai', 'pente', 'cyclage', 'pep', 'fio2'], plus: ['trig', 'timax', 'apnee', 'pmax'] },
    VSPEP: { nom: 'VS-PEP', long: 'Ventilation spontanée avec PEP', txt: 'Aucune aide pendant l’inspiration, seule une pression positive continue est maintenue. Utile pour l’épreuve de sevrage.', r: ['pep', 'fio2'], plus: ['trig', 'apnee'] },
    VNI: { nom: 'VNI', long: 'Ventilation non invasive', txt: 'Aide inspiratoire au masque avec compensation des fuites. Choisir l’interface « masque » dans les traitements.', r: ['ai', 'pente', 'cyclage', 'timax', 'pep', 'fio2'], plus: ['trig', 'apnee', 'pmax'] },
  };
  const REG = {
    vt: { n: 'VT', l: 'Volume courant', u: 'mL', d: 0, s: (e) => nb(e.s.vt / e.d.ppt, 1) + ' mL/kg' },
    fr: { n: 'FR', l: 'Fréquence respiratoire', u: '/min', d: 0, s: (e) => { const ti = tInsp(e); return ti ? 'I/E 1:' + nb((60 / e.s.fr - ti) / ti, 1) : ''; } },
    debit: { n: 'Débit', l: 'Débit inspiratoire', u: 'L/min', d: 0, s: (e) => 'Ti ' + nb(tInsp(e), 2) + ' s' },
    tplat: { n: 'T plateau', l: 'Pause télé-inspiratoire', u: 's', d: 1 },
    pep: { n: 'PEP', l: 'Pression expiratoire positive', u: 'cmH2O', d: 0 },
    fio2: { n: 'FiO2', l: 'Fraction inspirée en oxygène', u: '%', d: 0 },
    pinsp: { n: 'P insp', l: 'Pression inspiratoire au-dessus de la PEP', u: 'cmH2O', d: 0, s: (e) => 'max ' + nb(e.s.pep + e.s.pinsp) },
    ti: { n: 'Ti', l: 'Temps inspiratoire', u: 's', d: 2, s: (e) => 'I/E 1:' + nb((60 / e.s.fr - e.s.ti) / e.s.ti, 1) },
    pente: { n: 'Pente', l: 'Temps de montée en pression', u: 's', d: 2 },
    ai: { n: 'AI', l: 'Niveau d’aide au-dessus de la PEP', u: 'cmH2O', d: 0 },
    cyclage: { n: 'Cyclage', l: 'Trigger expiratoire (part du débit de pointe)', u: '%', d: 0 },
    timax: { n: 'Ti max', l: 'Temps inspiratoire maximal', u: 's', d: 1 },
    apnee: { n: 'Apnée', l: 'Délai avant ventilation d’apnée', u: 's', d: 0 },
    pmax: { n: 'P max', l: 'Pression maximale (alarme haute)', u: 'cmH2O', d: 0 },
    forme: { n: 'Forme', l: 'Forme du débit', choix: { carre: 'Carré', decel: 'Décélérant' } },
    trig: { n: 'Trigger', l: 'Déclenchement', special: true },
  };
  function tInsp(e) { const s = e.s; return s.mode === 'VAC' ? s.vt / 1000 / (s.debit / 60 * (s.forme === 'decel' ? 0.625 : 1)) + s.tplat : ['VPC', 'VCRP'].includes(s.mode) ? s.ti : null; }
  const ALARMES = { pmax: ['haute', 'Pression haute : cycle interrompu'], deconnexion: ['haute', 'Circuit déconnecté'], apnee: ['haute', 'Apnée : ventilation de secours'], vteMin: ['haute', 'Volume expiré bas'], vmMin: ['haute', 'Ventilation minute basse'], vteMax: ['moyenne', 'Volume expiré élevé'], vmMax: ['moyenne', 'Ventilation minute élevée'], frMax: ['moyenne', 'Fréquence élevée'], fuite: ['moyenne', 'Fuite importante'] };

  // --- éditeur du patient
  const ATCD = { bpco: 'BPCO', asthme: 'Asthme', tabac: 'Tabac', fibrose: 'Fibrose pulmonaire', insuffCardiaque: 'Insuffisance cardiaque', htap: 'HTAP', hta: 'HTA', fop: 'Foramen ovale perméable', insuffRenale: 'Insuffisance rénale', cirrhose: 'Cirrhose', neuromusculaire: 'Maladie neuromusculaire', grossesse: 'Grossesse' };
  const CHAMPS = [
    ['Poumon', [['aere', 'Poumon aéré', 0.1, 1, 0.01, '%', 100], ['recrutable', 'Poumon recrutable', 0, 0.6, 0.01, '%', 100], ['raw', 'Résistance des voies aériennes', 1, 50, 1, 'cmH2O/L/s'], ['pcrit', 'Limitation du débit expiratoire', 0, 14, 1, 'cmH2O'], ['aop', 'Pression d’ouverture des voies aériennes (AOP)', 0, 20, 1, 'cmH2O'], ['vdAlv', 'Espace mort alvéolaire', 0, 0.6, 0.01, '%', 100], ['vqBas', 'Territoires à bas VA/Q', 0, 0.4, 0.01, '%', 100], ['shuntSup', 'Shunt supplémentaire', 0, 0.4, 0.01, '%', 100]]],
    ['Paroi et abdomen', [['paroi', 'Compliance de la paroi thoracique', 0.4, 1.3, 0.05, '% de la normale', 100], ['pia', 'Pression intra-abdominale', 3, 30, 1, 'mmHg']]],
    ['Métabolisme et sang', [['temp', 'Température', 33, 41, 0.1, '°C', 1, 1], ['hb', 'Hémoglobine', 5, 18, 0.5, 'g/dL', 1, 1], ['hco3', 'Bicarbonates de base', 10, 42, 1, 'mmol/L']]],
    ['Cœur et circulation', [['fevg', 'FEVG', 15, 70, 1, '%'], ['volemie', 'Volémie', -2, 2, 0.5, '(0 = normale)', 1, 1], ['vasoplegie', 'Vasoplégie (sepsis)', 0, 1, 0.05, '%', 100]]],
    ['Muscles et cerveau', [['forceMusc', 'Pression inspiratoire maximale', 10, 120, 5, 'cmH2O'], ['pic0', 'Pression intracrânienne de base', 5, 35, 1, 'mmHg']]],
  ];

  class Simulateur {
    constructor(o) {
      this.o = Object.assign({ profil: 'sdra-modere' }, o || {}); this.vitesse = 1; this.marche = true; this.min = 0; this.gazo = []; this.actif = null; this.onglet = this.o.cas ? 'gaz' : 'patient';
      this.el = h('div.sim'); const r = this.o.reprise; this.charger(this.o.profil, r ? r.p : this.o.patient, r ? r.s : this.o.reglages, r ? r.ev : this.o.incidents);
      this._monter(); if (r) this._reprendre(r); this._boucle = this._boucle.bind(this); this.raf = requestAnimationFrame(this._boucle);
    }
    /** En cas clinique, aucun indice avant la première validation. */
    get discret() { return !!this.o.cas && !this.o.corrige; }
    reveler() { if (this.o.corrige) return; this.o.corrige = true; this._reglages(); this._onglets(); this.vEls = null; this._valeurs(); }
    // ---------- état
    charger(profil, patient, reglages, incidents) {
      const base = (VS.Patient.PROFILS.find((p) => p.id === profil) || {}).patient || {};
      const p = VS.Patient.creer(Object.assign({}, base, patient || {}, { atcd: Object.assign({}, base.atcd, (patient || {}).atcd) }));
      this.profil = profil; this.e = new VS.Moteur(p, Object.assign(VS.reglagesDepart(profil), reglages || {}));
      if (incidents) { for (const k of Object.keys(incidents)) VS.INCIDENTS[k] ? Object.assign(this.e.ev, VS.INCIDENTS[k].ev) : (this.e.ev[k] = incidents[k]); this.e.majPatient(); }
      this.e.equilibrer(); this.tModif = this.e.t; this.gazo = []; this.min = 0; this.surprise = null;
      this.e.surManoeuvre = (t, m) => this._finManoeuvre(t, m);
      if (this.ondes) { this._remplir(); this._tout(); }
    }
    /** Tout ce qu'il faut pour retrouver le patient plus tard : réglages, traitements, incidents, poumon recruté, gaz et mesures encore valables. */
    instantane() {
      const e = this.e, man = {}, ev = {}; for (const k of ['pplat', 'peptot', 'pocc', 'p01']) if (e.man[k] && e.man[k].t >= this.tModif) man[k] = e.man[k].v; for (const k of Object.keys(e.ev)) if (e.ev[k]) ev[k] = e.ev[k];
      return JSON.parse(JSON.stringify({ p: e.p, s: e.s, ev, x: Array.from(e.x, (v) => Math.round(v * 1e4) / 1e4), g: e.g, h: e.h, stim: e.stim, pinsp: e.pinspReg, man, min: this.min, gazo: this.gazo }));
    }
    /** Repart d'un instantané : le calcul de départ amène à l'équilibre, on remet donc ensuite le poumon et les gaz de l'instant quitté. */
    _reprendre(r) {
      const e = this.e, gaz = () => { Object.assign(e.g, r.g); Object.assign(e.h, r.h); if (r.stim != null) e.stim = r.stim; };
      e.x.set(r.x); if (r.pinsp != null) e.pinspReg = r.pinsp; gaz(); this._remplir(); gaz(); e._gazInstant(1e-6);
      this.tModif = e.t; for (const k of Object.keys(r.man)) e.man[k] = { v: r.man[k], t: e.t }; this.min = r.min; this.gazo = r.gazo; this._tout();
    }
    /** Calcule les 12 dernières secondes pour que l'écran soit plein dès l'ouverture. */
    _remplir() { this.ondes.vider(); for (let i = 1; i <= 2400; i++) { this.e.pas(VS.DT); if (i % 3 === 0) this.ondes.ajouter(this.e); } }
    modifie() { this.tModif = this.e.t; }
    regler(k, v) { const L = VS.LIMITES[k]; if (L) { v = Math.min(L[1], Math.max(L[0], v)); v = Math.round(v / L[2]) * L[2]; v = Math.round(v * 1000) / 1000; } if (this.e.s[k] === v) return; this.e.s[k] = v; if (k === 'mode' || k === 'vt') this.e.pinspReg = null; this.modifie(); this._reglages(); }
    patient(k, v) { this.e.p[k] = v; this.e.majPatient(); this.modifie(); if (this.o.surPatient) this.o.surPatient(); }

    // ---------- boucle
    _boucle(t) {
      if (this.mort) return; this.raf = requestAnimationFrame(this._boucle);
      const dt = Math.min(0.1, (t - (this.tp || t)) / 1000); this.tp = t;
      if (this.marche && !document.hidden) {
        this.reste = (this.reste || 0) + dt * this.vitesse; let i = 0;
        while (this.reste >= VS.DT) { this.e.pas(VS.DT); this.reste -= VS.DT; if (++i % 3 === 0) this.ondes.ajouter(this.e); }
        this.min += (dt * this.vitesse * this.e.accelCO2) / 60;
      }
      this.ondes.dessiner(); if (this.onglet === 'poumon' && this.poumon) this.poumon.dessiner(this.e);
      if (t - (this.tv || 0) > 250) { this.tv = t; this._valeurs(); this._alarmes(); this._ongletVif(); }
    }
    detruire() { this.mort = true; cancelAnimationFrame(this.raf); this.ondes.detruire(); if (this.poumon) this.poumon.detruire(); }

    // ---------- construction
    _monter() {
      this.ondes = new UI.Ondes({ series: this.e.p.peso ? ['paw', 'q', 'v', 'peso'] : ['paw', 'q', 'v'] });
      this.zVal = h('div.valeurs'); this.zAl = h('div.alarmes', { role: 'status', 'aria-live': 'polite' }); this.zReg = h('div.reglages'); this.zAct = h('div.reglage-actif', { hidden: true }); this.zOng = h('div.onglets', { role: 'tablist', 'aria-label': 'Panneaux' }); this.zPan = h('div.panneau', { role: 'tabpanel' }); this.zTete = h('div.sim-tete');
      this.zMan = h('div.manoeuvres', { role: 'group', 'aria-label': 'Manœuvres' });
      this.el.append(this.zTete, h('div.sim-grille', h('div.machine', h('div.ecran', this.zAl, h('div.ecran-corps', this.ondes.el, this.zVal)), this.zReg, this.zAct, this.zMan), h('div.cote', this.zOng, this.zPan)));
      this.el.classList.toggle('avec-peso', !!this.e.p.peso); this._remplir(); this._tout();
    }
    _tout() { this._tete(); this._reglages(); this._manoeuvres(); this._onglets(); this._valeurs(); this._alarmes(); }
    _tete() {
      const e = this.e, p = e.p;
      this.zNom = h('div.sim-nom', h('strong', p.nom), h('span', `${p.sexe === 'F' ? 'Femme' : 'Homme'}, ${p.age} ans, ${p.taille} cm, ${p.poids} kg` + (this.o.cas ? '' : ` · poids prédit ${nb(e.d.ppt)} kg · IMC ${nb(e.d.imc)}`)));
      const bP = h('button.bouton.discret', { type: 'button', onclick: () => { this.marche = !this.marche; this._tete(); } }, icone(this.marche ? 'pause' : 'lecture', 16), this.marche ? 'Figer' : 'Reprendre');
      this.zTemps = h('span.temps', { title: 'Le métabolisme est accéléré : 1 seconde affichée vaut environ 20 secondes pour les gaz du sang.' });
      UI.poser(vider(this.zTete), this.zNom, h('div.sim-cmd', this.zTemps, bP, h('button.bouton.discret', { type: 'button', title: 'Amène les gaz du sang à l’équilibre', onclick: () => this.avancer() }, icone('horloge', 16), 'Avancer de 30 min')));
      this._temps();
    }
    _temps() { if (this.zTemps) this.zTemps.textContent = 'T + ' + (this.min < 60 ? Math.floor(this.min) + ' min' : Math.floor(this.min / 60) + ' h ' + String(Math.floor(this.min % 60)).padStart(2, '0')); }
    avancer() { this.e.occl = null; this.e.demandeOccl = null; this.e.equilibrer(); this.min += 30; this._remplir(); this._valeurs(); this._temps(); message('30 minutes plus tard : les gaz du sang sont à l’équilibre.'); }

    // ---------- réglages
    _reglages() {
      const e = this.e, s = e.s, M = MODES[s.mode];
      const bt = (k) => { const R = REG[k]; let v, u = R.u, sous = R.s && !(k === 'vt' && this.discret) ? R.s(e) : '';
        if (k === 'trig') { v = s.trigType === 'debit' ? nb(s.trigDebit, 1) : nb(s.trigPression, 1); u = s.trigType === 'debit' ? 'L/min' : 'cmH2O'; } else if (R.choix) { v = R.choix[s[k]]; u = ''; } else v = nb(s[k], R.d);
        return h('button.reg' + (this.actif === k ? '.actif' : '') + (R.choix ? '.texte' : ''), { type: 'button', title: R.l, 'aria-expanded': this.actif === k ? 'true' : 'false', 'aria-label': `${R.l} : ${v} ${u || ''}`, onclick: () => { this.actif = this.actif === k ? null : k; this._reglages(); if (this.actif) { const c = this.zAct.querySelector('input,button'); if (c) c.focus({ preventScroll: true }); } } }, h('span.reg-n', R.n), h('span.reg-v', v), h('span.reg-u', sous || u || '')); };
      UI.poser(vider(this.zReg), h('button.reg.mode', { type: 'button', 'aria-label': 'Mode ventilatoire : ' + M.long, onclick: () => this._choixMode() }, h('span.reg-n', 'Mode'), h('span.reg-v', M.nom), h('span.reg-u', 'Changer')), ...M.r.map(bt), ...M.plus.map(bt), h('button.reg.texte', { type: 'button', 'aria-label': 'Seuils des alarmes', onclick: () => this._seuils() }, h('span.reg-n', 'Alarmes'), h('span.reg-v', 'Seuils'), h('span.reg-u', '')));
      this._actif();
    }
    _actif() {
      const k = this.actif, s = this.e.s, M = MODES[s.mode];
      if (!k || !(M.r.includes(k) || M.plus.includes(k))) { this.actif = null; this.zAct.hidden = true; this.kAct = null; return; }
      this.zAct.hidden = false; const ferme = () => h('button.rond.ra-ferme', { type: 'button', 'aria-label': 'Fermer ce réglage', onclick: () => { this.actif = null; this._reglages(); } }, icone('non', 16));
      if (k === 'trig' || REG[k].choix) {
        this.kAct = null; vider(this.zAct);
        if (REG[k].choix) this.zAct.append(h('span.ra-nom', REG[k].l), segment(REG[k].choix, s[k], (v) => this.regler(k, v)));
        else { const kk = s.trigType === 'debit' ? 'trigDebit' : 'trigPression'; this.zAct.append(h('span.ra-nom', 'Déclenchement'), segment({ debit: 'En débit', pression: 'En pression' }, s.trigType, (v) => { s.trigType = v; this.modifie(); this._reglages(); }), this._curseur(kk, s.trigType === 'debit' ? 'Seuil (L/min)' : 'Seuil (cmH2O sous la PEP)')); }
        this.zAct.append(ferme()); return;
      }
      if (this.kAct === k) { this.majC && this.majC(); return; }
      this.kAct = k; UI.poser(vider(this.zAct), h('span.ra-nom', REG[k].l + (REG[k].u ? ' (' + REG[k].u + ')' : '')), this._curseur(k, REG[k].l), ferme());
    }
    _curseur(k, nom) {
      const L = VS.LIMITES[k], s = this.e.s, d = L[2] < 0.1 ? 2 : L[2] < 1 ? 1 : 0;
      const inp = h('input', { type: 'range', min: String(L[0]), max: String(L[1]), step: String(L[2]), 'aria-label': nom, oninput: () => this.regler(k, Number(inp.value)) }); inp.value = s[k];
      const val = h('output.ra-val', nb(s[k], d)); const pas = (x) => this.regler(k, this.e.s[k] + x * L[2]);
      this.majC = () => { inp.value = this.e.s[k]; val.textContent = nb(this.e.s[k], d); };
      return h('div.ra-cmd', h('button.rond', { type: 'button', 'aria-label': 'Diminuer ' + nom, onclick: () => pas(-1) }, icone('moins', 18)), inp, h('button.rond', { type: 'button', 'aria-label': 'Augmenter ' + nom, onclick: () => pas(1) }, icone('plus', 18)), val);
    }
    _seuils() {
      const s = this.e.s, l = [['pmax', 'Pression maximale', 'cmH2O'], ['vteMin', 'Volume expiré minimal', 'mL'], ['vteMax', 'Volume expiré maximal', 'mL'], ['vmMin', 'Ventilation minute minimale', 'L/min'], ['vmMax', 'Ventilation minute maximale', 'L/min'], ['frMax', 'Fréquence maximale', '/min'], ['apnee', 'Délai d’apnée', 's']];
      fenetre('Seuils des alarmes', [h('p.aide', 'La pression maximale coupe l’insufflation quand elle est atteinte : le volume réglé n’est alors plus délivré.'), ...l.map(([k, n, u]) => { const L = VS.LIMITES[k], d = L[2] < 1 ? 1 : 0, o = h('output', nb(s[k], d) + ' ' + u), i = h('input', { type: 'range', min: String(L[0]), max: String(L[1]), step: String(L[2]), 'aria-label': n, oninput: () => { this.regler(k, Number(i.value)); o.textContent = nb(s[k], d) + ' ' + u; } }); i.value = s[k]; return h('label.curseur', h('span', n), o, i); })]);
    }
    _choixMode() {
      const f = fenetre('Mode ventilatoire', h('div.liste-modes', Object.entries(MODES).map(([k, M]) => h('button.choix-mode' + (k === this.e.s.mode ? '.actif' : ''), { type: 'button', onclick: () => { this.regler('mode', k); f.close(); if (['AI', 'VSPEP', 'VNI'].includes(k) && (this.e.p.curare || this.e.p.rass <= -4)) message('Patient sans effort respiratoire : seule la ventilation d’apnée le ventilera.', 'alerte'); } }, h('strong', M.nom + ' · ' + M.long), h('span', M.txt)))));
    }

    // ---------- manœuvres
    _manoeuvres() {
      const b = (t, f, titre) => h('button.bouton', { type: 'button', title: titre, onclick: f }, t);
      UI.poser(vider(this.zMan), 
        b('Pause inspiratoire', () => this._pause('insp'), 'Mesure la pression de plateau'), b('Pause expiratoire', () => this._pause('exp'), 'Mesure la PEP totale, ou l’effort si le patient est actif'),
        b('Courbe pression-volume', () => this._courbePV(), 'Insufflation lente de 0 à 40 cmH2O'), h('button.bouton.principal', { type: 'button', onclick: () => this.prelever() }, icone('goutte', 16), 'Gaz du sang'));
    }
    _pause(t) { if (!this.marche) { this.marche = true; this._tete(); } if (this.e.ev.deconnexion) return message('Circuit déconnecté : manœuvre impossible.', 'alerte'); t === 'insp' ? this.e.pauseInsp() : this.e.pauseExp(this.e.p.curare ? 3 : 4); message(t === 'insp' ? 'Pause inspiratoire au prochain cycle…' : 'Pause expiratoire à la fin de l’expiration…'); }
    _finManoeuvre(t, m) {
      const e = this.e;
      if (t === 'insp') message(`Pression de plateau : ${nb(m.pplat.v, 1)} cmH2O`);
      else { const pi = m.peptot.v - e.s.pep; message(`PEP totale : ${nb(m.peptot.v, 1)} cmH2O (PEP intrinsèque ${nb(Math.max(0, pi), 1)})`); if (m.pocc && m.pocc.t === e.t) message(`Effort pendant l’occlusion : Pocc ${nb(-m.pocc.v, 1)} cmH2O, P0.1 ${nb(m.p01.v, 1)} cmH2O`); }
      this._valeurs(); if (this.onglet === 'mecanique') this._panneau();
    }
    mesures() {
      const e = this.e, m = e.m, frais = (x) => x && x.t >= this.tModif; const man = e.man;
      let pplat = null, pplatSrc = null; if (frais(man.pplat)) { pplat = man.pplat.v; pplatSrc = 'pause'; } else if (m.pauseMes != null) { pplat = m.pauseMes; pplatSrc = 'auto'; }
      const peptot = frais(man.peptot) ? man.peptot.v : null; const base = peptot == null ? e.s.pep : peptot;
      const dp = pplat == null ? null : pplat - base; const vt = m.vt;
      return { pplat, pplatSrc, peptot, pepi: peptot == null ? null : Math.max(0, peptot - e.s.pep), dp, dpSrc: peptot == null ? 'PEP réglée' : 'PEP totale', crs: dp > 0.5 ? vt / dp : null, res: m.res != null && pplat != null ? Math.max(0, (m.ppic - pplat) / (e.s.debit / 60)) : null, si: m.si, pocc: frais(man.pocc) ? man.pocc.v : null, p01: frais(man.p01) ? man.p01.v : null };
    }
    prelever() {
      const e = this.e, g = e.gds; this.gazo.unshift({ min: this.min, ph: g.ph, paco2: g.paco2, pao2: g.pao2, hco3: g.hco3, sao2: 100 * g.sao2, pf: g.pf, fio2: e.s.fio2, pep: e.s.pep, svo2: 100 * g.svo2 }); if (this.gazo.length > 6) this.gazo.pop();
      this.onglet = 'gaz'; this._onglets(); if (window.innerWidth < 1000) this.zOng.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    _courbePV() {
      const e = this.e; if (!e.p.curare && e._commande().fr > 0) return message('Patient actif : la courbe n’est interprétable que chez un patient sans effort.', 'alerte');
      const pv = e.courbePV(40, 0); fenetre('Courbe pression-volume à débit lent', [UI.traceXY([{ nom: 'Insufflation', c: UI.COUL.paw, pts: pv.ins }, { nom: 'Déflation', c: UI.COUL.v, pts: pv.exp }], { x: 'Pression (cmH2O)', y: 'Volume au-dessus de la CRF (mL)', vx: e.s.pep, vxNom: 'PEP réglée' }),
        h('p.aide', pv.aop > 0 ? `Aucun volume n’entre avant ${nb(pv.aop)} cmH2O : c’est la pression d’ouverture des voies aériennes (AOP). Une PEP inférieure laisse les voies aériennes se fermer à chaque expiration.` : 'Le volume entre dès le début de l’insufflation : pas de fermeture complète des voies aériennes.'),
        h('p.aide', 'L’écart entre les deux courbes à une même pression traduit le volume recruté pendant l’insufflation et maintenu pendant la déflation. L’aplatissement en haut de la courbe traduit la surdistension.')], { large: true });
    }

    // ---------- valeurs mesurées
    _valeurs() {
      const e = this.e, m = e.m, x = this.mesures(), g = e.g, k = e.h; if (!m.t) return;
      const L = [
        ['Ppic', nb(m.ppic), 'cmH2O'], ['Pplat', nb(x.pplat), x.pplat == null ? 'à mesurer' : 'cmH2O'], ['PEP totale', nb(x.peptot, 1), x.peptot == null ? 'à mesurer' : 'cmH2O'], ['ΔP', nb(x.dp), x.dp == null ? 'cmH2O' : x.dpSrc],
        ['VT expiré', nb(m.vte), this.discret ? 'mL' : nb(m.vte / e.d.ppt, 1) + ' mL/kg'], ['FR', nb(m.fr), '/min'], ['Vent. minute', nb(m.ve, 1), 'L/min'],
        ['SpO2', e.h.co < 1 ? '—' : nb(Math.min(100, g.spo2)), '%', 'pat', g.spo2 < 88], ['EtCO2', nb(e.gds.etco2), 'mmHg', 'pat'], ['PAM', nb(k.pam), 'mmHg', 'pat', k.pam < 60], ['FC', nb(k.fc), '/min', 'pat'],
      ];
      if (e.p.htic) L.push(['PIC', nb(k.pic), 'mmHg', 'pat', k.pic > 22], ['PPC', nb(k.ppc), 'mmHg', 'pat', k.ppc < 60]);
      if (!this.vEls || this.vEls.length !== L.length) { vider(this.zVal); this.vEls = L.map((l) => { const a = h('span.val-v'), b = h('span.val-u'); const el = h('div.val' + (l[3] ? '.pat' : ''), h('span.val-n', l[0]), a, b); this.zVal.append(el); return { a, b, el }; }); }
      L.forEach((l, i) => { const v = this.vEls[i]; if (v.a.textContent !== l[1]) v.a.textContent = l[1]; if (v.b.textContent !== l[2]) v.b.textContent = l[2]; v.el.classList.toggle('critique', !!l[4]); });
      this._temps();
    }
    _alarmes() {
      const a = this.e.alarmes.filter((z) => ALARMES[z.id]).sort((p, q) => (ALARMES[p.id][0] === 'haute' ? 0 : 1) - (ALARMES[q.id][0] === 'haute' ? 0 : 1));
      const sig = a.map((z) => z.id).join(); if (sig === this.sigA) return; this.sigA = sig;
      vider(this.zAl); if (a.length) this.zAl.append(...a.slice(0, 3).map((z) => h('span.alarme.' + ALARMES[z.id][0], icone('alerte', 15), ALARMES[z.id][1]))); else this.zAl.append(h('span.calme', MODES[this.e.s.mode].long));
      this.zAl.append(h('button.vue', { type: 'button', 'aria-pressed': String(!!this.ondes.boucles), onclick: () => { this.ondes.boucles = !this.ondes.boucles; this.ondes.sale = true; this.sigA = null; this._alarmes(); } }, this.ondes.boucles ? 'Voir les courbes' : 'Voir les boucles'));
      this.sigA = sig;
    }

    // ---------- onglets
    _onglets() {
      const T = [['patient', 'Patient'], ['traitements', 'Traitements'], ['gaz', 'Gaz du sang'], ['mecanique', 'Mécanique']]; if (!this.discret) T.push(['poumon', 'Poumon']); if (!this.o.cas) T.push(['incidents', 'Incidents']);
      UI.poser(vider(this.zOng), ...T.map(([k, n]) => h('button.onglet', { type: 'button', role: 'tab', 'aria-selected': String(k === this.onglet), onclick: () => { this.onglet = k; this._onglets(); } }, n)));
      this._panneau();
    }
    _panneau() { if (this.poumon) { this.poumon.detruire(); this.poumon = null; } this.vif = null; vider(this.zPan); this['_p_' + this.onglet](this.zPan); }
    _ongletVif() { if (this.vif) this.vif(); }

    _p_patient(z) {
      const e = this.e, p = e.p;
      if (this.o.cas) { UI.poser(z, h('dl.fiche-p', ...[['Sexe', p.sexe === 'F' ? 'Femme' : 'Homme'], ['Âge', p.age + ' ans'], ['Taille', p.taille + ' cm'], ['Poids', p.poids + ' kg'], ['IMC', nb(e.d.imc, 1) + ' kg/m²'], ['Antécédents', Object.keys(ATCD).filter((k) => p.atcd[k]).map((k) => ATCD[k]).join(', ') || 'aucun notable'], ['Température', nb(p.temp, 1) + ' °C'], ['Hémoglobine', nb(p.hb, 1) + ' g/dL']].flatMap(([a, b]) => [h('dt', a), h('dd', b)])), this.discret ? h('p.aide', 'Le poids prédit par la taille n’est pas donné : à toi de le calculer.') : h('p.aide', `Poids prédit par la taille : ${nb(e.d.ppt, 1)} kg.`)); return; }
      const tous = VS.Patient.PROFILS, perso = Store.d.patients;
      const sel = h('select', { id: 'choix-profil', onchange: () => { const v = sel.value; if (v.startsWith('perso:')) { const q = perso[Number(v.slice(6))]; this.charger(q.profil || 'sain', q.patient, q.reglages); } else this.charger(v); } }, ...[...new Set(tous.map((t) => t.famille))].map((f) => h('optgroup', { label: f }, tous.filter((t) => t.famille === f).map((t) => h('option', { value: t.id }, t.nom)))), perso.length ? h('optgroup', { label: 'Mes patients' }, perso.map((q, i) => h('option', { value: 'perso:' + i }, q.patient.nom))) : null);
      sel.value = this.profil; const pr = tous.find((t) => t.id === this.profil);
      const maj = () => this._tete();
      const curs = (k, n, a, b, pas, u, f, d) => { f = f || 1; const dec = d != null ? d : pas * f < 1 ? 2 : 0; const o = h('output', nb(p[k] * f, dec) + ' ' + u); const i = h('input', { type: 'range', min: String(a), max: String(b), step: String(pas), 'aria-label': n, oninput: () => { this.patient(k, Number(i.value)); o.textContent = nb(p[k] * f, dec) + ' ' + u; maj(); } }); i.value = p[k]; return h('label.curseur', h('span', n), o, i); };
      const atc = h('div.puces', Object.entries(ATCD).map(([k, n]) => { const b = h('button.puce', { type: 'button', 'aria-pressed': String(!!p.atcd[k]), onclick: () => { p.atcd[k] = !p.atcd[k]; b.setAttribute('aria-pressed', String(p.atcd[k])); e.majPatient(); this.modifie(); } }, n); return b; }));
      UI.poser(z, h('label.champ', h('span', 'Profil de départ'), sel), pr ? h('p.aide', pr.resume) : null,
        h('div.champ', h('span', 'Sexe'), segment({ H: 'Homme', F: 'Femme' }, p.sexe, (v) => { this.patient('sexe', v); maj(); })),
        curs('age', 'Âge', 18, 95, 1, 'ans'), curs('taille', 'Taille', 140, 205, 1, 'cm'), curs('poids', 'Poids', 35, 220, 1, 'kg'), h('h3', 'Antécédents'), atc,
        ...CHAMPS.map(([t, l], i) => h('details', { open: i === 0 && window.innerWidth > 1000 }, h('summary', t), l.map((c) => curs(...c)), t === 'Muscles et cerveau' ? bascule('Hypertension intracrânienne (monitorage de la PIC)', p.htic, (v) => this.patient('htic', v)) : null)),
        h('div.rang', h('button.bouton', { type: 'button', onclick: () => this._sauverPatient() }, 'Enregistrer ce patient'), h('button.bouton.discret', { type: 'button', onclick: () => this.charger(this.profil) }, 'Réinitialiser')),
        h('p.aide', 'Patients fictifs uniquement : ne saisis aucune donnée de patient réel.'));
    }
    _sauverPatient() {
      const i = h('input', { type: 'text', maxlength: '40', value: this.e.p.nom, 'aria-label': 'Nom du patient fictif' });
      const f = fenetre('Enregistrer ce patient fictif', h('form.formulaire', { onsubmit: (ev) => { ev.preventDefault(); const nom = i.value.trim(); if (!nom) return; const c = JSON.parse(JSON.stringify(this.e.p)); c.nom = nom; Store.d.patients.push({ profil: this.profil, patient: c, reglages: Object.assign({}, this.e.s) }); if (Store.sauver()) message('Patient enregistré dans « Mes patients ».'); f.close(); this._onglets(); } }, h('label.champ', h('span', 'Nom (fictif)'), i), h('button.bouton.principal', { type: 'submit' }, 'Enregistrer')));
    }
    _p_traitements(z) {
      const p = this.e.p, ok = (k) => !this.o.cas || !this.o.traitements || this.o.traitements.includes(k);
      const curs = (k, n, a, b, pas, u, d) => { const o = h('output', nb(p[k], d) + ' ' + u); const i = h('input', { type: 'range', min: String(a), max: String(b), step: String(pas), 'aria-label': n, oninput: () => { this.patient(k, Number(i.value)); o.textContent = nb(p[k], d) + ' ' + u; } }); i.value = p[k]; return h('label.curseur', h('span', n), o, i); };
      const seg = (k, n, ch) => h('div.champ', h('span', n), segment(ch, p[k], (v) => this.patient(k, v)));
      const L = [];
      if (ok('position')) L.push(seg('position', 'Position', { DD: 'Décubitus dorsal', proclive: 'Proclive', DV: 'Décubitus ventral' }));
      if (ok('humid')) L.push(seg('humid', 'Humidification', { ECH: 'Filtre échangeur', HC: 'Humidificateur chauffant' }));
      if (ok('rass')) L.push(curs('rass', 'Sédation (RASS)', -5, 2, 1, '', 0));
      if (ok('curare')) L.push(bascule('Curarisation', p.curare, (v) => this.patient('curare', v)));
      if (ok('norad')) L.push(curs('norad', 'Noradrénaline', 0, 2, 0.05, 'µg/kg/min', 2));
      if (ok('volemie')) L.push(h('div.champ', h('span', 'Volémie'), h('div.rang', h('button.bouton', { type: 'button', onclick: () => { this.patient('volemie', Math.min(2, p.volemie + 0.5)); message('Remplissage de 500 mL.'); } }, 'Remplissage 500 mL'), h('button.bouton', { type: 'button', onclick: () => { this.patient('volemie', Math.max(-2, p.volemie - 0.5)); message('Diurétique administré.'); } }, 'Diurétique'))));
      if (ok('beta2')) L.push(bascule('Bronchodilatateurs en aérosol', p.beta2, (v) => this.patient('beta2', v)));
      if (ok('no')) L.push(bascule('Monoxyde d’azote inhalé', p.no, (v) => this.patient('no', v)));
      if (this.o.fievre) { const f = this.o.fievre; L.push(bascule(`Traiter la fièvre (objectif ${nb(f.cible, f.cible % 1 ? 1 : 0)} °C)`, p.temp <= f.cible, (v) => this.patient('temp', v ? f.cible : f.depart))); } else if (ok('temp') && !this.o.cas) L.push(curs('temp', 'Contrôle de la température', 33, 41, 0.1, '°C', 1));
      if (ok('sondeID')) L.push(curs('sondeID', 'Diamètre de la sonde', 6, 9, 0.5, 'mm', 1));
      L.push(bascule('Sonde œsophagienne (mesure de Peso)', p.peso, (v) => { this.patient('peso', v); this.ondes.choisir(v ? ['paw', 'q', 'v', 'peso'] : ['paw', 'q', 'v']); this.el.classList.toggle('avec-peso', v); }));
      if (!this.o.cas) L.push(seg('interface', 'Interface', { sonde: 'Sonde', tracheo: 'Trachéotomie', masque: 'Masque (VNI)' }), h('details', h('summary', 'Effort du patient réglé à la main'), bascule('Effort automatique (selon gaz, sédation, maladie)', p.effortAuto, (v) => { this.patient('effortAuto', v); }), curs('pmus', 'Amplitude de l’effort (Pmus)', 0, 30, 1, 'cmH2O', 0), curs('frPat', 'Fréquence des efforts', 5, 45, 1, '/min', 0), h('p.aide', 'Désactive l’effort automatique et la curarisation pour utiliser ces deux réglages.')));
      UI.poser(z, ...L, h('h3', 'Gestes'), this._gestes());
    }
    _gestes() { return h('div.gestes', Object.entries(VS.GESTES).map(([k, g]) => h('button.bouton', { type: 'button', onclick: () => this.geste(k) }, g.nom))); }
    geste(k) {
      const res = VS.appliquerGeste(this.e, k); this.modifie();
      if (this.o.surGeste) return this.o.surGeste(k, res);
      if (res.length) { message('Efficace : ' + VS.INCIDENTS[res[0]].nom + ' résolu.', 'ok'); if (this.surprise) { this.surprise.resolu = res[0]; this.surprise.duree = this.e.t - this.surprise.t; if (this.onglet === 'incidents') this._panneau(); } } else message(VS.GESTES[k].retour + ' Pas de changement.');
    }
    _p_gaz(z) {
      if (!this.gazo.length) { UI.poser(z, h('p.vide', 'Aucun prélèvement. Le bouton « Gaz du sang » fait une mesure à l’instant présent. Après un changement de réglage, avance de 30 minutes pour attendre l’équilibre.'), h('button.bouton.principal', { type: 'button', onclick: () => this.prelever() }, icone('goutte', 16), 'Prélever')); return; }
      const G = this.gazo.slice(0, 4), T = (m) => (m < 60 ? 'T + ' + Math.floor(m) + ' min' : 'T + ' + Math.floor(m / 60) + ' h ' + String(Math.floor(m % 60)).padStart(2, '0'));
      const l = [['pH', (g) => nb(g.ph, 2)], ['PaCO2 (mmHg)', (g) => nb(g.paco2)], ['PaO2 (mmHg)', (g) => nb(g.pao2)], ['HCO3⁻ (mmol/L)', (g) => nb(g.hco3)], ['SaO2 (%)', (g) => nb(g.sao2)], ['PaO2/FiO2', (g) => nb(g.pf)], ['FiO2 / PEP', (g) => g.fio2 + ' % / ' + g.pep]];
      UI.poser(z, h('div.defile', h('table.tab.num', h('thead', h('tr', h('th', { scope: 'col' }, ''), G.map((g) => h('th', { scope: 'col' }, T(g.min))))), h('tbody', l.map(([n, f]) => h('tr', h('th', { scope: 'row' }, n), G.map((g, i) => h('td' + (i === 0 ? '.recent' : ''), f(g)))))))));
      if (!this.o.cas) UI.poser(z, h('p.aide', interpreter(this.gazo[0])));
    }
    _p_mecanique(z) {
      const t = h('tbody'); UI.poser(z, h('div.defile', h('table.tab.reperes', h('thead', h('tr', (this.discret ? ['Mesure', 'Valeur'] : ['Mesure', 'Valeur', 'Repère']).map((x) => h('th', { scope: 'col' }, x)))), t)), h('p.aide', (this.discret ? '' : 'Repères de ventilation protectrice, définis surtout pour le SDRA. ') + 'Refais les pauses après chaque changement de réglage : les anciennes mesures sont effacées.'));
      this.vif = () => {
        const e = this.e, m = e.m, x = this.mesures(), pe = e.p.peso; const st = (v, a, b) => (v == null ? '' : v >= a && v <= b ? 'ok' : 'hors');
        const R = [
          ['VT / poids prédit', nb(m.vtkg, 1) + ' mL/kg', '6 (4 à 8)', st(m.vtkg, 3.9, 8.05)], ['Pression de plateau', x.pplat == null ? 'pause inspiratoire' : nb(x.pplat, 1) + ' cmH2O', '≤ 30', st(x.pplat, 0, 30)], ['Pression motrice ΔP', x.dp == null ? 'pause inspiratoire' : nb(x.dp, 1) + ' cmH2O', '< 15', st(x.dp, 0, 14.95)],
          ['PEP intrinsèque', x.pepi == null ? 'pause expiratoire' : nb(x.pepi, 1) + ' cmH2O', 'la plus basse possible', x.pepi == null ? '' : x.pepi < 3 ? 'ok' : 'hors'], ['Compliance Crs', x.crs == null ? '—' : nb(x.crs) + ' mL/cmH2O', '> 50 chez l’adulte ventilé', ''], ['Résistance', x.res == null ? 'en VAC, débit carré' : nb(x.res) + ' cmH2O/L/s', '< 10 à 15', ''],
          ['Stress index', x.si == null ? 'VAC carré, patient passif' : nb(x.si, 2), '0,9 à 1,1', st(x.si, 0.895, 1.105)], ['Puissance mécanique', nb(m.pm) + ' J/min', 'seuil non établi', ''], ['4 × ΔP + FR', x.dp == null ? '—' : nb(4 * x.dp + m.fr), 'le plus bas possible', '']];
        if (x.pocc != null) R.push(['Occlusion Pocc', nb(-x.pocc, 1) + ' cmH2O', '−5 à −15', st(x.pocc, 5, 15)], ['P0.1', nb(x.p01, 1) + ' cmH2O', '1 à 4', st(x.p01, 1, 4)], ['PL dynamique estimée', nb(m.ppic - e.s.pep + (2 / 3) * x.pocc, 1) + ' cmH2O', '< 22', st(m.ppic - e.s.pep + (2 / 3) * x.pocc, 0, 22)]);
        if (pe) R.push(['Peso expiratoire', nb(m.pplEE, 1) + ' cmH2O', '', ''], ['PL expiratoire (PEPtot − Peso)', nb(m.plEE, 1) + ' cmH2O', '0 à 2', st(m.plEE, -0.5, 4)], ['PL inspiratoire (Pplat × EL/Ers)', nb(m.plRatio, 1) + ' cmH2O', '< 20 à 22', st(m.plRatio, 0, 22)], ['Compliance pulmonaire / paroi', nb(m.cl) + ' / ' + nb(m.ccw), 'mL/cmH2O', '']);
        if (this.discret) R.shift();
        const sig = JSON.stringify(R) + this.discret; if (sig === this.sigR && t.firstChild) return; this.sigR = sig;
        UI.poser(vider(t), ...R.map(([n, v, r, s]) => h('tr', h('th', { scope: 'row' }, n), this.discret ? h('td.num', v) : h('td.num' + (s ? '.' + s : ''), s ? icone(s === 'ok' ? 'ok' : 'alerte', 14) : null, v), this.discret ? null : h('td.rep', r))));
      }; this.vif();
    }
    _p_poumon(z) {
      this.poumon = new UI.Poumon(); const barre = h('div.barre-p'), txt = h('p.aide');
      UI.poser(z, h('p.aide', this.e.p.position === 'DV' ? 'Coupe vue des pieds, décubitus ventral : le sternum est en bas.' : 'Coupe vue des pieds, décubitus dorsal : le sternum est en haut, le rachis en bas.'), this.poumon.el, h('ul.legende', [['aere', 'Aéré en permanence'], ['recrute', 'Ouvert par la pression'], ['ferme', 'Non aéré'], ['surd', 'Surdistendu']].map(([k, n]) => h('li', h('span.pt.' + k), n))), txt, h('p.aide', 'Cette vue montre l’état interne du modèle. Elle est invisible au lit du malade, où il faut la déduire des mesures.'));
      this.vif = () => { const m = this.e.m; txt.textContent = `Part aérée en fin d’expiration : ${nb(100 * m.aEE)} %. Part qui s’ouvre et se ferme à chaque cycle : ${nb(100 * m.recrCourant)} %. Volume de fin d’expiration : ${nb(m.eelv / 50) * 50 || nb(m.eelv)} mL.`; }; this.vif();
    }
    _p_incidents(z) {
      const s = this.surprise;
      UI.poser(z, h('p', 'Déclenche un incident sans savoir lequel, puis trouve sa cause avec les courbes, les pauses et le moniteur. Traite-le avec les gestes ci-dessous.'),
        h('div.rang', h('button.bouton.principal', { type: 'button', onclick: () => { this.e.ev = {}; const ks = Object.keys(VS.INCIDENTS); const k = ks[Math.floor(Math.random() * ks.length)]; VS.declencherIncident(this.e, k); this.modifie(); this.surprise = { id: k, t: this.e.t }; message('Incident en cours. À toi de jouer.', 'alerte'); this._panneau(); } }, 'Incident surprise'),
          h('button.bouton.discret', { type: 'button', onclick: () => { this.e.ev = {}; this.e.majPatient(); this.surprise = null; this.modifie(); this._panneau(); message('Tous les incidents sont annulés.'); } }, 'Tout annuler')));
      if (s && s.resolu) UI.poser(z, h('div.encart.ok', h('strong', 'Résolu : ' + VS.INCIDENTS[s.id].nom), h('p', `En ${nb(s.duree)} secondes. ${INDICES[s.id]}`))); else if (s) UI.poser(z, h('div.encart', h('strong', 'Incident en cours'), h('p', 'Commence par comparer Ppic et Pplat, puis regarde le volume expiré, l’EtCO2 et la pression artérielle.'), h('button.bouton.discret', { type: 'button', onclick: () => fenetre(VS.INCIDENTS[s.id].nom, h('p', INDICES[s.id])) }, 'Voir la réponse')));
      UI.poser(z, h('h3', 'Gestes'), this._gestes(), h('h3', 'Observer un incident précis'), h('div.puces', Object.entries(VS.INCIDENTS).map(([k, i]) => h('button.puce', { type: 'button', 'aria-pressed': String(Object.keys(i.ev).some((q) => this.e.ev[q])), onclick: () => { const on = Object.keys(i.ev).some((q) => this.e.ev[q]); if (on) for (const q of Object.keys(i.ev)) delete this.e.ev[q]; else Object.assign(this.e.ev, i.ev); this.e.majPatient(); this.surprise = null; this.modifie(); this._panneau(); } }, i.nom))));
    }
  }
  const INDICES = {
    obstruction: 'La pression de pointe monte alors que la pression de plateau reste stable : la résistance augmente, la compliance ne change pas. L’expiration est freinée et le volume peut chuter si la limite de pression est atteinte.',
    selective: 'Pointe et plateau montent ensemble : un seul poumon reçoit tout le volume, la compliance chute. La SpO2 baisse par shunt, la pression artérielle reste stable au début.',
    pneumothorax: 'Pointe et plateau montent ensemble, avec chute de la pression artérielle et de la SpO2. C’est l’association à l’état de choc qui oriente : on exsuffle sans attendre la radiographie.',
    fuite: 'Le volume expiré est inférieur au volume insufflé, les pressions baissent, et la fuite peut déclencher des cycles que le patient ne demande pas.',
    deconnexion: 'Les pressions s’effondrent à zéro, le volume expiré et l’EtCO2 disparaissent. La désaturation suit d’autant plus vite que la capacité résiduelle est petite.',
    bronchospasme: 'La pression de pointe monte avec un plateau peu modifié, et l’expiration s’allonge : la PEP intrinsèque apparaît à la pause expiratoire.',
    atelectasie: 'Le plateau monte modérément et la SpO2 baisse : du poumon aéré a été perdu. Aspiration, puis recrutement et PEP adaptée.',
  };
  function interpreter(g) {
    const r = []; const acid = g.ph < 7.38, alc = g.ph > 7.42;
    if (acid) r.push(g.paco2 > 45 ? (g.hco3 < 22 ? 'Acidose mixte' : 'Acidose respiratoire') : 'Acidose métabolique'); else if (alc) r.push(g.paco2 < 35 ? 'Alcalose respiratoire' : 'Alcalose métabolique'); else r.push('pH normal');
    if (g.paco2 > 45) r.push('hypercapnie'); else if (g.paco2 < 35) r.push('hypocapnie, souvent signe d’une ventilation trop importante');
    r.push(g.pf < 100 ? 'hypoxémie sévère (PaO2/FiO2 < 100)' : g.pf <= 200 ? 'hypoxémie modérée (PaO2/FiO2 entre 100 et 200)' : g.pf <= 300 ? 'hypoxémie légère (PaO2/FiO2 entre 200 et 300)' : 'oxygénation conservée'); return r.join(', ') + '.';
  }
  function segment(ch, val, f) { const w = h('div.segment', { role: 'radiogroup' }); const maj = (v) => [...w.children].forEach((b) => { const on = b.dataset.v === String(v); b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; }); w.append(...Object.entries(ch).map(([k, n]) => h('button', { type: 'button', role: 'radio', 'data-v': k, onclick: () => { maj(k); f(k); } }, n))); maj(val);
    w.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const l = [...w.children], i = l.indexOf(document.activeElement); const b = l[(i + d + l.length) % l.length]; b.focus(); b.click(); });
    return w; }
  function bascule(n, v, f) { const i = h('input', { type: 'checkbox', role: 'switch', onchange: () => f(i.checked) }); i.checked = !!v; return h('label.bascule', h('span', n), i, h('span.glissiere', { 'aria-hidden': 'true' })); }

  /** Petit graphique XY en SVG avec légende et lecture au pointeur. */
  UI.traceXY = function (S, o) {
    const W = 640, H = 340, g = 56, b = 44, NS = 'http://www.w3.org/2000/svg'; const xs = S.flatMap((s) => s.pts.map((p) => p[0])), ys = S.flatMap((s) => s.pts.map((p) => p[1]));
    const x1 = Math.max(...xs), pas = [100, 200, 250, 500, 1000].find((p) => Math.max(...ys) / p <= 6) || 1000, y1 = Math.ceil(Math.max(...ys) / pas) * pas || pas;
    const X = (v) => g + (v / x1) * (W - g - 14), Y = (v) => H - b - (v / y1) * (H - b - 14); const el = (t, a, tx) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (tx != null) e.textContent = tx; return e; };
    const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, class: 'xy', role: 'img', 'aria-label': o.y + ' en fonction de ' + o.x });
    for (let v = 0; v <= y1; v += pas) svg.append(el('line', { x1: g, x2: W - 14, y1: Y(v), y2: Y(v), class: 'gr' }), el('text', { x: g - 8, y: Y(v) + 4, 'text-anchor': 'end' }, nb(v))); for (let v = 0; v <= x1; v += 10) svg.append(el('text', { x: X(v), y: H - b + 18, 'text-anchor': 'middle' }, nb(v)));
    svg.append(el('text', { x: (W + g) / 2, y: H - 6, 'text-anchor': 'middle' }, o.x), el('text', { x: 14, y: H / 2, 'text-anchor': 'middle', transform: `rotate(-90 14 ${H / 2})` }, o.y));
    if (o.vx > 0) svg.append(el('line', { x1: X(o.vx), x2: X(o.vx), y1: 14, y2: H - b, class: 'vx' }), el('text', { x: X(o.vx) + 5, y: 24 }, o.vxNom));
    S.forEach((s) => svg.append(el('polyline', { points: s.pts.map((p) => X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1)).join(' '), fill: 'none', stroke: s.c, 'stroke-width': 2, 'stroke-linejoin': 'round' })));
    const cur = el('line', { y1: 14, y2: H - b, class: 'cur', visibility: 'hidden' }), lec = h('p.lecture', 'Survole la courbe pour lire les valeurs.'); svg.append(cur);
    svg.addEventListener('pointermove', (ev) => { const r = svg.getBoundingClientRect(), v = Math.max(0, Math.min(x1, (((ev.clientX - r.left) / r.width) * W - g) / (W - g - 14) * x1)); cur.setAttribute('x1', X(v)); cur.setAttribute('x2', X(v)); cur.setAttribute('visibility', 'visible'); lec.textContent = `À ${nb(v)} cmH2O : ` + S.map((s) => { const p = s.pts.reduce((a, q) => (Math.abs(q[0] - v) < Math.abs(a[0] - v) ? q : a)); return s.nom.toLowerCase() + ' ' + nb(p[1]) + ' mL'; }).join(', '); });
    return h('figure.trace', h('ul.legende', S.map((s) => h('li', h('span.trait', { style: 'background:' + s.c }), s.nom))), svg, lec);
  };
  Object.assign(UI, { Simulateur, MODES, REG, ATCD, segment, bascule, INDICES });
})();
