import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CraftAct, KilnAtmosphere, KilnStageStep } from '../types/ceramic';

/**
 * Loads and orchestrates the Blender-crafted high-detail 3D GLB environments for all 4 acts:
 *  - Acts 1 & 2 (`workshop_scene.glb`): 景德镇古坯房、木格花窗、双侧晒坯架与真实多器型素坯瓷器、匠人木案与纸灯笼
 *  - Act 3 (`kiln_scene.glb`): 景德镇传统柴窑（镇窑）耐火砖拱券窑膛、剖面匣钵与内藏瓷器、马尾松柴垛、木风箱、火照架
 *  - Act 4 (`gallery_scene.glb`): 宋韵开窑博古雅室、素纱屏风、左右博古架与10件传世名瓷、青瓷香炉
 */
export class TraditionalEnvironment {
  public readonly group = new THREE.Group();

  private readonly floorMesh: THREE.Mesh;
  private readonly floorMat: THREE.MeshStandardMaterial;

  private readonly workshopGroup = new THREE.Group();
  private readonly kilnGroup = new THREE.Group();
  private readonly galleryGroup = new THREE.Group();

  // Warm atmospheric local lights for workshop lantern & gallery cabinets
  private readonly lanternLight: THREE.PointLight;
  private readonly galleryLeftLight: THREE.PointLight;
  private readonly galleryRightLight: THREE.PointLight;

  // Dynamic references discovered inside the loaded Blender GLB scenes
  private windowPaperMat: THREE.MeshStandardMaterial | null = null;
  private kilnBrickMats: THREE.MeshStandardMaterial[] = [];
  private kilnSaggarMats: THREE.MeshStandardMaterial[] = [];
  private kilnPorcelainMats: THREE.MeshStandardMaterial[] = [];
  private kilnCoalMats: THREE.MeshStandardMaterial[] = [];
  private kilnDoorLeft: THREE.Object3D | null = null;
  private kilnDoorRight: THREE.Object3D | null = null;

  private readonly floorTex: THREE.CanvasTexture;
  private disposed = false;

  // Smooth transition weights (0..1)
  private workshopWeight = 1;
  private kilnWeight = 0;
  private galleryWeight = 0;
  private sealWeight = 0;

  constructor() {
    this.floorTex = this.createQingzhuanFloorTexture();

    // Unified traditional Chinese grey-blue kiln brick floor ("青砖铺地")
    const floorGeo = new THREE.CircleGeometry(18, 64);
    floorGeo.rotateX(-Math.PI / 2);
    this.floorMat = new THREE.MeshStandardMaterial({
      map: this.floorTex,
      color: new THREE.Color('#8e939b'),
      roughness: 0.84,
      metalness: 0.08,
    });
    this.floorMesh = new THREE.Mesh(floorGeo, this.floorMat);
    this.floorMesh.position.y = -0.34;
    this.floorMesh.receiveShadow = true;
    this.group.add(this.floorMesh);

    // Warm workshop paper-lantern light
    this.lanternLight = new THREE.PointLight('#ffb45c', 3.2, 11, 1.5);
    this.lanternLight.position.set(-2.45, 3.6, -2.35);
    this.workshopGroup.add(this.lanternLight);

    // Subtle museum accent lights illuminating background Bogujia porcelain collections
    this.galleryLeftLight = new THREE.PointLight('#ffe7c7', 3.4, 9, 1.5);
    this.galleryLeftLight.position.set(-2.9, 2.7, -1.6);
    this.galleryRightLight = new THREE.PointLight('#d8ebff', 3.0, 9, 1.5);
    this.galleryRightLight.position.set(2.9, 2.7, -1.8);
    this.galleryGroup.add(this.galleryLeftLight, this.galleryRightLight);

    this.kilnGroup.position.y = -6.5;
    this.kilnGroup.visible = false;

    this.galleryGroup.position.y = -6.5;
    this.galleryGroup.visible = false;

    this.group.add(this.workshopGroup, this.kilnGroup, this.galleryGroup);

    this.loadBlenderScenes();
  }

