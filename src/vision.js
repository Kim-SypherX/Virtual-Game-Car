import { HandLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

// Cet objet exportera les commandes pour que notre jeu 3D puisse les lire
export const GameInputs = {
    steering: 0,
    accelerating: false,
    braking: false,
    nitro: false
};

let handLandmarker = undefined;
let webcamRunning = false;
let lastVideoTime = -1;

// --- LISSAGE ET ZONES DE SAISIE ---
let smoothedSteering = 0;
const DEAD_ZONE_DEG = 8;      // ±8° autour de l'horizontale = volant parfaitement droit
const MAX_STEER_DEG = 55;     // Angle d'inclinaison pour braquer à fond
let lastHandsDetectedTime = 0;
let lastTwoHandsTime = 0;
const HANDS_LOST_TIMEOUT = 600;
let lastPedalState = { accel: false, brake: false };

// --- VERROUILLAGE DU VOLANT ---
let isSteeringEngaged = false;
let debugInfo = { leftCenter: null, rightCenter: null, rawAngle: 0, state: "", leftDist: 0, rightDist: 0 };

// Récupération des éléments HTML
const video = document.getElementById("webcam");
const canvasElement = document.getElementById("output_canvas");
const canvasCtx = canvasElement.getContext("2d");
const enableWebcamButton = document.getElementById("enableWebcamButton");
const steeringWheelUI = document.getElementById("steering-wheel");
const pedalStatusUI = document.getElementById("pedal-status");

export async function initVision() {
    const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm"
    );

    handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
            delegate: "GPU"
        },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.15, // TRÈS bas pour forcer la détection des poings fermés
        minHandPresenceConfidence: 0.15,
        minTrackingConfidence: 0.15
    });

    enableWebcamButton.addEventListener("click", enableCam);
    enableWebcamButton.innerText = "Activer Caméra & Jouer";
}

function enableCam(event) {
    if (!handLandmarker) return;
    webcamRunning = true;
    enableWebcamButton.classList.add("removed");

    const constraints = {
        video: {
            width: { ideal: 1280, min: 640 },
            height: { ideal: 720, min: 480 },
            facingMode: "user",
            // Désactiver les traitements auto du navigateur qui rendent l'image floue
            noiseSuppression: { ideal: false },
            autoGainControl: { ideal: false },
            exposureMode: { ideal: "continuous" }
        }
    };
    navigator.mediaDevices.getUserMedia(constraints).then((stream) => {
        video.srcObject = stream;
        video.addEventListener("loadeddata", () => {
            // Set canvas size once when video loads
            canvasElement.width = video.videoWidth;
            canvasElement.height = video.videoHeight;
            predictWebcam();
        });
    });
}

function predictWebcam() {

    let startTimeMs = performance.now();
    if (lastVideoTime !== video.currentTime) {
        lastVideoTime = video.currentTime;
        const results = handLandmarker.detectForVideo(video, startTimeMs);
        processHandData(results);
        drawResults(results);
    }

    if (webcamRunning) {
        window.requestAnimationFrame(predictWebcam);
    }
}

function getHandCenter(hand) {
    const points = [hand[0], hand[5], hand[9], hand[13], hand[17]];
    let sumX = 0, sumY = 0;
    for (const p of points) {
        sumX += p.x;
        sumY += p.y;
    }
    return { x: sumX / points.length, y: sumY / points.length };
}

function countCurledFingers(hand) {
    let count = 0;
    const fingers = [[8, 6], [12, 10], [16, 14], [20, 18]];
    const wrist = hand[0];
    for (const [tipIdx, pipIdx] of fingers) {
        const tip = hand[tipIdx];
        const pip = hand[pipIdx];
        const tipDist = Math.sqrt(Math.pow(tip.x - wrist.x, 2) + Math.pow(tip.y - wrist.y, 2));
        const pipDist = Math.sqrt(Math.pow(pip.x - wrist.x, 2) + Math.pow(pip.y - wrist.y, 2));
        if (tipDist < pipDist * 1.1) count++;
    }
    return count;
}

