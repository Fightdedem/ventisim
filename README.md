# VentiSim

Simulateur pédagogique de ventilation mécanique : un ventilateur réglable, un patient simulé modifiable, des cas cliniques à résoudre sur la machine, des QCM corrigés et des fiches de cours.

> **Outil d'enseignement.** Le patient et ses réponses sont simulés par un modèle simplifié. Ne pas utiliser pour prendre en charge un patient réel.

## Utiliser l'application

- En ligne : <https://fightdedem.github.io/ventisim/>. Sur téléphone ou tablette, « Ajouter à l'écran d'accueil » l'installe comme une application, utilisable ensuite hors connexion.
- Sur un ordinateur sans connexion : télécharger le dossier et ouvrir `index.html`.

Les résultats et les cas cliniques en cours sont enregistrés sur l'appareil : un cas quitté se reprend à la même étape, avec les mêmes réglages. La page « Suivi » permet de tout exporter et de l'importer ailleurs.

## Ce que contient l'application

| Section | Contenu |
|---|---|
| Simulateur | Modes VAC, VPC, VCRP, AI-PEP, VS-PEP et VNI, tous les réglages et seuils d'alarme, courbes et boucles, pauses, courbe pression-volume, gaz du sang, pression œsophagienne, incidents surprises |
| Patient | 12 profils modifiables : morphologie, antécédents, poumon, paroi, circulation, effort respiratoire, traitements |
| Cas cliniques | L'étudiant règle seul, valide, puis lit une correction argumentée |
| QCM | Cinq propositions, chacune expliquée ; entraînement, examen blanc chronométré, révision espacée |
| Calculs | Exercices générés aléatoirement avec résolution pas à pas |
| Cours | Une fiche de synthèse par cours, avec des expériences à faire dans le simulateur |

Les contenus marqués « Hors cours » complètent le programme à partir de la littérature.

## Ajouter ou modifier un cas, un QCM, une fiche

Tout le contenu est dans `content/`, en fichiers JSON. Le format est décrit dans [`content/FORMAT.md`](content/FORMAT.md).

```bash
node tools/construire.js            # valide tout, simule les cas, régénère js/contenu.js
node tools/construire.js --cas sdra-initial   # détaille un cas : mesures avant et après la solution
node tools/essai.js '{"profil":"bpco","reglages":{"fr":12}}'   # banc d'essai du moteur
node tests/moteur.test.js           # tests du moteur physiologique
```

La validation refuse un cas dont la solution proposée n'atteint pas ses propres objectifs.

## Organisation du code

- `js/engine/` : moteur physiologique, sans dépendance (équation du mouvement, recrutement, limitation du débit expiratoire, échanges gazeux, hémodynamique, commande respiratoire, incidents).
- `js/ui/` : interface.
- `content/` : contenu pédagogique, `js/contenu.js` en est la version générée.
- `tools/`, `tests/` : validation et tests.

## Limites du modèle

Un seul compartiment pulmonaire dont la part aérée varie, des échanges gazeux à l'équilibre, une circulation simplifiée. Les ordres de grandeur et le sens des variations sont réalistes ; les valeurs exactes ne prédisent pas la réponse d'un patient. Le métabolisme est accéléré pour que les gaz du sang évoluent en quelques minutes.
