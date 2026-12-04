import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import * as THREE from 'three';
import { getGlazeById } from '../data/glazes';
import {
  CeramicAudioAdapter,
  CeramicProfile,
  CraftAct,
  GallerySettings,
  GlazeId,
  KilnState,
  MotifBand,
  MotifId,
  PaintLayerSnapshot,
  PaintSettings,
  PigmentId,
  SculptTool,
} from '../types/ceramic';
import {
  buildCeramicGeometry,
  buildPresetGuideGroup,
  sculptCeramicProfile,
} from './CeramicGeometry';
import { KilnEffects } from './KilnEffects';
import { createStudioEnvironment } from './StudioEnvironment';
import { TextureComposer } from './TextureComposer';
import { TraditionalEnvironment } from './TraditionalEnvironment';

export interface CeramicStageHandle {
  stampMotif: (motifId: MotifId, band: MotifBand, pigment: PigmentId) => void;
  clearPaint: () => void;
  getWebGLCanvas: () => HTMLCanvasElement | null;
  exportPaintDataUrl: () => string;
  getPaintSnapshot: () => PaintLayerSnapshot | null;
  restorePaintSnapshot: (snapshot: PaintLayerSnapshot) => void;
  loadPaintDataUrl: (dataUrl: string) => void;
  triggerCrackleReplay: () => void;
  triggerLogBurst: () => void;
}

interface CeramicStageProps {
  act: CraftAct;
  profile: CeramicProfile;
  onProfileChange: (next: CeramicProfile, commitHistory?: boolean) => void;
  sculptTool: SculptTool;
  wheelSpeed: number;
  guideProfile: CeramicProfile | null;
  paintSettings: PaintSettings;
  glazeId: GlazeId;
  kilnState: KilnState;
  gallerySettings: GallerySettings;
  onCrackleProgressChange: (progress: number) => void;
  audioAdapter: CeramicAudioAdapter;
  onBrushStrokeStart?: () => void;
  onBrushStrokeCommit?: () => void;
  onStageInteractStart?: () => void;
  onPorcelainTapFeedback?: (normalizedHeight: number, radius: number) => void;
}