function processHandData(results) {
    const now = performance.now();
    const w = canvasElement.width || 640;
    const h = canvasElement.height || 480;

    // Reset debug info
    debugInfo.leftCenter = null;
    debugInfo.rightCenter = null;

    const hands = results.landmarks || [];

    if (hands.length > 0) {
        lastHandsDetectedTime = now;
        isSteeringEngaged = true;

        // Travailler en coordonnées écran miroir (sx = 1 - x) pour correspondre
        // exactement à l'aperçu webcam et ne jamais dépendre des labels Left/Right
        // (qui s'inversent selon les versions de MediaPipe et sur les poings fermés).
        const tracked = hands.map((lm) => {
            const raw = getHandCenter(lm);
            return { lm, raw, sx: 1 - raw.x, sy: raw.y };
        });

        let rawSteering = 0;
        let angleDeg = 0;

        if (tracked.length >= 2) {
            lastTwoHandsTime = now;
            // Trier par position écran : gauche (sx petit) -> droite (sx grand)
            tracked.sort((a, b) => a.sx - b.sx);
            const left = tracked[0];
            const right = tracked[tracked.length - 1];
            debugInfo.leftCenter = left.raw;
            debugInfo.rightCenter = right.raw;

            // Angle géométrique réel en pixels : dx est TOUJOURS >= 0 (jamais de saut ±180°)
            const dx = Math.max((right.sx - left.sx) * w, w * 0.12);
            const dy = (right.sy - left.sy) * h;
            angleDeg = Math.atan2(dy, dx) * (180 / Math.PI);
            debugInfo.rawAngle = angleDeg;

            // Zone morte généreuse autour de 0° pour rouler facilement tout droit
            const absDeg = Math.abs(angleDeg);
            if (absDeg <= DEAD_ZONE_DEG) {
                rawSteering = 0;
            } else {
                const norm = Math.min(1, (absDeg - DEAD_ZONE_DEG) / (MAX_STEER_DEG - DEAD_ZONE_DEG));
                // Courbe progressive : fin près du centre, réactif en grand braquage
                rawSteering = Math.sign(angleDeg) * Math.pow(norm, 1.25);
            }
        } else {
            // Une seule main détectée
            const only = tracked[0];
            if (only.sx < 0.5) debugInfo.leftCenter = only.raw;
            else debugInfo.rightCenter = only.raw;

            if (now - lastTwoHandsTime < 350) {
                // Micro-perte d'une des deux mains : on stabilise en douceur sans à-coup
                rawSteering = smoothedSteering * 0.7;
            } else {
                // Conduite volontaire à une main : gauche/droite par position horizontale à l'écran
                const offset = (only.sx - 0.5) / 0.32;
                if (Math.abs(offset) <= 0.22) {
                    rawSteering = 0;
                } else {
                    const norm = Math.min(1, (Math.abs(offset) - 0.22) / 0.78);
                    rawSteering = Math.sign(offset) * Math.pow(norm, 1.25);
                }
            }
            debugInfo.rawAngle = rawSteering * MAX_STEER_DEG;
        }

        const diff = Math.abs(rawSteering - smoothedSteering);
        const smooth = diff > 0.35 ? 0.32 : 0.18;
        smoothedSteering = smoothedSteering + (rawSteering - smoothedSteering) * smooth;
        if (Math.abs(smoothedSteering) < 0.01 && rawSteering === 0) smoothedSteering = 0;
        debugInfo.state = "DRIVING";

        // --- PÉDALES ---
        let totalCurled = 0;
        for (const t of tracked) totalCurled += countCurledFingers(t.lm);

        const accelThreshold = tracked.length >= 2 ? 5 : 3;
        const nitroThreshold = tracked.length >= 2 ? 7 : 4;

        if (totalCurled >= nitroThreshold) {
            GameInputs.braking = false;
            GameInputs.accelerating = true;
            GameInputs.nitro = true;
            lastPedalState = { accel: true, brake: false };
            pedalStatusUI.textContent = "NITRO 🔥";
            pedalStatusUI.className = "pedal-status accel";
            pedalStatusUI.style.color = "#ff4400";
            pedalStatusUI.style.textShadow = "0 0 20px #ff4400";
        } else if (totalCurled >= accelThreshold) {
            GameInputs.braking = false;
            GameInputs.accelerating = true;
            GameInputs.nitro = false;
            lastPedalState = { accel: true, brake: false };
            pedalStatusUI.textContent = "ACCÉLÉRATION";
            pedalStatusUI.className = "pedal-status accel";
            pedalStatusUI.style.color = "";
            pedalStatusUI.style.textShadow = "";
        } else if (totalCurled <= 2) {
            GameInputs.braking = true;
            GameInputs.accelerating = false;
            GameInputs.nitro = false;
            lastPedalState = { accel: false, brake: true };
            pedalStatusUI.textContent = "FREIN";
            pedalStatusUI.className = "pedal-status brake";
            pedalStatusUI.style.color = "";
            pedalStatusUI.style.textShadow = "";
        } else {
            GameInputs.accelerating = lastPedalState.accel;
            GameInputs.braking = lastPedalState.brake;
            GameInputs.nitro = false;
        }

        GameInputs.steering = smoothedSteering;
        steeringWheelUI.style.transform = `rotate(${smoothedSteering * 60}deg)`;

    } else {
        // --- MAINS PERDUES ---
        const timeSinceLost = now - lastHandsDetectedTime;

        if (timeSinceLost < HANDS_LOST_TIMEOUT && lastHandsDetectedTime > 0) {
            smoothedSteering *= 0.97;
            GameInputs.steering = smoothedSteering;
            steeringWheelUI.style.transform = `rotate(${smoothedSteering * 60}deg)`;
        } else {
            isSteeringEngaged = false;
            smoothedSteering *= 0.92;
            GameInputs.steering = smoothedSteering;
            GameInputs.accelerating = false;
            GameInputs.braking = false;
            lastPedalState = { accel: false, brake: false };
            steeringWheelUI.style.transform = `rotate(${smoothedSteering * 60}deg)`;
            pedalStatusUI.textContent = "MAINS NON DÉTECTÉES";
            pedalStatusUI.className = "pedal-status";
            debugInfo.state = "NO HANDS";
        }
    }
}

