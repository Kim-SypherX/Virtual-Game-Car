// =============================================================
// STREAMING DU MONDE PAR TRONÇONS
// La route est découpée en tronçons de CHUNK unités générés devant la
// voiture et libérés derrière. Chaque tronçon contient sa chaussée, ses
// marquages, ses bas-côtés (ou trottoirs en ville), son terrain, ses
// carrefours et son décor (InstancedMesh) dans le biome correspondant à sa
// position : le biome suivant apparaît donc à l'horizon, dans le brouillard.
// =============================================================
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
    point, height, heading, terrainY, ROAD_HALF, SHOULDER, METERS_PER_UNIT,
    INTER_SPACING, INTER_HALF, STOP_OFFSET, ZEBRA_OFFSET, intersectionsIn, nearIntersection,
} from './Track.js';
import { BIOMES, getBiomeIndex } from './Biomes.js';
import { getProp, PROP_VARIANTS, decorSolidMaterial, decorGlowMaterial } from './props.js';
import { rng, range } from '../core/math.js';

export const CHUNK = 60;
const STEP = 3;
const VIEW_AHEAD = 400;
const KEEP_BEHIND = 60;
const CURB = 0.22; // hauteur de la bordure de trottoir

const GROUND_LATS = [23, 30, 40, 55, 75, 100, 135, 180, 240, 330];
const LEFT_GROUND = GROUND_LATS.map((l) => -l).reverse();

const _v = new THREE.Vector3();

