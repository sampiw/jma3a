import * as T from "three";

// Extinguish one end of the chamber first. The same wave drives the warm
// light inside the lantern, the halo on the wall and the wet floor reflection.
export function burn(x: number, z: number, blackout: number) {
  const line = 0.49 + 0.023 * (z - 40 * Math.round(z / 40)) + 0.011 * x;
  return 1 - T.MathUtils.smoothstep(blackout, line - 0.055, line + 0.055);
}
export function wick(mat: T.MeshBasicMaterial, dim: { value: number }) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.umbra = dim;
    shader.vertexShader =
      "uniform float umbra; varying float fireLight;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `
      vec3 lp=(modelMatrix*vec4(transformed,1.)).xyz;
      float line=.49+.023*(lp.z-40.*floor(lp.z/40.+.5))+.011*lp.x;
      fireLight=1.-smoothstep(line-.055,line+.055,umbra);
      #include <project_vertex>`,
      );
    shader.fragmentShader =
      "varying float fireLight;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        "outgoingLight*=fireLight;\n#include <opaque_fragment>",
      );
  };
}
