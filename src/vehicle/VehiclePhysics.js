// =============================================================
// PHYSIQUE ARCADE — longitudinal (accélération progressive, frein,
// nitro) + latéral avec inertie, adhérence par biome, force centrifuge
// dans les virages et pénalité hors piste.
// L'état est exprimé en coordonnées route (s, lat).
// =============================================================
import { clamp, lerp, damp } from '../core/math.js';
import { curvature, ROAD_HALF, SHOULDER, WORLD_SPEED_SCALE, METERS_PER_UNIT } from '../world/Track.js';

export const BASE_MAX_SPEED = 75; // km/h au départ
export const TOP_MAX_SPEED = 200; // km/h atteints progressivement
export const TURBO_MAX = 12; // secondes de nitro stockables (ressource rare : à mériter)
export const TURBO_PICKUP_VALUE = 3;
export const START_TURBO = 4; // nitro offert au départ (pour découvrir le geste)

// Course : on démarre déjà vite (la montée progressive est pour la balade)
const RACE_BASE = 150;
const RACE_TOP = 215;

/** Vitesse plafond (km/h) selon la distance parcourue et le mode */
export function speedCap(meters, race = false) {
    if (race) return lerp(RACE_BASE, RACE_TOP, clamp(meters / 3000, 0, 1));
    return lerp(BASE_MAX_SPEED, TOP_MAX_SPEED, clamp(meters / 3500, 0, 1));
}

const CENTRIFUGAL = 1.0;
const OFFROAD_LIMIT = SHOULDER - 1.5;

export class VehiclePhysics {
    constructor() {
        this.s = 0;
        this.lat = 0;
        this.latVel = 0;
        this.speed = 0; // km/h
        this.turbo = START_TURBO; // s
        this.turboActive = false;
        this.race = false; // plafonds de vitesse du mode course
        this.boost = 0; // poussée gratuite (départ parfait) en s
        this.draft = 0; // aspiration derrière un véhicule (0..1), fixée par le jeu
        this.crash = 0; // cooldown (s)
        this.offroad = false;
        this.scrape = 0; // contact avec la limite du terrain (0..1)
        this.prevS = 0;
    }

    get speedUnits() { return this.speed * WORLD_SPEED_SCALE; }
    get meters() { return this.s * METERS_PER_UNIT; }

    update(dt, input, grip = 1) {
        this.prevS = this.s;
        // --- Nitro ---
        const usingNitro = input.nitro && this.turbo > 0 && this.crash <= 0;
        if (usingNitro) this.turbo = Math.max(0, this.turbo - dt);
        if (this.boost > 0) this.boost = Math.max(0, this.boost - dt);
        this.turboActive = usingNitro || (this.boost > 0 && this.crash <= 0);

        // --- Vitesse plafond progressive ---
        let cap = speedCap(this.meters, this.race) * (1 + this.draft * 0.08);
        this.offroad = Math.abs(this.lat) > ROAD_HALF + 0.5;
        if (this.offroad) cap *= 0.55;
        const turboCap = Math.min(290, cap + 75);

        // --- Longitudinal ---
        if (this.crash > 0) {
            this.crash = Math.max(0, this.crash - dt);
            this.speed *= Math.pow(0.92, dt * 60);
        } else if (this.turboActive) {
            this.speed = Math.min(turboCap, this.speed + 60 * dt);
        } else {
            if (this.speed > cap) {
                // Retour doux sous le plafond (fin de nitro, hors piste)
                this.speed = Math.max(cap, this.speed - (this.offroad ? 70 : 35) * dt);
            }
            if (input.throttle > 0) {
                const ratio = Math.min(this.speed / cap, 1);
                const accel = lerp(this.race ? 38 : 28, 8, ratio * ratio) * input.throttle;
                if (this.speed < cap) this.speed = Math.min(cap, this.speed + accel * dt);
            }
            if (input.brake > 0) {
                this.speed = Math.max(0, this.speed - (45 + this.speed * 0.45) * input.brake * dt);
            }
            if (input.throttle === 0 && input.brake === 0) {
                this.speed = Math.max(0, this.speed - 18 * dt); // frein moteur
            }
        }

        const v = this.speedUnits;
        this.s += v * dt;

        // --- Latéral : vitesse latérale visée par le volant, atteinte avec inertie ---
        const authority = clamp(this.speed / 25, 0, 1) * (this.crash > 0 ? 0.2 : 1);
        const steerSpeed = lerp(10, 19, Math.min(this.speed / 160, 1)) * authority;
        const target = -input.steer * steerSpeed;
        const k = 6 * grip * (this.offroad ? 0.7 : 1);
        this.latVel += (target - this.latVel) * damp(k, dt);
        // Force centrifuge : la route tourne sous la voiture
        this.latVel -= curvature(this.s) * v * v * CENTRIFUGAL * dt;
        this.lat += this.latVel * dt;

        // Limite du terrain praticable
        this.scrape = 0;
        if (Math.abs(this.lat) > OFFROAD_LIMIT) {
            this.lat = Math.sign(this.lat) * OFFROAD_LIMIT;
            this.latVel *= -0.2;
            this.speed *= Math.pow(0.97, dt * 60);
            this.scrape = 1;
        }
    }

    /** Collision avec un véhicule : dir = côté vers lequel être éjecté (+1/-1) */
    hit(dir) {
        this.crash = 0.75;
        this.speed = Math.max(this.speed * 0.35, 10);
        this.latVel = dir * 14;
    }

    /** Accrochage léger (rival) */
    bump(dir) {
        this.crash = Math.max(this.crash, 0.3);
        this.speed *= 0.75;
        this.latVel = dir * 9;
    }

    addTurbo(sec) {
        this.turbo = Math.min(TURBO_MAX, this.turbo + sec);
    }
}
