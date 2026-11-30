import * as THREE from 'three';
import { GameInputs } from './vision.js';
import { BIOMES, BIOME_CYCLE, getBiomeForDistance, createBiomeDecoration } from './biomes.js';

let scene, camera, renderer;
let car, roadLines, roadEdgeLines;
let speed = 0;
const BASE_MAX_SPEED = 75;  // Départ tranquille et contrôlable (km/h)
const TOP_MAX_SPEED = 200;  // Vitesse max atteinte progressivement avec la distance
const WORLD_SPEED_SCALE = 0.34; // Conversion km/h -> unités 3D / seconde
let currentZ = 0;
let speedUI, distanceUI, biomeUI, coinUI, turboBarUI, turboPercentUI;
let distance = 0;
let coinCount = 0;

// --- PIÈCES ---
let coins = [];
let lastCoinSpawnTime = 0;
const COIN_SPAWN_RATE = 1200;

// --- TURBO ---
let turboGauge = 0; // en SECONDES
const TURBO_MAX = 450; // max 7m30 (5 gemmes)
const TURBO_DRAIN_RATE = 1; // 1 seconde par seconde réelle
const TURBO_PICKUP_VALUE = 90; // 1m30 par gemme
let turboPickups = [];
let lastTurboSpawnTime = 0;
const TURBO_SPAWN_RATE = 3500;
let isTurboActive = false;

// --- OBSTACLES ---
let obstacles = [];
let lastObstacleSpawnTime = 0;
let crashCooldown = 0;

// --- ENVIRONNEMENT ---
let clouds = [];
let decorations = []; // objets du biome actuel
let groundMesh, dirtMeshL, dirtMeshR, roadMesh;
let roadEdgeMaterials = [];
let roadLineMaterials = [];
let sunLight, ambientLight, hemiLight;

// --- BIOME ---
let currentBiome = null;
let transitionProgress = 1; // 1 = pas de transition
let transitionFrom = null;
let transitionTo = null;
const TRANSITION_SPEED = 0.008; // Vitesse de la transition (plus c'est petit plus c'est doux)
let biomeNotifTimeout = null;

export function initGame() {
    speedUI = document.getElementById("speed");
    distanceUI = document.getElementById("distance");
    biomeUI = document.getElementById("biome-name");
    coinUI = document.getElementById("coin-count");
    turboBarUI = document.getElementById("turbo-bar");
    turboPercentUI = document.getElementById("turbo-percent");

    // 1. Scène
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87CEEB);
    scene.fog = new THREE.Fog(0x87CEEB, 50, 250);

    // 2. Caméra
    camera = new THREE.PerspectiveCamera(65, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 6, -14);
    camera.lookAt(0, 1, 20);

    // 3. Renderer
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    document.getElementById("game-container").appendChild(renderer.domElement);

    // 4. Lumières
    ambientLight = new THREE.AmbientLight(0xffffff, 0.5);
    scene.add(ambientLight);

    hemiLight = new THREE.HemisphereLight(0x87CEEB, 0x3E8E41, 0.4);
    scene.add(hemiLight);

    sunLight = new THREE.DirectionalLight(0xfffdd0, 1.2);
    sunLight.position.set(50, 80, 30);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 0.5;
    sunLight.shadow.camera.far = 200;
    sunLight.shadow.camera.left = -50;
    sunLight.shadow.camera.right = 50;
    sunLight.shadow.camera.top = 50;
    sunLight.shadow.camera.bottom = -50;
    scene.add(sunLight);

    // 5. Environnement
    createGround();
    createRoad();
    createClouds();

    // 6. Premier biome
    currentBiome = BIOMES[0];
    decorations = createBiomeDecoration(currentBiome.name, scene);
    showBiomeNotification(currentBiome);

    // 7. La Voiture
    createCar();

    window.addEventListener('resize', onWindowResize, false);
    animate();
}

