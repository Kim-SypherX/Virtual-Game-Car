// =============================================================
// VILLE VIVANTE — feux tricolores, piétons, circulation transversale.
//
// Cycle d'un feu (secondes, décalé par carrefour) :
//   0 → 7     VERT pour nous
//   7 → 9.5   ORANGE
//   9.5 → 18  ROUGE  (les piétons s'engagent à 10, les voitures
//                     transversales passent à partir de 10.5)
// Au vert, le trafic attend que les piétons aient libéré sa voie.
// Griller le rouge ou foncer sur un piéton déclenche une pénalité.
// =============================================================
import * as THREE from 'three';
import {
    point, height, heading, INTER_SPACING, STOP_OFFSET, ZEBRA_OFFSET, ROAD_HALF,
    intersectionsIn, isCityAt, nearIntersection,
} from '../world/Track.js';
import { buildCar, TRAFFIC_COLORS, spinWheels } from '../vehicle/CarModel.js';

const CYCLE = 18;
const GREEN_END = 7;
const YELLOW_END = 9.5;
const PED_START = 10;
const CROSS_START = 10.5, CROSS_SPAWN_END = 11.5;
const CURB = 0.22;

const phaseOf = (k, time) => (((time + k * 7.3) % CYCLE) + CYCLE) % CYCLE;
export function lightState(k, time) {
    const p = phaseOf(k, time);
    return p < GREEN_END ? 'green' : p < YELLOW_END ? 'yellow' : 'red';
}

// ---------- Feux tricolores ----------

const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.6, roughness: 0.4 });
const housingMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.5 });
const LAMP_ON = { red: new THREE.Color(0xff1a10).multiplyScalar(5), yellow: new THREE.Color(0xffa800).multiplyScalar(5), green: new THREE.Color(0x10ff6a).multiplyScalar(4) };
const LAMP_OFF = { red: new THREE.Color(0x2a0503), yellow: new THREE.Color(0x2a1a00), green: new THREE.Color(0x032a10) };

function signalHead(lamps) {
    const g = new THREE.Group();
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 3, 0.8), housingMat);
    box.castShadow = true;
    g.add(box);
    const lampGeo = new THREE.CircleGeometry(0.36, 16);
    const visorGeo = new THREE.BoxGeometry(0.9, 0.08, 0.5);
    ['red', 'yellow', 'green'].forEach((c, i) => {
        const lamp = new THREE.Mesh(lampGeo, lamps[c]);
        lamp.position.set(0, 0.95 - i * 0.95, -0.41);
        lamp.rotation.y = Math.PI; // face aux voitures qui arrivent (-Z)
        g.add(lamp);
        const visor = new THREE.Mesh(visorGeo, housingMat);
        visor.position.set(0, 1.35 - i * 0.95, -0.6);
        g.add(visor);
    });
    return g;
}

function createSignalSet() {
    const lamps = {
        red: new THREE.MeshBasicMaterial({ color: LAMP_OFF.red.clone() }),
        yellow: new THREE.MeshBasicMaterial({ color: LAMP_OFF.yellow.clone() }),
        green: new THREE.MeshBasicMaterial({ color: LAMP_OFF.green.clone() }),
    };
    const g = new THREE.Group();
    // Mât à droite (côté -X) avec potence au-dessus de la chaussée
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 13, 8), poleMat);
    mast.position.set(-17, 6.5, 0);
    mast.castShadow = true;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 15, 6).rotateZ(Math.PI / 2), poleMat);
    arm.position.set(-9.5, 12.5, 0);
    const over = signalHead(lamps);
    over.position.set(-5, 10.7, 0);
    const side = signalHead(lamps);
    side.position.set(-17, 5, -0.2);
    // Poteau à gauche
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 5.5, 8), poleMat);
    pole.position.set(17, 2.75, 0);
    pole.castShadow = true;
    const left = signalHead(lamps);
    left.position.set(17, 5.6, -0.2);
    g.add(mast, arm, over, side, pole, left);
    g.rotation.order = 'YXZ';
    g.visible = false;
    return { group: g, lamps, k: null };
}

