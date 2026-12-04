import * as THREE from 'three';

/**
 * Manages atmospheric 3D particle effects across acts:
 *  - Act 1 (Sculpt): subtle orbiting wet clay slip / water mist droplets while throwing
 *  - Act 3 (Kiln): glowing swirling embers, molten hearth bed & flickering wood-kiln lights
 */
export class KilnEffects {
  public readonly group = new THREE.Group();

  // Kiln ember particles
  private readonly emberCount = 260;
  private readonly emberPoints: THREE.Points;
  private readonly emberPositions: Float32Array;
  private readonly emberVelocities: Float32Array;
  private readonly emberSeeds: Float32Array;
  private readonly emberMat: THREE.PointsMaterial;

  // Clay water mist particles (Act 1)
  private readonly mistCount = 70;
  private readonly mistPoints: THREE.Points;
  private readonly mistPositions: Float32Array;
  private readonly mistSeeds: Float32Array;
  private readonly mistMat: THREE.PointsMaterial;

  // Kiln hearth glowing floor ring
  private readonly hearthMesh: THREE.Mesh;
  private readonly hearthMat: THREE.MeshBasicMaterial;

  // Dynamic kiln fire point lights
  public readonly fireLightMain: THREE.PointLight;
  public readonly fireLightRim: THREE.PointLight;

  private readonly sparkTexture: THREE.CanvasTexture;
  private logBurstEnergy = 0;

  constructor() {
    this.sparkTexture = this.createSoftParticleTexture();

    // 1. Kiln embers
    this.emberPositions = new Float32Array(this.emberCount * 3);
    this.emberVelocities = new Float32Array(this.emberCount * 3);
    this.emberSeeds = new Float32Array(this.emberCount);

    for (let i = 0; i < this.emberCount; i++) {
      this.resetEmber(i, true);
    }

    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute('position', new THREE.BufferAttribute(this.emberPositions, 3));
    this.emberMat = new THREE.PointsMaterial({
      size: 0.14,
      map: this.sparkTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      color: new THREE.Color('#ff8e3c'),
    });
    this.emberPoints = new THREE.Points(emberGeo, this.emberMat);
    this.group.add(this.emberPoints);

    // 2. Sculpting clay mist droplets
    this.mistPositions = new Float32Array(this.mistCount * 3);
    this.mistSeeds = new Float32Array(this.mistCount);
    for (let i = 0; i < this.mistCount; i++) {
      this.mistSeeds[i] = Math.random() * Math.PI * 2;
      const a = this.mistSeeds[i];
      const r = 1.0 + Math.random() * 0.7;
      this.mistPositions[i * 3] = Math.cos(a) * r;
      this.mistPositions[i * 3 + 1] = 0.2 + Math.random() * 2.2;
      this.mistPositions[i * 3 + 2] = Math.sin(a) * r;
    }

    const mistGeo = new THREE.BufferGeometry();
    mistGeo.setAttribute('position', new THREE.BufferAttribute(this.mistPositions, 3));
    this.mistMat = new THREE.PointsMaterial({
      size: 0.06,
      map: this.sparkTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      color: new THREE.Color('#d6c5b3'),
    });
    this.mistPoints = new THREE.Points(mistGeo, this.mistMat);
    this.group.add(this.mistPoints);

    // 3. Glowing kiln hearth halo ring beneath the pedestal
    const hearthGeo = new THREE.RingGeometry(1.15, 2.85, 64);
    hearthGeo.rotateX(-Math.PI / 2);
    this.hearthMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color('#ff5514'),
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.hearthMesh = new THREE.Mesh(hearthGeo, this.hearthMat);
    this.hearthMesh.position.y = -0.02;
    this.group.add(this.hearthMesh);

    // 4. Flickering kiln lights
    this.fireLightMain = new THREE.PointLight('#ff6a21', 0, 14, 1.5);
    this.fireLightMain.position.set(1.6, 0.7, 2.2);
    this.group.add(this.fireLightMain);

    this.fireLightRim = new THREE.PointLight('#ff3b0a', 0, 14, 1.5);
    this.fireLightRim.position.set(-2.0, 1.4, -1.8);
    this.group.add(this.fireLightRim);
  }