// --- SOL ---
function createGround() {
    const grassGeo = new THREE.PlaneGeometry(600, 600);
    const grassMat = new THREE.MeshLambertMaterial({ color: 0x4CAF50 });
    groundMesh = new THREE.Mesh(grassGeo, grassMat);
    groundMesh.rotation.x = -Math.PI / 2;
    groundMesh.position.y = -1.05;
    groundMesh.receiveShadow = true;
    scene.add(groundMesh);

    const dirtGeo = new THREE.PlaneGeometry(8, 600);
    const dirtMat = new THREE.MeshLambertMaterial({ color: 0x8B7355 });
    dirtMeshL = new THREE.Mesh(dirtGeo, dirtMat);
    dirtMeshL.rotation.x = -Math.PI / 2;
    dirtMeshL.position.set(-19, -1.03, 0);
    scene.add(dirtMeshL);

    dirtMeshR = new THREE.Mesh(dirtGeo.clone(), dirtMat.clone());
    dirtMeshR.rotation.x = -Math.PI / 2;
    dirtMeshR.position.set(19, -1.03, 0);
    scene.add(dirtMeshR);
}

// --- ROUTE ---
function createRoad() {
    const roadGeo = new THREE.PlaneGeometry(30, 600);
    const roadMat = new THREE.MeshLambertMaterial({ color: 0x333333 });
    roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.rotation.x = -Math.PI / 2;
    roadMesh.position.y = -1.0;
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    roadLines = new THREE.Group();
    roadLineMaterials = [];
    for (let i = -20; i < 50; i++) {
        const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
        const line = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 3), lineMat);
        line.rotation.x = -Math.PI / 2;
        line.position.y = -0.98;
        line.position.z = i * 8;
        roadLines.add(line);
        roadLineMaterials.push(lineMat);
    }
    scene.add(roadLines);

    roadEdgeLines = new THREE.Group();
    roadEdgeMaterials = [];
    for (let i = -20; i < 50; i++) {
        const edgeMat = new THREE.MeshBasicMaterial({ color: 0xFFCC00 });
        const edgeL = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 8), edgeMat);
        edgeL.rotation.x = -Math.PI / 2;
        edgeL.position.set(-14.5, -0.98, i * 8);
        roadEdgeLines.add(edgeL);
        roadEdgeMaterials.push(edgeMat);

        const edgeMat2 = new THREE.MeshBasicMaterial({ color: 0xFFCC00 });
        const edgeR = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 8), edgeMat2);
        edgeR.rotation.x = -Math.PI / 2;
        edgeR.position.set(14.5, -0.98, i * 8);
        roadEdgeLines.add(edgeR);
        roadEdgeMaterials.push(edgeMat2);
    }
    scene.add(roadEdgeLines);
}

// --- NUAGES ---
function createClouds() {
    for (let i = 0; i < 15; i++) {
        const cloud = new THREE.Group();
        const cloudMat = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
        for (let j = 0; j < 5; j++) {
            const puff = new THREE.Mesh(new THREE.SphereGeometry(3 + Math.random() * 3, 7, 7), cloudMat);
            puff.position.set((Math.random() - 0.5) * 8, Math.random() * 2, (Math.random() - 0.5) * 4);
            puff.scale.y = 0.6;
            cloud.add(puff);
        }
        cloud.position.set((Math.random() - 0.5) * 200, 30 + Math.random() * 20, (Math.random() - 0.5) * 300);
        scene.add(cloud);
        clouds.push(cloud);
    }
}

