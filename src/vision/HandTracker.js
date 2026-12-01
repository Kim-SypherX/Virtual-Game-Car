// =============================================================
// PILOTAGE AUX MAINS (MediaPipe HandLandmarker)
//
// Gestes :
//   - Volant    : inclinaison de la ligne entre les deux mains (ou position
//                 horizontale d'une seule main)
//   - Gaz       : fermer les poings — dosage PROGRESSIF (0..1)
//   - Frein     : ouvrir les mains
//   - Nitro     : pousser les poings vers la caméra (mouvement rapide vers
//                 l'avant, mesuré par rapport à une référence glissante :
//                 aucune calibration nécessaire)
//
// Robustesse :
//   - Fermeture de la main mesurée en 3D (angles des articulations sur les
//     worldLandmarks) : indépendante de l'orientation et de la distance
//   - Calibration au démarrage (angle neutre, poing fermé / main ouverte,
//     taille de la paume) — touche C pour recalibrer
//   - Filtres One-Euro sur l'angle, la fermeture et la taille
//   - Hystérésis sur le nitro, maintien en cas de perte d'une main
//   - « Volant virtuel » : on mémorise le centre du volant ; si une main
//     disparaît, l'autre continue de tourner autour de ce centre
//   - Toute l'image de la caméra est utilisée (aucune zone morte à l'écran)
// =============================================================
import { HandLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { setWebcamInput } from '../core/Input.js';
import { OneEuro } from '../core/OneEuro.js';
import { clamp, smoothstep } from '../core/math.js';
import { handGrip, palmCenter, palmSize, shapeSteer } from './gestures.js';

const WASM_URL = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm';
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

// --- Réglages ---
const DEAD_ZONE_DEG = 6;
const MAX_STEER_DEG = 42;
const ONE_HAND_DEAD = 0.18;
const HOLD_MS = 1400; // une main non vue depuis moins longtemps reste « connectée »
const WHEEL_MEMORY_MS = 8000; // durée de validité du centre du volant mémorisé
const NITRO_ON = 1.2; // taille de paume / référence glissante
const NITRO_OFF = 1.09;
const PALM_BASE_TAU = 2.5; // s : vitesse d'adaptation de la référence

const video = document.getElementById('webcam');
const canvas = document.getElementById('output_canvas');
const ctx = canvas.getContext('2d');

let landmarker = null;
let running = false;
let lastVideoTime = -1;

// --- Calibration (valeurs par défaut si l'utilisateur ne calibre pas) ---
const calib = {
    neutralDeg: 0,
    gripOpen: 0.15,
    gripClosed: 0.75,
};
const CALIB_STEPS = [
    { key: 'closed', text: 'Fermez les poings, volant droit', ms: 1500 },
    { key: 'open', text: 'Ouvrez grand les mains', ms: 1500 },
];
let calibStep = -1; // -1 = terminé
let calibStart = 0;
let calibSamples = [];
let calibDeadline = 0;

// --- État ---
const angleFilter = new OneEuro(1.2, 0.04);
const gripFilter = new OneEuro(2.0, 1.5);
const palmFilter = new OneEuro(1.5, 0.01);
const oneHandFilter = new OneEuro(1.5, 1.0);
let steering = 0;
let grip = 0;
let nitro = false;
let lastSeen = 0;
let lastProcess = 0;
let palmBase = 0; // taille de paume de référence (glissante), 0 = inconnue
// Volant virtuel : centre (coordonnées écran normalisées) mémorisé quand les 2 mains sont vues
const wheel = { cx: 0.5, cy: 0.5, t: -Infinity };
// Cadence de détection (affichée sur l'aperçu)
let fps = 0, fpsCount = 0, fpsT0 = 0;
// Emplacements suivis : 0 = main gauche à l'écran, 1 = main droite
const slots = [{ hand: null, seen: 0 }, { hand: null, seen: 0 }];
const alive = (slot, now) => slot.hand && now - slot.seen < HOLD_MS;
let view = { hands: [], angle: 0, palmRatio: 1, throttle: 0, brake: 0, virtual: false };

export async function initVision() {
    const fileset = await FilesetResolver.forVisionTasks(WASM_URL);
    const options = (delegate) => ({
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'VIDEO',
        numHands: 2,
        // Seuils BAS volontairement : un poing fermé fait chuter le score de
        // présence et MediaPipe « lâche » la main au-delà de ~0.3. Les fausses
        // détections sont filtrées ensuite (taille, doublons) et le
        // tremblement est absorbé par les filtres One-Euro.
        minHandDetectionConfidence: 0.25,
        minHandPresenceConfidence: 0.2,
        minTrackingConfidence: 0.2,
    });
    try {
        landmarker = await HandLandmarker.createFromOptions(fileset, options('GPU'));
    } catch (e) {
        console.warn('Délégué GPU indisponible, repli CPU', e);
        landmarker = await HandLandmarker.createFromOptions(fileset, options('CPU'));
    }
}

export async function startWebcam() {
    if (!landmarker || running) return;
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                // 640×480 suffit (le modèle travaille en 224 px) et double la cadence
                width: { ideal: 640 },
                height: { ideal: 480 },
                frameRate: { ideal: 60 },
                facingMode: 'user',
            },
        });
        video.srcObject = stream;
        await video.play();
    } catch (e) {
        console.error('Webcam inaccessible', e);
        drawMessage('Webcam inaccessible : vérifiez les autorisations', '#ff4444');
        return;
    }
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    // L'aperçu prend exactement le format de la caméra : rien n'est rogné
    const feed = video.parentElement;
    if (feed && video.videoWidth) feed.style.aspectRatio = `${video.videoWidth} / ${video.videoHeight}`;
    running = true;
    startCalibration();
    addEventListener('keydown', (e) => e.code === 'KeyC' && startCalibration());
    loop();
}

