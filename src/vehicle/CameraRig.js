// =============================================================
// CAMÉRA DE POURSUITE — suit le tracé (virages, collines) avec un
// ressort amorti, élargit le champ avec la vitesse, tremble au choc,
// hors piste et sous nitro.
// =============================================================
import * as THREE from 'three';
import { point, height } from '../world/Track.js';
import { damp, clamp } from '../core/math.js';
import { TOP_MAX_SPEED } from './VehiclePhysics.js';

const _desired = new THREE.Vector3();
const _look = new THREE.Vector3();

export class CameraRig {
    constructor(camera) {
        this.camera = camera;
        this.look = new THREE.Vector3(0, 1, 20);
        this.shake = 0;
        camera.position.set(0, 6.5, -14);
    }

    snap(phys) {
        this.update(10, phys);
    }

    update(dt, phys) {
        const cam = this.camera;
        const { s, lat } = phys;
        const back = 13 + clamp(phys.speed / TOP_MAX_SPEED, 0, 1.3) * 2.5;

        point(s - back, lat * 0.6, _desired, height(s - back) + 5.4);
        point(s + 20, lat * 0.35, _look, height(s + 20) + 0.2);

        cam.position.lerp(_desired, damp(7, dt));
        this.look.lerp(_look, damp(10, dt));

        // Tremblements
        const target =
            (phys.crash > 0 ? 0.45 : 0) +
            (phys.offroad ? 0.12 + phys.speed / 1500 : 0) +
            (phys.scrape ? 0.15 : 0) +
            (phys.turboActive ? 0.07 : 0) +
            Math.max(0, phys.speed - 150) / 2500;
        this.shake += (target - this.shake) * damp(8, dt);
        if (this.shake > 0.002) {
            cam.position.x += (Math.random() - 0.5) * this.shake;
            cam.position.y += (Math.random() - 0.5) * this.shake;
        }
        cam.lookAt(this.look);

        // FOV : effet de vitesse, plus marqué sous nitro
        const speedFov = 65 + Math.min(phys.speed / TOP_MAX_SPEED, 1) * 12;
        const targetFov = phys.turboActive ? 92 : speedFov;
        cam.fov += (targetFov - cam.fov) * damp(4, dt);
        cam.updateProjectionMatrix();
    }
}