// --- VOITURE DU JOUEUR ---
function createCar() {
    car = new THREE.Group();

    const chassisMat = new THREE.MeshPhongMaterial({ color: 0xcc0000, shininess: 120 });
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(4, 0.6, 8), chassisMat);
    chassis.position.y = 0.3; chassis.castShadow = true;
    car.add(chassis);

    const bodyMat = new THREE.MeshPhongMaterial({ color: 0xdd1111, shininess: 150 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.8, 6), bodyMat);
    body.position.set(0, 0.9, -0.5); body.castShadow = true;
    car.add(body);

    const roofMat = new THREE.MeshPhongMaterial({ color: 0x111133, shininess: 300, transparent: true, opacity: 0.7 });
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.7, 3), roofMat);
    roof.position.set(0, 1.6, -0.8);
    car.add(roof);

    const wsMat = new THREE.MeshPhongMaterial({ color: 0x88bbff, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    const ws = new THREE.Mesh(new THREE.PlaneGeometry(3, 1), wsMat);
    ws.position.set(0, 1.5, 0.8); ws.rotation.x = -0.4;
    car.add(ws);

    // Feux
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.2), tailMat);
    tl.position.set(-1.5, 0.7, -4); car.add(tl);
    const tr = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.4, 0.2), tailMat);
    tr.position.set(1.5, 0.7, -4); car.add(tr);
    const headMat = new THREE.MeshBasicMaterial({ color: 0xffffcc });
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.2), headMat);
    hl.position.set(-1.4, 0.6, 4); car.add(hl);
    const hr = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.3, 0.2), headMat);
    hr.position.set(1.4, 0.6, 4); car.add(hr);

    // Roues
    const wheelGeo = new THREE.CylinderGeometry(0.5, 0.5, 0.4, 12);
    const wheelMat = new THREE.MeshPhongMaterial({ color: 0x222222, shininess: 30 });
    const hubGeo = new THREE.CylinderGeometry(0.25, 0.25, 0.42, 8);
    const hubMat = new THREE.MeshPhongMaterial({ color: 0xaaaaaa, shininess: 200 });
    [{ x: -2, z: 2.5 }, { x: 2, z: 2.5 }, { x: -2, z: -2.5 }, { x: 2, z: -2.5 }].forEach(pos => {
        const w = new THREE.Mesh(wheelGeo, wheelMat);
        w.rotation.z = Math.PI / 2; w.position.set(pos.x, 0, pos.z); w.castShadow = true;
        car.add(w);
        const h = new THREE.Mesh(hubGeo, hubMat);
        h.rotation.z = Math.PI / 2; h.position.set(pos.x, 0, pos.z);
        car.add(h);
    });

    car.position.set(0, -0.2, 0);
    scene.add(car);
}

// --- PIÈCES DORÉES ---
function createCoin() {
    const coinGroup = new THREE.Group();

    // Torus doré (forme de pièce)
    const torusGeo = new THREE.TorusGeometry(0.8, 0.25, 12, 24);
    const torusMat = new THREE.MeshPhongMaterial({
        color: 0xffd700,
        emissive: 0x996600,
        emissiveIntensity: 0.3,
        shininess: 200,
        specular: 0xffffff
    });
    const torus = new THREE.Mesh(torusGeo, torusMat);
    torus.castShadow = true;
    coinGroup.add(torus);

    // Centre brillant de la pièce
    const centerGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.15, 20);
    const centerMat = new THREE.MeshPhongMaterial({
        color: 0xffec80,
        emissive: 0xaa8800,
        emissiveIntensity: 0.4,
        shininess: 250
    });
    const center = new THREE.Mesh(centerGeo, centerMat);
    center.rotation.x = Math.PI / 2;
    coinGroup.add(center);

    // Halo lumineux
    const glowGeo = new THREE.SphereGeometry(1.2, 8, 8);
    const glowMat = new THREE.MeshBasicMaterial({
        color: 0xffd700,
        transparent: true,
        opacity: 0.15
    });
    const glow = new THREE.Mesh(glowGeo, glowMat);
    coinGroup.add(glow);

    // Position aléatoire sur une des 3 voies
    const lanes = [-8, 0, 8];
    const lane = lanes[Math.floor(Math.random() * lanes.length)];
    coinGroup.position.set(lane, 1.5, 280);
    coinGroup.userData = { baseY: 1.5, spawnTime: performance.now() };

    scene.add(coinGroup);
    coins.push(coinGroup);
}

// --- TURBO PICKUPS (gemmes cyan) ---
function createTurboPickup() {
    const group = new THREE.Group();

    // Octaèdre cyan lumineux
    const gemGeo = new THREE.OctahedronGeometry(0.9, 0);
    const gemMat = new THREE.MeshPhongMaterial({
        color: 0x00ffcc,
        emissive: 0x006666,
        emissiveIntensity: 0.6,
        shininess: 300,
        specular: 0xffffff,
        transparent: true,
        opacity: 0.9
    });
    const gem = new THREE.Mesh(gemGeo, gemMat);
    gem.castShadow = true;
    group.add(gem);

    // Halo électrique
    const glowGeo = new THREE.SphereGeometry(1.5, 8, 8);
    const glowMat = new THREE.MeshBasicMaterial({
        color: 0x00ffff,
        transparent: true,
        opacity: 0.12
    });
    group.add(new THREE.Mesh(glowGeo, glowMat));

    // Lumière ponctuelle
    const light = new THREE.PointLight(0x00ffcc, 0.6, 12);
    light.position.y = 0.5;
    group.add(light);

    const lanes = [-8, 0, 8];
    const lane = lanes[Math.floor(Math.random() * lanes.length)];
    group.position.set(lane, 2, 280);
    group.userData = { baseY: 2, spawnTime: performance.now() };

    scene.add(group);
    turboPickups.push(group);
}

