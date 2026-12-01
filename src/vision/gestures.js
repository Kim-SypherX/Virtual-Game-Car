// =============================================================
// GÉOMÉTRIE DES GESTES — fonctions pures (testables sans caméra)
// =============================================================
import { clamp } from '../core/math.js';

const FINGERS = [
    [5, 6, 7, 8],
    [9, 10, 11, 12],
    [13, 14, 15, 16],
    [17, 18, 19, 20],
];

const sub = (a, b) => [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)];
function angleBetween(u, v) {
    const d = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
    const n = Math.hypot(...u) * Math.hypot(...v) || 1;
    return Math.acos(clamp(d / n, -1, 1));
}

/** Fermeture de la main 0 (ouverte) .. 1 (poing) à partir des angles des doigts */
export function handGrip(pts) {
    let total = 0;
    for (const [mcp, pip, dip, tip] of FINGERS) {
        const bend =
            angleBetween(sub(pts[mcp], pts[0]), sub(pts[pip], pts[mcp])) +
            angleBetween(sub(pts[pip], pts[mcp]), sub(pts[dip], pts[pip])) +
            angleBetween(sub(pts[dip], pts[pip]), sub(pts[tip], pts[dip]));
        total += clamp(bend / 3.6, 0, 1); // ~205° de flexion cumulée = poing
    }
    return total / FINGERS.length;
}

/** Centre de la paume (points stables même poing fermé) */
export function palmCenter(lm) {
    const ids = [0, 5, 9, 13, 17];
    let x = 0, y = 0;
    for (const i of ids) { x += lm[i].x; y += lm[i].y; }
    return { x: x / ids.length, y: y / ids.length };
}

/** Taille apparente de la paume en px (grandit quand la main avance) */
export function palmSize(lm, w, h) {
    const d = (a, b) => Math.hypot((lm[a].x - lm[b].x) * w, (lm[a].y - lm[b].y) * h);
    return (d(0, 9) + d(5, 17)) / 2;
}

/** Zone morte + courbe progressive : fin au centre, franc en butée */
export function shapeSteer(v, dead, max) {
    const a = Math.abs(v);
    if (a <= dead) return 0;
    const n = Math.min(1, (a - dead) / (max - dead));
    return Math.sign(v) * Math.pow(n, 1.3);
}

