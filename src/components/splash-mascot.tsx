// Browser-only: loaded lazily from the splash screen. Animates the user's VRM model with real bones.
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils, type VRM } from "@pixiv/three-vrm";
import mascot from "@/assets/mascot.vrm.asset.json";

const ENTER_END = 1.4, WAVE_END = 3.6, SMILE_END = 4.4, POINT_END = 6.6;
const ease = (x: number) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export default function SplashMascot({ onPoint }: { onPoint: (on: boolean) => void }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: "low-power" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
    camera.position.set(0, 1.25, 3.4);
    camera.lookAt(0, 1.0, 0);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x9fc6dc, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.4);
    sun.position.set(1, 2, 3);
    scene.add(sun);

    const resize = () => {
      const w = el.clientWidth, h = el.clientHeight;
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(el);

    let vrm: VRM | null = null;
    const loader = new GLTFLoader();
    loader.register((p) => new VRMLoaderPlugin(p));
    loader.load(mascot.url, (gltf) => {
      if (disposed) return;
      const v = gltf.userData["vrm"] as VRM;
      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.combineSkeletons(gltf.scene);
      VRMUtils.rotateVRM0(v);
      v.scene.traverse((o) => { o.frustumCulled = false; });
      if (v.lookAt) v.lookAt.target = camera;
      scene.add(v.scene);
      vrm = v;
      start = performance.now();
      el.dataset["sceneReady"] = "1";
    });

    const bone = (n: Parameters<NonNullable<VRM["humanoid"]>["getNormalizedBoneNode"]>[0]) =>
      vrm?.humanoid.getNormalizedBoneNode(n) ?? null;
    let start = 0, last = performance.now(), nextBlink = 2, blinkT = -1, pointing = false;

    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      if (!vrm) return;
      const t = (now - start) / 1000;
      const em = vrm.expressionManager;
      // Position: slide in from the right, then settle.
      const enter = ease(t / ENTER_END);
      vrm.scene.position.x = lerp(1.6, 0.15, enter);
      vrm.scene.position.y = t < ENTER_END ? Math.abs(Math.sin(t * 9)) * 0.025 : 0;
      const breathe = Math.sin(t * 1.8);
      const hips = bone("hips"), spine = bone("spine"), chest = bone("chest"), head = bone("head");
      const ru = bone("rightUpperArm"), rl = bone("rightLowerArm"), rh = bone("rightHand");
      const lu = bone("leftUpperArm"), ll = bone("leftLowerArm");
      // Body turn: face walk direction, then camera, then turn toward the Enter button.
      const turnIn = t < ENTER_END ? lerp(-0.7, 0, enter) : 0;
      const turnPoint = ease((t - SMILE_END) / 0.6) * 0.35;
      if (hips) hips.rotation.y = turnIn + turnPoint * 0.6;
      if (spine) { spine.rotation.x = breathe * 0.015; spine.rotation.z = Math.sin(t * 0.9) * 0.02; }
      if (chest) chest.rotation.x = breathe * 0.02;
      if (head) { head.rotation.z = Math.sin(t * 0.7) * 0.04; head.rotation.x = t > SMILE_END ? 0.08 * ease((t - SMILE_END) / 0.6) : 0; }
      // Left arm relaxed.
      if (lu) lu.rotation.z = 1.2 + breathe * 0.02;
      if (ll) ll.rotation.z = 0.15;
      // Right arm: rest -> wave -> point -> rest.
      let uz = -1.2, ux = 0, lz = -0.15, ly = 0, hz = 0;
      if (t >= ENTER_END && t < WAVE_END) {
        const k = ease((t - ENTER_END) / 0.4) * (1 - ease((t - WAVE_END + 0.4) / 0.4));
        uz = lerp(-1.2, 1.1, k); lz = lerp(-0.15, 0, k); ly = lerp(0, -1.6, k);
        hz = Math.sin((t - ENTER_END) * 11) * 0.45 * k;
      } else if (t >= SMILE_END && t < POINT_END + 99) {
        const k = ease((t - SMILE_END) / 0.6) * (1 - ease((t - POINT_END) / 0.7));
        uz = lerp(-1.2, -0.55, k); ux = lerp(0, -0.9, k); lz = lerp(-0.15, -0.05, k);
      }
      if (ru) { ru.rotation.z = uz; ru.rotation.x = ux; }
      if (rl) { rl.rotation.z = lz; rl.rotation.y = ly; }
      if (rh) rh.rotation.z = hz;
      const isPointing = t >= SMILE_END + 0.4 && t < POINT_END + 0.4;
      if (isPointing !== pointing) { pointing = isPointing; onPoint(pointing); }
      if (em) {
        const smile = ease((t - WAVE_END + 1.2) / 0.6);
        em.setValue("happy", smile * 0.85);
        // Natural blinking.
        if (blinkT < 0 && t > nextBlink) blinkT = 0;
        if (blinkT >= 0) {
          blinkT += dt;
          em.setValue("blink", Math.sin(Math.min(blinkT / 0.16, 1) * Math.PI));
          if (blinkT > 0.16) { blinkT = -1; em.setValue("blink", 0); nextBlink = t + 2.5 + Math.random() * 2.5; }
        }
      }
      vrm.update(dt); // spring bones (hair/clothes), look-at, expressions
      renderer.render(scene, camera);
    };
    renderer.setAnimationLoop(tick);
    const vis = () => renderer.setAnimationLoop(document.hidden ? null : tick);
    document.addEventListener("visibilitychange", vis);

    return () => {
      disposed = true;
      renderer.setAnimationLoop(null);
      document.removeEventListener("visibilitychange", vis);
      ro.disconnect();
      onPoint(false);
      if (vrm) { scene.remove(vrm.scene); VRMUtils.deepDispose(vrm.scene); }
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [onPoint]);
  return <div ref={host} className="splash-mascot" aria-hidden />;
}
