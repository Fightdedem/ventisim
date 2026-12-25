/* VentiSim — outils d'interface : création d'éléments, texte enrichi, nombres, stockage local. */
(function () {
  'use strict';
  const VS = window.VS, UI = (VS.UI = VS.UI || {});

  /** h('div.classe', {attributs}, enfants…) */
  function h(sel, attrs, ...enf) {
    const m = sel.split('.'); const el = document.createElement(m[0] || 'div');
    if (m.length > 1) el.className = m.slice(1).join(' ');
    if (attrs && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { enf.unshift(attrs); attrs = null; }
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className += ' ' + v;
      else if (k === 'text') el.textContent = typo(v);
      else if (k === 'style') el.style.cssText = v;
      else if (k in el && k !== 'list' && k !== 'form' && typeof v !== 'string') el[k] = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    ajouter(el, enf); return el;
  }
  function ajouter(el, enf) { for (const e of enf.flat(3)) { if (e == null || e === false) continue; el.append(e instanceof Node ? e : document.createTextNode(typo(e))); } }
  const poser = (el, ...enf) => { ajouter(el, enf); return el; };
  const vider = (el) => { el.replaceChildren(); return el; };

  /** Texte enrichi limité : **gras**, listes, ### sous-titres, tableaux. Aucun HTML n'est interprété. */
  const typo = (t) => String(t).replace(/ ([?!:;%»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (?=(?:mL|cmH2O|mmHg|kg|L\/min|ans|h|min|s)\b)/g, '$1\u00a0').replace(/'/g, '’');
  function enligne(t) { return typo(t).split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((x) => (x.startsWith('**') && x.endsWith('**') && x.length > 4 ? h('strong', { text: x.slice(2, -2) }) : document.createTextNode(x))); }
  function riche(texte) {
    const out = document.createDocumentFragment(); const L = String(texte || '').replace(/\r/g, '').split('\n'); let i = 0;
    while (i < L.length) {
      const l = L[i].trim();
      if (!l) { i++; continue; }
      if (/^#{2,4} /.test(l)) { out.append(h('h4', enligne(l.replace(/^#+ /, '')))); i++; continue; }
      if (l.startsWith('|')) {
        const r = []; while (i < L.length && L[i].trim().startsWith('|')) { r.push(L[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())); i++; }
        const tete = r.length > 1 && r[1].every((c) => /^:?-{2,}:?$/.test(c)); const corps = tete ? r.slice(2) : r;
        out.append(h('div.defile', h('table.tab', tete && h('thead', h('tr', r[0].map((c) => h('th', { scope: 'col' }, enligne(c))))), h('tbody', corps.map((c) => h('tr', c.map((x) => h('td', enligne(x)))))))));
        continue;
      }
      if (/^([-•]|\d+[.)]) /.test(l)) {
        const num = /^\d/.test(l), it = []; const re = num ? /^\d+[.)] / : /^[-•] /;
        while (i < L.length && re.test(L[i].trim())) { it.push(L[i].trim().replace(re, '')); i++; }
        out.append(h(num ? 'ol' : 'ul', it.map((x) => h('li', enligne(x))))); continue;
      }
      const p = []; while (i < L.length && L[i].trim() && !/^(\||#{2,4} |[-•] |\d+[.)] )/.test(L[i].trim())) { p.push(L[i].trim()); i++; }
      out.append(h('p', enligne(p.join(' '))));
    }
    return out;
  }

  /** Nombre à la française. */
  function nb(x, d) { if (x == null || !Number.isFinite(x)) return '—'; const s = x.toFixed(d || 0); return (Number(s) === 0 ? s.replace('-', '') : s).replace('.', ',').replace('-', '−'); }

  // --- icônes (traits simples)
  const I = {
    accueil: 'M3 11l9-7 9 7M5 10v10h5v-6h4v6h5V10', sim: 'M3 12h3l2-6 3 12 3-9 2 3h5', cas: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3',
    qcm: 'M4 6l2 2 3-4M4 14l2 2 3-4M12 7h8M12 15h8', cours: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14', suivi: 'M4 20V10M10 20V4M16 20v-7M21 20H3',
    ok: 'M4 12l5 5L20 6', non: 'M6 6l12 12M18 6L6 18', alerte: 'M12 4l9 16H3zM12 10v4M12 17.5v.5', lune: 'M20 14A8 8 0 1 1 10 4a7 7 0 0 0 10 10z', soleil: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5',
    plus: 'M12 5v14M5 12h14', moins: 'M5 12h14', pause: 'M8 5v14M16 5v14', lecture: 'M7 4l13 8-13 8z', fleche: 'M5 12h14M13 6l6 6-6 6', retour: 'M19 12H5M11 6l-6 6 6 6', horloge: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2', goutte: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z', calcul: 'M5 3h14v18H5zM8 7h8M8 12h2M14 12h2M8 16h2M14 16h2',
  };
  function icone(n, t) { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('width', t || 20); s.setAttribute('height', t || 20); s.setAttribute('aria-hidden', 'true'); s.setAttribute('class', 'ico'); const p = document.createElementNS(s.namespaceURI, 'path'); p.setAttribute('d', I[n]); s.append(p); return s; }

  // --- fenêtre et messages
  function fenetre(titre, contenu, opts) {
    opts = opts || {};
    const d = h('dialog.fenetre' + (opts.large ? '.large' : ''), { 'aria-label': titre }, h('div.fen-tete', h('h2', titre), h('button.rond', { type: 'button', 'aria-label': 'Fermer', onclick: () => d.close() }, icone('non', 18))), h('div.fen-corps', contenu));
    d.addEventListener('click', (e) => { if (e.target === d) d.close(); });
    d.addEventListener('close', () => { d.remove(); if (opts.fermeture) opts.fermeture(); });
    document.body.append(d); d.showModal(); return d;
  }
  let zone;
  function message(t, type) { if (!zone) { zone = h('div.messages', { role: 'status', 'aria-live': 'polite' }); document.body.append(zone); } [...zone.children].forEach((x) => { if (x.textContent === typo(t)) x.remove(); }); while (zone.children.length > 2) zone.firstChild.remove(); const m = h('div.message' + (type ? '.' + type : ''), t); zone.append(m); setTimeout(() => m.remove(), 4200); }

  // --- stockage local
  const CLE = 'ventisim.v1';
  const VIDE = () => ({ theme: 'auto', qcm: {}, cas: {}, examens: [], patients: [], calculs: { faits: 0, justes: 0 } });
  let mem;
  const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  /** Cas commencés et non terminés. Clé à part, relue avant chaque écriture : deux onglets ouverts ne s'effacent pas l'un l'autre. */
  const CLE_CAS = 'ventisim.encours.v1';
  const EnCours = {
    tous() { try { const o = JSON.parse(localStorage.getItem(CLE_CAS) || '{}'); return objet(o) ? o : {}; } catch (e) { return {}; } },
    poser(o) { try { localStorage.setItem(CLE_CAS, JSON.stringify(o)); return true; } catch (e) { return false; } },
    ecrire(id, x) { const o = this.tous(); o[id] = x; return this.poser(o); },
    oter(id) { const o = this.tous(); if (id in o) { delete o[id]; this.poser(o); } },
    /** Empreinte de la structure d'un cas : une sauvegarde n'est reprise que si les étapes n'ont pas changé. */
    empreinte(c) { return c.etapes.map((e) => [e.type, e.incident || '', (e.propositions || []).length, ...(e.objectifs || []).map((o) => o.m)].join(',')).join(';'); },
    valable(c, x) { return objet(x) && x.v === 1 && x.sig === this.empreinte(c) && Number.isInteger(x.i) && x.i >= 0 && x.i < c.etapes.length && Array.isArray(x.notes) && objet(x.P) && objet(x.R); },
    lire(c) { const x = this.tous()[c.id]; return this.valable(c, x) ? x : null; },
    /** Cas à reprendre, le plus récent d'abord. */
    liste() { const o = this.tous(); return VS.CONTENU.cas.filter((c) => this.valable(c, o[c.id])).map((c) => ({ c, x: o[c.id] })).sort((a, b) => b.x.t - a.x.t); },
  };
  const Store = {
    get d() { if (!mem) { try { mem = Object.assign(VIDE(), JSON.parse(localStorage.getItem(CLE) || '{}')); } catch (e) { mem = VIDE(); } } return mem; },
    sauver() { try { localStorage.setItem(CLE, JSON.stringify(this.d)); return true; } catch (e) { message('Enregistrement impossible sur cet appareil.', 'alerte'); return false; } },
    effacer() { const t = this.d.theme; mem = VIDE(); mem.theme = t; this.sauver(); EnCours.poser({}); },
    exporter() { return JSON.stringify({ application: 'ventisim', version: 1, donnees: Object.assign({}, this.d, { encours: EnCours.tous() }) }); },
    importer(txt) {
      const o = JSON.parse(txt); if (o.application !== 'ventisim' || !o.donnees || typeof o.donnees !== 'object') throw new Error('Fichier non reconnu');
      const v = VIDE(), d = o.donnees;
      for (const k of ['qcm', 'cas', 'calculs']) if (objet(d[k])) v[k] = d[k];
      for (const k of ['examens', 'patients']) if (Array.isArray(d[k])) v[k] = d[k];
      v.theme = this.d.theme; mem = v; this.sauver(); if (objet(d.encours)) EnCours.poser(d.encours);
    },
    /** Répétition espacée (boîtes de Leitner) : 1, 3, 7, 16, 35 jours. */
    noterQcm(id, note) {
      const J = 864e5, delais = [0, 1, 3, 7, 16, 35], q = this.d.qcm[id] || { n: 0, b: 0, s: 0 };
      q.n++; q.s += note; q.d = note; q.b = note >= 1 ? Math.min(5, q.b + 1) : note >= 0.5 ? Math.max(1, q.b) : 0;
      q.t = Date.now(); q.r = Date.now() + delais[q.b] * J; this.d.qcm[id] = q; this.sauver();
    },
    aRevoir() { const t = Date.now(); return Object.entries(this.d.qcm).filter(([, q]) => q.r <= t).map(([id]) => id); },
  };

  /** Notation des QCM à réponses multiples : 0 discordance 1 pt, 1 → 0,5, 2 → 0,2, au-delà 0. */
  function noter(q, choix) { let k = 0; q.propositions.forEach((p, i) => { if (!!choix[i] !== p.v) k++; }); return { discordances: k, note: k === 0 ? 1 : k === 1 ? 0.5 : k === 2 ? 0.2 : 0 }; }

  const COURS = {
    'bases-physio': 'Bases physiologiques', ventilateur: 'Le ventilateur et son circuit', 'echanges-gazeux': 'Échanges gazeux', 'pression-oeso': 'Pression œsophagienne',
    vili: 'Lésions induites (VILI)', 'vt-fr': 'VT et FR dans le SDRA', 'decubitus-ventral': 'Décubitus ventral', 'definition-sdra': 'Définition du SDRA', 'long-terme': 'SDRA à long terme',
    obstructif: 'BPCO et asthme', 'assistee-sevrage': 'Ventilation assistée et sevrage', alarmes: 'Alarmes et incidents', situations: 'Situations particulières',
  };
  const HORS = new Set(['obstructif', 'assistee-sevrage', 'alarmes', 'situations']);
  function melanger(a) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const etiq = (t, c) => h('span.etiq' + (c ? '.' + c : ''), t);
  const NIV = { 1: 'Connaissance', 2: 'Raisonnement', 3: 'Difficile' };

  Object.assign(UI, { typo, h, ajouter, poser, vider, riche, enligne, nb, icone, fenetre, message, Store, EnCours, noter, COURS, HORS, melanger, etiq, NIV });
})();
