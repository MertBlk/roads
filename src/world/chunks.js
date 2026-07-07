import * as THREE from 'three';
import { ROAD } from '../config.js?v=5';
import { mulberry } from '../utils.js?v=5';

/* Yol dokusu: canvas üzerinde asfalt + şerit çizgileri */
function makeRoadTexture(){
  const c = document.createElement('canvas'); c.width=128; c.height=256;
  const g = c.getContext('2d');
  g.fillStyle='#37333d'; g.fillRect(0,0,128,256);
  // hafif gren
  for(let i=0;i<400;i++){ g.fillStyle=`rgba(255,255,255,${Math.random()*0.03})`;
    g.fillRect(Math.random()*128, Math.random()*256, 2, 2); }
  g.fillStyle='#e8e2d5'; g.fillRect(6,0,5,256); g.fillRect(117,0,5,256);   // kenar çizgileri
  g.fillStyle='#f2c14e'; g.fillRect(61,20,6,110);                          // kesikli orta çizgi
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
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
    this.grassMat = new THREE.MeshLambertMaterial({color:0x4a5d3a, vertexColors:true});
    this.treeMat  = new THREE.MeshLambertMaterial({color:0x2f4a33});
    this.trunkMat = new THREE.MeshLambertMaterial({color:0x4a3b2e});
    this.leafMat  = new THREE.MeshLambertMaterial({color:0x55703c});
    this.bushMat  = new THREE.MeshLambertMaterial({color:0x3e5a34});
    this.rockMat  = new THREE.MeshLambertMaterial({color:0x6d6472});
    this.postMat  = new THREE.MeshLambertMaterial({color:0xd8d2c4});
    this.capMat   = new THREE.MeshBasicMaterial({color:0xff8438});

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
    };
  }

  /* yol kenarındaki tepecikler */
  #hill(s,l){
    return (Math.sin(s*0.012+l*0.045)+Math.sin(s*0.005-l*0.02+3)) * 5 * Math.min(Math.abs(l),60)/60
         + Math.max(Math.abs(l)-70,0)*0.25;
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

    /* iki yanda arazi */
    const lats = [-170,-110,-60,-25,-ROAD_W/2, ROAD_W/2,25,60,110,170];
    const gv=[], gc=[], gidx=[];
    for(let j=0;j<=CHUNK_SEGS;j++){
      const s = s0 + j*DS;
      for(const l of lats){
        const p = road.sample(s,l);
        const y = p.y + this.#hill(s,l) - (Math.abs(l)>ROAD_W/2+0.01 ? 0.25 : 0);
        gv.push(p.x, y, p.z);
        const sh = 0.85 + 0.15*Math.sin(s*0.05+l*0.3); // hafif renk varyasyonu
        gc.push(0.30*sh, 0.38*sh, 0.24*sh);
      }
    }
    const W = lats.length;
    for(let j=0;j<CHUNK_SEGS;j++)
      for(let k=0;k<W-1;k++){
        if(lats[k]===-ROAD_W/2 && lats[k+1]===ROAD_W/2) continue; // yolun altını doldurma
        const a=j*W+k, b=a+1, c=a+W, d=c+1;
        gidx.push(a,b,c, b,d,c);   // üçgenler yukarı baksın (saat yönü tersi, üstten bakışta)
      }
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(gv,3));
    gg.setAttribute('color', new THREE.Float32BufferAttribute(gc,3));
    gg.setIndex(gidx); gg.computeVertexNormals();
    const grassMesh = new THREE.Mesh(gg, this.grassMat);
    grassMesh.receiveShadow = true;
    grp.add(grassMesh);
    ownGeos.push(gg);

    /* bitki örtüsü ve kayalar: 4 çeşit */
    const rnd = mulberry(ci*9973+7);
    const geo = this.geo;
    for(let n=0;n<16;n++){
      const s = s0 + rnd()*CHUNK_LEN;
      const l = (rnd()<.5?-1:1) * (11 + rnd()*70);
      const q = road.sample(s,l); const y = q.y + this.#hill(s,l);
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
        post.position.set(q.x, q.y+.45, q.z);
        const cap = new THREE.Mesh(this.geo.cap, this.capMat);
        cap.position.set(q.x, q.y+.85, q.z);
        cap.rotation.y = -road.sample(s,0).h;
        grp.add(post, cap);
      }
    }
    /* ağaçlar, kayalar, direkler yola/araziye gölge düşürsün */
    grp.traverse(o=>{ if(o.isMesh && !o.receiveShadow) o.castShadow = true; });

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
