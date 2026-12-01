// =============================================================
// HUD — met à jour le DOM uniquement quand une valeur change.
// =============================================================
import { TURBO_MAX } from '../vehicle/VehiclePhysics.js';
import { RACERS } from '../gameplay/Race.js';

const $ = (id) => document.getElementById(id);

export class HUD {
    constructor() {
        this.el = {
            speed: $('speed'),
            distance: $('distance'),
            coins: $('coin-count'),
            turboBar: $('turbo-bar'),
            turboText: $('turbo-percent'),
            wheel: $('steering-wheel'),
            pedal: $('pedal-status'),
            biome: $('biome-name'),
            raceHud: $('race-hud'),
            racePos: $('race-pos'),
            raceTime: $('race-time'),
            raceLeft: $('race-left'),
            countdown: $('countdown'),
            toast: $('toast'),
            track: $('race-track'),
            draft: $('draft'),
        };
        this.dots = null;
        this.toastTimer = null;
        this.cache = {};
        this.biomeTimer = null;
    }

    set(key, value, fn) {
        if (this.cache[key] === value) return;
        this.cache[key] = value;
        fn(value);
    }

    update(phys, input, webcam, coins) {
        const e = this.el;
        this.set('speed', Math.round(phys.speed), (v) => (e.speed.textContent = v));
        this.set('dist', Math.max(0, Math.round(phys.meters)), (v) => (e.distance.textContent = v));
        this.set('coins', coins, (v) => (e.coins.textContent = v));
        this.set('crash', phys.crash > 0, (v) => e.speed.classList.toggle('crash', v));

        const pct = Math.round((phys.turbo / TURBO_MAX) * 1000) / 10;
        this.set('turboPct', pct, (v) => (e.turboBar.style.width = `${v}%`));
        this.set('turboFull', phys.turbo >= TURBO_MAX, (v) => e.turboBar.classList.toggle('full', v));
        this.set('turboOn', phys.turboActive, (v) => e.turboBar.classList.toggle('draining', v));
        const sec = Math.round(phys.turbo * 10) / 10;
        this.set('turboTxt', sec, (v) => (e.turboText.textContent = `${v.toFixed(1)} s`));

        this.set('wheel', Math.round(input.steer * 60), (v) => (e.wheel.style.transform = `rotate(${v}deg)`));

        let label = 'EN ATTENTE', cls = '';
        if (input.source === 'webcam' && webcam.calibrating) label = 'CALIBRATION ✋';
        else if (input.source === 'webcam' && !webcam.hands) label = 'MAINS NON DÉTECTÉES';
        else if (input.nitro && phys.turboActive) { label = 'NITRO 🔥'; cls = 'accel nitro'; }
        else if (input.nitro) { label = 'NITRO VIDE'; cls = 'accel'; }
        else if (input.throttle > 0) { label = 'ACCÉLÉRATION'; cls = 'accel'; }
        else if (input.brake > 0) { label = 'FREIN'; cls = 'brake'; }
        else if (input.source === 'clavier') label = 'CLAVIER';
        else if (input.source === 'manette') label = 'MANETTE 🎮';
        else if (phys.offroad) label = 'HORS PISTE';
        if (input.source === 'clavier' && input.keys) label += `  ${input.keys}`;
        this.set('pedal', label + cls, () => {
            e.pedal.textContent = label;
            e.pedal.className = `pedal-status ${cls}`;
        });
    }

    showBiome(biome) {
        const el = this.el.biome;
        el.textContent = `${biome.emoji} ${biome.name}`;
        el.classList.add('show');
        clearTimeout(this.biomeTimer);
        this.biomeTimer = setTimeout(() => el.classList.remove('show'), 3000);
    }

    setRaceVisible(v) {
        this.el.raceHud.classList.toggle('hidden', !v);
        this.el.track.classList.toggle('hidden', !v);
    }

    updateRace(pos, time, leftMeters) {
        const e = this.el;
        this.set('rpos', pos, (v) => (e.racePos.innerHTML = `${v}<small>/${RACERS}</small>`));
        const t = Math.floor(time * 10) / 10;
        this.set('rtime', t, (v) => {
            const m = Math.floor(v / 60);
            e.raceTime.textContent = `${m}:${(v - m * 60).toFixed(1).padStart(4, '0')}`;
        });
        this.set('rleft', Math.round(leftMeters / 10) * 10, (v) => (e.raceLeft.textContent = v >= 1000 ? `${(v / 1000).toFixed(2)} km` : `${v} m`));
    }

    /** Barre de progression : un point par concurrent */
    updateProgress({ player, rivals }) {
        if (!this.dots) {
            this.dots = rivals.map((r) => {
                const d = document.createElement('div');
                d.className = 'race-dot';
                d.style.background = r.color;
                this.el.track.appendChild(d);
                return d;
            });
            this.playerDot = document.createElement('div');
            this.playerDot.className = 'race-dot player';
            this.playerDot.style.background = '#c4161c';
            this.el.track.appendChild(this.playerDot);
        }
        rivals.forEach((r, i) => (this.dots[i].style.left = `${(r.p * 100).toFixed(1)}%`));
        this.playerDot.style.left = `${(player * 100).toFixed(1)}%`;
    }

    setDraft(on) {
        this.set('draft', on, (v) => this.el.draft.classList.toggle('show', v));
    }

    showCountdown(text) {
        const el = this.el.countdown;
        if (!text) { el.classList.remove('show'); return; }
        el.textContent = text;
        el.classList.remove('show');
        void el.offsetWidth; // relance l'animation
        el.classList.add('show');
    }

    /** Bandeau temporaire (pénalité, info) */
    toast(text, cls = 'info') {
        const el = this.el.toast;
        el.textContent = text;
        el.className = `toast show ${cls}`;
        clearTimeout(this.toastTimer);
        this.toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
    }

    popup(cls, text) {
        const p = document.createElement('div');
        p.className = cls;
        p.textContent = text;
        document.body.appendChild(p);
        setTimeout(() => p.remove(), 800);
    }

    bumpCoins() {
        const el = this.el.coins;
        el.classList.remove('bump');
        void el.offsetWidth; // relance l'animation CSS
        el.classList.add('bump');
    }
}
