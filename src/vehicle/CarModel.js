// =============================================================
// MODÈLES DE VOITURES — carrosseries extrudées à partir d'un profil
// latéral (passages de roue, capot, pare-brise, toit), peinture vernie
// (clearcoat), vitres réfléchissantes, jantes, phares HDR (bloom).
// Types : sport (joueur et rivaux), sedan, suv, van, truck.
// Origine = sol sous le centre de la voiture, avant = +Z.
// =============================================================
import * as THREE from 'three';

// ---------- Matériaux partagés ----------
const glassMat = new THREE.MeshPhysicalMaterial({ color: 0x0d131a, metalness: 0.3, roughness: 0.05, envMapIntensity: 2 });
const trimMat = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.6 });
const tyreMat = new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.9 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8ccd0, metalness: 1, roughness: 0.25 });
const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff6e0).multiplyScalar(3) });
const tailMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff1010).multiplyScalar(1.6) });
const plateMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.5 });

export const paintMaterial = (color) =>
    new THREE.MeshPhysicalMaterial({ color, metalness: 0.5, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.06 });

// ---------- Définition des silhouettes ----------
// top : contour supérieur de la caisse de l'avant vers l'arrière [z, y]
// glass : polygone de la verrière (côtés), wind : [base, haut] du pare-brise
const TYPES = {
    sport: {
        L: 8.2, W: 4, r: 0.55, bottom: 0.3, axles: [2.65, -2.6],
        top: [[4.15, 0.62], [4.05, 0.95], [1.3, 1.22], [-3.1, 1.32], [-4.1, 1.25], [-4.15, 0.75]],
        glass: [[1.3, 1.22], [0.05, 1.95], [-1.7, 1.95], [-3.05, 1.32]],
        roof: [0.05, -1.7, 1.95], wind: [[1.3, 1.22], [0.05, 1.95]], rear: [[-1.7, 1.95], [-3.05, 1.32]],
        spoiler: true,
    },
    sedan: {
        L: 7.8, W: 3.7, r: 0.5, bottom: 0.35, axles: [2.5, -2.45],
        top: [[3.95, 0.85], [3.7, 1.28], [1.35, 1.42], [-2.85, 1.48], [-3.85, 1.38], [-3.95, 0.85]],
        glass: [[1.35, 1.42], [0.25, 2.28], [-1.75, 2.28], [-2.8, 1.48]],
        roof: [0.25, -1.75, 2.28], wind: [[1.35, 1.42], [0.25, 2.28]], rear: [[-1.75, 2.28], [-2.8, 1.48]],
    },
    suv: {
        L: 8.2, W: 3.95, r: 0.66, bottom: 0.5, axles: [2.7, -2.6],
        top: [[4.1, 1.05], [3.95, 1.62], [2.1, 1.78], [-4.0, 1.85], [-4.1, 1.0]],
        glass: [[2.1, 1.78], [1.05, 2.8], [-3.75, 2.8], [-3.98, 1.85]],
        roof: [1.05, -3.85, 2.8], wind: [[2.1, 1.78], [1.05, 2.8]], rear: null,
    },
    van: {
        L: 9.2, W: 4, r: 0.6, bottom: 0.45, axles: [3.1, -2.9],
        top: [[4.6, 1.05], [4.45, 1.7], [3.4, 1.9], [2.2, 3.35], [-4.55, 3.35], [-4.6, 1.0]],
        glass: [[3.3, 1.95], [2.25, 3.2], [1.0, 3.2], [1.0, 1.95]],
        roof: null, wind: [[3.4, 1.9], [2.2, 3.35]], rear: null,
    },
    truck: {
        L: 12.5, W: 4.2, r: 0.7, bottom: 0.55, axles: [4.4, -4.0],
        top: [[6.25, 1.2], [6.1, 1.9], [5.6, 2.0], [5.2, 3.6], [3.2, 3.7], [3.2, 1.6], [-6.25, 1.6], [-6.25, 1.1]],
        glass: [[5.5, 2.1], [5.15, 3.4], [4.1, 3.4], [4.1, 2.1]],
        roof: null, wind: [[5.6, 2.0], [5.2, 3.6]], rear: null,
        box: { z0: -6.3, z1: 2.9, y0: 1.6, y1: 5.4 },
    },
};

/** Extrusion d'un profil (z, y) sur la largeur W, centrée en X */
function extrudeProfile(points, W, bevel = 0.12) {
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
    const g = new THREE.ExtrudeGeometry(shape, {
        depth: W - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 10,
    });
    g.rotateY(-Math.PI / 2); // profil x -> axe Z de la voiture, extrusion -> axe X
    g.translate(W / 2 - bevel, 0, 0);
    return g;
}

