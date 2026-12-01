// =============================================================
// OBSTACLES — de temps en temps, quelque chose traverse la route
// hors de la ville : animaux, buisson roulant, rocher… Annoncé à
// l'avance, il faut le contourner ou freiner. Le trafic et les rivaux
// s'arrêtent devant (stopDistance, comme pour la ville).
// =============================================================
import * as THREE from 'three';
import { point, height, heading, isCityAt, ROAD_HALF, WORLD_SPEED_SCALE } from '../world/Track.js';

const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9 });

function part(g, geo, material, x, y, z, rx = 0, ry = 0, rz = 0) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = true;
    g.add(m);
    return m;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/** Quadrupède générique, tête vers +Z */
function animal({ body, head = body, len, h, w, leg, neck = 0.6, extra }) {
    const g = new THREE.Group();
    const m = mat(body), mh = mat(head);
    const legs = [];
    for (const x of [-w / 2 + 0.25, w / 2 - 0.25]) {
        for (const z of [-len / 2 + 0.3, len / 2 - 0.3]) {
            const pivot = new THREE.Group();
            pivot.position.set(x, leg, z);
            part(pivot, box(0.3, leg, 0.3), m, 0, -leg / 2, 0);
            g.add(pivot);
            legs.push(pivot);
        }
    }
    part(g, box(w, h, len), m, 0, leg + h / 2, 0);
    part(g, box(0.5, neck + 0.6, 0.5), m, 0, leg + h + neck / 2 - 0.1, len / 2, 0.5);
    part(g, box(0.75, 0.7, 1.1), mh, 0, leg + h + neck + 0.15, len / 2 + 0.55);
    extra?.(g, { leg, h, len, neck });
    g.userData.legs = legs;
    return g;
}

const KINDS = {
    vache: {
        name: 'Vache', emoji: '🐄', speed: 5, len: 3.4,
        build: () => animal({ body: 0xf2f0ea, head: 0x2a2622, len: 3.4, h: 1.5, w: 1.4, leg: 1.2, neck: 0.3,
            extra: (g) => { for (const [x, z] of [[0.72, 0.4], [-0.72, -0.7], [0.72, -1]]) part(g, box(0.05, 0.8, 0.9), mat(0x222222), x, 2.1, z); } }),
    },
    cerf: {
        name: 'Cerf', emoji: '🦌', speed: 9, len: 2.8,
        build: () => animal({ body: 0x8a5a34, len: 2.6, h: 1.0, w: 0.9, leg: 1.5, neck: 1,
            extra: (g, { leg, h, len, neck }) => { for (const x of [-0.35, 0.35]) part(g, box(0.12, 1.1, 0.12), mat(0xd9c9a3), x, leg + h + neck + 0.9, len / 2 + 0.4, 0, 0, -x); } }),
    },
    chameau: {
        name: 'Chameau', emoji: '🐫', speed: 5, len: 3.4,
        build: () => animal({ body: 0xc29455, len: 3.2, h: 1.3, w: 1.1, leg: 1.9, neck: 1.4,
            extra: (g, { leg, h }) => part(g, new THREE.SphereGeometry(0.75, 8, 6), mat(0xb5864a), 0, leg + h, -0.2) }),
    },
    elephant: {
        name: 'Éléphant', emoji: '🐘', speed: 4, len: 4.6,
        build: () => animal({ body: 0x80807f, len: 4.2, h: 2.3, w: 2.2, leg: 1.6, neck: 0,
            extra: (g) => {
                part(g, box(0.4, 2.4, 0.4), mat(0x777776), 0, 2.9, 3.3, -0.3);
                for (const x of [-0.85, 0.85]) part(g, box(0.15, 1.4, 1.1), mat(0x747473), x, 4.1, 2.3);
            } }),
    },
    ours: {
        name: 'Ours blanc', emoji: '🐻‍❄️', speed: 5, len: 3,
        build: () => animal({ body: 0xf3efe2, len: 3, h: 1.5, w: 1.6, leg: 0.9, neck: 0 }),
    },
    chien: {
        name: 'Chien', emoji: '🐕', speed: 10, len: 1.8,
        build: () => animal({ body: 0xb07a3c, len: 1.6, h: 0.6, w: 0.7, leg: 0.7, neck: 0.2 }),
    },
    buisson: {
        name: 'Buisson roulant', emoji: '🌾', speed: 11, len: 2.4, roll: 1.2,
        build: () => {
            const g = new THREE.Group();
            const geo = new THREE.IcosahedronGeometry(1.2, 1);
            part(g, geo, new THREE.MeshBasicMaterial({ color: 0x8a6a35, wireframe: true }), 0, 0, 0);
            part(g, geo, new THREE.MeshBasicMaterial({ color: 0xa88a50, wireframe: true }), 0, 0, 0, 0.7, 1.1, 0.3);
            return g;
        },
    },
    rocher: {
        name: 'Éboulement', emoji: '🪨', speed: 7, len: 3, roll: 1.5,
        build: () => {
            const g = new THREE.Group();
            part(g, new THREE.DodecahedronGeometry(1.6, 0), mat(0x6e4a35), 0, 0, 0);
            return g;
        },
    },
};

