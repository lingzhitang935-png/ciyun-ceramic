import * as THREE from 'three';

/**
 * Generates a high-contrast procedural studio environment map using PMREMGenerator.
 * Creates authentic museum softbox reflections across vitreous porcelain clearcoat glazes
 * without relying on external HDRI downloads.
 */
export function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  preset: 'museum' | 'daylight' | 'candle' = 'museum'
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Dark ambient chamber enclosure
  const roomGeo = new THREE.BoxGeometry(30, 20, 30);
  const roomColor =
    preset === 'daylight' ? 0x262c34 : preset === 'candle' ? 0x16110e : 0x101318;
  const roomMat = new THREE.MeshBasicMaterial({
    color: roomColor,
    side: THREE.BackSide,
  });
  envScene.add(new THREE.Mesh(roomGeo, roomMat));

  // Helper for emissive studio softbox strips (creates crisp vertical porcelain reflections!)
  const addSoftbox = (
    w: number,
    h: number,
    colorHex: number,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const col = new THREE.Color(colorHex).multiplyScalar(intensity);
    const mat = new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(mesh);
  };

  if (preset === 'museum') {
    // Tall vertical softbox left-front (classic ceramic photography highlight)
    addSoftbox(2.4, 9.5, 0xfff3e0, 2.8, [-6.5, 2.2, 6.2]);
    // Secondary cool cyan-white tall strip right-back (jade rim separation)
    addSoftbox(1.8, 8.8, 0xd4e9f7, 2.3, [7.2, 2.4, -4.5]);
    // Overhead soft diffused museum skylight
    addSoftbox(7.5, 7.5, 0xfff8ed, 1.5, [0, 8.8, 0.5]);
    // Subtle warm pedestal bounce
    addSoftbox(9.0, 9.0, 0x5c4632, 0.55, [0, -6.5, 0]);
    // Narrow accent specular strip right-front
    addSoftbox(0.85, 7.5, 0xffe8cc, 2.0, [6.2, 1.8, 5.5]);
  } else if (preset === 'daylight') {
    // Bright Song-dynasty courtyard skylight (天光清影)
    addSoftbox(5.0, 10.0, 0xf2f7ff, 3.0, [-6.2, 3.2, 5.8]);
    addSoftbox(4.2, 9.0, 0xdceeff, 2.4, [7.0, 2.8, 3.5]);
    addSoftbox(10.0, 10.0, 0xffffff, 2.1, [0, 9.0, 0]);
    addSoftbox(8.0, 8.0, 0x6b7780, 0.7, [0, -6.5, 0]);
  } else {
    // Warm amber candlelit night appreciation (暖烛夜赏)
    addSoftbox(1.9, 6.8, 0xffad5c, 3.4, [-5.8, 1.2, 5.8]);
    addSoftbox(1.4, 5.5, 0xff7b33, 2.2, [6.2, 0.8, 4.0]);
    addSoftbox(4.5, 4.5, 0xffe0b2, 1.1, [0, 8.5, 0]);
    addSoftbox(2.0, 6.5, 0x5876a3, 1.1, [0, 2.5, -7.5]);
  }

  const renderTarget = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  roomGeo.dispose();
  roomMat.dispose();

  return renderTarget.texture;
}
