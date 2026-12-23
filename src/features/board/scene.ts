import * as T from 'three';
import { images } from '../../components/images';
import { CARD, closeUp, type Box } from '../../motion/closeUp';
import { cardTexture, type BoardCard } from './cardTexture';

export type BoardScene = {
  /** ย้ายฉากมาแสดงในหน้านี้ */
  attach: (host: HTMLElement, onLayout: (rects: Box[]) => void) => void;
  /** ออกจากหน้า หยุดวาดแต่เก็บฉากไว้ใช้ซ้ำ */
  detach: () => void;
  /** เปลี่ยนรูปบนกระดาน คนชุดเดิมแค่วาดรูปใหม่ คนละชุดจะปลดของเก่าแล้วปักของใหม่ */
  show: (cards: BoardCard[]) => Promise<void>;
  hover: (index: number | null) => void;
  /** กล้องพุ่งเข้าหาใบหน้าจนเต็มจอ */
  zoomIn: (index: number) => Promise<void>;
  /** เริ่มจากใบหน้าเต็มจอแล้วถอยออก */
  zoomOut: (index: number) => void;
};

const CARD_W = 4.08;
const CARD_H = (CARD_W * CARD.height) / CARD.width;
/** ระยะจากหมุดถึงขอบบนของรูป */
const PIN = 0.14;
/** ขนาดพื้นที่ที่ต้องเห็นเสมอ หน่วยเดียวกับฉาก */
const VIEW = { width: 18.9, height: 10.7 };

/** ของที่ติดอยู่บนผนังหลังรูป [รูป, x, y, z, กว้าง, เอียง, สีที่หรี่ลง] */
const CLUTTER = [
  ['print-1', -7.9, 5.35, 0.02, 5.6, 0.09, '#6d6a72'],
  ['print-2', 5.6, 5.3, 0.03, 5.9, -0.07, '#67646c'],
  ['print-3', -5.1, -1.7, 0.03, 5.8, -0.06, '#6d6a72'],
  ['print-5', 1.3, -1.9, 0.05, 5.4, 0.05, '#6d6a72'],
  ['print-4', 8.0, -1.5, 0.03, 5.6, 0.08, '#6d6a72'],
  ['note-1', -9.6, 0.4, 0.05, 2.5, 0.12, '#8d8984'],
  ['note-2', 0.2, 5.6, 0.06, 2.7, -0.1, '#85838c'],
  ['strip-1', 9.7, 3.6, 0.06, 3.4, -0.16, '#85838c'],
] as const;

/** ไม่มีรูปก็ใช้ผนังเรียบ ฉากต้องขึ้นได้เสมอ */
const loadTexture = (name: string) =>
  new Promise<T.Texture | null>((resolve) => {
    if (!__ITEM_IMAGES__) return resolve(null);
    new T.TextureLoader().load(images.board(name), (texture) => {
      texture.colorSpace = T.SRGBColorSpace;
      resolve(texture);
    }, undefined, () => resolve(null));
  });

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

type Photo = {
  mesh: T.Mesh;
  card: BoardCard;
  /** กว้างต่อสูงของภาพครึ่งตัว */
  aspect: number;
  width: number;
  height: number;
  home: T.Vector3;
  tilt: number;
  lift: number;
  goal: number;
  /** ระยะที่ลอยอยู่เหนือกระดาน 0 คือปักแล้ว */
  loose: number;
};
type Cast = { group: T.Group; photos: Photo[]; pins: T.Mesh[]; threads: { tube: T.Mesh; knots: T.Mesh[] }[] };

const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);
/** เลยเป้านิดเดียวแล้วกลับ ให้รู้สึกว่ากดหมุดลงไป */
const easeBack = (t: number) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

