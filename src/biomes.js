import * as THREE from 'three';

// =============================================
// SYSTÈME DE BIOMES - Environnements dynamiques
// =============================================

export const BIOMES = [
    {
        name: "CAMPAGNE",
        emoji: "🌿",
        distance: 0,
        sky: new THREE.Color(0x87CEEB),
        fog: new THREE.Color(0x87CEEB),
        ground: new THREE.Color(0x4CAF50),
        dirt: new THREE.Color(0x8B7355),
        road: new THREE.Color(0x333333),
        edgeColor: 0xFFCC00,
        lineColor: 0xffffff,
        fogNear: 50,
        fogFar: 250,
        sunColor: 0xfffdd0,
        sunIntensity: 1.2,
        ambientIntensity: 0.5,
        exposure: 1.2,
    },
    {
        name: "DÉSERT",
        emoji: "🏜️",
        distance: 500,
        sky: new THREE.Color(0xE8A850),
        fog: new THREE.Color(0xE8A850),
        ground: new THREE.Color(0xD2B48C),
        dirt: new THREE.Color(0xC4A86A),
        road: new THREE.Color(0x3D3530),
        edgeColor: 0xFF6600,
        lineColor: 0xFFEECC,
        fogNear: 40,
        fogFar: 200,
        sunColor: 0xFFCC66,
        sunIntensity: 1.6,
        ambientIntensity: 0.7,
        exposure: 1.4,
    },
    {
        name: "SAVANE AFRICAINE",
        emoji: "🦁",
        distance: 1000,
        sky: new THREE.Color(0xE0C080),
        fog: new THREE.Color(0xD4B86A),
        ground: new THREE.Color(0xC8A95E),
        dirt: new THREE.Color(0xA0783C),
        road: new THREE.Color(0x4A3A2A),
        edgeColor: 0xDD8833,
        lineColor: 0xFFEEDD,
        fogNear: 60,
        fogFar: 280,
        sunColor: 0xFFDD88,
        sunIntensity: 1.5,
        ambientIntensity: 0.6,
        exposure: 1.3,
    },
    {
        name: "FORÊT NORDIQUE",
        emoji: "🌲",
        distance: 1500,
        sky: new THREE.Color(0x8899AA),
        fog: new THREE.Color(0xAABBCC),
        ground: new THREE.Color(0xE8E8F0),
        dirt: new THREE.Color(0xBBBBCC),
        road: new THREE.Color(0x2A2A2A),
        edgeColor: 0xCCCCCC,
        lineColor: 0xFFFFFF,
        fogNear: 30,
        fogFar: 180,
        sunColor: 0xCCDDEE,
        sunIntensity: 0.8,
        ambientIntensity: 0.6,
        exposure: 1.0,
    },
    {
        name: "ROUTE ENNEIGÉE",
        emoji: "❄️",
        distance: 2000,
        sky: new THREE.Color(0xBBCCDD),
        fog: new THREE.Color(0xDDDDEE),
        ground: new THREE.Color(0xF0F0FF),
        dirt: new THREE.Color(0xE0E0F0),
        road: new THREE.Color(0x2A2A35),
        edgeColor: 0x88BBFF,
        lineColor: 0xFFFFFF,
        fogNear: 20,
        fogFar: 160,
        sunColor: 0xDDEEFF,
        sunIntensity: 0.7,
        ambientIntensity: 0.7,
        exposure: 1.1,
    },
    {
        name: "NUIT URBAINE",
        emoji: "🌃",
        distance: 2500,
        sky: new THREE.Color(0x0A0A1A),
        fog: new THREE.Color(0x0A0A2A),
        ground: new THREE.Color(0x1A1A2E),
        dirt: new THREE.Color(0x16213E),
        road: new THREE.Color(0x1A1A1A),
        edgeColor: 0x00FFFF,
        lineColor: 0xFFFF00,
        fogNear: 20,
        fogFar: 150,
        sunColor: 0x4466AA,
        sunIntensity: 0.3,
        ambientIntensity: 0.2,
        exposure: 0.7,
    },
    {
        name: "VOLCAN",
        emoji: "🌋",
        distance: 3000,
        sky: new THREE.Color(0x1A0505),
        fog: new THREE.Color(0x2A0A0A),
        ground: new THREE.Color(0x2A1A1A),
        dirt: new THREE.Color(0x3A2010),
        road: new THREE.Color(0x1A1010),
        edgeColor: 0xFF3300,
        lineColor: 0xFF6600,
        fogNear: 15,
        fogFar: 140,
        sunColor: 0xFF4400,
        sunIntensity: 0.5,
        ambientIntensity: 0.15,
        exposure: 0.6,
    },
    {
        name: "CANYON",
        emoji: "🏜",
        distance: 3500,
        sky: new THREE.Color(0xCC7733),
        fog: new THREE.Color(0xBB6622),
        ground: new THREE.Color(0xB5651D),
        dirt: new THREE.Color(0x8B4513),
        road: new THREE.Color(0x3A2A1A),
        edgeColor: 0xFFAA44,
        lineColor: 0xFFDDCC,
        fogNear: 35,
        fogFar: 200,
        sunColor: 0xFFBB66,
        sunIntensity: 1.3,
        ambientIntensity: 0.5,
        exposure: 1.2,
    },
    {
        name: "CÔTE TROPICALE",
        emoji: "🌴",
        distance: 4000,
        sky: new THREE.Color(0x40E0D0),
        fog: new THREE.Color(0x7FFFD4),
        ground: new THREE.Color(0xF5DEB3),
        dirt: new THREE.Color(0xDEB887),
        road: new THREE.Color(0x383838),
        edgeColor: 0xFF69B4,
        lineColor: 0xFFFFFF,
        fogNear: 60,
        fogFar: 280,
        sunColor: 0xFFF8DC,
        sunIntensity: 1.4,
        ambientIntensity: 0.6,
        exposure: 1.3,
    },
];

