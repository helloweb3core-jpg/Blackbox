import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { MTLLoader } from 'three/examples/jsm/loaders/MTLLoader.js';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export function create(container, opts){
  opts = opts || {};
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const el = renderer.domElement;
  el.style.width = '100%'; el.style.height = '100%'; el.style.display = 'block'; el.style.outline = 'none';
  container.appendChild(el);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(opts.bg || '#2b2c30');
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 1000);
  const key = new THREE.DirectionalLight(0xffffff, 1.4);
  key.position.set(1, 1.6, 2);
  camera.add(key);
  scene.add(camera);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x3a3a3a, 0.55));
  const controls = new OrbitControls(camera, el);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;

  let model = null, grid = null, disposed = false, raf = 0, home = null;
  const state = { wire: false, flat: false, grid: opts.grid !== false };
  const stats = { tris: 0, verts: 0, size: { x: 0, y: 0, z: 0 } };

  function resize(){
    const w = Math.max(2, container.clientWidth), h = Math.max(2, container.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  function eachMaterial(fn){
    if (!model) return;
    model.traverse(o => {
      if (!o.isMesh) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach(m => { if (m) fn(m, o); });
    });
  }
  function applyState(){
    eachMaterial(m => { m.wireframe = state.wire; m.flatShading = state.flat; m.needsUpdate = true; });
    if (grid) grid.visible = state.grid;
  }
  function frameModel(){
    const box = new THREE.Box3().setFromObject(model);
    if (box.isEmpty()) box.set(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1));
    const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(size.length() / 2, 1e-4);
    const dist = radius / Math.sin(THREE.MathUtils.degToRad(camera.fov / 2)) * 1.05;
    const dir = new THREE.Vector3(0.75, 0.5, 1).normalize();
    camera.near = Math.max(radius / 500, 1e-4);
    camera.far = radius * 200;
    camera.position.copy(center).addScaledVector(dir, dist);
    camera.updateProjectionMatrix();
    controls.target.copy(center);
    controls.update();
    home = { pos: camera.position.clone(), target: center.clone() };
    if (grid){ scene.remove(grid); grid.geometry.dispose(); }
    const maxDim = Math.max(size.x, size.y, size.z, 1e-4);
    const step = Math.pow(10, Math.ceil(Math.log10(maxDim)) - 1);
    const span = Math.ceil(maxDim * 2.4 / step) * step;
    const dark = isDark();
    grid = new THREE.GridHelper(span, Math.max(2, Math.round(span / step)), dark ? 0x8a8f98 : 0x555a62, dark ? 0x4a4d53 : 0xb4b8be);
    grid.position.set(center.x, box.min.y, center.z);
    grid.visible = state.grid;
    scene.add(grid);
    stats.size = { x: size.x, y: size.y, z: size.z };
  }
  function isDark(){ const c = scene.background; return (c.r * 0.299 + c.g * 0.587 + c.b * 0.114) < 0.5; }
  function count(){
    let tris = 0, verts = 0;
    model.traverse(o => {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry, pos = g.attributes.position;
      if (!pos) return;
      verts += pos.count;
      tris += g.index ? g.index.count / 3 : pos.count / 3;
    });
    stats.tris = Math.round(tris); stats.verts = verts;
  }
  async function load(url, ext){
    ext = String(ext || '').toLowerCase();
    const base = url.slice(0, url.lastIndexOf('/') + 1);
    const manager = new THREE.LoadingManager();
    manager.onError = () => {};
    let obj;
    if (ext === 'glb' || ext === 'gltf'){
      obj = (await new GLTFLoader(manager).loadAsync(url)).scene;
    } else if (ext === 'obj'){
      const res = await fetch(url);
      if (!res.ok) throw new Error('Could not read the OBJ file');
      const text = await res.text();
      const loader = new OBJLoader(manager);
      let hasMtl = false;
      const m = /^mtllib\s+(.+?)\s*$/m.exec(text);
      const mtlName = m ? m[1] : url.slice(url.lastIndexOf('/') + 1).replace(/\.obj$/i, '.mtl');
      try {
        const mats = await new MTLLoader(manager).setResourcePath(base).loadAsync(base + mtlName.split('/').map(encodeURIComponent).join('/'));
        mats.preload();
        loader.setMaterials(mats);
        hasMtl = true;
      } catch (e){}
      obj = loader.parse(text);
      if (!hasMtl){
        const mat = new THREE.MeshStandardMaterial({ color: 0xb9bdc5, roughness: 0.62, metalness: 0.04 });
        obj.traverse(o => { if (o.isMesh) o.material = mat; });
      }
    } else if (ext === 'fbx'){
      obj = await new FBXLoader(manager).loadAsync(url);
    } else throw new Error('Unsupported 3D format: ' + ext);
    obj.traverse(o => {
      if (o.isMesh && o.geometry && !o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      if (o.isLight || o.isCamera) o.visible = false;
    });
    if (model) scene.remove(model);
    model = obj;
    scene.add(model);
    count();
    frameModel();
    applyState();
    resize();
    renderer.render(scene, camera);
    return getStats();
  }
  function getStats(){ return { tris: stats.tris, verts: stats.verts, size: { ...stats.size } }; }
  function loop(){
    if (disposed) return;
    raf = requestAnimationFrame(loop);
    controls.update();
    renderer.render(scene, camera);
  }
  function start(){ if (!raf && !disposed) loop(); }
  function snapshot(){ renderer.render(scene, camera); return el.toDataURL('image/png'); }
  function dispose(){
    disposed = true;
    cancelAnimationFrame(raf);
    controls.dispose();
    try { pmrem.dispose(); } catch (e){}
    scene.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      mats.forEach(m => { for (const k in m){ const v = m[k]; if (v && v.isTexture) v.dispose(); } m.dispose && m.dispose(); });
    });
    renderer.dispose();
    try { renderer.forceContextLoss(); } catch (e){}
    if (el.parentNode) el.parentNode.removeChild(el);
  }
  resize();
  return {
    load, resize, start, snapshot, dispose, stats: getStats,
    setWireframe(v){ state.wire = !!v; applyState(); },
    setFlat(v){ state.flat = !!v; applyState(); },
    setGrid(v){ state.grid = !!v; applyState(); },
    setBackground(hex){ scene.background = new THREE.Color(hex); if (model) { const t = controls.target.clone(), p = camera.position.clone(); frameModel(); camera.position.copy(p); controls.target.copy(t); controls.update(); } },
    resetView(){ if (!home) return; camera.position.copy(home.pos); controls.target.copy(home.target); controls.update(); },
    state: () => ({ ...state })
  };
}