function loop() {
    if (!running) return;
    if (video.currentTime !== lastVideoTime) {
        lastVideoTime = video.currentTime;
        const now = performance.now();
        fpsCount++;
        if (now - fpsT0 > 1000) { fps = Math.round((fpsCount * 1000) / (now - fpsT0)); fpsCount = 0; fpsT0 = now; }
        const res = landmarker.detectForVideo(video, now);
        process(res, now);
        draw();
    }
    // Une détection par nouvelle image de la caméra quand c'est possible
    if (video.requestVideoFrameCallback) video.requestVideoFrameCallback(loop);
    else requestAnimationFrame(loop);
}

// ---------- Traitement ----------

/** Écarte les détections aberrantes et les doublons d'une même main */
function cleanDetections(hands, w) {
    let out = hands.filter((x) => x.palm > 12 && x.palm < w * 0.8);
    if (out.length >= 2) {
        const a = out[0], b = out[out.length - 1];
        if (Math.hypot(a.sx - b.sx, a.sy - b.sy) < 0.07) out = [a];
    }
    return out;
}

/** Range les mains détectées dans les emplacements gauche / droite */
function assignSlots(hands, now) {
    if (hands.length >= 2) {
        slots[0].hand = hands[0];
        slots[1].hand = hands[hands.length - 1];
        slots[0].seen = slots[1].seen = now;
        return;
    }
    if (hands.length !== 1) return;
    const h = hands[0];
    const a0 = alive(slots[0], now), a1 = alive(slots[1], now);
    let i;
    if (a0 && a1) i = Math.abs(h.sx - slots[0].hand.sx) <= Math.abs(h.sx - slots[1].hand.sx) ? 0 : 1;
    else if (a0) i = h.sx > slots[0].hand.sx + 0.15 ? 1 : 0;
    else if (a1) i = h.sx < slots[1].hand.sx - 0.15 ? 0 : 1;
    else i = h.sx < 0.5 ? 0 : 1;
    slots[i].hand = h;
    slots[i].seen = now;
}

