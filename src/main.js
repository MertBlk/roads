import * as THREE from 'three';
import { CAMERA } from './config.js?v=20';
import { Input } from './input.js?v=20';
import { Hud } from './hud.js?v=20';
import { WeatherPicker } from './picker.js?v=20';
import { Audio } from './audio.js?v=20';
import { PostFX } from './postfx.js?v=20';
import { Road } from './world/road.js?v=20';
import { Environment } from './world/environment.js?v=20';
import { Weather } from './world/weather.js?v=20';
import { ChunkManager } from './world/chunks.js?v=20';
import { Car } from './car.js?v=20';

console.log('%cSONSUZ YOL — build: dünya-sürüş + drift + gece-gündüz', 'color:#f2914e;font-weight:bold');

/* ============ temel sahne ============ */
const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, .1, 1200);
const renderer = new THREE.WebGLRenderer({antialias:true});
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;   // parlak yerlerde filmik yumuşama
document.body.appendChild(renderer.domElement);

const postfx = new PostFX(renderer, scene, camera);

addEventListener('resize', () => {
  camera.aspect = innerWidth/innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  postfx.setSize(innerWidth, innerHeight);
});

/* ============ oyun nesneleri ============ */
const input  = new Input();
const hud    = new Hud();
const env    = new Environment(scene);
const weather = new Weather(scene, env);
const road   = new Road();
road.extendTo(600);
const chunks = new ChunkManager(scene, road);
const car    = new Car(scene, road);
const picker = new WeatherPicker(weather);
const audio  = new Audio();

/* ============ döngü ============ */
const camTarget = new THREE.Vector3();
let last = performance.now();

function animate(now){
  requestAnimationFrame(animate);
  const dt = Math.min((now-last)/1000, 0.05); last = now;

  car.update(dt, input);
  road.extendTo(car.S + 400);
  chunks.update(car.S);

  /* kamera: aracın arkasında, gidiş yönünde — drift'te araç yana savrulunca görünür */
  const p = car.group.position, f = car.moveDir;
  camera.position.lerp(
    camTarget.set(p.x - f.x*CAMERA.back, p.y + CAMERA.height, p.z - f.z*CAMERA.back),
    Math.min(dt*CAMERA.follow, 1));
  camera.lookAt(p.x + f.x*CAMERA.lookAhead, p.y + 1.5, p.z + f.z*CAMERA.lookAhead);
  camera.fov = CAMERA.fovBase + car.speed*CAMERA.fovPerSpeed;   // hafif hız hissi
  camera.updateProjectionMatrix();

  weather.update(dt, camera.position);              // gün-gece + hava: güneş yönü ve renkler
  env.update(camera.position, car.group.position, dt);  // güneş/ay/ışık konumları
  hud.update(dt, car);
  audio.update(dt, {ratio: car.speedRatio, throttle: input.up, drift: car.drift, rain: weather.rainLevel});

  postfx.render(dt);
}
requestAnimationFrame(animate);
