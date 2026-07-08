import * as THREE from 'three';
import { ROAD, PHYSICS } from './config.js?v=20';

/* Araç: model kurulumu + sürüş fiziği.
   Durum (S, lat, speed...) bu sınıfın içindedir; dışarıya update() sonrası
   this.S / this.speed / this.lat üzerinden okunur. */
export class Car {
  constructor(scene, road){
    this.road = road;

    /* durum — araç dünya uzayında serbest hareket eder; yol yalnızca
       ilerleme (S) ve yoldan sapma (lat) için geriye izdüşürülür. */
    const p0 = road.sample(30, 0);
    this.wx = p0.x; this.wz = p0.z;   // dünya konumu
    this.yaw = p0.h;                  // gövde yönü (dünya)
    this.moveYaw = p0.h;              // hareket yönü (drift'te gövdeden sapar)
    this.speed = 0;                   // m/s

    this.S = 30;          // yol boyunca ilerleme (izdüşümden, chunk üretimi için)
    this.startS = this.S;
    this.lat = 0;         // yoldan yanal sapma (izdüşümden)
    this.steerVis = 0;    // yumuşatılmış direksiyon girdisi
    this.pitchExtra = 0;  // gaz/fren ağırlık transferi
    this.drift = 0;       // görsel drift miktarı (0..1)

    this.group = new THREE.Group();
    this.group.rotation.order = 'YXZ';
    this.#buildModel();
    scene.add(this.group);
  }

  /* Mercedes tarzı lüks sedan.
     Kabin gövdeden AYRI inşa edilir: alt gövde bel hizasında biter, üstüne
     cam kabin + gövde rengi tavan ve A/B/C direkleri oturur. Böylece camlar
     gerçek arabadaki gibi dışarıdan görünür. */
  #buildModel(){
    const car = this.group;
    const bodyMat   = new THREE.MeshPhongMaterial({color:0xc9cdd4, shininess:100, specular:0x9aa0a8}); // gümüş metalik
    const glassMat  = new THREE.MeshPhongMaterial({color:0x0f141c, shininess:150, specular:0x99aabb});
    const darkMat   = new THREE.MeshLambertMaterial({color:0x14121a});
    const chromeMat = new THREE.MeshPhongMaterial({color:0xd6d9de, shininess:150, specular:0xbbbbcc});