function process(res, now) {
    const w = canvas.width, h = canvas.height;
    const lms = res.landmarks || [];
    const worlds = res.worldLandmarks || [];

    // Coordonnées écran en miroir (comme l'aperçu) ; jamais les labels Left/Right
    const detected = cleanDetections(lms.map((lm, i) => {
        const c = palmCenter(lm);
        return {
            lm,
            sx: 1 - c.x,
            sy: c.y,
            raw: c,
            grip: handGrip(worlds[i] && worlds[i].length === 21 ? worlds[i] : lm),
            palm: palmSize(lm, w, h),
        };
    }).sort((a, b) => a.sx - b.sx), w);

    assignSlots(detected, now);
    const live = slots.filter((sl) => alive(sl, now));
    const fresh = live.filter((sl) => sl.seen === now);
    for (const sl of slots) sl.hand && (sl.hand.stale = sl.seen !== now);
    view.hands = live.map((sl) => sl.hand);
    if (fresh.length) lastSeen = now;

    if (!live.length) {
        // Mains réellement perdues (plus de HOLD_MS) : roue libre
        steering *= 0.9;
        nitro = false;
        angleFilter.reset();
        gripFilter.reset();
        oneHandFilter.reset();
        palmFilter.reset();
        palmBase = 0;
        lastProcess = 0;
        view.throttle = 0;
        view.brake = 0;
        publish(false, 0, 0);
        return;
    }
    const hands = live.map((sl) => sl.hand);

    // --- Angle du volant ---
    view.virtual = false;
    const freshIdx = [0, 1].filter((i) => alive(slots[i], now) && slots[i].seen === now);
    if (freshIdx.length === 2) {
        const L = slots[0].hand, R = slots[1].hand;
        const dx = Math.max((R.sx - L.sx) * w, w * 0.12);
        const dy = (R.sy - L.sy) * h;
        setAngle((Math.atan2(dy, dx) * 180) / Math.PI, now);
        // Mémorise le centre du volant (lissé)
        const k = wheel.t > now - 500 ? 0.25 : 1;
        wheel.cx += ((L.sx + R.sx) / 2 - wheel.cx) * k;
        wheel.cy += ((L.sy + R.sy) / 2 - wheel.cy) * k;
        wheel.t = now;
        oneHandFilter.reset();
    } else if (freshIdx.length === 1 && now - wheel.t < WHEEL_MEMORY_MS) {
        // Une seule main vue : elle tourne autour du centre mémorisé
        const i = freshIdx[0];
        const H = slots[i].hand;
        let dx = (i === 0 ? wheel.cx - H.sx : H.sx - wheel.cx) * w;
        const dy = (i === 0 ? wheel.cy - H.sy : H.sy - wheel.cy) * h;
        dx = Math.max(dx, w * 0.06);
        setAngle((Math.atan2(dy, dx) * 180) / Math.PI, now);
        view.virtual = true;
        oneHandFilter.reset();
    } else if (freshIdx.length === 1 && live.length === 1) {
        // Jamais vu les deux mains : direction par la position horizontale
        const off = oneHandFilter.filter((hands[0].sx - 0.5) / 0.3, now);
        steering = shapeSteer(off, ONE_HAND_DEAD, 1);
        view.angle = steering * MAX_STEER_DEG + calib.neutralDeg;
        angleFilter.reset();
    }
    // Aucune main fraîche sur cette image : on garde le cap

    // --- Fermeture et poussée (dernière valeur connue pour une main masquée) ---
    const g = hands.reduce((s, x) => s + x.grip, 0) / hands.length;
    grip = gripFilter.filter(g, now);
    const palm = palmFilter.filter(hands.reduce((s, x) => s + x.palm, 0) / hands.length, now);
    const prevProcess = lastProcess;
    lastProcess = now;

    if (calibStep >= 0) {
        calibrate(now, hands, g, palm);
        publish(true, 0, 0);
        return;
    }

    // Seuils personnalisés issus de la calibration
    const open = calib.gripOpen, span = calib.gripClosed - calib.gripOpen;
    const throttle = smoothstep(open + span * 0.4, open + span * 0.8, grip);
    const brake = 1 - smoothstep(open + span * 0.1, open + span * 0.3, grip);

    // Nitro : la paume grossit nettement par rapport à sa taille habituelle.
    // La référence suit lentement la position de confort (pas pendant le nitro).
    const dtp = prevProcess ? Math.min((now - prevProcess) / 1000, 0.2) : 0;
    if (!palmBase) palmBase = palm;
    else if (!nitro) palmBase += (palm - palmBase) * (1 - Math.exp(-dtp / PALM_BASE_TAU));
    view.palmRatio = palm / palmBase;
    if (!nitro && throttle > 0.5 && view.palmRatio > NITRO_ON) nitro = true;
    else if (nitro && (view.palmRatio < NITRO_OFF || throttle < 0.25)) nitro = false;

    view.throttle = throttle;
    view.brake = brake;
    publish(true, throttle, brake);
}