  private createSoftParticleTexture(): THREE.CanvasTexture {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,220,170,0.75)');
    g.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  }

  private resetEmber(i: number, randomHeight = false): void {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.85 + Math.random() * 1.95;
    this.emberPositions[i * 3] = Math.cos(angle) * radius;
    this.emberPositions[i * 3 + 1] = randomHeight ? Math.random() * 4.5 : -0.15;
    this.emberPositions[i * 3 + 2] = Math.sin(angle) * radius;

    this.emberVelocities[i * 3] = (Math.random() - 0.5) * 0.25;
    this.emberVelocities[i * 3 + 1] = 0.7 + Math.random() * 1.65;
    this.emberVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.25;
    this.emberSeeds[i] = Math.random() * Math.PI * 2;
  }

  public triggerLogBurst(): void {
    this.logBurstEnergy = 1.0;
    // Kick a batch of embers upward from the firebox mouth
    for (let i = 0; i < 45; i++) {
      const idx = Math.floor(Math.random() * this.emberCount);
      this.resetEmber(idx, false);
      this.emberVelocities[idx * 3 + 1] *= 1.85;
    }
  }

  public update(params: {
    dt: number;
    elapsed: number;
    isKiln: boolean;
    temperature: number; // 25..1340
    isStoking: boolean;
    atmosphere: 'oxidizing' | 'reducing';
    isSculpting: boolean;
    sculptHeight: number;
  }): void {
    const {
      dt,
      elapsed,
      isKiln,
      temperature,
      isStoking,
      atmosphere,
      isSculpting,
      sculptHeight,
    } = params;

    this.logBurstEnergy = Math.max(0, this.logBurstEnergy - dt * 1.45);

    // 1. Kiln fire embers & glowing hearth
    const heatNorm = isKiln ? Math.max(0, Math.min(1, (temperature - 120) / 1180)) : 0;
    const stokeBoost = (isStoking ? 1.45 : 1.0) + this.logBurstEnergy * 1.15;

    const targetEmberOpacity = isKiln ? 0.18 + heatNorm * 0.82 : 0;
    this.emberMat.opacity += (targetEmberOpacity - this.emberMat.opacity) * Math.min(1, dt * 4);

    if (this.emberMat.opacity > 0.01) {
      const speedMul = (0.45 + heatNorm * 1.85) * stokeBoost;
      for (let i = 0; i < this.emberCount; i++) {
        const idx = i * 3;
        const swirl = elapsed * (1.2 + heatNorm) + this.emberSeeds[i];
        this.emberPositions[idx] += (this.emberVelocities[idx] + Math.cos(swirl) * 0.35) * dt * speedMul;
        this.emberPositions[idx + 1] += this.emberVelocities[idx + 1] * dt * speedMul;
        this.emberPositions[idx + 2] += (this.emberVelocities[idx + 2] + Math.sin(swirl) * 0.35) * dt * speedMul;

        if (this.emberPositions[idx + 1] > 4.8) {
          this.resetEmber(i, false);
        }
      }
      this.emberPoints.geometry.attributes.position.needsUpdate = true;

      // Shift ember color from deep pine-fire orange -> blazing white-gold (or pure-blue-white in high-temp reduction)
      const emberColor =
        atmosphere === 'reducing' && temperature > 1050
          ? new THREE.Color('#ff8c3a').lerp(new THREE.Color('#fff2cc'), Math.pow(heatNorm, 1.2))
          : new THREE.Color('#ff5514').lerp(new THREE.Color('#ffd88a'), Math.pow(heatNorm, 1.5));
      this.emberMat.color.copy(emberColor);
      this.emberMat.size =
        0.09 + heatNorm * 0.11 + (isStoking ? 0.04 : 0) + this.logBurstEnergy * 0.06;
    }

    const flicker =
      0.86 + Math.sin(elapsed * 13.7) * 0.08 + Math.cos(elapsed * 23.1) * 0.06;
    const targetHearthOp = isKiln ? heatNorm * 0.45 * flicker * stokeBoost : 0;
    this.hearthMat.opacity += (targetHearthOp - this.hearthMat.opacity) * Math.min(1, dt * 5);
    this.hearthMat.color.set('#ff4500').lerp(new THREE.Color('#ffaa44'), heatNorm * 0.7);

    const targetLight = isKiln ? (1.2 + heatNorm * 10.5) * flicker * stokeBoost : 0;
    this.fireLightMain.intensity += (targetLight - this.fireLightMain.intensity) * Math.min(1, dt * 6);
    this.fireLightRim.intensity +=
      (targetLight * 0.75 - this.fireLightRim.intensity) * Math.min(1, dt * 6);

    // 2. Sculpting clay mist
    const targetMist = isSculpting ? 0.48 : 0;
    this.mistMat.opacity += (targetMist - this.mistMat.opacity) * Math.min(1, dt * 7);
    if (this.mistMat.opacity > 0.01) {
      for (let i = 0; i < this.mistCount; i++) {
        this.mistSeeds[i] += dt * 3.4;
        const a = this.mistSeeds[i];
        const r = 1.05 + Math.sin(a * 1.7 + i) * 0.28;
        this.mistPositions[i * 3] = Math.cos(a) * r;
        this.mistPositions[i * 3 + 1] =
          sculptHeight + Math.sin(elapsed * 4 + i) * 0.42;
        this.mistPositions[i * 3 + 2] = Math.sin(a) * r;
      }
      this.mistPoints.geometry.attributes.position.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.emberPoints.geometry.dispose();
    this.emberMat.dispose();
    this.mistPoints.geometry.dispose();
    this.mistMat.dispose();
    this.hearthMesh.geometry.dispose();
    this.hearthMat.dispose();
    this.sparkTexture.dispose();
  }
}