export function createBoardScene({ still }: { still: boolean }): BoardScene {
  const renderer = new T.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.NeutralToneMapping;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(33, 1, 0.1, 100);
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  /** ผนังสืบสวน ภาพเดียวกันใช้เป็นความนูนด้วย แฟ้มกับเส้นบนผนังจึงรับแสงโคม */
  const surroundings = Promise.all([loadTexture('wall'), ...CLUTTER.map(([name]) => loadTexture(name))]).then(([wallMap, ...clutter]) => {
    const material = new T.MeshStandardMaterial({ roughness: 0.92, color: wallMap ? '#a29dab' : '#2a2830' });
    if (wallMap) {
      wallMap.anisotropy = anisotropy;
      material.map = material.bumpMap = wallMap;
      material.bumpScale = 5;
    }
    const wall = new T.Mesh(new T.PlaneGeometry(30, 30 * (9 / 16)), material);
    wall.position.set(0, 0.3, 0);
    // แผ่นรองกว้างกว่าผนัง จอที่กว้างมากจะได้ไม่เห็นขอบ
    const beyond = new T.Mesh(new T.PlaneGeometry(90, 50), new T.MeshStandardMaterial({ roughness: 1, color: '#17161a' }));
    beyond.position.z = -0.02;
    wall.receiveShadow = beyond.receiveShadow = true;
    scene.add(beyond, wall);
    clutter.forEach((texture, index) => {
      const place = CLUTTER[index];
      if (!texture || !place) return;
      const [, x, y, z, width, tilt, tint] = place;
      texture.anisotropy = anisotropy;
      const { width: w, height: h } = texture.image as HTMLImageElement;
      const mesh = paper(texture, width, (width * h) / w, 0.05, index % 2 ? -1 : 1, tint);
      (mesh.material as T.MeshStandardMaterial).alphaTest = 0.5;
      mesh.position.set(x, y, z);
      mesh.rotation.z = tilt;
      scene.add(mesh);
    });
  });

  const red = new T.MeshPhysicalMaterial({ color: '#c4121f', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1 });
  const yarn = new T.MeshStandardMaterial({ color: '#c01824', roughness: 0.85 });
  const pinShape = new T.LatheGeometry(PIN_PROFILE.map(([x, y]) => new T.Vector2(x, y)), 40);

  scene.add(new T.HemisphereLight('#dfe4ff', '#1c1a22', 0.75));
  const lamp = new T.SpotLight('#fff0dc', 1900, 60, 0.56, 1, 2);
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

  // การเคลื่อนไหวทั้งหมดเดินด้วยนาฬิกาเดียว ไม่มีอะไรขยับก็ไม่วาด เพราะผู้ใช้เปิดคู่กับเกม
  type Tween = { start: number; duration: number; step: (progress: number) => void; done: () => void };
  const tweens = new Set<Tween>();
  const animate = (duration: number, step: (progress: number) => void, delay = 0) =>
    new Promise<void>((resolve) => {
      if (still || !host) {
        step(1);
        resolve();
        return;
      }
      step(0);
      tweens.add({ start: performance.now() + delay, duration, step, done: resolve });
      wake();
    });

  let host: HTMLElement | null = null;
  let report: ((rects: Box[]) => void) | null = null;
  let cast: Cast = { group: new T.Group(), photos: [], pins: [], threads: [] };
  scene.add(cast.group);

  function build(cards: BoardCard[], textures: Awaited<ReturnType<typeof cardTexture>>[]): Cast {
    const group = new T.Group();
    const pins: T.Mesh[] = [];
    const threads: Cast['threads'] = [];
    const pin = (x: number, y: number, z: number) => {
      const head = new T.Mesh(pinShape, red);
      head.rotation.set(Math.PI / 2 - 0.22, 0, -0.16);
      head.position.set(x, y, z);
      head.castShadow = true;
      group.add(head);
      pins.push(head);
      return new T.Vector3(x + 0.02, y - 0.02, z + 0.17);
    };
    const thread = (from: T.Vector3, to: T.Vector3) => {
      const middle = from.clone().lerp(to, 0.5);
      middle.y -= from.distanceTo(to) * 0.075;
      middle.z += 0.12;
      const tube = new T.Mesh(new T.TubeGeometry(new T.QuadraticBezierCurve3(from, middle, to), 80, 0.036, 8), yarn);
      tube.castShadow = true;
      group.add(tube);
      const knots = [from, to].map((end) => {
        const knot = new T.Mesh(new T.TorusGeometry(0.1, 0.034, 8, 24), yarn);
        knot.position.copy(end);
        knot.castShadow = true;
        group.add(knot);
        return knot;
      });
      threads.push({ tube, knots });
    };

    // รูปทุกใบเอียงและสูงต่ำต่างกันเล็กน้อย พอให้รู้สึกว่ามือคนปัก แต่ไม่ซ้อนกัน
    const step = Math.min(4.55, 18.2 / Math.max(1, cards.length));
    const scale = Math.min(1, step / 4.4);
    const knots: T.Vector3[] = [];
    const photos = cards.flatMap((card, index): Photo[] => {
      const painted = textures[index];
      if (!painted) return [];
      painted.texture.anisotropy = anisotropy;
      const front = index === 1 ? 0.1 : 0;
      const width = CARD_W * scale * (front ? 1.07 : 0.97);
      const height = CARD_H * scale * (front ? 1.07 : 0.97);
      const mesh = paper(painted.texture, width, height, 0.46, index % 2 ? -1 : 1);
      const x = (index - (cards.length - 1) / 2) * step;
      const y = 3.62 + (front ? 0.42 : [0.06, 0.42, 0, -0.26][index % 4] ?? 0);
      group.add(mesh);
      knots.push(pin(x, y, 0.36 + front));
      return [{ mesh, card, aspect: painted.aspect, width, height, home: new T.Vector3(x, y, 0.3 + front), tilt: [0.04, -0.02, 0.028, -0.045][index % 4] ?? 0, lift: 0, goal: 0, loose: 0 }];
    });
    const [first] = photos;
    const last = photos.at(-1);
    if (first && last) {
      const start = pin(first.home.x - 3.1, 4.6, 0.02);
      const line = [start, ...knots, pin(last.home.x + 2.75, 2.3, 0.02)];
      line.slice(1).forEach((to, index) => thread(line[index] ?? start, to));
    }
    return { group, photos, pins, threads };
  }

  function discard({ group, photos, threads }: Cast) {
    scene.remove(group);
    for (const { mesh } of photos) {
      mesh.geometry.dispose();
      const material = mesh.material as T.MeshStandardMaterial;
      material.map?.dispose();
      material.dispose();
    }
    for (const { tube, knots } of threads) for (const mesh of [tube, ...knots]) mesh.geometry.dispose();
  }

  /** ปักรูปทีละใบ กดหมุด แล้วโยงเชือกจากซ้ายไปขวา */
  async function pinUp({ photos, pins, threads }: Cast) {
    for (const { tube, knots } of threads) for (const mesh of [tube, ...knots]) mesh.visible = still;
    const drops = photos.flatMap((photo, index) => [
      animate(420, (t) => { photo.loose = 1 - easeOut(t); }, index * 85),
      animate(260, (t) => pins[index]?.scale.setScalar(Math.max(0.001, easeBack(t))), index * 85 + 300),
    ]);
    const ends = pins.slice(photos.length).map((head) => animate(260, (t) => head.scale.setScalar(Math.max(0.001, easeBack(t))), 300));
    const strings = threads.map(({ tube, knots }, index) => {
      const total = tube.geometry.index?.count ?? 0;
      return animate(230, (t) => {
        tube.visible = t > 0;
        // วาดท่อทีละปล้อง เห็นเป็นเชือกที่กำลังถูกดึงไป
        tube.geometry.setDrawRange(0, Math.floor((total * t) / 48) * 48);
        knots.forEach((knot, end) => { knot.visible = end === 0 ? t > 0 : t === 1; });
      }, 420 + index * 130);
    });
    await Promise.all([...drops, ...ends, ...strings]);
  }

  /** ปลดหมุดแล้วรูปร่วงลงไปนอกจอ */
  async function takeDown({ photos, pins, threads }: Cast) {
    for (const { tube, knots } of threads) for (const mesh of [tube, ...knots]) mesh.visible = false;
    for (const head of pins) head.visible = false;
    await Promise.all(
      photos.map((photo, index) => {
        const { x, y } = photo.home;
        const swing = index % 2 ? 0.5 : -0.4;
        return animate(360, (t) => {
          photo.home.set(x + swing * t, y - 13 * t * t, photo.home.z);
          photo.tilt = swing * t;
        }, index * 45);
      }),
    );
  }

  // กล้อง: approach ไล่จาก 0 (มุมปกติ) ถึง 1 (ใบหน้าเต็มจอ)
  const pointer = { x: 0, y: 0 };
  const drift = { x: 0, y: 0 };
  let distance = 18;
  let approach = 0;
  let subject: Photo | null = null;
  const eye = new T.Vector3();
  const target = new T.Vector3();
  const point = new T.Vector3();

  function draw() {
    for (const photo of cast.photos) {
      const { mesh, home, tilt, lift, loose } = photo;
      const flat = photo === subject ? 1 - approach : 1;
      mesh.position.set(home.x, home.y + loose * 0.7, home.z + loose * 2.4);
      mesh.rotation.set(-0.13 * lift * flat - 0.25 * loose, 0, (tilt * (1 - 0.7 * lift) + loose * (tilt > 0 ? 0.22 : -0.22)) * flat);
    }
    eye.set(-1.1 + drift.x * 1.1, -1.4 - drift.y * 0.7, distance);
    target.set(0.05, 0.1, 0);
    if (subject && approach > 0 && host) {
      const size = { width: host.clientWidth, height: host.clientHeight };
      const { center, scale } = closeUp(size, subject.aspect);
      const unit = subject.width / CARD.width;
      point.set(
        subject.home.x + (CARD.pad + center.x - CARD.width / 2) * unit,
        subject.home.y + PIN - (CARD.pad + center.y) * unit,
        subject.home.z + 0.08,
      );
      target.lerp(point, approach);
      // ระยะที่ทำให้หนึ่งหน่วยของรูปถ่ายใหญ่เท่ากับในกรอบโคลสอัป
      point.z += (size.height * unit) / scale / 2 / Math.tan((camera.fov * Math.PI) / 360);
      eye.lerp(point, approach);
    }
    camera.position.copy(eye);
    camera.lookAt(target);
    renderer.render(scene, camera);
  }

  function layout() {
    if (!host || !report) return;
    const { clientWidth: width, clientHeight: height } = host;
    report(
      cast.photos.map(({ mesh }) => {
        const box = new T.Box3().setFromObject(mesh);
        const xs: number[] = [];
        const ys: number[] = [];
        for (const x of [box.min.x, box.max.x]) {
          for (const y of [box.min.y, box.max.y]) {
            point.set(x, y, box.max.z).project(camera);
            xs.push(((point.x + 1) / 2) * width);
            ys.push(((1 - point.y) / 2) * height);
          }
        }
        const left = Math.min(...xs);
        const top = Math.min(...ys);
        return { left, top, width: Math.max(...xs) - left, height: Math.max(...ys) - top };
      }),
    );
  }

  let frame = 0;
  let before = 0;
  function tick(now: number) {
    frame = 0;
    // จอ 144 Hz กับ 60 Hz ต้องเคลื่อนเร็วเท่ากัน
    const elapsed = Math.min(50, before ? now - before : 16);
    let moving = false;
    const follow = (from: number, to: number, speed: number) => from + (to - from) * (1 - Math.exp(-elapsed / speed));
    for (const axis of ['x', 'y'] as const) {
      drift[axis] = follow(drift[axis], pointer[axis], 170);
      moving ||= Math.abs(pointer[axis] - drift[axis]) > 0.002;
    }
    for (const photo of cast.photos) {
      photo.lift = follow(photo.lift, photo.goal, 75);
      moving ||= Math.abs(photo.goal - photo.lift) > 0.004;
    }
    const finished: Tween[] = [];
    for (const tween of tweens) {
      const progress = Math.min(1, (now - tween.start) / tween.duration);
      if (progress >= 0) tween.step(progress);
      if (progress === 1) finished.push(tween);
    }
    for (const tween of finished) tweens.delete(tween);
    draw();
    for (const tween of finished) tween.done();
    if (moving || tweens.size) {
      before = now;
      wake();
    } else {
      before = 0;
      layout();
    }
  }
  function wake() {
    if (host) frame ||= requestAnimationFrame(tick);
  }

  function resize() {
    if (!host) return;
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
  const move = (event: PointerEvent) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
    wake();
  };

  let turn = 0;
  return {
    attach: (next, onLayout) => {
      host = next;
      report = onLayout;
      host.append(renderer.domElement);
      observer.observe(host);
      if (!still) window.addEventListener('pointermove', move);
      resize();
    },
    detach: () => {
      cancelAnimationFrame(frame);
      frame = before = 0;
      // จบทุกอย่างที่ค้าง จะได้ไม่มีรูปลอยอยู่ตอนกลับมา
      for (const tween of [...tweens]) {
        tween.step(1);
        tween.done();
      }
      tweens.clear();
      observer.disconnect();
      window.removeEventListener('pointermove', move);
      for (const photo of cast.photos) photo.goal = photo.lift = 0;
      renderer.domElement.remove();
      host = report = null;
    },
    show: async (cards) => {
      const mine = ++turn;
      const [textures] = await Promise.all([Promise.all(cards.map(cardTexture)), surroundings]);
      if (mine !== turn) {
        for (const { texture } of textures) texture.dispose();
        return;
      }
      const sameCast = cards.length === cast.photos.length && cards.every(({ id }, index) => cast.photos[index]?.card.id === id);
      if (sameCast) {
        cast.photos.forEach((photo, index) => {
          const painted = textures[index];
          if (!painted) return;
          painted.texture.anisotropy = anisotropy;
          const material = photo.mesh.material as T.MeshStandardMaterial;
          material.map?.dispose();
          material.map = painted.texture;
          photo.card = cards[index] ?? photo.card;
        });
        draw();
        layout();
        return;
      }
      const old = cast;
      subject = null;
      approach = 0;
      await takeDown(old);
      discard(old);
      if (mine !== turn) {
        for (const { texture } of textures) texture.dispose();
        cast = { group: new T.Group(), photos: [], pins: [], threads: [] };
        return;
      }
      cast = build(cards, textures);
      scene.add(cast.group);
      const pinned = pinUp(cast);
      draw();
      layout();
      await pinned;
    },
    hover: (index) => {
      cast.photos.forEach((photo, at) => {
        photo.goal = at === index ? 1 : 0;
        if (still) photo.lift = photo.goal;
      });
      wake();
    },
    zoomIn: (index) => {
      subject = cast.photos[index] ?? null;
      return animate(620, (t) => { approach = easeInOut(t); });
    },
    zoomOut: (index) => {
      subject = cast.photos[index] ?? null;
      // ค้างไว้ครู่หนึ่งให้ฉากบังจางหมดก่อนกล้องขยับ ไม่อย่างนั้นจะเห็นภาพซ้อน
      void animate(1050, (t) => { approach = 1 - easeInOut(t); }, 130);
      draw();
    },
  };
}
