// =============================================================
// ENVIRONNEMENT — ciel (dôme en dégradé + soleil + étoiles), brouillard,
// lumières, carte d'environnement (reflets PBR), matériaux partagés des
// surfaces et transitions de biome.
// =============================================================
import * as THREE from 'three';
import { BIOMES } from './Biomes.js';

// ---------- Textures procédurales ----------

function canvasTexture(size, draw, repeat = 1) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    draw(c.getContext('2d'), size);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat, repeat);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
}

function noise(ctx, size, base, spread) {
    const img = ctx.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
        const v = Math.max(0, Math.min(255, base + (Math.random() - 0.5) * spread));
        img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
        img.data[i * 4 + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
}

function blotches(ctx, size, alpha, n) {
    for (let i = 0; i < n; i++) {
        ctx.fillStyle = `rgba(0,0,0,${Math.random() * alpha})`;
        ctx.beginPath();
        ctx.arc(Math.random() * size, Math.random() * size, 2 + Math.random() * size * 0.08, 0, Math.PI * 2);
        ctx.fill();
    }
}

const asphaltTex = () => canvasTexture(512, (ctx, s) => {
    noise(ctx, s, 215, 70);
    blotches(ctx, s, 0.08, 60);
    // Fissures et rapiéçages
    ctx.strokeStyle = 'rgba(0,0,0,0.25)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
        let x = Math.random() * s, y = Math.random() * s;
        ctx.beginPath();
        ctx.moveTo(x, y);
        for (let j = 0; j < 8; j++) { x += (Math.random() - 0.5) * 30; y += Math.random() * 25; ctx.lineTo(x, y); }
        ctx.stroke();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let i = 0; i < 3; i++) ctx.fillRect(Math.random() * s, Math.random() * s, 40 + Math.random() * 80, 30 + Math.random() * 60);
});

const groundTex = () => canvasTexture(256, (ctx, s) => { noise(ctx, s, 200, 90); blotches(ctx, s, 0.1, 50); });
const dirtTex = () => canvasTexture(256, (ctx, s) => { noise(ctx, s, 190, 110); blotches(ctx, s, 0.12, 40); });

// Dalles de trottoir (1 texture = 2×2 dalles)
const sidewalkTex = () => canvasTexture(256, (ctx, s) => {
    noise(ctx, s, 225, 40);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 3;
    for (const p of [0, s / 2]) {
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, s); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(s, p); ctx.stroke();
    }
    blotches(ctx, s, 0.06, 20);
});

// ---------- Dôme céleste ----------

const skyVertex = /* glsl */ `
varying vec3 vDir;
void main() {
    vDir = position;
    vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = p.xyww; // toujours au fond
}`;

const skyFragment = /* glsl */ `
uniform vec3 top;
uniform vec3 horizon;
uniform vec3 groundCol;
uniform vec3 sunColor;
uniform vec3 sunDir;
uniform float night;
uniform float groundBlend;
varying vec3 vDir;
void main() {
    vec3 d = normalize(vDir);
    float h = max(d.y, 0.0);
    vec3 col = mix(horizon, top, pow(h, 0.5));
    // Sous l'horizon : couleur du brouillard (ou du sol pour les reflets)
    if (d.y < 0.0) col = mix(horizon, groundCol, clamp(-d.y * 4.0, 0.0, 1.0) * groundBlend);
    float sd = max(dot(d, sunDir), 0.0);
    float day = 1.0 - night;
    col += sunColor * (pow(sd, 1500.0) * 30.0 * day + pow(sd, 10.0) * 0.35 * day + pow(sd, 3.0) * 0.08);
    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}`;

function skyMaterial(groundBlend) {
    return new THREE.ShaderMaterial({
        uniforms: {
            top: { value: new THREE.Color() },
            horizon: { value: new THREE.Color() },
            groundCol: { value: new THREE.Color() },
            sunColor: { value: new THREE.Color() },
            sunDir: { value: new THREE.Vector3(0, 1, 0) },
            night: { value: 0 },
            groundBlend: { value: groundBlend },
        },
        vertexShader: skyVertex,
        fragmentShader: skyFragment,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
    });
}

const SUN_AZIMUTH = 0.7; // soleil en avant-gauche : ombres visibles derrière les objets