export const CeramicStage = forwardRef<CeramicStageHandle, CeramicStageProps>(
  function CeramicStage(props, ref) {
    const {
      act,
      profile,
      guideProfile,
      paintSettings,
      glazeId,
      kilnState,
      gallerySettings,
    } = props;

    const mountRef = useRef<HTMLDivElement | null>(null);

    // Keep latest reactive props in refs for the 60fps Three.js loop & pointer handlers
    const propsRef = useRef(props);
    propsRef.current = props;

    // Three.js object refs
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const composerRef = useRef<TextureComposer | null>(null);
    const vesselMeshRef = useRef<THREE.Mesh | null>(null);
    const vesselPivotRef = useRef<THREE.Group | null>(null);
    const baseSealMeshRef = useRef<THREE.Mesh | null>(null);
    const vesselMaterialRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
    const guideContainerRef = useRef<THREE.Group | null>(null);
    const wheelGroupRef = useRef<THREE.Group | null>(null);
    const wheelTopMatRef = useRef<THREE.MeshStandardMaterial | null>(null);
    const envTexRef = useRef<THREE.Texture | null>(null);
    const kilnEffectsRef = useRef<KilnEffects | null>(null);

    // Camera spherical orbit state (smooth damped)
    const orbitRef = useRef({
      theta: 0.2,
      phi: 1.36,
      radius: 6.45,
      targetTheta: 0.2,
      targetPhi: 1.36,
      targetRadius: 6.45,
      targetY: 1.32,
      currentY: 1.32,
    });

    // Crackle internal animation state
    const crackleStateRef = useRef({
      progress: 0,
      animating: false,
      lastReported: 0,
    });

    // Pointer interaction state
    const pointerStateRef = useRef<{
      mode: 'none' | 'sculpt' | 'paint' | 'orbit';
      pointerId: number;
      lastX: number;
      lastY: number;
      downX: number;
      downY: number;
      sculptSide: number;
      sculptNormY: number;
      lastUv: { u: number; v: number } | null;
      dirtyProfile: boolean;
      dirtyPaint: boolean;
    }>({
      mode: 'none',
      pointerId: -1,
      lastX: 0,
      lastY: 0,
      downX: 0,
      downY: 0,
      sculptSide: 1,
      sculptNormY: 0.5,
      lastUv: null,
      dirtyProfile: false,
      dirtyPaint: false,
    });

    const rebuildVesselGeometry = (nextProfile: CeramicProfile) => {
      const mesh = vesselMeshRef.current;
      const sealMesh = baseSealMeshRef.current;
      if (!mesh) return;
      const oldGeo = mesh.geometry;
      mesh.geometry = buildCeramicGeometry(nextProfile, 96);
      oldGeo.dispose();

      // Scale & position bottom recessed foot seal disc
      if (sealMesh) {
        const footR = Math.max(0.18, nextProfile.points[0].r * 0.78);
        sealMesh.scale.set(footR, footR, 1);
        sealMesh.position.y = 0.068;
      }
    };

    const refreshComposer = () => {
      const composer = composerRef.current;
      if (!composer) return;
      const p = propsRef.current;
      composer.compose({
        act: p.act,
        glazeId: p.glazeId,
        kilnMaturity: p.kilnState.maturity,
        crackleProgress: crackleStateRef.current.progress,
      });
    };

    useImperativeHandle(ref, () => ({
      stampMotif(motifId, band, pigment) {
        const composer = composerRef.current;
        if (!composer) return;
        composer.stampMotif(motifId, band, pigment);
        refreshComposer();
        propsRef.current.audioAdapter.onMotifStamp(motifId);
        propsRef.current.onBrushStrokeCommit?.();
      },
      clearPaint() {
        const composer = composerRef.current;
        if (!composer) return;
        composer.clearPaint();
        refreshComposer();
        propsRef.current.onBrushStrokeCommit?.();
      },
      getWebGLCanvas() {
        return rendererRef.current?.domElement ?? null;
      },
      exportPaintDataUrl() {
        return composerRef.current?.exportPaintDataUrl() ?? '';
      },
      getPaintSnapshot() {
        return composerRef.current?.getPaintSnapshot() ?? null;
      },
      restorePaintSnapshot(snapshot) {
        composerRef.current?.restorePaintSnapshot(snapshot);
        refreshComposer();
      },
      loadPaintDataUrl(dataUrl) {
        composerRef.current?.loadPaintDataUrl(dataUrl, () => refreshComposer());
      },
      triggerCrackleReplay() {
        crackleStateRef.current.progress = 0;
        crackleStateRef.current.animating = true;
        crackleStateRef.current.lastReported = 0;
        propsRef.current.onCrackleProgressChange(0);
        refreshComposer();
      },
      triggerLogBurst() {
        kilnEffectsRef.current?.triggerLogBurst();
      },
    }));

    // Initialize Three.js WebGL scene once
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color('#0c0e13');
      scene.fog = new THREE.FogExp2('#0c0e13', 0.042);
      sceneRef.current = scene;

      const camera = new THREE.PerspectiveCamera(
        38,
        container.clientWidth / Math.max(1, container.clientHeight),
        0.1,
        60
      );
      cameraRef.current = camera;

      const renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        preserveDrawingBuffer: true, // Needed for clean museum PNG export
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.setSize(container.clientWidth, container.clientHeight);
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      container.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      // Studio HDR-like procedural reflection map
      const envMap = createStudioEnvironment(renderer, 'museum');
      scene.environment = envMap;
      envTexRef.current = envMap;

      // Lights
      const hemi = new THREE.HemisphereLight('#d6e2ef', '#241b16', 0.65);
      scene.add(hemi);

      const keyLight = new THREE.DirectionalLight('#fff2df', 2.0);
      keyLight.position.set(4.6, 7.2, 5.2);
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 20;
      keyLight.shadow.bias = -0.0005;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#9bc7e8', 1.25);
      rimLight.position.set(-5.5, 4.2, -4.4);
      scene.add(rimLight);

      const fillLight = new THREE.PointLight('#ffe0bc', 0.65, 16);
      fillLight.position.set(-3.2, 1.5, 3.8);
      scene.add(fillLight);

      // Traditional Chinese workshop & wood-fired kiln 3D architectural environment
      const traditionalEnv = new TraditionalEnvironment();
      scene.add(traditionalEnv.group);

      // Pottery wheel / Exhibition plinth group
      const wheelGroup = new THREE.Group();
      const wheelTopGeo = new THREE.CylinderGeometry(1.62, 1.72, 0.18, 72);
      const wheelTopMat = new THREE.MeshStandardMaterial({
        color: '#2c2520',
        roughness: 0.46,
        metalness: 0.25,
      });
      wheelTopMatRef.current = wheelTopMat;
      const wheelTop = new THREE.Mesh(wheelTopGeo, wheelTopMat);
      wheelTop.position.y = -0.09;
      wheelTop.receiveShadow = true;
      wheelTop.castShadow = true;
      wheelGroup.add(wheelTop);

      // Subtle inlaid brass ring around the turntable / museum plinth
      const brassRingGeo = new THREE.TorusGeometry(1.63, 0.015, 12, 96);
      brassRingGeo.rotateX(Math.PI / 2);
      const brassRingMat = new THREE.MeshStandardMaterial({
        color: '#c9a66b',
        roughness: 0.3,
        metalness: 0.85,
      });
      const brassRing = new THREE.Mesh(brassRingGeo, brassRingMat);
      brassRing.position.y = -0.005;
      wheelGroup.add(brassRing);

      // Lower pedestal shaft
      const baseGeo = new THREE.CylinderGeometry(1.15, 1.38, 0.24, 48);
      const baseMat = new THREE.MeshStandardMaterial({
        color: '#16181e',
        roughness: 0.6,
        metalness: 0.3,
      });
      const baseMesh = new THREE.Mesh(baseGeo, baseMat);
      baseMesh.position.y = -0.26;
      wheelGroup.add(baseMesh);

      scene.add(wheelGroup);
      wheelGroupRef.current = wheelGroup;

      // Texture composer
      const composer = new TextureComposer();
      composerRef.current = composer;

      // Vessel pivot (allows smooth tilting when inspecting bottom seal in Act 4)
      const vesselPivot = new THREE.Group();
      scene.add(vesselPivot);
      vesselPivotRef.current = vesselPivot;

      const vesselMat = new THREE.MeshPhysicalMaterial({
        map: composer.colorTexture,
        bumpMap: composer.bumpTexture,
        bumpScale: 0.025,
        roughness: 0.56,
        metalness: 0.02,
        clearcoat: 0.1,
        clearcoatRoughness: 0.35,
        emissive: new THREE.Color('#000000'),
        emissiveIntensity: 0,
        envMapIntensity: 1.15,
      });
      vesselMaterialRef.current = vesselMat;

      const vesselGeo = buildCeramicGeometry(propsRef.current.profile, 96);
      const vesselMesh = new THREE.Mesh(vesselGeo, vesselMat);
      vesselMesh.castShadow = true;
      vesselMesh.receiveShadow = true;
      vesselPivot.add(vesselMesh);
      vesselMeshRef.current = vesselMesh;

      // Recessed bottom foot seal disc ("底款印章")
      const sealGeo = new THREE.CircleGeometry(1, 48);
      sealGeo.rotateX(Math.PI / 2); // Faces downward (-Y)
      const sealMat = new THREE.MeshStandardMaterial({
        map: composer.sealTexture,
        roughness: 0.82,
        metalness: 0.02,
      });
      const sealMesh = new THREE.Mesh(sealGeo, sealMat);
      const initFootR = Math.max(0.18, propsRef.current.profile.points[0].r * 0.78);
      sealMesh.scale.set(initFootR, initFootR, 1);
      sealMesh.position.y = 0.068;
      vesselMesh.add(sealMesh);
      baseSealMeshRef.current = sealMesh;

      // Classical preset ghost guide container
      const guideContainer = new THREE.Group();
      scene.add(guideContainer);
      guideContainerRef.current = guideContainer;

      // Particle & kiln fire effects
      const kilnEffects = new KilnEffects();
      kilnEffectsRef.current = kilnEffects;
      scene.add(kilnEffects.group);

      // Raycaster for 3D painting & tapping
      const raycaster = new THREE.Raycaster();
      const ndc = new THREE.Vector2();

      const getCanvasNdc = (clientX: number, clientY: number) => {
        const rect = renderer.domElement.getBoundingClientRect();
        ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
        ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
        return rect;
      };

      const onPointerDown = (e: PointerEvent) => {
        const p = propsRef.current;
        p.onStageInteractStart?.();
        const rect = getCanvasNdc(e.clientX, e.clientY);
        const ps = pointerStateRef.current;

        ps.pointerId = e.pointerId;
        ps.lastX = e.clientX;
        ps.lastY = e.clientY;
        ps.downX = e.clientX;
        ps.downY = e.clientY;
        ps.lastUv = null;
        ps.dirtyProfile = false;
        ps.dirtyPaint = false;

        renderer.domElement.setPointerCapture(e.pointerId);

        if (e.button === 2 || e.shiftKey) {
          ps.mode = 'orbit';
          return;
        }

        if (p.act === 'sculpt') {
          // Check if pointer is in the central sculpting corridor around the clay
          const cx = rect.left + rect.width * 0.5;
          ps.sculptSide = e.clientX >= cx ? 1 : -1;

          // Project pointer ray to z=0 vertical plane to measure clay height directly
          raycaster.setFromCamera(ndc, camera);
          const hitPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
          const worldPt = new THREE.Vector3();
          // Use camera-facing vertical plane passing through origin
          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          camDir.y = 0;
          if (camDir.lengthSq() > 0.001) {
            camDir.normalize();
            hitPlane.setFromNormalAndCoplanarPoint(camDir, new THREE.Vector3(0, 0, 0));
          }
          raycaster.ray.intersectPlane(hitPlane, worldPt);

          const distFromAxis = Math.hypot(worldPt.x, worldPt.z);
          if (distFromAxis < 2.25 && worldPt.y >= -0.2 && worldPt.y <= p.profile.height + 0.55) {
            ps.mode = 'sculpt';
            ps.sculptNormY = Math.max(0, Math.min(1, worldPt.y / p.profile.height));
          } else {
            ps.mode = 'orbit';
          }
          return;
        }

        if (p.act === 'paint') {
          if (p.paintSettings.orbitMode) {
            ps.mode = 'orbit';
            return;
          }
          if (vesselMeshRef.current) {
            raycaster.setFromCamera(ndc, camera);
            const hits = raycaster.intersectObject(vesselMeshRef.current, false);
            if (hits.length > 0 && hits[0].uv) {
              const uv = hits[0].uv;
              // Only paint outer wall region
              if (uv.y >= 0.015 && uv.y <= 0.97) {
                p.onBrushStrokeStart?.();
                ps.mode = 'paint';
                ps.lastUv = { u: uv.x, v: uv.y };
                ps.dirtyPaint = true;
                composer.paintAtUv(
                  uv.x,
                  uv.y,
                  p.paintSettings.pigment,
                  p.paintSettings.brushSize,
                  p.paintSettings.wetness
                );
                refreshComposer();
                p.audioAdapter.onBrushStroke(0.5, p.paintSettings.wetness);
                return;
              }
            }
          }
          ps.mode = 'orbit';
          return;
        }

        // Act 3 (Kiln) & Act 4 (Gallery): orbit freely
        ps.mode = 'orbit';
      };

      const onPointerMove = (e: PointerEvent) => {
        const ps = pointerStateRef.current;
        if (ps.mode === 'none' || ps.pointerId !== e.pointerId) return;

        const p = propsRef.current;
        const dx = e.clientX - ps.lastX;
        const dy = e.clientY - ps.lastY;
        ps.lastX = e.clientX;
        ps.lastY = e.clientY;

        if (ps.mode === 'orbit') {
          orbitRef.current.targetTheta -= dx * 0.008;
          orbitRef.current.targetPhi = Math.max(
            0.35,
            Math.min(2.15, orbitRef.current.targetPhi - dy * 0.0065)
          );
          return;
        }

        if (ps.mode === 'sculpt') {
          const rect = getCanvasNdc(e.clientX, e.clientY);
          const cx = rect.left + rect.width * 0.5;
          const side = e.clientX >= cx ? 1 : -1;
          ps.sculptSide = side;

          // Intersect camera-facing vertical plane through vessel axis
          raycaster.setFromCamera(ndc, camera);
          const camDir = new THREE.Vector3();
          camera.getWorldDirection(camDir);
          camDir.y = 0;
          camDir.normalize();
          const hitPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
            camDir,
            new THREE.Vector3(0, 0, 0)
          );
          const worldPt = new THREE.Vector3();
          raycaster.ray.intersectPlane(hitPlane, worldPt);

          const normY = Math.max(0, Math.min(1, worldPt.y / Math.max(0.5, p.profile.height)));
          ps.sculptNormY = normY;

          // Drag outward from centerline expands radius; inward narrows radius
          const radialDelta = (dx * side) / Math.max(180, rect.width * 0.34);
          const heightDelta = -dy / Math.max(220, rect.height * 0.42);

          const nextProfile = sculptCeramicProfile(
            p.profile,
            normY,
            radialDelta * 1.15,
            heightDelta * 0.85,
            p.sculptTool
          );
          ps.dirtyProfile = true;
          p.onProfileChange(nextProfile, false);
          p.audioAdapter.onClayDeform(Math.min(1, Math.hypot(dx, dy) / 24), normY);
          return;
        }

        if (ps.mode === 'paint' && vesselMeshRef.current) {
          getCanvasNdc(e.clientX, e.clientY);
          raycaster.setFromCamera(ndc, camera);
          const hits = raycaster.intersectObject(vesselMeshRef.current, false);
          if (hits.length > 0 && hits[0].uv) {
            const uv = hits[0].uv;
            if (uv.y >= 0.015 && uv.y <= 0.97) {
              composer.paintAtUv(
                uv.x,
                uv.y,
                p.paintSettings.pigment,
                p.paintSettings.brushSize,
                p.paintSettings.wetness,
                ps.lastUv ?? undefined
              );
              ps.lastUv = { u: uv.x, v: uv.y };
              ps.dirtyPaint = true;
              refreshComposer();
              p.audioAdapter.onBrushStroke(
                Math.min(1, Math.hypot(dx, dy) / 18),
                p.paintSettings.wetness
              );
            }
          } else {
            ps.lastUv = null;
          }
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        const ps = pointerStateRef.current;
        if (ps.pointerId !== e.pointerId) return;
        const p = propsRef.current;

        if (ps.dirtyProfile) {
          p.onProfileChange(p.profile, true);
        }
        if (ps.dirtyPaint) {
          p.onBrushStrokeCommit?.();
        }

        // Gallery tap resonance cue ("听瓷")
        if (p.act === 'gallery' && Math.hypot(e.clientX - ps.downX, e.clientY - ps.downY) < 6) {
          getCanvasNdc(e.clientX, e.clientY);
          if (vesselMeshRef.current) {
            raycaster.setFromCamera(ndc, camera);
            const hits = raycaster.intersectObject(vesselMeshRef.current, false);
            if (hits.length > 0 && hits[0].uv) {
              const normH = hits[0].uv.y;
              const idx = Math.min(
                p.profile.points.length - 1,
                Math.max(0, Math.round(normH * (p.profile.points.length - 1)))
              );
              const radius = p.profile.points[idx].r;
              p.audioAdapter.onPorcelainTap(normH, radius);
              p.onPorcelainTapFeedback?.(normH, radius);
            }
          }
        }

        ps.mode = 'none';
        ps.pointerId = -1;
        ps.lastUv = null;
        ps.dirtyProfile = false;
        ps.dirtyPaint = false;
        if (renderer.domElement.hasPointerCapture(e.pointerId)) {
          renderer.domElement.releasePointerCapture(e.pointerId);
        }
      };

      const onWheel = (e: WheelEvent) => {
        e.preventDefault();
        orbitRef.current.targetRadius = Math.max(
          3.1,
          Math.min(7.6, orbitRef.current.targetRadius + e.deltaY * 0.0032)
        );
      };

      const onContextMenu = (e: MouseEvent) => e.preventDefault();

      const dom = renderer.domElement;
      dom.addEventListener('pointerdown', onPointerDown);
      dom.addEventListener('pointermove', onPointerMove);
      dom.addEventListener('pointerup', onPointerUp);
      dom.addEventListener('pointercancel', onPointerUp);
      dom.addEventListener('wheel', onWheel, { passive: false });
      dom.addEventListener('contextmenu', onContextMenu);

      // Resize observer
      const resizeObserver = new ResizeObserver(() => {
        if (!container) return;
        const w = container.clientWidth;
        const h = Math.max(1, container.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObserver.observe(container);

      // Animation loop
      let rafId = 0;
      const clock = new THREE.Clock();

      const animate = () => {
        rafId = requestAnimationFrame(animate);
        const dt = Math.min(0.05, clock.getDelta());
        const elapsed = clock.getElapsedTime();
        const p = propsRef.current;
        const mat = vesselMaterialRef.current;
        const vMesh = vesselMeshRef.current;
        const vPivot = vesselPivotRef.current;

        // 1. Turntable / Wheel rotation
        let spinSpeed = 0;
        if (p.act === 'sculpt') {
          spinSpeed = p.wheelSpeed;
        } else if (p.act === 'paint' && p.paintSettings.wheelSpinPaint) {
          spinSpeed = 0.72;
        } else if (p.act === 'kiln') {
          spinSpeed = 0.22;
        } else if (p.act === 'gallery' && p.gallerySettings.autoRotate && !p.gallerySettings.inspectBase) {
          spinSpeed = 0.34;
        }

        if (vMesh && wheelGroupRef.current) {
          vMesh.rotation.y += spinSpeed * dt;
          if (p.act === 'sculpt' || p.act === 'paint') {
            wheelGroupRef.current.rotation.y += spinSpeed * dt;
          }
        }
        p.audioAdapter.setWheelSpin(spinSpeed, pointerStateRef.current.mode === 'sculpt');

        // 2. Smooth vessel tilt for inspecting recessed foot seal in Act 4
        if (vPivot) {
          const inspect = p.act === 'gallery' && p.gallerySettings.inspectBase;
          const targetRotX = inspect ? -1.48 : 0;
          const targetPivotY = inspect ? 1.55 : 0;
          vPivot.rotation.x += (targetRotX - vPivot.rotation.x) * Math.min(1, dt * 6);
          vPivot.position.y += (targetPivotY - vPivot.position.y) * Math.min(1, dt * 6);
        }

        // 3. PBR material adaptation across the 4 craft acts
        if (mat) {
          const glaze = getGlazeById(p.glazeId);

          if (p.act === 'sculpt') {
            mat.roughness = 0.52;
            mat.metalness = 0.02;
            mat.clearcoat = 0.16;
            mat.clearcoatRoughness = 0.35;
            mat.bumpScale = 0.028;
            mat.emissive.set('#000000');
            mat.emissiveIntensity = 0;
          } else if (p.act === 'paint') {
            mat.roughness = 0.88;
            mat.metalness = 0.0;
            mat.clearcoat = 0.0;
            mat.clearcoatRoughness = 0.8;
            mat.bumpScale = 0.015;
            mat.emissive.set('#000000');
            mat.emissiveIntensity = 0;
          } else if (p.act === 'kiln') {
            const m = p.kilnState.maturity;
            mat.roughness = THREE.MathUtils.lerp(0.84, glaze.roughness, m);
            mat.metalness = THREE.MathUtils.lerp(0.0, glaze.metalness, m);
            mat.clearcoat = THREE.MathUtils.lerp(0.05, glaze.clearcoat, m);
            mat.clearcoatRoughness = THREE.MathUtils.lerp(0.5, glaze.clearcoatRoughness, m);
            mat.bumpScale = THREE.MathUtils.lerp(0.014, 0.005, m);

            // Physically-inspired blackbody ceramic incandescence above 520°C
            const glowT = Math.max(0, Math.min(1, (p.kilnState.temperature - 520) / 800));
            const glowColor = new THREE.Color('#6b0b00')
              .lerp(new THREE.Color('#ff4908'), Math.min(1, glowT * 1.4))
              .lerp(new THREE.Color('#ffd38a'), Math.max(0, (glowT - 0.6) * 2.1));
            mat.emissive.copy(glowColor);
            const pulse = 1 + Math.sin(elapsed * 8.5) * 0.05;
            mat.emissiveIntensity = Math.pow(glowT, 1.8) * 1.55 * pulse;
          } else {
            // Act 4: Gallery — pure vitreous porcelain luster
            mat.roughness += (glaze.roughness - mat.roughness) * Math.min(1, dt * 4);
            mat.metalness += (glaze.metalness - mat.metalness) * Math.min(1, dt * 4);
            mat.clearcoat += (glaze.clearcoat - mat.clearcoat) * Math.min(1, dt * 4);
            mat.clearcoatRoughness +=
              (glaze.clearcoatRoughness - mat.clearcoatRoughness) * Math.min(1, dt * 4);
            mat.bumpScale = glaze.hasCrackle ? 0.012 : 0.004;
            mat.emissiveIntensity += (0 - mat.emissiveIntensity) * Math.min(1, dt * 3.5);
          }
        }

        // 4. Plinth / Wheel surface appearance shift
        if (wheelTopMatRef.current) {
          const targetCol =
            p.act === 'sculpt'
              ? new THREE.Color('#3b2e24') // Wet walnut pottery wheel
              : p.act === 'paint'
              ? new THREE.Color('#272420') // Dark studio wheel
              : p.act === 'kiln'
              ? new THREE.Color('#2b1b15') // Kiln refractory shelf
              : new THREE.Color('#14171f'); // Obsidian museum plinth
          wheelTopMatRef.current.color.lerp(targetCol, Math.min(1, dt * 4));
        }

        // 5. Scene ambient color mood shift (warm kiln glow vs dark museum)
        const targetBg =
          p.act === 'kiln'
            ? new THREE.Color('#0c0e13').lerp(
                new THREE.Color('#260e07'),
                Math.max(0, Math.min(1, (p.kilnState.temperature - 200) / 1100))
              )
            : p.act === 'gallery' && p.gallerySettings.lighting === 'daylight'
            ? new THREE.Color('#181f27')
            : p.act === 'gallery' && p.gallerySettings.lighting === 'candle'
            ? new THREE.Color('#140f0c')
            : new THREE.Color('#0c0e13');
        if (scene.background instanceof THREE.Color) {
          scene.background.lerp(targetBg, Math.min(1, dt * 3));
        }
        if (scene.fog instanceof THREE.FogExp2) {
          scene.fog.color.lerp(targetBg, Math.min(1, dt * 3));
        }

        // 6. Animated crackle growth during Act 4 cooling
        if (p.act === 'gallery' && crackleStateRef.current.animating) {
          const glaze = getGlazeById(p.glazeId);
          if (glaze.hasCrackle) {
            crackleStateRef.current.progress = Math.min(
              1,
              crackleStateRef.current.progress + dt * 0.19
            );
            const snapped = composer.compose({
              act: 'gallery',
              glazeId: p.glazeId,
              kilnMaturity: 1,
              crackleProgress: crackleStateRef.current.progress,
            });
            if (snapped > 0) {
              p.audioAdapter.onCracklePop(Math.min(1, snapped / 4));
            }
            if (
              crackleStateRef.current.progress - crackleStateRef.current.lastReported > 0.04 ||
              crackleStateRef.current.progress >= 1
            ) {
              crackleStateRef.current.lastReported = crackleStateRef.current.progress;
              p.onCrackleProgressChange(crackleStateRef.current.progress);
            }
            if (crackleStateRef.current.progress >= 1) {
              crackleStateRef.current.animating = false;
            }
          } else {
            crackleStateRef.current.animating = false;
          }
        }

        // 7. Continuous painting while wheel spins & pointer is held down
        if (
          p.act === 'paint' &&
          p.paintSettings.wheelSpinPaint &&
          pointerStateRef.current.mode === 'paint' &&
          vesselMeshRef.current
        ) {
          raycaster.setFromCamera(ndc, camera);
          const hits = raycaster.intersectObject(vesselMeshRef.current, false);
          if (hits.length > 0 && hits[0].uv) {
            const uv = hits[0].uv;
            if (uv.y >= 0.015 && uv.y <= 0.97) {
              composer.paintAtUv(
                uv.x,
                uv.y,
                p.paintSettings.pigment,
                p.paintSettings.brushSize,
                p.paintSettings.wetness,
                pointerStateRef.current.lastUv ?? undefined
              );
              pointerStateRef.current.lastUv = { u: uv.x, v: uv.y };
              pointerStateRef.current.dirtyPaint = true;
              refreshComposer();
            }
          }
        }

        // 8. Update Traditional Architecture & Kiln/Clay particles
        traditionalEnv.update({
          dt,
          elapsed,
          act: p.act,
          kilnStep: p.kilnState.step,
          temperature: p.kilnState.temperature,
          atmosphere: p.kilnState.atmosphere,
        });

        kilnEffects.update({
          dt,
          elapsed,
          isKiln: p.act === 'kiln',
          temperature: p.kilnState.temperature,
          isStoking: p.kilnState.isStoking,
          atmosphere: p.kilnState.atmosphere,
          isSculpting: p.act === 'sculpt' && pointerStateRef.current.mode === 'sculpt',
          sculptHeight: pointerStateRef.current.sculptNormY * p.profile.height,
        });
        p.audioAdapter.setKilnAmbience(
          p.act === 'kiln' ? p.kilnState.temperature : 25,
          p.act === 'kiln' && p.kilnState.isStoking
        );

        // 9. Smooth camera orbit damping
        const orb = orbitRef.current;
        const idealTargetY =
          p.act === 'gallery' && p.gallerySettings.inspectBase
            ? 1.48
            : Math.max(0.85, p.profile.height * 0.48);
        orb.targetY = idealTargetY;

        const damp = Math.min(1, dt * 6.5);
        orb.theta += (orb.targetTheta - orb.theta) * damp;
        orb.phi += (orb.targetPhi - orb.phi) * damp;
        orb.radius += (orb.targetRadius - orb.radius) * damp;
        orb.currentY += (orb.targetY - orb.currentY) * damp;

        // Subtle heat shimmer camera micro-breath during peak kiln firing
        const shimmer =
          p.act === 'kiln' && p.kilnState.temperature > 900
            ? Math.sin(elapsed * 9.3) * 0.012
            : 0;

        // Smoothly adapt camera distance on narrow portrait mobile screens so vessel + kiln stay cleanly framed
        const aspect = container.clientWidth / Math.max(1, container.clientHeight);
        const mobileZoomMul = aspect < 0.78 ? 1.42 : aspect < 1.0 ? 1.2 : 1.0;
        const effRadius = orb.radius * mobileZoomMul;

        camera.position.set(
          effRadius * Math.sin(orb.phi) * Math.sin(orb.theta) + shimmer,
          orb.currentY + effRadius * Math.cos(orb.phi),
          effRadius * Math.sin(orb.phi) * Math.cos(orb.theta)
        );
        // Slightly offset lookAt to the right on wide desktop so the vessel centers in the open stage left of the dock
        const desktopShift = container.clientWidth > 980 ? 0.42 : 0;
        camera.lookAt(desktopShift, orb.currentY, 0);

        renderer.render(scene, camera);
      };

      animate();

      return () => {
        cancelAnimationFrame(rafId);
        resizeObserver.disconnect();
        dom.removeEventListener('pointerdown', onPointerDown);
        dom.removeEventListener('pointermove', onPointerMove);
        dom.removeEventListener('pointerup', onPointerUp);
        dom.removeEventListener('pointercancel', onPointerUp);
        dom.removeEventListener('wheel', onWheel);
        dom.removeEventListener('contextmenu', onContextMenu);
        traditionalEnv.dispose();
        kilnEffects.dispose();
        kilnEffectsRef.current = null;
        composer.dispose();
        envTexRef.current?.dispose();
        renderer.dispose();
        if (dom.parentElement === container) {
          container.removeChild(dom);
        }
      };
    }, []);

    // Rebuild 3D lathe mesh whenever ceramic profile updates
    useEffect(() => {
      rebuildVesselGeometry(profile);
    }, [profile]);

    // Update classical preset wireframe ghost guide in Act 1
    useEffect(() => {
      const container = guideContainerRef.current;
      if (!container) return;

      while (container.children.length > 0) {
        const child = container.children[0];
        container.remove(child);
        if (child instanceof THREE.Group) {
          child.traverse((obj) => {
            if (obj instanceof THREE.Line) {
              obj.geometry.dispose();
            }
          });
        }
      }

      if (act === 'sculpt' && guideProfile) {
        container.add(buildPresetGuideGroup(guideProfile));
      }
    }, [act, guideProfile]);

    // Update textures & camera framing when switching acts, glaze, or kiln maturity
    useEffect(() => {
      if (act === 'sculpt') {
        orbitRef.current.targetPhi = 1.36;
        orbitRef.current.targetRadius = 6.45;
      } else if (act === 'paint') {
        orbitRef.current.targetPhi = 1.35;
        orbitRef.current.targetRadius = 5.45;
      } else if (act === 'kiln') {
        orbitRef.current.targetPhi = 1.38;
        orbitRef.current.targetRadius = 6.95;
        orbitRef.current.targetTheta = 0.08;
      } else if (act === 'gallery') {
        orbitRef.current.targetPhi = gallerySettings.inspectBase ? 1.48 : 1.28;
        orbitRef.current.targetRadius = gallerySettings.inspectBase ? 4.6 : 5.75;
        // Start dramatic crackle reveal animation when entering Act 4 on crackle glazes
        const glaze = getGlazeById(glazeId);
        if (glaze.hasCrackle) {
          crackleStateRef.current.progress = 0;
          crackleStateRef.current.animating = true;
          crackleStateRef.current.lastReported = 0;
        }
      }
      refreshComposer();
    }, [act, glazeId]);

    // Refresh texture smoothly as kiln maturity advances during Act 3
    useEffect(() => {
      if (act === 'kiln') {
        refreshComposer();
      }
    }, [act, Math.round(kilnState.maturity * 40)]);

    // Update recessed bottom seal text
    useEffect(() => {
      composerRef.current?.renderSealTexture(gallerySettings.sealText);
    }, [gallerySettings.sealText]);

    // Adjust camera framing when toggling inspectBase in Act 4
    useEffect(() => {
      if (act === 'gallery') {
        orbitRef.current.targetPhi = gallerySettings.inspectBase ? 1.46 : 1.28;
        orbitRef.current.targetRadius = gallerySettings.inspectBase ? 4.25 : 5.1;
        if (gallerySettings.inspectBase) {
          orbitRef.current.targetTheta = 0;
        }
      }
    }, [act, gallerySettings.inspectBase]);

    // Switch studio HDR environment reflections when Gallery lighting preset changes
    useEffect(() => {
      const renderer = rendererRef.current;
      const scene = sceneRef.current;
      if (!renderer || !scene) return;
      const preset = act === 'gallery' ? gallerySettings.lighting : 'museum';
      const nextEnv = createStudioEnvironment(renderer, preset);
      const oldEnv = envTexRef.current;
      scene.environment = nextEnv;
      envTexRef.current = nextEnv;
      oldEnv?.dispose();
    }, [act, gallerySettings.lighting]);

    // Cursor hints for each craft mode
    const cursorStyle =
      act === 'sculpt'
        ? 'ew-resize'
        : act === 'paint' && !paintSettings.orbitMode
        ? 'crosshair'
        : 'grab';

    return (
      <div
        ref={mountRef}
        className="stage-canvas-host"
        style={{ cursor: cursorStyle }}
        aria-label="三维陶瓷交互舞台"
      />
    );
  }
);
