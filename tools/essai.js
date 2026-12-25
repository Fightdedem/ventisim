/* Banc d'essai en ligne de commande : affiche l'état d'équilibre d'un profil avec des réglages donnés.
 * node tools/essai.js                         → tous les profils avec leurs réglages de départ
 * node tools/essai.js '{"profil":"bpco","patient":{...},"reglages":{...},"incidents":{...}}' */
const VS = require('./charger.js');
const f = (x, n) => (x == null || Number.isNaN(x) ? '—' : Number(x).toFixed(n == null ? 0 : n));
function simuler(c) {
  const base = c.profil ? VS.Patient.PROFILS.find((q) => q.id === c.profil).patient : {};
  const p = VS.Patient.creer(Object.assign({}, base, c.patient || {}, { atcd: Object.assign({}, base.atcd, (c.patient || {}).atcd) }));
  const e = new VS.Moteur(p, c.reglages);
  if (c.incidents) { Object.assign(e.ev, c.incidents); e.majPatient(); }
  const s = e.equilibrer();
  return { e, s };
}
function ligne(nom, s, e) {
  const as = e.asyn;
  return `${nom.padEnd(22)} PPT ${f(s.ppt)} VT ${f(s.vt)} (${f(s.vtkg, 1)}) FR ${f(s.fr)} VE ${f(s.ve, 1)} | Ppic ${f(s.ppic)} Pplat ${f(s.pplat, 1)} PEPtot ${f(s.peptot, 1)} dP ${f(s.dp, 1)} Crs ${f(s.crs)} R ${f(s.res)} SI ${f(s.si, 2)} PM ${f(s.pm)} | PLei ${f(s.plEI, 1)} PLee ${f(s.plEE, 1)} PLr ${f(s.plRatio, 1)} Peso ${f(s.pplEE, 1)} EL/E ${f(s.ratioE, 2)} CL ${f(s.cl)} aEE ${f(s.aEE, 2)} rec ${f(s.recrCourant, 2)} EELV ${f(s.eelv)}
${''.padEnd(22)} pH ${f(s.ph, 2)} PaCO2 ${f(s.paco2)} PaO2 ${f(s.pao2)} P/F ${f(s.pf)} SpO2 ${f(s.spo2)} EtCO2 ${f(s.etco2)} VD/VT ${f(s.vdvt, 2)} VR ${f(s.vr, 1)} Qs ${f(s.shunt)}% SvO2 ${f(s.svo2)} | IC ${f(s.ic, 1)} PAM ${f(s.pam)} FC ${f(s.fc)} VPP ${f(s.vpp)} PIC ${f(s.pic)} PPC ${f(s.ppc)} | effort ${f(s.effort, 1)} FRn ${f(s.frNeurale)} asyn ${f(s.indexAsyn)}% (ineff ${as.ineffectifs} dbl ${as.doubles} auto ${as.auto} tard ${as.tardifs} prec ${as.precoces})`;
}
module.exports = { simuler, ligne, VS };
if (require.main === module) {
  if (process.argv[2]) { const { e, s } = simuler(JSON.parse(process.argv[2])); console.log(ligne('essai', s, e)); }
  else for (const pr of VS.Patient.PROFILS) {
    const { e, s } = simuler({ profil: pr.id, reglages: VS.reglagesDepart(pr.id) });
    console.log(ligne(pr.id, s, e));
  }
}