function drawResults(results) {
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);

    const w = canvasElement.width;
    const h = canvasElement.height;

    // --- 1. BORDURE DE FEEDBACK (toute la zone de la caméra) ---
    if (isSteeringEngaged) {
        // Vert lumineux = conduite active
        canvasCtx.strokeStyle = "rgba(0, 255, 100, 0.6)";
        canvasCtx.lineWidth = 4;
        canvasCtx.strokeRect(2, 2, w - 4, h - 4);
    } else if (results.landmarks && results.landmarks.length > 0) {
        // Orange = mains détectées mais pas encore engagé (ne devrait plus arriver)
        canvasCtx.strokeStyle = "rgba(255, 165, 0, 0.5)";
        canvasCtx.lineWidth = 3;
        canvasCtx.strokeRect(2, 2, w - 4, h - 4);
    }

    // --- 2. DESSINER LES POINTS DES MAINS DÉTECTÉES ---
    if (results.landmarks && results.landmarks.length > 0) {
        for (let i = 0; i < results.landmarks.length; i++) {
            const hand = results.landmarks[i];
            const center = getHandCenter(hand);
            const cx = center.x * w;
            const cy = center.y * h;
            
            // Point central lumineux
            canvasCtx.beginPath();
            canvasCtx.arc(cx, cy, 12, 0, 2 * Math.PI);
            canvasCtx.fillStyle = isSteeringEngaged ? "rgba(0, 255, 100, 0.8)" : "rgba(0, 200, 255, 0.8)";
            canvasCtx.fill();
            canvasCtx.lineWidth = 2;
            canvasCtx.strokeStyle = "white";
            canvasCtx.stroke();
        }
    }

    // --- 3. LIGNE ENTRE LES MAINS SI 2 MAINS ---
    if (results.landmarks && results.landmarks.length === 2 && isSteeringEngaged) {
        const leftC = debugInfo.leftCenter;
        const rightC = debugInfo.rightCenter;

        if (leftC && rightC) {
            const lx = leftC.x * w;
            const ly = leftC.y * h;
            const rx = rightC.x * w;
            const ry = rightC.y * h;

            canvasCtx.beginPath();
            canvasCtx.moveTo(lx, ly);
            canvasCtx.lineTo(rx, ry);
            canvasCtx.strokeStyle = "#FFA500";
            canvasCtx.lineWidth = 6;
            canvasCtx.stroke();
        }
    }

    // --- 4. TEXTE STATUS ---
    canvasCtx.save();
    canvasCtx.scale(-1, 1);
    
    if (isSteeringEngaged) {
        const dir = smoothedSteering < -0.05 ? "⬅️ GAUCHE" : smoothedSteering > 0.05 ? "➡️ DROITE" : "⬆️ DROIT";
        canvasCtx.fillStyle = "#00FF66";
        canvasCtx.font = "bold 16px sans-serif";
        canvasCtx.fillText(`VOLANT ACTIF · ${dir}`, -w + 8, 25);
    } else if (results.landmarks && results.landmarks.length > 0) {
        canvasCtx.fillStyle = "#FFBB00";
        canvasCtx.font = "bold 16px sans-serif";
        canvasCtx.fillText("DÉTECTION EN COURS...", -w + 8, 25);
    } else {
        canvasCtx.fillStyle = "#FF4444";
        canvasCtx.font = "bold 16px sans-serif";
        canvasCtx.fillText("✋ MONTREZ VOS MAINS", -w + 8, 25);
    }
    
    canvasCtx.restore();
    canvasCtx.restore();
}
