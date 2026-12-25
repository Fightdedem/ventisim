/* VentiSim — courbes du ventilateur (pression, débit, volume, pression œsophagienne) et vue du poumon. */
(function () {
  'use strict';
  const VS = window.VS, UI = VS.UI, { h, nb } = UI;
  const COUL = { paw: '#4c9be8', q: '#1fa67a', v: '#d08a1a', peso: '#c77dd6', fond: '#0f1a20', grille: '#22333b', texte: '#9fb4bc', clair: '#e8f0f2' };
  const COURBES = {
    paw: { nom: 'Pression (Paw)', u: 'cmH2O', min: 0, max: 30, pas: 10, d: 0 },
    q: { nom: 'Débit', u: 'L/min', min: -60, max: 60, pas: 30, d: 0 },
    v: { nom: 'Volume', u: 'mL', min: 0, max: 600, pas: 200, d: 0 },
    peso: { nom: 'Pression œsophagienne', u: 'cmH2O', min: 0, max: 15, pas: 5, d: 1 },
  };
  const LARG = 12; // secondes affichées

  class Ondes {
    constructor(opts) {
      this.opts = opts || {}; this.series = (opts && opts.series) || ['paw', 'q', 'v'];
      this.buf = []; this.t0 = 0; this.ech = {};
      for (const k in COURBES) this.ech[k] = { min: COURBES[k].min, max: COURBES[k].max };
      this.cv = h('canvas.ondes', { role: 'img', 'aria-label': 'Courbes de pression, débit et volume en fonction du temps' });
      this.el = h('div.ondes-cadre', this.cv);
      this.ctx = this.cv.getContext('2d');
      if (!this.opts.muet) {
        const pos = (e) => { const r = this.cv.getBoundingClientRect(); this.cur = Math.min(1, Math.max(0, (e.clientX - r.left - this.mg) / (r.width - this.mg - 6))); this.sale = true; };
        this.cv.addEventListener('pointermove', pos); this.cv.addEventListener('pointerdown', pos);
        this.cv.addEventListener('pointerleave', () => { this.cur = null; this.sale = true; });
      }
      this.mg = this.opts.muet ? 0 : 40;
      this.ro = new ResizeObserver(() => this.taille()); this.ro.observe(this.el);
    }
    choisir(series) { this.series = series; this.taille(); }
    taille() { const r = this.el.getBoundingClientRect(); if (!r.width) return; const d = Math.min(2, window.devicePixelRatio || 1); this.L = r.width; this.H = r.height; this.cv.width = r.width * d; this.cv.height = r.height * d; this.ctx.setTransform(d, 0, 0, d, 0, 0); this.sale = true; }
    vider() { this.buf = []; }
    ajouter(e) {
      this.buf.push({ t: e.t, paw: e.Paw, q: e.Q * 60, v: e.V - e.Vdep, peso: e.Ppl + 0.35 * Math.sin(e.t * 2 * Math.PI * (e.h.fc || 70) / 60), insp: e.phase === 'insp', pat: e.phase === 'insp' && e.declenche, oc: !!e.occl });
      const lim = e.t - LARG; while (this.buf.length && this.buf[0].t < lim - 0.02) this.buf.shift();
      this.t = e.t; this.sale = true;
    }
    _echelles() {
      for (const k of this.series) {
        let a = Infinity, b = -Infinity; for (const p of this.buf) { if (p[k] < a) a = p[k]; if (p[k] > b) b = p[k]; }
        if (!Number.isFinite(a)) continue; const c = COURBES[k], s = this.ech[k];
        let max = c.max, min = c.min, pas = c.pas;
        if (k === 'q') { const m = Math.max(Math.abs(a), Math.abs(b)) * 1.1; const n = [30, 60, 90, 120, 180, 240].find((x) => x >= m) || 240; max = n; min = -n; pas = n / 2; }
        else if (k === 'v') { max = [300, 600, 900, 1200, 1800].find((x) => x >= b * 1.05) || 2400; pas = max / 3; min = a < -60 ? -pas : 0; }
        else { const cr = k === 'paw' ? [20, 30, 40, 50, 60, 80, 100] : [10, 15, 20, 30, 40]; max = cr.find((x) => x >= b * 1.05) || 120; pas = max <= 15 ? 5 : max <= 50 ? 10 : 20; min = a < -1 ? -Math.ceil(-a / pas) * pas : 0; }
        if (max > s.max || (max < s.max && this.t - (s.tc || 0) > 6)) { s.max = max; s.tc = this.t; }
        if (min < s.min || (min > s.min && this.t - (s.tm || 0) > 6)) { s.min = min; s.tm = this.t; }
        pas = k === 'q' ? s.max / 2 : k === 'v' ? s.max / 3 : s.max <= 15 ? 5 : s.max <= 50 ? 10 : 20; if (k === 'q') s.min = -s.max;
        s.pasv = (s.max - s.min) / Math.max(2, Math.round((s.max - s.min) / pas));
      }
    }
    dessiner() {
      if (!this.sale || !this.L) return; this.sale = false; if (this.boucles) return this._boucles(); this._echelles();
      const c = this.ctx, n = this.series.length, H = this.H / n, mg = this.mg, W = this.L - mg - 6;
      c.fillStyle = COUL.fond; c.fillRect(0, 0, this.L, this.H);
      const x = (t) => mg + ((t % LARG) / LARG) * W; const tete = this.t == null ? 0 : (this.t % LARG) / LARG;
      this.series.forEach((k, i) => {
        const y0 = i * H, s = this.ech[k], ht = this.opts.muet ? 6 : 20, y = (v) => y0 + H - 7 - ((v - s.min) / (s.max - s.min)) * (H - ht - 9);
        if (!this.opts.muet) {
          c.font = '11px system-ui, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.lineWidth = 1;
          const nPas = Math.round((s.max - s.min) / s.pasv);
          for (let j = 0; j <= nPas; j++) { const v = s.min + j * s.pasv; c.strokeStyle = Math.abs(v) < 1e-6 ? '#3a5059' : COUL.grille; c.beginPath(); c.moveTo(mg, y(v)); c.lineTo(mg + W, y(v)); c.stroke(); c.fillStyle = COUL.texte; if (H > 74 || j % 2 === 0) c.fillText(nb(v, 0), mg - 6, y(v)); }
          c.textAlign = 'left'; c.fillStyle = COUL[k]; c.fillRect(mg + 2, y0 + 8, 10, 3); c.fillStyle = COUL.clair; c.fillText(COURBES[k].nom, mg + 17, y0 + 10); const w = c.measureText(COURBES[k].nom).width; c.fillStyle = COUL.texte; c.fillText(COURBES[k].u, mg + 23 + w, y0 + 10);
        }
        // tracé balayé : la partie récente à gauche de la tête, l'ancienne à droite
        c.strokeStyle = COUL[k]; c.lineWidth = 2; c.lineJoin = 'round'; c.beginPath(); let prev = null;
        for (const p of this.buf) {
          const f = (p.t % LARG) / LARG, vieux = Math.floor(p.t / LARG) < Math.floor(this.t / LARG);
          if (vieux && f < tete + 0.025) { prev = null; continue; }
          const X = mg + f * W, Y = y(p[k]); if (prev == null || f < prev) c.moveTo(X, Y); else c.lineTo(X, Y); prev = f;
        }
        c.stroke();
        if (!this.opts.muet && k === 'paw') { // repère des cycles déclenchés par le patient
          let av = false; c.fillStyle = COUL.clair; for (const p of this.buf) { const f = (p.t % LARG) / LARG, vieux = Math.floor(p.t / LARG) < Math.floor(this.t / LARG); if (p.pat && !av && !(vieux && f < tete + 0.025)) { const X = mg + f * W; c.beginPath(); c.moveTo(X, y0 + H - 1); c.lineTo(X - 4, y0 + H - 7); c.lineTo(X + 4, y0 + H - 7); c.fill(); } av = p.pat; }
        }
      });
      if (this.cur != null && this.buf.length > 10) this._curseur(c, W, H, tete);
    }
    /** Boucles pression-volume et débit-volume : dernier cycle en trait plein, cycle précédent atténué. */
    _boucles() {
      const c = this.ctx, B = this.buf; c.fillStyle = COUL.fond; c.fillRect(0, 0, this.L, this.H); if (B.length < 20) return;
      const deb = []; for (let i = 1; i < B.length; i++) if (B[i].insp && !B[i - 1].insp) deb.push(i); const n = deb.length; if (n < 2) return;
      const cyc = [n > 2 ? B.slice(deb[n - 3], deb[n - 2] + 1) : null, B.slice(deb[n - 2], deb[n - 1] + 1), B.slice(deb[n - 1])];
      const vertical = this.L < 560, w = vertical ? this.L : this.L / 2, H = vertical ? this.H / 2 : this.H; const pts = cyc.flat().filter(Boolean);
      const haut = (v, l) => l.find((x) => x >= v) || l[l.length - 1]; const vM = haut(Math.max(...pts.map((p) => p.v)) * 1.05, [300, 600, 900, 1200, 1800, 2400]);
      const G = [{ x: 'paw', y: 'v', nom: 'Boucle pression-volume', nx: 'Pression (cmH2O)', ny: 'Volume (mL)', x0: Math.min(0, Math.floor(Math.min(...pts.map((p) => p.paw)) / 5) * 5), x1: haut(Math.max(...pts.map((p) => p.paw)) * 1.05, [20, 30, 40, 60, 80, 100, 120]), y0: 0, y1: vM, px: 10, py: vM / 3, c: COUL.paw },
        { x: 'v', y: 'q', nom: 'Boucle débit-volume', nx: 'Volume (mL)', ny: 'Débit (L/min)', x0: 0, x1: vM, px: vM / 3, c: COUL.q }]; const qM = haut(Math.max(...pts.map((p) => Math.abs(p.q))) * 1.08, [30, 60, 90, 120, 180, 240]); Object.assign(G[1], { y0: -qM, y1: qM, py: qM / 2 }); if (G[0].x1 > 60) G[0].px = 20;
      G.forEach((g, i) => {
        const ox = vertical ? 0 : i * w, oy = vertical ? i * H : 0, X = (v) => ox + 44 + ((v - g.x0) / (g.x1 - g.x0)) * (w - 58), Y = (v) => oy + H - 36 - ((v - g.y0) / (g.y1 - g.y0)) * (H - 66);
        c.font = '11px system-ui, sans-serif'; c.lineWidth = 1; c.textBaseline = 'middle'; c.textAlign = 'right';
        for (let v = g.y0; v <= g.y1 + 1e-6; v += g.py) { c.strokeStyle = Math.abs(v) < 1e-6 ? '#3a5059' : COUL.grille; c.beginPath(); c.moveTo(X(g.x0), Y(v)); c.lineTo(X(g.x1), Y(v)); c.stroke(); c.fillStyle = COUL.texte; c.fillText(nb(v), X(g.x0) - 6, Y(v)); }
        c.textAlign = 'center'; for (let v = g.x0; v <= g.x1 + 1e-6; v += g.px) c.fillText(nb(v), X(v), oy + H - 26); c.fillText(g.nx, ox + w / 2 + 15, oy + H - 10);
        c.textAlign = 'left'; c.fillStyle = COUL.clair; c.fillText(g.nom, ox + 44, oy + 12); const tw = c.measureText(g.nom).width; c.fillStyle = COUL.texte; c.fillText(g.ny, ox + 52 + tw, oy + 12);
        cyc.forEach((cy, j) => { if (!cy || cy.length < 3) return; c.globalAlpha = j === 0 ? 0.35 : 1; c.strokeStyle = g.c; c.lineWidth = 2; c.beginPath(); cy.forEach((p, k) => { const x = X(Math.max(g.x0, p[g.x])), y = Y(Math.max(g.y0, p[g.y])); if (k) c.lineTo(x, y); else c.moveTo(x, y); }); c.stroke(); c.globalAlpha = 1; });
      });
    }
    _curseur(c, W, H, tete) {
      const f = this.cur, b = Math.floor(this.t / LARG) * LARG, tc = f <= tete ? b + f * LARG : b - LARG + f * LARG;
      let p = null, e = 1; for (const q of this.buf) { const d = Math.abs(q.t - tc); if (d < e) { e = d; p = q; } } if (!p || e > 0.1) return;
      const X = this.mg + f * W; c.strokeStyle = '#8aa2ab'; c.lineWidth = 1; c.beginPath(); c.moveTo(X, 0); c.lineTo(X, this.H); c.stroke();
      c.font = '600 12px system-ui, sans-serif'; c.textBaseline = 'middle';
      this.series.forEach((k, i) => { const t = nb(p[k], COURBES[k].d) + ' ' + COURBES[k].u, w = c.measureText(t).width + 12, g = X + w + 8 > this.L ? X - w - 6 : X + 6; c.fillStyle = '#1d2d35'; c.fillRect(g, i * H + 20, w, 20); c.fillStyle = COUL.clair; c.textAlign = 'left'; c.fillText(t, g + 6, i * H + 30); });
    }
    detruire() { this.ro.disconnect(); }
  }

  /** Vue du poumon : chaque disque est un territoire (toujours aéré, recruté, instable, non aéré). */
  class Poumon {
    constructor() {
      this.cv = h('canvas', { role: 'img', 'aria-label': 'Schéma du poumon : territoires aérés et non aérés' }); this.el = h('div.poumon-cadre', this.cv); this.ctx = this.cv.getContext('2d');
      this.pts = [];
      const dans = (x, y) => { const s = x < 0 ? -1 : 1, X = Math.abs(x); // bord externe bombé, bord interne creusé par le médiastin
        const ext = 0.98 * Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(y - 0.06) / 0.98, 2.4))), int = s < 0 ? 0.17 + 0.13 * Math.exp(-Math.pow((y + 0.1) / 0.4, 2)) : 0.17 + 0.27 * Math.exp(-Math.pow((y + 0.2) / 0.42, 2)); return X < ext && X > int; };
      const pas = 0.128; for (let j = 0, y = -0.9; y <= 0.95; y += pas * 0.88, j++) for (let x = -1; x <= 1; x += pas) { const X = x + (j % 2 ? pas / 2 : 0); if (dans(X, y)) this.pts.push({ x: X, y }); }
      this.pts.sort((a, b) => a.y - b.y || Math.abs(a.x) - Math.abs(b.x)); // du sternum (haut) au rachis (bas)
      const m = this.pts.length; this.ptsDV = this.pts.map((_, i) => this.pts[(i * 37) % m]); // décubitus ventral : aération plus homogène
      this.ro = new ResizeObserver(() => { const r = this.el.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1); if (!r.width) return; this.L = r.width; this.H = r.height; this.cv.width = r.width * d; this.cv.height = r.height * d; this.ctx.setTransform(d, 0, 0, d, 0, 0); }); this.ro.observe(this.el);
    }
    dessiner(e) {
      if (!this.L) return; const c = this.ctx, d = e.d, dv = e.p.position === 'DV', P = dv ? this.ptsDV : this.pts, n = P.length, st = getComputedStyle(this.el), coul = (v) => st.getPropertyValue(v).trim();
      const cA = coul('--p-aere'), cR = coul('--p-recrute'), cN = coul('--p-ferme'), cS = coul('--p-surd');
      c.clearRect(0, 0, this.L, this.H); const k = Math.min(this.L / 2.15, this.H / 2.05), cx = this.L / 2, cy = this.H / 2;
      const pl = e.PL || 0, gonf = 0.8 + 0.028 * Math.min(12, Math.max(-6, pl)); const nA = Math.round(d.aere * n), nR = Math.round(d.recr * n);
      for (let i = 0; i < n; i++) {
        const p = P[i], y = dv ? -p.y : p.y; let coulr, r = 0.054 * gonf;
        if (i < nA) { coulr = pl - (i / Math.max(1, nA)) * 5 > d.pod - 3 ? cS : cA; if (coulr === cS) r *= 1.12; }
        else if (i < nA + nR) { const u = e.x[Math.min(23, Math.floor(((i - nA) / nR) * 24))]; coulr = u > 0.5 ? cR : cN; r *= 0.55 + 0.45 * u; }
        else { coulr = cN; r = 0.031; }
        c.fillStyle = coulr; c.beginPath(); c.arc(cx + p.x * k, cy + y * k, Math.max(1.5, r * k), 0, 6.283); c.fill();
      }
    }
    detruire() { this.ro.disconnect(); }
  }
  UI.Ondes = Ondes; UI.Poumon = Poumon; UI.COUL = COUL;
})();
