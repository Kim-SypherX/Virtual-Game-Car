import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, range } from '../core/math.js';

// =============================================================
// BIBLIOTHÈQUE DE DÉCORS
// Chaque prop est construit une seule fois par variante puis « cuit »
// en une géométrie unique à couleurs de sommets → rendu en InstancedMesh
// (un seul draw call pour des dizaines d'arbres).
// Les parties lumineuses (MeshBasicMaterial) vont dans une géométrie « glow »
// non éclairée, sans PointLight (plus de recompilation de shaders).
// =============================================================

const VARIANTS = 4;
const GLOW_BOOST = 2.2;

const mat = (color) => new THREE.MeshLambertMaterial({ color });
const glow = (color) => new THREE.MeshBasicMaterial({ color });

function part(group, geo, material, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    group.add(m);
    return m;
}

// ---------- Constructeurs (origine = sol, +Z = sens de la route) ----------

const BUILDERS = {
    greenTree(r) {
        const g = new THREE.Group();
        part(g, new THREE.CylinderGeometry(0.3, 0.5, 3, 6), mat(0x8b4513), 0, 1.5);
        const leaf = mat(new THREE.Color().setHSL(0.3 + r() * 0.06, 0.6, 0.28 + r() * 0.08));
        part(g, new THREE.IcosahedronGeometry(2.2, 0), leaf, 0, 4.5);
        part(g, new THREE.IcosahedronGeometry(1.6, 0), leaf, 0.9, 5.6, 0.5);
        part(g, new THREE.IcosahedronGeometry(1.3, 0), leaf, -0.6, 6.2, -0.3);
        return g;
    },
    bush(r) {
        const g = new THREE.Group();
        const c = mat(new THREE.Color().setHSL(0.28 + r() * 0.06, 0.55, 0.25));
        for (let i = 0; i < 3; i++) {
            part(g, new THREE.IcosahedronGeometry(0.7 + r() * 0.5, 0), c, range(r, -0.8, 0.8), 0.4, range(r, -0.8, 0.8));
        }
        return g;
    },
    fence() {
        const g = new THREE.Group();
        const wood = mat(0x9a7b55);
        part(g, new THREE.BoxGeometry(0.25, 1.6, 0.25), wood, 0, 0.8);
        part(g, new THREE.BoxGeometry(0.1, 0.18, 6), wood, 0, 1.2, 3);
        part(g, new THREE.BoxGeometry(0.1, 0.18, 6), wood, 0, 0.65, 3);
        return g;
    },
    cactus(r) {
        const g = new THREE.Group();
        const c = mat(0x2d6a2d);
        part(g, new THREE.CylinderGeometry(0.4, 0.5, 4, 8), c, 0, 2);
        if (r() > 0.3) {
            part(g, new THREE.CylinderGeometry(0.25, 0.3, 2, 6), c, 0.8, 2.5, 0, 0, 0, -Math.PI / 4);
            part(g, new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6), c, 1.5, 3.5);
        }
        if (r() > 0.4) part(g, new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6), c, -0.7, 3, 0, 0, 0, Math.PI / 5);
        return g;
    },
    rock(r) {
        const g = new THREE.Group();
        const c = mat(new THREE.Color().setHSL(0.08, 0.15 + r() * 0.15, 0.35 + r() * 0.15));
        const m = part(g, new THREE.DodecahedronGeometry(1, 0), c, 0, 0.3, 0, r(), r(), r());
        m.scale.set(1.2, 0.6, 1);
        return g;
    },
    mesa(r) {
        const g = new THREE.Group();
        const colors = [0xb5651d, 0xa0522d, 0xcc6633, 0x8b4513];
        const c = mat(colors[Math.floor(r() * colors.length)]);
        const h = 8 + r() * 16;
        const w = 3 + r() * 5;
        part(g, new THREE.BoxGeometry(w, h, w * 0.8), c, 0, h / 2);
        part(g, new THREE.BoxGeometry(w + 1.2, 1, w * 0.8 + 1.2), mat(0xc07a3a), 0, h * 0.4);
        part(g, new THREE.BoxGeometry(w + 0.6, 0.6, w * 0.8 + 0.6), c, 0, h);
        return g;
    },
    acacia() {
        const g = new THREE.Group();
        part(g, new THREE.CylinderGeometry(0.3, 0.5, 5, 6), mat(0x6b4226), 0, 2.5);
        const canopy = mat(0x5a7a2a);
        part(g, new THREE.CylinderGeometry(4, 3.5, 1.2, 8), canopy, 0, 5.5);
        part(g, new THREE.CylinderGeometry(2.5, 4, 0.8, 8), canopy, 0, 6.2);
        return g;
    },
    grass(r) {
        const g = new THREE.Group();
        const c = mat(new THREE.Color().setHSL(0.13, 0.5, 0.45 + r() * 0.1));
        for (let i = 0; i < 6; i++) {
            const h = 1.2 + r();
            part(g, new THREE.PlaneGeometry(0.3, h), c, range(r, -0.6, 0.6), h / 2, range(r, -0.6, 0.6), range(r, -0.2, 0.2), r() * Math.PI);
        }
        return g;
    },
    termite(r) {
        const g = new THREE.Group();
        part(g, new THREE.ConeGeometry(0.9 + r() * 0.4, 2.5 + r() * 2, 6), mat(0x8b6914), 0, 1.3);
        return g;
    },
    pine(r) {
        const g = new THREE.Group();
        part(g, new THREE.CylinderGeometry(0.2, 0.4, 3, 6), mat(0x5c3d1e), 0, 1.5);
        const green = mat(new THREE.Color().setHSL(0.4, 0.45, 0.14 + r() * 0.05));
        const snow = mat(0xe8e8f0);
        for (let j = 0; j < 3; j++) {
            part(g, new THREE.ConeGeometry(2 - j * 0.5, 2.5, 7), green, 0, 3.5 + j * 1.8);
            part(g, new THREE.ConeGeometry(1.4 - j * 0.4, 0.6, 7), snow, 0, 4.6 + j * 1.8);
        }
        return g;
    },
    snowPine() {
        const g = new THREE.Group();
        part(g, new THREE.CylinderGeometry(0.2, 0.4, 2.5, 6), mat(0x4a3520), 0, 1.25);
        const snow = mat(0xf4f6ff);
        for (let j = 0; j < 4; j++) part(g, new THREE.ConeGeometry(2.2 - j * 0.4, 2, 7), snow, 0, 3 + j * 1.5);
        return g;
    },
    snowman() {
        const g = new THREE.Group();
        const s = mat(0xfafafa);
        part(g, new THREE.SphereGeometry(1, 10, 8), s, 0, 0.8);
        part(g, new THREE.SphereGeometry(0.7, 10, 8), s, 0, 2.1);
        part(g, new THREE.SphereGeometry(0.45, 10, 8), s, 0, 3.1);
        part(g, new THREE.ConeGeometry(0.08, 0.4, 5), mat(0xff6600), 0, 3.1, 0.45, Math.PI / 2);
        return g;
    },
    snowPost() {
        const g = new THREE.Group();
        part(g, new THREE.CylinderGeometry(0.08, 0.08, 3, 5), mat(0x888888), 0, 1.5);
        part(g, new THREE.BoxGeometry(0.05, 0.8, 0.8), mat(0xcc0000), 0, 3);
        part(g, new THREE.BoxGeometry(0.15, 0.15, 0.9), mat(0xffffff), 0, 3.45);
        part(g, new THREE.BoxGeometry(0.06, 0.25, 0.25), glow(0xff8800), 0, 2.2);
        return g;
    },
    // Lampadaire : le bras pointe vers -X (la route quand il est placé côté +X)
    streetLight() {
        const g = new THREE.Group();
        const metal = mat(0x444450);
        part(g, new THREE.CylinderGeometry(0.15, 0.2, 9, 6), metal, 0, 4.5);
        part(g, new THREE.BoxGeometry(3.5, 0.2, 0.3), metal, -1.6, 9);
        part(g, new THREE.BoxGeometry(1.2, 0.25, 0.6), metal, -3.2, 8.85);
        part(g, new THREE.BoxGeometry(1, 0.08, 0.45), glow(0xffcc66), -3.2, 8.7);
        return g;
    },
    building(r) {
        const g = new THREE.Group();
        const h = 10 + r() * 25;
        const w = 6 + r() * 6;
        part(g, new THREE.BoxGeometry(w, h, w), mat(new THREE.Color().setHSL(0.62, 0.15, 0.06 + r() * 0.06)), 0, h / 2);
        const colors = [0xffdd88, 0x88ccff, 0xff88cc];
        const win = glow(colors[Math.floor(r() * colors.length)]);
        const winGeo = new THREE.PlaneGeometry(0.9, 1.1);
        for (let fy = 2; fy < h - 1; fy += 2.2) {
            for (let fz = -w / 2 + 1; fz < w / 2 - 0.5; fz += 1.6) {
                if (r() < 0.45) continue;
                part(g, winGeo, win, -w / 2 - 0.02, fy, fz, 0, -Math.PI / 2);
                if (r() < 0.5) part(g, winGeo, win, w / 2 + 0.02, fy, fz, 0, Math.PI / 2);
            }
        }
        // Néon sur le toit
        if (r() > 0.5) part(g, new THREE.BoxGeometry(0.3, 0.6, w * 0.7), glow(colors[Math.floor(r() * 3)]), -w / 2 - 0.1, h - 1.2, 0);
        return g;
    },
    lavaRock(r) {
        const g = new THREE.Group();
        const m = part(g, new THREE.DodecahedronGeometry(1.4, 0), mat(0x2a1a1a), 0, 0.4, 0, r(), r(), r());
        m.scale.set(1, 0.6 + r() * 0.5, 1);
        if (r() > 0.5) part(g, new THREE.OctahedronGeometry(0.25, 0), glow(0xff5500), 0.8, 0.9, 0.3);
        return g;
    },
    lavaPool(r) {
        const g = new THREE.Group();
        part(g, new THREE.CylinderGeometry(1.6, 1.8, 0.15, 10), glow(0xff3300), 0, 0.05);
        part(g, new THREE.CylinderGeometry(0.9, 1, 0.2, 8), glow(0xffaa00), range(r, -0.4, 0.4), 0.1, 0);
        part(g, new THREE.TorusGeometry(1.8, 0.35, 5, 12), mat(0x1a0a0a), 0, 0.1, 0, Math.PI / 2);
        return g;
    },
    volcano() {
        const g = new THREE.Group();
        part(g, new THREE.ConeGeometry(45, 40, 10, 1, true), mat(0x1a0a0a), 0, 20);
        part(g, new THREE.CylinderGeometry(9, 6, 3, 10), glow(0xff4400), 0, 38);
        part(g, new THREE.CylinderGeometry(1.5, 3.5, 18, 6), glow(0xff2200), 6, 28, 8, 0.6, 0, 0.4);
        return g;
    },
    // Arche naturelle qui enjambe la route (placée à lat 0)
    arch() {
        const g = new THREE.Group();
        const c = mat(0xb5651d);
        part(g, new THREE.BoxGeometry(5, 16, 5), c, -27, 8);
        part(g, new THREE.BoxGeometry(5, 16, 5), c, 27, 8);
        part(g, new THREE.BoxGeometry(62, 4, 6), c, 0, 17);
        part(g, new THREE.BoxGeometry(50, 1.5, 4), mat(0xa0522d), 0, 14.4);
        return g;
    },
    // --- Ville de jour : immeuble aligné sur le trottoir (façade vers -X) ---
    cityBuilding(r) {
        const g = new THREE.Group();
        const facades = [0x9c5a3c, 0xc9b79c, 0xe8e2d4, 0x8d8f94, 0xb3826a, 0xd9cdb5, 0x6f7d8c];
        const facade = mat(facades[Math.floor(r() * facades.length)]);
        const trim = mat(0xeeeeee);
        const glass = mat(0x4a6582);
        const frame = mat(0x2b2f36);
        const w = 13; // le long de la route
        const d = 12;
        const floors = 3 + Math.floor(r() * 8);
        const fh = 3.4;
        const h = 4.5 + floors * fh;
        part(g, new THREE.BoxGeometry(d, h, w), facade, 0, h / 2);
        part(g, new THREE.BoxGeometry(d + 0.4, 0.6, w + 0.4), trim, 0, h + 0.3); // corniche
        // Rez-de-chaussée commercial : vitrine + auvent coloré
        part(g, new THREE.BoxGeometry(0.2, 3, w - 2), glass, -d / 2 - 0.05, 1.8);
        part(g, new THREE.BoxGeometry(0.25, 0.25, w - 1.6), frame, -d / 2 - 0.1, 3.35);
        const awnings = [0xc0392b, 0x2e86c1, 0x27ae60, 0xf39c12, 0x34495e, 0x8e44ad];
        part(g, new THREE.BoxGeometry(2.2, 0.15, w - 3), mat(awnings[Math.floor(r() * awnings.length)]), -d / 2 - 1.1, 3.8, 0, 0, 0, -0.25);
        // Fenêtres des étages
        const winGeo = new THREE.BoxGeometry(0.15, 1.8, 1.4);
        const sillGeo = new THREE.BoxGeometry(0.4, 0.15, 1.6);
        for (let f = 0; f < floors; f++) {
            const y = 4.5 + f * fh + 1.6;
            for (let z = -w / 2 + 1.6; z <= w / 2 - 1.4; z += 2.4) {
                part(g, winGeo, glass, -d / 2 - 0.02, y, z);
                part(g, sillGeo, trim, -d / 2 - 0.1, y - 1, z);
            }
        }
        // Équipements de toit
        if (r() > 0.4) part(g, new THREE.BoxGeometry(3, 1.6, 3), mat(0x999999), range(r, -2, 2), h + 1.4, range(r, -3, 3));
        return g;
    },
    // Tour de bureaux vitrée (arrière-plan)
    tower(r) {
        const g = new THREE.Group();
        const glassColors = [0x3d5a75, 0x56738c, 0x2f4858, 0x6d8aa0];
        const glass = mat(glassColors[Math.floor(r() * glassColors.length)]);
        const slab = mat(0xc8ccd0);
        const w = 12 + r() * 8;
        const h = 35 + r() * 45;
        part(g, new THREE.BoxGeometry(w, h, w), glass, 0, h / 2);
        const slabGeo = new THREE.BoxGeometry(w + 0.3, 0.5, w + 0.3);
        for (let y = 4; y < h; y += 3.6) part(g, slabGeo, slab, 0, y);
        part(g, new THREE.BoxGeometry(w * 0.6, 4, w * 0.6), slab, 0, h + 2);
        part(g, new THREE.CylinderGeometry(0.15, 0.15, 8, 4), mat(0x888888), 0, h + 8);
        return g;
    },
    streetTree(r) {
        const g = new THREE.Group();
        part(g, new THREE.BoxGeometry(1.6, 0.12, 1.6), mat(0x3a3a3a), 0, 0.3);
        part(g, new THREE.CylinderGeometry(0.18, 0.25, 3.2, 6), mat(0x6b4a2f), 0, 1.9);
        const leaf = mat(new THREE.Color().setHSL(0.27 + r() * 0.05, 0.5, 0.3));
        part(g, new THREE.IcosahedronGeometry(1.9, 1), leaf, 0, 4.6);
        part(g, new THREE.IcosahedronGeometry(1.3, 1), leaf, 0.6, 5.6, -0.4);
        return g;
    },
    bench() {
        const g = new THREE.Group();
        const wood = mat(0x8a5a32);
        const metal = mat(0x2e2e2e);
        part(g, new THREE.BoxGeometry(0.6, 0.1, 2.2), wood, 0, 0.75);
        part(g, new THREE.BoxGeometry(0.1, 0.5, 2.2), wood, 0.3, 1.1);
        for (const z of [-0.9, 0.9]) part(g, new THREE.BoxGeometry(0.6, 0.75, 0.08), metal, 0, 0.6, z);
        part(g, new THREE.CylinderGeometry(0.3, 0.25, 0.9, 8), mat(0x2f5d3a), 0, 0.7, 1.8); // poubelle
        return g;
    },
    farmhouse(r) {
        const g = new THREE.Group();
        const wall = mat(r() > 0.5 ? 0xf1e6cf : 0xe2d3b5);
        part(g, new THREE.BoxGeometry(8, 5, 10), wall, 0, 2.5);
        const roofGeo = new THREE.CylinderGeometry(0.01, 6.2, 3.5, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 1.55);
        part(g, roofGeo, mat(0x9a3b2a), 0, 6.75);
        part(g, new THREE.BoxGeometry(0.1, 2.2, 1.3), mat(0x5a3a22), -4.02, 1.1, 1.5);
        for (const z of [-2.5, 3.5]) part(g, new THREE.BoxGeometry(0.1, 1.2, 1.2), mat(0x5d7891), -4.02, 3, z);
        // Grange rouge
        part(g, new THREE.BoxGeometry(9, 6, 8), mat(0x8f2a1f), 6, 3, -12);
        part(g, new THREE.CylinderGeometry(0.01, 6.6, 3.5, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.9), mat(0x3b3b3b), 6, 7.75, -12);
        return g;
    },
    autumnTree(r) {
        const g = new THREE.Group();
        part(g, new THREE.CylinderGeometry(0.25, 0.45, 3.2, 6), mat(0x5e3b22), 0, 1.6);
        const colors = [0xd9481c, 0xe8861e, 0xf0b429, 0xa8321a];
        const leaf = mat(colors[Math.floor(r() * colors.length)]);
        part(g, new THREE.IcosahedronGeometry(2.1, 0), leaf, 0, 4.6);
        part(g, new THREE.IcosahedronGeometry(1.5, 0), leaf, 1, 5.7, 0.4);
        part(g, new THREE.IcosahedronGeometry(1.2, 0), leaf, -0.8, 6.1, -0.4);
        return g;
    },
    cherry(r) {
        const g = new THREE.Group();
        const wood = mat(0x4a2c24);
        part(g, new THREE.CylinderGeometry(0.25, 0.45, 3, 6), wood, 0, 1.5);
        part(g, new THREE.CylinderGeometry(0.12, 0.2, 2.4, 5), wood, 0.8, 3.6, 0, 0, 0, -0.7);
        const pink = mat(r() > 0.5 ? 0xffb7d0 : 0xff94bb);
        part(g, new THREE.IcosahedronGeometry(1.8, 1), pink, -0.4, 4.4);
        part(g, new THREE.IcosahedronGeometry(1.5, 1), pink, 1.5, 4.8, 0.3);
        part(g, new THREE.IcosahedronGeometry(1.1, 1), pink, 0.3, 5.7, -0.3);
        return g;
    },
    stoneLantern() {
        const g = new THREE.Group();
        const stone = mat(0x9a9a94);
        part(g, new THREE.CylinderGeometry(0.25, 0.35, 1.6, 6), stone, 0, 0.8);
        part(g, new THREE.BoxGeometry(1, 0.7, 1), stone, 0, 1.95);
        part(g, new THREE.BoxGeometry(0.5, 0.35, 1.05), glow(0xffcf70), 0, 1.95);
        part(g, new THREE.ConeGeometry(1, 0.7, 4), stone, 0, 2.65, 0, 0, Math.PI / 4);
        return g;
    },
    lavender(r) {
        const g = new THREE.Group();
        const stem = mat(0x6d7f45);
        const flower = mat(new THREE.Color().setHSL(0.74 + r() * 0.03, 0.55, 0.5));
        for (let i = 0; i < 5; i++) {
            const z = i * 1.1 - 2.2;
            part(g, new THREE.IcosahedronGeometry(0.55, 0), stem, 0, 0.25, z);
            part(g, new THREE.IcosahedronGeometry(0.6, 0), flower, range(r, -0.15, 0.15), 0.75, z);
        }
        return g;
    },
    cypress(r) {
        const g = new THREE.Group();
        part(g, new THREE.ConeGeometry(0.9, 6 + r() * 2, 7), mat(0x2c5233), 0, 3.6);
        part(g, new THREE.CylinderGeometry(0.2, 0.25, 1, 5), mat(0x5c3d1e), 0, 0.4);
        return g;
    },
    windmill(r) {
        const g = new THREE.Group();
        const white = mat(0xf2f2f2);
        part(g, new THREE.CylinderGeometry(0.35, 0.8, 22, 8), white, 0, 11);
        part(g, new THREE.BoxGeometry(1.2, 1.2, 2.2), white, 0, 22);
        const a0 = r() * 2;
        for (let i = 0; i < 3; i++) {
            const a = a0 + (i * Math.PI * 2) / 3;
            part(g, new THREE.BoxGeometry(0.8, 9, 0.12), white, -Math.sin(a) * 4.5, 22 + Math.cos(a) * 4.5, -1.2, 0, 0, a);
        }
        return g;
    },
    balloon(r) {
        const g = new THREE.Group();
        const colors = [0xe63946, 0xf4a261, 0x3a86ff, 0x8338ec];
        const y = 26 + r() * 14;
        part(g, new THREE.SphereGeometry(4, 12, 10), mat(colors[Math.floor(r() * colors.length)]), 0, y);
        part(g, new THREE.ConeGeometry(3, 3.5, 12), mat(0xf1faee), 0, y - 4.4, 0, Math.PI);
        part(g, new THREE.BoxGeometry(1.4, 1.1, 1.4), mat(0x7a5230), 0, y - 7);
        return g;
    },
    palm(r) {
        const g = new THREE.Group();
        const trunk = mat(0x8b6914);
        const bend = 0.1 + r() * 0.25;
        for (let j = 0; j < 5; j++) {
            part(g, new THREE.CylinderGeometry(0.25 - j * 0.03, 0.3 - j * 0.02, 2, 6), trunk, j * j * bend * 0.4, 1 + j * 1.8, 0, 0, 0, -j * bend * 0.25);
        }
        const leaf = new THREE.MeshLambertMaterial({ color: 0x228b22 });
        const topX = 16 * bend * 0.4;
        for (let f = 0; f < 8; f++) {
            const a = (f / 8) * Math.PI * 2;
            part(g, new THREE.PlaneGeometry(0.9, 4.5), leaf, topX + Math.cos(a) * 1.6, 9.2, Math.sin(a) * 1.6, -1.0, a, 0)
                .rotation.order = 'YXZ';
        }
        const coco = mat(0x5c3317);
        for (let c = 0; c < 3; c++) part(g, new THREE.SphereGeometry(0.22, 5, 5), coco, topX + range(r, -0.4, 0.4), 8.8, range(r, -0.4, 0.4));
        return g;
    },
};

