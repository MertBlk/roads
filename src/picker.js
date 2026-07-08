import { WEATHER_OPTIONS } from './world/weather.js?v=20';

/* HUD içindeki hava durumu seçici: hız göstergesinin altında durur,
   tıklanınca havayı anında (yumuşak geçişle) değiştirir. */
export class WeatherPicker {
  constructor(weather){
    this.weather = weather;
    this.selected = 'dynamic';

    const wrap = document.getElementById('weatherOpts');
    for(const opt of WEATHER_OPTIONS){
      const b = document.createElement('button');
      b.className = 'opt' + (opt.key === this.selected ? ' sel' : '');
      b.textContent = opt.label;
      b.addEventListener('click', () => {
        this.selected = opt.key;
        this.weather.setMode(opt.key);
        wrap.querySelectorAll('.opt').forEach(x => x.classList.remove('sel'));
        b.classList.add('sel');
        b.blur();   // odak kalmasın — Boşluk el frenini tetiklesin, düğmeyi değil
      });
      wrap.appendChild(b);
    }
  }
}