// Distance totale d'un cycle complet
export const BIOME_CYCLE = 4500;

/**
 * Retourne le biome actif pour une distance donnée
 */
export function getBiomeForDistance(dist) {
    const cycleDist = dist % BIOME_CYCLE;
    let biome = BIOMES[0];
    for (let i = BIOMES.length - 1; i >= 0; i--) {
        if (cycleDist >= BIOMES[i].distance) {
            biome = BIOMES[i];
            break;
        }
    }
    return biome;
}

/**
 * Retourne le biome suivant (pour la transition)
 */
export function getNextBiome(currentBiome) {
    const idx = BIOMES.indexOf(currentBiome);
    return BIOMES[(idx + 1) % BIOMES.length];
}

// =============================================
// CRÉATEURS DE DÉCORS PAR BIOME
// =============================================

export function createBiomeDecoration(biomeName, scene) {
    const decorations = [];
    switch (biomeName) {
        case "CAMPAGNE": decorations.push(...spawnGreenTrees(scene)); break;
        case "DÉSERT": decorations.push(...spawnCacti(scene)); break;
        case "SAVANE AFRICAINE": decorations.push(...spawnSavaneTrees(scene)); break;
        case "FORÊT NORDIQUE": decorations.push(...spawnPineTrees(scene)); break;
        case "ROUTE ENNEIGÉE": decorations.push(...spawnSnowDecor(scene)); break;
        case "NUIT URBAINE": decorations.push(...spawnStreetLights(scene)); break;
        case "VOLCAN": decorations.push(...spawnVolcanoDecor(scene)); break;
        case "CANYON": decorations.push(...spawnCanyonDecor(scene)); break;
        case "CÔTE TROPICALE": decorations.push(...spawnPalmTrees(scene)); break;
    }
    return decorations;
}

function randomSide() {
    const side = Math.random() > 0.5 ? 1 : -1;
    return side * (22 + Math.random() * 40);
}

