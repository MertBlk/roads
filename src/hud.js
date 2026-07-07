/* Hız/mesafe göstergesi — DOM'a saniyede ~10 kez dokunur, her karede değil. */
export class Hud {
  #t = 0;
  constructor(){
    this.speedEl = document.getElementById('speed');
    this.distEl  = document.getElementById('dist');
    this.helpEl  = document.getElementById('help');
  }

  update(dt, car){
    this.#t += dt;
    if(this.#t > 0.1){
      this.#t = 0;
      this.speedEl.innerHTML = Math.round(car.speedKmh) + '<span> km/s</span>';
      this.distEl.textContent = car.distanceKm.toFixed(1) + ' km';
    }
    if(car.distanceKm > 0.09) this.helpEl.style.opacity = 0;
  }
}
