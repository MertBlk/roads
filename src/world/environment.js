import * as THREE from 'three';

/* Gökyüzü, güneş, ay, yıldızlar, uzak dağ silüetleri, bulutlar ve ışıklar.
   Hepsi kamerayı takip eden fon katmanıdır. Renkler/yoğunluklar ve güneş yönü
   Weather (gün-gece + hava durumu) tarafından sürülür. */
export class Environment {
  constructor(scene){
    this.fog = new THREE.Fog(0x3d2a52, 60, 520);
    scene.fog = this.fog;
    this.sunDir = new THREE.Vector3(0.4, 0.5, -0.7).normalize();

    /* gökyüzü: degrade küre — renkler uniform, gün-gece/hava ile değişir */
    const skyGeo = new THREE.SphereGeometry(900, 24, 16);
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite:false, fog:false,
      uniforms:{
        uTop:{value:new THREE.Color(0.13,0.08,0.22)},
        uMid:{value:new THREE.Color(0.45,0.22,0.40)},
        uLow:{value:new THREE.Color(0.98,0.55,0.30)},
      },
      vertexShader:`varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}`,
      fragmentShader:`
        varying vec3 vP;
        uniform vec3 uTop, uMid, uLow;
        void main(){
          float h = normalize(vP).y;
          vec3 c = h > 0.18 ? mix(uMid, uTop, smoothstep(0.18,0.75,h))
                            : mix(uLow, uMid, smoothstep(-0.05,0.18,h));
          gl_FragColor = vec4(c,1.0);
        }`
    });
    this.sky = new THREE.Mesh(skyGeo, this.skyMat);
    scene.add(this.sky);

    /* güneş — ufkun altına inince söner */
    this.sunMat = new THREE.MeshBasicMaterial({color:0xffd9a0, fog:false, toneMapped:false, transparent:true, opacity:1});
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(26, 16, 16), this.sunMat);
    scene.add(this.sun);

    /* ay — geceleri güneşin karşı yönünde belirir */
    this.moonMat = new THREE.MeshBasicMaterial({color:0xcdd6e6, fog:false, toneMapped:false, transparent:true, opacity:0});
    this.moon = new THREE.Mesh(new THREE.SphereGeometry(18, 16, 16), this.moonMat);
    scene.add(this.moon);

    /* yıldızlar — gökyüzü kubbesinin üst yarısına serpiştirilmiş noktalar */
    const starN = 560, sp = new Float32Array(starN*3);
    for(let i=0;i<starN;i++){
      const cosPh = 0.12 + 0.88*Math.random();          // yalnız ufkun üstü
      const sinPh = Math.sqrt(1-cosPh*cosPh), th = Math.random()*Math.PI*2, r = 858;
      sp[i*3] = r*sinPh*Math.cos(th); sp[i*3+1] = r*cosPh; sp[i*3+2] = r*sinPh*Math.sin(th);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(sp,3));
    this.starMat = new THREE.PointsMaterial({color:0xf4f6ff, size:1.9, sizeAttenuation:false,
      transparent:true, opacity:0, depthWrite:false, fog:false, toneMapped:false});
    this.stars = new THREE.Points(starGeo, this.starMat);
    scene.add(this.stars);

    /* uzak dağ silüetleri */
    this.backdrop = new THREE.Group();
    scene.add(this.backdrop);
    const mtnMatA = new THREE.MeshBasicMaterial({color:0x2b1c40, fog:false, toneMapped:false});
    const mtnMatB = new THREE.MeshBasicMaterial({color:0x412a52, fog:false, toneMapped:false});
    for(let i=0;i<26;i++){
      const a = i/26*Math.PI*2 + (i%3)*0.09;
      const r = 620 + (i%5)*75;
      const h = 95 + (i*37)%130;
      const m = new THREE.Mesh(new THREE.ConeGeometry(130+(i%4)*50, h, 5), i%2?mtnMatA:mtnMatB);
      m.position.set(Math.cos(a)*r, h/2-45, Math.sin(a)*r);
      m.rotation.y = i*1.3;
      this.backdrop.add(m);
    }

    /* bulutlar — tek paylaşılan materyal */
    this.cloudMat = new THREE.MeshBasicMaterial({color:0xf3c9a8, fog:false, transparent:true, opacity:.8, toneMapped:false});
    for(let i=0;i<14;i++){
      const c = new THREE.Group();
      const n = 3 + (i%3);
      for(let k=0;k<n;k++){
        const s = 13 + (i*7+k*13)%18;
        const b = new THREE.Mesh(new THREE.SphereGeometry(s,7,5), this.cloudMat);
        b.position.set(k*s*1.1 - n*s*.5, (k%2)*4, (k*5)%7 - 3);
        b.scale.y = .42;
        c.add(b);
      }
      const a = i/14*Math.PI*2, r = 340 + (i%4)*95;
      c.position.set(Math.cos(a)*r, 135+(i%5)*32, Math.sin(a)*r);
      this.backdrop.add(c);
    }

    /* ışıklar */
    this.hemiLight = new THREE.HemisphereLight(0x8a6bb0, 0x2e1f3a, 1.05);
    scene.add(this.hemiLight);
    const dir = new THREE.DirectionalLight(0xffb070, 1.5);
    dir.castShadow = true;
    dir.shadow.mapSize.set(2048, 2048);
    dir.shadow.bias = -0.0006;
    const sc = dir.shadow.camera;             // gölge kamerası arabanın etrafını kapsar
    sc.left = -30; sc.right = 30; sc.top = 30; sc.bottom = -30;
    sc.near = 1; sc.far = 200;
    scene.add(dir, dir.target);
    this.dirLight = dir;
  }

  /* Weather güneş/ay yönünü buradan verir */
  setSunDir(v){ this.sunDir.copy(v); }

  update(cameraPos, carPos, dt){
    this.sky.position.copy(cameraPos);
    this.backdrop.position.set(cameraPos.x, 0, cameraPos.z);
    this.backdrop.rotation.y += dt*0.0025;   // bulutlar/dağlar çok yavaş kayar
    this.stars.position.copy(cameraPos);

    /* güneş ve ay: gök kubbesi üzerinde, yönleri gün-gece döngüsünden gelir */
    const d = this.sunDir;
    this.sun.position.set(cameraPos.x + d.x*720, cameraPos.y + d.y*720, cameraPos.z + d.z*720);
    this.moon.position.set(cameraPos.x - d.x*720, cameraPos.y - d.y*720, cameraPos.z - d.z*720);

    /* yönlü ışık güneşi izler ama gece fazla alçalmasın (ay ışığı yukarıdan) */
    const ly = Math.max(d.y, 0.22);
    this.dirLight.position.set(carPos.x + d.x*80, carPos.y + ly*80, carPos.z + d.z*80);
    this.dirLight.target.position.copy(carPos);
  }
}