// --- CAMPAGNE : Arbres verts ---
function spawnGreenTrees(scene) {
    const items = [];
    for (let i = 0; i < 80; i++) {
        const tree = new THREE.Group();
        const trunkGeo = new THREE.CylinderGeometry(0.3, 0.5, 3, 6);
        const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8B4513 });
        const trunk = new THREE.Mesh(trunkGeo, trunkMat);
        trunk.position.y = 1.5;
        trunk.castShadow = true;
        tree.add(trunk);

        const leafMat = new THREE.MeshLambertMaterial({ color: 0x228B22 });
        const l1 = new THREE.Mesh(new THREE.SphereGeometry(2, 6, 6), leafMat);
        l1.position.set(0, 4.5, 0); l1.castShadow = true; tree.add(l1);
        const l2 = new THREE.Mesh(new THREE.SphereGeometry(1.5, 6, 6), leafMat);
        l2.position.set(0.8, 5.5, 0.5); tree.add(l2);
        const l3 = new THREE.Mesh(new THREE.SphereGeometry(1.2, 6, 6), leafMat);
        l3.position.set(-0.5, 6, -0.3); tree.add(l3);

        const s = 0.7 + Math.random() * 0.6;
        tree.scale.set(s, s, s);
        tree.position.set(randomSide(), -1, (i - 20) * 12 + (Math.random() - 0.5) * 8);
        scene.add(tree);
        items.push(tree);
    }
    return items;
}

// --- DÉSERT : Cactus ---
function spawnCacti(scene) {
    const items = [];
    for (let i = 0; i < 50; i++) {
        const cactus = new THREE.Group();
        const mat = new THREE.MeshLambertMaterial({ color: 0x2D6A2D });

        // Tronc principal
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 4, 8), mat);
        trunk.position.y = 2; trunk.castShadow = true;
        cactus.add(trunk);

        // Bras (aléatoire)
        if (Math.random() > 0.3) {
            const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 2, 6), mat);
            arm.position.set(0.8, 2.5, 0);
            arm.rotation.z = -Math.PI / 4;
            cactus.add(arm);
            const armTop = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6), mat);
            armTop.position.set(1.5, 3.5, 0);
            cactus.add(armTop);
        }
        if (Math.random() > 0.5) {
            const arm2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 1.5, 6), mat);
            arm2.position.set(-0.7, 3, 0);
            arm2.rotation.z = Math.PI / 5;
            cactus.add(arm2);
        }

        // Pierres au sol
        const rockMat = new THREE.MeshLambertMaterial({ color: 0x8B7765 });
        for (let r = 0; r < 3; r++) {
            const rock = new THREE.Mesh(new THREE.SphereGeometry(0.3 + Math.random() * 0.4, 5, 5), rockMat);
            rock.position.set((Math.random() - 0.5) * 3, -0.5, (Math.random() - 0.5) * 3);
            rock.scale.y = 0.5;
            cactus.add(rock);
        }

        const s = 0.6 + Math.random() * 0.8;
        cactus.scale.set(s, s, s);
        cactus.position.set(randomSide(), -1, (i - 15) * 16 + (Math.random() - 0.5) * 10);
        scene.add(cactus);
        items.push(cactus);
    }
    return items;
}

// --- FORÊT NORDIQUE : Sapins enneigés ---
function spawnPineTrees(scene) {
    const items = [];
    for (let i = 0; i < 90; i++) {
        const pine = new THREE.Group();
        const trunkMat = new THREE.MeshLambertMaterial({ color: 0x5C3D1E });
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, 3, 6), trunkMat);
        trunk.position.y = 1.5; trunk.castShadow = true;
        pine.add(trunk);

        // 3 couches de branches coniques
        const pineMat = new THREE.MeshLambertMaterial({ color: 0x1B4332 });
        const snowMat = new THREE.MeshLambertMaterial({ color: 0xE8E8F0 });
        for (let j = 0; j < 3; j++) {
            const cone = new THREE.Mesh(new THREE.ConeGeometry(2 - j * 0.5, 2.5, 6), pineMat);
            cone.position.y = 3.5 + j * 1.8;
            cone.castShadow = true;
            pine.add(cone);
            // Pointe de neige
            const snowCap = new THREE.Mesh(new THREE.ConeGeometry(1.8 - j * 0.5, 0.5, 6), snowMat);
            snowCap.position.y = 4.5 + j * 1.8;
            pine.add(snowCap);
        }

        const s = 0.5 + Math.random() * 0.6;
        pine.scale.set(s, s, s);
        pine.position.set(randomSide(), -1, (i - 25) * 10 + (Math.random() - 0.5) * 6);
        scene.add(pine);
        items.push(pine);
    }
    return items;
}