// ---------- Cuisson en géométrie à couleurs de sommets ----------

function bake(group) {
    group.updateMatrixWorld(true);
    const solids = [];
    const glows = [];
    group.traverse((o) => {
        if (!o.isMesh) return;
        let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
        g.applyMatrix4(o.matrixWorld);
        for (const name of Object.keys(g.attributes)) {
            if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
        }
        const n = g.attributes.position.count;
        const col = new Float32Array(n * 3);
        const c = o.material.color;
        for (let i = 0; i < n; i++) {
            col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        if (o.material.isMeshBasicMaterial) {
            // Couleurs HDR (> 1) : seules les parties lumineuses déclenchent le bloom
            for (let i = 0; i < col.length; i++) col[i] *= GLOW_BOOST;
            glows.push(g);
        } else solids.push(g);
    });
    const out = {
        solid: solids.length ? mergeGeometries(solids) : null,
        glow: glows.length ? mergeGeometries(glows) : null,
    };
    group.traverse((o) => o.isMesh && o.geometry.dispose());
    return out;
}

const cache = new Map();

/** Géométries cuites { solid, glow } pour un prop et une variante */
export function getProp(name, variant) {
    const key = `${name}#${variant}`;
    if (!cache.has(key)) {
        const builder = BUILDERS[name];
        if (!builder) throw new Error(`Prop inconnu : ${name}`);
        cache.set(key, bake(builder(rng(1000 + variant * 7919 + name.length * 131))));
    }
    return cache.get(key);
}

export const PROP_VARIANTS = VARIANTS;

export const decorSolidMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
export const decorGlowMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
