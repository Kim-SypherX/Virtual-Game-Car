// =============================================================
// MODE COURSE — 5 rivaux pilotés par l'IA sur RACE_METERS mètres.
// - Grille de départ (le joueur part dernier), compte à rebours avec
//   « départ parfait » (accélérer pendant le « 1 ») ou « trop tôt »
// - Rivaux nommés (étiquettes au-dessus des voitures), qui doublent,
//   respectent les feux, utilisent leur nitro (flammes) et restent au
//   contact grâce à un léger « rubber band »
// - Classement en direct, dépassements signalés, sprint final
// - Classement complet à l'arrivée, meilleur temps sauvegardé
// =============================================================
import * as THREE from 'three';
import { point, height, heading, slopeY, LANES, WORLD_SPEED_SCALE, METERS_PER_UNIT } from '../world/Track.js';
import { buildCar } from '../vehicle/CarModel.js';
import { allowedSpeed, approach, leaderOf } from './Driver.js';
import { speedCap } from '../vehicle/VehiclePhysics.js';
import { clamp } from '../core/math.js';

export const RACE_METERS = 3000;
export const FINISH_S = RACE_METERS / METERS_PER_UNIT;
const PLAYER_LEN = 8.2;
export const PLAYER_START_S = -40;

// s / lat = place sur la grille de départ
const RIVALS = [
    { name: 'FLASH', color: 0x1f5fd1, skill: 1.035, s: 0, lat: -8 },
    { name: 'VIPER', color: 0x14a34a, skill: 1.01, s: 0, lat: 8 },
    { name: 'BLAZE', color: 0xff7a00, skill: 0.99, s: -13, lat: 0 },
    { name: 'GHOST', color: 0xe8e8e8, skill: 0.965, s: -26, lat: -8 },
    { name: 'NOVA', color: 0xd81b8c, skill: 0.94, s: -26, lat: 8 },
];
export const RACERS = RIVALS.length + 1;

/** Portique avec banderole en damier */
function gantry(text) {
    const c = document.createElement('canvas');
    c.width = 1024; c.height = 128;
    const ctx = c.getContext('2d');
    for (let x = 0; x < 64; x++) for (let y = 0; y < 8; y++) {
        ctx.fillStyle = (x + y) % 2 ? '#111' : '#fff';
        ctx.fillRect(x * 16, y * 16, 16, 16);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(300, 14, 424, 100);
    ctx.fillStyle = '#ffcc00';
    ctx.font = 'bold 76px Orbitron, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(text, 512, 92);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.Group();
    const post = new THREE.MeshStandardMaterial({ color: 0xd0d0d0, metalness: 0.7, roughness: 0.3 });
    for (const x of [-17, 17]) {
        const p = new THREE.Mesh(new THREE.BoxGeometry(1, 13, 1), post);
        p.position.set(x, 6.5, 0);
        p.castShadow = true;
        g.add(p);
    }
    const banner = new THREE.Mesh(new THREE.BoxGeometry(35, 3.4, 0.4), [post, post, post, post,
        new THREE.MeshBasicMaterial({ map: tex }), new THREE.MeshBasicMaterial({ map: tex })]);
    banner.position.y = 11.5;
    g.add(banner);
    return g;
}

/** Étiquette flottante (nom + position) au-dessus d'un rival */
function makeLabel(color) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false, transparent: true }));
    sprite.scale.set(6, 1.5, 1);
    sprite.position.y = 4.4;
    sprite.userData = { c, tex, color: `#${color.toString(16).padStart(6, '0')}`, text: '' };
    return sprite;
}

function drawLabel(sprite, text) {
    const u = sprite.userData;
    if (u.text === text) return;
    u.text = text;
    const ctx = u.c.getContext('2d');
    ctx.clearRect(0, 0, 256, 64);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath();
    ctx.roundRect(4, 6, 248, 52, 14);
    ctx.fill();
    ctx.fillStyle = u.color;
    ctx.fillRect(14, 16, 10, 32);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 30px Orbitron, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 36, 33);
    u.tex.needsUpdate = true;
}

const flameMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x44ccff).multiplyScalar(3), transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false });
const flameGeo = new THREE.ConeGeometry(0.22, 1.6, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.8);

const fmt = (t) => {
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return `${m}:${s.toFixed(1).padStart(4, '0')}`;
};
export const formatTime = fmt;