// ---------- Piétons ----------

const skinTones = [0xf1c27d, 0xe0ac69, 0xc68642, 0x8d5524, 0x5a3825, 0xffdbac];
const shirtColors = [0xc0392b, 0x2980b9, 0x27ae60, 0xf1c40f, 0x8e44ad, 0xecf0f1, 0x2c3e50, 0xe67e22, 0x16a085, 0xd35400];
const pantsColors = [0x2c3e50, 0x34495e, 0x1b2631, 0x5d6d7e, 0x7b5e3b, 0x212121];
const limbGeo = new THREE.BoxGeometry(0.38, 1.5, 0.38).translate(0, -0.75, 0);
const armGeo = new THREE.BoxGeometry(0.28, 1.3, 0.28).translate(0, -0.65, 0);
const torsoGeo = new THREE.BoxGeometry(1.0, 1.35, 0.55);
const headGeo = new THREE.SphereGeometry(0.34, 12, 10);
const hairGeo = new THREE.SphereGeometry(0.36, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

function createPedestrian() {
    const std = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8 });
    const skin = std(pick(skinTones));
    const shirt = std(pick(shirtColors));
    const pants = std(pick(pantsColors));
    const g = new THREE.Group();
    const s = 0.95 + Math.random() * 0.15;
    g.scale.setScalar(s);
    const mk = (geo, m, x, y, z) => {
        const o = new THREE.Mesh(geo, m);
        o.position.set(x, y, z);
        o.castShadow = true;
        g.add(o);
        return o;
    };
    const legL = mk(limbGeo, pants, -0.22, 1.55, 0);
    const legR = mk(limbGeo, pants, 0.22, 1.55, 0);
    mk(torsoGeo, shirt, 0, 2.25, 0);
    const armL = mk(armGeo, shirt, -0.65, 2.85, 0);
    const armR = mk(armGeo, shirt, 0.65, 2.85, 0);
    mk(headGeo, skin, 0, 3.3, 0);
    mk(hairGeo, std(pick([0x1b1b1b, 0x3b2314, 0x6b4423, 0xd9c27e, 0x777777])), 0, 3.36, -0.02);
    g.visible = false;
    return { group: g, legL, legR, armL, armR, active: false, s: 0, lat: 0, ds: 0, dlat: 0, phase: 0, crossing: false, flagged: false };
}

// ---------- Système ----------

export class City {
    constructor(scene) {
        this.scene = scene;
        this.time = 0;
        this.signals = Array.from({ length: 3 }, () => {
            const set = createSignalSet();
            scene.add(set.group);
            return set;
        });
        this.peds = Array.from({ length: 40 }, () => {
            const p = createPedestrian();
            scene.add(p.group);
            return p;
        });
        this.cross = Array.from({ length: 4 }, (_, i) => {
            const car = buildCar(i % 2 ? 'suv' : 'sedan', pick(TRAFFIC_COLORS));
            car.group.visible = false;
            car.group.userData.wheels = car.wheels;
            scene.add(car.group);
            return { mesh: car.group, active: false, s: 0, lat: 0, dir: 1, speed: 0, len: car.L, width: car.W };
        });
        this.crossed = new Set(); // carrefours déjà franchis par le joueur
        this.spawnedPeds = new Map(); // k -> n° de cycle
        this.spawnedCars = new Map();
    }

    reset() {
        this.time = 0;
        for (const p of this.peds) { p.active = false; p.group.visible = false; }
        for (const c of this.cross) { c.active = false; c.mesh.visible = false; }
        for (const sg of this.signals) { sg.k = null; sg.group.visible = false; }
        this.crossed.clear();
        this.spawnedPeds.clear();
        this.spawnedCars.clear();
    }

    state(k) { return lightState(k, this.time); }

