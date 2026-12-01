# Virtual Car Game

Jeu de course 3D dans le navigateur construit avec **Three.js** et **MediaPipe HandLandmarker** : conduisez avec vos mains devant la webcam (ou au clavier) à travers 13 décors dynamiques, en balade libre ou en course contre l'IA.

## Fonctionnalités

- **Deux modes** depuis le menu :
  - **Course** : 3 km contre 5 rivaux nommés pilotés par l'IA (grille de départ, compte à rebours, **départ parfait**, rivaux qui doublent et utilisent leur nitro, étiquettes de position, barre de progression, sprint final, classement complet, record sauvegardé)
  - **Balade libre** : route infinie à travers 13 décors
- **Ville vivante** (Centre-ville de jour, Nuit urbaine) : rues droites, trottoirs, immeubles avec vitrines, carrefours avec **feux tricolores**, passages piétons, **piétons** qui marchent et traversent, voitures qui croisent. Le trafic s'arrête au rouge et fait la queue ; **griller un feu ou foncer sur un piéton coûte une pénalité**
- **Rendu réaliste** : ciel dynamique (soleil, étoiles la nuit), matériaux PBR avec reflets, voitures modélisées (sportive, berline, SUV, utilitaire, camion), halo lumineux (bloom) sur les feux et néons — `G` pour l'activer/désactiver
- **Pilotage à la webcam** (MediaPipe Hands) :
  - **Calibration de 3 s** au lancement (poings fermés puis mains ouvertes), `C` pour recalibrer
  - Tenez un volant imaginaire à 2 mains (ou 1 main) pour tourner, zone morte centrale de `±6°`
  - Fermez les poings pour accélérer (dosage progressif), ouvrez les mains pour freiner
  - **Poussez les poings vers la caméra** pour le **Nitro** (jauge de poussée affichée sur l'aperçu, sans calibration)
  - **Volant virtuel** : si une main disparaît, l'autre continue de tourner autour du centre mémorisé ; l'image entière de la caméra est utilisée
  - Fermeture des mains mesurée en 3D (angles des doigts) et filtrage One-Euro : fiable quelle que soit l'orientation des mains
- **Nitro à mériter** : gemmes, **aspiration** derrière une voiture, **frôler** le trafic (combos), dépassements
- **Son** : une **musique et une ambiance par décor** (plus un morceau de course), enregistrements libres pour le moteur, les pneus, les chocs, les pièces et les applaudissements ([crédits](public/audio/CREDITS.md)), complétés par des sons synthétisés (turbo, pétarades, klaxons) — `M` coupe le son, `N` la musique
- **Accélérateur automatique** au clavier (`T` pour le couper) : il suffit de tourner avec `←` / `→`
- **Pilotage au clavier** : `←` / `→` (ou `Q`/`D`, `A`/`D`) pour tourner, `↑` / `Z` / `W` pour accélérer, `↓` / `S` pour freiner, `Espace` / `Maj` pour le nitro
- **Vitesse progressive** : démarrage doux jusqu'à `75 km/h`, puis montée progressive jusqu'à `200 km/h` (et `280 km/h` sous Turbo) au fil de la distance et des biomes
- **Obstacles** : de temps en temps un animal, un buisson roulant ou un rocher traverse la route hors de la ville (annoncé à l'avance)
- **13 décors procéduraux** : Campagne, Champs de lavande, Centre-ville, Forêt d'automne, Désert, Savane africaine, Jardins en fleurs, Forêt nordique, Route enneigée, Nuit urbaine, Volcan, Canyon et Côte tropicale
- **Route infinie avec virages et collines**, générée par tronçons (streaming) : le décor défile réellement et le biome suivant apparaît à l'horizon
- **Physique arcade** : inertie latérale, force centrifuge dans les virages, adhérence par biome (glissant sur la neige), pénalité hors piste
- **Manette** supportée (stick gauche, gâchettes RT/LT, RB/X pour le nitro)
- Pièces à collecter (en rangées), gemmes Turbo et trafic dynamique
- `Échap` : retour au menu

## Démarrage rapide

```bash
npm install
npm run dev
```

Puis ouvrez l'URL affichée (ex. `http://localhost:5173`).

## Build de production

```bash
npm run build
```

## Architecture

```
src/
  main.js        point d'entrée (boutons webcam / clavier)
  Game.js        boucle (sous-pas de 1/120 s) et assemblage
  core/          Input.js (clavier + manette + webcam unifiés), math.js
  world/         Track.js (tracé), Chunks.js (streaming), Biomes.js,
                 props.js (décors instanciés), Environment.js
  vehicle/       VehiclePhysics.js, CarModel.js, CameraRig.js
  gameplay/      Traffic.js, Pickups.js, City.js (feux, piétons), Race.js, Driver.js (IA)
  ui/HUD.js      HUD (mises à jour DOM minimales)
  vision/        HandTracker.js (MediaPipe), gestures.js (géométrie des mains)
  fx/Audio.js    bruitages synthétisés (Web Audio)
```

## Stack

- **Three.js** (rendu 3D WebGL)
- **@mediapipe/tasks-vision** (suivi des mains temps réel en WebAssembly / GPU)
- **Vite** + JavaScript ES Modules
