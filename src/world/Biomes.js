import * as THREE from 'three';

// =============================================
// BIOMES — palette, ambiance, relief et décor
// distance : début du biome en mètres (cycle de BIOME_CYCLE m)
// sky / fog: couleur du zénith / de l'horizon (= brouillard)
// sunElev  : hauteur du soleil en degrés (négatif = nuit)
// hills    : amplitude max du relief hors route (unités 3D)
// curves   : sinuosité de la route (0 = rues droites)
// grip     : adhérence latérale (1 = asphalte sec)
// city     : trottoirs, carrefours à feux, piétons
// decor    : règles de placement (voir world/Chunks.js)
//   - aléatoire : { prop, perChunk, lat: [min, max], scale: [min, max] }
//   - régulier  : { prop, every, lat, offset?, alternate?, align: true }
// =============================================

const C = (hex) => new THREE.Color(hex);

export const BIOMES = [
    {
        name: 'CAMPAGNE', emoji: '🌿', distance: 0,
        sky: C(0x4f9be0), fog: C(0xb9dcf0), ground: C(0x4f9a3e), dirt: C(0x8b7355), road: C(0x3a3a3a),
        edgeColor: 0xffcc00, lineColor: 0xffffff,
        fogNear: 60, fogFar: 320, sunColor: 0xfff3d6, sunIntensity: 2.2, ambientIntensity: 0.35, exposure: 1.0, sunElev: 40,
        hills: 18, curves: 1, grip: 1,
        decor: [
            { prop: 'greenTree', perChunk: 10, lat: [26, 160], scale: [0.8, 1.5] },
            { prop: 'bush', perChunk: 8, lat: [23, 50], scale: [0.7, 1.3] },
            { prop: 'fence', every: 6, lat: 24, align: true },
            { prop: 'farmhouse', perChunk: 0.25, lat: [60, 140], scale: [1, 1.3] },
            { prop: 'windmill', perChunk: 0.2, lat: [90, 200], scale: [0.9, 1.3] },
            { prop: 'balloon', perChunk: 0.12, lat: [50, 150], scale: [0.8, 1.2] },
        ],
    },
    {
        name: 'CHAMPS DE LAVANDE', emoji: '💜', distance: 500,
        sky: C(0x5a8fd8), fog: C(0xe8d3e0), ground: C(0x8f9a52), dirt: C(0xb09a70), road: C(0x3b3a3c),
        edgeColor: 0xffffff, lineColor: 0xffffff,
        fogNear: 70, fogFar: 330, sunColor: 0xffe3b8, sunIntensity: 2.2, ambientIntensity: 0.4, exposure: 1.0, sunElev: 24,
        hills: 14, curves: 1, grip: 1,
        decor: [
            { prop: 'lavender', perChunk: 40, lat: [24, 75], scale: [0.9, 1.2], align: true },
            { prop: 'cypress', perChunk: 3, lat: [28, 130], scale: [0.8, 1.4] },
            { prop: 'farmhouse', perChunk: 0.2, lat: [80, 150], scale: [1, 1.2] },
            { prop: 'windmill', perChunk: 0.35, lat: [90, 200], scale: [0.9, 1.3] },
            { prop: 'balloon', perChunk: 0.2, lat: [50, 150], scale: [0.8, 1.2] },
        ],
    },
    {
        name: 'CENTRE-VILLE', emoji: '🏙️', distance: 1000, city: true,
        sky: C(0x5a9fe0), fog: C(0xc8d6e2), ground: C(0x6b6e72), dirt: C(0xb9b5ad), road: C(0x38393c),
        edgeColor: 0xffffff, lineColor: 0xffffff,
        fogNear: 50, fogFar: 300, sunColor: 0xfff1dc, sunIntensity: 2.1, ambientIntensity: 0.4, exposure: 1.0, sunElev: 50,
        hills: 0, curves: 0, grip: 1,
        decor: [
            { prop: 'cityBuilding', every: 15, lat: 31, align: true },
            { prop: 'tower', perChunk: 5, lat: [55, 140], scale: [0.9, 1.6] },
            { prop: 'streetLight', every: 30, lat: 16.5, alternate: true, align: true },
            { prop: 'streetTree', every: 20, lat: 20.5, offset: 10, align: true },
            { prop: 'bench', every: 40, lat: 21.8, offset: 25, align: true },
        ],
    },
    {
        name: 'FORÊT D’AUTOMNE', emoji: '🍁', distance: 1500,
        sky: C(0x7d9cc0), fog: C(0xe9c9a0), ground: C(0x9a6a2c), dirt: C(0x7a5230), road: C(0x343030),
        edgeColor: 0xffb347, lineColor: 0xfff1d6,
        fogNear: 45, fogFar: 260, sunColor: 0xffc987, sunIntensity: 2.0, ambientIntensity: 0.4, exposure: 1.0, sunElev: 20,
        hills: 24, curves: 1, grip: 0.9,
        decor: [
            { prop: 'autumnTree', perChunk: 18, lat: [24, 160], scale: [0.7, 1.4] },
            { prop: 'bush', perChunk: 3, lat: [23, 50], scale: [0.6, 1.1] },
            { prop: 'fence', every: 6, lat: 24, align: true },
            { prop: 'rock', perChunk: 2, lat: [23, 60], scale: [0.5, 1.1] },
        ],
    },
    {
        name: 'DÉSERT', emoji: '🏜️', distance: 2000,
        sky: C(0x5b8fd0), fog: C(0xf0cd96), ground: C(0xd2b48c), dirt: C(0xc4a86a), road: C(0x3d3530),
        edgeColor: 0xff6600, lineColor: 0xffeecc,
        fogNear: 50, fogFar: 280, sunColor: 0xffdc9a, sunIntensity: 2.5, ambientIntensity: 0.45, exposure: 0.95, sunElev: 60,
        hills: 14, curves: 1, grip: 0.9,
        decor: [
            { prop: 'cactus', perChunk: 6, lat: [23, 90], scale: [0.7, 1.4] },
            { prop: 'rock', perChunk: 5, lat: [23, 80], scale: [0.6, 1.6] },
            { prop: 'mesa', perChunk: 0.6, lat: [130, 260], scale: [1.5, 3] },
        ],
    },
    {
        name: 'SAVANE AFRICAINE', emoji: '🦁', distance: 2500,
        sky: C(0x6e9bd0), fog: C(0xe6c98a), ground: C(0xc8a95e), dirt: C(0xa0783c), road: C(0x4a3a2a),
        edgeColor: 0xdd8833, lineColor: 0xffeedd,
        fogNear: 70, fogFar: 330, sunColor: 0xffd08a, sunIntensity: 2.2, ambientIntensity: 0.4, exposure: 1.0, sunElev: 18,
        hills: 10, curves: 1, grip: 0.95,
        decor: [
            { prop: 'acacia', perChunk: 4, lat: [26, 180], scale: [0.7, 1.4] },
            { prop: 'grass', perChunk: 22, lat: [23, 90], scale: [0.7, 1.4] },
            { prop: 'termite', perChunk: 1.2, lat: [24, 70], scale: [0.7, 1.4] },
        ],
    },
    {
        name: 'JARDINS EN FLEURS', emoji: '🌸', distance: 3000,
        sky: C(0x7fb6ec), fog: C(0xf6dbe6), ground: C(0x77b356), dirt: C(0xc7b49a), road: C(0x39383c),
        edgeColor: 0xff9ec4, lineColor: 0xffffff,
        fogNear: 55, fogFar: 300, sunColor: 0xfff0ea, sunIntensity: 2.1, ambientIntensity: 0.45, exposure: 1.0, sunElev: 35,
        hills: 20, curves: 1, grip: 1,
        decor: [
            { prop: 'cherry', perChunk: 11, lat: [25, 130], scale: [0.8, 1.4] },
            { prop: 'stoneLantern', every: 30, lat: 23, alternate: true, align: true },
            { prop: 'bush', perChunk: 6, lat: [23, 60], scale: [0.6, 1.2] },
            { prop: 'balloon', perChunk: 0.2, lat: [50, 150], scale: [0.8, 1.2] },
        ],
    },
    {
        name: 'FORÊT NORDIQUE', emoji: '🌲', distance: 3500,
        sky: C(0x7f93aa), fog: C(0xb4c2d0), ground: C(0xe2e6ee), dirt: C(0xbbbbcc), road: C(0x2a2a2a),
        edgeColor: 0xcccccc, lineColor: 0xffffff,
        fogNear: 35, fogFar: 230, sunColor: 0xd8e4f2, sunIntensity: 1.3, ambientIntensity: 0.45, exposure: 1.0, sunElev: 22,
        hills: 30, curves: 1, grip: 0.85,
        decor: [
            { prop: 'pine', perChunk: 20, lat: [23, 170], scale: [0.6, 1.3] },
            { prop: 'rock', perChunk: 3, lat: [23, 60], scale: [0.5, 1.2] },
        ],
    },
    {
        name: 'ROUTE ENNEIGÉE', emoji: '❄️', distance: 4000,
        sky: C(0x9aaabd), fog: C(0xdde1ea), ground: C(0xf0f2fa), dirt: C(0xe0e0f0), road: C(0x2a2a35),
        edgeColor: 0x88bbff, lineColor: 0xffffff,
        fogNear: 25, fogFar: 190, sunColor: 0xe4eeff, sunIntensity: 1.1, ambientIntensity: 0.5, exposure: 0.95, sunElev: 15,
        hills: 40, curves: 1, grip: 0.65,
        decor: [
            { prop: 'snowPine', perChunk: 14, lat: [23, 170], scale: [0.5, 1.1] },
            { prop: 'snowman', perChunk: 0.3, lat: [24, 35], scale: [0.9, 1.1] },
            { prop: 'snowPost', every: 30, lat: 18, alternate: true, align: true },
        ],
    },
    {
        name: 'NUIT URBAINE', emoji: '🌃', distance: 4500, city: true,
        sky: C(0x05060f), fog: C(0x11132a), ground: C(0x1a1a22), dirt: C(0x4a4a55), road: C(0x1c1c20),
        edgeColor: 0x00ffff, lineColor: 0xffff66,
        fogNear: 30, fogFar: 230, sunColor: 0x6a80c0, sunIntensity: 0.25, ambientIntensity: 0.18, exposure: 1.1, sunElev: -8,
        hills: 0, curves: 0, grip: 1,
        decor: [
            { prop: 'building', every: 15, lat: 31, align: true },
            { prop: 'building', perChunk: 4, lat: [55, 130], scale: [1, 1.8] },
            { prop: 'streetLight', every: 22, lat: 16.5, alternate: true, align: true },
            { prop: 'streetTree', every: 20, lat: 20.5, offset: 10, align: true },
        ],
    },
    {
        name: 'VOLCAN', emoji: '🌋', distance: 5000,
        sky: C(0x14040a), fog: C(0x3a1208), ground: C(0x2a1a1a), dirt: C(0x3a2010), road: C(0x1a1010),
        edgeColor: 0xff3300, lineColor: 0xff6600,
        fogNear: 20, fogFar: 190, sunColor: 0xff5a20, sunIntensity: 0.8, ambientIntensity: 0.15, exposure: 1.1, sunElev: 4,
        hills: 45, curves: 1, grip: 0.95,
        decor: [
            { prop: 'lavaRock', perChunk: 8, lat: [23, 140], scale: [0.6, 1.8] },
            { prop: 'lavaPool', perChunk: 2.5, lat: [24, 80], scale: [0.8, 2] },
            { prop: 'volcano', perChunk: 0.12, lat: [170, 260], scale: [1, 1.5] },
        ],
    },
    {
        name: 'CANYON', emoji: '🏜', distance: 5500,
        sky: C(0x4a78b8), fog: C(0xe0a070), ground: C(0xb5651d), dirt: C(0x8b4513), road: C(0x3a2a1a),
        edgeColor: 0xffaa44, lineColor: 0xffddcc,
        fogNear: 45, fogFar: 270, sunColor: 0xffb070, sunIntensity: 2.0, ambientIntensity: 0.35, exposure: 1.0, sunElev: 10,
        hills: 50, curves: 1, grip: 0.9,
        decor: [
            { prop: 'mesa', perChunk: 4, lat: [28, 160], scale: [0.8, 1.8] },
            { prop: 'rock', perChunk: 6, lat: [23, 80], scale: [0.6, 1.5] },
            { prop: 'arch', perChunk: 0.1, lat: [0, 0], scale: [1, 1], align: true },
        ],
    },
    {
        name: 'CÔTE TROPICALE', emoji: '🌴', distance: 6000,
        sky: C(0x2f8fe0), fog: C(0xa8e8e4), ground: C(0xf0dcae), dirt: C(0xdeb887), road: C(0x383838),
        edgeColor: 0xff69b4, lineColor: 0xffffff,
        fogNear: 70, fogFar: 330, sunColor: 0xfff6e0, sunIntensity: 2.3, ambientIntensity: 0.4, exposure: 1.0, sunElev: 55,
        hills: 8, curves: 1, grip: 0.95,
        decor: [
            { prop: 'palm', perChunk: 6, lat: [23, 70], scale: [0.7, 1.2] },
            { prop: 'bush', perChunk: 4, lat: [23, 50], scale: [0.6, 1.1] },
        ],
    },
];

/** Distance totale d'un cycle complet (m) */
export const BIOME_CYCLE = 6500;

export function getBiomeIndex(meters) {
    const d = ((meters % BIOME_CYCLE) + BIOME_CYCLE) % BIOME_CYCLE;
    for (let i = BIOMES.length - 1; i >= 0; i--) {
        if (d >= BIOMES[i].distance) return i;
    }
    return 0;
}

export const getBiomeForDistance = (meters) => BIOMES[getBiomeIndex(meters)];
