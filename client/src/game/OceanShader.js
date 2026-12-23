// Lightweight mobile-friendly custom GLSL Ocean shader for Babylon.js
// Single-pass bathymetric reef tinting, animated caustics, shoreline foam, Fresnel sky reflection & sun glitter.
// Inspired by the crystal-clear turquoise cove water of reference photos 1, 3, 5, and 6.
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { ShaderMaterial } from "@babylonjs/core/Materials/shaderMaterial.js";
import { ShaderStore } from "@babylonjs/core/Engines/shaderStore.js";

const VERTEX_SHADER = `
precision highp float;
attribute vec3 position;
attribute vec2 uv;
uniform mat4 world;
uniform mat4 worldViewProjection;
uniform float uTime;
varying vec3 vWorldPos;
varying vec2 vUv;

void main(void) {
  vec4 wp = world * vec4(position, 1.0);
  // Subtle gentle surface swell keeping edge contacts smooth on phones
  float swell = sin(wp.x * 0.16 + uTime * 1.1) * cos(wp.z * 0.14 - uTime * 0.85) * 0.045;
  wp.y += swell;
  vWorldPos = wp.xyz;
  vUv = uv;
  gl_Position = worldViewProjection * vec4(position.x, position.y + swell, position.z, 1.0);
}
`;

const FRAGMENT_SHADER = `
precision highp float;
varying vec3 vWorldPos;
varying vec2 vUv;

uniform sampler2D uHeightMap;
uniform float uTime;
uniform float uWorldSize;
uniform vec3 uCameraPos;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyColor;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uDaylight;

// Smooth multi-directional analytical wave height for shimmering ripple normals
float waveH(vec2 p, float t) {
  float w = 0.0;
  w += sin(p.x * 0.62 + t * 1.35 + sin(p.y * 0.42) * 0.8) * 0.42;
  w += cos(p.y * 0.78 - t * 1.08 + p.x * 0.25) * 0.32;
  w += sin((p.x * 1.15 - p.y * 0.92) + t * 1.85) * 0.18;
  w += cos((p.x * 2.1 + p.y * 1.75) - t * 2.2) * 0.08;
  return w;
}

// Fast dual-layer Voronoi-like caustic shimmer for crystal shallow cove water
float caustic(vec2 p, float t) {
  float a = sin(p.x * 1.7 + t * 1.1) * cos(p.y * 1.5 - t * 0.9);
  float b = sin((p.x * 1.2 - p.y * 1.4) - t * 1.3) * cos((p.x * 0.9 + p.y * 1.8) + t * 0.8);
  return smoothstep(0.32, 0.92, abs(a + b) * 0.55);
}

void main(void) {
  vec2 mapUv = vWorldPos.xz / uWorldSize + 0.5;
  float h = -5.5;
  float reefNoise = 0.35;
  if (mapUv.x > 0.005 && mapUv.x < 0.995 && mapUv.y > 0.005 && mapUv.y < 0.995) {
    vec2 hm = texture2D(uHeightMap, mapUv).rg;
    // Matches DynamicTexture canvas packing: [0..1] -> [-5.5..+5.5]
    h = hm.r * 11.0 - 5.5;
    reefNoise = hm.g;
  }

  float depth = max(0.0, -h);
  float distToCam = length(uCameraPos - vWorldPos);

  // Analytical ripple normal (two scales for rich close + far sparkle)
  vec2 wp = vWorldPos.xz;
  float eps = 0.28;
  float h0 = waveH(wp, uTime);
  float hx = waveH(wp + vec2(eps, 0.0), uTime) - h0;
  float hz = waveH(wp + vec2(0.0, eps), uTime) - h0;
  float atten = 1.0 / (1.0 + distToCam * 0.014);
  vec3 N = normalize(vec3(-hx * 0.95 * atten, 1.0, -hz * 0.95 * atten));
  vec3 V = normalize(uCameraPos - vWorldPos);
  vec3 L = normalize(-uSunDir);

  // Photo 1 & 6 tropical bathymetric palette: ivory-aqua edge -> crystal turquoise -> deep slate blue
  vec3 edgeCol = vec3(0.38, 0.78, 0.76);
  vec3 shallowCol = vec3(0.11, 0.54, 0.58);
  vec3 deepCol = vec3(0.05, 0.19, 0.30);

  float tShallow = smoothstep(0.0, 1.65, depth);
  float tDeep = smoothstep(0.8, 3.6, depth);
  vec3 waterCol = mix(edgeCol, shallowCol, tShallow);
  waterCol = mix(waterCol, deepCol, tDeep);

  // Submerged reef rock silhouettes visible in shallow water (Photo 1 & 6!)
  float reefMask = smoothstep(0.52, 0.78, reefNoise) * (1.0 - smoothstep(0.1, 2.7, depth));
  waterCol = mix(waterCol, vec3(0.12, 0.22, 0.20), reefMask * 0.58);

  // Animated sunlight caustics dancing on shallow sandy bottom
  float cMask = (1.0 - smoothstep(0.0, 2.2, depth)) * uDaylight;
  float c = caustic(wp * 0.45 + N.xz * 0.6, uTime);
  waterCol += vec3(0.36, 0.56, 0.48) * c * cMask * 0.34;

  // Dim water color gracefully during twilight/night
  waterCol *= (0.28 + uDaylight * 0.82);

  // Fresnel sky reflection (makes water gleam like Photo 1, 3, 5!)
  float ndv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndv, 3.1) * 0.82 + 0.06;
  vec3 reflColor = mix(uSkyColor * (0.25 + uDaylight * 0.78), uSunColor, 0.12 * uDaylight);
  vec3 color = mix(waterCol, reflColor, fresnel);

  // Warm golden sun glitter specular path
  vec3 H = normalize(L + V);
  float specTight = pow(max(dot(N, H), 0.0), 140.0) * 1.45;
  float specBroad = pow(max(dot(N, H), 0.0), 24.0) * 0.24;
  color += uSunColor * (specTight + specBroad) * (0.2 + uDaylight * 0.95);

  // Animated crisp organic white shoreline foam lapping the beach (Photo 1, 3, 5!)
  float waveLap = sin(uTime * 1.6 + wp.x * 0.35 + wp.y * 0.28 + reefNoise * 6.0) * 0.09;
  float foamEdge = 1.0 - smoothstep(0.0, 0.32, depth + waveLap);
  float foamBand = smoothstep(0.04, 0.14, abs(depth - 0.38 - waveLap * 1.4));
  float foamLine = (1.0 - foamBand) * smoothstep(0.36, 0.68, reefNoise) * 0.45;
  float foam = clamp(foamEdge * (0.72 + 0.28 * sin(wp.x * 2.1 + wp.y * 1.7 + uTime * 2.0)) + foamLine, 0.0, 0.92);
  vec3 foamColor = mix(vec3(0.55, 0.62, 0.66), vec3(0.96, 0.97, 0.96), uDaylight);
  color = mix(color, foamColor, foam * 0.84);

  // Crystal transparency right at shoreline so wet sand peeks through cleanly
  float alpha = smoothstep(0.0, 0.26, depth + 0.06);
  alpha = mix(0.42, 0.96, alpha);
  alpha = max(alpha, foam * 0.92);

  // Atmospheric EXP2 distance haze matching Babylon scene fog (seamless golden horizon!)
  float fogFactor = 1.0 - exp(-pow(distToCam * uFogDensity, 2.0));
  color = mix(color, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(color, alpha);
}
`;

