import { initVision } from './vision.js';
import { initGame } from './game.js';
import './keyboard.js';

// Démarrage immédiat du jeu 3D (le clavier fonctionne sans attendre le chargement de l'IA)
initGame();

const enableWebcamButton = document.getElementById("enableWebcamButton");
enableWebcamButton.innerText = "Chargement de l'IA...";
enableWebcamButton.disabled = true;

// Chargement de MediaPipe en arrière-plan pour le pilotage webcam
initVision().then(() => {
  console.log("MediaPipe est prêt !");
  enableWebcamButton.disabled = false;
}).catch(err => {
  console.error("Erreur de chargement MediaPipe:", err);
  enableWebcamButton.innerText = "IA indisponible";
  enableWebcamButton.disabled = true;
});
