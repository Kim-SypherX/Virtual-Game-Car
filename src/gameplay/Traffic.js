// =============================================================
// TRAFIC — voitures recyclées (pool), de plusieurs types, qui roulent
// sur le tracé, respectent les feux et les piétons, gardent leurs
// distances et font la queue aux carrefours.
// =============================================================
import { point, height, heading, slopeY, LANES, WORLD_SPEED_SCALE } from '../world/Track.js';
import { createTrafficCar, repaint, spinWheels } from '../vehicle/CarModel.js';
import { allowedSpeed, approach } from './Driver.js';

const POOL_SIZE = 14;
const SPAWN_AHEAD = 260;
const PLAYER_LEN = 8.2;
const PLAYER_W = 4;

export class Traffic {
    constructor(scene) {
        this.cars = [];
        for (let i = 0; i < POOL_SIZE; i++) {
            const mesh = createTrafficCar(i);
            mesh.visible = false;
            scene.add(mesh);
            this.cars.push({ mesh, active: false, s: 0, lat: 0, speed: 0, cruise: 0, len: mesh.userData.len, width: mesh.userData.width, rel: 0 });
        }
        this.timer = 0;
        this.density = 1;
    }

    reset() {
        for (const c of this.cars) { c.active = false; c.mesh.visible = false; }
        this.timer = 0;
    }

    spawn(player) {
        const free = this.cars.filter((c) => !c.active);
        if (!free.length) return false;
        const car = free[Math.floor(Math.random() * free.length)];
        const s = player.s + SPAWN_AHEAD;
        // Évite d'empiler deux voitures sur la même voie
        const lanes = LANES.filter((lat) => !this.cars.some((c) => c.active && c.lat === lat && Math.abs(c.s - s) < 30));
        if (!lanes.length) return false;
        // Toujours plus lent que le joueur pour pouvoir dépasser
        const cruise = Math.max(25, Math.min(player.speed * 0.55, 95)) * (0.8 + Math.random() * 0.35) * (car.mesh.userData.type === 'truck' ? 0.8 : 1);
        Object.assign(car, { active: true, s, lat: lanes[Math.floor(Math.random() * lanes.length)], cruise, speed: cruise, rel: s - player.s });
        car.mesh.visible = true;
        repaint(car.mesh);
        return true;
    }

    /**
     * agents : autres véhicules à prendre en compte (joueur, rivaux)
     * Retourne { hit, passes } : hit = direction d'éjection en cas de collision
     * (0 sinon), passes = voitures dépassées { side (+1 gauche / -1 droite), dlat, car }
     */
    update(dt, player, meters, city, agents) {
        const difficulty = Math.min(1, meters / 2650);
        const rate = Math.max(0.85, 3.6 - difficulty * 2 - player.speed * 0.005) / this.density;
        this.timer += dt;
        if (player.speed > 25 && this.timer > rate) {
            const ahead = this.cars.filter((c) => c.active && c.s - player.s > 180).length;
            if (ahead < 2 && this.spawn(player)) this.timer = 0;
            else this.timer = rate - 0.3;
        }

        const all = [...this.cars, ...agents];
        let hit = 0;
        const passes = [];
        for (const c of this.cars) {
            if (!c.active) continue;
            c.speed = approach(c.speed, allowedSpeed(c, c.cruise, all, city), dt);
            c.s += c.speed * WORLD_SPEED_SCALE * dt;
            if (c.s < player.s - 40 || c.s > player.s + 600) {
                c.active = false;
                c.mesh.visible = false;
                continue;
            }
            const rel = c.s - player.s;
            if (c.rel > 0 && rel <= 0 && Math.abs(c.lat - player.lat) < 11) {
                // dlat : écart latéral au moment du dépassement (petit = « frôlé »)
                passes.push({ side: Math.sign(c.lat - player.lat) || 1, dlat: Math.abs(c.lat - player.lat), car: c });
            }
            c.rel = rel;

            const m = c.mesh;
            point(c.s, c.lat, m.position, height(c.s));
            m.rotation.y = heading(c.s);
            m.rotation.x = -Math.atan(slopeY(c.s));
            spinWheels(m, c.speed * WORLD_SPEED_SCALE, dt);

            if (!hit && player.crash <= 0 &&
                Math.abs(c.s - player.s) < (c.len + PLAYER_LEN) / 2 - 0.3 &&
                Math.abs(c.lat - player.lat) < (c.width + PLAYER_W) / 2 - 0.3) {
                hit = Math.sign(player.lat - c.lat) || (Math.random() < 0.5 ? -1 : 1);
                c.speed = Math.max(c.speed, player.speed * 0.6); // la voiture percutée est poussée
            }
        }
        return { hit, passes };
    }
}
