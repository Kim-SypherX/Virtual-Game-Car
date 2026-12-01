import './style.css';
import { Game } from './Game.js';
import { onKeyboardUse } from './core/Input.js';
import { initVision, startWebcam } from './vision/HandTracker.js';

// Démarrage immédiat du jeu (clavier et manette fonctionnent sans attendre l'IA)
window.game = new Game(document.getElementById('game-container'));

const camBtn = document.getElementById('enableWebcamButton');
const kbBtn = document.getElementById('keyboardButton');
const feed = document.querySelector('.camera-feed');

function keyboardMode() {
    if (camBtn.classList.contains('removed')) return;
    camBtn.classList.add('removed');
    kbBtn.classList.add('removed');
    feed.classList.add('is-keyboard');
}

kbBtn.addEventListener('click', keyboardMode);
onKeyboardUse(keyboardMode);

camBtn.textContent = "Chargement de l'IA...";
camBtn.disabled = true;
camBtn.addEventListener('click', () => {
    camBtn.classList.add('removed');
    kbBtn.classList.add('removed');
    startWebcam();
});

// Chargement de MediaPipe en arrière-plan
initVision()
    .then(() => {
        camBtn.textContent = 'Activer Caméra & Jouer';
        camBtn.disabled = false;
    })
    .catch((err) => {
        console.error('Erreur de chargement MediaPipe:', err);
        camBtn.textContent = 'IA indisponible';
    });
