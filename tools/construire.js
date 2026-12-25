/* Valide le contenu, simule les cas cliniques et génère js/contenu.js.
 * node tools/construire.js [--verifier]   (--verifier : valide sans écrire) ; [--cas id] : détaille un cas */
const marge = (o, borne) => (o.m === 'ph' ? 0.015 : 0.015 * Math.abs(borne)); // écart minimal entre la solution et la borne d'un objectif
const fs = require('fs'), path = require('path');
const { ligne, VS } = require('./essai.js');
const R = path.join(__dirname, '..'), C = path.join(R, 'content');
const err = [], avert = [];
const COURS = ['bases-physio', 'ventilateur', 'echanges-gazeux', 'pression-oeso', 'vili', 'vt-fr', 'decubitus-ventral', 'definition-sdra', 'long-terme', 'obstructif', 'assistee-sevrage', 'alarmes', 'situations'];
const lire = (d) => fs.existsSync(path.join(C, d)) ? fs.readdirSync(path.join(C, d)).filter((f) => f.endsWith('.json')).sort().map((f) => {
  try { return { f: d + '/' + f, j: JSON.parse(fs.readFileSync(path.join(C, d, f), 'utf8')) }; } catch (e) { err.push(`${d}/${f} : JSON invalide (${e.message})`); return null; } }).filter(Boolean) : [];
const txt = (o, k, w) => { if (typeof o[k] !== 'string' || !o[k].trim()) err.push(`${w} : champ « ${k} » manquant`); else if (/<[a-z/]/i.test(o[k]) || /\$[^ ]*\\/.test(o[k])) err.push(`${w} : HTML ou LaTeX dans « ${k} »`); };
function props(q, w) {
  if (!Array.isArray(q.propositions) || q.propositions.length !== 5) { err.push(`${w} : il faut 5 propositions`); return; }
  const n = q.propositions.filter((p) => p.v === true).length;
  if (n < 1 || n > 4) err.push(`${w} : ${n} proposition(s) juste(s), attendu 1 à 4`);
  q.propositions.forEach((p, i) => { txt(p, 't', w + ' ' + 'ABCDE'[i]); txt(p, 'e', w + ' ' + 'ABCDE'[i]); if (typeof p.v !== 'boolean') err.push(`${w} ${'ABCDE'[i]} : v doit être un booléen`); });
}
const cleP = new Set(Object.keys(VS.Patient.DEFAUT)), cleR = new Set(Object.keys(VS.REGLAGES_DEFAUT)), TRT = ['position', 'curare', 'rass', 'humid', 'norad', 'volemie', 'beta2', 'no', 'sondeID', 'temp'];
function cles(o, set, w) { for (const k of Object.keys(o || {})) if (!set.has(k)) err.push(`${w} : clé inconnue « ${k} »`); }
function bornes(r, w) { for (const [k, v] of Object.entries(r || {})) { const l = VS.LIMITES[k]; if (l && (v < l[0] || v > l[1])) err.push(`${w} : ${k}=${v} hors limites ${l[0]}-${l[1]}`); } }

const qcm = [], ids = new Set();
for (const { f, j } of lire('qcm')) { if (!Array.isArray(j)) { err.push(f + ' : tableau attendu'); continue; }
  for (const q of j) { const w = `${f} ${q.id}`; if (ids.has(q.id)) err.push(w + ' : identifiant en double'); ids.add(q.id);
    if (!COURS.includes(q.cours)) err.push(w + ' : cours inconnu ' + q.cours); ['id', 'theme', 'question', 'explication', 'source'].forEach((k) => txt(q, k, w));
    if (![1, 2, 3].includes(q.niveau)) err.push(w + ' : niveau 1 à 3'); props(q, w); qcm.push(q); } }
const fiches = [];
for (const { f, j } of lire('fiches')) { ['id', 'titre', 'resume', 'source'].forEach((k) => txt(j, k, f)); if (!COURS.includes(j.id)) err.push(f + ' : id inconnu');
  if (!Array.isArray(j.essentiel) || j.essentiel.length < 3) err.push(f + ' : essentiel'); (j.sections || []).forEach((s, i) => { txt(s, 'titre', f + ' section ' + i); txt(s, 'texte', f + ' section ' + i); });
  (j.essais || []).forEach((e, i) => { txt(e, 'consigne', f + ' essai ' + i); if (!VS.Patient.PROFILS.some((p) => p.id === e.profil)) err.push(`${f} essai ${i} : profil inconnu`); cles(e.patient, cleP, f + ' essai'); cles(e.reglages, cleR, f + ' essai'); bornes(e.reglages, f + ' essai'); }); fiches.push(j); }
fiches.sort((a, b) => COURS.indexOf(a.id) - COURS.indexOf(b.id));

