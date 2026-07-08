/* Hız/mesafe göstergesi — dairesel gösterge + sayısal okuma.
   DOM'a saniyede ~10 kez dokunur, her karede değil. */
const GAUGE_C = 364.4;   // 2πr, r=58

export class Hud {
  #t = 0;
  constructor(){
    this.speedEl = document.getElementById('speed');
    this.distEl  = document.getElementById('dist');
    this.gaugeFg = document.getElementById('gaugeFg');
  }

  update(dt, car){
    this.#t += dt;
    if(this.#t > 0.1){
      this.#t = 0;
      this.speedEl.textContent = Math.round(car.speedKmh);
      this.distEl.textContent  = car.distanceKm.toFixed(1) + ' km';
      const frac = Math.max(0, Math.min(car.speedRatio, 1));
      this.gaugeFg.style.strokeDashoffset = GAUGE_C * (1 - frac);
    }
  }
}