/** Grille (s × lat) épousant le tracé */
function grid(s0, s1, lats, yFn, uvScale) {
    const segs = Math.max(1, Math.ceil((s1 - s0) / STEP - 1e-6));
    const step = (s1 - s0) / segs;
    const rows = segs + 1;
    const cols = lats.length;
    const pos = new Float32Array(rows * cols * 3);
    const uv = new Float32Array(rows * cols * 2);
    for (let r = 0; r < rows; r++) {
        const s = s0 + r * step;
        for (let c = 0; c < cols; c++) {
            const lat = lats[c];
            point(s, lat, _v, yFn(s, lat, c));
            const i = r * cols + c;
            pos[i * 3] = _v.x; pos[i * 3 + 1] = _v.y; pos[i * 3 + 2] = _v.z;
            uv[i * 2] = lat / uvScale;
            uv[i * 2 + 1] = s / uvScale;
        }
    }
    const idx = [];
    for (let r = 0; r < rows - 1; r++) {
        for (let c = 0; c < cols - 1; c++) {
            const a = r * cols + c, b = a + 1, d = a + cols, e = d + 1;
            idx.push(a, d, b, b, d, e);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

const roadY = (s) => height(s);
const dirtY = (s) => height(s) - 0.03;

/** Quadrilatères à plat sur la route : [s0, s1, lat0, lat1][] */
function quads(list, lift = 0) {
    const pos = [];
    const idx = [];
    for (const [a, b, l0, l1] of list) {
        const base = pos.length / 3;
        for (const [s, l] of [[a, l0], [a, l1], [b, l0], [b, l1]]) {
            point(s, l, _v, height(s) + lift);
            pos.push(_v.x, _v.y, _v.z);
        }
        idx.push(base, base + 2, base + 1, base + 1, base + 2, base + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
}

/** Découpe [s0, s1] en segments qui évitent les intervalles interdits */
function segments(s0, s1, holes) {
    const out = [];
    let cur = s0;
    for (const [a, b] of holes.sort((x, y) => x[0] - y[0])) {
        if (b <= cur || a >= s1) continue;
        if (a > cur) out.push([cur, a]);
        cur = Math.max(cur, b);
    }
    if (cur < s1) out.push([cur, s1]);
    return out.filter(([a, b]) => b - a > 0.05);
}

const merge = (geos) => (geos.length ? mergeGeometries(geos) : null);

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _sc = new THREE.Vector3();

class Chunk {
    constructor(index, scene, mats) {
        this.index = index;
        this.scene = scene;
        this.objects = [];
        const s0 = index * CHUNK;
        const s1 = s0 + CHUNK;
        this.biome = BIOMES[getBiomeIndex(s0 * METERS_PER_UNIT)];
        const city = !!this.biome.city;

        const add = (geo, mat, { receive = false, cast = false } = {}) => {
            if (!geo) return null;
            const m = new THREE.Mesh(geo, mat);
            m.receiveShadow = receive;
            m.castShadow = cast;
            m.matrixAutoUpdate = false;
            scene.add(m);
            this.objects.push(m);
            return m;
        };

        // Carrefours touchant ce tronçon
        const inters = city ? intersectionsIn(s0, s1).map((k) => k * INTER_SPACING) : [];
        const crossHoles = inters.map((S) => [S - INTER_HALF, S + INTER_HALF]);
        const markHoles = inters.map((S) => [S - STOP_OFFSET, S + ZEBRA_OFFSET + 2.2]);

        // --- Chaussée ---
        add(grid(s0, s1, [-ROAD_HALF, 0, ROAD_HALF], roadY, 30), mats.road, { receive: true });

        // --- Lignes de rive (continues, interrompues aux carrefours) ---
        const edgeSegs = segments(s0, s1, markHoles);
        add(merge(edgeSegs.flatMap(([a, b]) => [grid(a, b, [-14.9, -14.5], roadY, 30), grid(a, b, [14.5, 14.9], roadY, 30)])), mats.edge);

        // --- Pointillés entre les voies (multiples de 8 : continus d'un tronçon à l'autre) ---
        const dashList = [];
        for (let k = Math.ceil(s0 / 8); k * 8 < s1; k++) {
            const a = k * 8;
            const b = Math.min(a + 3.5, s1);
            if (markHoles.some(([h0, h1]) => b > h0 && a < h1)) continue;
            dashList.push([a, b, -4.2, -3.8], [a, b, 3.8, 4.2]);
        }
        if (dashList.length) add(quads(dashList), mats.line);

        if (city) this.buildCity(s0, s1, inters, crossHoles, mats, add);
        else {
            add(merge([
                grid(s0, s1, [-SHOULDER, -ROAD_HALF], dirtY, 12),
                grid(s0, s1, [ROAD_HALF, SHOULDER], dirtY, 12),
            ]), mats.dirt, { receive: true });
        }

        // --- Terrain ---
        add(merge([
            grid(s0, s1, LEFT_GROUND, terrainY, 25),
            grid(s0, s1, GROUND_LATS, terrainY, 25),
        ]), mats.ground, { receive: true });

        this.buildDecor(s0, s1, city);
    }

    /** Trottoirs avec bordure, rues transversales, passages piétons, lignes d'arrêt */
    buildCity(s0, s1, inters, crossHoles, mats, add) {
        const walk = [];
        const curbs = [];
        const top = (s) => height(s) + CURB;
        for (const [a, b] of segments(s0, s1, crossHoles)) {
            walk.push(grid(a, b, [-SHOULDER, -ROAD_HALF], top, 4), grid(a, b, [ROAD_HALF, SHOULDER], top, 4));
            // Face verticale de la bordure (colonne 0 = bas, colonne 1 = haut)
            curbs.push(
                grid(a, b, [-ROAD_HALF, -ROAD_HALF + 0.001], (s, l, c) => height(s) + (c === 0 ? CURB : 0), 4),
                grid(a, b, [ROAD_HALF - 0.001, ROAD_HALF], (s, l, c) => height(s) + (c === 1 ? CURB : 0), 4),
            );
        }
        add(merge(walk), mats.sidewalk, { receive: true });
        add(merge(curbs), mats.curb, { receive: true });

        const paint = [];
        for (const S of inters) {
            // Rue transversale (dans le tronçon qui contient le centre du carrefour)
            if (S >= s0 && S < s1) {
                const cross = (s) => height(s) + 0.01;
                add(merge([
                    grid(S - INTER_HALF, S + INTER_HALF, [-260, -120, -40, -ROAD_HALF], cross, 30),
                    grid(S - INTER_HALF, S + INTER_HALF, [ROAD_HALF, 40, 120, 260], cross, 30),
                ]), mats.road, { receive: true });
                // Ligne d'arrêt sur toute la largeur
                paint.push([S - STOP_OFFSET - 0.7, S - STOP_OFFSET, -14.6, 14.6]);
                // Passages piétons avant et après le carrefour
                for (const zs of [S - ZEBRA_OFFSET, S + ZEBRA_OFFSET]) {
                    for (let l = -13.5; l < 14; l += 2.4) paint.push([zs - 2, zs + 2, l, l + 1.2]);
                }
                // Passages piétons sur la rue transversale
                for (const side of [-1, 1]) {
                    for (let d = -INTER_HALF + 1; d < INTER_HALF - 0.5; d += 2.4) {
                        const l0 = side * 17.5, l1 = side * 21.5;
                        paint.push([S + d, S + d + 1.2, Math.min(l0, l1), Math.max(l0, l1)]);
                    }
                }
            }
        }
        if (paint.length) add(quads(paint, 0.02), mats.paint);
    }

    buildDecor(s0, s1, city) {
        const r = rng(this.index * 9973 + 17);
        const byVariant = new Map(); // "prop#v" -> matrices[]

        const place = (prop, s, lat, scale, rotY) => {
            // En ville : rien dans l'emprise des carrefours
            if (city && Math.abs(lat) < 160 && nearIntersection(s, 7)) return;
            const variant = Math.floor(r() * PROP_VARIANTS);
            const onWalk = city && Math.abs(lat) > ROAD_HALF && Math.abs(lat) <= SHOULDER;
            point(s, lat, _v, onWalk ? height(s) + CURB : terrainY(s, lat) - 0.12);
            _q.setFromEuler(_e.set(0, rotY, 0));
            _m.compose(_v, _q, _sc.set(scale, scale, scale));
            const key = `${prop}#${variant}`;
            if (!byVariant.has(key)) byVariant.set(key, { prop, variant, list: [] });
            byVariant.get(key).list.push(_m.clone());
        };

        for (const spec of this.biome.decor) {
            if (spec.every) {
                const off = spec.offset || 0;
                for (let k = Math.ceil((s0 - off) / spec.every); k * spec.every + off < s1; k++) {
                    const s = k * spec.every + off;
                    const sides = spec.alternate ? [k % 2 === 0 ? 1 : -1] : [1, -1];
                    for (const side of sides) {
                        place(spec.prop, s, side * spec.lat, 1, heading(s) + (side < 0 ? Math.PI : 0));
                    }
                }
                continue;
            }
            const n = Math.floor(spec.perChunk) + (r() < spec.perChunk % 1 ? 1 : 0);
            for (let i = 0; i < n; i++) {
                const s = range(r, s0, s1);
                const side = r() < 0.5 ? -1 : 1;
                const lat = side * range(r, spec.lat[0], spec.lat[1]);
                const rot = spec.align ? heading(s) : r() * Math.PI * 2;
                place(spec.prop, s, lat, range(r, spec.scale[0], spec.scale[1]), rot);
            }
        }

        for (const { prop, variant, list } of byVariant.values()) {
            const geos = getProp(prop, variant);
            for (const [geo, material, cast] of [[geos.solid, decorSolidMaterial, true], [geos.glow, decorGlowMaterial, false]]) {
                if (!geo) continue;
                const im = new THREE.InstancedMesh(geo, material, list.length);
                list.forEach((m, i) => im.setMatrixAt(i, m));
                im.instanceMatrix.needsUpdate = true;
                im.computeBoundingSphere();
                im.castShadow = cast;
                im.receiveShadow = cast;
                im.matrixAutoUpdate = false;
                this.scene.add(im);
                this.objects.push(im);
            }
        }
    }

    dispose() {
        for (const o of this.objects) {
            this.scene.remove(o);
            if (o.isInstancedMesh) o.dispose(); // la géométrie est partagée : ne pas la libérer
            else o.geometry.dispose();
        }
        this.objects = [];
    }
}

export class World {
    constructor(scene, materials) {
        this.scene = scene;
        this.materials = materials;
        this.chunks = new Map();
    }

    /** Génère / libère les tronçons autour de s (budget limité par frame) */
    update(s, budget = 2) {
        const first = Math.floor((s - KEEP_BEHIND) / CHUNK);
        const last = Math.floor((s + VIEW_AHEAD) / CHUNK);
        for (const [i, c] of this.chunks) {
            if (i < first || i > last) {
                c.dispose();
                this.chunks.delete(i);
            }
        }
        for (let i = first; i <= last && budget > 0; i++) {
            if (!this.chunks.has(i)) {
                this.chunks.set(i, new Chunk(i, this.scene, this.materials));
                budget--;
            }
        }
    }

    /** Vide tout (nouvelle partie) */
    reset() {
        for (const c of this.chunks.values()) c.dispose();
        this.chunks.clear();
    }
}
