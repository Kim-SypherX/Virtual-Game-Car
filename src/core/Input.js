// =============================================================
// ENTRÉES UNIFIÉES — clavier, manette et webcam alimentent la même
// interface analogique. Convention : steer -1 (gauche) .. +1 (droite),
// throttle / brake 0..1, nitro booléen.
// Priorité : clavier actif > manette active > webcam.
// =============================================================
import { damp } from './math.js';

export const Input = {
    steer: 0,
    throttle: 0,
    brake: 0,
    nitro: false,
    source: 'aucune', // 'clavier' | 'manette' | 'webcam' | 'aucune'
    manualThrottle: 0, // accélérateur réellement actionné (départ de course)
    keys: '', // touches de conduite reçues par le navigateur (diagnostic)
    autoGas: localStorage.getItem('vcg-autogas') !== '0', // clavier : accélère tout seul (T)
};

let keyboardUsed = false;

// --- Source webcam (écrite par vision/HandTracker.js) ---
export const webcamState = {
    active: false, // webcam lancée
    hands: false, // mains visibles
    steer: 0,
    throttle: 0,
    brake: 0,
    nitro: false,
};

export function setWebcamInput(values) {
    Object.assign(webcamState, values);
}

// --- Clavier ---
const keys = new Set();
const GAME_KEYS = new Set([
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'KeyA', 'KeyQ', 'KeyD', 'KeyW', 'KeyZ', 'KeyS',
    'Space', 'ShiftLeft', 'ShiftRight',
]);
const keyboardListeners = [];
export const onKeyboardUse = (cb) => keyboardListeners.push(cb);

const autoGasListeners = [];
export const onAutoGasChange = (cb) => autoGasListeners.push(cb);
export function toggleAutoGas() {
    Input.autoGas = !Input.autoGas;
    localStorage.setItem('vcg-autogas', Input.autoGas ? '1' : '0');
    autoGasListeners.forEach((cb) => cb(Input.autoGas));
}

addEventListener('keydown', (e) => {
    if (e.code === 'KeyT' && !e.repeat) toggleAutoGas();
    if (!GAME_KEYS.has(e.code)) return;
    e.preventDefault();
    keyboardUsed = true;
    keys.add(e.code);
    keyboardListeners.forEach((cb) => cb());
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const has = (...codes) => codes.some((c) => keys.has(c));

function keyLabels() {
    let out = '';
    if (has('ArrowLeft', 'KeyA', 'KeyQ')) out += '←';
    if (has('ArrowUp', 'KeyW', 'KeyZ')) out += '↑';
    if (has('ArrowDown', 'KeyS')) out += '↓';
    if (has('ArrowRight', 'KeyD')) out += '→';
    if (has('Space', 'ShiftLeft', 'ShiftRight')) out += ' ␣';
    return out;
}
let kbSteer = 0;

function readKeyboard(dt) {
    const target = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA', 'KeyQ') ? 1 : 0);
    // Rampe douce : le clavier simule un volant analogique
    kbSteer += (target - kbSteer) * damp(target === 0 ? 12 : 7, dt);
    if (target === 0 && Math.abs(kbSteer) < 0.01) kbSteer = 0;

    const nitro = has('Space', 'ShiftLeft', 'ShiftRight');
    const throttle = nitro || has('ArrowUp', 'KeyW', 'KeyZ') ? 1 : 0;
    const brake = has('ArrowDown', 'KeyS') ? 1 : 0;
    const active = target !== 0 || kbSteer !== 0 || throttle > 0 || brake > 0;
    return { active, steer: kbSteer, throttle, brake, nitro };
}

// --- Manette (Gamepad API) ---
const STICK_DEAD = 0.12;

function readGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const gp of pads) {
        if (!gp || !gp.connected) continue;
        const x = gp.axes[0] || 0;
        const ax = Math.abs(x);
        const steer = ax < STICK_DEAD ? 0 : Math.sign(x) * Math.pow((ax - STICK_DEAD) / (1 - STICK_DEAD), 1.4);
        const throttle = Math.max(gp.buttons[7]?.value || 0, gp.buttons[0]?.pressed ? 1 : 0);
        const brake = Math.max(gp.buttons[6]?.value || 0, gp.buttons[1]?.pressed ? 1 : 0);
        const nitro = !!(gp.buttons[5]?.pressed || gp.buttons[2]?.pressed);
        const active = steer !== 0 || throttle > 0.02 || brake > 0.02 || nitro;
        return { active, steer, throttle, brake, nitro };
    }
    return null;
}

function apply(v, source) {
    Input.steer = v.steer;
    Input.throttle = v.nitro ? 1 : v.throttle;
    Input.brake = v.brake;
    Input.nitro = v.nitro;
    Input.source = source;
}

const NEUTRAL = { steer: 0, throttle: 0, brake: 0, nitro: false };

/** À appeler une fois par frame avant la simulation */
export function updateInput(dt) {
    const kb = readKeyboard(dt);
    const gp = readGamepad();
    if (kb.active) apply(kb, 'clavier');
    else if (gp?.active) apply(gp, 'manette');
    else if (webcamState.active) apply(webcamState, 'webcam');
    else apply(NEUTRAL, keyboardUsed ? 'clavier' : Input.source);

    Input.keys = keyLabels();
    Input.manualThrottle = Input.throttle;
    // Accélérateur automatique : seules ← → (et ↓ pour freiner) sont nécessaires
    if (Input.autoGas && keyboardUsed && Input.source === 'clavier' && !webcamState.active && !Input.brake) Input.throttle = 1;
}
