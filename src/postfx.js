import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { POSTFX } from './config.js?v=20';

/* Vignette + film greni + hafif sıcak renk derecelendirme.
   Ton eşlemeden (OutputPass) önce, lineer uzayda çalışır. */
const GradeShader = {
  uniforms: {
    tDiffuse:  { value: null },
    uTime:     { value: 0 },
    uVignette: { value: POSTFX.vignette },
    uGrain:    { value: POSTFX.grain },
  },
  vertexShader: `
    varying vec2 vUv;
    void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    varying vec2 vUv;
    uniform sampler2D tDiffuse;
    uniform float uTime, uVignette, uGrain;
    float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    void main(){
      vec4 col = texture2D(tDiffuse, vUv);
      col.rgb *= vec3(1.04, 1.00, 0.96);                 // hafif sıcak ton
      float luma = dot(col.rgb, vec3(0.299,0.587,0.114));
      col.rgb = mix(vec3(luma), col.rgb, 0.88);          // hafif desatürasyon (filmik)
      col.rgb = col.rgb*0.94 + 0.022;                    // siyahları kaldır (puslu, yumuşak kontrast)
      float dist = length(vUv - 0.5);                    // vignette
      float vig  = smoothstep(0.82, 0.42, dist);
      col.rgb *= mix(1.0, vig, uVignette);
      float g = hash(vUv*vec2(1920.0,1080.0) + uTime) - 0.5;  // hareketli film greni
      col.rgb += g * uGrain;
      gl_FragColor = col;
    }`
};

/* Render hattı: sahne → bloom → derecelendirme → ton eşleme/çıkış */
export class PostFX {
  constructor(renderer, scene, camera){
    renderer.toneMappingExposure = POSTFX.exposure;

    this.composer = new EffectComposer(renderer);
    this.composer.setPixelRatio(renderer.getPixelRatio());
    this.composer.setSize(innerWidth, innerHeight);

    this.composer.addPass(new RenderPass(scene, camera));

    /* derinlik bulanıklığı (DoF): uzağı yumuşatır, "dreamy" odak */
    this.bokeh = new BokehPass(scene, camera, {
      focus: POSTFX.dofFocus, aperture: POSTFX.dofAperture, maxblur: POSTFX.dofMaxBlur,
      width: innerWidth, height: innerHeight,
    });
    this.composer.addPass(this.bokeh);

    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(innerWidth, innerHeight),
      POSTFX.bloomStrength, POSTFX.bloomRadius, POSTFX.bloomThreshold);
    this.composer.addPass(this.bloom);

    this.grade = new ShaderPass(GradeShader);
    this.composer.addPass(this.grade);

    this.composer.addPass(new OutputPass());   // ACES ton eşleme + sRGB çıkış
  }

  setSize(w, h){ this.composer.setSize(w, h); }

  render(dt){
    this.grade.uniforms.uTime.value += dt;
    this.composer.render();
  }
}
