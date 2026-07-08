/* Tüm oyun ayarları tek yerde — dengeleme yapmak için sadece bu dosyayı değiştir. */

export const ROAD = {
  DS: 4,            // merkez çizgisi örnekleme aralığı (m)
  WIDTH: 12,         // yol genişliği (m)
  CHUNK_SEGS: 40,   // chunk başına segment sayısı
};
ROAD.CHUNK_LEN = ROAD.CHUNK_SEGS * ROAD.DS;

export const PHYSICS = {
  accel: 10,          // gaz ivmesi (m/s²) — daha yavaş hızlanma
  brake: 30,          // fren ivmesi
  drag: 4,            // gaz bırakınca yavaşlama
  offroadDrag: 14,    // yol dışı ek sürtünme
  maxSpeedRoad: 62,   // m/s (~223 km/s)
  maxSpeedOffroad: 16,
  steerFade: 0.02,    // hız arttıkça direksiyonun daralma oranı
  latMargin: 5,       // yoldan yanlara çıkılabilecek mesafe (m)

  /* tutuş ve drift (açı-tabanlı model) */
  steerSmooth: 3.0,        // direksiyon girdisinin devreye girme hızı (düşük = ağır/oturaklı)
  steerAuthority: 2.5,     // direksiyonun ürettiği yaw hızı (rad/s)
  driftAlignRoad: 6,       // yolda düzelme hızı (yüksek = çok tutuş, düşük = kaygan)
  driftAlignOffroad: 4,    // yol dışı tutuş
  driftAlignHandbrake: 1.0,// el freninde düşük tutuş → arka savrulur (drift)
  maxDriftAngle: 0.95,     // azami gövde açısı (rad ≈ 54°)
  handbrakeSteerMul: 1.9,  // el freninde direksiyon gücü çarpanı
  handbrakeDecel: 34,      // el freni yavaşlatması
};

export const DAY = {
  lengthSec: 240,   // tam bir gün-gece döngüsü süresi (sn)
  startT: 0.55,     // başlangıç: öğleden sonra (0=gece yarısı, .25 gün doğumu, .5 öğle, .72 gün batımı)
};

export const POSTFX = {
  exposure: 1.2,          // genel pozlama
  bloomStrength: 0.55,    // parlaklık taşması şiddeti
  bloomRadius: 0.6,       // taşmanın yayılımı
  bloomThreshold: 0.68,   // bu parlaklığın üstü ışıldar
  vignette: 0.85,         // köşe kararması
  grain: 0.05,            // film greni miktarı
  dofFocus: 28,           // netlik mesafesi (m) — bu uzaklık net, ötesi/berisi bulanık
  dofAperture: 0.00012,   // diyafram (yüksek = daha çok bulanıklık)
  dofMaxBlur: 0.0024,     // azami bulanıklık
};

export const CAMERA = {
  fovBase: 70,
  fovPerSpeed: 0,     // sabit FOV — hızlanınca görüntü genişleyip uzaklaşmasın
  follow: 14,         // kamera takip sıkılığı (yüksek = geride kalmaz, mesafe sabit)
  back: 7.6,          // takip mesafesi (m)
  height: 3.4,
  lookAhead: 13,
};
