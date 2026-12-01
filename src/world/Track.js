// =============================================================
// TRACÉ DE LA ROUTE — fonction continue et déterministe de s (abscisse
// le long de la route, axe +Z). Virages et collines sont des sommes de
// sinusoïdes, atténuées au départ pour une première ligne droite.
// Coordonnées route : (s, lat) — lat > 0 vers +X (gauche à l'écran).
// =============================================================
import * as THREE from 'three';
import { smoothstep, lerp } from '../core/math.js';
import { BIOMES, BIOME_CYCLE, getBiomeIndex } from './Biomes.js';

export const ROAD_HALF = 15; // demi-largeur de chaussée
export const SHOULDER = 23; // fin du bas-côté (terre)
export const LANES = [-8, 0, 8];
export const WORLD_SPEED_SCALE = 0.34; // km/h -> unités/s
export const METERS_PER_UNIT = 0.2 / WORLD_SPEED_SCALE; // échelle du compteur de distance

const EPS = 0.5;

/**
 * Propriété numérique d'un biome interpolée en douceur à chaque frontière
 * (sur ~150 m) : pas de couture entre tronçons, pas de cassure de tracé.
 */
function biomeBlend(s, key) {
    const m = s * METERS_PER_UNIT;
    const i = getBiomeIndex(m);
    const prev = BIOMES[(i - 1 + BIOMES.length) % BIOMES.length];
    const into = (((m % BIOME_CYCLE) + BIOME_CYCLE) % BIOME_CYCLE) - BIOMES[i].distance;
    return lerp(prev[key] ?? 1, BIOMES[i][key] ?? 1, smoothstep(0, 150, into));
}

// Facteur de sinuosité (0 en ville : rues droites), mis en cache par pas de 1 unité
const curveCache = new Map();
function cachedCurve(k) {
    let v = curveCache.get(k);
    if (v === undefined) {
        v = biomeBlend(k, 'curves');
        if (curveCache.size > 20000) curveCache.clear();
        curveCache.set(k, v);
    }
    return v;
}
function curveFactor(s) {
    const k = Math.floor(s);
    return lerp(cachedCurve(k), cachedCurve(k + 1), s - k);
}

export function centerX(s) {
    const e = smoothstep(150, 2200, s) * curveFactor(s);
    return e * (55 * Math.sin(s / 310) + 22 * Math.sin(s / 127 + 1.3) + 5 * Math.sin(s / 53 + 0.4));
}

export function height(s) {
    const e = smoothstep(300, 2500, s) * curveFactor(s);
    return e * (7 * Math.sin(s / 210 + 0.5) + 3 * Math.sin(s / 90));
}

export const slopeX = (s) => (centerX(s + EPS) - centerX(s - EPS)) / (2 * EPS);
export const slopeY = (s) => (height(s + EPS) - height(s - EPS)) / (2 * EPS);
/** Courbure latérale approchée (dérivée seconde du centre) */
export const curvature = (s) => (centerX(s + 1) - 2 * centerX(s) + centerX(s - 1));
export const heading = (s) => Math.atan(slopeX(s));

// Décalage perpendiculaire près de la route, glissant vers un décalage
// en X pur au loin (évite que le terrain lointain se replie dans les virages)
function perpWeight(lat) {
    return 1 - smoothstep(40, 120, Math.abs(lat));
}

/** Position monde d'un point (s, lat) au niveau de la chaussée */
export function point(s, lat, out = new THREE.Vector3(), y = height(s)) {
    const th = heading(s);
    const w = perpWeight(lat);
    const cos = lerp(1, Math.cos(th), w);
    const sin = Math.sin(th) * w;
    return out.set(centerX(s) + lat * cos, y, s - lat * sin);
}

// --- Relief hors route : amplitude interpolée entre biomes (sans couture) ---
export const hillAmplitude = (s) => biomeBlend(s, 'hills');

// =============================================================
// CARREFOURS (biomes urbains) — tous les INTER_SPACING unités, avec feux
// =============================================================
export const INTER_SPACING = 260;
export const INTER_HALF = 10; // demi-largeur de la rue transversale
export const STOP_OFFSET = 17; // ligne d'arrêt avant le centre du carrefour
export const ZEBRA_OFFSET = 13.5;

/** Le carrefour d'indice k existe-t-il ? (bien à l'intérieur d'un biome urbain) */
export function hasIntersection(k) {
    if (k <= 0) return false;
    const S = k * INTER_SPACING;
    const isCity = (x) => BIOMES[getBiomeIndex(x * METERS_PER_UNIT)].city;
    return isCity(S - 60) && isCity(S) && isCity(S + 60);
}

/** Indices des carrefours dont la zone touche [s0, s1] */
export function intersectionsIn(s0, s1) {
    const out = [];
    for (let k = Math.ceil((s0 - 40) / INTER_SPACING); k * INTER_SPACING <= s1 + 40; k++) {
        if (hasIntersection(k)) out.push(k);
    }
    return out;
}

/** Vrai si s est dans l'emprise d'un carrefour (marge en unités) */
export function nearIntersection(s, margin = 0) {
    const k = Math.round(s / INTER_SPACING);
    return hasIntersection(k) && Math.abs(s - k * INTER_SPACING) < INTER_HALF + 5 + margin;
}

/** Est-on sur un tronçon urbain (trottoirs) ? */
export const isCityAt = (s) => !!BIOMES[getBiomeIndex(s * METERS_PER_UNIT)].city;

export function terrainY(s, lat) {
    const a = Math.abs(lat);
    const base = height(s) - 0.06;
    if (a < 26) return base;
    const n =
        0.5 +
        0.3 * Math.sin(s * 0.011 + lat * 0.023) * Math.cos(s * 0.017 - lat * 0.011 + 1.7) +
        0.2 * Math.sin(s * 0.031 + lat * 0.05 + 3);
    return base + hillAmplitude(s) * smoothstep(26, 110, a) * n;
}
