/* Balayage de réglages : node tools/sensib.js */
const { simuler, VS } = require('./essai.js');
const f = (x, n) => (x == null || Number.isNaN(x) ? '—' : Number(x).toFixed(n || 0));
function tab(titre, cas) {
  console.log('\n## ' + titre);
  for (const [n, c] of cas) { const { s, e } = simuler(c);
    console.log(`${n.padEnd(20)} VT/kg ${f(s.vtkg,1)} FR ${f(s.fr)} Ppic ${f(s.ppic)} Pplat ${f(s.pplat,1)} PEPt ${f(s.peptot,1)} dP ${f(s.dp,1)} Crs ${f(s.crs)} SI ${f(s.si,2)} rec ${f(s.recrCourant,2)} aEE ${f(s.aEE,2)} PLei ${f(s.plEI,1)} PLee ${f(s.plEE,1)} PLr ${f(s.plRatio,1)} | pH ${f(s.ph,2)} CO2 ${f(s.paco2)} PaO2 ${f(s.pao2)} P/F ${f(s.pf)} Sp ${f(s.spo2)} Qs ${f(s.shunt)} VDVT ${f(s.vdvt,2)} VR ${f(s.vr,1)} IC ${f(s.ic,1)} PAM ${f(s.pam)} PIC ${f(s.pic)} | eff ${f(s.effort,1)} FRn ${f(s.frNeurale)} asy ${f(s.indexAsyn)} [i${e.asyn.ineffectifs} d${e.asyn.doubles} a${e.asyn.auto} t${e.asyn.tardifs} p${e.asyn.precoces}/${e.asyn.efforts}] ti ${f(s.ti,2)}`); }
}
const D = (id, r, p, inc) => ({ profil: id, reglages: Object.assign(VS.reglagesDepart(id), r), patient: p, incidents: inc });
module.exports = { tab, D };
if (require.main === module) {
  tab('PEP, SDRA modéré recrutable', [0, 5, 8, 10, 12, 14, 16, 18, 20].map((x) => ['PEP ' + x, D('sdra-modere', { pep: x })]));
  tab('PEP, SDRA sévère peu recrutable', [5, 8, 10, 12, 15, 18].map((x) => ['PEP ' + x, D('sdra-severe', { pep: x })]));
  tab('PEP, SDRA obèse', [5, 10, 14, 18, 22].map((x) => ['PEP ' + x, D('sdra-obese', { pep: x })]));
  tab('PEP, obèse', [0, 5, 8, 12, 16].map((x) => ['PEP ' + x, D('obese', { pep: x })]));
  tab('VT, SDRA modéré', [4, 5, 6, 8, 10, 12].map((x) => ['VT ' + x + ' mL/kg', D('sdra-modere', { vt: x * 71 })]));
  tab('VT, SDRA sévère', [4, 5, 6, 8].map((x) => ['VT ' + x + ' mL/kg', D('sdra-severe', { vt: x * 70 })]));
  tab('DV', [['modéré DD', D('sdra-modere', {})], ['modéré DV', D('sdra-modere', {}, { position: 'DV' })], ['sévère DD', D('sdra-severe', {})], ['sévère DV', D('sdra-severe', {}, { position: 'DV' })], ['sévère HC', D('sdra-severe', {}, { humid: 'HC' })]]);
  tab('BPCO', [['départ', D('bpco', {})], ['PEP 0', D('bpco', { pep: 0 })], ['PEP 8', D('bpco', { pep: 8 })], ['FR 20', D('bpco', { fr: 20 })], ['FR 20 VT 600', D('bpco', { fr: 20, vt: 600 })], ['FR 10', D('bpco', { fr: 10 })], ['débit 40', D('bpco', { debit: 40 })]]);
  tab('Asthme', [['départ', D('asthme', {})], ['FR 20 VT 500', D('asthme', { fr: 20, vt: 500 })], ['FR 8 VT 350', D('asthme', { fr: 8, vt: 350 })], ['PEP 8', D('asthme', { pep: 8 })]]);
  tab('VPC / VCRP', [['VPC 14', D('sdra-modere', { mode: 'VPC', pinsp: 14, ti: 0.9 })], ['VCRP 430', D('sdra-modere', { mode: 'VCRP', vt: 430, ti: 0.9 })], ['décélérant', D('sdra-modere', { forme: 'decel' })]]);
  const ev = { curare: false, rass: 0 };
  tab('AI, sevrage', [0, 5, 8, 10, 15, 20].map((x) => ['AI ' + x, D('sevrage', { ai: x })]));
  tab('AI, BPCO éveillé', [['AI 10', D('bpco', { mode: 'AI', ai: 10 }, ev)], ['AI 20', D('bpco', { mode: 'AI', ai: 20 }, ev)], ['AI 20 cyc 50', D('bpco', { mode: 'AI', ai: 20, cyclage: 50 }, ev)], ['AI 12 PEP 0', D('bpco', { mode: 'AI', ai: 12, pep: 0 }, ev)], ['trig dur', D('bpco', { mode: 'AI', ai: 15, pep: 0, trigType: 'pression', trigPression: 5 }, ev)]]);
  tab('SDRA et effort', [['VAC éveil', D('sdra-modere', {}, { curare: false, rass: -1 })], ['VAC 300 éveil', D('sdra-modere', { vt: 300, debit: 80, tplat: 0 }, { curare: false, rass: 0 })], ['AI 8', D('sdra-modere', { mode: 'AI', ai: 8 }, { curare: false, rass: 0 })], ['Pmus 20', D('sdra-modere', { mode: 'AI', ai: 8 }, { curare: false, effortAuto: false, pmus: 20, frPat: 30 })]]);
  tab('HTIC', [['départ', D('htic', {})], ['FR 10', D('htic', { fr: 10 })], ['FR 24', D('htic', { fr: 24 })], ['PEP 15', D('htic', { pep: 15 })]]);
  tab('OAP', [['PEP 0', D('oap', { pep: 0 })], ['PEP 8', D('oap', { pep: 8 })], ['PEP 12', D('oap', { pep: 12 })]]);
  tab('Incidents (poumon sain)', [['bouchon', D('sain', {}, {}, { obstruction: 0.6 })], ['sélective', D('sain', {}, {}, { selective: true })], ['pneumothorax', D('sain', {}, {}, { pneumothorax: 1 })], ['fuite', D('sain', {}, {}, { fuite: 1 })], ['bronchospasme', D('sain', {}, {}, { bronchospasme: 1 })], ['déconnexion', D('sain', {}, {}, { deconnexion: true })]]);
}
