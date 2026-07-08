import * as THREE from 'three';
import { ROAD } from '../config.js?v=20';
import { mulberry } from '../utils.js?v=20';

/* Gerçekçi asfalt dokusu: koyu asfalt + gren + çatlaklar + lastik izi bantları + şeritler */
function makeRoadTexture(){
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#2b292e'; g.fillRect(0,0,256,512);                    // koyu asfalt

  // agrega greni
  for(let i=0;i<3000;i++){
    const v = Math.random();
    g.fillStyle = v<0.5 ? `rgba(255,255,255,${Math.random()*0.05})`
                        : `rgba(0,0,0,${Math.random()*0.14})`;
    g.fillRect(Math.random()*256, Math.random()*512, 1.6, 1.6);
  }
  // lastik izi bantları (tekerlerin geçtiği koyu şeritler)
  for(const cx of [96, 160]){
    const grad = g.createLinearGradient(cx-24,0,cx+24,0);
    grad.addColorStop(0,'rgba(0,0,0,0)'); grad.addColorStop(0.5,'rgba(0,0,0,0.22)'); grad.addColorStop(1,'rgba(0,0,0,0)');
    g.fillStyle = grad; g.fillRect(cx-24,0,48,512);
  }
  // ince çatlaklar
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 1;
  for(let i=0;i<7;i++){
    g.beginPath(); let x = Math.random()*256, y = Math.random()*512; g.moveTo(x,y);
    for(let k=0;k<5;k++){ x += (Math.random()-0.5)*40; y += 20+Math.random()*40; g.lineTo(x,y); }
    g.stroke();
  }
  // kenar çizgileri (soluk gri — bloom'a takılıp parlamasın)
  g.fillStyle = '#8a857a'; g.fillRect(12,0,6,512); g.fillRect(238,0,6,512);
  // orta kesikli sarı çizgi
  g.fillStyle = '#e0b53e';
  for(let y=0;y<512;y+=170) g.fillRect(122,y,12,95);

  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;                                                    // eğik açıda keskinlik
  return t;
}