export class Race {
    constructor(scene) {
        this.scene = scene;
        this.rivals = RIVALS.map((def) => {
            const car = buildCar('sport', def.color);
            car.group.visible = false;
            const label = makeLabel(def.color);
            car.group.add(label);
            const flames = [-0.8, 0.8].map((x) => {
                const f = new THREE.Mesh(flameGeo, flameMat);
                f.position.set(x, 0.55, -4.2);
                f.visible = false;
                car.body.add(f);
                return f;
            });
            scene.add(car.group);
            return {
                ...def, grid: { s: def.s, lat: def.lat }, mesh: car.group, wheels: car.wheels, label, flames,
                active: false, targetLat: def.lat, speed: 0, len: car.L, finished: null, nitro: 0, nitroCool: 0,
            };
        });
        this.startGate = gantry('DÉPART');
        this.finishGate = gantry('ARRIVÉE');
        for (const g of [this.startGate, this.finishGate]) { g.visible = false; scene.add(g); }
        this.state = 'off'; // off | countdown | racing | finished
        this.best = parseFloat(localStorage.getItem('vcg-best-race')) || null;
    }

    place(gate, s) {
        point(s, 0, gate.position, height(s));
        gate.rotation.y = heading(s);
        gate.visible = true;
    }

    start(phys) {
        this.state = 'countdown';
        this.count = 3.99;
        this.time = 0;
        this.penalty = 0;
        this.result = null;
        this.pressedAt = null; // compte à rebours restant quand l'accélérateur a été enfoncé
        this.lastPos = RACERS;
        this.sprint = false;
        for (const r of this.rivals) {
            Object.assign(r, { active: true, s: r.grid.s, lat: r.grid.lat, targetLat: r.grid.lat, speed: 0, finished: null, nitro: 0, nitroCool: 4 + Math.random() * 6 });
            r.mesh.visible = true;
        }
        // Le joueur part en dernière ligne
        phys.s = PLAYER_START_S;
        phys.lat = 0;
        phys.race = true;
        this.place(this.startGate, 6);
        this.place(this.finishGate, FINISH_S);
    }

    stop() {
        this.state = 'off';
        this.sprint = false;
        for (const r of this.rivals) { r.active = false; r.mesh.visible = false; }
        this.startGate.visible = this.finishGate.visible = false;
    }

    get running() { return this.state === 'countdown' || this.state === 'racing' || this.state === 'finished'; }

    position(phys) {
        if (this.result) return this.result.position;
        return 1 + this.rivals.filter((r) => r.finished !== null || r.s > phys.s).length;
    }

    addPenalty(sec) {
        if (this.state === 'racing') this.penalty += sec;
    }

    /** Progression (0..1) de chaque concurrent, pour la barre du HUD */
    progress(phys) {
        const f = (s) => clamp((s - PLAYER_START_S) / (FINISH_S - PLAYER_START_S), 0, 1);
        return { player: f(phys.s), rivals: this.rivals.map((r) => ({ p: f(r.s), color: r.label.userData.color })) };
    }

