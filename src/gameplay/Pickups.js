// =============================================================
// BONUS — pièces (en rangées sur une voie) et gemmes de nitro.
// Géométries et matériaux partagés, objets recyclés (pool), aucune
// lumière dynamique (l'éclat viendra du bloom en phase 2).
// =============================================================
import * as THREE from 'three';
import { point, height, LANES } from '../world/Track.js';
import { TURBO_MAX } from '../vehicle/VehiclePhysics.js';

const SPAWN_AHEAD = 270;

const coinGeo = new THREE.CylinderGeometry(0.85, 0.85, 0.2, 24).rotateX(Math.PI / 2);
const coinRimGeo = new THREE.TorusGeometry(0.85, 0.12, 8, 24);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xffc928, metalness: 1, roughness: 0.25, emissive: 0xffa200, emissiveIntensity: 0.6 });
const gemGeo = new THREE.OctahedronGeometry(0.95, 0);
const gemMat = new THREE.MeshStandardMaterial({ color: 0x00ffcc, emissive: 0x00ffd0, emissiveIntensity: 2.2, metalness: 0.2, roughness: 0.1, transparent: true, opacity: 0.92 });
const haloGeo = new THREE.SphereGeometry(1.6, 12, 8);
const haloMat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.14, depthWrite: false });

function makePool(scene, n, build) {
    return Array.from({ length: n }, () => {
        const mesh = build();
        mesh.visible = false;
        scene.add(mesh);
        return { mesh, active: false, s: 0, lat: 0, phase: 0 };
    });
}

export class Pickups {
    constructor(scene) {
        this.coins = makePool(scene, 36, () => {
            const g = new THREE.Group();
            const c = new THREE.Mesh(coinGeo, coinMat);
            c.castShadow = true;
            g.add(c, new THREE.Mesh(coinRimGeo, coinMat));
            return g;
        });
        this.gems = makePool(scene, 6, () => {
            const g = new THREE.Group();
            const gem = new THREE.Mesh(gemGeo, gemMat);
            gem.castShadow = true;
            g.add(gem, new THREE.Mesh(haloGeo, haloMat));
            return g;
        });
        this.coinTimer = 0;
        this.gemTimer = 0;
        this.time = 0;
    }

    reset() {
        for (const o of [...this.coins, ...this.gems]) { o.active = false; o.mesh.visible = false; }
        this.coinTimer = this.gemTimer = 0;
    }

    activate(pool, s, lat) {
        const o = pool.find((p) => !p.active);
        if (!o) return;
        Object.assign(o, { active: true, s, lat, phase: Math.random() * 6 });
        o.mesh.visible = true;
    }

    /** Retourne { coins, gems } ramassés pendant ce pas */
    update(dt, player) {
        this.time += dt;
        const got = { coins: 0, gems: 0 };

        this.coinTimer += dt;
        if (player.speed > 10 && this.coinTimer > 2.2) {
            this.coinTimer = 0;
            const lane = LANES[Math.floor(Math.random() * LANES.length)];
            const n = 3 + Math.floor(Math.random() * 4);
            for (let i = 0; i < n; i++) this.activate(this.coins, player.s + SPAWN_AHEAD + i * 7, lane);
        }
        this.gemTimer += dt;
        if (player.speed > 15 && this.gemTimer > 5 && player.turbo < TURBO_MAX - 1) {
            this.gemTimer = 0;
            this.activate(this.gems, player.s + SPAWN_AHEAD + 20, LANES[Math.floor(Math.random() * LANES.length)]);
        }

        const step = (pool, baseY, spin, key) => {
            for (const o of pool) {
                if (!o.active) continue;
                if (o.s < player.s - 20) { o.active = false; o.mesh.visible = false; continue; }
                const m = o.mesh;
                point(o.s, o.lat, m.position, height(o.s) + baseY + Math.sin(this.time * 3 + o.phase) * 0.3);
                m.rotation.y += spin * dt;
                if (key === 'gems') m.children[0].rotation.x += 1.2 * dt;
                if (Math.abs(o.s - player.s) < 4.5 && Math.abs(o.lat - player.lat) < 3.2) {
                    o.active = false;
                    m.visible = false;
                    got[key]++;
                }
            }
        };
        step(this.coins, 1.6, 2.6, 'coins');
        step(this.gems, 2.1, 3.6, 'gems');
        return got;
    }
}
