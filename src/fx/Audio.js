// =============================================================
// SON — Web Audio. Les enregistrements (Samples.js) sont prioritaires ;
// les sons synthétisés ci-dessous les complètent et les remplacent tant
// qu'un fichier n'est pas chargé.
//
// Moteur « à échantillons » : au démarrage on fabrique 3 boucles de
// combustion (ralenti, mi-régime, haut régime) comme des enregistrements
// réels — explosions successives de 4 cylindres, chacune avec sa
// résonance d'échappement et un peu d'irrégularité. Le régime fait varier
// la vitesse de lecture et on fond les boucles entre elles (technique des
// jeux de course). S'ajoutent : sifflement du turbo, « pschit » de la
// soupape, pétarades au lever de pied et aux passages de rapport.
//
// Bruitages : crissement de pneus (couinement modulé), roulement, vent,
// gravier, aspiration, nitro (détonation + grondement), chocs (tôle +
// verre), klaxons du trafic, dépassements spatialisés, « frôlé ! ».
// Récompenses « addictives » : pièces dont la note monte avec le combo,
// gemmes, montée/perte de position, départ parfait, foule à l'arrivée.
//
// Musique générative (kick, caisse claire, charleston, basse, arpège)
// dont l'intensité suit la vitesse, le nitro et le sprint final.
//
// M = couper tout le son · N = couper la musique seule
// =============================================================
import { clamp } from '../core/math.js';
import { Samples } from './Samples.js';

const GEARS = [0, 45, 85, 125, 165, 210, 320]; // km/h de changement de rapport
const ENGINE_LOOPS = [40, 90, 180]; // fréquence d'allumage (Hz) de chaque boucle
const BPM = 128;
// Grille d'accords (la mineur) : Am - F - C - G, en demi-tons depuis La
const CHORDS = [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5]];
const midiHz = (semi) => 110 * Math.pow(2, semi / 12); // 0 = La 110 Hz

