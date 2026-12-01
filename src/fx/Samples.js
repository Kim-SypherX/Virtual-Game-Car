// =============================================================
// ENREGISTREMENTS (public/audio, voir CREDITS.md)
// Une musique et une ambiance par décor, musique de course, boucles
// moteur et bruitages. Chargés à la demande ; tant qu'un fichier
// manque, Audio.js garde son équivalent synthétisé.
// =============================================================
import { clamp } from '../core/math.js';

const BASE = `${import.meta.env.BASE_URL}audio/`;

// Décor (nom dans Biomes.js) → [musique, ambiance]
const SCENES = {
    'CAMPAGNE': ['campagne', 'oiseaux'],
    'CENTRE-VILLE': ['ville', 'circulation'],
    'DÉSERT': ['desert', 'vent'],
    'CHAMPS DE LAVANDE': ['lavande', 'oiseaux'],
    'FORÊT D’AUTOMNE': ['automne', 'vent'],
    'JARDINS EN FLEURS': ['fleurs', 'oiseaux'],
    'SAVANE AFRICAINE': ['savane', 'oiseaux'],
    'FORÊT NORDIQUE': ['foret', 'oiseaux'],
    'ROUTE ENNEIGÉE': ['neige', 'vent'],
    'NUIT URBAINE': ['nuit', 'circulation'],
    'VOLCAN': ['volcan', 'vent'],
    'CANYON': ['canyon', 'vent'],
    'CÔTE TROPICALE': ['tropicale', 'oiseaux'],
};
const SFX = ['skid', 'crash', 'glass', 'start', 'coin', 'gem', 'applause'];
const ENGINES = 6;
const MUSIC_KEPT = 3; // morceaux décodés gardés en mémoire (≈ 50 Mo chacun au pire)

export class Samples {
    /** music / sfx : nœuds de sortie (volumes de coupure gérés par Audio.js) */
    constructor(ctx, music, sfx) {
        this.ctx = ctx;
        this.sfxOut = sfx;
        this.buffers = {};
        this.tracks = new Map(); // morceaux décodés (les plus récents à la fin)
        this.musicOut = this.gain(0.8, music);
        this.ambOut = this.gain(0.5, sfx);
        this.engineOut = this.gain(0, sfx);
        this.playing = { music: null, amb: null };
        this.musicFailed = false;
        this.engine = null;
        this.skid = null;
        for (const n of SFX) this.load(`sfx/${n}.ogg`).then((b) => (this.buffers[n] = b)).catch(() => {});
        Promise.all(Array.from({ length: ENGINES }, (_, i) => this.load(`sfx/engine${i}.wav`)))
            .then((list) => this.startEngine(list))
            .catch(() => {});
    }

    gain(v, dest) {
        const g = this.ctx.createGain();
        g.gain.value = v;
        g.connect(dest);
        return g;
    }

    async load(path) {
        const res = await fetch(BASE + path);
        if (!res.ok) throw new Error(`${path} : ${res.status}`);
        return this.ctx.decodeAudioData(await res.arrayBuffer());
    }

    loop(buffer, dest) {
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.loop = true;
        src.connect(dest);
        src.start();
        return src;
    }

    track(path) {
        let p = this.tracks.get(path);
        if (p) this.tracks.delete(path);
        else p = this.load(path);
        this.tracks.set(path, p);
        const music = [...this.tracks.keys()].filter((k) => k.startsWith('music/'));
        if (music.length > MUSIC_KEPT) this.tracks.delete(music[0]);
        return p;
    }

    /** Fondu enchaîné vers un nouveau morceau (slot : 'music' ou 'amb') */
    crossfade(slot, path, dest) {
        const cur = this.playing[slot];
        if (cur?.path === path) return;
        if (cur) this.fadeOut(cur);
        const next = (this.playing[slot] = { path, src: null, g: null });
        this.track(path).then((buffer) => {
            if (this.playing[slot] !== next) return; // décor déjà changé
            next.g = this.gain(0, dest);
            next.src = this.loop(buffer, next.g);
            next.g.gain.setTargetAtTime(1, this.ctx.currentTime, 0.8);
            if (slot === 'music') this.musicFailed = false;
        }).catch((err) => {
            console.warn('Son indisponible', err);
            this.tracks.delete(path);
            if (slot === 'music') this.musicFailed = true;
        });
    }

    fadeOut(t) {
        if (!t.src) return;
        const now = this.ctx.currentTime;
        t.g.gain.setTargetAtTime(0, now, 0.6);
        t.src.stop(now + 3);
    }

    scene(name, race) {
        const [music, amb] = SCENES[name] || SCENES.CAMPAGNE;
        this.crossfade('music', `music/${race ? 'course' : music}.ogg`, this.musicOut);
        this.crossfade('amb', `ambiance/${amb}.ogg`, this.ambOut);
    }

    startEngine(buffers) {
        this.engine = buffers.map((b) => {
            const g = this.gain(0, this.engineOut);
            return { g, src: this.loop(b, g) };
        });
    }

    /** Fond entre les deux boucles voisines du régime ; renvoie false si pas prêt */
    setEngine(rpm, volume) {
        if (!this.engine) return false;
        const t = this.ctx.currentTime;
        const pos = clamp((rpm - 900) / 6400, 0, 1) * (ENGINES - 1);
        this.engine.forEach((e, i) => {
            const w = clamp(1 - Math.abs(pos - i), 0, 1);
            e.g.gain.setTargetAtTime(Math.sin((w * Math.PI) / 2), t, 0.03);
            e.src.playbackRate.setTargetAtTime(0.85 + pos * 0.14 + (pos - i) * 0.1, t, 0.03);
        });
        this.engineOut.gain.setTargetAtTime(volume, t, 0.06);
        return true;
    }

    /** Crissement en boucle ; renvoie false si pas prêt */
    setSkid(volume) {
        if (!this.buffers.skid) return false;
        if (!this.skid) {
            const g = this.gain(0, this.sfxOut);
            this.skid = { g, src: this.loop(this.buffers.skid, g) };
        }
        this.skid.g.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.04);
        return true;
    }

    /** Joue un bruitage ; renvoie false si pas prêt */
    play(name, volume = 1, rate = 1) {
        const buffer = this.buffers[name];
        if (!buffer) return false;
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.playbackRate.value = rate;
        src.connect(this.gain(volume, this.sfxOut));
        src.start();
        return true;
    }
}
