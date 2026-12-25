/* VentiSim — incidents simulables et gestes du clinicien (partagés par le simulateur et les cas). */
(function (root) {
  'use strict';
  const VS = (root.VS = root.VS || {});
  VS.INCIDENTS = {
    obstruction: { nom: 'Bouchon ou plicature de la sonde', ev: { obstruction: 0.6 }, resout: ['aspirer', 'changer-sonde'] },
    selective: { nom: 'Intubation sélective', ev: { selective: true }, resout: ['retirer-sonde'] },
    pneumothorax: { nom: 'Pneumothorax compressif', ev: { pneumothorax: 1 }, resout: ['exsuffler'] },
    fuite: { nom: 'Fuite au ballonnet', ev: { fuite: 1 }, resout: ['regonfler', 'changer-sonde'] },
    deconnexion: { nom: 'Déconnexion du circuit', ev: { deconnexion: true }, resout: ['reconnecter'] },
    bronchospasme: { nom: 'Bronchospasme', ev: { bronchospasme: 1 }, resout: ['bronchodilatateurs'] },
    atelectasie: { nom: 'Atélectasie', ev: { atelectasie: true }, resout: ['aspirer', 'recruter'] },
  };
  VS.GESTES = {
    aspirer: { nom: 'Aspirer dans la sonde', retour: 'Passage de la sonde d’aspiration.' },
    'retirer-sonde': { nom: 'Vérifier le repère et retirer la sonde de 2 cm', retour: 'Repère de la sonde vérifié et ajusté.' },
    exsuffler: { nom: 'Exsuffler puis drainer le thorax', retour: 'Décompression à l’aiguille ou au doigt, puis drainage.' },
    regonfler: { nom: 'Contrôler et regonfler le ballonnet', retour: 'Pression du ballonnet ramenée entre 20 et 30 cmH2O.' },
    reconnecter: { nom: 'Vérifier et reconnecter le circuit', retour: 'Circuit vérifié de la machine au patient.' },
    bronchodilatateurs: { nom: 'Bronchodilatateurs en aérosol', retour: 'Nébulisation de bêta-2 mimétiques.' },
    'changer-sonde': { nom: 'Changer la sonde d’intubation', retour: 'Sonde remplacée.' },
    recruter: { nom: 'Manœuvre de recrutement', retour: 'Pression maintenue à 40 cmH2O pendant 10 secondes.' },
  };
  /** Applique un geste ; renvoie la liste des incidents résolus. */
  VS.appliquerGeste = function (moteur, geste) {
    const resolus = [];
    for (const [id, inc] of Object.entries(VS.INCIDENTS)) {
      const actif = Object.keys(inc.ev).some((k) => moteur.ev[k]);
      if (actif && inc.resout.includes(geste)) { for (const k of Object.keys(inc.ev)) delete moteur.ev[k]; resolus.push(id); }
    }
    if (geste === 'recruter') moteur.x.fill(1);
    if (geste === 'bronchodilatateurs') moteur.p.beta2 = true;
    moteur.majPatient();
    return resolus;
  };
  VS.declencherIncident = function (moteur, id) { Object.assign(moteur.ev, VS.INCIDENTS[id].ev); moteur.majPatient(); };

  /** Correction d'une étape de réglage : compare l'état d'équilibre aux objectifs. */
  VS.evaluer = function (etat, objectifs) {
    let pts = 0, tot = 0;
    const lignes = objectifs.map((o) => {
      const v = etat[o.m];
      const ok = v != null && !Number.isNaN(v) && (o.min == null || v >= o.min) && (o.max == null || v <= o.max);
      const w = o.poids || 1; tot += w; if (ok) pts += w;
      return { objectif: o, valeur: v, ok };
    });
    return { lignes, score: tot ? pts / tot : 1 };
  };
  if (typeof module !== 'undefined') module.exports = VS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
