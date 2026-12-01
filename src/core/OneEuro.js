// =============================================================
// Filtre One-Euro (Casiez et al., 2012) — standard du suivi de mains :
// très lisse quand le signal est stable, quasi sans retard quand il bouge.
//   minCutoff : lissage au repos (Hz, plus bas = plus lisse)
//   beta      : réactivité aux mouvements rapides
// =============================================================
const alpha = (cutoff, dt) => {
    const tau = 1 / (2 * Math.PI * cutoff);
    return 1 / (1 + tau / dt);
};

export class OneEuro {
    constructor(minCutoff = 1, beta = 0, dCutoff = 1) {
        this.minCutoff = minCutoff;
        this.beta = beta;
        this.dCutoff = dCutoff;
        this.reset();
    }

    reset(value = null) {
        this.x = value;
        this.dx = 0;
        this.t = null;
    }

    filter(value, tMs) {
        if (this.x === null || this.t === null) {
            this.x = value;
            this.t = tMs;
            return value;
        }
        const dt = Math.max((tMs - this.t) / 1000, 1e-3);
        this.t = tMs;
        const rawDx = (value - this.x) / dt;
        this.dx += (rawDx - this.dx) * alpha(this.dCutoff, dt);
        const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
        this.x += (value - this.x) * alpha(cutoff, dt);
        return this.x;
    }
}