    /**
     * Distance jusqu'à laquelle une voiture en s peut avancer avant de devoir
     * s'arrêter (ligne d'arrêt au rouge, piétons engagés), ou Infinity.
     */
    stopDistance(s, lat = 0) {
        let best = Infinity;
        for (const k of intersectionsIn(s, s + 140)) {
            const S = k * INTER_SPACING;
            const stopS = S - STOP_OFFSET;
            const dist = stopS - s;
            if (dist < -1) continue;
            const st = this.state(k);
            if (st === 'red' || (st === 'yellow' && dist > 22)) best = Math.min(best, dist);
        }
        // Piétons sur la chaussée devant (passages piétons)
        for (const p of this.peds) {
            if (!p.active || !p.crossing) continue;
            if (Math.abs(p.lat) > ROAD_HALF + 1) continue;
            const d = p.s - s - 6;
            if (d > -2 && d < 60 && Math.abs(p.lat - lat) < 9) best = Math.min(best, d);
        }
        return best;
    }

    /** Met à jour la ville. Retourne { redLight, pedestrian, hit } pour le joueur */
    update(dt, player) {
        this.time += dt;
        const ev = { redLight: false, pedestrian: false, hit: 0 };
        const near = intersectionsIn(player.s - 40, player.s + 380);

        // --- Feux visibles ---
        for (const sg of this.signals) if (sg.k !== null && !near.includes(sg.k)) { sg.k = null; sg.group.visible = false; }
        for (const k of near) {
            let sg = this.signals.find((x) => x.k === k) || this.signals.find((x) => x.k === null);
            if (!sg) continue;
            if (sg.k !== k) {
                sg.k = k;
                const s = k * INTER_SPACING - STOP_OFFSET + 1;
                point(s, 0, sg.group.position, height(s));
                sg.group.rotation.y = heading(s);
                sg.group.visible = true;
            }
            const st = this.state(k);
            for (const c of ['red', 'yellow', 'green']) sg.lamps[c].color.copy(st === c ? LAMP_ON[c] : LAMP_OFF[c]);
        }

        // --- Feu grillé ---
        for (const k of near) {
            const stopS = k * INTER_SPACING - STOP_OFFSET;
            if (!this.crossed.has(k) && player.s >= stopS && player.prevS < stopS) {
                this.crossed.add(k);
                if (this.state(k) === 'red' && player.speed > 8) ev.redLight = true;
            }
        }

        this.updatePeds(dt, player, near, ev);
        this.updateCrossTraffic(dt, player, near, ev);
        return ev;
    }

    spawnPed(s, lat, ds, dlat, crossing) {
        const p = this.peds.find((x) => !x.active);
        if (!p) return;
        Object.assign(p, { active: true, s, lat, ds, dlat, crossing, phase: Math.random() * 6, flagged: false });
        p.group.visible = true;
    }