// --- OBSTACLES ---
function addObstacle() {
    const obsCar = new THREE.Group();
    const colors = [0x555555, 0x2255aa, 0xffffff, 0x006600, 0xffcc00, 0x333366, 0x993300];
    const cc = colors[Math.floor(Math.random() * colors.length)];

    const ch = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.6, 7.5), new THREE.MeshPhongMaterial({ color: cc, shininess: 80 }));
    ch.position.y = 0.3; ch.castShadow = true; obsCar.add(ch);
    const bd = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.7, 5.5), new THREE.MeshPhongMaterial({ color: cc, shininess: 100 }));
    bd.position.set(0, 0.9, 0); obsCar.add(bd);
    const rf = new THREE.Mesh(new THREE.BoxGeometry(3, 0.6, 3), new THREE.MeshPhongMaterial({ color: 0x111111 }));
    rf.position.set(0, 1.5, 0); obsCar.add(rf);

    const tm = new THREE.MeshBasicMaterial({ color: 0xff0000 });
    const tg = new THREE.BoxGeometry(0.7, 0.3, 0.2);
    const tl = new THREE.Mesh(tg, tm); tl.position.set(-1.4, 0.6, -3.7); obsCar.add(tl);
    const t2 = new THREE.Mesh(tg.clone(), tm); t2.position.set(1.4, 0.6, -3.7); obsCar.add(t2);

    const wg = new THREE.CylinderGeometry(0.45, 0.45, 0.35, 10);
    const wm = new THREE.MeshPhongMaterial({ color: 0x222222 });
    [{ x: -1.9, z: 2.2 }, { x: 1.9, z: 2.2 }, { x: -1.9, z: -2.2 }, { x: 1.9, z: -2.2 }].forEach(p => {
        const w = new THREE.Mesh(wg, wm); w.rotation.z = Math.PI / 2; w.position.set(p.x, 0, p.z); obsCar.add(w);
    });

    const lane = Math.floor(Math.random() * 3) - 1;
    obsCar.position.set(lane * 8, -0.2, 250);
    // Trafic toujours plus lent que le joueur pour un dépassement fluide
    const trafficSpeed = Math.max(15, Math.min(speed * 0.52, 95)) * (0.8 + Math.random() * 0.35);
    obsCar.userData = { speed: trafficSpeed };
    scene.add(obsCar);
    obstacles.push(obsCar);
}

// =============================================
// TRANSITIONS DE BIOMES
// =============================================

function showBiomeNotification(biome) {
    if (!biomeUI) return;
    biomeUI.textContent = `${biome.emoji} ${biome.name}`;
    biomeUI.classList.add("show");
    if (biomeNotifTimeout) clearTimeout(biomeNotifTimeout);
    biomeNotifTimeout = setTimeout(() => biomeUI.classList.remove("show"), 3000);
}

function clearDecorations() {
    for (const obj of decorations) {
        scene.remove(obj);
        obj.traverse(child => {
            if (child.geometry) child.geometry.dispose();
            if (child.material) {
                if (Array.isArray(child.material)) child.material.forEach(m => m.dispose());
                else child.material.dispose();
            }
        });
    }
    decorations = [];
}

function startBiomeTransition(newBiome) {
    if (newBiome === currentBiome) return;
    transitionFrom = currentBiome;
    transitionTo = newBiome;
    transitionProgress = 0;

    // Remplacer les décorations
    clearDecorations();
    decorations = createBiomeDecoration(newBiome.name, scene);

    showBiomeNotification(newBiome);
    currentBiome = newBiome;
}

