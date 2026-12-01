// =============================================================
// JEU — assemble rendu, monde, véhicule, gameplay et interface.
// États : menu → balade libre (infinie) ou course (5 rivaux, 3 km).
// Mécaniques de récompense : frôler le trafic (combo → nitro),
// aspiration derrière un véhicule, départ parfait, dépassements.
// Boucle : entrées une fois par frame, simulation en sous-pas de
// 1/120 s max (identique à 60, 120 ou 144 Hz), puis rendu (+ bloom).
// =============================================================
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Input, webcamState, updateInput, onAutoGasChange, toggleAutoGas } from './core/Input.js';
import { Obstacles } from './gameplay/Obstacles.js';
import { damp, lerp } from './core/math.js';
import { Environment } from './world/Environment.js';
import { World } from './world/Chunks.js';
import { BIOMES, getBiomeForDistance } from './world/Biomes.js';
import { point, height, heading, slopeY } from './world/Track.js';
import { PlayerCar } from './vehicle/CarModel.js';
import { VehiclePhysics, TURBO_PICKUP_VALUE } from './vehicle/VehiclePhysics.js';
import { CameraRig } from './vehicle/CameraRig.js';
import { Traffic } from './gameplay/Traffic.js';
import { Pickups } from './gameplay/Pickups.js';
import { City } from './gameplay/City.js';
import { Race, FINISH_S, RACE_METERS, formatTime } from './gameplay/Race.js';
import { HUD } from './ui/HUD.js';
import { GameAudio } from './fx/Audio.js';

const MAX_SUBSTEP = 1 / 120;
const NEAR_MISS_LAT = 6.4; // écart latéral max (centre à centre) pour un « frôlé »
const COMBO_WINDOW = 3.5; // s pour enchaîner les frôlés
const NEUTRAL = { steer: 0, throttle: 0, brake: 0, nitro: false };
const $ = (id) => document.getElementById(id);

export class Game {
    constructor(container) {
        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
        this.renderer.setSize(innerWidth, innerHeight);
        this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        container.appendChild(this.renderer.domElement);

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.5, 1500);

