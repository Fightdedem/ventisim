/* VentiSim — réglages de départ proposés pour chaque profil type. */
(function (root) {
  'use strict';
  const VS = (root.VS = root.VS || {});
  const DEPART = {
    sain: { mode: 'VAC', vt: 500, fr: 14, pep: 5, fio2: 40, debit: 50 },
    'sdra-leger': { mode: 'VAC', vt: 360, fr: 22, pep: 7, fio2: 45, debit: 55 },
    'sdra-modere': { mode: 'VAC', vt: 430, fr: 26, pep: 10, fio2: 70, debit: 60 },
    'sdra-severe': { mode: 'VAC', vt: 420, fr: 28, pep: 10, fio2: 90, debit: 60 },
    'sdra-obese': { mode: 'VAC', vt: 330, fr: 26, pep: 10, fio2: 70, debit: 60 },
    bpco: { mode: 'VAC', vt: 500, fr: 14, pep: 5, fio2: 35, debit: 70, pmax: 50 },
    asthme: { mode: 'VAC', vt: 420, fr: 12, pep: 0, fio2: 60, debit: 80, pmax: 80 },
    oap: { mode: 'VAC', vt: 420, fr: 20, pep: 8, fio2: 60, debit: 60 },
    obese: { mode: 'VAC', vt: 400, fr: 18, pep: 8, fio2: 50, debit: 60 },
    htic: { mode: 'VAC', vt: 500, fr: 17, pep: 5, fio2: 40, debit: 60 },
    fibrose: { mode: 'VAC', vt: 380, fr: 24, pep: 5, fio2: 50, debit: 60 },
    sevrage: { mode: 'AI', ai: 10, pep: 5, fio2: 35, cyclage: 25 },
  };
  VS.DEPART = DEPART;
  VS.reglagesDepart = (id) => Object.assign({}, VS.REGLAGES_DEFAUT, DEPART[id] || {});
})(typeof globalThis !== 'undefined' ? globalThis : this);
