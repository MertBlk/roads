import * as THREE from 'three';
import { DAY } from '../config.js?v=20';

/* Atmosfer = gün-gece döngüsü (temel) + hava durumu (modifikatör).
   - Gün-gece: günün saatine göre güneş yayı, gökyüzü paleti, ışık, yıldız/ay.
   - Hava durumu: bunun üstüne karartma / grileştirme / sis / yağmur bindirir.
   İkisi birleştirilip Environment'a tek noktadan uygulanır. */

const C = (r,g,b) => new THREE.Color(r,g,b);   // lineer renk
const lerp = (a,b,t) => a + (b-a)*t;
const clamp01 = x => x<0?0:x>1?1:x;
const smooth = (e0,e1,x) => { const t = clamp01((x-e0)/(e1-e0)); return t*t*(3-2*t); };

/* ---- gün-gece anahtar kareleri (açık gökyüzü temeli), t sırasına göre ---- */
const DAY_KEYS = [
  { t:0.00, skyTop:C(0.02,0.03,0.08), skyMid:C(0.04,0.05,0.12), skyLow:C(0.07,0.08,0.16),
    fog:C(0.03,0.04,0.09), fogNear:20, fogFar:300, dir:C(0.45,0.55,0.80), dirInt:0.28,
    hemiSky:C(0.10,0.13,0.22), hemiGround:C(0.03,0.04,0.07), hemiInt:0.55, sun:C(0.80,0.85,1.0), cloud:C(0.10,0.12,0.20) },
  { t:0.24, skyTop:C(0.16,0.14,0.30), skyMid:C(0.55,0.32,0.42), skyLow:C(1.00,0.62,0.42),
    fog:C(0.35,0.26,0.34), fogNear:40, fogFar:420, dir:C(1.00,0.72,0.50), dirInt:1.0,
    hemiSky:C(0.50,0.42,0.60), hemiGround:C(0.20,0.15,0.20), hemiInt:0.95, sun:C(1.00,0.82,0.60), cloud:C(0.95,0.70,0.60) },
  { t:0.40, skyTop:C(0.16,0.28,0.52), skyMid:C(0.36,0.52,0.78), skyLow:C(0.72,0.82,0.95),
    fog:C(0.55,0.66,0.82), fogNear:60, fogFar:620, dir:C(1.00,0.96,0.86), dirInt:1.5,
    hemiSky:C(0.55,0.68,0.90), hemiGround:C(0.30,0.32,0.30), hemiInt:1.1, sun:C(1.00,0.98,0.90), cloud:C(0.95,0.97,1.00) },
  { t:0.50, skyTop:C(0.18,0.34,0.62), skyMid:C(0.40,0.58,0.85), skyLow:C(0.80,0.88,0.98),
    fog:C(0.62,0.72,0.86), fogNear:70, fogFar:700, dir:C(1.00,0.99,0.95), dirInt:1.7,
    hemiSky:C(0.60,0.72,0.95), hemiGround:C(0.34,0.36,0.32), hemiInt:1.15, sun:C(1.00,1.00,0.98), cloud:C(1.00,1.00,1.00) },
  { t:0.72, skyTop:C(0.13,0.08,0.22), skyMid:C(0.45,0.22,0.40), skyLow:C(0.98,0.55,0.30),
    fog:C(0.24,0.16,0.32), fogNear:60, fogFar:520, dir:C(1.00,0.69,0.44), dirInt:1.4,
    hemiSky:C(0.54,0.42,0.69), hemiGround:C(0.18,0.12,0.23), hemiInt:1.05, sun:C(1.00,0.85,0.63), cloud:C(0.95,0.79,0.66) },
  { t:0.85, skyTop:C(0.05,0.05,0.13), skyMid:C(0.18,0.12,0.26), skyLow:C(0.40,0.20,0.30),
    fog:C(0.10,0.09,0.18), fogNear:35, fogFar:380, dir:C(0.60,0.50,0.60), dirInt:0.6,
    hemiSky:C(0.24,0.22,0.36), hemiGround:C(0.08,0.07,0.12), hemiInt:0.7, sun:C(1.00,0.70,0.55), cloud:C(0.40,0.30,0.40) },
];

/* geçerli gün-gece durumu için yeniden kullanılan tampon */
function blankDay(){
  return { skyTop:C(0,0,0), skyMid:C(0,0,0), skyLow:C(0,0,0), fog:C(0,0,0), fogNear:0, fogFar:0,
           dir:C(0,0,0), dirInt:0, hemiSky:C(0,0,0), hemiGround:C(0,0,0), hemiInt:0, sun:C(0,0,0), cloud:C(0,0,0) };
}