    /**
     * throttle : accélérateur du joueur (pour le départ parfait)
     * Retourne des évènements : { beep, go, start, finished, bump, overtake, sprint }
     */
    update(dt, phys, city, traffic, throttle = 0) {
        const ev = {};
        if (this.state === 'off') return ev;

        if (this.state === 'countdown') {
            const before = Math.ceil(this.count);
            this.count -= dt;
            const after = Math.ceil(this.count);
            if (after !== before && after > 0) ev.beep = after;
            if (throttle > 0.3 && this.pressedAt === null) this.pressedAt = this.count;
            if (throttle < 0.1) this.pressedAt = null;
            if (this.count <= 0) {
                this.state = 'racing';
                ev.go = true;
                // Départ parfait : accélérer pendant le « 1 », pas avant
                if (this.pressedAt !== null) ev.start = this.pressedAt <= 1.05 ? 'perfect' : 'early';
            }
            this.placeRivals(dt, phys);
            return ev;
        }

        this.time += dt;
        const agents = [...traffic.cars, ...this.rivals, { active: true, s: phys.s, lat: phys.lat, speed: phys.speed, len: PLAYER_LEN }];
        const leftPlayer = FINISH_S - phys.s;

        for (const r of this.rivals) {
            // Vitesse visée : même plafond que le joueur, talent, rubber band
            const meters = Math.max(0, r.s * METERS_PER_UNIT);
            const gap = r.s - phys.s;
            const band = clamp(1 - gap / 1400, 0.88, 1.1);
            let target = r.finished !== null ? 70 : speedCap(meters, true) * r.skill * band;

            // Nitro des rivaux : par moments, plus souvent en fin de course
            r.nitroCool -= dt;
            if (r.finished === null && r.nitroCool <= 0) {
                r.nitro = 1.5 + Math.random() * 2;
                r.nitroCool = (FINISH_S - r.s < 900 ? 4 : 9) + Math.random() * 8;
            }
            if (r.nitro > 0) {
                r.nitro -= dt;
                target += 55;
            }

            // Doubler : voie adjacente libre si bloqué derrière plus lent
            const L = leaderOf(r, agents);
            if (L && L.d < 50 && L.o.speed < target - 5 && Math.abs(r.lat - r.targetLat) < 0.1) {
                const options = LANES.filter((lane) => Math.abs(lane - r.lat) === 8 &&
                    !agents.some((o) => o !== r && o.active && Math.abs(o.lat - lane) < 4.5 && o.s > r.s - 14 && o.s < r.s + 50));
                if (options.length) r.targetLat = options[Math.floor(Math.random() * options.length)];
            }
            r.lat += clamp(r.targetLat - r.lat, -7 * dt, 7 * dt);

            r.speed = approach(r.speed, allowedSpeed(r, target, agents, city), dt, r.nitro > 0 ? 45 : 30, 70);
            r.s += r.speed * WORLD_SPEED_SCALE * dt;
            if (r.finished === null && r.s >= FINISH_S) r.finished = this.time;

            // Accrochage avec le joueur
            if (phys.crash <= 0 && Math.abs(r.s - phys.s) < (r.len + PLAYER_LEN) / 2 - 0.5 && Math.abs(r.lat - phys.lat) < 3.6) {
                const dir = Math.sign(phys.lat - r.lat) || 1;
                phys.bump(dir);
                r.speed *= 0.85;
                ev.bump = true;
            }
        }
        this.placeRivals(dt, phys);

        if (this.state === 'racing') {
            const pos = this.position(phys);
            if (pos !== this.lastPos) {
                ev.overtake = { from: this.lastPos, to: pos };
                this.lastPos = pos;
            }
            if (!this.sprint && leftPlayer * METERS_PER_UNIT < 500) {
                this.sprint = true;
                ev.sprint = true;
            }
        }

        if (this.state === 'racing' && phys.s >= FINISH_S) {
            this.state = 'finished';
            const total = this.time + this.penalty;
            // Classement complet (temps estimé pour les rivaux encore en course),
            // pénalités comprises : c'est lui qui donne la position finale
            const standings = this.rivals.map((r) => ({
                name: r.name, color: r.label.userData.color,
                time: r.finished ?? this.time + (FINISH_S - r.s) / Math.max(20, r.speed * WORLD_SPEED_SCALE),
            }));
            standings.push({ name: 'VOUS', color: '#c4161c', time: total, player: true });
            standings.sort((a, b) => a.time - b.time);
            const position = standings.findIndex((x) => x.player) + 1;
            const record = this.best === null || total < this.best;
            if (record) {
                this.best = total;
                localStorage.setItem('vcg-best-race', String(total));
            }
            this.result = { position, time: this.time, penalty: this.penalty, total, record, standings };
            ev.finished = this.result;
        }
        return ev;
    }

    placeRivals(dt, phys) {
        // Positions de chacun pour les étiquettes
        const order = [...this.rivals.map((r) => ({ r, s: r.finished !== null ? 1e9 - r.finished : r.s })), { r: null, s: phys.s }]
            .sort((a, b) => b.s - a.s);
        for (const r of this.rivals) {
            if (!r.active) continue;
            const m = r.mesh;
            point(r.s, r.lat, m.position, height(r.s));
            m.rotation.y = heading(r.s) + clamp((r.targetLat - r.lat) * 0.02, -0.12, 0.12);
            m.rotation.x = -Math.atan(slopeY(r.s));
            for (const w of r.wheels) w.spin.rotation.x += (r.speed * WORLD_SPEED_SCALE / w.r) * dt;
            const pos = order.findIndex((o) => o.r === r) + 1;
            drawLabel(r.label, `${pos}. ${r.name}`);
            // Étiquette visible seulement à distance raisonnable
            r.label.visible = Math.abs(r.s - phys.s) < 220;
            const on = r.nitro > 0;
            for (const f of r.flames) {
                f.visible = on;
                if (on) f.scale.set(1, 1, 0.8 + Math.random() * 0.4);
            }
        }
    }
}
