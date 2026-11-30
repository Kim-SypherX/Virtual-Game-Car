// =============================================================
// COMMANDES CLAVIER — repli quand la webcam n'est pas utilisée
// ←/→ (ou Q/D, A/D) : volant · ↑ / Z / W : accélérer
// ↓ / S : freiner · Espace / Maj : nitro
// =============================================================
import { GameInputs } from './vision.js';

const keys = new Set();
const camBtn = document.getElementById('enableWebcamButton');
const kbBtn = document.getElementById('keyboardButton');
const wheel = document.getElementById('steering-wheel');
const pedal = document.getElementById('pedal-status');
const feed = document.querySelector('.camera-feed');

let kbMode = false;
let steer = 0;
let lastFrame = 0;

const GAME_KEYS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyQ', 'KeyD', 'KeyW', 'KeyZ', 'KeyS', 'Space', 'ShiftLeft', 'ShiftRight'];

export function enableKeyboard() {
  if (kbMode) return;
  kbMode = true;
  camBtn?.classList.add('removed');
  kbBtn?.classList.add('removed');
  feed?.classList.add('is-keyboard');
  lastFrame = performance.now();
  requestAnimationFrame(loop);
}

kbBtn?.addEventListener('click', enableKeyboard);
// Si la webcam est choisie, le clavier se désactive
camBtn?.addEventListener('click', () => { kbBtn?.classList.add('removed'); });

addEventListener('keydown', (e) => {
  if (!GAME_KEYS.includes(e.code)) return;
  e.preventDefault();
  keys.add(e.code);
  // Démarrage automatique au clavier si la webcam n'a pas été lancée
  if (!kbMode && camBtn && !camBtn.classList.contains('removed')) enableKeyboard();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

function loop(now) {
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;
  const has = (...k) => k.some((c) => keys.has(c));
  // Convention game.js (caméra vers +Z) : négatif = gauche (+X), positif = droite (-X)
  const target = (has('ArrowRight', 'KeyD') ? 1 : 0) - (has('ArrowLeft', 'KeyA', 'KeyQ') ? 1 : 0);
  steer += (target - steer) * (1 - Math.exp(-10 * dt));
  if (Math.abs(steer) < 0.01 && target === 0) steer = 0;

  GameInputs.steering = steer;
  GameInputs.nitro = has('Space', 'ShiftLeft', 'ShiftRight');
  GameInputs.accelerating = GameInputs.nitro || has('ArrowUp', 'KeyW', 'KeyZ');
  GameInputs.braking = !GameInputs.accelerating && has('ArrowDown', 'KeyS');

  if (wheel) wheel.style.transform = `rotate(${steer * 60}deg)`;
  if (pedal) {
    const label = GameInputs.nitro ? 'NITRO 🔥' : GameInputs.accelerating ? 'ACCÉLÉRATION' : GameInputs.braking ? 'FREIN' : 'CLAVIER ⌨️';
    if (pedal.textContent !== label) {
      pedal.textContent = label;
      pedal.className = `pedal-status ${GameInputs.braking ? 'brake' : GameInputs.accelerating ? 'accel' : ''}`;
    }
  }
  requestAnimationFrame(loop);
}