function setAngle(rawDeg, now) {
    const deg = angleFilter.filter(rawDeg, now);
    view.angle = deg;
    steering = shapeSteer(deg - calib.neutralDeg, DEAD_ZONE_DEG, MAX_STEER_DEG);
}

function publish(hands, throttle, brake) {
    setWebcamInput({
        active: true,
        hands,
        steer: steering,
        throttle: nitro ? 1 : throttle,
        brake,
        nitro,
        calibrating: calibStep >= 0,
    });
}

// ---------- Calibration ----------

function startCalibration() {
    calibStep = 0;
    calibStart = 0;
    calibSamples = [];
    calibDeadline = performance.now() + 9000;
    nitro = false;
}

function calibrate(now, hands, g, palm) {
    // Abandon : on garde les valeurs actuelles (par défaut ou précédentes)
    if (now > calibDeadline) { calibStep = -1; return; }
    // Il faut voir les deux mains pour mesurer
    if (hands.length < 2) { calibStart = 0; calibSamples = []; return; }
    if (!calibStart) calibStart = now;
    calibSamples.push({ g, palm, angle: view.angle });
    if (now - calibStart < CALIB_STEPS[calibStep].ms) return;

    const avg = (k) => calibSamples.reduce((s, x) => s + x[k], 0) / calibSamples.length;
    if (CALIB_STEPS[calibStep].key === 'closed') {
        calib.gripClosed = avg('g');
        calib.neutralDeg = clamp(avg('angle'), -15, 15);
    } else {
        calib.gripOpen = avg('g');
        // Écart trop faible (gestes mal faits) : valeurs par défaut sûres
        if (calib.gripClosed - calib.gripOpen < 0.2) {
            calib.gripOpen = 0.15;
            calib.gripClosed = 0.75;
        }
    }
    calibStep++;
    calibStart = 0;
    calibSamples = [];
    if (calibStep >= CALIB_STEPS.length) calibStep = -1;
}

// ---------- Retour visuel ----------

function drawMessage(text, color, y = 0) {
    const w = canvas.width || 640;
    ctx.save();
    ctx.scale(-1, 1); // le canvas est en miroir : on « dé-miroite » le texte
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(-w, y, w, 40);
    ctx.fillStyle = color;
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(text, -w + 12, y + 27);
    ctx.restore();
}

/** Jauge verticale « poussée » : montre à quel point on est proche du nitro */
function drawNitroGauge(w, h) {
    const x = 14, top = 60, bh = h - 130; // à droite de l'écran (canvas en miroir)
    const v = clamp((view.palmRatio - 1) / (NITRO_ON - 1), 0, 1.3) / 1.3;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(x - 4, top - 4, 26, bh + 8);
    ctx.fillStyle = nitro ? '#ff5500' : v > 0.6 ? '#ffaa00' : '#00e5ff';
    ctx.fillRect(x, top + bh * (1 - v), 18, bh * v);
    // Seuil de déclenchement
    const ty = top + bh * (1 - 1 / 1.3);
    ctx.fillStyle = '#fff';
    ctx.fillRect(x - 6, ty - 2, 30, 4);
}