/* t (0..1) için gün-gece anahtar karelerini sarmalı olarak harmanla */
function sampleDay(t, out){
  const K = DAY_KEYS, n = K.length;
  let i = 0; while(i < n-1 && K[i+1].t <= t) i++;
  const a = K[i], b = K[(i+1)%n];
  const span = (b.t - a.t + 1) % 1 || 1;
  const f = smooth(0, 1, ((t - a.t + 1) % 1) / span);
  out.skyTop.copy(a.skyTop).lerp(b.skyTop, f);
  out.skyMid.copy(a.skyMid).lerp(b.skyMid, f);
  out.skyLow.copy(a.skyLow).lerp(b.skyLow, f);
  out.fog.copy(a.fog).lerp(b.fog, f);
  out.dir.copy(a.dir).lerp(b.dir, f);
  out.hemiSky.copy(a.hemiSky).lerp(b.hemiSky, f);
  out.hemiGround.copy(a.hemiGround).lerp(b.hemiGround, f);
  out.sun.copy(a.sun).lerp(b.sun, f);
  out.cloud.copy(a.cloud).lerp(b.cloud, f);
  out.fogNear = lerp(a.fogNear, b.fogNear, f);
  out.fogFar  = lerp(a.fogFar,  b.fogFar,  f);
  out.dirInt  = lerp(a.dirInt,  b.dirInt,  f);
  out.hemiInt = lerp(a.hemiInt, b.hemiInt, f);
}

/* ---- hava durumu modifikatörleri (temelin üstüne biner) ---- */
const PRESETS = {
  clear:  { label:'Açık',      dimMul:1.00, grayAmt:0.00, grayCol:C(0.50,0.50,0.55), nearMul:1.0, farMul:1.00, sunOcc:0.0, cloudOp:0.45, rain:0.0, weight:3.0 },
  cloudy: { label:'Bulutlu',   dimMul:0.72, grayAmt:0.55, grayCol:C(0.45,0.46,0.50), nearMul:0.9, farMul:0.80, sunOcc:0.7, cloudOp:0.95, rain:0.0, weight:2.2 },
  rain:   { label:'Yağmurlu',  dimMul:0.50, grayAmt:0.70, grayCol:C(0.30,0.32,0.36), nearMul:0.6, farMul:0.45, sunOcc:1.0, cloudOp:1.00, rain:1.0, weight:1.6 },
  foggy:  { label:'Sisli',     dimMul:0.70, grayAmt:0.85, grayCol:C(0.70,0.70,0.72), nearMul:0.3, farMul:0.22, sunOcc:0.85,cloudOp:0.60, rain:0.0, weight:1.2 },
};

/* menü için seçenek listesi: Dinamik + her sabit durum */
export const WEATHER_OPTIONS = [
  {key:'dynamic', label:'Dinamik'},
  ...Object.entries(PRESETS).map(([key,p]) => ({key, label:p.label})),
];

export class Weather {
  constructor(scene, env){
    this.env = env;
    this.mode = 'dynamic';
    this.labelEl = document.getElementById('weather');

    /* gün-gece durumu */
    this.t = DAY.startT;
    this.day = blankDay();

    /* hava durumu: geçerli (yumuşatılan) modifikatörler */
    const p0 = PRESETS.clear;
    this.m = { dimMul:p0.dimMul, grayAmt:p0.grayAmt, grayCol:p0.grayCol.clone(),
               nearMul:p0.nearMul, farMul:p0.farMul, sunOcc:p0.sunOcc, cloudOp:p0.cloudOp, rain:p0.rain };
    this.targetKey = 'clear';
    this.target = p0;
    this.timer = 0;
    this.holdTime = 24;
    this.#setLabel(p0.label);

    this.rain = new Rain(scene);
    this._sunDir = new THREE.Vector3();
  }

  get rainLevel(){ return this.m.rain; }

  #setLabel(text){ if(this.labelEl) this.labelEl.textContent = text; }

  setMode(key){
    if(key === 'dynamic'){
      this.mode = 'dynamic'; this.timer = 0; this.holdTime = 20 + Math.random()*16;
    } else if(PRESETS[key]){
      this.mode = 'fixed'; this.targetKey = key; this.target = PRESETS[key];
      this.#setLabel(this.target.label);
    }
  }