  private loadBlenderScenes(): void {
    const loader = new GLTFLoader();

    // 1. Workshop Scene (Acts 1 & 2)
    loader.load(
      './models/workshop_scene.glb',
      (gltf) => {
        if (this.disposed) return;
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const mat = obj.material;
            if (mat instanceof THREE.MeshStandardMaterial) {
              if (mat.name === 'WindowPaper') {
                this.windowPaperMat = mat;
              }
            }
          }
        });
        this.workshopGroup.add(gltf.scene);
      },
      undefined,
      (err) => console.error('Failed to load workshop_scene.glb:', err)
    );

    // 2. Traditional Wood-Fired Kiln Scene (Act 3)
    loader.load(
      './models/kiln_scene.glb',
      (gltf) => {
        if (this.disposed) return;
        gltf.scene.traverse((obj) => {
          if (obj.name === 'KilnDoorLeft') this.kilnDoorLeft = obj;
          if (obj.name === 'KilnDoorRight') this.kilnDoorRight = obj;

          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const mat = obj.material;
            if (mat instanceof THREE.MeshStandardMaterial) {
              if (mat.name === 'KilnBrickMat' || mat.name === 'KilnBrickSootMat') {
                if (!this.kilnBrickMats.includes(mat)) this.kilnBrickMats.push(mat);
              } else if (mat.name === 'KilnSaggarMat' || mat.name === 'KilnStiltMat') {
                if (!this.kilnSaggarMats.includes(mat)) this.kilnSaggarMats.push(mat);
              } else if (mat.name === 'KilnPorcelainMat') {
                if (!this.kilnPorcelainMats.includes(mat)) this.kilnPorcelainMats.push(mat);
              } else if (mat.name === 'KilnCoalMat') {
                if (!this.kilnCoalMats.includes(mat)) this.kilnCoalMats.push(mat);
              }
            }
          }
        });
        this.kilnGroup.add(gltf.scene);
      },
      undefined,
      (err) => console.error('Failed to load kiln_scene.glb:', err)
    );

    // 3. Song-Dynasty Gallery Scene (Act 4)
    loader.load(
      './models/gallery_scene.glb',
      (gltf) => {
        if (this.disposed) return;
        gltf.scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        this.galleryGroup.add(gltf.scene);
      },
      undefined,
      (err) => console.error('Failed to load gallery_scene.glb:', err)
    );
  }

  public update(params: {
    dt: number;
    elapsed: number;
    act: CraftAct;
    kilnStep: KilnStageStep;
    temperature: number;
    atmosphere: KilnAtmosphere;
  }): void {
    const { dt, elapsed, act, kilnStep, temperature, atmosphere } = params;
    const isWorkshop = act === 'sculpt' || act === 'paint';
    const isKiln = act === 'kiln';
    const isGallery = act === 'gallery';

    const lerpRate = Math.min(1, dt * 4.5);
    this.workshopWeight += ((isWorkshop ? 1 : 0) - this.workshopWeight) * lerpRate;
    this.kilnWeight += ((isKiln ? 1 : 0) - this.kilnWeight) * lerpRate;
    this.galleryWeight += ((isGallery ? 1 : 0) - this.galleryWeight) * lerpRate;

    this.workshopGroup.visible = this.workshopWeight > 0.01;
    this.workshopGroup.position.y = THREE.MathUtils.lerp(-5.6, 0, this.workshopWeight);

    this.kilnGroup.visible = this.kilnWeight > 0.01;
    this.kilnGroup.position.y = THREE.MathUtils.lerp(-6.2, 0, this.kilnWeight);

    this.galleryGroup.visible = this.galleryWeight > 0.01;
    this.galleryGroup.position.y = THREE.MathUtils.lerp(-5.6, 0, this.galleryWeight);

    // Subtle paper-lantern warm breathing in workshop
    this.lanternLight.intensity =
      (act === 'paint' ? 4.0 : 2.8) + Math.sin(elapsed * 2.6) * 0.25;

    // Shift workshop lattice window light from cool morning daylight (Act 1) to warm studio amber (Act 2)
    if (this.windowPaperMat) {
      const targetWin =
        act === 'paint' ? new THREE.Color('#5a4630') : new THREE.Color('#344658');
      this.windowPaperMat.emissive.lerp(targetWin, Math.min(1, dt * 3));
      this.windowPaperMat.emissiveIntensity = act === 'paint' ? 0.55 : 0.45;
    }

    // Animate brick kiln-door piers sliding inward when sealed ("砌砖封门")
    const targetSeal = isKiln && kilnStep === 'firing' ? 1 : 0;
    this.sealWeight += (targetSeal - this.sealWeight) * Math.min(1, dt * 3.5);
    if (this.kilnDoorLeft) {
      this.kilnDoorLeft.position.x = THREE.MathUtils.lerp(-3.55, -2.55, this.sealWeight);
    }
    if (this.kilnDoorRight) {
      this.kilnDoorRight.position.x = THREE.MathUtils.lerp(3.55, 2.55, this.sealWeight);
    }

    // Radiate authentic wood-kiln heat glow onto Blender bricks, saggars, companion vases & charred logs!
    const heatNorm = isKiln ? Math.max(0, Math.min(1, (temperature - 140) / 1160)) : 0;
    const flicker = 0.9 + Math.sin(elapsed * 11.4) * 0.06 + Math.cos(elapsed * 19.2) * 0.04;

    const flameEmissive =
      atmosphere === 'reducing' && temperature > 960
        ? new THREE.Color('#ff6a1c').lerp(new THREE.Color('#ffd37e'), heatNorm)
        : new THREE.Color('#d9380a').lerp(new THREE.Color('#ff8e2b'), heatNorm);

    for (const m of this.kilnBrickMats) {
      m.emissive.copy(flameEmissive);
      m.emissiveIntensity = Math.pow(heatNorm, 1.55) * 0.65 * flicker;
    }
    for (const m of this.kilnSaggarMats) {
      m.emissive.copy(flameEmissive);
      m.emissiveIntensity = Math.pow(heatNorm, 1.5) * 0.85 * flicker;
    }
    for (const m of this.kilnPorcelainMats) {
      m.emissive.copy(flameEmissive);
      m.emissiveIntensity = Math.pow(heatNorm, 1.75) * 1.15 * flicker;
    }
    for (const m of this.kilnCoalMats) {
      m.emissive.copy(flameEmissive);
      m.emissiveIntensity = (0.35 + Math.pow(heatNorm, 1.15) * 2.6) * flicker;
    }

    // Subtle warm floor tint during firing
    const targetFloorTint = isKiln
      ? new THREE.Color('#8e939b').lerp(new THREE.Color('#b87854'), heatNorm * 0.78)
      : new THREE.Color('#8e939b');
    this.floorMat.color.lerp(targetFloorTint, Math.min(1, dt * 3));
  }

  private createQingzhuanFloorTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#1b1f26';
    ctx.fillRect(0, 0, 512, 512);

    const rows = 8;
    const cols = 4;
    const bh = 512 / rows;
    const bw = 512 / cols;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (bw * 0.5);
      for (let col = -1; col <= cols; col++) {
        const shade = 26 + ((r * 17 + col * 31) & 11);
        ctx.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 9})`;
        ctx.fillRect(col * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
      }
    }

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 6);
    return tex;
  }

  public dispose(): void {
    this.disposed = true;
    this.floorTex.dispose();
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
  }
}