// --- NUIT URBAINE : Lampadaires ---
function spawnStreetLights(scene) {
    const items = [];
    for (let i = 0; i < 40; i++) {
        const lamp = new THREE.Group();
        // Poteau
        const poleMat = new THREE.MeshLambertMaterial({ color: 0x444444 });
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 8, 6), poleMat);
        pole.position.y = 4;
        lamp.add(pole);

        // Tête du lampadaire
        const headGeo = new THREE.BoxGeometry(1.5, 0.3, 0.5);
        const headMat = new THREE.MeshLambertMaterial({ color: 0x555555 });
        const head = new THREE.Mesh(headGeo, headMat);
        head.position.set(0, 8, 0);
        lamp.add(head);

        // Lumière (globe lumineux)
        const lightMat = new THREE.MeshBasicMaterial({ color: 0xFFAA33 });
        const globe = new THREE.Mesh(new THREE.SphereGeometry(0.3, 6, 6), lightMat);
        globe.position.set(0, 7.7, 0);
        lamp.add(globe);

        // PointLight pour illuminer la route
        const pointLight = new THREE.PointLight(0xFFAA33, 0.6, 25);
        pointLight.position.set(0, 7.5, 0);
        lamp.add(pointLight);

        // Bâtiments en arrière-plan
        if (Math.random() > 0.4) {
            const bH = 5 + Math.random() * 15;
            const bW = 3 + Math.random() * 5;
            const buildMat = new THREE.MeshLambertMaterial({ color: new THREE.Color().setHSL(0.6, 0.1, 0.08 + Math.random() * 0.08) });
            const building = new THREE.Mesh(new THREE.BoxGeometry(bW, bH, bW), buildMat);
            building.position.set((Math.random() - 0.5) * 15, bH / 2 - 1, (Math.random() - 0.5) * 8);
            lamp.add(building);
            // Fenêtres illuminées
            const winMat = new THREE.MeshBasicMaterial({ color: 0xFFDD88 });
            for (let w = 0; w < 6; w++) {
                const win = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.8), winMat);
                win.position.set(bW / 2 + 0.01, 2 + w * 2, (Math.random() - 0.5) * (bW - 1));
                lamp.add(win);
            }
        }

        const side = (i % 2 === 0) ? -1 : 1;
        lamp.position.set(side * 18, -1, (i - 10) * 25);
        scene.add(lamp);
        items.push(lamp);
    }
    return items;
}

// --- CÔTE TROPICALE : Palmiers ---
function spawnPalmTrees(scene) {
    const items = [];
    for (let i = 0; i < 60; i++) {
        const palm = new THREE.Group();
        // Tronc courbé (via plusieurs cylindres)
        const trunkMat = new THREE.MeshLambertMaterial({ color: 0x8B6914 });
        const curve = Math.random() * 0.3;
        for (let j = 0; j < 5; j++) {
            const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.25 - j * 0.03, 0.3 - j * 0.02, 2, 6), trunkMat);
            seg.position.set(j * curve, 1 + j * 1.8, 0);
            seg.rotation.z = j * curve * 0.1;
            palm.add(seg);
        }

        // Feuilles de palmier (planes inclinées)
        const leafMat = new THREE.MeshLambertMaterial({ color: 0x228B22, side: THREE.DoubleSide });
        for (let f = 0; f < 7; f++) {
            const leafGeo = new THREE.PlaneGeometry(0.8, 4);
            const leaf = new THREE.Mesh(leafGeo, leafMat);
            const angle = (f / 7) * Math.PI * 2;
            leaf.position.set(Math.cos(angle) * 1.5 + 4 * curve, 10, Math.sin(angle) * 1.5);
            leaf.rotation.set(-0.8, angle, 0);
            palm.add(leaf);
        }

        // Noix de coco
        const cocoMat = new THREE.MeshLambertMaterial({ color: 0x5C3317 });
        for (let c = 0; c < 3; c++) {
            const coco = new THREE.Mesh(new THREE.SphereGeometry(0.2, 5, 5), cocoMat);
            coco.position.set(4 * curve + (Math.random() - 0.5) * 0.5, 9.3, (Math.random() - 0.5) * 0.5);
            palm.add(coco);
        }

        const s = 0.5 + Math.random() * 0.5;
        palm.scale.set(s, s, s);
        palm.position.set(randomSide(), -1, (i - 15) * 14 + (Math.random() - 0.5) * 8);
        scene.add(palm);
        items.push(palm);
    }
    return items;
}

