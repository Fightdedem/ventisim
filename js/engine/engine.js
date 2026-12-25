/* VentiSim — moteur patient-ventilateur.
 * Mécanique : équation du mouvement Paw = (R × V') + (E × V) + PEPtot + Pmus, avec
 *   - un « baby lung » dont la fraction aérée varie (recrutement / dérecrutement avec hystérésis),
 *   - une surdistension progressive aux pressions transpulmonaires élevées,
 *   - une paroi thoracique séparée (pression pleurale, donc pression œsophagienne),
 *   - une limitation du débit expiratoire (résistance de Starling), une fermeture des voies aériennes (AOP).
 * Échanges gazeux : espace mort, équation du shunt, relation shunt-débit, effet de la PvO2.
 * Modèle pédagogique simplifié. Ne pas utiliser pour soigner un patient réel. */
(function (root) {
  'use strict';
  const VS = (root.VS = root.VS || {});
  const clamp = VS.clamp, G = VS.Gaz;
  const N = 24;                 // unités recrutables
  const DT = 0.005;             // pas de temps (s)
  // quantiles de la loi normale pour répartir les pressions d'ouverture/fermeture
  const Z = Array.from({ length: N }, (_, i) => {
    const q = (i + 0.5) / N, t = Math.sqrt(-2 * Math.log(q < 0.5 ? q : 1 - q));
    const z = t - (2.30753 + 0.27061 * t) / (1 + 0.99229 * t + 0.04481 * t * t);
    return q < 0.5 ? -z : z;
  });

  const REGLAGES_DEFAUT = {
    mode: 'VAC',            // VAC | VPC | VCRP | AI | VSPEP | VNI
    fio2: 50, pep: 5,
    vt: 450, fr: 18, debit: 60, forme: 'carre', tplat: 0.2,
    pinsp: 14, ti: 1.0, pente: 0.15,
    ai: 10, cyclage: 25, timax: 2.0,
    trigType: 'debit', trigDebit: 2, trigPression: 2,
    apnee: 20,
    pmax: 45, vteMin: 200, vteMax: 900, vmMin: 3, vmMax: 18, frMax: 40,
  };

  const RHO = 0.2;                // compliance résiduelle du poumon surdistendu (fraction de la compliance normale)
  const LIMITES = {
    fio2: [21, 100, 1], pep: [0, 30, 1], vt: [100, 1200, 10], fr: [4, 60, 1], debit: [15, 120, 5],
    tplat: [0, 1.5, 0.1], pinsp: [2, 50, 1], ti: [0.3, 4, 0.05], pente: [0, 0.4, 0.05],
    ai: [0, 35, 1], cyclage: [5, 70, 5], timax: [0.5, 3, 0.1], trigDebit: [0.5, 15, 0.5], trigPression: [0.5, 15, 0.5],
    apnee: [5, 60, 5], pmax: [15, 90, 1], vteMin: [50, 1000, 10], vteMax: [200, 2000, 10],
    vmMin: [1, 20, 0.5], vmMax: [4, 40, 0.5], frMax: [10, 80, 1],
  };

  class Moteur {
    constructor(patient, reglages) {
      this.p = patient;
      this.s = Object.assign({}, REGLAGES_DEFAUT, reglages || {});
      this.ev = {};              // incidents en cours
      this.fuite = 0;            // coefficient de fuite (L/s par racine de cmH2O)
      this.accelCO2 = 20; this.accelO2 = 2.5;
      this.t = 0;
      this.x = new Float64Array(N);
      this.majPatient();
      // état mécanique
      this.V = this.vRef; for (let k = 0; k < 80; k++) this.V = Math.max(30, this.V + 8 * (Math.max(this.s.pep, this.d.aop, this.d.pcrit) - this.pel(this.V))); this.Pve = 0; this.Paw = this.s.pep; this.Q = 0; this.Pmus = 0;
      this.phase = 'exp'; this.tPhase = 0; this.tCycle = 0; this.VTi = 0; this.VTv = 0; this.VTe = 0; this.Vdep = this.V;
      this.qMax = 0; this.tDernierCycle = 0; this.declenche = false; this.VTprog = 0;
      this.occl = null; this.ouvert = true; this.pinspReg = null;
      this.neural = { t: 0, actif: false, debut: -9, amp: 0, ti: 0.9, periode: 3, servi: true };
      this.asyn = { efforts: 0, ineffectifs: 0, doubles: 0, auto: 0, tardifs: 0, precoces: 0, histo: [] };
      this.apneeActive = false;
      this.trace = []; this.traceMax = 0;
      this.cyc = this._cycleVide();
      this.m = {};               // mesures du dernier cycle
      this.man = {};             // résultats des manœuvres (avec instant)
      this.moyFR = [];
      this.VAinst = 0; this.vmExp = 0;
      // gaz
      this.g = { paco2: 40, pAO2: 100, spo2: 97 };
      this.h = { co: this.d.co0, pam: 80 };
      this.plm = 5; this.pplm = this.d.ppl0; this.aMoy = this.a;
      this.alarmes = [];
      this._gazInstant();
    }

    // ---------- Patient ----------
    majPatient() {
      this.d = VS.Patient.deriver(this.p, this.ev);
      const d = this.d;
      this.Po = Z.map((z) => 9 + 4.2 * z);     // pressions d'ouverture (PL)
      this.Pc = Z.map((z) => 3 + 2.8 * z);    // pressions de fermeture (PL)
      this.wU = d.recr / N;
      this.L0 = Math.log(1 + Math.exp(d.pod / d.w));
      this.sc0 = RHO + (1 - RHO) / (1 + Math.exp(-d.pod / d.w)); // compliance relative à PL = 0
      const cle = [d.v0, d.c0, d.pod, d.w].join(); if (cle !== this.cleTab) { this.cleTab = cle; this._table(); }
      this.vRef = d.aere * this._g(-d.ppl0);
      this._aire();
    }
    /** Volume d'un poumon entièrement aéré à la pression transpulmonaire p.
     *  Au-delà de d.pod, la compliance ne s'annule pas : elle tend vers une fraction RHO de sa valeur normale. */
    _g(p) {
      const d = this.d;
      if (p >= 0) return d.v0 + d.c0 * (RHO * p + (1 - RHO) * d.w * (this.L0 - Math.log(1 + Math.exp((d.pod - p) / d.w))));
      return d.v0 * Math.exp((p * d.c0 * this.sc0) / d.v0);
    }
    /** Table inverse volume → pression (pas de volume constant), recalculée quand le patient change. */
    _table() {
      const n = 800, pMax = 90, vMax = this._g(pMax), v0 = this.d.v0, t = this.tab = new Float64Array(n + 1); this.dvTab = (vMax - v0) / n;
      let p = 0; for (let i = 0; i <= n; i++) { const v = v0 + i * this.dvTab; while (p < pMax && this._g(p) < v) p += 0.05; let lo = Math.max(0, p - 0.05), hi = p; for (let k = 0; k < 18; k++) { const m = (lo + hi) / 2; if (this._g(m) < v) lo = m; else hi = m; } t[i] = (lo + hi) / 2; }
    }
    /** Pression transpulmonaire pour un volume v rapporté au poumon entier. */
    _pl(v) {
      const d = this.d;
      if (v < d.v0) return (d.v0 / (d.c0 * this.sc0)) * Math.log(Math.max(v, 1) / d.v0);
      const u = (v - d.v0) / this.dvTab, i = Math.min(this.tab.length - 2, Math.floor(u));
      return this.tab[i] + (this.tab[i + 1] - this.tab[i]) * (u - i);
    }
    _aire() { let s = 0; for (let i = 0; i < N; i++) s += this.x[i]; this.a = this.d.aere + s * this.wU; return this.a; }
    pel(V) { return this._pl(V / this.a) + this.d.ppl0 + (V - this.vRef) / this.d.ccw; } // sans effort
    ppl(V) { return this.d.ppl0 + (V - this.vRef) / this.d.ccw - this.Pmus; }

    // ---------- Commande ventilatoire ----------
    _commande() {
      const p = this.p, d = this.d;
      if (p.curare || this.ev.arret) return { fr: 0, amp: 0, ti: 1 };
      if (!p.effortAuto) return { fr: p.frPat, amp: Math.min(p.pmus, d.force), ti: clamp(18 / Math.max(8, p.frPat), 0.5, 1.2) };
      const eveil = clamp((p.rass + 4.4) / 4.4, 0, 1.4);         // RASS −4,4 → 0 ; 0 → 1
      if (eveil <= 0) return { fr: 0, amp: 0, ti: 1 };
      const ref = Math.max(36, 40 + (d.hco3 > 26 ? (d.hco3 - 24) / 0.35 : 0) - 1);
      const dCO2 = this.g.paco2 - ref;
      const dPH = 7.38 - (this.gds ? this.gds.ph : 7.4);
      const hypox = clamp((0.92 - (this.gds ? this.gds.sao2 : 0.97)) * 5, 0, 1);
      const infl = clamp((1 - this.aMoy) * 1.5, 0, 1.1) + 0.35 * p.vasoplegie + 0.15 * Math.max(0, p.temp - 37.5);
      const but = clamp(1 + 0.07 * dCO2 + 4 * Math.max(0, dPH) + hypox + infl, 0, 3.4);
      if (this.stim == null) this.stim = but;
      const stim = this.stim; this.butStim = but;                 // la commande suit les gaz avec retard (cf. _pasNeural)
      if (stim <= 0.25) return { fr: 0, amp: 0, ti: 1 };          // apnée par surassistance
      let amp = 7 * eveil * clamp(stim, 0, 3.2);
      let fr = 15 * (0.75 + 0.25 * eveil) * Math.pow(clamp(stim, 0.4, 3.2), 0.65);
      // faiblesse musculaire : l'amplitude plafonne, la fréquence compense
      const plafond = 0.55 * d.force;
      if (amp > plafond) { fr *= Math.min(1.7, Math.sqrt(amp / plafond)); amp = plafond; }
      return { fr: clamp(fr, 6, 48), amp: clamp(amp, 0, 35), ti: clamp(16 / Math.max(8, fr), 0.55, 1.15) };
    }
    _pasNeural(dt) {
      const n = this.neural;
      n.t += dt;
      if (this.butStim != null && this.stim != null) this.stim += (this.butStim - this.stim) * dt / 14;
      if (!n.actif) {
        const c = this._commande();
        if (c.fr <= 0) { this.Pmus = Math.max(0, this.Pmus - 60 * dt); n.t = Math.min(n.t, 2); return; }
        n.periode = 60 / c.fr;
        if (n.t >= n.periode * (n.jit || 1)) {
          if (!n.servi && n.debut > 0) { this.asyn.ineffectifs++; this._noterAsyn('ineffectif'); }
          n.actif = true; n.t = 0; n.debut = this.t; n.amp = c.amp; n.ti = c.ti; n.servi = false;
          n.jit = 1 + 0.06 * Math.sin(this.t * 1.7 + this.t * this.t * 0.13);
          this.asyn.efforts++;
        }
      }
      if (n.actif) {
        const x = n.t / n.ti;
        if (x < 1) this.Pmus = n.amp * Math.sin((Math.PI / 2) * Math.pow(x, 0.9));
        else {
          this.Pmus = n.amp * Math.exp(-(n.t - n.ti) / 0.12);
          if (this.Pmus < 0.05) { this.Pmus = 0; n.actif = false; }
        }
      }
    }
    _noterAsyn(type) { this.asyn.histo.push({ t: this.t, type }); if (this.asyn.histo.length > 60) this.asyn.histo.shift(); }

    // ---------- Débits ----------
    _debit(dp, rl, k2) { // résout dp = rl·Q + k2·Q²
      const s = dp < 0 ? -1 : 1, x = Math.abs(dp);
      return k2 > 1e-6 ? (s * (-rl + Math.sqrt(rl * rl + 4 * k2 * x))) / (2 * k2) : (s * x) / rl;
    }
    _modePression() { return this.s.mode !== 'VAC'; }
    _pinspCible() {
      const s = this.s;
      if (this.apneeActive) return 15;
      if (s.mode === 'VPC') return s.pinsp;
      if (s.mode === 'VCRP') { if (this.pinspReg == null) this.pinspReg = 12; return this.pinspReg; }
      if (s.mode === 'AI' || s.mode === 'VNI') return s.ai;
      return 0; // VSPEP
    }
    get spontane() { return ['AI', 'VSPEP', 'VNI'].includes(this.s.mode); }

    // ---------- Un pas de temps ----------
    pas(dt) {
      const d = this.d, s = this.s, ev = this.ev;
      this.t += dt; this.tPhase += dt; this.tCycle += dt;
      this._pasNeural(dt);
      this._aire();
      const pElast = this.pel(this.V);
      const Pel = pElast + this.Pve;
      const palv = Pel - this.Pmus;
      const rI = d.raw + d.k1;
      let Q = 0, Paw = this.Paw;
      const pep = ev.deconnexion ? 0 : s.pep;
      const kFuite = this.fuite + (ev.fuite ? 0.045 * ev.fuite : 0) + (this.p.interface === 'masque' ? 0.035 : 0);

      if (this.occl) {                                   // valves fermées
        Q = 0; Paw += (palv - Paw) * Math.min(1, dt / 0.03);          // un effort contre valves fermées peut rendre Paw négative
        if (this.occl.type === 'exp' && !this.occl.ferme && d.aop > pep && pElast <= d.aop + 0.5) Paw = pep; // voies aériennes fermées
        this.occl.t += dt;
        this.occl.min = Math.min(this.occl.min, Paw); this.occl.max = Math.max(this.occl.max, Paw);
        this.occl.vals.push(Paw);
        if (this.occl.t >= this.occl.duree) this._finOcclusion();
      } else if (ev.deconnexion) {
        Q = this._debit(Math.max(palv, d.pcrit * 0.6) * (palv > 0 ? 1 : 0) + Math.min(0, palv), rI * d.kexp, d.k2); Q = -Q; Paw = 0;
        if (palv > 0 && palv < d.pcrit * 0.6) Q = 0;
        if (this.phase === 'insp' && this.tPhase > 1) this._debutExp(); // cycles dans le vide
        else if (this.phase === 'exp' && this.tCycle > 60 / Math.max(6, s.fr)) this._debutInsp(false);
      } else if (this.phase === 'insp') {
        ({ Q, Paw } = this._insp(dt, palv, rI, pep, kFuite));
      } else if (this.phase === 'pause') {
        Q = 0; Paw += (palv - Paw) * Math.min(1, dt / 0.012);
        if (this.tPhase >= s.tplat) { this.cyc.pPause = Paw; this._debutExp(); }
      } else {
        ({ Q, Paw } = this._exp(dt, palv, rI, pep, kFuite));
      }

      // intégration
      const dV = Q * 1000 * dt;
      this.V = Math.max(this.V + dV, 30);
      this.Pve += dt * (4.0 * (d.ppt > 0 ? 65 / d.ppt : 1) * Q - this.Pve / 0.9); // viscoélasticité (relaxation de stress)
      if (Q > 0) this.VTi += dV; else this.VTe -= dV;
      if (this.phase === 'insp' && !this.occl) this.VTv += Math.max(0, Q + kFuite * Math.sqrt(Math.max(0, Paw))) * 1000 * dt; // volume délivré par la machine, fuite comprise
      this.Q = Q; this.Paw = Paw;

      // recrutement
      const pl = this._pl(this.V / this.a);
      for (let i = 0; i < N; i++) {
        if (pl > this.Po[i]) this.x[i] += (1 - this.x[i]) * dt / 0.35;
        else if (pl < this.Pc[i]) this.x[i] -= this.x[i] * dt / 0.8;
      }
      this.PL = pl; this.Ppl = this.ppl(this.V); this.Palv = palv;

      // cumul du cycle
      const c = this.cyc;
      c.n++; c.sPaw += Paw; c.sPL += pl; c.sPpl += this.Ppl; c.sA += this.a;
      if (Paw > c.ppic) c.ppic = Paw;
      if (pl > c.plMax) c.plMax = pl;
      if (Paw - this.Ppl > c.plDyn) c.plDyn = Paw - this.Ppl;
      if (this.Ppl < c.pplMin) c.pplMin = this.Ppl;
      if (this.V > c.vMax) { c.vMax = this.V; c.pelMax = this.pel(this.V); c.plMaxStat = pl; c.pplMaxStat = this.d.ppl0 + (this.V - this.vRef) / this.d.ccw; c.aMax = this.a; }
      if (this.phase === 'insp' && !this.occl) { c.wf.push(Paw); c.qf.push(Q); }

      this._gaz(dt);
    }

    _insp(dt, palv, rI, pep, kFuite) {
      const s = this.s, d = this.d;
      let Q, Paw;
      const fuite = (p) => kFuite * Math.sqrt(Math.max(0, p));
      const sup = d.aop > 0 && palv < d.aop && !this.ouvert ? d.aop : palv; // pression à vaincre
      if (!this._modePression() && !this.apneeActive) {
        const q0 = s.debit / 60;
        const ti = this.tiVol || (this.tiVol = this._tiVolume());
        let q = q0;
        if (s.forme === 'decel') q = q0 * Math.max(0.25, 1 - 0.75 * (this.tPhase / ti));
        const montee = Math.min(1, this.tPhase / 0.04); q *= montee;
        Q = q; Paw = sup + rI * Q + d.k2 * Q * Q;
        const qf = fuite(Math.max(Paw, 0)); Q = Math.max(0, q - qf); Paw = sup + rI * Q + d.k2 * Q * Q;
        this.VTprog += q * 1000 * dt;
        if (Q > 0.02) this.ouvert = true;
        if (Paw >= s.pmax) { this._alarme('pmax'); Paw = s.pmax; this._debutExp(); return { Q, Paw }; }
        if (this.VTprog >= s.vt) { if (s.tplat > 0.01) { this.phase = 'pause'; this.tPhase = 0; this.cyc.tiFin = this.tCycle; } else this._debutExp(); }
        return { Q, Paw };
      }
      // modes en pression
      const pi = this._pinspCible();
      const rise = Math.max(0.02, s.pente);
      const cible = Math.min(pep + pi * (1 - Math.exp(-3 * this.tPhase / rise)), s.pmax);
      Q = this._debit(cible - sup, rI, d.k2);
      Q = clamp(Q, -0.6, 2.7);
      Paw = Q >= 2.7 ? sup + rI * Q + d.k2 * Q * Q : cible;
      if (Q < 0 && this.spontane) Paw = Math.max(Paw, palv * 0.3 + cible * 0.7);
      if (Q > 0.02) this.ouvert = true;
      const qTot = Q + fuite(Paw);
      if (qTot > this.qMax) this.qMax = qTot;
      let fin = false;
      if (this.spontane && !this.apneeActive) {
        const compens = s.mode === 'VNI';
        const qVu = compens ? Q + 0.25 * fuite(Paw) : qTot;
        const seuil = this.qMax * s.cyclage / 100;
        if (this.tPhase > 0.2 && qVu <= seuil) fin = true;
        if (this.tPhase >= s.timax) { fin = true; if (this.neural.t > this.neural.ti + 0.3) this.cyc.tardif = true; }
      } else if (this.tPhase >= (this.apneeActive ? 1 : s.ti)) fin = true;
      if (Paw >= s.pmax - 0.01 && s.pmax < pep + pi - 0.5) this._alarme('pmax');
      if (fin) this._debutExp();
      return { Q, Paw };
    }

    _exp(dt, palv, rI, pep, kFuite) {
      const s = this.s, d = this.d;
      let Q = 0, Paw = pep;
      const rV = 2.5;
      const qf = kFuite * Math.sqrt(Math.max(0, pep));
      if (palv > pep) {
        const rE = d.raw * d.kexp + d.k1 + rV;
        const qLibre = this._debit(palv - pep, rE, d.k2);
        let q = qLibre;
        const aval = Math.max(d.pcrit, d.aop);
        if (aval > pep) { // limitation de débit : la pression d'aval devient la pression critique
          const x = clamp((palv - aval) / 14, 0, 1);
          const rL = (d.raw * d.kexp + d.k1) * (d.pcrit > 0 ? 1 + 0.9 * (1 - x) : 1) + (d.pcrit > 0 ? 0 : rV);
          q = palv > aval ? Math.min(q, this._debit(palv - aval, rL, d.pcrit > 0 ? 0 : d.k2)) : 0;
        } else if (d.pcrit > 0) {
          const x = clamp((palv - pep) / 14, 0, 1);
          q = Math.min(q, (palv - pep) / ((d.raw * d.kexp + d.k1) * (1 + 0.9 * (1 - x))));
        }
        if (d.aop > pep && palv <= d.aop + 0.3) this.ouvert = false;
        Q = -q; Paw = pep + rV * q * 0.8;
      } else if (palv < pep) {
        if (s.trigType === 'pression') { Q = 0; Paw = Math.max(palv, pep - 25); }
        else { Q = this._debit(pep - palv, rI, d.k2); Paw = pep - Math.min(1.5, Q * 2); if (this.tPhase < 0.2) Q *= 0.5; }
      }
      if (Paw < pep && kFuite > 0) Paw = Math.max(Paw - qf * 0.5, 0);

      // fin de cycle : pause expiratoire demandée ?
      const te = 60 / s.fr;
      const horloge = !this.spontane && this.tCycle >= te - 1e-9;
      if (this.demandeOccl && this.demandeOccl.type === 'exp') {
        const pret = this.spontane || this.p.curare === false ? this.tPhase > Math.min(1.2, te * 0.5) && Math.abs(Q) < 0.05 || horloge || this.tPhase > 3 : horloge;
        if (pret) { this._debutOcclusion(); return { Q: 0, Paw }; }
      }
      // déclenchement par le patient
      let decl = false;
      if (this.tPhase > 0.2 && !this.demandeOccl) {
        if (s.trigType === 'pression') decl = pep - Paw >= s.trigPression;
        else {
          const compens = s.mode === 'VNI' ? 0.85 : 0;
          const vu = Math.max(0, Q) + (Q >= -0.02 ? qf * (1 - compens) : 0);
          decl = vu * 60 >= s.trigDebit;
        }
      }
      if (decl) {
        const n = this.neural;
        const effort = n.actif && n.t < n.ti + 0.25;
        this.apneeActive = false;
        if (!effort) { this.asyn.auto++; this._noterAsyn('auto'); }
        else if (n.servi) { this.asyn.doubles++; this._noterAsyn('double'); }
        else n.servi = true;
        this._debutInsp(true);
      } else if (horloge) {
        const n = this.neural; if (n.actif && !n.servi && n.t < n.ti) n.servi = true;
        this._debutInsp(false);
      } else if (this.spontane && this.tPhase >= s.apnee) {
        this._alarme('apnee'); this.apneeActive = true; this._debutInsp(false);
      } else if (this.apneeActive && this.tCycle >= 4) this._debutInsp(false);
      return { Q, Paw };
    }

    _tiVolume() {
      const s = this.s, q0 = s.debit / 60;
      return (s.vt / 1000) / (s.forme === 'decel' ? q0 * 0.625 : q0) + 0.02;
    }
    _cycleVide() {
      return { n: 0, sPaw: 0, sPL: 0, sPpl: 0, sA: 0, ppic: -99, plMax: -99, plDyn: -99, pplMin: 99, vMax: 0, pelMax: 0, plMaxStat: 0, pplMaxStat: 0, aMax: 0, wf: [], qf: [], debut: this.t };
    }

    _debutInsp(parPatient) {
      this._finCycle();
      const dernier = this.tPhase;
      if (parPatient && dernier < 0.35 && this.cyc.nCourt) { /* double déclenchement déjà compté */ }
      this.phase = 'insp'; this.tPhase = 0; this.tCycle = 0; this.VTi = 0; this.VTv = 0; this.VTe = 0; this.qMax = 0;
      this.VTprog = 0; this.tiVol = null; this.declenche = parPatient; this.Vdep = this.V;
      const c = (this.cyc = this._cycleVide());
      c.vMin = this.V; c.aMin = this.a; c.pelMin = this.pel(this.V); c.plMin = this._pl(this.V / this.a);
      c.pplMinStat = this.d.ppl0 + (this.V - this.vRef) / this.d.ccw; c.patient = parPatient;
    }
    _debutExp() {
      const c = this.cyc;
      if (c.tiFin == null) c.tiFin = this.tCycle;
      c.tiTot = this.tCycle; c.vti = this.VTi; c.vtv = this.VTv;
      const n = this.neural;
      if (this.spontane && c.patient && n.actif && n.t < n.ti * 0.75 && this.tCycle > 0.1) { this.asyn.precoces++; this._noterAsyn('precoce'); }
      if (this.spontane && c.patient && (!n.actif || n.t > n.ti + 0.35)) { this.asyn.tardifs++; this._noterAsyn('tardif'); }
      if (this.demandeOccl && this.demandeOccl.type === 'insp') { this._debutOcclusion(); return; }
      this.phase = 'exp'; this.tPhase = 0;
    }

    // ---------- Occlusions ----------
    pauseInsp(duree) { this.demandeOccl = { type: 'insp', duree: duree || 2.5 }; }
    pauseExp(duree) { this.demandeOccl = { type: 'exp', duree: duree || 3 }; }
    _debutOcclusion() {
      const o = this.demandeOccl; this.demandeOccl = null;
      this.occl = Object.assign({ t: 0, min: 99, max: -99, vals: [], debut: this.Paw, cycle: this.cyc, ferme: false }, o);
    }
    _finOcclusion() {
      const o = this.occl; this.occl = null;
      const n = o.vals.length, q = o.vals.slice(Math.floor(n * 0.75)).sort((a, b) => a - b);
      const med = q[Math.floor(q.length / 2)];
      if (o.type === 'insp') {
        this.man.pplat = { v: med, t: this.t }; this.man.p1 = o.vals[Math.min(n - 1, 6)];
        this.phase = 'exp'; this.tPhase = 0;
      } else {
        const actif = o.max - o.min > 1.5 && !this.p.curare && this.neural.amp > 0;
        const base = actif ? o.vals.slice().sort((a, b) => b - a)[Math.floor(n * 0.1)] : med;
        this.man.peptot = { v: base, t: this.t };
        if (actif) {
          this.man.pocc = { v: base - o.min, t: this.t };
          this.man.p01 = { v: this.neural.amp * Math.sin((Math.PI / 2) * Math.pow(0.1 / this.neural.ti, 0.9)), t: this.t };
        }
        this._debutInsp(false);
      }
      if (this.surManoeuvre) this.surManoeuvre(o.type, this.man);
    }

    // ---------- Fin de cycle : mesures ----------
    _finCycle() {
      const c = this.cyc, s = this.s, d = this.d;
      if (c.n < 20 || c.vMin == null) return;
      const m = this.m, T = c.n * DT;
      m.t = this.t;
      m.vti = c.vtv != null ? c.vtv : this.VTv; m.vte = this.VTe;
      m.ppic = c.ppic; m.pmoy = c.sPaw / c.n; m.duree = T;
      m.pep = this.ev.deconnexion ? 0 : s.pep;
      m.peptot = Math.max(c.pelMin, 0); m.pplat = c.pelMax;
      m.pepi = Math.max(0, m.peptot - m.pep);
      const vt = Math.max(1, c.vMax - c.vMin);
      m.vt = vt; m.vtkg = vt / d.ppt;
      m.dp = m.pplat - m.peptot;
      m.crs = m.dp > 0.3 ? vt / m.dp : 0;
      m.plEI = c.plMaxStat; m.plEE = c.plMin; m.pplEI = c.pplMaxStat; m.pplEE = c.pplMinStat;
      const eL = (m.plEI - m.plEE) / vt, eW = (m.pplEI - m.pplEE) / vt;
      m.cl = eL > 0 ? 1 / eL : 0; m.ccw = eW > 0 ? 1 / eW : 0;
      m.ratioE = eL / (eL + eW); m.plRatio = m.pplat * m.ratioE;
      m.dpl = m.plEI - m.plEE; m.plDyn = c.plDyn;
      m.ti = c.tiFin || T / 3; m.tiTot = c.tiTot || m.ti; m.te = T - m.tiTot; m.ie = m.te / Math.max(0.05, m.tiTot);
      this.moyFR.push({ t: this.t, T, vte: m.vte, pat: c.patient }); if (this.moyFR.length > 8) this.moyFR.shift();
      const sT = this.moyFR.reduce((q, z) => q + z.T, 0);
      m.fr = (60 * this.moyFR.length) / sT;
      m.ve = (this.moyFR.reduce((q, z) => q + z.vte, 0) / sT) * 60 / 1000;
      m.veVraie = m.ve;
      m.assiste = c.patient;
      // résistance et stress index (VAC, débit carré, patient passif)
      if (s.mode === 'VAC' && s.forme === 'carre' && c.qf.length > 20) {
        const q = s.debit / 60;
        const n0 = Math.floor(c.wf.length * 0.95);
        m.res = Math.max(0, (c.ppic - m.pplat) / q);
        m.pauseMes = c.pPause != null && s.tplat >= 0.1 ? c.pPause : null;
        m.si = this.p.curare || !this.neural.amp ? stressIndex(c.wf, n0) : null;
      } else { m.res = null; m.si = null; m.pauseMes = null; }
      // puissance mécanique (forme simplifiée de Gattinoni)
      const vtl = vt / 1000;
      m.pm = s.mode === 'VAC'
        ? 0.098 * m.fr * vtl * Math.max(0, m.ppic - (s.forme === 'carre' ? m.dp / 2 : m.dp / 2.6))
        : 0.098 * m.fr * vtl * (s.pep + Math.max(0, m.ppic - s.pep));
      m.dpfr = 4 * m.dp + m.fr;
      // recrutement
      m.aEE = c.aMin; m.aEI = c.aMax; m.recrCourant = Math.max(0, c.aMax - c.aMin); m.eelv = c.vMin;
      this.plm = c.sPL / c.n; this.pplm = c.sPpl / c.n; this.aMoy = c.sA / c.n; this.pplMin = c.pplMin;
      m.effort = this.neural.amp; m.pmusActif = !this.p.curare && this.neural.actif;
      // espace mort et ventilation alvéolaire
      const surd = clamp((m.plEI - (d.pod - 1.5)) / 14, 0, 0.35);
      const bas = clamp((this.d.co0 * 0.75 - this.h.co) / this.d.co0, 0, 0.3) * 0.5;
      m.vdAlvF = clamp(d.vdAlv + 0.5 * surd + bas, 0, 0.75);
      const vdConv = d.vdAnat + d.vdInst;
      let vEff = vt - vdConv;
      if (vEff < 0.25 * vt) vEff = 0.25 * vt * Math.exp((vEff - 0.25 * vt) / (0.6 * vt)); // ventilation par diffusion/convection résiduelle
      m.vtAlv = Math.max(0, vEff) * (1 - m.vdAlvF);
      m.vd = vt - m.vtAlv; m.vdvt = m.vd / vt;
      this.VAinst = this.ev.deconnexion ? 0 : (m.vtAlv / 1000) * (60 / T);
      this.finInsp = this.t;
      if (s.mode === 'VCRP' && c.vti != null) {
        const err = s.vt - vt, comp = Math.max(8, vt / Math.max(3, m.ppic - s.pep));
        this.pinspReg = clamp(this.pinspReg + clamp(err / comp, -3, 3), 3, s.pmax - 5 - s.pep);
      }
      m.dureeRef = T;
      this._controleAlarmes();
      if (this.surCycle) this.surCycle(m);
    }

    // ---------- Gaz et hémodynamique ----------
    _gaz(dt) {
      const d = this.d, g = this.g;
      if (this.t - (this.finInsp || 0) > 1.6 * (this.m.dureeRef || 4)) this.VAinst *= Math.exp(-dt / 1.2);
      const VA = this.VAinst;
      // CO2 : bilan de masse (≈ +4 mmHg/min en apnée)
      g.paco2 += (dt * this.accelCO2 / 60) * (0.863 * d.vco2 - VA * g.paco2) / 43;
      g.paco2 = clamp(g.paco2, 12, 180);
      // O2 alvéolaire
      const pio2 = (G.PB - G.PH2O) * (this.ev.deconnexion ? 0.21 : this.s.fio2 / 100);
      const cible = pio2 - g.paco2 / 0.8;
      if (VA > 0.4) { const tau = clamp((this.V / 1000 + 0.6) / VA * 60, 5, 90); g.pAO2 += (dt * this.accelO2) * (cible - g.pAO2) / tau; }
      else g.pAO2 -= (dt / 60) * this.accelO2 * 0.863 * d.vo2 / (this.V / 1000 + 0.6);
      g.pAO2 = clamp(g.pAO2, 18, 680);
      this._tg = (this._tg || 0) + dt;
      if (this._tg >= 0.1) { this._gazInstant(this._tg); this._tg = 0; }
    }
    /** Shunt, sang artériel, débit cardiaque, pression artérielle. dt absent = équilibre immédiat. */
    _gazInstant(dt) {
      const d = this.d, g = this.g, p = this.p, m = this.m, ev = this.ev;
      // --- débit cardiaque
      const pao2v = this.gds ? this.gds.pao2 : 90;
      const chargeVD = d.pvr * (1 + 0.03 * Math.max(0, (m.plEI || 5) - 13) + 0.018 * Math.max(0, g.paco2 - 46) + 0.006 * Math.max(0, 65 - pao2v)
        + 0.03 * Math.max(0, (m.pepi || 0) - 4) + 0.35 * Math.max(0, 0.45 - this.aMoy));
      const post = clamp(1 - 0.32 * Math.max(0, chargeVD - 1.15), 0.35, 1);
      // ventricule droit en échec : l'excès de volume le dilate, comprime le ventricule gauche et ne fait plus monter le débit
      const vol = p.volemie > 0 ? p.volemie * clamp(1 - 4 * (1 - post), -0.6, 1) : p.volemie;
      const sensPre = clamp(0.020 - 0.012 * vol, 0.004, 0.05);
      const pre = clamp(1 + 0.05 * vol - sensPre * Math.max(0, this.pplm + 1), 0.2, 1.2);
      let vg = clamp(d.fevg / 55, 0.35, 1);
      if (d.fevg < 45) vg = Math.min(1, vg + 0.012 * Math.max(0, this.pplm + 1)); // décharge du VG par la pression positive
      vg = 0.45 + 0.55 * vg;
      let co = d.co0 * pre * post * vg * (1 + 0.004 * clamp(g.paco2 - 40, 0, 30));
      if (!p.curare) co *= 1 + 0.008 * Math.min(20, this.neural.amp);
      if (ev.pneumothorax) co *= 1 - 0.5 * ev.pneumothorax;
      if (this.gds && this.gds.sao2 < 0.6) co *= 0.8;
      co = clamp(co, 0.8, 14);
      const pam = clamp(co * d.svr + 4 + 1.5 * vol, 18, 150);
      const k = dt ? 1 - Math.exp(-dt / 6) : 1;
      this.h.co += (co - this.h.co) * k; this.h.pam += (pam - this.h.pam) * k;
      this.h.chargeVD = chargeVD;
      const fcBase = 72 * (1 - (p.rass <= -4 ? 0.08 : 0)) + 7 * (p.temp - 37);
      const fcC = clamp(fcBase + 26 * p.vasoplegie + 16 * p.norad + 60 * Math.max(0, 1 - pre * post) + 0.5 * Math.max(0, 80 - this.h.pam) + (this.gds && this.gds.sao2 < 0.88 ? 20 : 0) + (p.curare ? 0 : 0.8 * this.neural.amp), 38, 165);
      this.h.fc = this.h.fc ? this.h.fc + (fcC - this.h.fc) * k : fcC;
      const vpp = clamp(4 + (1 - vol) * 0.45 * Math.max(0, (m.dp || 8)) * (m.vtkg || 7) / 8, 2, 30);
      this.h.vpp = p.curare ? vpp : null;
      // --- shunt
      const nonAere = 1 - clamp(this.aMoy, 0, 1);
      const surd = clamp((this.plm - 11) / 30, 0, 0.25);                 // redistribution du débit vers les zones non aérées
      let sh = 0.03 + nonAere * (d.hpv + surd) * (1 - 0.35 * d.pvr * 0) + d.shuntSup + d.shuntSel;
      sh *= Math.pow(clamp(this.h.co / d.co0, 0.4, 2), 0.35);             // relation shunt-débit
      if (d.fop) sh += clamp((chargeVD - 1.12) * 0.4, 0, 0.16);           // foramen ovale perméable
      const pio2 = (G.PB - G.PH2O) * (this.s.fio2 / 100);
      const vq = d.vqBas * Math.exp(-Math.max(0, pio2 - 150) / 130);
      const eff = clamp(sh + 0.75 * vq, 0, 0.8);
      const ab = G.acideBase(g.paco2, d.hco3);
      const sang = G.arteriel({ pAO2: Math.max(g.pAO2, 20), shunt: eff, hb: p.hb, ph: ab.ph, temp: p.temp, vo2: d.vo2, co: this.h.co });
      this.gds = Object.assign(sang, { ph: ab.ph, hco3: ab.hco3, paco2: g.paco2, shunt: sh, shuntEff: eff });
      this.gds.pf = sang.pao2 / (this.s.fio2 / 100);
      const kS = dt ? 1 - Math.exp(-dt / 7) : 1;                          // délai de l'oxymètre
      g.spo2 += (100 * sang.sao2 - g.spo2) * kS;
      const vdA = m.vdAlvF == null ? d.vdAlv : m.vdAlvF;
      this.gds.etco2 = this.ev.deconnexion || this.VAinst < 0.05 ? 0 : g.paco2 * (1 - 0.8 * vdA) - 1;
      // --- pression intracrânienne
      const kp = p.htic ? 1 : 0.45;
      this.h.pic = Math.max(2, p.pic0 * Math.exp(kp * 0.035 * (g.paco2 - 38)) + kp * (0.35 * Math.max(0, this.pplm - 2) + 0.25 * Math.max(0, 60 - pao2v) + (p.position === 'DV' ? 6 : p.position === 'DD' ? 3 : 0)));
      this.h.ppc = this.h.pam - this.h.pic;
    }

    // ---------- Alarmes ----------
    _alarme(id) { const a = this.alarmes.find((x) => x.id === id); if (a) a.t = this.t; else this.alarmes.push({ id, t: this.t, depuis: this.t }); }
    _controleAlarmes() {
      const m = this.m, s = this.s;
      if (this.ev.deconnexion) this._alarme('deconnexion');
      if (m.vte < s.vteMin) this._alarme('vteMin');
      if (m.vte > s.vteMax) this._alarme('vteMax');
      if (this.moyFR.length >= 4) {
        if (m.ve < s.vmMin) this._alarme('vmMin');
        if (m.ve > s.vmMax) this._alarme('vmMax');
        if (m.fr > s.frMax) this._alarme('frMax');
      }
      if (m.vti > 80 && (m.vti - m.vte) / m.vti > (s.mode === 'VNI' ? 0.5 : 0.15) && this.moyFR.length >= 4) this._alarme('fuite');
      this.alarmes = this.alarmes.filter((a) => this.t - a.t < 6);
    }

    // ---------- Avance rapide ----------
    avancer(secondes) { const n = Math.round(secondes / DT); for (let i = 0; i < n; i++) this.pas(DT); }
    /** Amène le système à l'équilibre (≈ 30 min de physiologie). */
    equilibrer(cycles) {
      const c2 = this.accelCO2, o2 = this.accelO2, passif = this.p.curare || this.p.rass <= -5;
      this.accelCO2 = passif ? 400 : 45; this.accelO2 = 12;
      this.avancer(cycles || (passif ? 90 : 260));
      this.asyn = { efforts: 0, ineffectifs: 0, doubles: 0, auto: 0, tardifs: 0, precoces: 0, histo: [] };
      this.avancer(passif ? 8 : 60);
      this.accelCO2 = c2; this.accelO2 = o2;
      return this.etat();
    }

    /** Synthèse des grandeurs, utilisée par l'interface et la correction des cas. */
    etat() {
      const m = this.m, g = this.gds, h = this.h, d = this.d, s = this.s;
      const n = Math.max(1, this.asyn.efforts + this.asyn.auto);
      const fen = Math.min(60, Math.max(10, this.t));
      const recents = this.asyn.histo.filter((x) => this.t - x.t < fen && x.type !== 'tardif').length * (60 / fen);
      const effortsMin = Math.max(m.fr || 1, this._commande().fr, 1);
      return {
        vt: m.vt, vtkg: m.vtkg, vti: m.vti, vte: m.vte, fr: m.fr, ve: m.ve, ppic: m.ppic, pplat: m.pplat, pmoy: m.pmoy,
        pep: s.pep, peptot: m.peptot, pepi: m.pepi, dp: m.dp, crs: m.crs, res: m.res, si: m.si, pm: m.pm, dpfr: m.dpfr,
        ti: m.ti, te: m.te, ie: m.ie, cl: m.cl, ccw: m.ccw, plEI: m.plEI, plEE: m.plEE, plRatio: m.plRatio, ratioE: m.ratioE, dpl: m.dpl, plDyn: m.plDyn,
        pplEE: m.pplEE, pplEI: m.pplEI, eelv: m.eelv, aEE: m.aEE, aEI: m.aEI, recrCourant: m.recrCourant, vdvt: m.vdvt,
        fio2: s.fio2, pao2: g.pao2, sao2: 100 * g.sao2, spo2: this.g.spo2, paco2: g.paco2, ph: g.ph, hco3: g.hco3, pf: g.pf, etco2: g.etco2,
        shunt: 100 * g.shunt, svo2: 100 * g.svo2, pvo2: g.pvo2, do2: g.do2, cao2: g.ca,
        co: h.co, ic: h.co / d.bsa, pam: h.pam, fc: h.fc, pic: h.pic, ppc: h.ppc, vpp: h.vpp,
        effort: this._commande().amp, frNeurale: this._commande().fr, stim: this.stim,
        indexAsyn: Math.min(100, (100 * recents) / effortsMin), nAsyn: n,
        vr: (m.ve * g.paco2) / (d.ppt * 3.75), rsbi: m.vte > 0 ? m.fr / (m.vte / 1000) : null,
        ppt: d.ppt, imc: d.imc,
      };
    }

    // ---------- Manœuvre quasi statique : courbe pression-volume ----------
    courbePV(pMax, depuis) {
      const e = this.copie();
      const p0 = depuis == null ? 0 : depuis;
      e.p = Object.assign({}, e.p, { curare: true }); e.Pmus = 0;
      const ins = [], exp = [];
      // expiration complète jusqu'à p0
      const vers = (P) => { for (let k = 0; k < 60; k++) { e._aire(); const cible = Math.max(P, 0); const dp = cible - e.pel(e.V); e.V = Math.max(30, e.V + dp * 6); recrut(e, 0.06); } };
      const recrut = (z, dt) => { const pl = z._pl(z.V / z.a); for (let i = 0; i < N; i++) { if (pl > z.Po[i]) z.x[i] += (1 - z.x[i]) * dt / 0.35; else if (pl < z.Pc[i]) z.x[i] -= z.x[i] * dt / 0.8; } z._aire(); };
      e.x.fill(0); for (let k = 0; k < 4; k++) vers(Math.max(p0, e.d.aop, e.d.pcrit * 0));
      const v0 = e.V;
      for (let P = p0; P <= pMax; P += 0.5) { if (P >= e.d.aop) vers(P); ins.push([P, e.V - v0]); }
      for (let P = pMax; P >= p0; P -= 0.5) { if (P >= Math.min(e.d.aop, P)) vers(Math.max(P, e.d.aop)); exp.push([P, e.V - v0]); }
      return { ins, exp, aop: e.d.aop };
    }

    copie() {
      const e = Object.create(Moteur.prototype);
      Object.assign(e, this);
      e.x = Float64Array.from(this.x); e.s = Object.assign({}, this.s); e.p = Object.assign({}, this.p, { atcd: Object.assign({}, this.p.atcd) });
      e.g = Object.assign({}, this.g); e.h = Object.assign({}, this.h); e.m = Object.assign({}, this.m); e.ev = Object.assign({}, this.ev);
      e.neural = Object.assign({}, this.neural); e.asyn = { efforts: 0, ineffectifs: 0, doubles: 0, auto: 0, tardifs: 0, precoces: 0, histo: [] };
      e.cyc = Object.assign({}, this.cyc, { wf: this.cyc.wf.slice(), qf: this.cyc.qf.slice() }); e.man = {}; e.moyFR = this.moyFR.slice(); e.alarmes = [];
      e.surCycle = null; e.surManoeuvre = null; e.occl = null; e.demandeOccl = null; e.gds = Object.assign({}, this.gds);
      return e;
    }
  }

  /** Stress index : ajuste Paw = a·t^b + c sur la partie à débit constant (recherche sur b). */
  function stressIndex(wf, fin) {
    const deb = Math.max(12, Math.floor(fin * 0.15));
    const y = wf.slice(deb, fin), n = y.length;
    if (n < 15) return null;
    let best = null, bErr = Infinity;
    for (let b = 0.5; b <= 1.8; b += 0.01) {
      let sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let i = 0; i < n; i++) { const x = Math.pow((i + 1) / n, b); sx += x; sy += y[i]; sxx += x * x; sxy += x * y[i]; }
      const den = n * sxx - sx * sx; if (Math.abs(den) < 1e-12) continue;
      const a = (n * sxy - sx * sy) / den, c = (sy - a * sx) / n;
      let err = 0; for (let i = 0; i < n; i += 2) { const r = a * Math.pow((i + 1) / n, b) + c - y[i]; err += r * r; }
      if (err < bErr) { bErr = err; best = b; }
    }
    return best;
  }

  VS.Moteur = Moteur;
  VS.REGLAGES_DEFAUT = REGLAGES_DEFAUT;
  VS.LIMITES = LIMITES;
  VS.DT = DT;
  if (typeof module !== 'undefined') module.exports = VS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
