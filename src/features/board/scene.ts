import * as T from 'three';
import { cardTexture, type BoardCard } from './cardTexture';

export type Rect = { left: number; top: number; width: number; height: number };
export type BoardScene = {
  hover: (index: number | null) => void;
  /** กล้องพุ่งเข้าหารูป คืนค่าเมื่อถึงแล้ว */
  open: (index: number) => Promise<void>;
  dispose: () => void;
};

const CARD_W = 4.08;
const CARD_H = (CARD_W * 1256) / 792;
/** ระยะจากหมุดถึงขอบบนของรูป */
const PIN = 0.14;
/** ขนาดพื้นที่ที่ต้องเห็นเสมอ หน่วยเดียวกับฉาก */
const VIEW = { width: 18.9, height: 10.7 };

/** สุ่มแบบกำหนดค่าเริ่ม กระดานจึงหน้าตาเหมือนเดิมทุกครั้งที่เปิด */
function random(seed: number) {
  let value = seed;
  return () => (value = (value * 16807) % 2147483647) / 2147483647;
}

function corkTexture(colors: readonly string[], base: string) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const next = random(11);
  g.fillStyle = base;
  g.fillRect(0, 0, 1024, 1024);
  g.globalAlpha = 0.55;
  for (let i = 0; i < 24000; i++) {
    const radius = 2 + next() * 9;
    const kind = next();
    g.fillStyle = colors[kind < 0.16 ? 0 : kind < 0.5 ? 1 : kind < 0.85 ? 2 : 3] ?? base;
    g.beginPath();
    g.ellipse(next() * 1024, next() * 1024, radius, radius * (0.4 + next() * 0.5), next() * 3, 0, 7);
    g.fill();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(4.8, 3);
  return texture;
}

