// A few drops of water: each one swells at the tip of a leaf, lets go, and breaks on the flood below.
import * as THREE from 'three';

const COUNT = 10, GRAVITY = 7.5, CROWN = 5, UP = new THREE.Vector3(0, 1, 0);

// hits: where drops have landed (x, z, age, strength), for the water to ripple round
export function buildDrips(scene, anchors, hits) {
  let next = 0;
  let seed = 19;
  const rand = (a = 0, b = 1) => { seed = (seed * 16807) % 2147483647; return a + (seed / 2147483647) * (b - a); };
  // clear water: all but invisible through the middle, with a bright lip, a pin of light up top
  // and the light it gathers low down
  const water = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec3 vN, vV;
      void main() {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vN = normalMatrix * (mat3(instanceMatrix) * (normal / max(size * size, vec3(1e-6))));
        vec4 v = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vV = -v.xyz;
        gl_Position = projectionMatrix * v;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN, vV;
      void main() {
        vec3 n = normalize(vN);
        float rim = pow(1.0 - abs(dot(n, normalize(vV))), 3.0);
        float pin = pow(max(dot(n, normalize(vec3(-0.45, 0.55, 0.7))), 0.0), 70.0);
        float pool = pow(max(dot(n, normalize(vec3(0.3, -0.7, 0.65))), 0.0), 7.0);
        gl_FragColor = vec4(vec3(0.6, 0.76, 0.92) * (rim * 0.85 + pool * 0.3 + 0.035) + vec3(2.4) * pin, 1.0);
      }`,
  });
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12), water, COUNT);
  const flecks = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), water, COUNT * CROWN);
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.965, 1, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), COUNT * 2);
  for (const m of [drops, flecks, rings]) { m.frustumCulled = false; scene.add(m); }

  const list = Array.from({ length: COUNT }, () => ({ state: 'wait', clock: rand(0, 3), x: 0, y: 0, z: 0, hang: 1.5 }));
  const dummy = new THREE.Object3D(), tint = new THREE.Color(), point = new THREE.Vector3();
  const put = (mesh, i, x, y, z, sx, sy = sx) => {
    dummy.position.set(x, y, z);
    dummy.scale.set(sx, sy, sx);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  };
  // a leaf that can be seen right now: on the near side of the tree and on screen
  function pick(travel, turn) {
    for (let tries = 0; tries < 40; tries++) {
      const anchor = anchors[Math.floor(rand(0, anchors.length))];
      point.copy(anchor).applyAxisAngle(UP, turn);
      const y = point.y + travel;
      if (point.z > 0 && Math.abs(point.x) > 1.0 && y > -0.2 && y < 4.6) return anchor;   // out on a bough, falling past the dark
    }
    return null;
  }

  return {
    update(dt, travel, turn, floor, shown) {
      for (const h of hits) h.z += dt;
      list.forEach((d, i) => {
        d.clock -= dt;
        let bead = 0, stretch = 1, x = 0, y = 0, z = 0, splash = 1;
        if (d.state === 'wait' && d.clock <= 0) {
          d.anchor = pick(travel, turn);
          if (d.anchor) { d.state = 'swell'; d.hang = rand(1.2, 2.6); d.clock = d.hang; }
        }
        if (d.state === 'swell') {
          point.copy(d.anchor).applyAxisAngle(UP, turn);
          const full = 1 - Math.max(0, d.clock / d.hang);
          bead = 0.009 + 0.015 * full; stretch = 1 + 0.35 * full * full;
          x = point.x; z = point.z; y = point.y + travel - bead * stretch;
          if (d.clock <= 0) { d.state = 'fall'; d.x = x; d.z = z; d.y = y - travel; d.age = 0; }
        } else if (d.state === 'fall') {
          d.age += dt;
          x = d.x; z = d.z; y = d.y + travel - 0.5 * GRAVITY * d.age * d.age;
          const speed = GRAVITY * d.age;
          bead = 0.019 * Math.max(0.6, 1 - speed * 0.06);
          stretch = 1.2 + speed * 0.7;   // blurred into a streak by its own speed
          if (shown > 0.5 && y <= floor + 0.03) { d.state = 'splash'; d.age = 0; bead = 0; hits[next++ % hits.length].set(x, z, 0, 1.6); }
          else if (y < -7 || y > 8) { d.state = 'wait'; d.clock = rand(0.3, 2.5); bead = 0; }
        } else if (d.state === 'splash') {
          d.age += dt;
          splash = d.age / 0.9;
          if (splash >= 1) { d.state = 'wait'; d.clock = rand(0.3, 2.5); splash = 1; }
          x = d.x; z = d.z;
        }
        put(drops, i, x, y, z, bead, bead * stretch);
        for (let k = 0; k < 2; k++) {   // two rings, one chasing the other
          const s = Math.min(1, Math.max(0, splash * 1.25 - k * 0.25));
          put(rings, i * 2 + k, x, floor + 0.035, z, s > 0 && splash < 1 ? 0.02 + s * 0.3 : 0, 1);
          rings.setColorAt(i * 2 + k, tint.setRGB(0.32, 0.46, 0.6).multiplyScalar((1 - s) * (1 - s) * shown));
        }
        for (let k = 0; k < CROWN; k++) {   // a little crown thrown up where it lands
          const a = (k / CROWN) * Math.PI * 2 + i, t = (splash * 0.9) / 2.2;
          const up = floor + 1.3 * t - 0.5 * GRAVITY * t * t;
          put(flecks, i * CROWN + k, x + Math.sin(a) * t * 0.35, up, z + Math.cos(a) * t * 0.35, splash < 1 && up > floor ? 0.007 : 0);
        }
      });
      drops.instanceMatrix.needsUpdate = flecks.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;
      rings.instanceColor.needsUpdate = true;
    },
  };
}