const seul = process.argv.includes('--cas') ? process.argv[process.argv.indexOf('--cas') + 1] : null;
function moteur(p, r, inc) { const e = new VS.Moteur(VS.Patient.creer(p), r); if (inc && Object.keys(inc).length) { for (const k of Object.keys(inc)) if (VS.INCIDENTS[k]) Object.assign(e.ev, VS.INCIDENTS[k].ev); else e.ev[k] = inc[k]; e.majPatient(); } return e; }
const fus = (a, b) => Object.assign({}, a, b || {}, { atcd: Object.assign({}, (a || {}).atcd, (b || {}).atcd) });
const cas = [];
for (const { f, j } of lire('cas')) {
  if (seul && j.id !== seul) continue;
  ['id', 'titre', 'theme', 'resume', 'histoire', 'synthese', 'source'].forEach((k) => txt(j, k, f));
  const prof = VS.Patient.PROFILS.find((p) => p.id === j.profil); if (!prof) { err.push(f + ' : profil inconnu ' + j.profil); continue; }
  cles(j.patient, cleP, f); cles(j.reglages, cleR, f); bornes(j.reglages, f);
  const baseP = fus(prof.patient, j.patient), baseR = Object.assign(VS.reglagesDepart(j.profil), j.reglages);
  let P = baseP, Rg = baseR;
  (j.etapes || []).forEach((e, i) => { const w = `${f} étape ${i + 1}`;
    if (e.type === 'info') { err.push(w + ' : écran sans question ; place son texte dans « contexte » de l\'étape suivante'); return; }
    if ('contexte' in e) txt(e, 'contexte', w);
    if (e.type === 'qcm') { txt(e, 'question', w); txt(e, 'explication', w); props(e, w); }
    else if (e.type === 'incident') { txt(e, 'texte', w); txt(e, 'explication', w); if (!VS.INCIDENTS[e.incident]) err.push(w + ' : incident inconnu'); else (e.attendus || []).forEach((g) => { if (!VS.INCIDENTS[e.incident].resout.includes(g)) err.push(`${w} : ${g} ne résout pas ${e.incident}`); }); if (!(e.attendus || []).length) err.push(w + ' : attendus manquants'); }
    else if (e.type === 'reglage') {
      ['titre', 'consigne', 'explication'].forEach((k) => txt(e, k, w));
      const d = e.depart; let inc = {};
      if (d) { cles(d.patient, cleP, w); cles(d.reglages, cleR, w); bornes(d.reglages, w); P = fus(baseP, d.patient); Rg = Object.assign({}, baseR, d.reglages); inc = d.incidents || {}; }
      const s = e.solution || {}; cles(s.patient, cleP, w); cles(s.reglages, cleR, w); bornes(s.reglages, w);
      for (const k of Object.keys(s.patient || {})) if (!TRT.includes(k)) err.push(`${w} : la solution modifie « ${k} », non accessible à l'étudiant`); else if (e.traitements && !e.traitements.includes(k)) err.push(`${w} : « ${k} » absent de traitements`);
      if (!Array.isArray(e.objectifs) || !e.objectifs.length) { err.push(w + ' : objectifs manquants'); return; }
      e.objectifs.forEach((o) => { txt(o, 'label', w); txt(o, 'pourquoi', w); });
      if ((e.traitements || []).includes('temp') !== (e.tempCible != null)) err.push(w + ' : « temp » et « tempCible » vont ensemble');
      if (e.tempCible != null && !(P.temp > e.tempCible)) err.push(`${w} : rien à traiter, la température de départ (${P.temp}) ne dépasse pas ${e.tempCible}`);
      if (e.tempCible != null && 'temp' in (s.patient || {}) && s.patient.temp !== e.tempCible) err.push(`${w} : la solution met la température à ${s.patient.temp}, l'étudiant ne peut obtenir que ${e.tempCible}`);
      const av = moteur(P, Rg, inc), s0 = av.equilibrer(), r0 = VS.evaluer(s0, e.objectifs);
      const P1 = fus(P, s.patient), R1 = Object.assign({}, Rg, s.reglages);
      const ap = moteur(P1, R1, inc), s1 = ap.equilibrer(), r1 = VS.evaluer(s1, e.objectifs);
      e.objectifs.forEach((o) => { if (!(o.m in s1)) err.push(`${w} : grandeur inconnue ${o.m}`); });
      if (r0.score >= 1) err.push(w + ' : l\'état de départ remplit déjà tous les objectifs');
      r1.lignes.filter((l) => !l.ok).forEach((l) => err.push(`${w} : solution hors objectif « ${l.objectif.label} » (valeur ${l.valeur == null ? 'absente' : l.valeur.toFixed(2)})`));
      r1.lignes.forEach((l) => { const o = l.objectif, v = l.valeur; if (l.ok && ((o.max != null && v > o.max - marge(o, o.max)) || (o.min != null && v < o.min + marge(o, o.min)))) avert.push(`${w} : marge faible sur « ${o.label} » (${v.toFixed(2)})`); });
      if (seul) { console.log(`\n${w} — ${e.titre}\nAVANT  ${ligne('', s0, av)}\nAPRÈS  ${ligne('', s1, ap)}`); r1.lignes.forEach((l) => console.log(`  ${l.ok ? 'ok ' : 'NON'} ${l.objectif.label} → ${l.valeur == null ? '—' : l.valeur.toFixed(2)}`)); }
      P = P1; Rg = R1;
    } else err.push(`${w} : type inconnu ${e.type}`); });
  cas.push(j);
}
cas.sort((a, b) => (a.ordre || 99) - (b.ordre || 99) || a.id.localeCompare(b.id));
avert.forEach((a) => console.log('attention : ' + a));
if (err.length) { console.error(`\n${err.length} erreur(s) :\n- ` + err.join('\n- ')); process.exit(1); }
console.log(`Contenu valide : ${qcm.length} QCM, ${fiches.length} fiches, ${cas.length} cas.`);
if (!process.argv.includes('--verifier') && !seul) {
  fs.writeFileSync(path.join(R, 'js', 'contenu.js'), '/* Fichier généré par tools/construire.js à partir de content/. Ne pas modifier à la main. */\n(function(r){var V=r.VS=r.VS||{};V.CONTENU=' + JSON.stringify({ qcm, fiches, cas }).replace(/</g, '\\u003c') + ';})(typeof globalThis!=="undefined"?globalThis:this);\n');
  console.log('js/contenu.js régénéré.');
}