/* Çimen billboard dokusu: şeffaf zemin üzerinde dikey yeşil çim bıçakları */
function makeGrassTexture(){
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.clearRect(0,0,64,64);
  for(let i=0;i<20;i++){
    const x = 3 + Math.random()*58, h = 24 + Math.random()*28, w = 2.4 + Math.random()*2.8;
    const sway = (Math.random()-0.5)*9;
    const grad = g.createLinearGradient(0,64,0,64-h);
    grad.addColorStop(0,'#3c5626'); grad.addColorStop(1,'#6d8b48');   // muted çim (araziyle uyumlu)
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(x, 64);
    g.quadraticCurveTo(x+sway*0.5, 64-h*0.5, x+sway, 64-h);
    g.quadraticCurveTo(x+sway*0.5+w, 64-h*0.5, x+w, 64);
    g.closePath(); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* Üç çapraz düzlemden oluşan çim tutamı — her açıdan dolu görünür */
function makeGrassGeo(){
  const pos = [], uv = [], idx = [];
  let v = 0;
  for(const deg of [0, 60, 120]){
    const a = deg*Math.PI/180, cx = Math.cos(a)*0.5, cz = Math.sin(a)*0.5;
    pos.push(-cx,0,-cz,  cx,0,cz,  cx,1,cz,  -cx,1,-cz);
    uv.push(0,1, 1,1, 1,0, 0,0);
    idx.push(v,v+1,v+2, v,v+2,v+3);
    v += 4;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

/* Arazi/bitki chunk sistemi: oyuncunun etrafındaki parçaları üretir, uzaklaşanları söker.
   Malzemeler ve sabit obje geometrileri TÜM chunk'larda ortaktır; chunk sökülürken
   yalnızca o chunk'a ait yol/arazi geometrileri dispose edilir. */
export class ChunkManager {
  #chunks = new Map();   // ci → {grp, ownGeos}

  constructor(scene, road){
    this.scene = scene;
    this.road = road;

    /* ortak malzemeler */
    this.roadMat  = new THREE.MeshLambertMaterial({map:makeRoadTexture()});
    this.grassMat = new THREE.MeshLambertMaterial({color:0xffffff, vertexColors:true});
    this.treeMat  = new THREE.MeshLambertMaterial({color:0x2f4a33});
    this.trunkMat = new THREE.MeshLambertMaterial({color:0x4a3b2e});
    this.leafMat  = new THREE.MeshLambertMaterial({color:0x55703c});
    this.bushMat  = new THREE.MeshLambertMaterial({color:0x3e5a34});
    this.rockMat  = new THREE.MeshLambertMaterial({color:0x6d6472});
    this.postMat  = new THREE.MeshLambertMaterial({color:0xd8d2c4});
    this.capMat   = new THREE.MeshBasicMaterial({color:0xff8438});
    this.tuftMat  = new THREE.MeshLambertMaterial({map:makeGrassTexture(), alphaTest:0.3, side:THREE.DoubleSide,
                                                   emissive:0x161f0d, emissiveIntensity:0.18});   // hafif — parlamasın
    this._tuftCol = new THREE.Color();

    /* ortak geometriler — birim ölçüde üretilir, mesh.scale ile boyutlanır */
    this.geo = {
      post:      new THREE.BoxGeometry(.12,.9,.12),
      cap:       new THREE.BoxGeometry(.13,.15,.05),
      pineTrunk: new THREE.CylinderGeometry(.22,.32,2,5),
      pineCrown: new THREE.ConeGeometry(1.6,4.6,7),
      treeTrunk: new THREE.CylinderGeometry(.2,.3,1.8,5),
      treeCrown: new THREE.IcosahedronGeometry(1.5,0),
      bush:      new THREE.IcosahedronGeometry(.8,0),
      rock:      new THREE.DodecahedronGeometry(.9,0),
      tuft:      makeGrassGeo(),
    };
    this._dummy = new THREE.Object3D();
  }

  /* yol kenarındaki tepecikler — banket hizasına kadar TAM 0 (yola tam otursun),
     sonra yoldan uzaklaştıkça dalgalanma devreye girer */
  #hill(s,l){
    const sh = ROAD.WIDTH/2 + 1.3;
    const ramp = Math.min(Math.max(Math.abs(l) - sh, 0) / 40, 1);   // banketten sonra 0→1
    return (Math.sin(s*0.012+l*0.045)+Math.sin(s*0.005-l*0.02+3)) * 5 * ramp
         + Math.max(Math.abs(l)-70,0)*0.25;
  }

  /* yol kenarı kot farkı: banket hafif, çimen daha aşağıda */
  #edgeDrop(l){
    const a = Math.abs(l), edge = ROAD.WIDTH/2;
    if(a <= edge) return 0;
    if(a <= edge+1.4) return 0.10;      // banket (çakıl) hafif iner
    return 0.38;                        // çimen daha aşağıda
  }

  #buildChunk(ci){
    const { DS, WIDTH:ROAD_W, CHUNK_SEGS, CHUNK_LEN } = ROAD;
    const road = this.road;
    const grp = new THREE.Group();
    const ownGeos = [];
    const s0 = ci*CHUNK_LEN;
    road.extendTo(s0 + CHUNK_LEN + DS*2);

    /* yol şeridi */
    const rv=[], ruv=[], ridx=[];
    for(let j=0;j<=CHUNK_SEGS;j++){
      const s = s0 + j*DS;
      const L = road.sample(s,-ROAD_W/2), R = road.sample(s, ROAD_W/2);
      rv.push(L.x,L.y,L.z, R.x,R.y,R.z);
      ruv.push(0, s/8, 1, s/8);
      if(j<CHUNK_SEGS){ const k=j*2; ridx.push(k,k+1,k+2, k+1,k+3,k+2); }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(rv,3));
    rg.setAttribute('uv', new THREE.Float32BufferAttribute(ruv,2));
    rg.setIndex(ridx); rg.computeVertexNormals();
    const roadMesh = new THREE.Mesh(rg, this.roadMat);
    roadMesh.receiveShadow = true;
    grp.add(roadMesh);
    ownGeos.push(rg);

    /* iki yanda arazi — banket + çimen bantları */
    const edge = ROAD_W/2, sh = edge + 1.3;
    const lats = [-170,-110,-90,-60,-40,-25,-15, -sh, -edge, edge, sh, 15,25,40,60,90,110,170];
    const gv=[], gc=[], gidx=[];
    for(let j=0;j<=CHUNK_SEGS;j++){
      const s = s0 + j*DS;
      for(const l of lats){
        const p = road.sample(s,l);
        gv.push(p.x, p.y + this.#hill(s,l) - this.#edgeDrop(l), p.z);
        const a = Math.abs(l);
        if(a > edge && a <= sh){                      // banket: çakıl grisi
          const v = 0.30 + 0.04*Math.sin(s*0.3);
          gc.push(0.34+v*0.1, 0.32+v*0.1, 0.29+v*0.1);
        } else {                                      // çimen: doğal yeşil varyasyon
          const shd = 0.82 + 0.18*Math.sin(s*0.05+l*0.3);
          const patch = 0.9 + 0.1*Math.sin(s*0.013+l*0.11);
          gc.push(0.26*shd*patch, 0.37*shd*patch, 0.20*shd*patch);
        }
      }
    }
    const W = lats.length;
    for(let j=0;j<CHUNK_SEGS;j++)
      for(let k=0;k<W-1;k++){
        if(lats[k]===-edge && lats[k+1]===edge) continue; // yolun altını doldurma
        const a=j*W+k, b=a+1, c=a+W, d=c+1;
        gidx.push(a,b,c, b,d,c);
      }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gv,3));
    gg.setAttribute('color', new THREE.Float32BufferAttribute(gc,3));
    gg.setIndex(gidx); gg.computeVertexNormals();
    const grassMesh = new THREE.Mesh(gg, this.grassMat);
    grassMesh.receiveShadow = true;
    grp.add(grassMesh);
    ownGeos.push(gg);

    /* çimen tutamları: yol kenarına yoğun, ince, instanced billboard */
    const TUFTS = 240;
    const tufts = new THREE.InstancedMesh(this.geo.tuft, this.tuftMat, TUFTS);
    const grnd = mulberry(ci*7919+13), dum = this._dummy;
    for(let n=0;n<TUFTS;n++){
      const s = s0 + grnd()*CHUNK_LEN;
      const l = (grnd()<.5?-1:1) * (edge + 0.6 + grnd()*grnd()*15);   // yola yakın yoğunlaşır
      const q = road.sample(s,l);
      const hgt = 0.5 + grnd()*0.55;
      dum.position.set(q.x, q.y + this.#hill(s,l) - this.#edgeDrop(l) - 0.05, q.z);
      dum.rotation.set(0, grnd()*Math.PI, 0);
      dum.scale.set(0.45 + grnd()*0.35, hgt, 0.45 + grnd()*0.35);     // daha ince bıçaklar
      dum.updateMatrix();
      tufts.setMatrixAt(n, dum.matrix);
      /* tutam başına hafif, muted renk çeşitliliği (parlak sıçrama yok) */
      this._tuftCol.setRGB(0.80 + grnd()*0.22, 0.86 + grnd()*0.16, 0.72 + grnd()*0.18);
      tufts.setColorAt(n, this._tuftCol);
    }
    tufts.instanceMatrix.needsUpdate = true;
    if(tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    grp.add(tufts);

    /* ağaçlar, çalılar, kayalar: 4 çeşit */
    const rnd = mulberry(ci*9973+7);
    const geo = this.geo;
    for(let n=0;n<20;n++){
      const s = s0 + rnd()*CHUNK_LEN;
      const l = (rnd()<.5?-1:1) * (13 + rnd()*70);
      const q = road.sample(s,l); const y = q.y + this.#hill(s,l) - 0.5;   // hafif göm (yüzmesin)
      const t = rnd(), sc = 0.7 + rnd()*1.5;
      if(t < .45){                                       // çam
        const tr = new THREE.Mesh(geo.pineTrunk, this.trunkMat);
        tr.position.set(q.x, y+sc, q.z); tr.scale.setScalar(sc);
        const cr = new THREE.Mesh(geo.pineCrown, this.treeMat);
        cr.position.set(q.x, y+4.1*sc, q.z); cr.scale.setScalar(sc);
        grp.add(tr,cr);
      } else if(t < .70){                                // yuvarlak taçlı ağaç
        const tr = new THREE.Mesh(geo.treeTrunk, this.trunkMat);
        tr.position.set(q.x, y+.9*sc, q.z); tr.scale.setScalar(sc);
        const cr = new THREE.Mesh(geo.treeCrown, this.leafMat);
        cr.position.set(q.x, y+2.6*sc, q.z); cr.scale.setScalar(sc);
        cr.rotation.y = rnd()*3;
        grp.add(tr,cr);
      } else if(t < .88){                                // çalı
        const b = new THREE.Mesh(geo.bush, this.bushMat);
        b.position.set(q.x, y+.35*sc, q.z); b.scale.set(sc, .65*sc, sc);
        grp.add(b);
      } else {                                           // kaya
        const rk = new THREE.Mesh(geo.rock, this.rockMat);
        rk.position.set(q.x, y+.3*sc, q.z);
        rk.rotation.set(rnd()*3, rnd()*3, rnd()*3); rk.scale.set(sc, .6*sc, sc);
        grp.add(rk);
      }
    }

    /* yol kenarı reflektör direkleri */
    for(let s = s0; s < s0+CHUNK_LEN; s += 32){
      for(const side of [-1,1]){
        const q = road.sample(s, side*(ROAD_W/2+0.9));
        const post = new THREE.Mesh(this.geo.post, this.postMat);
        post.position.set(q.x, q.y+.45 - 0.1, q.z);
        const cap = new THREE.Mesh(this.geo.cap, this.capMat);
        cap.position.set(q.x, q.y+.85 - 0.1, q.z);
        cap.rotation.y = -road.sample(s,0).h;
        grp.add(post, cap);
      }
    }
    /* ağaçlar, kayalar, direkler yola/araziye gölge düşürsün */
    grp.traverse(o=>{ if(o.isMesh && !o.receiveShadow && !o.isInstancedMesh) o.castShadow = true; });

    this.scene.add(grp);
    return {grp, ownGeos};
  }

  /* oyuncu konumuna göre chunk'ları üret/sök */
  update(playerS){
    const { CHUNK_LEN } = ROAD;
    const cur = Math.floor(playerS/CHUNK_LEN);
    for(let ci=cur-1; ci<=cur+4; ci++)
      if(ci>=0 && !this.#chunks.has(ci)) this.#chunks.set(ci, this.#buildChunk(ci));
    for(const [ci,{grp,ownGeos}] of this.#chunks)
      if(ci < cur-2 || ci > cur+5){
        for(const g of ownGeos) g.dispose();   // yalnız chunk'a özel geometriler
        this.scene.remove(grp);
        this.#chunks.delete(ci);
      }
  }
}