export class GameAudio {
    constructor() {
        this.ctx = null;
        this.muted = localStorage.getItem('vcg-muted') === '1';
        this.musicOn = localStorage.getItem('vcg-music') !== '0';
        this.gear = 0;
        this.wasNitro = false;
        this.prevThrottle = 0;
        this.rpm = 900;
        this.coinCombo = 0;
        this.lastCoin = 0;
        this.intensity = 0;
        const unlock = () => this.unlock();
        addEventListener('pointerdown', unlock);
        addEventListener('keydown', (e) => {
            if (e.code === 'KeyM') this.toggleMute();
            else if (e.code === 'KeyN') this.toggleMusic();
            else unlock();
        });
        this.button = document.getElementById('mute-btn');
        this.button?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.unlock();
            this.toggleMute();
        });
        this.refreshButton();
    }

    unlock() {
        if (!this.ctx) this.build();
        if (this.ctx.state === 'suspended') this.ctx.resume();
    }

    toggleMute() {
        this.muted = !this.muted;
        localStorage.setItem('vcg-muted', this.muted ? '1' : '0');
        if (this.ctx) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
        this.refreshButton();
    }

    toggleMusic() {
        this.musicOn = !this.musicOn;
        localStorage.setItem('vcg-music', this.musicOn ? '1' : '0');
        if (this.ctx) this.music.gain.setTargetAtTime(this.musicOn ? 0.5 : 0, this.ctx.currentTime, 0.2);
    }

    refreshButton() {
        if (this.button) this.button.textContent = this.muted ? '🔇' : '🔊';
    }

    get ready() {
        return this.ctx && this.ctx.state === 'running';
    }

    // =========================================================
    // Construction du graphe
    // =========================================================

    build() {
        const ctx = (this.ctx = new (window.AudioContext || window.webkitAudioContext)());
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -12;
        comp.ratio.value = 4;
        comp.connect(ctx.destination);
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 0.8;
        this.master.connect(comp);
        this.sfx = this.gainNode(1);

        // Petite réverbération (réponse impulsionnelle synthétique) pour l'espace
        this.reverb = ctx.createConvolver();
        this.reverb.buffer = this.impulse(1.6, 3);
        const wet = this.gainNode(0.22);
        this.reverb.connect(wet);

        // Bruits partagés : blanc et « marron » (grave, pour le roulement)
        const len = ctx.sampleRate * 2;
        this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
        this.brown = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = this.noise.getChannelData(0), b = this.brown.getChannelData(0);
        let last = 0;
        for (let i = 0; i < len; i++) {
            d[i] = Math.random() * 2 - 1;
            last = (last + 0.02 * d[i]) / 1.02;
            b[i] = last * 3.5;
        }

        this.buildEngine();

        // --- Bruits continus ---
        this.wind = this.noiseLoop('bandpass', 700, 0.6);
        this.road = this.noiseLoop('lowpass', 380, 0.7, this.brown);
        this.rumble = this.noiseLoop('bandpass', 260, 0.8, this.brown); // gravier / hors piste
        this.scrape = this.noiseLoop('bandpass', 1400, 4);
        this.nitroRoar = this.noiseLoop('lowpass', 420, 1.2);
        this.draftLoop = this.noiseLoop('bandpass', 900, 1.5);

        // Crissement : deux oscillateurs désaccordés + vibrato rapide
        this.squeal = this.gainNode(0);
        const sqFilter = ctx.createBiquadFilter();
        sqFilter.type = 'bandpass';
        sqFilter.frequency.value = 1100;
        sqFilter.Q.value = 2;
        sqFilter.connect(this.squeal);
        const vib = ctx.createOscillator();
        vib.frequency.value = 9;
        const vibAmt = ctx.createGain();
        vibAmt.gain.value = 35;
        vib.connect(vibAmt);
        vib.start();
        this.squealOsc = [980, 1043].map((f) => {
            const o = ctx.createOscillator();
            o.type = 'triangle';
            o.frequency.value = f;
            vibAmt.connect(o.frequency);
            const g = ctx.createGain();
            g.gain.value = 0.5;
            o.connect(g).connect(sqFilter);
            o.start();
            return o;
        });

        // Sifflement du turbo
        this.whistle = this.ctx.createOscillator();
        this.whistle.type = 'sine';
        this.whistleGain = this.gainNode(0);
        this.whistle.connect(this.whistleGain);
        this.whistle.start();

        this.buildMusic();
        this.samples = new Samples(ctx, this.music, this.sfx);
    }

    /** Réponse impulsionnelle stéréo décroissante (réverbération) */
    impulse(sec, decay) {
        const n = this.ctx.sampleRate * sec;
        const buf = this.ctx.createBuffer(2, n, this.ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
            const d = buf.getChannelData(c);
            for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
        }
        return buf;
    }

    gainNode(v, dest = this.master) {
        const g = this.ctx.createGain();
        g.gain.value = v;
        if (dest) g.connect(dest);
        return g;
    }

    noiseLoop(type, freq, q, buffer = this.noise) {
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        src.playbackRate.value = 0.8 + Math.random() * 0.4;
        const f = this.ctx.createBiquadFilter();
        f.type = type;
        f.frequency.value = freq;
        f.Q.value = q;
        const g = this.gainNode(0);
        src.connect(f).connect(g);
        src.start();
        return { gain: g, filter: f };
    }

    set(param, value, tc = 0.05) {
        param.setTargetAtTime(value, this.ctx.currentTime, tc);
    }

    // =========================================================
    // Moteur
    // =========================================================

    /** Boucle d'une seconde : explosions d'un 4 cylindres à f0 Hz */
    engineLoop(f0) {
        const sr = this.ctx.sampleRate;
        const len = sr; // 1 s, nombre entier d'explosions → boucle sans raccord
        const buf = this.ctx.createBuffer(1, len, sr);
        const d = buf.getChannelData(0);
        const period = 1 / f0;
        const cylAmp = [1, 0.8, 0.93, 0.74]; // irrégularité entre cylindres (« rythme » du moteur)
        const F = [150, 410, 1050]; // résonances de l'échappement (Hz)
        const decay = period * 0.4 + 0.003;
        const dur = Math.min(0.05, decay * 6);
        for (let k = 0; k < f0; k++) {
            const amp = cylAmp[k % 4] * (0.88 + Math.random() * 0.24);
            const start = Math.round((k * period + (Math.random() - 0.5) * period * 0.03) * sr);
            const ph = Math.random() * 0.4;
            for (let j = 0; j < dur * sr; j++) {
                const t = j / sr;
                const env = Math.exp(-t / decay);
                const v = env * (Math.sin(2 * Math.PI * F[0] * t + ph) + 0.5 * Math.sin(2 * Math.PI * F[1] * t) + 0.22 * Math.sin(2 * Math.PI * F[2] * t))
                    + (Math.random() * 2 - 1) * Math.exp(-t / 0.002) * 0.6;
                d[(start + j + len) % len] += amp * v;
            }
        }
        // Grondement à la moitié de la fréquence d'allumage (vilebrequin)
        for (let i = 0; i < len; i++) d[i] += 0.25 * Math.sin((2 * Math.PI * (f0 / 2) * i) / sr);
        let peak = 0;
        for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
        for (let i = 0; i < len; i++) d[i] *= 0.9 / peak;
        return buf;
    }

    buildEngine() {
        const ctx = this.ctx;
        this.engineGain = this.gainNode(0);
        this.engineFilter = ctx.createBiquadFilter();
        this.engineFilter.type = 'lowpass';
        this.engineFilter.Q.value = 0.9;
        // Saturation légère : plus « rauque » à pleine charge
        const shaper = ctx.createWaveShaper();
        const curve = new Float32Array(1024);
        for (let i = 0; i < 1024; i++) curve[i] = Math.tanh(((i / 1023) * 2 - 1) * 1.8);
        shaper.curve = curve;
        this.engineDrive = ctx.createGain();
        this.engineDrive.connect(shaper).connect(this.engineFilter).connect(this.engineGain);
        this.engineLoops = ENGINE_LOOPS.map((f0) => {
            const src = ctx.createBufferSource();
            src.buffer = this.engineLoop(f0);
            src.loop = true;
            const g = ctx.createGain();
            g.gain.value = 0;
            src.connect(g).connect(this.engineDrive);
            src.start();
            return { src, g, f0 };
        });
    }

    /** Régime → vitesse de lecture et mélange des 3 boucles */
    setEngine(rpm, load) {
        const f = rpm / 30; // 4 temps, 4 cylindres : 2 explosions par tour
        const lf = Math.log(f);
        const anchors = ENGINE_LOOPS.map(Math.log);
        for (let i = 0; i < this.engineLoops.length; i++) {
            const L = this.engineLoops[i];
            // Poids triangulaire en échelle logarithmique, fondu à puissance constante
            let w;
            if (i > 0 && lf < anchors[i]) w = clamp((lf - anchors[i - 1]) / (anchors[i] - anchors[i - 1]), 0, 1);
            else if (i < anchors.length - 1 && lf > anchors[i]) w = clamp(1 - (lf - anchors[i]) / (anchors[i + 1] - anchors[i]), 0, 1);
            else w = 1;
            this.set(L.g.gain, Math.sin((w * Math.PI) / 2), 0.03);
            this.set(L.src.playbackRate, f / L.f0, 0.03);
        }
        this.set(this.engineDrive.gain, 0.7 + load * 1.1, 0.05);
        this.set(this.engineFilter.frequency, 500 + rpm * 0.25 + load * 2600, 0.05);
    }

    // =========================================================
    // Mise à jour continue (une fois par frame)
    // =========================================================

    update({ speed, throttle, brake, nitro, latVel, offroad, scrape, crash, draft = 0, intensity = 0, scene, race = false }) {
        if (!this.ready) return;
        this.samples.scene(scene, race);

        // Boîte de vitesses simulée → régime moteur
        let gear = 0;
        while (gear < GEARS.length - 2 && speed >= GEARS[gear + 1]) gear++;
        const lo = GEARS[gear], hi = GEARS[gear + 1];
        const k = clamp((speed - lo) / (hi - lo), 0, 1);
        let rpm = gear === 0 ? 1000 + k * 5600 : 3300 + k * 3900;
        if (speed < 3) rpm = 900 + throttle * 2600; // coups de gaz à l'arrêt
        if (nitro) rpm += 400;
        if (gear > this.gear && throttle > 0) this.shift();
        this.gear = gear;
        this.rpm += (rpm - this.rpm) * 0.35;
        const load = Math.max(throttle, nitro ? 1 : 0);
        const damping = crash ? 0.5 : 1;
        const recorded = this.samples.setEngine(this.rpm, (0.12 + load * 0.12) * damping);
        if (!recorded) this.setEngine(this.rpm, load);
        this.set(this.engineGain.gain, recorded ? 0 : (0.16 + load * 0.12) * damping, 0.06);

        // Turbo : sifflement qui monte avec le régime sous charge
        const spool = load * clamp((this.rpm - 2500) / 4000, 0, 1);
        this.set(this.whistle.frequency, 1800 + this.rpm * 0.55, 0.08);
        this.set(this.whistleGain.gain, spool * 0.018, 0.15);

        // Lever de pied à haut régime : soupape + pétarades
        if (this.prevThrottle > 0.6 && throttle < 0.15 && this.rpm > 4200 && speed > 50) this.liftOff();
        this.prevThrottle = throttle;

        const v = speed / 200;
        this.set(this.wind.gain.gain, clamp(v * v * 0.32, 0, 0.42));
        this.set(this.wind.filter.frequency, 500 + speed * 6);
        this.set(this.road.gain.gain, offroad ? 0 : clamp(speed / 220, 0, 1) * 0.22);
        this.set(this.rumble.gain.gain, offroad ? clamp(0.3 + speed / 220, 0, 0.8) : 0, 0.08);
        this.set(this.scrape.gain.gain, scrape ? clamp(speed / 150, 0.1, 0.35) : 0, 0.03);

        // Crissement : glisse latérale forte ou freinage appuyé
        const slip = clamp((Math.abs(latVel) - 8) / 8, 0, 1) * clamp(speed / 60, 0, 1);
        const lock = brake > 0.5 && speed > 40 ? 0.7 : 0;
        const sq = offroad ? 0 : Math.max(slip, lock);
        this.set(this.squeal.gain, this.samples.setSkid(sq * 0.35) ? 0 : sq * 0.09, 0.04);
        for (const o of this.squealOsc) this.set(o.detune, -200 + speed * 2, 0.1);

        // Nitro : grondement continu
        this.set(this.nitroRoar.gain.gain, nitro ? 0.28 : 0, nitro ? 0.05 : 0.25);
        if (nitro && !this.wasNitro) this.nitroStart();
        this.wasNitro = nitro;

        // Aspiration : souffle
        this.set(this.draftLoop.gain.gain, draft * 0.12, 0.2);

        // Musique : intensité 0..3
        this.intensity = intensity;
        this.set(this.musicFilter.frequency, [700, 2200, 5000, 12000][Math.round(clamp(intensity, 0, 3))], 0.6);
    }

    // =========================================================
    // Sons ponctuels
    // =========================================================

    tone(type, freq, start, dur, vol, freqEnd = null, dest = this.sfx, pan = 0) {
        const t0 = this.ctx.currentTime + start;
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(freq, t0);
        if (freqEnd) o.frequency.exponentialRampToValueAtTime(freqEnd, t0 + dur);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol, t0 + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        let out = o.connect(g);
        if (pan) {
            const p = this.ctx.createStereoPanner();
            p.pan.value = pan;
            out = out.connect(p);
        }
        out.connect(dest);
        o.start(t0);
        o.stop(t0 + dur + 0.05);
        return g;
    }

    burst(type, f0, f1, dur, vol, q = 1, pan = 0, start = 0, buffer = this.noise, attack = 0.25) {
        const t0 = this.ctx.currentTime + start;
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        const f = this.ctx.createBiquadFilter();
        f.type = type;
        f.Q.value = q;
        f.frequency.setValueAtTime(f0, t0);
        f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(vol, t0 + Math.max(0.003, dur * attack));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        let out = g;
        if (pan) {
            const p = this.ctx.createStereoPanner();
            p.pan.value = pan;
            g.connect(p);
            out = p;
        }
        out.connect(this.sfx);
        src.connect(f).connect(g);
        src.start(t0, Math.random());
        src.stop(t0 + dur + 0.05);
        return out;
    }

    /** Détonation d'échappement */
    pop(start = 0, vol = 0.35) {
        this.burst('lowpass', 2500, 300, 0.07, vol, 1, 0, start, this.noise, 0.05);
        this.tone('sine', 120, start, 0.08, vol * 0.8, 50);
    }

    liftOff() {
        // Soupape de décharge (« pschiit ») puis pétarades irrégulières
        this.burst('highpass', 3000, 1200, 0.45, 0.12, 0.8, 0, 0.02);
        const n = 3 + Math.floor(Math.random() * 5);
        let t = 0.08;
        for (let i = 0; i < n; i++) {
            t += 0.04 + Math.random() * 0.13;
            this.pop(t, 0.15 + Math.random() * 0.25);
        }
    }

    shift() {
        if (!this.ready) return;
        const g = this.engineGain.gain;
        const t = this.ctx.currentTime;
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(0.03, t + 0.06);
        this.burst('bandpass', 2600, 900, 0.18, 0.08, 1.5); // soupape
        this.tone('square', 70, 0, 0.05, 0.06, 40); // « clac » de la boîte
        if (Math.random() < 0.7) this.pop(0.05, 0.3);
    }

    nitroStart() {
        this.pop(0, 0.6);
        this.burst('lowpass', 300, 80, 0.8, 0.6, 0.7, 0, 0, this.brown, 0.05);
        this.burst('highpass', 800, 5000, 0.7, 0.35, 0.8);
        this.tone('sawtooth', 55, 0, 0.6, 0.18, 130);
    }

    /** Pièce : la note monte d'un demi-ton à chaque pièce enchaînée */
    coin() {
        if (!this.ready) return;
        const now = this.ctx.currentTime;
        this.coinCombo = now - this.lastCoin < 1.3 ? Math.min(this.coinCombo + 1, 14) : 0;
        this.lastCoin = now;
        if (this.samples.play('coin', 0.5, Math.pow(2, this.coinCombo / 12))) return;
        const f = 1046 * Math.pow(2, this.coinCombo / 12);
        this.tone('triangle', f, 0, 0.09, 0.14);
        this.tone('triangle', f * 1.5, 0.06, 0.3, 0.12, null, this.reverb);
        this.tone('sine', f * 1.5, 0.06, 0.3, 0.1);
        if (this.coinCombo >= 4) this.tone('sine', f * 2, 0.1, 0.25, 0.05); // scintillement en combo
    }

    gem() {
        if (!this.ready) return;
        this.samples.play('gem', 0.7);
        [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => {
            this.tone('triangle', f, i * 0.045, 0.35, 0.11);
            this.tone('sine', f * 2, i * 0.045, 0.4, 0.04, null, this.reverb);
        });
        this.burst('highpass', 2000, 9000, 0.6, 0.1, 0.7);
    }

    crash() {
        if (!this.ready) return;
        this.samples.play('crash', 1);
        this.samples.play('glass', 0.35);
        this.burst('lowpass', 3000, 120, 0.7, 1.0, 0.7, 0, 0, this.noise, 0.02); // impact
        this.tone('sine', 95, 0, 0.45, 0.7, 30); // choc sourd
        // Tôle froissée : plusieurs résonances métalliques
        for (let i = 0; i < 5; i++) this.burst('bandpass', 600 + Math.random() * 2500, 300 + Math.random() * 600, 0.25 + Math.random() * 0.3, 0.25, 6, (Math.random() - 0.5), Math.random() * 0.12);
        // Éclats de verre
        for (let i = 0; i < 9; i++) this.tone('sine', 3000 + Math.random() * 4000, 0.03 + Math.random() * 0.35, 0.08 + Math.random() * 0.12, 0.05, null, this.reverb, Math.random() - 0.5);
    }

    /** Dépassement d'une voiture (souffle spatialisé) */
    pass(pan, speed) {
        if (!this.ready) return;
        this.burst('bandpass', 350, 1300, 0.45, clamp(speed / 200, 0.1, 0.5), 1.2, pan);
    }

    /** Frôlé ! — souffle sec + petit « zing » dont la note monte avec la série */
    nearMiss(pan, combo) {
        if (!this.ready) return;
        this.burst('bandpass', 2500, 500, 0.35, 0.45, 2, pan, 0, this.noise, 0.1);
        const f = 784 * Math.pow(2, Math.min(combo, 10) / 12);
        this.tone('square', f, 0.05, 0.12, 0.05);
        this.tone('triangle', f * 2, 0.12, 0.3, 0.08, null, this.reverb);
    }

    /** Klaxon d'une voiture du trafic (deux tons, spatialisé) */
    horn(pan = 0, start = 0.05) {
        if (!this.ready) return;
        const dur = 0.35 + Math.random() * 0.35;
        const f = this.ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 1800;
        const p = this.ctx.createStereoPanner();
        p.pan.value = pan;
        f.connect(p).connect(this.sfx);
        const base = 330 + Math.random() * 80;
        for (const m of [1, 1.26]) this.tone('square', base * m, start, dur, 0.05, null, f);
    }

    /** Position gagnée / perdue */
    overtake(up) {
        if (!this.ready) return;
        if (up) {
            [784, 988, 1319].forEach((f, i) => this.tone('square', f, i * 0.07, 0.16, 0.07));
            this.tone('triangle', 1568, 0.21, 0.5, 0.1, null, this.reverb);
        } else {
            this.tone('sawtooth', 440, 0, 0.35, 0.06, 220);
        }
    }

    /** Bips du compte à rebours */
    beep(go) {
        if (!this.ready) return;
        this.tone('square', go ? 1046 : 523, 0, go ? 0.7 : 0.28, 0.13);
        this.tone('sine', go ? 2093 : 1046, 0, go ? 0.7 : 0.28, 0.05, null, this.reverb);
    }

    perfectStart() {
        if (!this.ready) return;
        this.nitroStart();
        [523, 784, 1046, 1568].forEach((f, i) => this.tone('triangle', f, 0.1 + i * 0.06, 0.4, 0.1));
    }

    /** Coup de sifflet (pénalité) */
    penalty() {
        if (!this.ready) return;
        for (let i = 0; i < 6; i++) this.tone('sine', i % 2 ? 2600 : 2900, i * 0.05, 0.06, 0.12);
        this.tone('sine', 2750, 0.32, 0.35, 0.12);
    }

    /** Foule qui acclame : bruit filtré en plusieurs bandes, modulé */
    crowd(dur = 3.5, vol = 0.35) {
        for (let i = 0; i < 6; i++) this.burst('bandpass', 700 + i * 350, 600 + i * 300, dur, vol / 3, 1.5, (i % 3 - 1) * 0.5, i * 0.05, this.noise, 0.2);
        for (let i = 0; i < 10; i++) this.tone('sine', 1500 + Math.random() * 1500, Math.random() * 2, 0.25, 0.02, 2500 + Math.random() * 1000); // sifflets
    }

    /** Arrivée : fanfare + foule (victoire) ou accord simple */
    finish(win) {
        if (!this.ready) return;
        const notes = win ? [523, 659, 784, 1046, 784, 1046, 1319] : [392, 494, 587];
        notes.forEach((f, i) => {
            this.tone('sawtooth', f, i * 0.13, 0.4, 0.07);
            this.tone('triangle', f, i * 0.13, 0.5, 0.1, null, this.reverb);
        });
        if (!this.samples.play('applause', win ? 1 : 0.5)) this.crowd(win ? 4 : 2.5, win ? 0.45 : 0.25);
    }

    /** Alerte : obstacle sur la route */
    warning() {
        if (!this.ready) return;
        for (let i = 0; i < 2; i++) this.tone('square', 880, i * 0.18, 0.11, 0.08);
    }

    /** Démarreur au lancement d'une partie */
    engineStart() {
        if (this.ctx) this.samples.play('start', 0.7);
    }

    biome() {
        if (!this.ready) return;
        [392, 494, 587].forEach((f, i) => this.tone('sine', f, i * 0.12, 1.4, 0.07, null, this.reverb));
    }

    // =========================================================
    // Musique générative
    // =========================================================

    buildMusic() {
        const ctx = this.ctx;
        this.music = this.gainNode(this.musicOn ? 0.5 : 0);
        this.musicFilter = ctx.createBiquadFilter();
        this.musicFilter.type = 'lowpass';
        this.musicFilter.frequency.value = 700;
        this.musicBus = ctx.createGain();
        this.musicBus.gain.value = 0.55;
        this.musicBus.connect(this.musicFilter).connect(this.music);
        this.drums = ctx.createGain(); // la batterie n'est pas filtrée (punch)
        this.drums.gain.value = 0.55;
        this.drums.connect(this.music);
        this.step16 = 0;
        this.nextNote = ctx.currentTime + 0.1;
        setInterval(() => this.schedule(), 25);
    }

    schedule() {
        // La musique générative ne sert que de secours si les fichiers manquent
        if (!this.ready || !this.musicOn || !this.samples?.musicFailed) {
            if (this.ctx) this.nextNote = this.ctx.currentTime + 0.05;
            return;
        }
        const spb = 60 / BPM / 4; // durée d'un 16e
        while (this.nextNote < this.ctx.currentTime + 0.12) {
            this.playStep(this.step16, this.nextNote, spb);
            this.nextNote += spb;
            this.step16 = (this.step16 + 1) % 256;
        }
    }

    note(type, freq, t, dur, vol, dest) {
        const o = this.ctx.createOscillator();
        o.type = type;
        o.frequency.value = freq;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g).connect(dest);
        o.start(t);
        o.stop(t + dur + 0.02);
    }

    playStep(i, t, spb) {
        const I = this.intensity;
        const beat = i % 16;
        const chord = CHORDS[Math.floor(i / 16) % 4];
        const root = chord[0];

        // Nappe (toujours) au début de chaque mesure
        if (beat === 0) for (const n of chord) this.note('triangle', midiHz(n + 12), t, spb * 16, 0.05, this.musicBus);

        if (I >= 1) {
            // Kick sur chaque temps
            if (beat % 4 === 0) {
                const o = this.ctx.createOscillator();
                const g = this.ctx.createGain();
                o.frequency.setValueAtTime(150, t);
                o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
                g.gain.setValueAtTime(0.9, t);
                g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
                o.connect(g).connect(this.drums);
                o.start(t);
                o.stop(t + 0.32);
            }
            // Charleston à contretemps
            if (beat % 4 === 2) this.hat(t, 0.25);
            // Basse en croches (octave sur les contretemps)
            if (beat % 2 === 0) this.note('sawtooth', midiHz(root - 12 + (beat % 4 === 2 ? 12 : 0)), t, spb * 1.7, 0.16, this.musicBus);
        }
        if (I >= 2) {
            if (beat === 4 || beat === 12) this.snare(t);
            if (beat % 2 === 1) this.hat(t, 0.12);
            // Arpège en doubles croches
            const arp = chord[[0, 1, 2, 1][beat % 4]] + 24 + (beat >= 8 ? 12 : 0);
            this.note('square', midiHz(arp), t, spb * 0.9, 0.035, this.musicBus);
        }
        if (I >= 3 && beat % 4 === 0) {
            // Montée « sprint » : mélodie aiguë
            this.note('sawtooth', midiHz(chord[(beat / 4) % 3] + 36), t, spb * 3.5, 0.03, this.musicBus);
        }
    }

    hat(t, vol) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noise;
        const f = this.ctx.createBiquadFilter();
        f.type = 'highpass';
        f.frequency.value = 7500;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        src.connect(f).connect(g).connect(this.drums);
        src.start(t, Math.random());
        src.stop(t + 0.06);
    }

    snare(t) {
        const src = this.ctx.createBufferSource();
        src.buffer = this.noise;
        const f = this.ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 1900;
        f.Q.value = 0.8;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.5, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        src.connect(f).connect(g).connect(this.drums);
        src.start(t, Math.random());
        src.stop(t + 0.2);
        this.note('triangle', 190, t, 0.08, 0.25, this.drums);
    }
}
