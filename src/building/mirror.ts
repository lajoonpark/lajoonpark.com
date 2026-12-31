import { Matrix4, PerspectiveCamera, Plane, Vector3, Vector4 } from "three";

/* The reflection in the wet floor is the hall drawn again from below that floor. */

const plane = new Plane(), clip = new Vector4(), corner = new Vector4(), forward = new Vector3();
const TO_TEXTURE = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

/** Points `mirrored` the way `camera` looks after bouncing off the floor. `view` turns places into mirror texture positions. */
export function aimMirror(camera: PerspectiveCamera, mirrored: PerspectiveCamera, up: Vector3, floor: number, view: Matrix4) {
  plane.set(up, -floor);
  const bounce = (d: Vector3) => d.addScaledVector(up, -2 * d.dot(up));
  const eye = camera.position.clone().addScaledVector(up, -2 * plane.distanceToPoint(camera.position));
  mirrored.position.copy(eye);
  mirrored.up.copy(bounce(new Vector3(0, 1, 0).applyQuaternion(camera.quaternion)));
  mirrored.lookAt(eye.add(bounce(camera.getWorldDirection(forward))));
  mirrored.projectionMatrix.copy(camera.projectionMatrix);
  mirrored.updateMatrixWorld();
  mirrored.matrixWorldInverse.copy(mirrored.matrixWorld).invert();
  view.copy(TO_TEXTURE).multiply(mirrored.projectionMatrix).multiply(mirrored.matrixWorldInverse);

  // Moves the camera's near side onto the floor, so nothing below it gets drawn.
  const local = plane.clone().applyMatrix4(mirrored.matrixWorldInverse), m = mirrored.projectionMatrix, e = m.elements;
  clip.set(local.normal.x, local.normal.y, local.normal.z, local.constant - 0.01);
  corner.set((Math.sign(clip.x) + e[8]!) / e[0]!, (Math.sign(clip.y) + e[9]!) / e[5]!, -1, (1 + e[10]!) / e[14]!);
  clip.multiplyScalar(2 / clip.dot(corner));
  e[2] = clip.x;
  e[6] = clip.y;
  e[10] = clip.z + 1;
  e[14] = clip.w;
  mirrored.projectionMatrixInverse.copy(m).invert();
}
