/* VentiSim — modèle de patient : paramètres saisis, antécédents, grandeurs dérivées, profils types.
 * Modèle pédagogique simplifié. Ne pas utiliser pour soigner un patient réel. */
(function (root) {
  'use strict';
  const VS = (root.VS = root.VS || {});

  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  /** Poids prédit par la taille (kg). Cours VT/FR p.6 : 50 (H) ou 45,5 (F) + 0,91 × (taille − 152,4). */
  function ppt(sexe, taille) {
    return (sexe === 'F' ? 45.5 : 50) + 0.91 * (taille - 152.4);
  }

  const DEFAUT = {
    nom: 'Patient',
    sexe: 'H',
    age: 55,
    taille: 175,
    poids: 75,
    atcd: {
      bpco: false, asthme: false, tabac: false, fibrose: false,
      insuffCardiaque: false, htap: false, hta: false, fop: false,
      insuffRenale: false, cirrhose: false, neuromusculaire: false,
      immunodepression: false, grossesse: false,
    },
    // Poumon
    aere: 0.95,          // fraction du poumon aérée en permanence (« baby lung »)
    recrutable: 0.03,    // fraction supplémentaire recrutable par la pression
    raw: 4,              // résistance des voies aériennes hors sonde (cmH2O/L/s)
    pcrit: 0,            // pression critique de limitation du débit expiratoire (cmH2O)
    aop: 0,              // pression d'ouverture des voies aériennes (cmH2O)
    vdAlv: 0.1,          // fraction d'espace mort alvéolaire
    shuntSup: 0.0,       // shunt additionnel non lié à l'aération
    vqBas: 0.04,         // fraction de débit vers des territoires à bas VA/Q
    // Paroi, abdomen
    paroi: 1,            // facteur de compliance de paroi (1 = normale)
    pia: 6,              // pression intra-abdominale (mmHg)
    // Métabolisme, sang
    temp: 37,
    hb: 12,
    hco3: 24,
    // Hémodynamique
    volemie: 0,          // −2 (hypovolémie sévère) à +2 (surcharge)
    fevg: 60,
    vasoplegie: 0,       // 0 à 1
    norad: 0,            // µg/kg/min
    // Neurologie, commande ventilatoire
    rass: -5,
    curare: true,
    effortAuto: true,
    pmus: 8,             // effort manuel (cmH2O) si effortAuto = false
    frPat: 20,           // fréquence neurale manuelle si effortAuto = false
    forceMusc: 80,       // pression inspiratoire maximale (cmH2O)
    pic0: 10,            // pression intracrânienne de base (mmHg)
    htic: false,         // autorégulation / compliance cérébrale altérée
    // Interface, circuit, traitements
    interface: 'sonde',  // sonde | tracheo | masque
    sondeID: 7.5,
    humid: 'ECH',        // ECH (filtre échangeur) | HC (humidificateur chauffant)
    position: 'DD',      // DD | proclive | DV
    no: false,           // monoxyde d'azote inhalé
    peso: false,         // sonde œsophagienne en place
    beta2: false,        // bronchodilatateurs
  };

  /** Fusion profonde (atcd) d'un profil partiel sur le profil par défaut. */
  function creer(partiel) {
    const p = Object.assign({}, DEFAUT, partiel || {});
    p.atcd = Object.assign({}, DEFAUT.atcd, (partiel && partiel.atcd) || {});
    return p;
  }

  /** Résistance de sonde : ΔP = k1·Q + k2·Q² (Q en L/s), dépend du diamètre à la puissance ~5 (turbulent). */
  function sonde(p) {
    if (p.interface === 'masque') return { k1: 0.8, k2: 0.6 };
    const d = clamp(p.sondeID, 5, 10);
    const l = p.interface === 'tracheo' ? 0.6 : 1;
    return { k1: 1.3 * Math.pow(8 / d, 4) * l, k2: 4.8 * Math.pow(8 / d, 4.9) * l };
  }

  /** Grandeurs physiologiques dérivées des paramètres saisis et des antécédents. */
  function deriver(p, ev) {
    ev = ev || {};
    const a = p.atcd;
    const d = {};
    d.ppt = ppt(p.sexe, p.taille);
    d.imc = p.poids / Math.pow(p.taille / 100, 2);
    d.bsa = Math.sqrt((p.taille * p.poids) / 3600);
    const age = p.age;

    // --- Poumon
    let aere = p.aere, recr = p.recrutable;
    let c0 = 1.6 * d.ppt;             // compliance pulmonaire « spécifique » (mL/cmH2O) à poumon entier
    let v0 = 12 * d.ppt;              // volume à PL = 0
    let raw = p.raw, kexp = 1.15, pcrit = p.pcrit, vdAlv = p.vdAlv, vqBas = p.vqBas;
    let hco3 = p.hco3, pvr = 1, vco2 = 1, fevg = p.fevg, force = p.forceMusc;
    let pod = 16;                     // pression transpulmonaire de début de surdistension
    if (a.bpco) {
      c0 *= 1.3; v0 *= 1.35; raw += 7; kexp = 1.7; pcrit = Math.max(pcrit, 5);
      vdAlv += 0.2; vqBas += 0.14; pvr += 0.15;
    }
    if (a.asthme) { raw += 2; kexp = 2; vqBas += 0.04; }
    if (a.tabac) { vqBas += 0.03; raw += 0.5; }
    if (a.fibrose) { c0 *= 0.5; v0 *= 0.7; vdAlv += 0.1; vqBas += 0.1; pvr += 0.2; pod -= 2; }
    if (a.htap) pvr += 0.4;
    if (a.insuffCardiaque) fevg = Math.min(fevg, 35);
    if (a.insuffRenale) hco3 -= 4;
    if (a.neuromusculaire) force = Math.min(force, 28);
    let ppl0Sup = 0, ccwF = 1;
    if (a.grossesse) { ppl0Sup += 2; ccwF *= 0.8; vco2 *= 1.15; hco3 -= 4; }
    if (a.cirrhose) { ppl0Sup += 1; hco3 -= 1; }
    c0 *= 1 - clamp((age - 60) * 0.002, 0, 0.06);
    vqBas += clamp((age - 50) * 0.0015, 0, 0.06);
    if (p.beta2) raw = 3 + (raw - 3) * 0.65;
    if (ev.bronchospasme) { raw += 22 * ev.bronchospasme; kexp = Math.max(kexp, 1.6); pcrit = Math.max(pcrit, 3); vqBas += 0.12 * ev.bronchospasme; }

    // --- Paroi thoracique et pression pleurale
    let ccw = 2.1 * d.ppt * p.paroi * ccwF;
    const surIMC = clamp(d.imc - 27, 0, 40);
    ccw *= 1 - clamp(surIMC * 0.008, 0, 0.3);
    const surPIA = clamp(p.pia - 8, 0, 25);
    ccw *= 1 - clamp(surPIA * 0.025, 0, 0.5);
    let ppl0 = -1 + 12.5 * (1 - clamp(aere + recr * 0.4, 0, 1)) + 0.3 * surIMC + 0.35 * surPIA + ppl0Sup;

    // --- Position
    let hpv = 0.47;                   // part du débit qui traverse les zones non aérées
    if (p.position === 'proclive') { ppl0 -= 1 + 0.08 * surIMC + 0.1 * surPIA; }
    if (p.position === 'DV') {
      const gain = 0.35 * recr;       // recrutement dorsal
      aere += gain; recr -= gain;
      hpv *= 0.68; vdAlv *= 0.8; ccw *= 0.82; pvr -= 0.12; pod += 1.5; ppl0 -= 1;
    }
    if (p.no) { hpv *= 0.85; pvr -= 0.2; }

    // --- Incidents
    if (ev.selective) { aere *= 0.55; recr *= 0.5; d.shuntSel = 0.17; } else d.shuntSel = 0;
    if (ev.pneumothorax) { aere *= 1 - 0.4 * ev.pneumothorax; recr *= 1 - 0.6 * ev.pneumothorax; ppl0 += 9 * ev.pneumothorax; ccw *= 1 - 0.45 * ev.pneumothorax; }
    if (ev.atelectasie) { aere *= 0.75; recr += 0.12; }

    d.aere = clamp(aere, 0.06, 1);
    d.recr = clamp(recr, 0, 1 - d.aere);
    d.c0 = c0; d.v0 = v0; d.pod = pod; d.w = 3;
    d.ccw = Math.max(ccw, 25); d.ppl0 = ppl0;
    d.raw = raw; d.kexp = kexp; d.pcrit = pcrit; d.aop = p.aop;
    const s = sonde(p);
    const obs = ev.obstruction ? 1 + 7 * ev.obstruction : 1;
    d.k1 = s.k1 * obs; d.k2 = s.k2 * obs;

    // --- Échanges gazeux
    const vdAnat = (p.interface === 'masque' ? 2.2 : 1.1) * d.ppt;
    const vdInst = p.interface === 'masque' ? 60 : (p.humid === 'ECH' ? 80 : 25);
    d.vdAnat = vdAnat; d.vdInst = vdInst;
    d.vdAlv = clamp(vdAlv, 0, 0.7);
    d.hpv = hpv; d.shuntSup = p.shuntSup; d.vqBas = clamp(vqBas, 0, 0.5);
    d.fop = a.fop;
    d.hco3 = Math.max(8, hco3);
    const fTemp = Math.pow(1.1, p.temp - 37);
    const fCalme = p.curare ? 0.88 : (p.rass <= -4 ? 0.93 : p.rass >= 1 ? 1.15 : 1);
    // masse métabolique : poids ajusté (PPT + 25 % de l'excès)
    const masse = Math.max(35, Math.min(p.poids, d.ppt + 0.25 * Math.max(0, p.poids - d.ppt)));
    d.vco2 = 3.1 * masse * fTemp * fCalme * vco2 * (1 - clamp((age - 50) * 0.003, 0, 0.12)); // mL/min
    d.vo2 = d.vco2 / 0.8;

    // --- Hémodynamique
    d.fevg = fevg; d.pvr = Math.max(0.5, pvr);
    d.co0 = 2.9 * d.bsa * (1 - clamp((age - 50) * 0.004, 0, 0.16)) * (1 + 0.35 * p.vasoplegie) * Math.pow(fTemp, 0.5);
    d.svr0 = 80 / (2.9 * d.bsa * (1 - clamp((age - 50) * 0.004, 0, 0.16))) * (a.hta ? 1.12 : 1) * (a.cirrhose ? 0.85 : 1);
    d.svr = d.svr0 * (1 - 0.75 * p.vasoplegie) * (1 + 0.85 * p.norad / (p.norad + 0.35));

    // --- Muscles et commande
    d.force = force;
    return d;
  }

  const PROFILS = [
    { id: 'sain', nom: 'Poumon sain (bloc opératoire)', famille: 'Référence',
      resume: 'Adulte sans maladie respiratoire, anesthésié et curarisé.',
      patient: { nom: 'Poumon sain', sexe: 'H', age: 45, taille: 175, poids: 74, aere: 0.93, recrutable: 0.05, raw: 3 } },
    { id: 'sdra-leger', nom: 'SDRA léger', famille: 'SDRA',
      resume: 'Pneumopathie virale, atteinte bilatérale débutante.',
      patient: { nom: 'SDRA léger', sexe: 'F', age: 52, taille: 165, poids: 66, aere: 0.55, recrutable: 0.18, raw: 5, vdAlv: 0.24, temp: 38.2, vasoplegie: 0.15 } },
    { id: 'sdra-modere', nom: 'SDRA modéré recrutable', famille: 'SDRA',
      resume: 'Pneumonie bactérienne, bonne réponse attendue à la PEP.',
      patient: { nom: 'SDRA modéré', sexe: 'H', age: 58, taille: 176, poids: 82, aere: 0.35, recrutable: 0.3, raw: 5.5, vdAlv: 0.32, temp: 38.5, vasoplegie: 0.35, norad: 0.15 } },
    { id: 'sdra-severe', nom: 'SDRA sévère peu recrutable', famille: 'SDRA',
      resume: '« Baby lung » très réduit, peu de gain avec la PEP.',
      patient: { nom: 'SDRA sévère', sexe: 'H', age: 61, taille: 174, poids: 80, aere: 0.25, recrutable: 0.08, raw: 6, vdAlv: 0.42, temp: 38.7, vasoplegie: 0.45, norad: 0.35 } },
    { id: 'sdra-obese', nom: 'SDRA chez un patient obèse', famille: 'SDRA',
      resume: 'IMC 45, pression pleurale élevée, fermeture des voies aériennes.',
      patient: { nom: 'SDRA et obésité', sexe: 'F', age: 49, taille: 163, poids: 120, aere: 0.4, recrutable: 0.32, raw: 6, aop: 9, vdAlv: 0.24, temp: 38, vasoplegie: 0.2, norad: 0.1 } },
    { id: 'bpco', nom: 'BPCO en décompensation', famille: 'Obstructif',
      resume: 'Limitation du débit expiratoire, PEP intrinsèque, hypercapnie chronique.',
      patient: { nom: 'BPCO', sexe: 'H', age: 68, taille: 172, poids: 64, aere: 0.95, recrutable: 0.03, raw: 9, pcrit: 6, vdAlv: 0.14, hco3: 32, atcd: { bpco: true, tabac: true } } },
    { id: 'asthme', nom: 'Asthme aigu grave', famille: 'Obstructif',
      resume: 'Résistances très élevées, hyperinflation dynamique menaçante.',
      patient: { nom: 'Asthme aigu grave', sexe: 'F', age: 29, taille: 166, poids: 60, aere: 0.95, recrutable: 0.03, raw: 26, pcrit: 4, vdAlv: 0.2, vqBas: 0.12, atcd: { asthme: true } } },
    { id: 'oap', nom: 'OAP cardiogénique', famille: 'Cardiaque',
      resume: 'Insuffisance cardiaque gauche, œdème très recrutable.',
      patient: { nom: 'OAP', sexe: 'H', age: 74, taille: 170, poids: 78, aere: 0.5, recrutable: 0.35, raw: 7, vdAlv: 0.2, fevg: 28, volemie: 1.5, atcd: { insuffCardiaque: true, hta: true } } },
    { id: 'obese', nom: 'Obésité morbide', famille: 'Paroi',
      resume: 'Poumon sain comprimé par la paroi et l’abdomen, atélectasies.',
      patient: { nom: 'Obésité', sexe: 'F', age: 44, taille: 165, poids: 135, aere: 0.68, recrutable: 0.26, raw: 5, aop: 6, vdAlv: 0.14 } },
    { id: 'htic', nom: 'Traumatisme crânien grave', famille: 'Neurologique',
      resume: 'Hypertension intracrânienne : PaCO2 et PAM à surveiller de près.',
      patient: { nom: 'Traumatisé crânien', sexe: 'H', age: 27, taille: 180, poids: 77, aere: 0.88, recrutable: 0.08, raw: 3.5, htic: true, pic0: 19, position: 'proclive' } },
    { id: 'fibrose', nom: 'Fibrose pulmonaire', famille: 'Restrictif',
      resume: 'Poumon rigide, non recrutable, HTAP associée.',
      patient: { nom: 'Fibrose', sexe: 'H', age: 70, taille: 171, poids: 68, aere: 0.62, recrutable: 0.02, raw: 5, atcd: { fibrose: true, htap: true } } },
    { id: 'sevrage', nom: 'Patient en sevrage', famille: 'Sevrage',
      resume: 'Éveillé, en aide inspiratoire, candidat à l’épreuve de ventilation spontanée.',
      patient: { nom: 'Sevrage', sexe: 'H', age: 63, taille: 173, poids: 76, aere: 0.66, recrutable: 0.12, raw: 5, vdAlv: 0.2, rass: 0, curare: false, forceMusc: 55, humid: 'HC' } },
  ];

  VS.clamp = clamp;
  VS.Patient = { DEFAUT, PROFILS, creer, deriver, ppt,
    profil(id) { const x = PROFILS.find((q) => q.id === id); return x ? creer(x.patient) : creer(); } };
  if (typeof module !== 'undefined') module.exports = VS;
})(typeof globalThis !== 'undefined' ? globalThis : this);