    updatePeds(dt, player, near, ev) {
        // Passants sur les trottoirs
        const walkers = this.peds.filter((p) => p.active && !p.crossing).length;
        if (walkers < 18 && Math.random() < dt * 8) {
            const s = player.s + 30 + Math.random() * 300;
            if (isCityAt(s) && !nearIntersection(s, 4)) {
                const side = Math.random() < 0.5 ? -1 : 1;
                const sp = (2 + Math.random() * 1.2) * (Math.random() < 0.5 ? -1 : 1);
                this.spawnPed(s, side * (17.5 + Math.random() * 4), sp, 0, false);
            }
        }
        // Traversées au passage piéton pendant notre rouge
        for (const k of near) {
            const ph = phaseOf(k, this.time);
            const cycle = Math.floor((this.time + k * 7.3) / CYCLE);
            if (ph >= PED_START && ph < PED_START + 1 && this.spawnedPeds.get(k) !== cycle) {
                this.spawnedPeds.set(k, cycle);
                const S = k * INTER_SPACING;
                const n = 2 + Math.floor(Math.random() * 4);
                for (let i = 0; i < n; i++) {
                    const zs = (Math.random() < 0.6 ? S - ZEBRA_OFFSET : S + ZEBRA_OFFSET) + (Math.random() - 0.5) * 3;
                    const from = Math.random() < 0.5 ? -1 : 1;
                    const speed = 4.2 + Math.random() * 1.2; // ~9 s pour traverser 3 voies
                    // Départ échelonné : décalés sur le trottoir
                    this.spawnPed(zs, from * (18 + i * 0.8), 0, -from * speed, true);
                }
            }
        }

        for (const p of this.peds) {
            if (!p.active) continue;
            p.s += p.ds * dt;
            p.lat += p.dlat * dt;
            const done = p.crossing ? Math.abs(p.lat) > 24 && Math.sign(p.lat) === Math.sign(p.dlat) : false;
            if (done || p.s < player.s - 40 || p.s > player.s + 420 || (!p.crossing && !isCityAt(p.s))) {
                p.active = false;
                p.group.visible = false;
                continue;
            }
            // Au bord du trottoir : un passant ne descend pas sur la chaussée
            if (!p.crossing && nearIntersection(p.s, -3)) {
                const S = Math.round(p.s / INTER_SPACING) * INTER_SPACING;
                if (Math.sign(S - p.s) === Math.sign(p.ds)) p.ds = -p.ds; // demi-tour (une seule fois)
            }

            const onRoad = Math.abs(p.lat) < ROAD_HALF;
            point(p.s, p.lat, p.group.position, height(p.s) + (onRoad ? 0 : CURB));
            // Le modèle regarde vers +Z ; +lat = +X
            p.group.rotation.y = heading(p.s) + (p.crossing ? (p.dlat > 0 ? Math.PI / 2 : -Math.PI / 2) : (p.ds > 0 ? 0 : Math.PI));
            const speed = Math.hypot(p.ds, p.dlat);
            p.phase += dt * speed * 2.2;
            const sw = Math.sin(p.phase) * 0.55;
            p.legL.rotation.x = sw;
            p.legR.rotation.x = -sw;
            p.armL.rotation.x = -sw * 0.8;
            p.armR.rotation.x = sw * 0.8;

            // Le joueur fonce sur un piéton : il saute de côté, pénalité
            if (!p.flagged && Math.abs(p.s - player.s) < 4.6 && Math.abs(p.lat - player.lat) < 2.6 && player.speed > 5) {
                p.flagged = true;
                ev.pedestrian = true;
                const away = Math.sign(p.lat - player.lat) || 1;
                p.lat += away * 3;
                p.dlat = away * 6;
                p.crossing = true;
            }
        }
    }

    updateCrossTraffic(dt, player, near, ev) {
        for (const k of near) {
            const ph = phaseOf(k, this.time);
            const cycle = Math.floor((this.time + k * 7.3) / CYCLE);
            if (ph >= CROSS_START && ph < CROSS_SPAWN_END && this.spawnedCars.get(k) !== cycle) {
                this.spawnedCars.set(k, cycle);
                const S = k * INTER_SPACING;
                for (const dir of [1, -1]) {
                    if (Math.random() < 0.3) continue;
                    const c = this.cross.find((x) => !x.active);
                    if (!c) break;
                    // dir = +1 : roule vers +lat sur la voie s = S - 4
                    Object.assign(c, { active: true, s: S - dir * 4, lat: -dir * (70 + Math.random() * 20), dir, speed: 20 + Math.random() * 4 });
                    c.mesh.userData.paint.color.setHex(pick(TRAFFIC_COLORS));
                    c.mesh.visible = true;
                }
            }
        }
        for (const c of this.cross) {
            if (!c.active) continue;
            c.lat += c.dir * c.speed * dt;
            if (Math.abs(c.lat) > 110 || c.s < player.s - 50) {
                c.active = false;
                c.mesh.visible = false;
                continue;
            }
            point(c.s, c.lat, c.mesh.position, height(c.s));
            c.mesh.rotation.y = heading(c.s) + (c.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
            spinWheels(c.mesh, c.speed, dt);
            if (!ev.hit && player.crash <= 0 && Math.abs(c.s - player.s) < 4.1 + c.width / 2 && Math.abs(c.lat - player.lat) < 2 + c.len / 2) {
                ev.hit = Math.sign(player.lat - c.lat) || 1;
            }
        }
    }
}