  #pickNext(){
    const keys = Object.keys(PRESETS).filter(k => k !== this.targetKey);
    let total = 0; for(const k of keys) total += PRESETS[k].weight;
    let r = Math.random()*total;
    for(const k of keys){ r -= PRESETS[k].weight; if(r <= 0) return k; }
    return keys[keys.length-1];
  }

  update(dt, cameraPos){
    /* gün-gece ilerlemesi */
    this.t = (this.t + dt/DAY.lengthSec) % 1;
    sampleDay(this.t, this.day);

    /* güneş yayı: t'ye göre yükseklik ve yön */
    const sh = Math.sin((this.t - 0.25) * Math.PI*2);   // yükseklik: gündoğumu 0, öğle +1, günbatımı 0, gece -1
    const az = this.t * Math.PI*2;
    this._sunDir.set(Math.sin(az)*0.5, sh, -0.62).normalize();
    this.env.setSunDir(this._sunDir);

    /* hava durumu hedefini seç (dinamik mod) */
    if(this.mode === 'dynamic'){
      this.timer += dt;
      if(this.timer >= this.holdTime){
        this.timer = 0; this.holdTime = 20 + Math.random()*16;
        this.targetKey = this.#pickNext(); this.target = PRESETS[this.targetKey];
        this.#setLabel(this.target.label);
      }
    }

    /* modifikatörleri hedefe doğru yumuşat */
    const k = 1 - Math.exp(-dt*0.4), m = this.m, T = this.target;
    m.dimMul  = lerp(m.dimMul,  T.dimMul,  k);
    m.grayAmt = lerp(m.grayAmt, T.grayAmt, k);
    m.grayCol.lerp(T.grayCol, k);
    m.nearMul = lerp(m.nearMul, T.nearMul, k);
    m.farMul  = lerp(m.farMul,  T.farMul,  k);
    m.sunOcc  = lerp(m.sunOcc,  T.sunOcc,  k);
    m.cloudOp = lerp(m.cloudOp, T.cloudOp, k);
    m.rain    = lerp(m.rain,    T.rain,    k);

    this.#compose(sh);
    this.rain.update(dt, cameraPos, m.rain);
  }

  /* gün-gece temeli + hava modifikatörlerini birleştirip Environment'a uygula */
  #compose(sh){
    const e = this.env, D = this.day, m = this.m;
    const nf = smooth(0.05, -0.15, sh);                 // gece faktörü (0 gündüz, 1 gece)
    const dayBright = clamp01(0.12 + 0.95*Math.max(0, sh+0.1));  // gri hedefi geceleri kararsın
    const gt = m.grayCol.clone().multiplyScalar(dayBright);

    /* gökyüzü + sis: temeli gri hedefe doğru harmanla */
    e.skyMat.uniforms.uTop.value.copy(D.skyTop).lerp(gt, m.grayAmt);
    e.skyMat.uniforms.uMid.value.copy(D.skyMid).lerp(gt, m.grayAmt);
    e.skyMat.uniforms.uLow.value.copy(D.skyLow).lerp(gt, m.grayAmt);
    e.fog.color.copy(D.fog).lerp(gt, m.grayAmt*0.85);
    e.fog.near = D.fogNear * m.nearMul;
    e.fog.far  = D.fogFar  * m.farMul;

    /* ışıklar: hava durumu karartır */
    e.dirLight.color.copy(D.dir);  e.dirLight.intensity = D.dirInt * m.dimMul;
    e.hemiLight.color.copy(D.hemiSky); e.hemiLight.groundColor.copy(D.hemiGround);
    e.hemiLight.intensity = D.hemiInt * (0.6 + 0.4*m.dimMul);

    /* güneş: ufkun üstündeyken ve bulut örtmüyorken görünür */
    const above = smooth(-0.02, 0.10, sh);
    e.sunMat.color.copy(D.sun); e.sunMat.opacity = above * (1 - m.sunOcc);

    /* ay + yıldızlar: gece belirir, ağır havada solar */
    e.moonMat.opacity = nf * (1 - m.sunOcc*0.6);
    e.starMat.opacity = nf * (1 - m.grayAmt*0.9) * 0.9;

    /* bulutlar */
    e.cloudMat.color.copy(D.cloud).lerp(gt, m.grayAmt);
    e.cloudMat.opacity = m.cloudOp;
  }
}

/* Yağmur: kamerayı takip eden bir kutu içinde düşen kısa dikey çizgiler. */
class Rain {
  constructor(scene){
    this.N = 1600;
    this.halfW = 34; this.H = 44; this.len = 0.9; this.fall = 46; this.slant = 0.18;

    const pos = new Float32Array(this.N*2*3);
    for(let i=0;i<this.N;i++) this.#respawn(pos, i, Math.random()*this.H - this.H/2);

    this.geo = new THREE.BufferGeometry();
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.LineBasicMaterial({color:0xaac2dc, transparent:true, opacity:0.0, fog:true});
    this.mesh = new THREE.LineSegments(this.geo, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  #respawn(pos, i, y){
    const o = i*6;
    const x = (Math.random()*2-1)*this.halfW;
    const z = (Math.random()*2-1)*this.halfW;
    pos[o]   = x;              pos[o+1] = y;            pos[o+2] = z;
    pos[o+3] = x + this.slant; pos[o+4] = y + this.len; pos[o+5] = z + this.slant;
  }

  update(dt, cameraPos, intensity){
    this.mesh.visible = intensity > 0.02;
    if(!this.mesh.visible) return;

    this.mat.opacity = 0.15 + 0.45*intensity;
    this.mesh.position.copy(cameraPos);

    const pos = this.geo.attributes.position.array;
    const dy = this.fall*dt, dx = this.slant*this.fall*dt/this.len;
    const active = Math.floor(this.N * intensity);
    const bottom = -this.H/2;
    for(let i=0;i<active;i++){
      const o = i*6;
      pos[o+1] -= dy; pos[o+4] -= dy;
      pos[o]   += dx; pos[o+3] += dx;
      if(pos[o+1] < bottom) this.#respawn(pos, i, this.H/2);
    }
    this.geo.setDrawRange(0, active*2);
    this.geo.attributes.position.needsUpdate = true;
  }
}