export class Environment {
    constructor(scene, renderer) {
        this.scene = scene;
        this.renderer = renderer;

        const b = BIOMES[0];
        scene.background = null;
        scene.fog = new THREE.Fog(b.fog.clone(), b.fogNear, b.fogFar);

        // --- Ciel ---
        this.skyMat = skyMaterial(0);
        this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), this.skyMat);
        this.sky.renderOrder = -10;
        this.sky.frustumCulled = false;
        scene.add(this.sky);
        this.createStars();

        // Scène dédiée à la carte d'environnement (reflets sur la carrosserie)
        this.envMat = skyMaterial(1);
        this.envScene = new THREE.Scene();
        this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.envMat));
        this.pmrem = new THREE.PMREMGenerator(renderer);
        this.envRT = null;

        // --- Lumières (nombre constant : aucune recompilation de shader) ---
        this.ambient = new THREE.AmbientLight(0xffffff, b.ambientIntensity);
        this.hemi = new THREE.HemisphereLight(0xbfe3ff, 0x3e5e31, 0.35);
        this.sun = new THREE.DirectionalLight(b.sunColor, b.sunIntensity);
        this.sun.castShadow = true;
        this.sun.shadow.mapSize.set(2048, 2048);
        Object.assign(this.sun.shadow.camera, { near: 1, far: 260, left: -70, right: 70, top: 70, bottom: -70 });
        this.sun.shadow.bias = -0.0004;
        this.sun.shadow.normalBias = 0.05;
        this.sunDir = new THREE.Vector3();
        scene.add(this.ambient, this.hemi, this.sun, this.sun.target);

        // --- Matériaux de surface partagés par tous les tronçons ---
        const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o });
        const painted = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
        this.materials = {
            road: std({ color: b.road.clone(), map: asphaltTex(), roughness: 0.85 }),
            ground: std({ color: b.ground.clone(), map: groundTex(), roughness: 1 }),
            dirt: std({ color: b.dirt.clone(), map: dirtTex(), roughness: 1 }),
            sidewalk: std({ color: b.dirt.clone(), map: sidewalkTex() }),
            curb: std({ color: 0xbdbdbd }),
            paint: std({ color: 0xf2f2f2, roughness: 0.6, ...painted }),
            line: new THREE.MeshBasicMaterial({ color: b.lineColor, ...painted }),
            edge: new THREE.MeshBasicMaterial({ color: b.edgeColor, ...painted }),
        };
        this.materials.sidewalk.color = this.materials.dirt.color; // même teinte, partagée

        this.createClouds();

        this.from = this.snapshot(b);
        this.to = this.from;
        this.t = 1;
        this.darkness = 0;
        this.apply(this.from);
        this.refreshEnvMap();
    }

    createStars() {
        const n = 1500;
        const pos = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
            const u = Math.random() * Math.PI * 2;
            const v = Math.acos(Math.random() * 0.95); // hémisphère haut
            pos.set([Math.sin(v) * Math.cos(u) * 850, Math.cos(v) * 850, Math.sin(v) * Math.sin(u) * 850], i * 3);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        this.starMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false });
        this.stars = new THREE.Points(g, this.starMat);
        this.stars.renderOrder = -9;
        this.stars.frustumCulled = false;
        this.scene.add(this.stars);
    }

    createClouds() {
        this.clouds = [];
        const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, fog: false, roughness: 1 });
        const puffGeo = new THREE.IcosahedronGeometry(1, 2);
        for (let i = 0; i < 18; i++) {
            const cloud = new THREE.Group();
            for (let j = 0; j < 6; j++) {
                const puff = new THREE.Mesh(puffGeo, cloudMat);
                const s = 5 + Math.random() * 5;
                puff.scale.set(s * 1.3, s * 0.5, s);
                puff.position.set((Math.random() - 0.5) * 16, Math.random() * 2, (Math.random() - 0.5) * 8);
                cloud.add(puff);
            }
            cloud.userData.dx = (Math.random() - 0.5) * 500;
            cloud.userData.dz = Math.random() * 700 - 100;
            cloud.position.y = 90 + Math.random() * 50;
            this.scene.add(cloud);
            this.clouds.push(cloud);
        }
        this.cloudMat = cloudMat;
    }

    /** Valeurs numériques d'un biome, prêtes à interpoler */
    snapshot(b) {
        return {
            sky: b.sky.clone(), fog: b.fog.clone(), ground: b.ground.clone(), dirt: b.dirt.clone(), road: b.road.clone(),
            edge: new THREE.Color(b.edgeColor), line: new THREE.Color(b.lineColor), sun: new THREE.Color(b.sunColor),
            fogNear: b.fogNear, fogFar: b.fogFar, sunIntensity: b.sunIntensity,
            ambientIntensity: b.ambientIntensity, exposure: b.exposure, sunElev: b.sunElev,
        };
    }

    setBiome(biome) {
        this.from = this.current ? this.current : this.snapshot(biome);
        this.to = this.snapshot(biome);
        this.t = 0;
        this.envStage = 0;
    }

    /** Applique un biome immédiatement (nouvelle partie) */
    jumpTo(biome) {
        this.t = 1;
        this.apply(this.snapshot(biome));
        this.refreshEnvMap();
    }

    apply(v) {
        const m = this.materials;
        this.scene.fog.color.copy(v.fog);
        this.scene.fog.near = v.fogNear;
        this.scene.fog.far = v.fogFar;
        m.ground.color.copy(v.ground);
        m.dirt.color.copy(v.dirt);
        m.road.color.copy(v.road);
        m.edge.color.copy(v.edge);
        m.line.color.copy(v.line);

        // Soleil : direction réelle (élévation), la lumière garde un angle mini la nuit (lune)
        const el = THREE.MathUtils.degToRad(v.sunElev);
        this.sunDir.set(Math.cos(el) * Math.sin(SUN_AZIMUTH), Math.sin(el), Math.cos(el) * Math.cos(SUN_AZIMUTH));
        this.darkness = THREE.MathUtils.clamp(1 - (v.sunElev + 6) / 16, 0, 1) * 0.6 + THREE.MathUtils.clamp((1.0 - v.sunIntensity) / 0.8, 0, 1) * 0.4;

        for (const sm of [this.skyMat, this.envMat]) {
            const u = sm.uniforms;
            u.top.value.copy(v.sky);
            u.horizon.value.copy(v.fog);
            u.groundCol.value.copy(v.ground).multiplyScalar(0.5);
            u.sunColor.value.copy(v.sun);
            u.sunDir.value.copy(this.sunDir);
            u.night.value = this.darkness;
        }

        this.sun.color.copy(v.sun);
        this.sun.intensity = v.sunIntensity;
        this.ambient.intensity = v.ambientIntensity;
        this.hemi.color.copy(v.sky);
        this.hemi.groundColor.copy(v.ground);
        this.renderer.toneMappingExposure = v.exposure;
        this.starMat.opacity = Math.max(0, this.darkness - 0.4) * 1.6;
        this.cloudMat.color.setScalar(1 - this.darkness * 0.8);
        this.cloudMat.opacity = 0.9 * (1 - this.darkness * 0.6);
        this.current = v;
    }

    /** Recalcule la carte d'environnement (reflets) depuis le ciel courant */
    refreshEnvMap() {
        const old = this.envRT;
        this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 200);
        this.scene.environment = this.envRT.texture;
        this.scene.environmentIntensity = 0.6;
        old?.dispose();
    }

    update(dt, carPos, camPos) {
        if (this.t < 1) {
            this.t = Math.min(1, this.t + dt / 4); // fondu de 4 s
            const t = this.t * this.t * (3 - 2 * this.t);
            const a = this.from, b = this.to;
            const L = THREE.MathUtils.lerp;
            this.apply({
                sky: a.sky.clone().lerp(b.sky, t), fog: a.fog.clone().lerp(b.fog, t),
                ground: a.ground.clone().lerp(b.ground, t), dirt: a.dirt.clone().lerp(b.dirt, t),
                road: a.road.clone().lerp(b.road, t), edge: a.edge.clone().lerp(b.edge, t),
                line: a.line.clone().lerp(b.line, t), sun: a.sun.clone().lerp(b.sun, t),
                fogNear: L(a.fogNear, b.fogNear, t), fogFar: L(a.fogFar, b.fogFar, t),
                sunIntensity: L(a.sunIntensity, b.sunIntensity, t),
                ambientIntensity: L(a.ambientIntensity, b.ambientIntensity, t),
                exposure: L(a.exposure, b.exposure, t), sunElev: L(a.sunElev, b.sunElev, t),
            });
            // Reflets recalculés à mi-transition puis à la fin (coûteux : pas à chaque frame)
            if ((this.envStage === 0 && this.t >= 0.5) || (this.envStage === 1 && this.t >= 1)) {
                this.envStage++;
                this.refreshEnvMap();
            }
        }

        // Le ciel et les étoiles suivent la caméra
        this.sky.position.copy(camPos);
        this.stars.position.copy(camPos);

        // Le soleil (et sa caméra d'ombre) suit la voiture ; la nuit, lumière « lunaire » haute
        const d = this.sunDir.clone();
        if (d.y < 0.45) { d.y = 0.45; d.normalize(); }
        this.sun.position.copy(carPos).addScaledVector(d, 120);
        this.sun.target.position.copy(carPos);

        // Nuages : dérive lente + recyclage autour de la voiture
        for (const c of this.clouds) {
            c.userData.dx += 1.5 * dt;
            if (c.userData.dx > 250) c.userData.dx = -250;
            const rel = ((c.userData.dz - carPos.z + 100) % 800 + 800) % 800 - 100;
            c.userData.dz = carPos.z + rel;
            c.position.x = carPos.x + c.userData.dx;
            c.position.z = c.userData.dz;
        }
    }
}