/** แผนที่เมืองที่วาดขึ้นเอง เป็นชั้นรองหลังรูป */
function mapTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1500;
  canvas.height = 860;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const next = random(7);
  g.fillStyle = '#cdb993';
  g.fillRect(0, 0, 1500, 860);
  g.save();
  g.translate(750, 430);
  g.rotate(-0.24);
  g.fillStyle = '#bfa67a';
  g.strokeStyle = '#8b7148';
  for (let x = -950; x < 950; x += 74) {
    for (let y = -700; y < 700; y += 58) {
      if (next() < 0.12) continue;
      g.beginPath();
      g.rect(x + next() * 8, y + next() * 8, 48 + next() * 18, 34 + next() * 14);
      g.fill();
      g.stroke();
    }
  }
  g.restore();
  for (const [color, width] of [['#cdb993', 104], ['#9fb0a4', 82]] as const) {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(-20, 640);
    g.bezierCurveTo(260, 560, 420, 760, 700, 640);
    g.bezierCurveTo(980, 520, 1120, 380, 1520, 470);
    g.stroke();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

/** กระดาษที่ปักหมุดไว้ด้านบน จุดหมุนอยู่ที่หมุด ชายล่างจึงเผยอออกจากกระดาน */
function paper(map: T.Texture, width: number, height: number, curl: number, side: number, tint = '#ffffff') {
  const geometry = new T.PlaneGeometry(width, height, 32, 48);
  const points = geometry.getAttribute('position');
  for (let i = 0; i < points.count; i++) {
    const across = points.getX(i) / width;
    const down = Math.max(0, 0.5 - points.getY(i) / height);
    points.setZ(i, curl * (down ** 2.2 * (0.55 + side * across * 0.9) + 1.4 * across * across * down) + 0.02);
  }
  geometry.translate(0, PIN - height / 2, 0);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ map, color: tint, roughness: 0.9, side: T.DoubleSide }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

const PIN_PROFILE = [[0, 0.02], [0.17, 0.03], [0.18, 0.08], [0.09, 0.13], [0.075, 0.3], [0.13, 0.37], [0.145, 0.44], [0.1, 0.49], [0, 0.5]] as const;

export async function createBoardScene(
  host: HTMLElement,
  cards: BoardCard[],
  { still, onLayout }: { still: boolean; onLayout: (rects: Rect[]) => void },
): Promise<BoardScene> {
  const textures = await Promise.all(cards.map(cardTexture));

  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;
  host.append(renderer.domElement);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(33, 1, 0.1, 100);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  const cork = corkTexture(['#4a2c17', '#83562f', '#a97a4b', '#c79a68'], '#9a6a3f');
  cork.colorSpace = T.SRGBColorSpace;
  const bump = corkTexture(['#282828', '#696969', '#969696', '#cdcdcd'], '#808080');
  cork.anisotropy = bump.anisotropy = anisotropy;
  const wall = new T.Mesh(
    new T.PlaneGeometry(44, 26),
    new T.MeshStandardMaterial({ map: cork, bumpMap: bump, bumpScale: 3.2, roughness: 1, color: '#8c6a5f' }),
  );
  cork.repeat.set(8, 5);
  bump.repeat.set(8, 5);
  wall.receiveShadow = true;
  scene.add(wall);

  const map = mapTexture();
  map.anisotropy = anisotropy;
  const mapPaper = paper(map, 14.4, 8.3, 0.12, 1, '#a89a90');
  mapPaper.position.set(0.9, 4.5, 0.01);
  mapPaper.rotation.z = 0.035;
  scene.add(mapPaper);

  const red = new T.MeshPhysicalMaterial({ color: '#c4121f', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 });
  const yarn = new T.MeshStandardMaterial({ color: '#c01824', roughness: 0.85 });
  const pinShape = new T.LatheGeometry(PIN_PROFILE.map(([x, y]) => new T.Vector2(x, y)), 40);
  const pin = (x: number, y: number, z: number) => {
    const head = new T.Mesh(pinShape, red);
    head.rotation.set(Math.PI / 2 - 0.22, 0, -0.16);
    head.position.set(x, y, z);
    head.castShadow = true;
    scene.add(head);
    return new T.Vector3(x + 0.02, y - 0.02, z + 0.17);
  };
  const thread = (from: T.Vector3, to: T.Vector3) => {
    const middle = from.clone().lerp(to, 0.5);
    middle.y -= from.distanceTo(to) * 0.075;
    middle.z += 0.12;
    const tube = new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(from, middle, to), 80, 0.036, 8), yarn);
    tube.castShadow = true;
    scene.add(tube);
    for (const end of [from, to]) {
      const knot = new T.Mesh(new T.TorusGeometry(0.1, 0.034, 8, 24), yarn);
      knot.position.copy(end);
      knot.castShadow = true;
      scene.add(knot);
    }
  };

  // รูปทุกใบเอียงและสูงต่ำต่างกันเล็กน้อย พอให้รู้สึกว่ามือคนปัก แต่ไม่ซ้อนกัน
  const step = Math.min(4.55, 18.2 / Math.max(1, cards.length));
  const scale = Math.min(1, step / 4.4);
  const photos = textures.map((texture, index) => {
    texture.anisotropy = anisotropy;
    const side = index % 2 ? -1 : 1;
    const front = index === 1 ? 0.1 : 0;
    const mesh = paper(texture, CARD_W * scale * (front ? 1.07 : 0.97), CARD_H * scale * (front ? 1.07 : 0.97), 0.46, side);
    const x = (index - (cards.length - 1) / 2) * step;
    const y = 3.62 + (front ? 0.42 : [0.06, 0.42, 0, -0.26][index % 4] ?? 0);
    mesh.position.set(x, y, 0.08 + front);
    const tilt = [0.04, -0.02, 0.028, -0.045][index % 4] ?? 0;
    mesh.rotation.z = tilt;
    scene.add(mesh);
    return { mesh, tilt, lift: 0, goal: 0, knot: pin(x, y, 0.14 + front) };
  });
  const first = photos[0];
  const last = photos.at(-1);
  if (first && last) {
    photos.slice(1).forEach((photo, index) => thread(photos[index]?.knot ?? first.knot, photo.knot));
    thread(pin(first.mesh.position.x - 3.1, 4.6, 0.02), first.knot);
    thread(last.knot, pin(last.mesh.position.x + 2.75, 2.3, 0.02));
  }

  scene.add(new T.HemisphereLight('#fff1e2', '#3a2a28', 0.85));
  const lamp = new T.SpotLight('#fff3e4', 1750, 60, 0.6, 1, 2);
  lamp.position.set(-7.5, 9.5, 14.5);
  lamp.target.position.set(0.4, -0.3, 0);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048);
  lamp.shadow.radius = 5;
  lamp.shadow.bias = -0.0004;
  lamp.shadow.normalBias = 0.02;
  lamp.shadow.camera.near = 5;
  lamp.shadow.camera.far = 40;
  const fill = new T.DirectionalLight('#9fb6ff', 0.35);
  fill.position.set(9, -2, 10);
  scene.add(lamp, lamp.target, fill);

  // กล้อง: rest คือมุมปกติ zoom ไล่จาก 0 ถึง 1 ตอนพุ่งเข้าหารูป
  const pointer = { x: 0, y: 0 };
  const drift = { x: 0, y: 0 };
  let distance = 18;
  let zoom = 0;
  let zoomTo: T.Vector3 | null = null;
  const eye = new T.Vector3();
  const target = new T.Vector3();
  const corner = new T.Vector3();

  function draw() {
    eye.set(-1.1 + drift.x * 1.1, -1.4 - drift.y * 0.7, distance);
    target.set(0.05, 0.1, 0);
    if (zoomTo) {
      eye.lerp(corner.set(zoomTo.x, zoomTo.y, 6), zoom);
      target.lerp(zoomTo, zoom);
    }
    camera.position.copy(eye);
    camera.lookAt(target);
    for (const { mesh, lift, tilt } of photos) {
      mesh.rotation.x = -0.13 * lift;
      mesh.rotation.z = tilt * (1 - 0.7 * lift);
    }
    renderer.render(scene, camera);
  }

  function layout() {
    const { clientWidth: width, clientHeight: height } = host;
    onLayout(
      photos.map(({ mesh }) => {
        const box = new T.Box3().setFromObject(mesh);
        const xs: number[] = [];
        const ys: number[] = [];
        for (const x of [box.min.x, box.max.x]) {
          for (const y of [box.min.y, box.max.y]) {
            corner.set(x, y, box.max.z).project(camera);
            xs.push(((corner.x + 1) / 2) * width);
            ys.push(((1 - corner.y) / 2) * height);
          }
        }
        const left = Math.min(...xs);
        const top = Math.min(...ys);
        return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
      }),
    );
  }

  // วาดเฉพาะตอนมีอะไรขยับ เพราะผู้ใช้เปิดคู่กับเกม
  let frame = 0;
  let zoomStart = 0;
  let arrived: (() => void) | null = null;
  function tick(now: number) {
    frame = 0;
    let moving = false;
    for (const axis of ['x', 'y'] as const) {
      const gap = pointer[axis] - drift[axis];
      drift[axis] += gap * 0.09;
      moving ||= Math.abs(gap) > 0.002;
    }
    for (const photo of photos) {
      const gap = photo.goal - photo.lift;
      photo.lift += gap * 0.2;
      moving ||= Math.abs(gap) > 0.004;
    }
    if (zoomTo) {
      const progress = Math.min(1, (now - zoomStart) / 420);
      zoom = 1 - (1 - progress) ** 3;
      if (progress < 1) moving = true;
      else arrived?.();
    }
    draw();
    if (moving) wake();
    else layout();
  }
  function wake() {
    frame ||= requestAnimationFrame(tick);
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const half = Math.tan((camera.fov * Math.PI) / 360);
    distance = Math.max(VIEW.height / 2 / half, VIEW.width / 2 / half / camera.aspect);
    draw();
    layout();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const move = (event: PointerEvent) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    wake();
  };
  if (!still) window.addEventListener('pointermove', move);
  resize();

  return {
    hover: (index) => {
      photos.forEach((photo, at) => {
        photo.goal = at === index ? 1 : 0;
        if (still) photo.lift = photo.goal;
      });
      wake();
    },
    open: (index) => {
      const photo = photos[index];
      if (!photo || still) return Promise.resolve();
      zoomTo = new T.Vector3(photo.mesh.position.x, photo.mesh.position.y - 2.4, 0.4);
      zoomStart = performance.now();
      wake();
      return new Promise((resolve) => {
        arrived = resolve;
      });
    },
    dispose: () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('pointermove', move);
      scene.traverse((object) => {
        if (!(object instanceof T.Mesh)) return;
        (object.geometry as T.BufferGeometry).dispose();
        const material = object.material as T.MeshStandardMaterial;
        material.map?.dispose();
        material.bumpMap?.dispose();
        material.dispose();
      });
      lamp.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
