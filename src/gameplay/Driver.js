// =============================================================
// IA DE CONDUITE — partagée par le trafic et les rivaux.
// Un « agent » = { active, s, lat, speed (km/h), len }.
// Règles : respecter la ligne d'arrêt au rouge, les piétons engagés,
// et garder une distance de sécurité avec le véhicule de devant.
// =============================================================
import { WORLD_SPEED_SCALE } from '../world/Track.js';

const DECEL = 7; // freinage confortable (unités/s²)

/** Vitesse max (km/h) permettant de s'arrêter en `dist` unités */
export const stopSpeed = (dist) => Math.sqrt(2 * DECEL * Math.max(0, dist)) / WORLD_SPEED_SCALE;

/** Véhicule le plus proche devant, sur la même voie */
export function leaderOf(self, agents, laneTol = 4.5) {
    let best = null;
    let bd = Infinity;
    for (const o of agents) {
        if (o === self || !o.active) continue;
        if (Math.abs(o.lat - self.lat) > laneTol) continue;
        const d = o.s - self.s;
        if (d > 0 && d < bd) { bd = d; best = o; }
    }
    return best ? { o: best, d: bd } : null;
}

/** Vitesse autorisée compte tenu des feux, piétons et du véhicule de devant */
export function allowedSpeed(self, target, agents, city) {
    let v = target;
    if (city) {
        const sd = city.stopDistance(self.s + self.len / 2, self.lat);
        if (sd < Infinity) v = Math.min(v, stopSpeed(sd - 1));
    }
    const L = leaderOf(self, agents);
    if (L) {
        const gap = L.d - (self.len + (L.o.len || 8)) / 2 - 3;
        v = Math.min(v, Math.max(0, L.o.speed) + stopSpeed(gap));
        if (gap < 0) v = Math.min(v, Math.max(0, L.o.speed * 0.8));
    }
    return Math.max(0, v);
}

/** Rapproche la vitesse de la vitesse autorisée (accélération douce, freinage franc) */
export function approach(speed, allowed, dt, accel = 12, brake = 70) {
    return speed > allowed ? Math.max(allowed, speed - brake * dt) : Math.min(allowed, speed + accel * dt);
}