// --- SAVANE AFRICAINE : Acacias + herbes hautes ---
function spawnSavaneTrees(scene) {
    const items = [];

    // Acacias (arbres à toit plat)
    for (let i = 0; i < 45; i++) {
        const tree = new THREE.Group();
        const trunkMat = new THREE.MeshLambertMaterial({ color: 0x6B4226 });
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.5, 5, 6), trunkMat);
        trunk.position.y = 2.5; trunk.castShadow = true;
        tree.add(trunk);

        // Canopée plate (typique acacia)
        const canopyMat = new THREE.MeshLambertMaterial({ color: 0x5A7A2A });
        const canopy = new THREE.Mesh(new THREE.CylinderGeometry(4, 3.5, 1.2, 8), canopyMat);
        canopy.position.y = 5.5; canopy.castShadow = true;
        tree.add(canopy);
        const canopy2 = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 4, 0.8, 8), canopyMat);
        canopy2.position.y = 6.2;
        tree.add(canopy2);

        const s = 0.5 + Math.random() * 0.7;
        tree.scale.set(s, s, s);
        tree.position.set(randomSide(), -1, (i - 12) * 18 + (Math.random() - 0.5) * 10);
        scene.add(tree);
        items.push(tree);
    }

    // Herbes hautes
    const grassMat = new THREE.MeshLambertMaterial({ color: 0xB8A040, side: THREE.DoubleSide });
    for (let i = 0; i < 120; i++) {
        const grass = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 1.5 + Math.random()), grassMat);
        grass.position.set(
            randomSide() + (Math.random() - 0.5) * 15,
            0,
            (Math.random() - 0.5) * 500
        );
        grass.rotation.y = Math.random() * Math.PI;
        grass.rotation.x = -0.1 + Math.random() * 0.2;
        scene.add(grass);
        items.push(grass);
    }

    // Termitières
    const termiteMat = new THREE.MeshLambertMaterial({ color: 0x8B6914 });
    for (let i = 0; i < 15; i++) {
        const mound = new THREE.Mesh(
            new THREE.ConeGeometry(0.8 + Math.random() * 0.5, 2 + Math.random() * 2, 6),
            termiteMat
        );
        mound.position.set(randomSide(), 0, (Math.random() - 0.5) * 400);
        scene.add(mound);
        items.push(mound);
    }

    return items;
}

