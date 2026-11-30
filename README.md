# Virtual Car Game

Jeu de course 3D dans le navigateur construit avec **Three.js** et **MediaPipe HandLandmarker** : conduisez avec vos mains devant la webcam (ou au clavier) à travers 9 biomes dynamiques.

## Fonctionnalités

- **Pilotage à la webcam** (MediaPipe Hands) :
  - Tenez un volant imaginaire à 2 mains (ou 1 main) pour tourner avec une zone morte centrale de `±8°`
  - Fermez les poings pour accélérer, serrez fort pour activer le **Nitro / Turbo**, ouvrez les mains pour freiner
- **Pilotage au clavier** : `←` / `→` (ou `Q`/`D`, `A`/`D`) pour tourner, `↑` / `Z` / `W` pour accélérer, `↓` / `S` pour freiner, `Espace` / `Maj` pour le nitro
- **Vitesse progressive** : démarrage doux jusqu'à `75 km/h`, puis montée progressive jusqu'à `200 km/h` (et `280 km/h` sous Turbo) au fil de la distance et des biomes
- **9 biomes procéduraux** : Campagne, Désert, Savane africaine, Forêt nordique, Route enneigée, Nuit urbaine, Volcan, Canyon et Côte tropicale
- Pièces à collecter, gemmes Turbo et trafic dynamique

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

## Stack

- **Three.js** (rendu 3D WebGL)
- **@mediapipe/tasks-vision** (suivi des mains temps réel en WebAssembly / GPU)
- **Vite** + JavaScript ES Modules
