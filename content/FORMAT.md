# Format du contenu de VentiSim

Un fichier JSON (UTF-8) par cours ou par cas. Après toute modification : `node tools/construire.js`
(valide tout, simule chaque cas clinique, puis régénère `js/contenu.js`).

Texte enrichi autorisé dans les champs longs : `**gras**`, lignes `- ` pour les listes, `### ` pour un sous-titre,
tableaux `| a | b |` (2e ligne `|---|---|`), paragraphes séparés par une ligne vide (`\n\n`). Pas de HTML, pas de LaTeX.

## Cours (identifiants)

bases-physio, ventilateur, echanges-gazeux, pression-oeso, vili, vt-fr, decubitus-ventral, definition-sdra, long-terme
(contenu tiré des cours du DIU) ; obstructif, assistee-sevrage, alarmes, situations (hors cours).

## content/qcm/<cours>.json : tableau de questions

```json
{ "id": "bases-physio-01", "cours": "bases-physio", "theme": "Compliance", "niveau": 1,
  "question": "Énoncé. Quelles sont les propositions exactes ?",
  "propositions": [ { "t": "Proposition A", "v": true, "e": "Pourquoi c'est vrai, avec le raisonnement." } ],
  "explication": "Synthèse argumentée (3 à 6 phrases) : le raisonnement à retenir.",
  "exemple": "Exemple chiffré ou clinique (facultatif mais encouragé).",
  "source": "Cours Bases physiologiques, p. 25-26", "horsCours": false }
```

Exactement 5 propositions, 1 à 4 justes. `niveau` : 1 (connaissance), 2 (raisonnement), 3 (piège ou calcul).

## content/fiches/<cours>.json : un objet

```json
{ "id": "bases-physio", "titre": "...", "resume": "1 à 2 phrases", "horsCours": false, "source": "Cours ... (36 diapositives)",
  "essentiel": ["5 à 8 messages clés"],
  "sections": [ { "titre": "...", "texte": "texte enrichi" } ],
  "formules": [ { "nom": "Compliance", "formule": "Crs = VT / (Pplat − PEPtot)", "unite": "mL/cmH2O", "repere": "> 50 chez l'adulte ventilé" } ],
  "pieges": ["..."],
  "essais": [ { "titre": "Voir la PEP intrinsèque", "consigne": "Ce qu'il faut faire et observer", "profil": "bpco", "patient": {}, "reglages": { "fr": 20 } } ] }
```

## content/cas/<id>.json : un objet

```json
{ "id": "sdra-initial", "titre": "...", "theme": "SDRA", "niveau": 2, "horsCours": false, "duree": 15,
  "resume": "1 phrase pour la liste", "histoire": "texte enrichi : anamnèse, examen, imagerie, gaz du sang",
  "profil": "sdra-modere", "patient": { "taille": 170 }, "reglages": { "mode": "VAC", "vt": 600 },
  "etapes": [
    { "type": "qcm", "contexte": "### Le lendemain\n\nCe qui a changé (facultatif)", "question": "...",
      "propositions": [ { "t": "", "v": true, "e": "" } ], "explication": "..." },
    { "type": "reglage", "titre": "...", "consigne": "...",
      "depart": { "patient": {}, "reglages": {}, "incidents": {} },
      "traitements": ["position", "humid"],
      "objectifs": [ { "m": "dp", "max": 15, "label": "Pression motrice ≤ 15 cmH2O", "poids": 2, "pourquoi": "..." } ],
      "solution": { "reglages": { "vt": 390 }, "patient": { "position": "DV" } },
      "explication": "Raisonnement qui mène aux réglages, alternatives acceptables." },
    { "type": "incident", "texte": "Ce que constate l'équipe", "incident": "pneumothorax",
      "attendus": ["exsuffler"], "explication": "..." } ],
  "synthese": "texte enrichi : points à retenir", "source": "Cours ..., p. ..." }
```

- `profil` : un profil de `js/engine/patient.js` ; `patient` remplace seulement les champs cités.
- Chaque étape demande une action : question, réglage ou incident. L'évolution du patient se raconte dans le champ facultatif
  `contexte` (texte enrichi), affiché au-dessus de la question. Un écran d'information seul est refusé.
- Une étape `reglage` part de `depart` (fusionné avec le patient et les réglages du cas) ; sans `depart`, elle continue l'étape précédente.
- Règle vérifiée automatiquement : la `solution` atteint tous les objectifs, et l'état de départ en manque au moins un.
- `traitements` autorisés : position, curare, rass, humid, norad, volemie, beta2, no, sondeID, temp. Avec `temp`, ajouter `"tempCible": 38` dans l'étape, à côté de `traitements` : l'étudiant décide de traiter la fièvre ou non, il ne choisit pas la température. La température de départ doit dépasser `tempCible`. Si la solution traite la fièvre, elle utilise exactement cette valeur.

### Grandeurs utilisables dans `objectifs` (champ `m`)

vtkg (mL/kg de poids prédit), vt, fr, ve, ppic, pplat, dp (pression motrice), pep, peptot, pepi, pmoy, crs, res, si (stress index, VAC débit carré patient passif),
pm (puissance mécanique J/min), dpfr (4 × ΔP + FR), ie (rapport E/I), plEI, plEE (PL mesurées), plRatio (PL inspiratoire par ratio d'élastance), dpl, plDyn, pplEE (Peso expiratoire),
fio2, pao2, sao2, spo2, paco2, ph, hco3, pf, etco2, shunt (%), svo2, vdvt, vr, co, ic, pam, fc, pic, ppc,
effort (cmH2O), frNeurale, indexAsyn (%), rsbi, recrCourant (part du poumon qui s'ouvre et se ferme à chaque cycle, 0 à 1), aEE (fraction aérée).

### Incidents et gestes

obstruction → aspirer, changer-sonde ; selective → retirer-sonde ; pneumothorax → exsuffler ; fuite → regonfler, changer-sonde ;
deconnexion → reconnecter ; bronchospasme → bronchodilatateurs ; atelectasie → aspirer, recruter.