// --- ROUTE ENNEIGÉE : Sapins enneigés + bonhommes de neige ---
function spawnSnowDecor(scene) {
    const items = [];

    // Sapins très enneigés
    for (let i = 0; i < 70; i++) {
        const pine = new THREE.Group();
        const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4A3520 });
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.4, 2.5, 6), trunkMat);
        trunk.position.y = 1.25; trunk.castShadow = true;
        pine.add(trunk);

        const snowMat = new THREE.MeshLambertMaterial({ color: 0xF8F8FF });
        for (let j = 0; j < 4; j++) {
            const cone = new THREE.Mesh(new THREE.ConeGeometry(2.2 - j * 0.4, 2, 6), snowMat);
            cone.position.y = 3 + j * 1.5;
            cone.castShadow = true;
            pine.add(cone);
        }

        const s = 0.4 + Math.random() * 0.5;
        pine.scale.set(s, s, s);
        pine.position.set(randomSide(), -1, (i - 20) * 11 + (Math.random() - 0.5) * 6);
        scene.add(pine);
        items.push(pine);
    }

    // Bonhommes de neige (rares)
    for (let i = 0; i < 6; i++) {
        const snowman = new THREE.Group();
        const snowMat = new THREE.MeshLambertMaterial({ color: 0xFAFAFA });
        const bottom = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 8), snowMat);
        bottom.position.y = 0.5; snowman.add(bottom);
        const mid = new THREE.Mesh(new THREE.SphereGeometry(0.7, 8, 8), snowMat);
        mid.position.y = 1.8; snowman.add(mid);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.45, 8, 8), snowMat);
        head.position.y = 2.8; snowman.add(head);

        // Nez carotte
        const noseMat = new THREE.MeshLambertMaterial({ color: 0xFF6600 });
        const nose = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.4, 5), noseMat);
        nose.position.set(0, 2.8, 0.45); nose.rotation.x = Math.PI / 2;
        snowman.add(nose);

        // Yeux
        const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
        const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 4, 4), eyeMat);
        eyeL.position.set(-0.15, 2.95, 0.4); snowman.add(eyeL);
        const eyeR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 4, 4), eyeMat);
        eyeR.position.set(0.15, 2.95, 0.4); snowman.add(eyeR);

        snowman.position.set((Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 5), -1, (i - 2) * 80);
        scene.add(snowman);
        items.push(snowman);
    }

    // Poteaux de signalisation enneigés
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x888888 });
    const signMat = new THREE.MeshLambertMaterial({ color: 0xCC0000 });
    for (let i = 0; i < 20; i++) {
        const post = new THREE.Group();
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3, 5), poleMat);
        pole.position.y = 1.5; post.add(pole);
        const sign = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.05), signMat);
        sign.position.y = 3; post.add(sign);
        // Neige sur le signe
        const snowCap = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.15, 0.15), new THREE.MeshLambertMaterial({ color: 0xFFFFFF }));
        snowCap.position.y = 3.45; post.add(snowCap);

        const side = i % 2 === 0 ? -1 : 1;
        post.position.set(side * 17, -1, (i - 5) * 35);
        scene.add(post);
        items.push(post);
    }

    return items;
}

// --- VOLCAN : Roches de lave + cratères ---
function spawnVolcanoDecor(scene) {
    const items = [];

    // Roches volcaniques sombres
    const rockMat = new THREE.MeshLambertMaterial({ color: 0x2A1A1A });
    for (let i = 0; i < 60; i++) {
        const rock = new THREE.Group();
        const size = 1 + Math.random() * 3;
        const r = new THREE.Mesh(
            new THREE.DodecahedronGeometry(size, 0),
            rockMat
        );
        r.scale.set(1, 0.5 + Math.random() * 0.5, 1);
        r.rotation.set(Math.random(), Math.random(), Math.random());
        r.castShadow = true;
        rock.add(r);

        rock.position.set(randomSide(), -0.5, (i - 15) * 14 + (Math.random() - 0.5) * 8);
        scene.add(rock);
        items.push(rock);
    }

    // Points de lave lumineux
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xFF3300 });
    for (let i = 0; i < 25; i++) {
        const lavaGroup = new THREE.Group();
        const lava = new THREE.Mesh(new THREE.SphereGeometry(0.4 + Math.random() * 0.3, 6, 6), lavaMat);
        lava.position.y = 0.2;
        lavaGroup.add(lava);

        // Lueur rouge
        const light = new THREE.PointLight(0xFF2200, 0.5, 15);
        light.position.y = 0.5;
        lavaGroup.add(light);

        lavaGroup.position.set(
            randomSide() + (Math.random() - 0.5) * 10,
            -0.8,
            (Math.random() - 0.5) * 500
        );
        scene.add(lavaGroup);
        items.push(lavaGroup);
    }

    // Grand volcan en arrière-plan (un seul, imposant)
    const volcano = new THREE.Group();
    const volMat = new THREE.MeshLambertMaterial({ color: 0x1A0A0A });
    const volBase = new THREE.Mesh(new THREE.ConeGeometry(40, 35, 8), volMat);
    volBase.position.y = 15;
    volcano.add(volBase);
    // Cratère lumineux
    const craterMat = new THREE.MeshBasicMaterial({ color: 0xFF4400 });
    const crater = new THREE.Mesh(new THREE.CylinderGeometry(8, 5, 3, 8), craterMat);
    crater.position.y = 33;
    volcano.add(crater);
    // Glow
    const volcLight = new THREE.PointLight(0xFF3300, 1, 80);
    volcLight.position.y = 35;
    volcano.add(volcLight);

    volcano.position.set(60, -1, 150);
    scene.add(volcano);
    items.push(volcano);

    return items;
}