function updateBiomeTransition(step) {
    if (transitionProgress >= 1 || !transitionFrom || !transitionTo) return;

    transitionProgress += TRANSITION_SPEED * step;
    if (transitionProgress > 1) transitionProgress = 1;
    const t = transitionProgress;

    // Interpoler les couleurs
    const skyColor = new THREE.Color().lerpColors(transitionFrom.sky, transitionTo.sky, t);
    const fogColor = new THREE.Color().lerpColors(transitionFrom.fog, transitionTo.fog, t);
    const groundColor = new THREE.Color().lerpColors(transitionFrom.ground, transitionTo.ground, t);
    const dirtColor = new THREE.Color().lerpColors(transitionFrom.dirt, transitionTo.dirt, t);
    const roadColor = new THREE.Color().lerpColors(transitionFrom.road, transitionTo.road, t);

    scene.background.copy(skyColor);
    scene.fog.color.copy(fogColor);
    scene.fog.near = THREE.MathUtils.lerp(transitionFrom.fogNear, transitionTo.fogNear, t);
    scene.fog.far = THREE.MathUtils.lerp(transitionFrom.fogFar, transitionTo.fogFar, t);

    groundMesh.material.color.copy(groundColor);
    dirtMeshL.material.color.copy(dirtColor);
    dirtMeshR.material.color.copy(dirtColor);
    roadMesh.material.color.copy(roadColor);

    // Couleurs des lignes
    const edgeCol = new THREE.Color(transitionTo.edgeColor);
    const lineCol = new THREE.Color(transitionTo.lineColor);
    const edgeFrom = new THREE.Color(transitionFrom.edgeColor);
    const lineFrom = new THREE.Color(transitionFrom.lineColor);
    const interpEdge = new THREE.Color().lerpColors(edgeFrom, edgeCol, t);
    const interpLine = new THREE.Color().lerpColors(lineFrom, lineCol, t);
    roadEdgeMaterials.forEach(m => m.color.copy(interpEdge));
    roadLineMaterials.forEach(m => m.color.copy(interpLine));

    // Lumières
    const sunFrom = new THREE.Color(transitionFrom.sunColor);
    const sunTo = new THREE.Color(transitionTo.sunColor);
    sunLight.color.copy(new THREE.Color().lerpColors(sunFrom, sunTo, t));
    sunLight.intensity = THREE.MathUtils.lerp(transitionFrom.sunIntensity, transitionTo.sunIntensity, t);
    ambientLight.intensity = THREE.MathUtils.lerp(transitionFrom.ambientIntensity, transitionTo.ambientIntensity, t);
    renderer.toneMappingExposure = THREE.MathUtils.lerp(transitionFrom.exposure, transitionTo.exposure, t);

    if (transitionProgress >= 1) {
        transitionFrom = null;
        transitionTo = null;
    }
}