/** Caisse inférieure avec passages de roue arrondis */
function bodyShape(t) {
    const pts = [];
    const archR = t.r + 0.18;
    pts.push([-t.L / 2, t.bottom]);
    for (const az of [...t.axles].sort((a, b) => a - b)) {
        pts.push([az - archR, t.bottom]);
        for (let i = 0; i <= 10; i++) {
            const a = Math.PI - (i / 10) * Math.PI;
            pts.push([az + Math.cos(a) * archR, Math.max(t.bottom, t.r + Math.sin(a) * archR)]);
        }
        pts.push([az + archR, t.bottom]);
    }
    pts.push([t.L / 2, t.bottom]);
    for (const p of t.top) pts.push(p);
    return pts;
}

/** Plaque inclinée (pare-brise / lunette) entre deux points du profil */
function slopePlate(a, b, width, material) {
    const dz = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dz, dy);
    const m = new THREE.Mesh(new THREE.BoxGeometry(width, len, 0.06), material);
    m.position.set(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2);
    m.rotation.x = Math.atan2(dz, dy); // axe local Y aligné sur la pente
    // léger décalage vers l'extérieur (normale orientée vers le haut)
    let ny = -dz / len, nz = dy / len;
    if (ny < 0) { ny = -ny; nz = -nz; }
    m.position.y += ny * 0.05;
    m.position.z += nz * 0.05;
    return m;
}

const geoCache = new Map();
function typeGeometries(name) {
    if (geoCache.has(name)) return geoCache.get(name);
    const t = TYPES[name];
    const out = {
        body: extrudeProfile(bodyShape(t), t.W),
        glass: extrudeProfile(t.glass, t.W - 0.3, 0.06),
        roof: t.roof ? extrudeProfile([[t.roof[0] + 0.1, t.roof[2] - 0.05], [t.roof[1], t.roof[2] - 0.05], [t.roof[1], t.roof[2] + 0.08], [t.roof[0], t.roof[2] + 0.08]], t.W - 0.25, 0.05) : null,
        tyre: new THREE.CylinderGeometry(t.r, t.r, 0.55, 20).rotateZ(Math.PI / 2),
        rim: new THREE.CylinderGeometry(t.r * 0.62, t.r * 0.62, 0.58, 12).rotateZ(Math.PI / 2),
    };
    geoCache.set(name, out);
    return out;
}

function mesh(geo, material, x = 0, y = 0, z = 0, shadow = true) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    return m;
}

/**
 * Construit une voiture. Retourne { group, body, wheels, tail, paint, type }.
 * Les roues sont des pivots (braquage) contenant un groupe « spin ».
 */
export function buildCar(type, color, { brakeMaterial = tailMat } = {}) {
    const t = TYPES[type];
    const G = typeGeometries(type);
    const group = new THREE.Group();
    group.rotation.order = 'YXZ';
    const body = new THREE.Group();
    group.add(body);
    const paint = paintMaterial(color);

    body.add(mesh(G.body, paint));
    body.add(mesh(G.glass, glassMat));
    if (G.roof) body.add(mesh(G.roof, paint));
    if (t.wind) body.add(slopePlate(t.wind[0], t.wind[1], t.W - 0.45, glassMat));
    if (t.rear) body.add(slopePlate(t.rear[1], t.rear[0], t.W - 0.45, glassMat));

    const front = t.L / 2, back = -t.L / 2;
    const lampY = t.top[0][1] + 0.05;
    // Phares, feux arrière, calandre, plaque
    for (const sx of [-1, 1]) {
        body.add(mesh(new THREE.BoxGeometry(0.8, 0.22, 0.1), headMat, sx * (t.W / 2 - 0.6), lampY, front + 0.02, false));
        body.add(mesh(new THREE.BoxGeometry(0.75, 0.25, 0.1), brakeMaterial, sx * (t.W / 2 - 0.55), (t.box ? 1.3 : t.top[t.top.length - 2][1]) - 0.2, back - 0.03, false));
    }
    body.add(mesh(new THREE.BoxGeometry(t.W * 0.45, 0.3, 0.1), trimMat, 0, lampY - 0.25, front + 0.03, false));
    body.add(mesh(new THREE.BoxGeometry(1.1, 0.35, 0.05), plateMat, 0, t.bottom + 0.35, back - 0.04, false));
    body.add(mesh(new THREE.BoxGeometry(t.W + 0.05, 0.25, 0.3), trimMat, 0, t.bottom + 0.1, front - 0.1));
    body.add(mesh(new THREE.BoxGeometry(t.W + 0.05, 0.25, 0.3), trimMat, 0, t.bottom + 0.1, back + 0.1));
    // Rétroviseurs
    if (t.glass) {
        const mz = t.glass[0][0] - 0.3;
        for (const sx of [-1, 1]) body.add(mesh(new THREE.BoxGeometry(0.35, 0.22, 0.3), paint, sx * (t.W / 2 + 0.12), t.glass[0][1] + 0.15, mz));
    }
    if (t.spoiler) {
        body.add(mesh(new THREE.BoxGeometry(t.W - 0.3, 0.08, 0.6), trimMat, 0, 1.75, back + 0.45));
        for (const sx of [-1, 1]) body.add(mesh(new THREE.BoxGeometry(0.1, 0.4, 0.15), trimMat, sx * 1.3, 1.52, back + 0.45));
    }
    if (t.box) {
        const b = t.box;
        const boxMat = new THREE.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.5 });
        body.add(mesh(new THREE.BoxGeometry(t.W + 0.2, b.y1 - b.y0, b.z1 - b.z0), boxMat, 0, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2));
    }

    // Roues
    const wheels = [];
    for (const az of t.axles) {
        for (const sx of [-1, 1]) {
            const pivot = new THREE.Group();
            pivot.position.set(sx * (t.W / 2 - 0.3), t.r, az);
            const spin = new THREE.Group();
            spin.add(mesh(G.tyre, tyreMat), mesh(G.rim, rimMat, sx * 0.01, 0, 0, false));
            pivot.add(spin);
            group.add(pivot);
            wheels.push({ pivot, spin, front: az > 0, r: t.r });
        }
    }

    group.userData = { paint, type, len: t.L, width: t.W };
    return { group, body, wheels, paint, type, L: t.L, W: t.W };
}

