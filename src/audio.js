/* Tüm sesler Web Audio ile üretilir — dış dosya yok, çevrimdışı çalışır.
   Motor: prosedürel model (ateşleme darbeleri → rezonatörler + yanma gürültüsü),
   örnek-örnek üretilir; osilatör-LFO'dan çok daha organik/az robotik durur.
   Ayrıca rüzgâr + yağmur + lastik cızırtısı. Ses ilk kullanıcı etkileşiminde başlar. */
export class Audio {
  constructor(){
    this.enabled = true;
    this.ctx = null;
    this.started = false;

    /* motor parametreleri (update() tarafından sürülür, işlemci tarafından okunur) */
    this.eF = 22; this.eFTarget = 22;   // ateşleme frekansı (Hz)
    this.eDrive = 1.5;                   // saturasyon (growl)
    this.eLp = 0.1;                      // parlaklık (tek kutuplu alçak geçiren katsayısı)
    this.eGain = 0.0;                    // motor ses düzeyi

    const start = () => this.#start();
    addEventListener('pointerdown', start);
    addEventListener('keydown', start);
    addEventListener('keydown', e => { if(e.code === 'KeyM'){ e.preventDefault(); this.toggleMute(); } });
  }

  #start(){
    if(this.started) return;
    this.started = true;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if(!Ctx) return;
    const ctx = this.ctx = new Ctx();

    const master = ctx.createGain();
    master.gain.value = this.enabled ? 0.9 : 0;
    master.connect(ctx.destination);
    this.master = master;

    /* döngülü beyaz gürültü (rüzgâr/yağmur/cızırtı için) */
    const buf = ctx.createBuffer(1, ctx.sampleRate*2, ctx.sampleRate);
    const nd = buf.getChannelData(0);
    for(let i=0;i<nd.length;i++) nd[i] = Math.random()*2 - 1;
    const noiseSource = () => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; return s; };

    /* ---- motor: prosedürel işlemci ---- */
    this.#buildEngine(ctx, master);

    /* ---- rüzgâr: alçak geçiren gürültü ---- */
    const wind = ctx.createGain(); wind.gain.value = 0; wind.connect(master);
    const wf = ctx.createBiquadFilter(); wf.type = 'lowpass'; wf.frequency.value = 500; wf.connect(wind);
    const wn = noiseSource(); wn.connect(wf); wn.start();
    this.wind = wind; this.windFilt = wf;

    /* ---- yağmur: yüksek geçiren gürültü (hışırtı) ---- */
    const rain = ctx.createGain(); rain.gain.value = 0; rain.connect(master);
    const rf = ctx.createBiquadFilter(); rf.type = 'highpass'; rf.frequency.value = 1900; rf.connect(rain);
    const rn = noiseSource(); rn.connect(rf); rn.start();
    this.rain = rain;

    /* ---- lastik cızırtısı: bant geçiren gürültü ---- */
    const scr = ctx.createGain(); scr.gain.value = 0; scr.connect(master);
    const sf = ctx.createBiquadFilter(); sf.type = 'bandpass'; sf.frequency.value = 2600; sf.Q.value = 4; sf.connect(scr);
    const sn = noiseSource(); sn.connect(sf); sn.start();
    this.screech = scr;
  }

  /* Prosedürel motor: örnek-örnek üretim.
     Krank fazı ateşleme frekansında döner; her ateşlemede (faz sarması) rezonatörlere
     rastgele genlikli darbe + yanma gürültüsü patlaması enjekte edilir. Rezonatörlerin
     çınlaması "notayı", gürültü "yanmayı", düzensiz genlik "canlılığı" verir. */
  #buildEngine(ctx, master){
    const sr = ctx.sampleRate;
    const proc = ctx.createScriptProcessor(1024, 0, 1);

    let phase = 0, imp = 0, nenv = 0;
    let y1a = 0, y2a = 0;   // rezonatör A (perde, ateşlemenin ~2 katı)
    let y1b = 0, y2b = 0;   // rezonatör B (sabit gövde formantı ~95 Hz)
    let y1c = 0, y2c = 0;   // rezonatör C (sabit gövde formantı ~150 Hz)
    let lp = 0;
    const wb = 2*Math.PI*95/sr,  rb = 0.975;
    const wc = 2*Math.PI*150/sr, rc = 0.965;

    proc.onaudioprocess = (e) => {
      const out = e.outputBuffer.getChannelData(0);
      for(let i=0;i<out.length;i++){
        this.eF += (this.eFTarget - this.eF) * 0.0006;    // frekansı yumuşat (zipper yok)
        phase += this.eF / sr;
        if(phase >= 1){                                    // ateşleme olayı
          phase -= 1;
          const amp = 0.55 + Math.random()*0.45;           // ateşlemeler arası düzensizlik
          imp = amp; nenv = amp;
        }
        const x = imp; imp = 0;                            // tek örneklik darbe

        /* rezonatör A: perde, ateşleme frekansının ~2 katını izler */
        const fa = Math.min(this.eF*2, sr*0.45);
        const wa = 2*Math.PI*fa/sr, ra = 0.955;
        const ya = x + 2*ra*Math.cos(wa)*y1a - ra*ra*y2a; y2a = y1a; y1a = ya;
        /* rezonatör B, C: sabit gövde formantları */
        const yb = x + 2*rb*Math.cos(wb)*y1b - rb*rb*y2b; y2b = y1b; y1b = yb;
        const yc = x + 2*rc*Math.cos(wc)*y1c - rc*rc*y2c; y2c = y1c; y1c = yc;

        /* yanma gürültüsü patlaması */
        nenv *= 0.9986;
        const noise = (Math.random()*2 - 1) * nenv * 0.6;

        let v = ya*0.22 + yb*0.20 + yc*0.12 + noise;
        v = Math.tanh(v * this.eDrive);                    // growl/saturasyon
        lp += (v - lp) * this.eLp;                          // parlaklık (rpm ile açılır)
        out[i] = lp * this.eGain;
      }
    };
    proc.connect(master);
    this.engineProc = proc;   // GC'ye karşı referansı tut
  }

  toggleMute(){
    this.enabled = !this.enabled;
    if(this.master) this.master.gain.setTargetAtTime(this.enabled ? 0.9 : 0, this.ctx.currentTime, 0.05);
  }

  /* s: { ratio(0..1 hız), throttle(bool), drift(0..1), rain(0..1) } */
  update(dt, s){
    if(!this.ctx) return;
    if(this.ctx.state === 'suspended') this.ctx.resume();
    const t = this.ctx.currentTime, k = 0.08;
    const r = Math.min(Math.max(s.ratio, 0), 1);

    /* motor: ateşleme frekansı, growl ve parlaklık hızla; gazda yüklenir */
    this.eFTarget = 20 + r*118 + (s.throttle ? 6 : 0);       // rölanti ~20 Hz → tepe ~144 Hz
    this.eDrive   = 1.4 + r*2.2 + (s.throttle ? 0.6 : 0);
    this.eLp      = Math.min(0.05 + r*0.55, 0.9);
    this.eGain    = 0.5 + r*0.15;

    /* rüzgâr: hızla yükselir */
    this.windFilt.frequency.setTargetAtTime(350 + r*1500, t, k);
    this.wind.gain.setTargetAtTime(r*r*0.22, t, k);

    /* yağmur ve cızırtı */
    this.rain.gain.setTargetAtTime(Math.min(s.rain,1)*0.28, t, k);
    this.screech.gain.setTargetAtTime(s.drift * (r>0.15 ? 0.16 : 0), t, 0.04);
  }
}
