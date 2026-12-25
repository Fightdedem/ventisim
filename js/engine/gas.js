/* VentiSim — gaz du sang : courbe de dissociation, équation du shunt, équilibre acide-base. */
(function (root) {
  'use strict';
  const VS = (root.VS = root.VS || {});
  const PB = 760, PH2O = 47;

  /** Saturation (0-1), équation de Severinghaus, avec effet Bohr et température. */
  function sat(po2, ph, temp) {
    const p = Math.max(0.1, po2) * Math.pow(10, 0.48 * ((ph || 7.4) - 7.4)) * Math.pow(10, -0.024 * ((temp || 37) - 37));
    return 1 / (1 + 23400 / (p * p * p + 150 * p));
  }
  /** Contenu en O2 (mL/dL) — cours Échanges gazeux p.15 : Hb × 1,34 × SO2 + 0,003 × PO2. */
  const contenu = (po2, hb, ph, t) => hb * 1.34 * sat(po2, ph, t) + 0.003 * po2;

  /** PO2 correspondant à un contenu donné (dichotomie). */
  function po2DeContenu(c, hb, ph, t) {
    let a = 1, b = 700;
    if (contenu(b, hb, ph, t) <= c) return b;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (contenu(m, hb, ph, t) < c) a = m; else b = m;
    }
    return (a + b) / 2;
  }

  /** pH par Henderson-Hasselbalch ; HCO3 corrigé du tampon aigu (≈ +1 mmol/L pour +10 mmHg). */
  function acideBase(paco2, hco3Base) {
    // PaCO2 attendue pour le HCO3 chronique du patient (compensation rénale ≈ 3,5 mmol/L pour 10 mmHg)
    const ref = Math.max(20, 40 + (hco3Base - 24) / 0.35);
    const dPa = paco2 - (hco3Base > 26 ? ref : 40);
    const hco3 = Math.max(4, hco3Base + (dPa > 0 ? 0.1 : 0.2) * dPa);
    return { ph: 6.1 + Math.log10(hco3 / (0.0307 * Math.max(8, paco2))), hco3 };
  }

  /** Sang artériel à partir de la PAO2, du shunt et du débit (équation du shunt, régime stable). */
  function arteriel({ pAO2, shunt, hb, ph, temp, vo2, co }) {
    const cc = contenu(Math.max(pAO2, 1), hb, ph, temp);
    const avd = vo2 / (co * 10);                       // différence artério-veineuse (mL/dL)
    const s = Math.min(0.85, Math.max(0, shunt));
    let ca = cc - (s / (1 - s)) * avd;
    ca = Math.max(ca, 0.12 * hb * 1.34);
    const cv = Math.max(ca - avd, 0.05 * hb * 1.34);
    const pao2 = po2DeContenu(ca, hb, ph, temp);
    const pvo2 = po2DeContenu(cv, hb, ph, temp);
    return { pao2, sao2: sat(pao2, ph, temp), pvo2, svo2: sat(pvo2, ph, temp), ca, cv, do2: ca * co * 10 };
  }

  VS.Gaz = { PB, PH2O, sat, contenu, po2DeContenu, acideBase, arteriel };
  if (typeof module !== 'undefined') module.exports = VS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