    /* küçük yardımcı: kutu parça ekle */
    const box = (w,h,d, mat, x,y,z, rx=0, ry=0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w,h,d), mat);
      m.position.set(x,y,z); m.rotation.x = rx; m.rotation.y = ry;
      car.add(m); return m;
    };

    /* ---- alt gövde: üç kutulu sedan profili, bel hizasında (y≈0.90) biter ----
       x: uzunluk (burun +x), y: yükseklik */
    const prof = new THREE.Shape();
    prof.moveTo(-2.30, 0.30);
    prof.lineTo(-2.36, 0.56);                // arka tampon
    prof.lineTo(-2.28, 0.84);                // bagaj kapağı kenarı
    prof.lineTo(-1.42, 0.90);                // bagaj üstü / bel çizgisi
    prof.lineTo( 1.18, 0.90);                // kaput arkası (bel çizgisi düz uzanır)
    prof.lineTo( 2.30, 0.74);                // uzun kaput, hafif eğim
    prof.lineTo( 2.44, 0.48);                // burun
    prof.lineTo( 2.38, 0.30);
    prof.closePath();
    const bodyGeo = new THREE.ExtrudeGeometry(prof,
      {depth:1.80, bevelEnabled:true, bevelThickness:.06, bevelSize:.06, bevelSegments:2, steps:1});
    bodyGeo.translate(0, 0, -0.90);          // genişliği ortala
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.rotation.y = Math.PI/2;         // burun -z yönüne baksın
    car.add(bodyMesh);

    /* ---- kabin: cam gövdeden dar ama TAMAMEN açıkta ---- */
    const gp = new THREE.Shape();
    gp.moveTo( 1.14, 0.90);                  // ön cam alt
    gp.lineTo( 0.52, 1.27);                  // ön cam üst
    gp.lineTo(-0.90, 1.27);                  // tavan arkası
    gp.lineTo(-1.38, 0.90);                  // arka cam alt
    gp.closePath();
    const glassGeo = new THREE.ExtrudeGeometry(gp, {depth:1.60, bevelEnabled:false, steps:1});
    glassGeo.translate(0, 0, -0.80);
    const glassMesh = new THREE.Mesh(glassGeo, glassMat);
    glassMesh.rotation.y = Math.PI/2;
    car.add(glassMesh);

    /* tavan paneli ve direkler (gövde rengi) — aralarında camlar görünür kalır */
    box(1.66,.055,1.50, bodyMat, 0, 1.285, 0.19);                    // tavan
    [-1,1].forEach(s=>{
      box(.06,.74,.09, bodyMat, s*0.79, 1.085, -0.83, 1.03, 0);     // A direği (ön cam kenarı)
      box(.05,.37,.08, bodyMat, s*0.80, 1.08,  0.15);               // B direği (kapılar arası)
      box(.07,.63,.10, bodyMat, s*0.79, 1.085,  1.14, -0.91, 0);    // C direği (arka cam kenarı)
    });

    /* ---- alt gövde detayları ---- */
    box(1.56,.14,4.30, darkMat, 0, .24, 0);                          // alt tabla
    box(1.70,.13,.14,  darkMat, 0, .36, -2.42);                     // ön tampon bandı
    box(1.70,.13,.14,  darkMat, 0, .38,  2.34);                     // arka tampon bandı
    box(1.40,.13,.06,  darkMat, 0, .33, -2.46);                     // ön alt hava girişi

    /* ---- Mercedes yüzü: krom çerçeveli ızgara + yıldız ---- */
    box(1.04,.34,.06, chromeMat, 0, .56, -2.44);                    // krom çerçeve
    box(0.94,.26,.06, darkMat,   0, .56, -2.46);                    // ızgara içi
    box(0.88,.025,.02, chromeMat, 0, .50, -2.50);                   // yatay krom çubuklar
    box(0.88,.025,.02, chromeMat, 0, .62, -2.50);
    const star = new THREE.Mesh(new THREE.CylinderGeometry(.055,.055,.03,12), chromeMat);
    star.rotation.x = Math.PI/2; star.position.set(0,.56,-2.52); car.add(star);

    /* ---- farlar: koyu lens + LED gündüz şeridi + projektör ---- */
    const ledMat = new THREE.MeshBasicMaterial({color:0xfff6d8}); ledMat.toneMapped = false;
    [-1,1].forEach(s=>{
      box(.44,.16,.08, glassMat, s*0.66, .63, -2.40, 0, -s*0.12);   // lens muhafazası
      box(.38,.03,.03, ledMat,   s*0.66, .685,-2.44, 0, -s*0.12);   // LED kaş
      box(.10,.07,.03, ledMat,   s*0.62, .60, -2.44, 0, -s*0.12);   // projektör
    });

    /* ---- stoplar: sarmalayan iki parça + aralarında krom şerit ---- */
    const tailGlowMat = new THREE.MeshBasicMaterial({color:0xff3326}); tailGlowMat.toneMapped = false;
    const tailDarkMat = new THREE.MeshLambertMaterial({color:0x6e1410});
    [-1,1].forEach(s=>{
      box(.46,.13,.05, tailDarkMat, s*0.58, .77, 2.33);             // stop gövdesi
      box(.42,.045,.02, tailGlowMat, s*0.58, .77, 2.36);            // yanan şerit
      box(.12,.13,.05, tailDarkMat, s*0.90, .77, 2.24, 0, s*0.55);  // köşeyi saran parça
    });
    box(0.70,.03,.02, chromeMat, 0, .77, 2.37);                     // bagaj krom şeridi

    /* ---- yan detaylar: aynalar, kapı kolları, egzozlar ---- */
    [-1,1].forEach(s=>{
      box(.10,.04,.06, bodyMat,  s*1.00, .93, -0.95);               // ayna kolu
      box(.16,.11,.07, bodyMat,  s*1.05, .96, -0.93);               // ayna gövdesi
      box(.02,.10,.06, glassMat, s*1.06, .96, -0.965);              // ayna camı
      box(.02,.035,.17, chromeMat, s*0.955, .80, -0.35);            // ön kapı kolu
      box(.02,.035,.17, chromeMat, s*0.955, .80,  0.75);            // arka kapı kolu
      box(.16,.09,.06, chromeMat, s*0.58, .32, 2.40);               // egzoz ucu
    });

    /* ---- tekerlekler: lastik + jant + göbek; ön grup direksiyonla döner ---- */
    this.wheels = []; this.frontWheels = [];
    const tireGeo = new THREE.CylinderGeometry(.35,.35,.28,18);
    const rimGeo  = new THREE.CylinderGeometry(.25,.25,.29,12);
    const capGeo  = new THREE.CylinderGeometry(.06,.06,.30,8);
    [[-0.82,-1.45,true],[0.82,-1.45,true],[-0.82,1.45,false],[0.82,1.45,false]]
    .forEach(([x,z,front])=>{
      const steer = new THREE.Group(); steer.position.set(x,.35,z); // direksiyon ekseni (yalnız yaw)
      const axle  = new THREE.Group();                              // dingil (yalnız spin)
      const tire = new THREE.Mesh(tireGeo, darkMat);   tire.rotation.z = Math.PI/2;
      const rim  = new THREE.Mesh(rimGeo,  chromeMat); rim.rotation.z  = Math.PI/2;
      const cap  = new THREE.Mesh(capGeo,  darkMat);   cap.rotation.z  = Math.PI/2;
      axle.add(tire, rim, cap); steer.add(axle); car.add(steer);
      this.wheels.push(axle);
      if(front) this.frontWheels.push(steer);
    });

    /* tüm parçalar gölge düşürsün */
    car.traverse(o=>{ if(o.isMesh) o.castShadow = true; });

    /* yumuşak degrade gölge: gerçek gölgenin altında ambient occlusion görevi görür */
    const sc = document.createElement('canvas'); sc.width = sc.height = 128;
    const sg = sc.getContext('2d');
    const grad = sg.createRadialGradient(64,64,8, 64,64,64);
    grad.addColorStop(0,'rgba(0,0,0,0.40)'); grad.addColorStop(1,'rgba(0,0,0,0)');
    sg.fillStyle = grad; sg.fillRect(0,0,128,128);
    const shadow = new THREE.Mesh(new THREE.PlaneGeometry(3.2,5.8),
      new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(sc), transparent:true, depthWrite:false}));
    shadow.rotation.x = -Math.PI/2;
    shadow.position.y = 0.03;
    car.add(shadow);
  }

  update(dt, input){
    const P = PHYSICS, ROAD_W = ROAD.WIDTH;

    const hb = input.handbrake && this.speed > 1;   // el freni yalnız hareket halinde etkili
    const onRoad = Math.abs(this.lat) < ROAD_W/2 - 0.6;   // geçen kareki izdüşümden

    /* hız */
    const maxSp = onRoad ? P.maxSpeedRoad : P.maxSpeedOffroad;
    if(hb) this.speed -= P.handbrakeDecel*dt;
    else if(input.up) this.speed += P.accel*dt;
    else if(input.down) this.speed -= P.brake*dt;
    else this.speed -= P.drag*dt;
    if(!onRoad) this.speed -= P.offroadDrag*dt;
    this.speed = Math.max(0, Math.min(this.speed, maxSp));

    /* direksiyon → yaw hızı. Gövde yönü (yaw) sürekli birikir (kendiliğinden
       ortalanmaz — bu yüzden viraja girip kırmazsan yoldan çıkarsın). */
    this.steerVis += (input.steer - this.steerVis) * Math.min(dt*P.steerSmooth, 1);
    const speedFactor = Math.min(this.speed/7, 1);             // durunca dönmez
    const steerAuth = P.steerAuthority * (hb ? P.handbrakeSteerMul : 1) / (1 + this.speed*P.steerFade);
    this.yaw += this.steerVis * steerAuth * speedFactor * dt;

    /* hareket yönü, tutuşla gövde yönüne yaklaşır; el freninde geride kalır = drift */
    const align = hb ? P.driftAlignHandbrake : (onRoad ? P.driftAlignRoad : P.driftAlignOffroad);
    let slip = this.yaw - this.moveYaw;
    slip = Math.max(-P.maxDriftAngle, Math.min(P.maxDriftAngle, slip));  // drift açısını sınırla
    this.moveYaw = this.yaw - slip;                            // sınırı uygula
    this.moveYaw += (this.yaw - this.moveYaw) * Math.min(dt*align, 1);

    /* dünya uzayında ilerle (hareket yönünde) */
    this.wx += Math.sin(this.moveYaw) * this.speed * dt;
    this.wz -= Math.cos(this.moveYaw) * this.speed * dt;

    /* yola izdüşür → ilerleme (S), yanal sapma (lat), zemin yüksekliği */
    this.road.extendTo(this.S + 200);
    const pr = this.road.project(this.wx, this.wz, this.S);
    this.S = pr.s; this.lat = pr.lat;

    /* görsel drift miktarı */
    const driftMag = Math.abs(slip) * Math.min(this.speed/10, 1);
    this.drift += (Math.min(driftMag, 1) - this.drift) * Math.min(dt*5, 1);

    /* yerleşim: dünya konumu + gövde yönü */
    const pF = this.road.sample(this.S+1.45, this.lat);
    const pR = this.road.sample(this.S-1.45, this.lat);
    this.group.position.set(this.wx, pr.y, this.wz);
    this.group.rotation.y = -this.yaw;

    /* ağırlık transferi: gazda burun kalkar, frende dalar */
    const pitchTarget = (input.up && this.speed < maxSp-1 ? 0.016 : 0)
                      - (input.down && this.speed > 1 ? 0.030 : 0);
    this.pitchExtra += (pitchTarget - this.pitchExtra) * Math.min(dt*4, 1);
    this.group.rotation.x = Math.atan2(pF.y-pR.y, 2.9) + this.pitchExtra;
    this.group.rotation.z = slip * 0.22;                       // hafif gövde yatması (az sallanma)

    /* tekerlekler: drift'te ön tekerler daha çok kırılır (karşı direksiyon hissi) */
    const spin = this.speed*dt/0.35;
    for(const w of this.wheels) w.rotation.x -= spin;
    const steerVisual = this.steerVis*0.45 + this.drift*Math.sign(slip || 1)*0.18;
    for(const w of this.frontWheels) w.rotation.y = -steerVisual;
  }

  /* kamera için: aracın baktığı yön (gövde) */
  get forward(){ return {x: Math.sin(this.yaw), z: -Math.cos(this.yaw)}; }
  /* kamera için: gerçek gidiş yönü — drift'te gövdeden sapar, kaymayı görünür kılar */
  get moveDir(){ return {x: Math.sin(this.moveYaw), z: -Math.cos(this.moveYaw)}; }

  get distanceKm(){ return (this.S - this.startS)/1000; }
  get speedKmh(){ return this.speed*3.6; }
  get speedRatio(){ return this.speed / PHYSICS.maxSpeedRoad; }
}