        // Post-traitement : halo lumineux sur les parties HDR (feux, néons, lave, soleil)
        this.composer = new EffectComposer(this.renderer);
        this.composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth / 2, innerHeight / 2), 0.4, 0.3, 1.15);
        this.composer.addPass(this.bloomPass);
        this.composer.addPass(new OutputPass());
        this.bloom = localStorage.getItem('vcg-bloom') !== '0';

        this.env = new Environment(this.scene, this.renderer);
        this.world = new World(this.scene, this.env.materials);
        this.car = new PlayerCar(this.scene);
        this.rig = new CameraRig(this.camera);
        this.traffic = new Traffic(this.scene);
        this.pickups = new Pickups(this.scene);
        this.city = new City(this.scene);
        this.obstacles = new Obstacles(this.scene);
        // Vu par l'IA : feux et piétons de la ville + obstacles qui traversent
        this.road = { stopDistance: (s, lat) => Math.min(this.city.stopDistance(s, lat), this.obstacles.stopDistance(s, lat)) };
        this.race = new Race(this.scene);
        this.hud = new HUD();
        this.audio = new GameAudio();

        this.time = 0;
        this.roll = 0;
        this.pitch = 0;
        this.mode = 'menu';
        this.reset();
        this.prepareStart();
        this.bindUI();
        this.showMenu();

        addEventListener('resize', () => this.onResize());
        this.last = performance.now();
        this.renderer.setAnimationLoop((now) => this.frame(now));
    }

    // ---------- États ----------

    reset() {
        this.phys = new VehiclePhysics();
        this.traffic.reset();
        this.traffic.density = 1;
        this.pickups.reset();
        this.city.reset();
        this.obstacles.reset();
        this.race.stop();
        this.world.reset();
        this.coins = 0;
        this.combo = 0;
        this.lastNearMiss = -99;
        this.biome = BIOMES[0];
        this.env.jumpTo(this.biome);
    }

    prepareStart() {
        this.world.update(this.phys.s, Infinity); // tout l'horizon avant la première image
        this.placeCar();
        this.rig.snap(this.phys);
    }

    startFree() {
        this.reset();
        this.mode = 'free';
        this.prepareStart();
        this.hideOverlays();
        this.hud.setRaceVisible(false);
        this.hud.showBiome(this.biome);
        this.hud.toast('🔥 Nitro : Espace ou poussez les poings vers la caméra', 'info');
    }

    startRace() {
        this.reset();
        this.mode = 'race';
        this.traffic.density = 0.8;
        this.race.start(this.phys);
        this.prepareStart();
        this.hideOverlays();
        this.hud.setRaceVisible(true);
        this.hud.showCountdown('3');
        this.audio.beep(false);
    }

    showMenu() {
        this.mode = 'menu';
        $('menu').classList.remove('hidden');
        $('results').classList.add('hidden');
        this.hud.setRaceVisible(false);
        this.hud.showCountdown(null);
        const best = this.race.best;
        $('best-time').textContent = best ? `🏆 Record de la course : ${formatTime(best)}` : '';
    }

    hideOverlays() {
        $('menu').classList.add('hidden');
        $('results').classList.add('hidden');
    }

    bindUI() {
        const box = $('autogas');
        box.checked = Input.autoGas;
        box.addEventListener('change', () => { toggleAutoGas(); box.blur(); });
        onAutoGasChange((on) => {
            box.checked = on;
            this.hud.toast(on ? 'Accélérateur automatique activé (T)' : 'Accélérateur automatique désactivé (T)', 'info');
        });
        $('btn-race').addEventListener('click', () => { this.audio.unlock(); this.audio.engineStart(); this.startRace(); });
        $('btn-free').addEventListener('click', () => { this.audio.unlock(); this.audio.engineStart(); this.startFree(); });
        $('res-retry').addEventListener('click', () => { this.audio.unlock(); this.startRace(); });
        $('res-menu').addEventListener('click', () => this.showMenu());
        addEventListener('keydown', (e) => {
            if (e.code === 'Escape' && this.mode !== 'menu') this.showMenu();
            if (e.code === 'KeyG') {
                this.bloom = !this.bloom;
                localStorage.setItem('vcg-bloom', this.bloom ? '1' : '0');
                this.hud.toast(this.bloom ? '✨ Effets lumineux activés' : 'Effets lumineux désactivés', 'info');
            }
        });
    }

    /** Le joueur peut-il conduire ? */
    get canDrive() {
        if (this.mode === 'free') return true;
        if (this.mode === 'race') return this.race.state === 'racing';
        return false;
    }

    // ---------- Boucle ----------

    frame(now) {
        const dt = Math.min((now - this.last) / 1000, 0.1);
        this.last = now;

        updateInput(dt);
        const input = this.canDrive ? Input : NEUTRAL;
        const n = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
        for (let i = 0; i < n; i++) this.step(dt / n, input);

        this.world.update(this.phys.s);
        this.placeCar(dt, input);
        this.rig.update(dt, this.phys);
        this.env.update(dt, this.car.group.position, this.camera.position);
        this.hud.update(this.phys, input, webcamState, this.coins);
        if (this.race.running) {
            const left = Math.max(0, (FINISH_S - this.phys.s) * (RACE_METERS / FINISH_S));
            this.hud.updateRace(this.race.position(this.phys), this.race.time + this.race.penalty, left);
            this.hud.updateProgress(this.race.progress(this.phys));
        }
        this.hud.setDraft(this.phys.draft > 0.3);

        const p = this.phys;
        // Intensité de la musique : menu calme → conduite → vitesse/course → nitro/sprint
        let intensity = 0;
        if (this.mode !== 'menu') {
            intensity = p.speed > 110 || (this.mode === 'race' && this.race.state === 'racing') ? 2 : 1;
            if (p.turboActive || this.race.sprint) intensity = 3;
        }
        this.audio.update({
            // Coups de gaz possibles pendant le compte à rebours
            speed: p.speed, throttle: this.mode === 'menu' ? 0 : Input.throttle, brake: input.brake, nitro: p.turboActive,
            latVel: p.latVel, offroad: p.offroad, scrape: p.scrape, crash: p.crash > 0, draft: p.draft, intensity,
            scene: this.biome.name, race: this.mode === 'race',
        });

        if (this.bloom) this.composer.render();
        else this.renderer.render(this.scene, this.camera);
    }

    step(dt, input) {
        const p = this.phys;
        this.time += dt;
        p.update(dt, input, this.biome.grip);

        // Ville : feux, piétons, circulation transversale
        const cityEv = this.city.update(dt, p);
        if (cityEv.redLight) this.penalize('🚦 FEU ROUGE GRILLÉ !', 10, 3);
        if (cityEv.pedestrian) this.penalize('🚶 ATTENTION AU PIÉTON !', 20, 5);
        if (cityEv.hit) { p.hit(cityEv.hit); this.audio.crash(); }

        // Course
        if (this.race.running) {
            const ev = this.race.update(dt, p, this.road, this.traffic, this.mode === 'race' ? Input.manualThrottle : 0);
            if (ev.beep) { this.hud.showCountdown(String(ev.beep)); this.audio.beep(false); }
            if (ev.go) { this.hud.showCountdown('GO !'); this.audio.beep(true); setTimeout(() => this.hud.showCountdown(null), 900); }
            if (ev.start === 'perfect') {
                p.boost = 2.5;
                p.speed = Math.max(p.speed, 70);
                this.hud.toast('🚀 DÉPART PARFAIT !', 'gold');
                this.audio.perfectStart();
            } else if (ev.start === 'early') {
                p.crash = 0.7; // patinage
                this.hud.toast('😬 Trop tôt : patinage !', 'penalty');
            }
            if (ev.overtake) {
                const up = ev.overtake.to < ev.overtake.from;
                if (up) {
                    p.addTurbo(1);
                    this.hud.toast(`⬆ ${ev.overtake.to}${ev.overtake.to === 1 ? 'er' : 'e'} !  +1 s nitro`, 'good');
                }
                this.audio.overtake(up);
            }
            if (ev.sprint) this.hud.toast('🏁 DERNIERS 500 M !', 'gold');
            if (ev.bump) this.audio.crash();
            if (ev.finished) this.finishRace(ev.finished);
        }

        const agents = [{ active: true, s: p.s, lat: p.lat, speed: p.speed, len: 8.2 }, ...this.race.rivals];
        const { hit, passes } = this.traffic.update(dt, p, p.meters, this.road, agents);
        if (hit) { p.hit(hit); this.audio.crash(); this.combo = 0; }
        // Dépassement : +lat = gauche de l'écran → panoramique à gauche
        for (const ps of passes) {
            const pan = -ps.side * 0.8;
            if (ps.dlat < NEAR_MISS_LAT && p.speed > 80 && p.crash <= 0) this.nearMiss(pan);
            else this.audio.pass(pan, p.speed);
        }
        this.updateDraft(dt);

        if (this.mode !== 'menu' && this.canDrive) {
            const ob = this.obstacles.update(dt, p, this.biome.name);
            if (ob.warn) {
                this.hud.toast(`⚠️ ${ob.warn.emoji} ${ob.warn.name} sur la route !`, 'penalty');
                this.audio.warning();
            }
            if (ob.hit) { p.hit(ob.hit); this.audio.crash(); this.combo = 0; }
        }

        const got = this.pickups.update(dt, p);
        if (got.coins) {
            this.coins += got.coins;
            this.hud.popup('coin-pickup', `🪙 +${got.coins}`);
            this.hud.bumpCoins();
            this.audio.coin();
        }
        if (got.gems) {
            p.addTurbo(TURBO_PICKUP_VALUE * got.gems);
            this.hud.popup('turbo-pickup', `⚡ +${TURBO_PICKUP_VALUE}s`);
            this.audio.gem();
        }

        const b = getBiomeForDistance(Math.max(0, p.meters));
        if (b !== this.biome) {
            this.biome = b;
            this.env.setBiome(b);
            this.hud.showBiome(b);
            this.audio.biome();
        }
    }

    /** Frôlé ! — récompense croissante avec le combo */
    nearMiss(pan) {
        this.combo = this.time - this.lastNearMiss < COMBO_WINDOW ? this.combo + 1 : 1;
        this.lastNearMiss = this.time;
        const bonus = Math.min(0.5 + this.combo * 0.5, 3);
        this.phys.addTurbo(bonus);
        this.coins += this.combo;
        this.hud.popup('nearmiss-pickup', `${this.combo > 1 ? `FRÔLÉ ×${this.combo}` : 'FRÔLÉ'} ! +${bonus} s 🔥`);
        this.hud.bumpCoins();
        this.audio.nearMiss(pan, this.combo);
        if (Math.random() < 0.45) this.audio.horn(pan * 0.7, 0.1); // le conducteur n'apprécie pas
    }

    /** Aspiration : derrière un véhicule proche, sur la même voie */
    updateDraft(dt) {
        const p = this.phys;
        let best = Infinity;
        if (p.speed > 80 && p.crash <= 0) {
            for (const o of [...this.traffic.cars, ...this.race.rivals]) {
                if (!o.active || Math.abs(o.lat - p.lat) > 3) continue;
                const d = o.s - p.s;
                if (d > 7 && d < 42 && d < best) best = d;
            }
        }
        const target = best < Infinity ? 1 - ((best - 7) / 35) * 0.5 : 0;
        p.draft += (target - p.draft) * damp(target > p.draft ? 3 : 6, dt);
        if (p.draft > 0.3) p.addTurbo(p.draft * 0.5 * dt);
    }

    penalize(text, coins, seconds) {
        if (this.mode === 'race') {
            this.race.addPenalty(seconds);
            this.hud.toast(`${text} +${seconds} s`, 'penalty');
        } else {
            this.coins = Math.max(0, this.coins - coins);
            this.hud.toast(`${text} −${coins} 🪙`, 'penalty');
        }
        this.audio.penalty();
    }

    finishRace(r) {
        this.audio.finish(r.position === 1);
        $('res-title').textContent = r.position === 1 ? '🏆 VICTOIRE !' : `${r.position}e PLACE`;
        $('res-detail').innerHTML =
            `Temps : <b>${formatTime(r.time)}</b>` +
            (r.penalty ? `<br>Pénalités : <b>+${r.penalty} s</b>` : '') +
            `<br>Total : <b>${formatTime(r.total)}</b>` +
            (r.record ? '<br>⭐ Nouveau record !' : this.race.best ? `<br>Record : ${formatTime(this.race.best)}` : '');
        $('res-standings').innerHTML = r.standings.map((x) =>
            `<li class="${x.player ? 'me' : ''}"><span class="swatch" style="background:${x.color}"></span>` +
            `<span class="name">${x.name}</span><span class="time">${formatTime(x.time)}</span></li>`).join('');
        setTimeout(() => $('results').classList.remove('hidden'), 1200);
    }

    /** Pose la voiture sur la route + inclinaisons visuelles */
    placeCar(dt = 0, input = NEUTRAL) {
        const p = this.phys;
        const g = this.car.group;
        const v = p.speedUnits;
        point(p.s, p.lat, g.position, height(p.s));
        // Cap = direction de la route + angle de glisse latérale
        const slip = Math.atan2(p.latVel, Math.max(v, 25)) * 0.8;
        g.rotation.y = heading(p.s) + Math.max(-0.35, Math.min(0.35, slip));
        g.rotation.x = -Math.atan(slopeY(p.s));

        const k = damp(8, dt);
        const shake = p.offroad ? (Math.random() - 0.5) * 0.03 * Math.min(p.speed / 60, 1) : 0;
        this.roll = lerp(this.roll, input.steer * 0.05 * Math.min(p.speed / 80, 1) + shake, k);
        const squat = input.brake > 0 && p.speed > 5 ? 0.03 : input.throttle > 0 && p.speed < 120 ? -0.015 : 0;
        this.pitch = lerp(this.pitch, squat, k);

        this.car.animate(dt, {
            speedUnits: v,
            steer: input.steer,
            braking: input.brake > 0 || (this.mode !== 'free' && !this.canDrive),
            nitro: p.turboActive,
            roll: this.roll,
            pitch: this.pitch,
            darkness: this.env.darkness,
            time: this.time,
        });
    }

    onResize() {
        this.camera.aspect = innerWidth / innerHeight;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(innerWidth, innerHeight);
        this.composer.setSize(innerWidth, innerHeight);
        this.bloomPass.resolution.set(innerWidth / 2, innerHeight / 2);
    }
}