export function createOceanShaderMaterial(scene, heightMapTex, worldSize = 260) {
  ShaderStore.ShadersStore["islandOceanVertexShader"] = VERTEX_SHADER;
  ShaderStore.ShadersStore["islandOceanFragmentShader"] = FRAGMENT_SHADER;

  const mat = new ShaderMaterial("islandOceanMat", scene, {
    vertex: "islandOcean",
    fragment: "islandOcean",
  }, {
    attributes: ["position", "uv"],
    uniforms: [
      "world",
      "worldViewProjection",
      "uTime",
      "uWorldSize",
      "uCameraPos",
      "uSunDir",
      "uSunColor",
      "uSkyColor",
      "uFogColor",
      "uFogDensity",
      "uDaylight",
    ],
    samplers: ["uHeightMap"],
    needAlphaBlending: true,
  });

  mat.setTexture("uHeightMap", heightMapTex);
  mat.setFloat("uTime", 0);
  mat.setFloat("uWorldSize", worldSize);
  mat.setVector3("uCameraPos", new Vector3(0, 10, -40));
  mat.setVector3("uSunDir", new Vector3(-0.6, -0.5, 0.5));
  mat.setColor3("uSunColor", new Color3(1.0, 0.93, 0.78));
  mat.setColor3("uSkyColor", new Color3(0.76, 0.85, 0.90));
  mat.setColor3("uFogColor", new Color3(0.84, 0.86, 0.84));
  mat.setFloat("uFogDensity", 0.0044);
  mat.setFloat("uDaylight", 1.0);
  mat.backFaceCulling = true;

  return mat;
}
