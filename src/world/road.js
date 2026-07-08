import { ROAD } from '../config.js?v=20';
import { mulberry } from '../utils.js?v=20';

/* Yol merkez çizgisi: ileriye doğru tembelce üretilir ve saklanır (bir kez üretilen
   nokta değişmez, bu yüzden chunk'lar tutarlı kalır). Eğrilik rastgele "viraj olayları"
   ile üretilir: düz kesimler, hafif/orta kıvrımlar ve ara sıra keskin virajlar. */
export class Road {
  #pts = [];   // {x,z,y,h}  h = yön açısı
  #genS = 0; #genX = 0; #genZ = 0; #genH = 0;

  /* eğrilik durumu (viraj olayları) — her oturumda farklı yol için rastgele tohum */
  #rng = mulberry((Math.random()*4294967296) >>> 0);
  #curCurv = 0;      // o anki uygulanan eğrilik (rad/m)
  #targetCurv = 0;   // hedeflenen eğrilik
  #segLeft = 24;     // sonraki viraj kararına kalan mesafe (m)

  #elev(s){ return 7*Math.sin(s*0.0043+2.1) + 4*Math.sin(s*0.0017) + 2*Math.sin(s*0.011+0.8); }

  /* yeni bir yol kesimi seç: tür (düz/hafif/orta/keskin), yön ve uzunluk */
  #newSegment(){
    const r = this.#rng();
    const sign = this.#rng() < 0.5 ? -1 : 1;
    let mag, len;
    if(r < 0.28){        mag = 0;                              len = 40 + this.#rng()*90; }  // düz
    else if(r < 0.60){   mag = 0.004 + this.#rng()*0.004;     len = 60 + this.#rng()*100; } // hafif
    else if(r < 0.83){   mag = 0.010 + this.#rng()*0.007;     len = 40 + this.#rng()*55; }  // orta
    else {               mag = 0.020 + this.#rng()*0.011;     len = 24 + this.#rng()*30; }  // keskin
    this.#targetCurv = sign * mag;
    this.#segLeft = len;
  }

  /* s mesafesine kadar merkez çizgisini üret */
  extendTo(s){
    const DS = ROAD.DS;
    while(this.#genS <= s + DS){
      this.#pts.push({x:this.#genX, z:this.#genZ, y:this.#elev(this.#genS), h:this.#genH});

      if(this.#segLeft <= 0) this.#newSegment();
      this.#segLeft -= DS;
      this.#curCurv += (this.#targetCurv - this.#curCurv) * 0.22;  // hedefe yumuşak geçiş (kink yok)

      this.#genH += this.#curCurv*DS;
      this.#genX += Math.sin(this.#genH)*DS;
      this.#genZ -= Math.cos(this.#genH)*DS;
      this.#genS += DS;
    }
  }

  /* (s, yanal ofset) → dünya konumu ve yön açısı */
  sample(s, lat){
    const DS = ROAD.DS, pts = this.#pts;
    const f = Math.max(s,0)/DS, i = Math.min(Math.floor(f), pts.length-2), t = f-i;
    const a = pts[i], b = pts[i+1];
    const x = a.x+(b.x-a.x)*t, z = a.z+(b.z-a.z)*t, y = a.y+(b.y-a.y)*t;
    const h = a.h+(b.h-a.h)*t;
    return {x: x + Math.cos(h)*lat, y, z: z + Math.sin(h)*lat, h};
  }

  /* dünya konumunu (wx,wz) merkez çizgisine izdüşür.
     sHint çevresinde yerel arama yapar → {s, lat, y, h}.
     lat işareti sample() ile tutarlıdır: sample(s,lat) ≈ (wx,wz). */
  project(wx, wz, sHint){
    const DS = ROAD.DS, pts = this.#pts, n = pts.length;
    const i0 = Math.floor(Math.max(sHint,0)/DS);
    const iMin = Math.max(0, i0-8), iMax = Math.min(n-2, i0+14);
    let best = Infinity, bs = sHint, bl = 0, by = 0, bh = 0;
    for(let i=iMin; i<=iMax; i++){
      const a = pts[i], b = pts[i+1];
      const sx = b.x-a.x, sz = b.z-a.z;
      const len2 = sx*sx + sz*sz || 1e-6;
      let t = ((wx-a.x)*sx + (wz-a.z)*sz) / len2;
      t = t<0?0:t>1?1:t;
      const fx = a.x+sx*t, fz = a.z+sz*t;
      const dx = wx-fx, dz = wz-fz, d2 = dx*dx + dz*dz;
      if(d2 < best){
        best = d2;
        const h = a.h+(b.h-a.h)*t;
        bs = (i+t)*DS;
        bl = dx*Math.cos(h) + dz*Math.sin(h);   // işaretli yanal mesafe
        by = a.y+(b.y-a.y)*t;
        bh = h;
      }
    }
    return {s: bs, lat: bl, y: by, h: bh};
  }
}
