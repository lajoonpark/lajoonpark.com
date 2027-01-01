import { GLSL3, type IUniform, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial, type ShaderMaterialParameters, type WebGLRenderer, type WebGLRenderTarget } from "three";
import { FULL_SCREEN } from "./shaders/common";

/** A material that fills a whole target. */
export const fullScreen = <U extends Record<string, IUniform>>(fragmentShader: string, uniforms: U, extra: ShaderMaterialParameters = {}) =>
  new ShaderMaterial({ glslVersion: GLSL3, vertexShader: FULL_SCREEN, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra }) as ShaderMaterial & { uniforms: U };

/** Draws such materials, one at a time. */
export function createPainter(renderer: WebGLRenderer) {
  const scene = new Scene(), camera = new OrthographicCamera(), quad = new Mesh(new PlaneGeometry(2, 2));
  quad.frustumCulled = false;
  scene.add(quad);
  return {
    paint(material: ShaderMaterial, target: WebGLRenderTarget | null) {
      quad.material = material;
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    },
    /** Prepares every material without holding up the page. */
    async compile(materials: ShaderMaterial[]) {
      const all = new Scene();
      for (const m of materials) all.add(new Mesh(quad.geometry, m));
      await renderer.compileAsync(all, camera);
    },
  };
}
export type Painter = ReturnType<typeof createPainter>;
