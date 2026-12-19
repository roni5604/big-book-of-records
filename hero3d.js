// סצנת תלת-ממד לדף הבית: גביע זהב וסביבו טבעת תמונות. אם אין WebGL, נשארת קוביית ה-CSS.
import * as THREE from './vendor/three.module.min.js';
window.hero3d = function (el, imgs) {
  if (!el || el.querySelector('canvas')) return;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { return; }
  const W = el.clientWidth || 360, H = Math.max(110, el.clientHeight || 200);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(W, H);
  const cv = renderer.domElement; cv.style.position = 'relative'; cv.style.zIndex = 2; cv.style.touchAction = 'pan-y'; cv.style.maxWidth = '100%';
  el.querySelectorAll('.cube,.ringo').forEach(x => x.remove()); el.appendChild(cv);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(38, W / H, .1, 50); cam.position.set(0, 1.5, 7.4); cam.lookAt(0, .15, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const l1 = new THREE.PointLight(0xfff1c0, 60); l1.position.set(3, 4, 5); scene.add(l1);
  const l2 = new THREE.PointLight(0x8aa0ff, 40); l2.position.set(-4, 1, 3); scene.add(l2);
  const l3 = new THREE.PointLight(0xff9ad5, 25); l3.position.set(0, -2, 4); scene.add(l3);
  // גביע
  const gold = new THREE.MeshPhongMaterial({ color: 0xe9b93a, specular: 0xfff3c4, shininess: 90, emissive: 0x4a3200 });
  const prof = [[0, -1.15], [.62, -1.15], [.62, -1.0], [.2, -.9], [.13, -.45], [.2, -.2], [.55, .05], [.82, .5], [.9, 1.05], [.84, 1.05], [.74, .55], [.48, .15], [0, .1]].map(p => new THREE.Vector2(p[0], p[1]));
  const cup = new THREE.Group(); cup.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 40), gold));
  for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.TorusGeometry(.33, .06, 10, 24, Math.PI * 1.25), gold); h.position.set(s * .88, .62, 0); h.rotation.z = s > 0 ? -Math.PI * .62 : Math.PI * 1.62 - Math.PI * 1.25; cup.add(h); }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(.2), new THREE.MeshPhongMaterial({ color: 0xffffff, emissive: 0xf1d27a, shininess: 120 })); star.position.y = 1.5; cup.add(star);
  cup.scale.setScalar(.92); scene.add(cup);
  // טבעת תמונות
  const ring = new THREE.Group(), R = 2.55, loader = new THREE.TextureLoader();
  imgs.forEach((src, i) => {
    const a = i / imgs.length * Math.PI * 2, g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.PlaneGeometry(1.26, 1.26), new THREE.MeshBasicMaterial({ color: 0xf1d27a, side: THREE.DoubleSide }));
    const mat = new THREE.MeshBasicMaterial({ color: 0x223366, side: THREE.DoubleSide });
    loader.load(src, t => { t.colorSpace = THREE.SRGBColorSpace; mat.map = t; mat.color.set(0xffffff); mat.needsUpdate = true; });
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 1.16), mat); pic.position.z = .01; const back = pic.clone(); back.position.z = -.01; back.rotation.y = Math.PI;
    g.add(frame, pic, back); g.position.set(Math.sin(a) * R, 0, Math.cos(a) * R); g.rotation.y = a; g.userData.ph = i; ring.add(g);
  });
  ring.rotation.x = .12; scene.add(ring);
  // נצנוצים
  const N = 140, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const r = 1.5 + Math.random() * 3.2, a = Math.random() * 6.28; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = (Math.random() - .5) * 3.6; pos[i * 3 + 2] = Math.sin(a) * r; }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xffe9a8, size: .06, transparent: true, opacity: .9 })); scene.add(pts);
  let vel = .006, drag = null;
  cv.addEventListener('pointerdown', e => { drag = e.clientX; });
  addEventListener('pointermove', e => { if (drag == null) return; vel = (e.clientX - drag) * .0009; drag = e.clientX; ring.rotation.y += vel * 6; });
  addEventListener('pointerup', () => { drag = null; });
  const t0 = performance.now();
  (function loop(ts) {
    if (!document.contains(cv)) { renderer.dispose(); return; }
    requestAnimationFrame(loop); const t = (ts - t0) / 1000;
    vel += (.006 * Math.sign(vel || 1) - vel) * .02; ring.rotation.y += vel;
    ring.children.forEach(g => { g.position.y = Math.sin(t * 1.3 + g.userData.ph) * .12; });
    cup.rotation.y = -t * .7; cup.position.y = Math.sin(t * 1.1) * .07; star.rotation.y = t * 2; star.rotation.x = t; pts.rotation.y = t * .05;
    renderer.render(scene, cam);
  })(t0);
};
if (window.__hero && document.contains(window.__hero.el)) window.hero3d(window.__hero.el, window.__hero.imgs);