// --- CANYON : Piliers de roche rouge + arches ---
function spawnCanyonDecor(scene) {
    const items = [];

    const rockColors = [0xB5651D, 0xA0522D, 0xCC6633, 0x8B4513];

    // Piliers de roche (mesas)
    for (let i = 0; i < 40; i++) {
        const pillar = new THREE.Group();
        const color = rockColors[Math.floor(Math.random() * rockColors.length)];
        const mat = new THREE.MeshLambertMaterial({ color });

        const h = 5 + Math.random() * 15;
        const w = 2 + Math.random() * 4;
        const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, w * 0.8), mat);
        base.position.y = h / 2 - 1;
        base.castShadow = true;
        pillar.add(base);

        // Étages érodés
        if (Math.random() > 0.4) {
            const ledge = new THREE.Mesh(
                new THREE.BoxGeometry(w + 1, 1, w * 0.8 + 1),
                new THREE.MeshLambertMaterial({ color: color + 0x111111 })
            );
            ledge.position.y = h * 0.4;
            pillar.add(ledge);
        }

        // Sommet plat (mesa)
        const top = new THREE.Mesh(new THREE.BoxGeometry(w + 0.5, 0.5, w * 0.8 + 0.5), mat);
        top.position.y = h - 1;
        pillar.add(top);

        pillar.position.set(randomSide(), -1, (i - 10) * 20 + (Math.random() - 0.5) * 10);
        scene.add(pillar);
        items.push(pillar);
    }

    // Petites roches au sol
    const smallRockMat = new THREE.MeshLambertMaterial({ color: 0x9A6830 });
    for (let i = 0; i < 50; i++) {
        const rock = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.5 + Math.random() * 0.8, 0),
            smallRockMat
        );
        rock.scale.y = 0.4 + Math.random() * 0.3;
        rock.rotation.set(Math.random(), Math.random(), 0);
        rock.position.set(
            randomSide() + (Math.random() - 0.5) * 10,
            -0.6,
            (Math.random() - 0.5) * 500
        );
        scene.add(rock);
        items.push(rock);
    }

    // Arche naturelle (rare, spectaculaire)
    for (let i = 0; i < 2; i++) {
        const arch = new THREE.Group();
        const archMat = new THREE.MeshLambertMaterial({ color: 0xB5651D });

        // Pilier gauche
        const pL = new THREE.Mesh(new THREE.BoxGeometry(3, 12, 3), archMat);
        pL.position.set(-5, 5, 0); arch.add(pL);
        // Pilier droit
        const pR = new THREE.Mesh(new THREE.BoxGeometry(3, 12, 3), archMat);
        pR.position.set(5, 5, 0); arch.add(pR);
        // Pont
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(13, 2, 3), archMat);
        bridge.position.set(0, 11, 0); arch.add(bridge);

        const side = i === 0 ? 1 : -1;
        arch.position.set(side * 35, -1, (i + 1) * 200);
        scene.add(arch);
        items.push(arch);
    }

    return items;
}