// --- LOGIQUE DU JEU ---
function updateGameLogic(rawDeltaTime) {
    // Borner deltaTime (50 ms max) pour une physique identique en 60 Hz, 120 Hz ou 144 Hz
    const dt = Math.min(Math.max(rawDeltaTime, 0), 0.05);
    const step = dt * 60;

    // --- TURBO LOGIC ---
    const wantsTurbo = GameInputs.nitro && turboGauge > 0;
    if (wantsTurbo) {
        isTurboActive = true;
        turboGauge -= TURBO_DRAIN_RATE * dt; // drain en temps réel
        if (turboGauge <= 0) { turboGauge = 0; isTurboActive = false; }
    } else {
        isTurboActive = false;
    }

    // Update jauge UI
    if (turboBarUI) {
        const barPercent = (turboGauge / TURBO_MAX) * 100;
        turboBarUI.style.width = `${barPercent}%`;
        turboBarUI.classList.toggle('full', turboGauge >= TURBO_MAX);
        turboBarUI.classList.toggle('draining', isTurboActive);
    }
    if (turboPercentUI) {
        const totalSec = Math.ceil(turboGauge);
        const mins = Math.floor(totalSec / 60);
        const secs = totalSec % 60;
        turboPercentUI.textContent = turboGauge > 0 ? `${mins}:${secs.toString().padStart(2, '0')}` : '0:00';
    }

    // Vitesse plafond progressive : démarre doucement à 75 km/h et grimpe jusqu'à 200 km/h au fil des biomes
    const progression = Math.min(1, distance / 3500);
    const dynamicMaxSpeed = BASE_MAX_SPEED + (TOP_MAX_SPEED - BASE_MAX_SPEED) * progression;

    // Crash cooldown (en secondes)
    if (crashCooldown > 0) {
        crashCooldown = Math.max(0, crashCooldown - dt);
        speed *= Math.pow(0.92, step);
    } else {
        const turboMaxSpeed = Math.min(280, dynamicMaxSpeed + 75);

        if (isTurboActive) {
            speed = Math.min(turboMaxSpeed, speed + 55 * dt);
        } else if (GameInputs.accelerating) {
            // Démarrage doux (18 km/h/s) puis accélération progressive jusqu'au plafond courant
            const ratio = Math.min(speed / dynamicMaxSpeed, 1);
            const accelPerSec = THREE.MathUtils.lerp(18, 7, ratio);
            if (speed > dynamicMaxSpeed) {
                speed = Math.max(dynamicMaxSpeed, speed - 35 * dt);
            } else {
                speed = Math.min(dynamicMaxSpeed, speed + accelPerSec * dt);
            }
        } else if (GameInputs.braking) {
            speed = Math.max(0, speed - (45 + speed * 0.45) * dt);
        } else {
            // Décélération naturelle
            speed = Math.max(0, speed - 18 * dt);
        }
    }

    // Distance parcourue (rythme pensé pour traverser les biomes toutes les ~25-35 s)
    distance += speed * 0.2 * dt;
    speedUI.innerText = Math.round(speed);
    if (distanceUI) distanceUI.innerText = Math.round(distance);

    // --- BIOME CHECK ---
    const newBiome = getBiomeForDistance(distance);
    if (newBiome !== currentBiome) {
        startBiomeTransition(newBiome);
    }
    updateBiomeTransition(step);

    // --- Lignes de la route ---
    const worldDelta = speed * WORLD_SPEED_SCALE * dt;
    currentZ = (currentZ + worldDelta) % 8;
    roadLines.position.z = -currentZ;
    roadEdgeLines.position.z = -currentZ;

    // --- Direction ---
    const carLerp = 1 - Math.exp(-8 * dt);
    if (speed > 3 && crashCooldown <= 0) {
        const steerSpeed = THREE.MathUtils.lerp(10, 19, Math.min(speed / 160, 1));
        car.position.x -= GameInputs.steering * steerSpeed * dt;
        car.position.x = THREE.MathUtils.clamp(car.position.x, -13, 13);
        car.rotation.z = THREE.MathUtils.lerp(car.rotation.z, GameInputs.steering * 0.12, carLerp);
        car.rotation.y = THREE.MathUtils.lerp(car.rotation.y, -GameInputs.steering * 0.15, carLerp);
    } else {
        car.rotation.z = THREE.MathUtils.lerp(car.rotation.z, 0, carLerp);
        car.rotation.y = THREE.MathUtils.lerp(car.rotation.y, 0, carLerp);
    }

    // --- Caméra ---
    const camLerp = 1 - Math.exp(-5 * dt);
    const targetCamX = car.position.x * 0.5;
    camera.position.x = THREE.MathUtils.lerp(camera.position.x, targetCamX, camLerp);
    camera.lookAt(car.position.x * 0.3, 1, 20);

    // Effet Vitesse Lumière (FOV warp progressif)
    const speedFov = 65 + Math.min(speed / TOP_MAX_SPEED, 1) * 10;
    const targetFov = isTurboActive ? 92 : speedFov;
    camera.fov = THREE.MathUtils.lerp(camera.fov, targetFov, camLerp);
    camera.updateProjectionMatrix();

    // --- Nuages ---
    clouds.forEach(cloud => {
        cloud.position.x += 1.2 * dt;
        if (cloud.position.x > 120) cloud.position.x = -120;
    });

    // --- OBSTACLES ---
    const now = performance.now();
    let difficultyFactor = Math.min(1, distance / 4500);
    let baseSpawnRate = 3600 - (difficultyFactor * 2000);
    let spawnRate = Math.max(850, baseSpawnRate - (speed * 5));

    if (speed > 25 && now - lastObstacleSpawnTime > spawnRate) {
        let recentCarsCount = 0;
        for (let obs of obstacles) {
            if (obs.position.z > 210) recentCarsCount++;
        }
        if (recentCarsCount < 2) {
            addObstacle();
            lastObstacleSpawnTime = now;
        } else {
            lastObstacleSpawnTime = now - spawnRate + 300;
        }
    }

    for (let i = obstacles.length - 1; i >= 0; i--) {
        let obs = obstacles[i];
        let relativeSpeed = Math.max(8, speed - obs.userData.speed);
        obs.position.z -= relativeSpeed * WORLD_SPEED_SCALE * dt;

        if (obs.position.z < -30) {
            scene.remove(obs);
            obstacles.splice(i, 1);
            continue;
        }

        if (crashCooldown <= 0) {
            const dx = Math.abs(car.position.x - obs.position.x);
            const dz = Math.abs(car.position.z - obs.position.z);
            if (dx < 3.5 && dz < 6.5) {
                crashCooldown = 0.75;
                speed = Math.max(speed * 0.35, 10);
                car.position.x = THREE.MathUtils.clamp(
                    car.position.x + (car.position.x > obs.position.x ? 3 : -3),
                    -13,
                    13
                );
                speedUI.style.color = "red";
                speedUI.style.textShadow = "0 0 20px red";
                setTimeout(() => {
                    speedUI.style.color = "white";
                    speedUI.style.textShadow = "0 0 10px rgba(0, 255, 255, 0.8)";
                }, 400);
            }
        }
    }

    // --- PIÈCES ---
    if (speed > 10 && now - lastCoinSpawnTime > COIN_SPAWN_RATE) {
        createCoin();
        lastCoinSpawnTime = now;
        if (Math.random() < 0.3) {
            setTimeout(() => { if (speed > 10) createCoin(); }, 200);
        }
    }

    for (let i = coins.length - 1; i >= 0; i--) {
        const coin = coins[i];
        coin.position.z -= worldDelta;

        const age = (now - coin.userData.spawnTime) / 1000;
        coin.rotation.y += 2.4 * dt;
        coin.position.y = coin.userData.baseY + Math.sin(age * 3) * 0.3;

        if (coin.position.z < -20) {
            scene.remove(coin);
            coins.splice(i, 1);
            continue;
        }

        const dx = Math.abs(car.position.x - coin.position.x);
        const dz = Math.abs(car.position.z - coin.position.z);
        if (dx < 3 && dz < 4) {
            coinCount++;
            if (coinUI) coinUI.innerText = coinCount;

            const popup = document.createElement('div');
            popup.className = 'coin-pickup';
            popup.textContent = `🪙 +1`;
            document.body.appendChild(popup);
            setTimeout(() => popup.remove(), 800);

            if (coinUI) {
                coinUI.style.transform = 'scale(1.5)';
                coinUI.style.transition = 'transform 0.2s';
                setTimeout(() => {
                    coinUI.style.transform = 'scale(1)';
                }, 200);
            }

            scene.remove(coin);
            coins.splice(i, 1);
        }
    }

    // --- TURBO PICKUPS ---
    if (speed > 15 && now - lastTurboSpawnTime > TURBO_SPAWN_RATE && turboGauge < TURBO_MAX) {
        createTurboPickup();
        lastTurboSpawnTime = now;
    }

    for (let i = turboPickups.length - 1; i >= 0; i--) {
        const tp = turboPickups[i];
        tp.position.z -= worldDelta;

        const age = (now - tp.userData.spawnTime) / 1000;
        tp.rotation.y += 3.6 * dt;
        tp.rotation.x += 1.2 * dt;
        tp.position.y = tp.userData.baseY + Math.sin(age * 4) * 0.4;

        if (tp.position.z < -20) {
            scene.remove(tp);
            turboPickups.splice(i, 1);
            continue;
        }

        const dx = Math.abs(car.position.x - tp.position.x);
        const dz = Math.abs(car.position.z - tp.position.z);
        if (dx < 3 && dz < 4) {
            turboGauge = Math.min(TURBO_MAX, turboGauge + TURBO_PICKUP_VALUE);

            const popup = document.createElement('div');
            popup.className = 'turbo-pickup';
            popup.textContent = `⚡ +${TURBO_PICKUP_VALUE}s`;
            document.body.appendChild(popup);
            setTimeout(() => popup.remove(), 800);

            scene.remove(tp);
            turboPickups.splice(i, 1);
        }
    }
}

// --- BOUCLE D'ANIMATION ---
let lastTime = performance.now();

function animate() {
    requestAnimationFrame(animate);
    const now = performance.now();
    const deltaTime = (now - lastTime) / 1000;
    lastTime = now;
    updateGameLogic(deltaTime);
    renderer.render(scene, camera);
}

function onWindowResize() {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
}