// ---------- Voiture du joueur ----------

export class PlayerCar {
    constructor(scene, color = 0xc4161c) {
        this.tailMat = new THREE.MeshBasicMaterial({ color: 0x550000 });
        const car = buildCar('sport', color, { brakeMaterial: this.tailMat });
        Object.assign(this, car);
        this.baseY = 0;

        // Phares (un seul SpotLight, toujours présent : intensité pilotée par la nuit)
        this.headlight = new THREE.SpotLight(0xfff2cc, 0, 120, 0.42, 0.55, 0);
        this.headlight.position.set(0, 1, 4);
        this.headlight.target.position.set(0, -1, 40);
        this.body.add(this.headlight, this.headlight.target);

        // Flammes de nitro
        const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x44ccff).multiplyScalar(3), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
        const flameGeo = new THREE.ConeGeometry(0.22, 1.6, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.8);
        this.flames = [-0.8, 0.8].map((x) => {
            const f = new THREE.Mesh(flameGeo, flameMat);
            f.position.set(x, 0.55, -4.2);
            f.visible = false;
            this.body.add(f);
            return f;
        });
        scene.add(this.group);
    }

    /** Animation purement visuelle à partir de l'état physique */
    animate(dt, { speedUnits, steer, braking, nitro, roll, pitch, darkness, time }) {
        for (const w of this.wheels) {
            w.spin.rotation.x += (speedUnits / w.r) * dt;
            if (w.front) w.pivot.rotation.y = -steer * 0.45;
        }
        this.body.rotation.z = roll;
        this.body.rotation.x = pitch;
        this.tailMat.color.setRGB(braking ? 4 : 0.35, braking ? 0.15 : 0, braking ? 0.15 : 0);
        this.headlight.intensity = 0.3 + darkness * 5;
        for (const f of this.flames) {
            f.visible = nitro;
            if (nitro) f.scale.set(1, 1, 0.8 + Math.sin(time * 40 + f.position.x) * 0.25 + Math.random() * 0.2);
        }
    }
}

// ---------- Trafic ----------

export const TRAFFIC_COLORS = [0x5b5f66, 0x1f4e9c, 0xf0f0f0, 0x1d5c2e, 0xd8b31c, 0x2b2b3a, 0x8a2a12, 0x6a1f9a, 0x101010, 0xb8babd];
const TRAFFIC_TYPES = ['sedan', 'sedan', 'sedan', 'suv', 'suv', 'van', 'truck'];

export function createTrafficCar(i) {
    const type = TRAFFIC_TYPES[i % TRAFFIC_TYPES.length];
    const car = buildCar(type, TRAFFIC_COLORS[0]);
    car.group.userData.wheels = car.wheels;
    return car.group;
}

export function repaint(car, r = Math.random) {
    const color = car.userData.type === 'truck' ? [0xffffff, 0x1f4e9c, 0xc0392b][Math.floor(r() * 3)] : TRAFFIC_COLORS[Math.floor(r() * TRAFFIC_COLORS.length)];
    car.userData.paint.color.setHex(color);
}

/** Fait tourner les roues d'une voiture du trafic */
export function spinWheels(car, speedUnits, dt) {
    for (const w of car.userData.wheels || []) w.spin.rotation.x += (speedUnits / w.r) * dt;
}