function draw() {
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    const hands = view.hands;
    const pedalColor = view.throttle > 0.05 ? '#00ff66' : view.brake > 0.5 ? '#ff3355' : '#ffcc00';

    for (const hand of hands) {
        ctx.globalAlpha = hand.stale ? 0.35 : 1; // main momentanément perdue
        // Squelette
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (const { start, end } of HandLandmarker.HAND_CONNECTIONS) {
            ctx.moveTo(hand.lm[start].x * w, hand.lm[start].y * h);
            ctx.lineTo(hand.lm[end].x * w, hand.lm[end].y * h);
        }
        ctx.stroke();
        ctx.fillStyle = '#00e5ff';
        for (const p of hand.lm) {
            ctx.beginPath();
            ctx.arc(p.x * w, p.y * h, 3, 0, Math.PI * 2);
            ctx.fill();
        }
        // Jauge de fermeture autour de la paume
        const cx = hand.raw.x * w, cy = hand.raw.y * h;
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(255,255,255,0.2)';
        ctx.beginPath();
        ctx.arc(cx, cy, 34, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = nitro ? '#ff5500' : pedalColor;
        ctx.beginPath();
        ctx.arc(cx, cy, 34, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(hand.grip, 0, 1));
        ctx.stroke();
    }

    ctx.globalAlpha = 1;

    // Volant virtuel : une main tourne autour du centre mémorisé
    if (view.virtual) {
        const cx = (1 - wheel.cx) * w, cy = wheel.cy * h; // repère non miroir du canvas
        const H = hands.find((x) => !x.stale) || hands[0];
        ctx.setLineDash([10, 8]);
        ctx.strokeStyle = '#ffa500';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(H.raw.x * w, H.raw.y * h);
        ctx.lineTo(cx, cy);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#ffa500';
        ctx.beginPath();
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
        ctx.fill();
    } else if (hands.length >= 2) {
        // Barre du volant entre les deux mains
        const L = hands[0].raw, R = hands[hands.length - 1].raw;
        ctx.strokeStyle = nitro ? '#ff5500' : '#ffa500';
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(L.x * w, L.y * h);
        ctx.lineTo(R.x * w, R.y * h);
        ctx.stroke();
    }

    // Cadre d'état
    ctx.lineWidth = 6;
    ctx.strokeStyle = hands.length >= 2 ? 'rgba(0,255,100,0.7)' : hands.length ? 'rgba(255,190,0,0.7)' : 'rgba(255,60,60,0.7)';
    ctx.strokeRect(3, 3, w - 6, h - 6);

    if (calibStep >= 0) {
        const step = CALIB_STEPS[calibStep];
        const p = calibStart ? clamp((performance.now() - calibStart) / step.ms, 0, 1) : 0;
        drawMessage(`CALIBRATION ${calibStep + 1}/2 · ${hands.length < 2 ? 'Montrez vos 2 mains' : step.text}`, '#00e5ff');
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(w - w * p, 40, w * p, 6); // progression (miroir : de droite à gauche = gauche à droite à l'écran)
        return;
    }

    if (hands.length) drawNitroGauge(w, h);

    let text, color;
    if (!hands.length) { text = '✋ Montrez vos deux mains'; color = '#ff4444'; }
    else if (view.virtual) { text = `1 main · volant virtuel ${Math.round(view.angle - calib.neutralDeg)}°`; color = '#ffbb00'; }
    else if (hands.length === 1) { text = '1 main · direction par position'; color = '#ffbb00'; }
    else {
        const dir = steering < -0.05 ? '⬅' : steering > 0.05 ? '➡' : '⬆';
        const ped = nitro ? 'NITRO 🔥' : view.throttle > 0.05 ? `GAZ ${Math.round(view.throttle * 100)}%` : view.brake > 0.5 ? 'FREIN' : 'ROUE LIBRE';
        text = `${dir} ${Math.round(view.angle - calib.neutralDeg)}° · ${ped}`;
        color = '#00ff66';
    }
    drawMessage(text, color);
    if (nitro) drawMessage('🔥 NITRO !', '#ff7a00', h - 40);
    // Cadence de détection (sous ~20 im/s le suivi devient fragile)
    ctx.save();
    ctx.scale(-1, 1);
    ctx.font = 'bold 16px sans-serif';
    ctx.fillStyle = fps && fps < 20 ? '#ff5555' : 'rgba(255,255,255,0.75)';
    // Affiché seulement quand la cadence pose problème
    if (fps && fps < 20) ctx.fillText(`${fps} im/s : éclairez mieux la pièce`, -w + 12, 64);
    ctx.restore();
}
