import * as THREE from 'three';

let maxAnisotropy = 16;

export function setMaxAnisotropy(value: number) {
  maxAnisotropy = Math.max(4, Math.min(16, value));
}

export function surface(name: string, across: number, along: number, data = false) {
  const tex = new THREE.TextureLoader().load(`/coast/${name}.jpg`);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(across, along);
  tex.anisotropy = maxAnisotropy;
  if (!data) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
