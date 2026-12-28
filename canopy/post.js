// Backdrop, the two-step render that lets glass see the tree, bloom and the final film look.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const QUAD = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const NOISE = /* glsl */ `
  float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }`;

// Near-black with violet, teal and steel-blue light coming from the corners, and slow smoke
export function backdrop(time) {
  const material = new THREE.ShaderMaterial({
    uniforms: { uTime: time, uScroll: { value: 0 }, uFloor: { value: 0 } },
    depthTest: false, depthWrite: false,
    vertexShader: QUAD,
    fragmentShader: NOISE + /* glsl */ `
      uniform float uTime, uScroll, uFloor; varying vec2 vUv;
      void main() {
        vec2 p = vUv;
        float smoke = noise(p * 3.0 + vec2(uTime * 0.03, uScroll * 0.2)) * 0.6 + noise(p * 7.0 - vec2(uTime * 0.04, -uScroll * 0.35)) * 0.4;
        vec3 col = vec3(0.0022, 0.0034, 0.0058);
        col += vec3(0.036, 0.010, 0.085) * pow(max(0.0, 1.0 - length((p - vec2(0.0, 0.0)) * vec2(1.1, 1.5))), 2.0);
        col += vec3(0.024, 0.075, 0.072) * pow(max(0.0, 1.0 - length((p - vec2(0.0, 1.02)) * vec2(1.9, 1.3))), 2.0);
        col += vec3(0.070, 0.098, 0.170) * pow(max(0.0, 1.0 - length((p - vec2(1.0, 0.95)) * vec2(1.3, 1.2))), 2.0);
        col *= 0.6 + 0.8 * smoke;
        col += vec3(0.030, 0.031, 0.040) * uFloor * pow(max(0.0, 1.0 - length((p - vec2(0.5, 0.08)) * vec2(1.3, 2.6))), 1.6);
        gl_FragColor = vec4(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return { mesh, uniforms: material.uniforms };
}

export function createPipeline(renderer, scene, camera, { time, samples, light }) {
  const half = THREE.HalfFloatType;
  const world = new THREE.WebGLRenderTarget(1, 1, { type: half, samples, depthTexture: new THREE.DepthTexture(1, 1) });
  const behind = new THREE.WebGLRenderTarget(1, 1, { type: half, depthBuffer: false });
  const final = new THREE.WebGLRenderTarget(1, 1, { type: half, samples });
  const mist = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: half, depthBuffer: false }));
  const resolution = { value: new THREE.Vector2(1, 1) };
  const quad = new FullScreenQuad();
  const pass = (uniforms, fragmentShader, extra = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false, ...extra });

  // softens the copy that the glass looks through
  const soften = pass({ uColour: { value: world.texture }, uTexel: { value: new THREE.Vector2() } }, /* glsl */ `
    uniform sampler2D uColour; uniform vec2 uTexel; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(uColour, vUv).rgb * 0.28;
      for (int i = 0; i < 6; i++) {
        float a = float(i) * 1.047;
        c += texture2D(uColour, vUv + vec2(cos(a), sin(a)) * uTexel * 3.0).rgb * 0.12;
      }
      gl_FragColor = vec4(c, 1.0);
    }`);
  // one direction of a wide gaussian
  const smear = pass({ uColour: { value: null }, uStep: { value: new THREE.Vector2() } }, /* glsl */ `
    uniform sampler2D uColour; uniform vec2 uStep; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(uColour, vUv).rgb * 0.227;
      c += (texture2D(uColour, vUv + uStep * 1.385).rgb + texture2D(uColour, vUv - uStep * 1.385).rgb) * 0.316;
      c += (texture2D(uColour, vUv + uStep * 3.231).rgb + texture2D(uColour, vUv - uStep * 3.231).rgb) * 0.0705;
      gl_FragColor = vec4(c, 1.0);
    }`);
  // puts the tree's colour and depth back, so screens can be hidden behind it. Where words need
  // to stand clear, the colour comes back out of focus and sunk in fog; it clears as the word comes apart
  const restore = pass({ uColour: { value: world.texture }, uDepth: { value: world.depthTexture }, uMist: { value: mist[0].texture }, uHaze: { value: 0 }, uTime: time }, NOISE + /* glsl */ `
    uniform sampler2D uColour, uDepth, uMist; uniform float uHaze, uTime; varying vec2 vUv;
    void main() {
      float k = uHaze;
      vec3 c = mix(texture2D(uColour, vUv).rgb, texture2D(uMist, vUv).rgb, smoothstep(0.0, 0.55, k));
      float drift = noise(vUv * vec2(3.0, 5.0) + vec2(uTime * 0.04, 0.0)) * 0.6 + noise(vUv * 9.0 - uTime * 0.05) * 0.4;
      c = mix(c, vec3(0.010, 0.014, 0.026) * (0.5 + drift), k * 0.55);
      gl_FragColor = vec4(c, texture2D(uColour, vUv).a);   // carries the no-glow mark on
      gl_FragDepth = texture2D(uDepth, vUv).x;
    }`, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });

  const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.3, 0.6, 1.0);

  // film look: scroll blur, lens fringing, soft haze, vignette and grain
  const finish = pass({ uColour: { value: final.texture }, uTime: time, uSpeed: { value: 0 }, uSoft: { value: 0.18 }, uSharp: { value: light ? 0.3 : 0 }, uTexel: soften.uniforms.uTexel }, NOISE + /* glsl */ `
    uniform sampler2D uColour; uniform float uTime, uSpeed, uSoft, uSharp; uniform vec2 uTexel; varying vec2 vUv;
    void main() {
      vec2 off = vUv - 0.5;
      float edge = dot(off, off);
      float smear = clamp(uSpeed, -3.0, 3.0) * 0.004;
      vec3 c = texture2D(uColour, vUv).rgb;
      if (abs(smear) > 0.0005) {   // only while the view is moving
        c = vec3(0.0);
        for (int i = 0; i < 6; i++) c += texture2D(uColour, vUv + vec2(0.0, smear * (float(i) / 5.0 - 0.5))).rgb;
        c /= 6.0;
      }
      else if (uSharp > 0.0) {   // crisper edges: push each pixel away from its four neighbours, never past them
        vec3 l = texture2D(uColour, vUv - vec2(uTexel.x, 0.0)).rgb, r = texture2D(uColour, vUv + vec2(uTexel.x, 0.0)).rgb;
        vec3 u = texture2D(uColour, vUv + vec2(0.0, uTexel.y)).rgb, d = texture2D(uColour, vUv - vec2(0.0, uTexel.y)).rgb;
        c = clamp(c + (c * 4.0 - l - r - u - d) * uSharp, min(c, min(min(l, r), min(u, d))), max(c, max(max(l, r), max(u, d))));
      }
#if TAPS > 0
      // soft diffusion: a wide, faint copy laid over the sharp picture, then a thin mist
      vec3 soft = vec3(0.0);
      for (int i = 0; i < TAPS; i++) {
        float a = float(i) * 6.2832 / float(TAPS);
        vec4 near = texture2D(uColour, vUv + vec2(cos(a), sin(a)) * uTexel * (i % 2 == 0 ? 7.0 : 15.0));
        soft += near.a < -0.5 ? c : near.rgb;   // marked surfaces (the resume) spread no light
      }
      c = mix(c, soft / float(TAPS), uSoft * step(-0.5, texture2D(uColour, vUv).a));
#endif
      float mist = noise(vUv * 2.6 + uTime * 0.035) * 0.65 + noise(vUv * 6.0 - uTime * 0.05) * 0.35;
      c += vec3(0.0035, 0.0055, 0.0085) * (0.4 + 1.4 * mist);
      c *= 1.0 - 0.55 * smoothstep(0.12, 0.6, edge);
      gl_FragColor = vec4(c, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      // black, white and grey; the only warm light left is from the cables and particles, and it stays orange
      vec3 was = gl_FragColor.rgb;
      float lum = dot(was, vec3(0.2126, 0.7152, 0.0722));
      float hi = max(was.r, max(was.g, was.b));
      float mark = smoothstep(0.07, 0.26, was.r - was.b);
      vec3 grey = vec3(mix(lum, smoothstep(0.02, 0.9, lum), 0.65));
      vec3 orange = vec3(1.0, 0.353, 0.212) * min(hi * 1.15, 1.0) + vec3(0.25) * smoothstep(0.85, 1.0, lum);
      gl_FragColor.rgb = mix(grey, orange, mark);
      // film grain, renewed 24 times a second, two sizes mixed so it stays soft
      float tick = fract(floor(uTime * 24.0) * 0.1731) * 311.0;
      float g = (hash(gl_FragCoord.xy + tick) + noise(gl_FragCoord.xy * 0.55 + tick)) * 0.5 - 0.5;
      gl_FragColor.rgb += g * 0.085 * (1.0 - 0.75 * smoothstep(0.35, 0.85, dot(gl_FragColor.rgb, vec3(0.33))));
    }`, { defines: { TAPS: light ? 0 : 8 } });

  const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); quad.render(renderer); };
  let bloomOn = true;

  return {
    behind: { value: behind.texture },
    resolution,
    finish: finish.uniforms,
    haze: restore.uniforms,
    setSize(w, h) {
      const ratio = renderer.getPixelRatio(), W = Math.max(1, Math.round(w * ratio)), H = Math.max(1, Math.round(h * ratio));
      world.setSize(W, H); final.setSize(W, H);
      behind.setSize(Math.ceil(W / 2), Math.ceil(H / 2));
      soften.uniforms.uTexel.value.set(1 / W, 1 / H);
      resolution.value.set(W, H);
      for (const rt of mist) rt.setSize(Math.ceil(W / 4), Math.ceil(H / 4));
      bloom.setSize(W / 2, H / 2);
    },
    // fewer samples and no bloom, for a GPU that cannot keep up
    lighten(step) {
      if (step === 1) for (const rt of [world, final]) { rt.samples = 0; rt.dispose(); }
      if (step === 2) bloomOn = false;
    },
    render(dt) {
      camera.layers.set(0);
      renderer.setRenderTarget(world);
      renderer.render(scene, camera);
      draw(soften, behind);
      if (restore.uniforms.uHaze.value > 0.001) {
        const tx = 1 / mist[0].width, ty = 1 / mist[0].height;
        let from = behind.texture;
        for (const [to, x, y] of [[1, tx, 0], [0, 0, ty], [1, tx * 2, 0], [0, 0, ty * 2]]) {
          smear.uniforms.uColour.value = from;
          smear.uniforms.uStep.value.set(x, y);
          draw(smear, mist[to]);
          from = mist[to].texture;
        }
      }
      renderer.setRenderTarget(final);
      renderer.clear();
      quad.material = restore;
      quad.render(renderer);
      camera.layers.set(1);
      renderer.autoClear = false;
      renderer.render(scene, camera);
      renderer.autoClear = true;
      camera.layers.set(0);
      if (bloomOn) bloom.render(renderer, null, final, dt, false);
      draw(finish, null);
    },
  };
}
