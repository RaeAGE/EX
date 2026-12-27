// How monsters are lit and how they vanish.
/** Adds a cold edge light, a white hit-flash and a grave-fire dissolve to a material. */
export function haunt(material, uniforms, edge = true) {
  const lit = edge && material.isMeshStandardMaterial;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform float gone, flash, ice; uniform vec3 rim;').replace('#include <dithering_fragment>', `#include <dithering_fragment>
      ${lit ? 'gl_FragColor.rgb += rim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.6);' : ''}
      if (gone > 0.0) { float n = fract(sin(dot(floor(vRest * 17.0), vec3(12.99, 78.23, 37.72))) * 43758.5) * 0.7 + fract(sin(dot(floor(vRest * 43.0), vec3(39.3, 11.1, 83.1))) * 24634.6) * 0.3;
        if (n < gone * 1.05) discard; if (n < gone * 1.05 + 0.1) gl_FragColor.rgb = vec3(0.35, 1.0, 0.62); }
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.2, 0.55, 0.85) * (0.5 + dot(gl_FragColor.rgb, vec3(0.6))), ice);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.0, 0.95, 0.88), flash);`);
  };
  material.customProgramCacheKey = () => `haunt${lit}`;
  return material;
}