// Décor (nom dans Biomes.js) → ce qui peut traverser
const BY_BIOME = {
    'CAMPAGNE': ['vache', 'cerf', 'chien'],
    'CHAMPS DE LAVANDE': ['vache', 'chien'],
    'FORÊT D’AUTOMNE': ['cerf', 'chien'],
    'DÉSERT': ['chameau', 'buisson'],
    'SAVANE AFRICAINE': ['elephant', 'cerf'],
    'JARDINS EN FLEURS': ['cerf', 'chien'],
    'FORÊT NORDIQUE': ['cerf', 'ours'],
    'ROUTE ENNEIGÉE': ['ours', 'cerf'],
    'VOLCAN': ['rocher'],
    'CANYON': ['rocher', 'buisson'],
    'CÔTE TROPICALE': ['chien', 'vache'],
};

const EDGE = ROAD_HALF + 9;

export class Obstacles {
    constructor(scene) {
        this.scene = scene;
        this.meshes = {};
        this.current = null;
        this.reset();
    }

    reset() {
        if (this.current) this.current.mesh.visible = false;
        this.current = null;
        this.timer = 0;
        this.next = 8 + Math.random() * 6;
        this.time = 0;
    }

    spawn(player, biome) {
        const list = BY_BIOME[biome];
        const v = player.speed * WORLD_SPEED_SCALE;
        const ahead = Math.min(220, Math.max(80, v * 3.5));
        const s = player.s + ahead;
        if (!list || isCityAt(s) || isCityAt(player.s)) return null;
        const key = list[Math.floor(Math.random() * list.length)];
        const kind = KINDS[key];
        if (!this.meshes[key]) {
            this.meshes[key] = kind.build();
            this.scene.add(this.meshes[key]);
        }
        const dir = Math.random() < 0.5 ? 1 : -1; // vers +lat ou -lat
        // Doit être sur la chaussée quand le joueur arrive
        const speed = Math.min(kind.speed, Math.max(3.5, EDGE / (ahead / Math.max(v, 1))));
        this.current = { kind, mesh: this.meshes[key], s, lat: -dir * EDGE, dir, speed, hit: false };
        this.current.mesh.visible = true;
        this.place(0);
        return kind;
    }

    place(dt) {
        const o = this.current;
        const m = o.mesh;
        const r = o.kind.roll;
        point(o.s, o.lat, m.position, height(o.s) + (r ? r * 0.9 + Math.abs(Math.sin(this.time * 6)) * 0.4 : 0));
        // lat > 0 = +X
        m.rotation.y = heading(o.s) + (o.dir * Math.PI) / 2;
        if (r) m.rotation.x += (o.speed / r) * dt;
        m.userData.legs?.forEach((leg, i) => (leg.rotation.x = Math.sin(this.time * o.speed * 1.4 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.45));
    }

    /** Distance libre devant un véhicule de l'IA, ou Infinity */
    stopDistance(s, lat = 0) {
        const o = this.current;
        if (!o || Math.abs(o.lat - lat) > 7) return Infinity;
        const d = o.s - s - 5;
        return d > -2 && d < 70 ? d : Infinity;
    }

    /** Retourne { warn: kind } à l'apparition, { hit: direction } à la collision */
    update(dt, player, biome) {
        this.time += dt;
        const ev = {};
        const o = this.current;
        if (!o) {
            if (player.speed > 40) this.timer += dt;
            if (this.timer > this.next) {
                const kind = this.spawn(player, biome);
                if (kind) {
                    ev.warn = kind;
                    this.timer = 0;
                    this.next = 11 + Math.random() * 12;
                } else this.timer = this.next - 2;
            }
            return ev;
        }
        o.lat += o.dir * o.speed * dt;
        this.place(dt);
        if (!o.hit && player.crash <= 0 && Math.abs(o.s - player.s) < 4.6 && Math.abs(o.lat - player.lat) < o.kind.len / 2 + 1.6) {
            o.hit = true;
            o.speed *= 2.2; // détale
            ev.hit = Math.sign(player.lat - o.lat) || 1;
        }
        if (o.s < player.s - 25 || o.lat * o.dir > EDGE + 8) {
            o.mesh.visible = false;
            this.current = null;
        }
        return ev;
    }
}
