import { useEffect, useRef } from 'react'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import { cycleArtifact, desktopStore } from '../lib/desktop-store'
import {
  hasAnimatedGpuText,
  isGpuTransitionRunning,
  renderGpuTextCanvas,
  setGpuTextActive,
  subscribeGpuTextDirty,
  updateAnimatedPosterGlyphs,
} from '../lib/gpu-text-layer'
import { LAB_EXPERIMENTS } from '../lib/lab-registry'
import { EXIT_DURATION_MS, routeTransitionStore } from '../lib/route-transition'
import { spaceInvaders } from '../lib/space-invaders'
import { vhsAudio } from '../lib/vhs-audio'
import { publishMagnetCharge, readVhsSignal } from '../lib/vhs-signal'
import { getLocale } from '../paraglide/runtime.js'

const TARGET_FPS = 30
const FRAME_MS = 1000 / TARGET_FPS

const BackdropUniforms = d.struct({
  res: d.vec4f, // width, height, simTime, isLight
  fgColor: d.vec4f, // r, g, b, celestialGlitch (0..1)
  cursor: d.vec4f, // normX, normY, wakeStrength (0..1), celestialSeed
  glitch: d.vec4f, // strength (0..1), band1Y, band2Y, seed
  opts: d.vec4f, // isPrism (0 or 1), artifactType (0..4), themeWave (0..1), zoom
  signal: d.vec4f, // freq, amp, noise, audioBass (0..1)
  magnet: d.vec4f, // normX, normY, strength (0..1), degaussPhase (0..1)
  degauss: d.vec4f, // power (0..1), rasterMode (0..3), showArtifact (0..1), gameActive (0..1)
  accentColor: d.vec4f, // r, g, b, hasAccent (0 or 1)
  velFold: d.vec4f, // foldDirX, foldDirY, foldEnergy (0..1), tiltEnergy (0..1)
  bgColor: d.vec4f, // r, g, b, cloudScroll
  labState: d.vec4f, // active (0..1), scrollPos, scrollVel, enterProgress (0..1)
  labZoom: d.vec4f, // zoomProgress (0..1), originX (0..1), originY (0..1), mediaCount
})

const SHADER_WGSL = /* wgsl */ `
struct BackdropUniforms {
  res: vec4f,
  fgColor: vec4f,
  cursor: vec4f,
  glitch: vec4f,
  opts: vec4f,
  signal: vec4f,
  magnet: vec4f,
  degauss: vec4f,
  accentColor: vec4f,
  velFold: vec4f,
  bgColor: vec4f,
  labState: vec4f,
  labZoom: vec4f,
};

@group(0) @binding(0) var<uniform> u: BackdropUniforms;
@group(0) @binding(1) var bgTex: texture_2d<f32>;
@group(0) @binding(2) var bgSamp: sampler;
@group(0) @binding(3) var textTex: texture_2d<f32>;
@group(0) @binding(4) var textSamp: sampler;
@group(0) @binding(5) var labAtlasTex: texture_2d<f32>;
@group(0) @binding(6) var gameTex: texture_2d<f32>;
@group(0) @binding(7) var gameSamp: sampler;

struct VertexOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) idx: u32) -> VertexOut {
  var positions = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f( 3.0, -1.0),
    vec2f(-1.0,  3.0)
  );
  let p = positions[idx];
  var out: VertexOut;
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = vec2f(p.x * 0.5 + 0.5, 0.5 - p.y * 0.5);
  return out;
}

fn hash21(p: vec2f) -> f32 {
  let q = fract(p * vec2f(127.1, 311.7));
  let r = q + dot(q, q + 34.53);
  return fract(r.x * r.y);
}

fn noise2(p: vec2f) -> f32 {
  let i = floor(p);
  let f = fract(p);
  let s = f * f * (3.0 - 2.0 * f);
  let a = hash21(i);
  let b = hash21(i + vec2f(1.0, 0.0));
  let c = hash21(i + vec2f(0.0, 1.0));
  let d = hash21(i + vec2f(1.0, 1.0));
  return mix(mix(a, b, s.x), mix(c, d, s.x), s.y);
}

fn fbm(pIn: vec2f) -> f32 {
  var p = pIn;
  var value = 0.0;
  var amp = 0.5;
  for (var i = 0; i < 3; i++) {
    value += amp * noise2(p);
    p = p * 2.03 + vec2f(17.1, 31.7);
    amp *= 0.5;
  }
  return value;
}

fn bayer4(pix: vec2f) -> f32 {
  let c = vec2u(floor(pix)) % vec2u(4u, 4u);
  let idx = c.y * 4u + c.x;
  var m = array<f32, 16>(
     0.0,  8.0,  2.0, 10.0,
    12.0,  4.0, 14.0,  6.0,
     3.0, 11.0,  1.0,  9.0,
    15.0,  7.0, 13.0,  5.0
  );
  return (m[idx] + 0.5) / 16.0;
}

fn sampleGlyph3x3(glyphIdx: u32, local: vec2u) -> f32 {
  if (local.x >= 3u || local.y >= 3u) {
    return 0.0;
  }
  // Compact 3x3 bitmap glyphs packed into 9-bit masks: +, x, :, /, =, o, -, |
  var glyphs = array<u32, 8>(
    186u,
    341u,
    130u,
    84u,
    455u,
    495u,
    56u,
    146u
  );
  let mask = glyphs[glyphIdx % 8u];
  let bitIdx = local.y * 3u + local.x;
  return f32((mask >> bitIdx) & 1u);
}

fn sampleAsciiRamp(lum: f32, local: vec2u) -> f32 {
  if (local.x >= 3u || local.y >= 3u) {
    return 0.0;
  }
  // Density-ordered 3x3 glyph ramp: ' ', '.', ':', '-', '/', '+', 'x', '=', '#', '█'
  var ramp = array<u32, 10>(
    0u,
    16u,
    130u,
    56u,
    84u,
    186u,
    341u,
    455u,
    495u,
    511u
  );
  let idx = u32(clamp(floor(lum * 10.0), 0.0, 9.0));
  let mask = ramp[idx];
  let bitIdx = local.y * 3u + local.x;
  return f32((mask >> bitIdx) & 1u);
}

fn rasterize(pix: vec2f, lum: f32, mode: u32) -> f32 {
  if (mode == 1u) {
    // 45-degree rotated risograph halftone dot screen
    let c = 0.70710678;
    let r = vec2f(pix.x * c - pix.y * c, pix.x * c + pix.y * c) / 4.2;
    let d = length(fract(r) - vec2f(0.5, 0.5));
    return step(d, sqrt(clamp(lum, 0.0, 1.0)) * 0.56);
  }
  if (mode == 2u) {
    // Live ASCII 3x3 bitmap glyph matrix
    let pxGrid = floor(pix);
    let cellId = floor(pxGrid / 4.0);
    let localPx = vec2u(pxGrid - cellId * 4.0);
    return sampleAsciiRamp(clamp(lum, 0.0, 1.0), localPx);
  }
  if (mode == 3u) {
    // Topographic iso-luminance contour lines with subtle dither body
    let band = fract(lum * 6.5);
    let lineMask = step(0.8, band) * step(0.08, lum);
    let subtleFill = step(bayer4(floor(pix)), lum * 0.22);
    return max(lineMask, subtleFill);
  }
  return step(bayer4(floor(pix)), lum);
}

fn prismRgb(t: f32, isLight: f32) -> vec3f {
  let c = 0.5 + 0.5 * cos(6.2831853 * (t + vec3f(0.0, 0.33, 0.67)));
  return mix(0.22 + c * 0.78, 0.12 + c * 0.66, isLight);
}

fn sampleEyeball(
  p: vec2f,
  cursorCentered: vec2f,
  time: f32,
  isLight: f32,
) -> f32 {
  let r = length(p);
  let radius = 0.088;
  let halo = exp(-r * r * 46.0) * mix(0.16, 0.08, isLight);
  if (r >= radius) {
    return halo;
  }

  // 3D sphere normal
  let nx = p.x / radius;
  let ny = p.y / radius;
  let nz = sqrt(max(0.0, 1.0 - nx * nx - ny * ny));
  let n = vec3f(nx, ny, nz);

  // 3D gaze vector tracking cursor across the front hemisphere (foreshortens iris/pupil naturally)
  let gx = tanh(cursorCentered.x * 1.9) * 0.68;
  let gy = tanh(cursorCentered.y * 1.9) * 0.68;
  let gazeDir = normalize(vec3f(gx, gy, sqrt(max(0.15, 1.0 - gx * gx - gy * gy))));

  let cosTheta = clamp(dot(n, gazeDir), -1.0, 1.0);
  let theta = acos(cosTheta);

  // Local tangent basis around gazeDir for 3D-locked radial iris fibers & cat slit pupil
  let right = normalize(cross(vec3f(0.0, 1.0, 0.0), gazeDir));
  let up = cross(gazeDir, right);
  let lx = dot(n, right);
  let ly = dot(n, up);
  let irisAngle = atan2(ly, lx);

  // 3D globe lighting on the sclera
  let keyLight = normalize(vec3f(-0.32, -0.4, 0.86));
  let diffuse = max(0.0, dot(n, keyLight));
  let rim = pow(1.0 - nz, 2.6) * 0.42;

  // Iris + dark limbal border
  let irisR = 0.47;
  let fibers = 0.56 + 0.44 * sin(irisAngle * 22.0 + sin(irisAngle * 7.0) * 1.4);
  let irisMask = 1.0 - smoothstep(irisR - 0.045, irisR, theta);
  let limbal = smoothstep(irisR - 0.1, irisR - 0.015, theta) * irisMask;

  // Vertical cat slit pupil
  let pulse = sin(time * 0.9) * 0.012;
  let slit = length(vec2f(lx * (3.6 - pulse * 8.0), ly * 1.05));
  let pupilMask = 1.0 - smoothstep(0.32, 0.37, slit);

  let collarette = exp(-pow((theta - 0.25) * 16.0, 2.0)) * 0.3;
  let specHalf = normalize(keyLight + vec3f(0.0, 0.0, 1.0));
  let spec = pow(max(0.0, dot(n, specHalf)), 52.0);
  let edge = 1.0 - smoothstep(radius * 0.92, radius, r);

  if (isLight < 0.5) {
    // Dark mode: high value = bright phosphor dots (lit top-left, dark pupil, bright glint)
    let sclera = clamp(0.16 + pow(diffuse, 0.85) * 0.68 + rim, 0.08, 0.92);
    var shade = sclera;
    if (irisMask > 0.01) {
      let irisShade = clamp(mix(0.24 + fibers * 0.62 + collarette, 0.06, limbal * 0.85), 0.04, 0.95);
      shade = mix(shade, irisShade * (0.55 + 0.45 * diffuse), irisMask);
    }
    shade = mix(shade, 0.02, pupilMask);
    shade = max(shade, spec * 0.98);
    return max(halo, clamp(shade, 0.02, 0.98) * edge);
  } else {
    // Light mode: high value = dark ink dots (bright top-left, shadowed bottom-right, dark pupil, white glint)
    let scleraInk = clamp(0.06 + (1.0 - pow(diffuse, 0.85)) * 0.46 + rim * 0.85, 0.04, 0.78);
    var ink = scleraInk;
    if (irisMask > 0.01) {
      let irisInk = clamp(mix(0.22 + (1.0 - fibers) * 0.5 + collarette * 0.35, 0.86, limbal * 0.85), 0.14, 0.92);
      ink = mix(ink, irisInk * (0.65 + 0.35 * (1.0 - diffuse)), irisMask);
    }
    ink = mix(ink, 0.96, pupilMask);
    ink = mix(ink, 0.02, smoothstep(0.18, 0.65, spec));
    return max(halo, clamp(ink, 0.02, 0.96) * edge);
  }
}

fn rot2(v: vec2f, a: f32) -> vec2f {
  let c = cos(a);
  let s = sin(a);
  return vec2f(v.x * c - v.y * s, v.x * s + v.y * c);
}

fn sdRoundedBox(p: vec2f, b: vec2f, r: f32) -> f32 {
  let q = abs(p) - b + vec2f(r, r);
  return min(max(q.x, q.y), 0.0) + length(max(q, vec2f(0.0, 0.0))) - r;
}

fn sdArtifactShape(pIn: vec3f, artifactType: u32, spinY: f32, tiltX: f32) -> f32 {
  var q = vec3f(pIn.x, -pIn.y, pIn.z);
  // Match WireframeArtifact's subtle counter-clockwise axis tilt (-6° to -8°)
  let rollZ = select(0.12, 0.16, artifactType == 4u);
  let rz = rot2(q.xy, -rollZ);
  q = vec3f(rz.x, rz.y, q.z);
  let rx = rot2(vec2f(q.y, q.z), tiltX);
  q = vec3f(q.x, rx.x, rx.y);
  let ry = rot2(vec2f(q.x, q.z), spinY);
  q = vec3f(ry.x, q.y, ry.y);

  if (artifactType == 1u) {
    // Brilliant-cut 8-facet gem (flat crown table -> girdle -> pointed pavilion)
    let m = max(abs(q.x), abs(q.z));
    let oct = (abs(q.x) + abs(q.z)) * 0.70710678;
    let rFacet = max(m, oct);
    let dTop = q.y - 0.44;
    let dCrown = (rFacet - 0.92) * 0.6 + (q.y - 0.14) * 0.8;
    let dPavilion = rFacet * 0.722 - (q.y + 0.82) * 0.692;
    return max(dTop, max(dCrown, dPavilion));
  } else if (artifactType == 2u) {
    // Tall 8-facet octagonal crystal bipyramid / losange (8 faces top + 8 faces bottom)
    let rOct = max(max(abs(q.x), abs(q.z)), (abs(q.x) + abs(q.z)) * 0.70710678);
    return rOct * 0.825 + abs(q.y) * 0.565 - 0.64;
  } else if (artifactType == 3u) {
    // Round-base cone (matches the elliptical base on WireframeArtifact)
    let rCyl = length(q.xz);
    let dSide = rCyl * 0.8517 + (q.y - 0.72) * 0.5241;
    let dBase = -0.58 - q.y;
    return max(dSide, dBase);
  } else {
    // Beveled cylinder
    let d2 = abs(vec2f(length(q.xz), q.y)) - vec2f(0.65, 0.59);
    return min(max(d2.x, d2.y), 0.0) + length(max(d2, vec2f(0.0, 0.0))) - 0.03;
  }
}

fn sampleArtifact(
  p: vec2f,
  cursorCentered: vec2f,
  time: f32,
  artifactType: u32,
  isLight: f32,
) -> f32 {
  if (artifactType == 0u) {
    return sampleEyeball(p, cursorCentered, time, isLight);
  }

  let r = length(p);
  let halo = exp(-r * r * 46.0) * mix(0.16, 0.08, isLight);
  if (r >= 0.125) {
    return halo;
  }

  let spinY = time * 0.6 + tanh(cursorCentered.x * 1.5) * 0.55;
  let baseTilt = select(0.24, 0.1, artifactType == 2u);
  let tiltX = baseTilt - tanh(cursorCentered.y * 1.5) * 0.42;

  let ro = vec3f(p / 0.088, 2.2);
  let rd = vec3f(0.0, 0.0, -1.0);
  var t = 0.0;
  var hit = false;

  for (var i = 0; i < 22; i++) {
    let pos = ro + rd * t;
    let dist = sdArtifactShape(pos, artifactType, spinY, tiltX);
    if (dist < 0.004) {
      hit = true;
      break;
    }
    t += dist;
    if (t > 4.2) {
      break;
    }
  }

  if (!hit) {
    return halo;
  }

  let hitPos = ro + rd * t;
  let eps = 0.004;
  let n = normalize(vec3f(
    sdArtifactShape(hitPos + vec3f(eps, 0.0, 0.0), artifactType, spinY, tiltX) -
      sdArtifactShape(hitPos - vec3f(eps, 0.0, 0.0), artifactType, spinY, tiltX),
    sdArtifactShape(hitPos + vec3f(0.0, eps, 0.0), artifactType, spinY, tiltX) -
      sdArtifactShape(hitPos - vec3f(0.0, eps, 0.0), artifactType, spinY, tiltX),
    sdArtifactShape(hitPos + vec3f(0.0, 0.0, eps), artifactType, spinY, tiltX) -
      sdArtifactShape(hitPos - vec3f(0.0, 0.0, eps), artifactType, spinY, tiltX),
  ));

  let keyLight = normalize(vec3f(-0.34, -0.42, 0.84));
  let fillLight = normalize(vec3f(0.55, 0.25, 0.45));
  let diffuse = max(0.0, dot(n, keyLight));
  let fill = max(0.0, dot(n, fillLight)) * 0.22;
  let rim = pow(1.0 - max(0.0, n.z), 2.4) * 0.48;
  let specHalf = normalize(keyLight + vec3f(0.0, 0.0, 1.0));
  let spec = pow(max(0.0, dot(n, specHalf)), 34.0);

  // Subtle radial ribs on cone & cylinder so their spin reads clearly in Bayer dither
  var detail = 0.0;
  if (artifactType == 3u || artifactType == 4u) {
    let ry = rot2(vec2f(hitPos.x, hitPos.z), spinY);
    let ribs = select(8.0, 5.0, artifactType == 3u);
    detail = sin(atan2(ry.y, ry.x) * ribs) * 0.09;
  }

  if (isLight < 0.5) {
    let shade = clamp(0.14 + pow(diffuse, 0.85) * 0.68 + fill + rim + detail, 0.06, 0.94);
    return max(halo, max(shade, spec * 0.96));
  } else {
    let ink = clamp(0.08 + (1.0 - pow(diffuse, 0.85)) * 0.58 + rim * 0.72 - fill * 0.5 - detail, 0.06, 0.92);
    return max(halo, mix(ink, 0.04, smoothstep(0.22, 0.72, spec)));
  }
}

// Returns vec2f(totalSmoke, nearForegroundSmoke)
fn sampleSmoke(basePos: vec2f, cursorCentered: vec2f, time: f32, zoom: f32, celZoom: f32, gameActive: f32) -> vec2f {
  var tunnelSmoke = 0.0;
  var nearSmoke = 0.0;
  let cursorMag = min(1.0, length(cursorCentered));
  // Subtle camera dolly along Z as cursor explores outward, inspired by depth-parallax zoom
  let zoomLog = log2(zoom) + cursorMag * 0.14;
  let rScreen = length(basePos);
  let rCel = length(basePos / celZoom + cursorCentered * 0.055);
  let tiltDot = dot(basePos, cursorCentered);

  let cloudScroll = u.bgColor.w;
  for (var i = 0; i < 4; i++) {
    let fi = f32(i);
    // Dolly camera through depth slices; driven by integrated cloudScroll in Galaga mode for seamless speed & slow-down
    let z = fract(mix(time * 0.065, cloudScroll * 0.14, gameActive) + fi * 0.25 + zoomLog * 0.45);
    let sliceFade = sin(z * 3.14159265);
    let depthCurve = z * z;

    // 3D perspective camera tilt + multi-layer ship parallax
    let tiltScale = clamp(1.0 + tiltDot * (0.08 + depthCurve * 0.42), 0.72, 1.38);
    let sliceZoom = pow(zoom, mix(0.45, 2.35, z)) * tiltScale;
    let parallaxAmt = mix(0.015 + depthCurve * 0.28, 0.14 + depthCurve * 0.58, gameActive);
    let slicePos = basePos / sliceZoom - cursorCentered * parallaxAmt;

    let perspScale = mix(4.0, 0.75, z) * mix(0.65, 1.55, clamp((u.signal.x - 0.25) / 2.75, 0.0, 1.0));
    // Seamless per-slice downward cloud drift (no z-dependent multiplier so wrap fades at zero seamlessly)
    let gameScrollY = cloudScroll * (0.72 + fi * 0.14);
    let drift = vec2f(
      fi * 3.7 + time * 0.025 + cursorCentered.x * (0.35 + depthCurve * 0.85) * gameActive,
      fi * 2.3 - mix(time * 0.02, gameScrollY, gameActive)
    );
    let sp = slicePos * perspScale + drift;

    let warp = vec2f(
      fbm(sp + vec2f(1.7, 9.2)),
      fbm(sp + vec2f(8.3, 2.8))
    );
    let cloud = fbm(sp + warp * (1.1 + u.signal.x * 0.35));
    let cloudMask = clamp((cloud - 0.26) * 1.65, 0.0, 1.0);

    // Keep inner opening framed around the moon on home; fill the sky cleanly in Galaga flight
    let rawInnerOpen = smoothstep(0.08 + z * 0.04, 0.3 + z * 0.14, rCel);
    let innerOpen = mix(rawInnerOpen, 0.72 + 0.28 * rawInnerOpen, gameActive);
    let outerFade = 1.0 - smoothstep(mix(0.55, 0.85, gameActive) + z * 0.18, mix(1.15, 1.48, gameActive), rScreen);
    let wallMask = innerOpen * outerFade;

    let layerDensity = cloudMask * wallMask * sliceFade;
    tunnelSmoke += layerDensity * 0.45;

    // Nearest wisps drift softly across the center in front of the moon/sun
    let nearWeight = smoothstep(0.42, 0.86, z);
    let centerVeil = (1.0 - smoothstep(0.0, 0.36, rCel)) * cloudMask * sliceFade * nearWeight;
    nearSmoke += centerVeil * 0.55;
  }

  return vec2f(tunnelSmoke, nearSmoke);
}

@fragment
fn fsBg(in: VertexOut) -> @location(0) vec4f {
  let res = u.res.xy;
  let time = u.res.z;
  let isLight = u.res.w;
  let aspect = res.x / max(res.y, 1.0);
  // Quantized 0.5x CSS-px grid preserves chunky 2x2 Bayer dither blocks while canvas runs at full DPR for crisp text
  let ditherPix = in.uv * res * 0.5;

  let rawCentered = vec2f((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);
  let gameActivePre = u.degauss.w;
  // Micro screen-shake offset packed into u.labZoom.yz when gameActive > 0.5 (lab is inactive in /play)
  let gameShake = select(vec2f(0.0, 0.0), u.labZoom.yz, gameActivePre > 0.5);
  var centered = rawCentered + gameShake;

  // VHS horizontal tear bands & dither breakup
  let sigNoise = max(0.0, u.signal.z - 0.15) * 1.18;
  let gStrength = max(u.glitch.x, sigNoise * 0.48);
  let band1 = smoothstep(0.065 + sigNoise * 0.06, 0.0, abs(in.uv.y - u.glitch.y));
  let band2 = smoothstep(0.04 + sigNoise * 0.05, 0.0, abs(in.uv.y - u.glitch.z));
  let bandMask = max(band1, band2) * gStrength;

  if (bandMask > 0.01) {
    let scanRow = floor(ditherPix.y / 2.0);
    let rowRand = hash21(vec2f(scanRow, floor(time * 24.0) + u.glitch.w));
    let tear = (rowRand - 0.5) * 0.18 * bandMask;
    centered.x += tear;
  }

  if (sigNoise > 0.08) {
    let jitterRow = floor(ditherPix.y / 2.0);
    let jRand = hash21(vec2f(jitterRow, floor(time * 20.0) + 11.7));
    if (jRand > 0.86 - sigNoise * 0.22) {
      centered.x += (jRand - 0.5) * 0.045 * sigNoise;
    }
  }

  // Cursor wake: gently parts & curls mist locally
  let wake = u.cursor.z;
  let cursorCentered = vec2f((u.cursor.x - 0.5) * aspect, u.cursor.y - 0.5);
  let toCursor = centered - cursorCentered;
  let cursorDist = length(toCursor);
  let wakeFalloff = exp(-cursorDist * cursorDist * 16.0) * wake;
  let wakeDir = toCursor / max(cursorDist, 0.001);
  let wakeSwirl = vec2f(-wakeDir.y, wakeDir.x);
  // Center-origin radial wave during theme/palette transitions (moves smoke + scales dither)
  let themeWave = u.opts.z;
  let rCenter = length(centered);
  var waveMask = 0.0;
  var wavePush = vec2f(0.0, 0.0);
  if (themeWave > 0.001) {
    let waveRadius = themeWave * 0.95;
    let ringDist = abs(rCenter - waveRadius);
    waveMask = exp(-ringDist * ringDist * 65.0) * (1.0 - smoothstep(0.65, 1.0, themeWave));
    let radialDir = centered / max(rCenter, 0.001);
    wavePush = radialDir * (waveMask * 0.075);
  }

  // CRT Magnet + Degauss beam deflection (click & drag on background)
  let magPos = vec2f((u.magnet.x - 0.5) * aspect, u.magnet.y - 0.5);
  let magStrength = u.magnet.z;
  let degPhase = u.magnet.w;
  let toMag = centered - magPos;
  let magDist = length(toMag);
  let magDir = toMag / max(magDist, 0.001);
  let magTang = vec2f(-magDir.y, magDir.x);

  var magField = 0.0;
  var magWarp = vec2f(0.0, 0.0);
  var magRing = 0.0;
  if (magStrength > 0.001) {
    // Progresses smoothly from 0 on press up to full charge while held (no initial jump)
    let ms = clamp(magStrength, 0.0, 1.0);
    let magScale = max(0.001, 1.32 * pow(ms, 0.72));
    let scaledDist = magDist / magScale;
    magField = exp(-scaledDist * scaledDist * 11.5) * ms;
    let poleSmooth = smoothstep(0.0, 0.055 * magScale, magDist);
    // Lorentz pull + subtle vortex twist around the magnet pole
    magWarp = (-magDir * mix(0.05, 0.14, ms) + magTang * mix(0.025, 0.075, ms)) * magField * poleSmooth;
    // Crisp magnetic field ring that expands smoothly from 0 with charge (+ overload hum at cap)
    let overload = smoothstep(0.86, 1.0, ms);
    let ringRadius =
      0.135 * ms +
      0.01 * magScale * sin(time * 7.0) +
      0.011 * overload * sin(time * 42.0);
    let ringDelta = magDist - ringRadius;
    magRing = exp(-ringDelta * ringDelta * (520.0 / (magScale * magScale))) * ms;
    if (overload > 0.005) {
      let humPulse = sin(time * 48.0) * 0.65 + sin(time * 79.0 + magDist * 24.0) * 0.35;
      let buzzTick = floor(time * 28.0);
      let scanRow = floor(ditherPix.y / 2.0);
      let syncJitter =
        (hash21(vec2f(scanRow, buzzTick)) - 0.5) * 0.014 * overload * (magField + magRing);
      let coilTremor =
        (magDir * (0.011 * humPulse) + magTang * (0.006 * cos(time * 54.0))) *
        overload *
        (magField + magRing * 0.8);
      magWarp += coilTremor + vec2f(syncJitter, 0.0);
    }
  }

  var degRing = 0.0;
  var degWarp = vec2f(0.0, 0.0);
  if (degPhase > 0.001) {
    let degPower = clamp(u.degauss.x, 0.15, 1.0);
    let degDecay = (1.0 - degPhase) * (1.0 - degPhase) * mix(0.32, 1.35, degPower);
    let degRadius = degPhase * mix(0.45, 1.45, degPower);
    let degSharpness = mix(85.0, 32.0, degPower);
    let dRing = magDist - degRadius;
    degRing = exp(-dRing * dRing * degSharpness) * degDecay;
    let wobble = sin(degPhase * mix(22.0, 34.0, degPower) - magDist * 14.0) * degDecay;
    degWarp =
      magDir * (degRing * mix(0.035, 0.095, degPower) + wobble * mix(0.008, 0.028, degPower)) +
      vec2f(wobble * mix(0.01, 0.032, degPower), 0.0);
  }

  // Velocity-driven traveling refractive glass lens (magnifies & bends smoke, 3D object, and GPU text)
  let foldAmt = u.velFold.z;
  var foldWarp = vec2f(0.0, 0.0);
  var foldChroma = 0.0;
  if (foldAmt > 0.005) {
    let foldAxis = normalize(u.velFold.xy);
    let lensRadius = mix(0.11, 0.36, foldAmt);
    let uDist = cursorDist / lensRadius;
    let lensProfile = exp(-uDist * uDist * 1.45) * (0.35 + 0.65 * foldAmt);
    // Convex optical magnification + velocity inertia lag
    foldWarp =
      -toCursor * (0.56 * lensProfile) -
      foldAxis * (0.036 * lensProfile * foldAmt);
    foldChroma = clamp(lensProfile * 0.85, 0.0, 1.0);
  }

  let crtWarp = magWarp + degWarp + foldWarp;
  let warpedCentered = centered + crtWarp;
  let basePos = warpedCentered + (wakeDir * 0.045 + wakeSwirl * 0.03) * wakeFalloff - wavePush;

  let ditherScale = select(1.0, 2.0, bandMask > 0.28 || waveMask > 0.28 || degRing > 0.24);
  let rasterMode = u32(round(u.degauss.y));

  let zoom = max(0.25, u.opts.w);
  let celZoom = pow(zoom, 0.7);

  let gameActive = u.degauss.w;
  let gameUv = vec2f(warpedCentered.x / aspect + 0.5, warpedCentered.y + 0.5);
  var gameSample = vec4f(0.0, 0.0, 0.0, 0.0);
  if (gameActive > 0.5) {
    if (gameUv.x >= 0.0 && gameUv.x <= 1.0 && gameUv.y >= 0.0 && gameUv.y <= 1.0) {
      gameSample = textureSampleLevel(gameTex, gameSamp, gameUv, 0.0);
    }
  }

  let wakeAtten = 1.0 - wakeFalloff * 0.14;
  let smokePair = sampleSmoke(basePos, cursorCentered, time, zoom, celZoom, gameActive);
  let rBase = length(basePos / celZoom + cursorCentered * 0.055);
  // Atmospheric moonlight/sunlight scatter + dynamic game light scattering through the Bayer clouds
  let scatter = exp(-rBase * rBase * 12.0) * mix(0.5, 0.24, isLight);
  let magGlow = magRing * 0.42 + magField * 0.18 + degRing * 0.36;
  let gameFlash = select(0.0, u.labZoom.x, gameActive > 0.5);
  let gameCloudMist = gameSample.g * 0.65;
  let lightBoost = 1.0 + scatter + gameSample.g * 1.45 + gameFlash * 0.95;
  let smokeWithScatter = (smokePair.x * lightBoost + smokePair.y * (0.35 + gameSample.g * 0.65)) * u.signal.y + waveMask * 0.34 + magGlow + gameCloudMist + gameFlash * 0.22;
  let rawSmokeLum = clamp(smokeWithScatter, 0.0, 1.0);
  let baseLum = clamp(smokeWithScatter * wakeAtten, 0.0, 1.0);
  // Subtle directional rim light on smoke density edges + smooth cursor flashlight lift (pre-dither)
  let lumGrad = vec2f(dpdx(rawSmokeLum), dpdy(rawSmokeLum));
  let lightDir = normalize(vec2f(-0.65, -0.75) - cursorCentered * 0.45);
  let rimLight = clamp(dot(lumGrad, lightDir) * 34.0, 0.0, 1.0) * smoothstep(0.06, 0.35, rawSmokeLum) * mix(0.085, 0.065, isLight);
  let cursorGlow = exp(-cursorDist * cursorDist * 9.5) * smoothstep(0.04, 0.32, rawSmokeLum) * mix(0.11, 0.08, isLight);
  let luminance = clamp(baseLum + rimLight + cursorGlow, 0.0, 1.0);
  var bit = rasterize(ditherPix / ditherScale, luminance, rasterMode);

  // ASCII glyph breakup inside VHS glitch bands + organic scattered ASCII patches ("taches") from NOISE/glitches
  var asciiBoost = 1.0;
  var inAsciiPatch = false;
  let patchStrength = max(sigNoise, u.glitch.x * 0.72);
  if (patchStrength > 0.08 && luminance > 0.15) {
    let patchTick = floor(time * 3.2 + u.glitch.w * 0.3);
    let patchField = noise2(basePos * 4.4 + vec2f(patchTick * 2.31, -patchTick * 1.73));
    let patchThresh = mix(0.86, 0.44, clamp(patchStrength, 0.0, 1.0));
    inAsciiPatch = patchField > patchThresh;
  }

  if ((bandMask > 0.12 || inAsciiPatch) && luminance > 0.15) {
    let pxGrid = floor(ditherPix);
    let cellId = floor(pxGrid / 4.0);
    let localPx = vec2u(pxGrid - cellId * 4.0);
    let cellChance = hash21(cellId + vec2f(3.1, u.glitch.w));
    if (cellChance > 0.22) {
      let stepTick = floor(time * 16.0 + u.glitch.w);
      let gIdx = u32(floor(hash21(cellId + vec2f(stepTick * 1.37, 19.4)) * 8.0));
      bit = sampleGlyph3x3(gIdx, localPx);
      asciiBoost = select(1.25, 1.35, bandMask > 0.12);
    }
  }

  let darkAlpha = clamp(0.06 + luminance * 0.26, 0.0, 0.32);
  let lightAlpha = clamp(0.065 + luminance * 0.24, 0.0, 0.30);
  let rasterAlpha = bit * min(0.42, mix(darkAlpha, lightAlpha, isLight) * asciiBoost);
  // Discreet CRT phosphor bleed beneath dense dither peaks + subtle rim/cursor specular lift
  let phosphorBleed = pow(luminance, 2.3) * mix(0.055, 0.032, isLight);
  var alpha = min(0.45, max(rasterAlpha, phosphorBleed) + bit * (rimLight * 0.45 + cursorGlow * 0.35));
  let isPrism = u.opts.x;
  var rgb = u.fgColor.rgb;

  // Optical prism silver-lining & cursor refraction highlights on clouds
  if (isPrism > 0.5 && bit > 0.5) {
    let cloudTurns = atan2(basePos.y, basePos.x) * 0.15915494;
    let cursorShift = cursorCentered.x * 0.55 - cursorCentered.y * 0.45;
    let beamPhase = cloudTurns * 3.0 + cursorShift - time * 0.08 + rBase * 0.85;
    let spectral = prismRgb(beamPhase, isLight);
    let innerEdge = exp(-rBase * rBase * 6.5);
    let cursorLens = exp(-cursorDist * cursorDist * 8.5) * 0.75;
    let prismMix = clamp(innerEdge * 0.92 + cursorLens + luminance * 0.25, 0.0, 0.95);
    rgb = mix(u.fgColor.rgb, spectral, prismMix);
    alpha = min(0.44, alpha * (1.0 + innerEdge * 0.28 + cursorLens * 0.25));
  } else if (u.accentColor.w > 0.5 && bit > 0.5) {
    // 2-ink Risograph overprint: subtle accent ink pooling in the inner halo & cursor wake
    let innerOverprint = exp(-rBase * rBase * 6.5) * 0.62 + wakeFalloff * 0.35;
    rgb = mix(u.fgColor.rgb, u.accentColor.rgb, clamp(innerOverprint, 0.0, 0.72));
  }

  // Lightweight VHS chroma tint on torn band pixels
  if (bandMask > 0.15 && bit > 0.5) {
    let stripe = hash21(vec2f(floor(ditherPix.y / 2.0), u.glitch.w));
    if (stripe > 0.65) {
      rgb = mix(rgb, vec3f(0.28, 0.88, 0.96), 0.55 * bandMask);
    } else if (stripe < 0.35) {
      rgb = mix(rgb, vec3f(0.95, 0.34, 0.58), 0.55 * bandMask);
    }
  }

  // CRT Magnet & Degauss phosphor purity misconvergence (spectral R/G/B rainbow shift)
  let purityAmt = clamp(magField * 0.85 + magRing * 0.95 + degRing * 0.9, 0.0, 1.0);
  if (purityAmt > 0.04 && bit > 0.5) {
    let purityPhase = atan2(toMag.y, toMag.x) * 0.15915494 + magDist * 2.4 - time * 0.25;
    let purityRgb = prismRgb(purityPhase, isLight);
    rgb = mix(rgb, purityRgb, purityAmt * mix(0.82, 0.72, isLight));
    alpha = min(0.48, alpha * (1.0 + purityAmt * 0.35));
  }

  // Subtle small moon (dark) / airy sun with beams (light) veiled by near foreground smoke + VHS glitch
  let celGlitch = u.fgColor.w;
  let celSeed = u.cursor.w;
  let audioBass = u.signal.w;
  if (u.degauss.z > 0.5) {
  let audioScale = 1.0 + audioBass * 0.14;
  var celPos = warpedCentered / (celZoom * audioScale) + cursorCentered * 0.055;
  var celSliceTear = 0.0;

  if (celGlitch > 0.01) {
    let strip = floor(ditherPix.y / 3.0);
    let tick = floor(time * 26.0) + celSeed;
    let sr = hash21(vec2f(strip, tick));
    if (sr > 0.32) {
      celSliceTear = (hash21(vec2f(strip + 17.3, tick)) - 0.5) * 0.11 * celGlitch;
      celPos.x += celSliceTear;
    }
  }

  let fgOcclusion = 1.0 - clamp(smokePair.y * 1.45, 0.0, 0.72);
  let artifactType = u32(round(u.opts.y));
  let celLum = sampleArtifact(celPos, cursorCentered, time, artifactType, isLight) * fgOcclusion;
  var celBit = rasterize(ditherPix, celLum, rasterMode);

  // During glitch, break torn strips into compact 3x3 ASCII glyphs
  if (celGlitch > 0.08 && celLum > 0.14 && abs(celSliceTear) > 0.008) {
    let pxGrid = floor(ditherPix);
    let cellId = floor(pxGrid / 4.0);
    let localPx = vec2u(pxGrid - cellId * 4.0);
    let gIdx = u32(floor(hash21(cellId + vec2f(floor(time * 22.0), celSeed)) * 8.0));
    celBit = sampleGlyph3x3(gIdx, localPx);
  }

  let celBaseAlpha = celBit * mix(
    clamp(0.1 + celLum * 0.3, 0.0, 0.4),
    clamp(0.08 + celLum * 0.26, 0.0, 0.34),
    isLight
  );

  if (isPrism > 0.5) {
    // Optical prism dispersion: luminous pearl core + warm/cool spectral split on rim & halo
    let dispDir = normalize(cursorCentered + vec2f(0.18, -0.12));
    let disp = dispDir * 0.014;
    let rLum = sampleArtifact(celPos + disp, cursorCentered, time, artifactType, isLight) * fgOcclusion;
    let bLum = sampleArtifact(celPos - disp, cursorCentered, time, artifactType, isLight) * fgOcclusion;
    let rBit = rasterize(ditherPix, rLum, rasterMode);
    let bBit = rasterize(ditherPix, bLum, rasterMode);
    let prismHit = max(celBit, max(rBit, bBit));

    if (prismHit > 0.5) {
      let coreMask = celBit * rBit * bBit;
      let warmCol = mix(vec3f(1.0, 0.58, 0.32), vec3f(0.86, 0.34, 0.18), isLight);
      let coolCol = mix(vec3f(0.28, 0.84, 1.0), vec3f(0.16, 0.44, 0.88), isLight);
      let pearlCol = mix(vec3f(0.96, 0.97, 1.0), vec3f(0.24, 0.24, 0.28), isLight);

      var celRgb = pearlCol;
      if (coreMask < 0.5) {
        if (rBit > bBit) {
          celRgb = warmCol;
        } else if (bBit > rBit) {
          celRgb = coolCol;
        } else {
          celRgb = prismRgb(atan2(celPos.y, celPos.x) * 0.15915494 + time * 0.1, isLight);
        }
      }

      let maxLum = max(celLum, max(rLum, bLum));
      let prismAlpha = mix(
        clamp(0.12 + maxLum * 0.32, 0.0, 0.42),
        clamp(0.06 + maxLum * 0.22, 0.0, 0.26),
        isLight
      );
      if (prismAlpha > alpha) {
        alpha = prismAlpha;
        rgb = celRgb;
      }
    }
  } else if (celBaseAlpha > alpha) {
    alpha = celBaseAlpha;
    if (u.accentColor.w > 0.5) {
      // 2-ink centerpiece: accent ink on the 3D object with subtle primary ink depth on darker tones
      rgb = mix(u.fgColor.rgb, u.accentColor.rgb, clamp(0.45 + celLum * 0.55, 0.0, 1.0));
    } else {
      rgb = u.fgColor.rgb;
    }
  }

  // Obvious cyan/magenta RGB chromatic split on the artifact while glitching, under CRT magnet/degauss, or on bass hits
  let eyeChroma = max(
    celGlitch,
    max(audioBass * 0.45, clamp(magField * 1.15 + degRing * 1.2, 0.0, 1.0))
  );
  if (eyeChroma > 0.05) {
    let split = 0.024 * eyeChroma;
    let splitAxis = select(vec2f(1.0, 0.0), magDir, magField + degRing > celGlitch);
    let celCyan = sampleArtifact(celPos + splitAxis * split, cursorCentered, time, artifactType, isLight);
    let celMag = sampleArtifact(celPos - splitAxis * split, cursorCentered, time, artifactType, isLight);
    let cyanBit = max(0.0, rasterize(ditherPix, celCyan, rasterMode) - celBit);
    let magBit = max(0.0, rasterize(ditherPix, celMag, rasterMode) - celBit);

    if (cyanBit > 0.5) {
      let cyanCol = mix(vec3f(0.22, 0.9, 0.98), vec3f(0.08, 0.52, 0.78), isLight);
      rgb = mix(rgb, cyanCol, 0.85);
      alpha = max(alpha, 0.42 * eyeChroma);
    } else if (magBit > 0.5) {
      let magCol = mix(vec3f(0.98, 0.3, 0.56), vec3f(0.84, 0.16, 0.42), isLight);
      rgb = mix(rgb, magCol, 0.85);
      alpha = max(alpha, 0.42 * eyeChroma);
    }
  }
  }

  if (gameActive > 0.5) {
    let gameCoreLum = clamp(gameSample.r * 1.15, 0.0, 1.0);
    if (gameCoreLum > 0.04) {
      let gameBit = rasterize(ditherPix, gameCoreLum, rasterMode);
      if (gameBit > 0.5) {
        let gameAlpha = mix(0.76, 0.82, isLight) * clamp(0.45 + gameCoreLum * 0.65, 0.0, 1.0);
        var gameRgb = u.fgColor.rgb;
        if (isPrism > 0.5) {
          let pCol = prismRgb(in.uv.x * 1.6 + in.uv.y * 0.9 - time * 0.14, isLight);
          gameRgb = mix(u.fgColor.rgb, pCol, clamp(0.35 + gameSample.b * 0.65, 0.0, 0.95));
        } else if (gameSample.b > 0.12) {
          let dangerCol = select(
            mix(vec3f(0.98, 0.3, 0.56), vec3f(0.84, 0.16, 0.42), isLight),
            u.accentColor.rgb,
            u.accentColor.w > 0.5
          );
          gameRgb = mix(u.fgColor.rgb, dangerCol, clamp(gameSample.b * 0.95, 0.0, 1.0));
        }
        if (gameAlpha > alpha) {
          alpha = gameAlpha;
          rgb = gameRgb;
        }
      }
    }

    // Subtle cyan/magenta chromatic fringe ONLY on degauss waves or peak-energy hits/orbs (keeps mobs crisp!)
    if (gameSample.b > 0.88 || degRing > 0.12) {
      let split = (0.0032 + degRing * 0.011) / aspect;
      let gC = textureSampleLevel(gameTex, gameSamp, clamp(gameUv + vec2f(split, 0.0), vec2f(0.0), vec2f(1.0)), 0.0).r;
      let gM = textureSampleLevel(gameTex, gameSamp, clamp(gameUv - vec2f(split, 0.0), vec2f(0.0), vec2f(1.0)), 0.0).r;
      let cBit = max(0.0, rasterize(ditherPix, gC, rasterMode) - rasterize(ditherPix, gameCoreLum, rasterMode));
      let mBit = max(0.0, rasterize(ditherPix, gM, rasterMode) - rasterize(ditherPix, gameCoreLum, rasterMode));
      if (cBit > 0.5) {
        let cyanCol = mix(vec3f(0.22, 0.9, 0.98), vec3f(0.08, 0.52, 0.78), isLight);
        rgb = mix(rgb, cyanCol, 0.52);
        alpha = max(alpha, 0.36);
      } else if (mBit > 0.5) {
        let magCol = mix(vec3f(0.98, 0.3, 0.56), vec3f(0.84, 0.16, 0.42), isLight);
        rgb = mix(rgb, magCol, 0.52);
        alpha = max(alpha, 0.36);
      }
    }
  }

  return vec4f(rgb * alpha, alpha);
}

// Pass 2 (full DPR): lightweight composite of half-res dithered backdrop + optical lab glass + crisp warped text layer
@fragment
fn fsComposite(in: VertexOut) -> @location(0) vec4f {
  let res = u.res.xy;
  let time = u.res.z;
  let isLight = u.res.w;
  let aspect = res.x / max(res.y, 1.0);
  let ditherPix = in.uv * res * 0.5;
  let rawCentered = vec2f((in.uv.x - 0.5) * aspect, in.uv.y - 0.5);

  var bg = vec4f(0.0, 0.0, 0.0, 0.0);
  // Subtle edge-to-edge convex CRT barrel bend + phosphor halation bloom in game mode (no bezel/border)
  if (u.degauss.w > 0.5) {
    let n = (in.uv - vec2f(0.5, 0.5)) * 2.0;
    let r2 = dot(n, n);
    // 0.84 + 0.08 * 2.0 == 1.0 at corners -> full edge-to-edge coverage with zero border or clamping
    let curvedN = n * (0.84 + 0.08 * r2);
    let crtUv = clamp(curvedN * 0.5 + vec2f(0.5, 0.5), vec2f(0.0), vec2f(1.0));
    bg = textureSampleLevel(bgTex, bgSamp, crtUv, 0.0);

    let pxStep = vec2f(2.6 / max(res.x, 1.0), 2.6 / max(res.y, 1.0));
    let b1 = textureSampleLevel(bgTex, textSamp, clamp(crtUv + pxStep, vec2f(0.0), vec2f(1.0)), 0.0);
    let b2 = textureSampleLevel(bgTex, textSamp, clamp(crtUv - pxStep, vec2f(0.0), vec2f(1.0)), 0.0);
    let b3 = textureSampleLevel(bgTex, textSamp, clamp(crtUv + vec2f(pxStep.x, -pxStep.y), vec2f(0.0), vec2f(1.0)), 0.0);
    let b4 = textureSampleLevel(bgTex, textSamp, clamp(crtUv + vec2f(-pxStep.x, pxStep.y), vec2f(0.0), vec2f(1.0)), 0.0);
    let halo = (b1 + b2 + b3 + b4) * 0.25;
    let bloomPower = mix(0.46, 0.22, isLight) + u.labZoom.x * 0.28;
    let bloomMask = smoothstep(0.32, 0.78, halo.a);
    bg = vec4f(
      clamp(bg.rgb + halo.rgb * bloomMask * bloomPower, vec3f(0.0), vec3f(1.0)),
      clamp(bg.a + halo.a * bloomMask * bloomPower * 0.72, 0.0, 1.0)
    );

    // Curved scanlines & subtle convex edge shading
    let crtScan = 0.945 + 0.055 * sin(crtUv.y * res.y * 1.5707963);
    let edgeVignette = 1.0 - smoothstep(0.55, 1.85, r2) * mix(0.24, 0.10, isLight);
    bg = vec4f(bg.rgb * crtScan * edgeVignette, bg.a);

    // Signal Blackout malus: narrows visibility to a soft spotlight following the player ship
    let blackout = u.labZoom.w;
    if (blackout > 0.005) {
      let shipUv = vec2f(u.cursor.x, u.cursor.y);
      let toShip = vec2f((crtUv.x - shipUv.x) * aspect, crtUv.y - shipUv.y);
      let shipDist = length(toShip);
      let spot = 1.0 - smoothstep(0.16, 0.42, shipDist);
      let dimRgb = mix(1.0, 0.12 + 0.88 * spot, blackout);
      let dimA = mix(1.0, 0.24 + 0.76 * spot, blackout);
      bg = vec4f(bg.rgb * dimRgb, bg.a * dimA);
    }
  } else {
    bg = textureSampleLevel(bgTex, bgSamp, in.uv, 0.0);
  }

  // VHS horizontal tear bands
  let sigNoise = max(0.0, u.signal.z - 0.15) * 1.18;
  let gStrength = max(u.glitch.x, sigNoise * 0.48);
  let band1 = smoothstep(0.065 + sigNoise * 0.06, 0.0, abs(in.uv.y - u.glitch.y));
  let band2 = smoothstep(0.04 + sigNoise * 0.05, 0.0, abs(in.uv.y - u.glitch.z));
  let bandMask = max(band1, band2) * gStrength;

  var tearX = 0.0;
  if (bandMask > 0.01) {
    let scanRow = floor(ditherPix.y / 2.0);
    let rowRand = hash21(vec2f(scanRow, floor(time * 24.0) + u.glitch.w));
    tearX += (rowRand - 0.5) * 0.18 * bandMask;
  }
  if (sigNoise > 0.08) {
    let jitterRow = floor(ditherPix.y / 2.0);
    let jRand = hash21(vec2f(jitterRow, floor(time * 20.0) + 11.7));
    if (jRand > 0.86 - sigNoise * 0.22) {
      tearX += (jRand - 0.5) * 0.045 * sigNoise;
    }
  }

  let centered = vec2f(rawCentered.x + tearX, rawCentered.y);
  let cursorCentered = vec2f((u.cursor.x - 0.5) * aspect, u.cursor.y - 0.5);
  let toCursor = centered - cursorCentered;
  let cursorDist = length(toCursor);
  let wakeFalloff = exp(-cursorDist * cursorDist * 16.0) * u.cursor.z;

  // CRT Magnet + Degauss beam deflection (skipped at idle)
  let magPos = vec2f((u.magnet.x - 0.5) * aspect, u.magnet.y - 0.5);
  let magStrength = u.magnet.z;
  let degPhase = u.magnet.w;
  let toMag = centered - magPos;
  let magDist = length(toMag);
  let magDir = toMag / max(magDist, 0.001);

  var magField = 0.0;
  var magWarp = vec2f(0.0, 0.0);
  var magRing = 0.0;
  if (magStrength > 0.001) {
    let ms = clamp(magStrength, 0.0, 1.0);
    let magScale = max(0.001, 1.32 * pow(ms, 0.72));
    let scaledDist = magDist / magScale;
    magField = exp(-scaledDist * scaledDist * 11.5) * ms;
    let poleSmooth = smoothstep(0.0, 0.055 * magScale, magDist);
    let magTang = vec2f(-magDir.y, magDir.x);
    magWarp = (-magDir * mix(0.05, 0.14, ms) + magTang * mix(0.025, 0.075, ms)) * magField * poleSmooth;
    let overload = smoothstep(0.86, 1.0, ms);
    let ringRadius =
      0.135 * ms +
      0.01 * magScale * sin(time * 7.0) +
      0.011 * overload * sin(time * 42.0);
    let ringDelta = magDist - ringRadius;
    magRing = exp(-ringDelta * ringDelta * (520.0 / (magScale * magScale))) * ms;
    if (overload > 0.005) {
      let humPulse = sin(time * 48.0) * 0.65 + sin(time * 79.0 + magDist * 24.0) * 0.35;
      let buzzTick = floor(time * 28.0);
      let scanRow = floor(ditherPix.y / 2.0);
      let syncJitter =
        (hash21(vec2f(scanRow, buzzTick)) - 0.5) * 0.014 * overload * (magField + magRing);
      let coilTremor =
        (magDir * (0.011 * humPulse) + magTang * (0.006 * cos(time * 54.0))) *
        overload *
        (magField + magRing * 0.8);
      magWarp += coilTremor + vec2f(syncJitter, 0.0);
    }
  }

  var degRing = 0.0;
  var degWarp = vec2f(0.0, 0.0);
  if (degPhase > 0.001) {
    let degPower = clamp(u.degauss.x, 0.15, 1.0);
    let degDecay = (1.0 - degPhase) * (1.0 - degPhase) * mix(0.32, 1.35, degPower);
    let degRadius = degPhase * mix(0.45, 1.45, degPower);
    let degSharpness = mix(85.0, 32.0, degPower);
    let dRing = magDist - degRadius;
    degRing = exp(-dRing * dRing * degSharpness) * degDecay;
    let wobble = sin(degPhase * mix(22.0, 34.0, degPower) - magDist * 14.0) * degDecay;
    degWarp =
      magDir * (degRing * mix(0.035, 0.095, degPower) + wobble * mix(0.008, 0.028, degPower)) +
      vec2f(wobble * mix(0.01, 0.032, degPower), 0.0);
  }

  let foldAmt = u.velFold.z;
  var foldWarp = vec2f(0.0, 0.0);
  var foldChroma = 0.0;
  if (foldAmt > 0.005) {
    let foldAxis = normalize(u.velFold.xy);
    let lensRadius = mix(0.11, 0.36, foldAmt);
    let uDist = cursorDist / lensRadius;
    let lensProfile = exp(-uDist * uDist * 1.45) * (0.35 + 0.65 * foldAmt);
    foldWarp =
      -toCursor * (0.56 * lensProfile) -
      foldAxis * (0.036 * lensProfile * foldAmt);
    foldChroma = clamp(lensProfile * 0.85, 0.0, 1.0);
  }

  let crtWarp = magWarp + degWarp + foldWarp;
  let purityAmt = clamp(magField * 0.85 + magRing * 0.95 + degRing * 0.9, 0.0, 1.0);
  let celGlitch = u.fgColor.w;
  let audioBass = u.signal.w;

  // Warped center-stage text layer (bio, status, ambient quotes, poster dossier) with VHS boil, glitch slices & CRT magnet warp
  let boilTick = floor(time * 8.33);
  let boilAngle = hash21(vec2f(floor(in.uv.y * 38.0), boilTick)) * 6.2831853;
  let boilMag = select(0.0, 0.5, time > 0.001);
  let boilUv =
    vec2f(cos(boilAngle), sin(boilAngle)) * (boilMag / max(res, vec2f(1.0, 1.0)));

  // Periodic ~220ms VHS text glitch bursts + reactive to global VHS bursts, artifact glitch, and bass hits
  let textGlitchBucket = floor(time * 0.22);
  let textGlitchPhase = fract(time * 0.22);
  let textGlitchChance = hash21(vec2f(textGlitchBucket, 73.1));
  let textGlitchPulse = select(
    0.0,
    smoothstep(0.0, 0.012, textGlitchPhase) *
      (1.0 - smoothstep(0.032, 0.052, textGlitchPhase)),
    textGlitchChance > 0.32 && time > 1.0
  );
  let textGlitch = clamp(
    max(
      textGlitchPulse * 0.92,
      max(u.glitch.x * 0.85, max(celGlitch * 0.65, audioBass * 0.45))
    ),
    0.0,
    1.0
  );

  var textSliceX = 0.0;
  if (textGlitch > 0.05) {
    let tStrip = floor(ditherPix.y / 2.5);
    let tTick = floor(time * 24.0) + u.glitch.w;
    let tHit = hash21(vec2f(tStrip, tTick));
    if (tHit > 0.56 - textGlitch * 0.18) {
      let tOffset = hash21(vec2f(tStrip + 41.7, tTick)) - 0.5;
      textSliceX = tOffset * 0.032 * textGlitch;
    }
  }

  let isPoster = u.degauss.z < 0.5;
  var posterWarp = vec2f(0.0, 0.0);
  var posterChroma = 0.0;
  var tiltDir = vec2f(1.0 / aspect, 0.0);
  var tiltChroma = 0.0;
  if (isPoster && time > 0.001) {
    // Subtle CRT scanline breath + pointer-proximity liquid refraction on giant poster typography
    let posterLens = exp(-cursorDist * cursorDist * 10.5) * (0.28 + wakeFalloff * 0.72);
    let posterWave = sin(in.uv.y * 28.0 - time * 2.6 + cursorCentered.x * 4.0) * 0.0016;
    let enterDecay = exp(-time * 5.2);
    let enterTear = sin(in.uv.y * 42.0 + time * 30.0) * 0.028 * enterDecay;
    posterWarp =
      -toCursor * (0.085 * posterLens) +
      vec2f((posterWave + enterTear) / aspect, 0.0);
    posterChroma = clamp(posterLens * 0.72 + enterDecay * 0.9, 0.0, 1.0);

    // Mobile gyroscope 3D CRT perspective parallax, keystone foreshortening & off-axis phosphor chroma split
    let tiltAmt = u.velFold.w;
    if (tiltAmt > 0.01) {
      let tiltVec = vec2f(u.cursor.x - 0.5, u.cursor.y - 0.5) * 2.0;
      let tiltMag = clamp(length(tiltVec), 0.0, 1.0);
      let rel = in.uv - vec2f(0.5, 0.5);
      let persp = 1.0 + dot(rel, tiltVec) * 0.16 * tiltAmt;
      let tiltUvDelta = rel * (persp - 1.0) - tiltVec * 0.032 * tiltAmt;
      posterWarp += tiltUvDelta;
      tiltChroma = tiltMag * 0.78 * tiltAmt;
      if (tiltMag > 0.04) {
        let tn = tiltVec / tiltMag;
        tiltDir = vec2f(tn.x / aspect, tn.y);
      }
      posterChroma = max(posterChroma, tiltChroma);
    }
  }
  let textUv =
    in.uv +
    vec2f((crtWarp.x + tearX) / aspect + textSliceX, crtWarp.y) +
    posterWarp +
    boilUv;
  let inTextBounds =
    textUv.x >= 0.0 && textUv.x <= 1.0 && textUv.y >= 0.0 && textUv.y <= 1.0;

  var textA = 0.0;
  var textRgb = u.fgColor.rgb;
  if (inTextBounds) {
    let tSample = textureSampleLevel(textTex, textSamp, textUv, 0.0);
    let tMid = tSample.a;
    let inkCol = vec3f(1.0 - isLight);
    let fgMix = select(
      1.0,
      clamp(tSample.r / max(tSample.g, 0.001), 0.0, 1.0),
      tSample.g > 0.001
    );
    let baseTextCol = mix(inkCol, u.fgColor.rgb, fgMix);
    textRgb = baseTextCol;
    textA = tMid;

    let textChroma = clamp(
      max(
        max(textGlitch * 0.92, max(foldChroma * 0.85, posterChroma)),
        magField * 0.95 + magRing * 0.75 + degRing * 0.95 + bandMask * 0.55
      ),
      0.0,
      1.0
    );
    if (textChroma > 0.03) {
      let baseSplitDir = select(
        vec2f(1.0 / aspect, 0.0),
        tiltDir,
        tiltChroma > max(bandMask, textGlitch)
      );
      let splitDir = select(
        baseSplitDir,
        vec2f(magDir.x / aspect, magDir.y),
        magField + degRing > max(max(bandMask, textGlitch), tiltChroma)
      );
      let chromaScale = select(
        0.0055,
        mix(0.0075, 0.0155, clamp(textGlitch, 0.0, 1.0)),
        isPoster
      );
      let chromaStep = splitDir * (chromaScale * textChroma);
      let uvC = textUv + chromaStep;
      let uvM = textUv - chromaStep;
      let tC = select(
        0.0,
        textureSampleLevel(textTex, textSamp, uvC, 0.0).a,
        uvC.x >= 0.0 && uvC.x <= 1.0 && uvC.y >= 0.0 && uvC.y <= 1.0
      );
      let tM = select(
        0.0,
        textureSampleLevel(textTex, textSamp, uvM, 0.0).a,
        uvM.x >= 0.0 && uvM.x <= 1.0 && uvM.y >= 0.0 && uvM.y <= 1.0
      );

      let cyanCol = select(
        mix(vec3f(0.22, 0.9, 0.98), vec3f(0.08, 0.52, 0.78), isLight),
        mix(vec3f(0.18, 0.72, 1.0), vec3f(0.06, 0.44, 0.88), isLight),
        isPoster && textGlitch > 0.08
      );
      let magCol = select(
        mix(vec3f(0.98, 0.3, 0.56), vec3f(0.84, 0.16, 0.42), isLight),
        mix(vec3f(1.0, 0.22, 0.24), vec3f(0.86, 0.14, 0.18), isLight),
        isPoster && textGlitch > 0.08
      );

      let fringeC = max(0.0, tC - tMid);
      let fringeM = max(0.0, tM - tMid);
      let fringeGain = select(0.9, 1.15, isPoster && textGlitch > 0.08);
      let totalT = clamp(tMid + (fringeC + fringeM) * 0.92, 0.0, 1.0);
      if (totalT > 0.005) {
        let weightedCol =
          baseTextCol * tMid +
          cyanCol * fringeC * fringeGain +
          magCol * fringeM * fringeGain;
        textRgb = weightedCol / max(tMid + (fringeC + fringeM) * fringeGain, 0.001);
        textA = totalT;
      }

      // Subtle red/blue horizontal slice tinting on torn poster strips during VHS glitch
      if (isPoster && textGlitch > 0.12 && abs(textSliceX) > 0.0015 && textA > 0.05) {
        let sliceCol = select(magCol, cyanCol, textSliceX > 0.0);
        textRgb = mix(textRgb, sliceCol, clamp(textGlitch * 0.48, 0.0, 0.52));
      }
    }

    if (purityAmt > 0.05 && textA > 0.01) {
      let textPurityPhase =
        atan2(toMag.y, toMag.x) * 0.15915494 + magDist * 2.4 - time * 0.25;
      let textPurityRgb = prismRgb(textPurityPhase, isLight);
      textRgb = mix(textRgb, textPurityRgb, purityAmt * mix(0.65, 0.55, isLight));
    }
  }

  // Optical CRT 3-row staggered card grid on /lab (with video preview atlas & click-to-zoom)
  let labActive = u.labState.x;
  if (labActive > 0.005) {
    let scrollPos = u.labState.y;
    let scrollVel = clamp(u.labState.z, -3.0, 3.0);
    let enterProg = u.labState.w;
    let exitProg = clamp(u.labZoom.x, 0.0, 1.0);
    let exitEase = exitProg * exitProg * exitProg;
    // Fully clears cards by exitProg = 0.82, leaving a clean empty beat before the new route cuts in
    let exitClear = 1.0 - smoothstep(0.12, 0.82, exitProg);
    let exitDither = step(bayer4(ditherPix), exitClear);
    let exitFade = exitClear * select(1.0, exitDither, exitProg > 0.05);

    let isMobile = select(0.0, 1.0, res.x < 640.0);
    let crtScale = mix(1.0, 0.32, isMobile);

    // CRT tube barrel bend (bends top row up & bottom row down) + thick glass bezel pinch on left/right edges (softened on mobile)
    let n = (in.uv - vec2f(0.5, 0.5)) * 2.0;
    let r2 = dot(n, n);
    let edgeX = smoothstep(0.42, 1.0, abs(n.x));
    let bezelPinch = edgeX * edgeX;
    let crtX = n.x * (1.0 + (0.16 * r2 + bezelPinch * 0.42) * crtScale);
    let crtY = n.y * (1.0 + (0.36 * n.x * n.x + 0.16 * n.y * n.y + bezelPinch * 0.24) * crtScale);

    // VHS channel-switch horizontal slice tear during exit
    var exitTear = 0.0;
    if (exitProg > 0.01) {
      let eStrip = floor(ditherPix.y / 3.0);
      let eTick = floor(time * 32.0);
      let eRand = hash21(vec2f(eStrip, eTick));
      if (eRand > 0.38) {
        exitTear = (hash21(vec2f(eStrip + 19.3, eTick)) - 0.5) * 0.22 * exitProg;
      }
    }

    var lp =
      vec2f(crtX * 0.5 * aspect + tearX + exitTear + crtWarp.x, crtY * 0.5 + crtWarp.y) +
      vec2f(boilUv.x * aspect, boilUv.y);
    // Subtle proximity liquid refraction (matches About)
    let labProx = exp(-cursorDist * cursorDist * 11.0) * (0.22 + wakeFalloff * 0.78) * u.cursor.z;
    if (labProx > 0.002) {
      lp += -toCursor * (0.075 * labProx);
    }
    lp.x += lp.y * scrollVel * 0.03;

    // Map cursor into the same CRT space for per-card hover lift
    let cn = (vec2f(u.cursor.x, u.cursor.y) - vec2f(0.5, 0.5)) * 2.0;
    let cr2 = dot(cn, cn);
    let cEdgeX = smoothstep(0.42, 1.0, abs(cn.x));
    let cPinch = cEdgeX * cEdgeX;
    let curP = vec2f(
      cn.x * (1.0 + (0.16 * cr2 + cPinch * 0.42) * crtScale) * 0.5 * aspect,
      cn.y * (1.0 + (0.36 * cn.x * cn.x + 0.16 * cn.y * cn.y + cPinch * 0.24) * crtScale) * 0.5
    );

    let cardW = mix(0.30, 0.23, isMobile);
    let cardH = mix(0.17, 0.14, isMobile);
    let strideX = mix(0.324, 0.252, isMobile);
    let rowSpacing = mix(0.194, 0.168, isMobile);
    let cornerR = 0.006;
    let halfSize = vec2f(cardW * 0.5, cardH * 0.5);

    if (abs(lp.y) <= rowSpacing + halfSize.y + 0.07) {
      let shadowOffset = vec2f(0.006, 0.011);
      let aa = 1.6 / max(res.y, 1.0);
      let shadowStrength = mix(0.24, 0.09, isLight);
      let bezelFadeStart = mix(0.68, 0.88, isMobile);
      let bezelFade = (1.0 - smoothstep(bezelFadeStart, 1.0, abs(n.x))) * labActive * exitFade;

      var cardMask = 0.0;
      var shadowAlpha = 0.0;
      var hitDist = 1.0;
      var hitHover = 0.0;
      var hitLocal = vec2f(0.0, 0.0);
      var hitMediaIdx = -1;
      var hitSlot = 0.0;
      var hitRow = 0.0;

      for (var r = -1; r <= 1; r++) {
        if (isMobile > 0.5 && r == 1) {
          continue;
        }
        let fr = f32(r);
        let rowY = select(fr * rowSpacing, (fr + 0.5) * rowSpacing, isMobile > 0.5);
        let localY = lp.y - rowY;
        if (abs(localY) > halfSize.y + 0.06) {
          continue;
        }

        let isMiddle = abs(fr) < 0.5;
        let dir = select(1.0, -1.0, isMiddle);
        let stagger = select(0.0, 0.5, isMiddle);
        let rowSpeed = select(1.0, mix(1.15, 1.08, isMobile), isMiddle);

        // Staggered opposing entrance (#3): rows glide in across a longer opposing scroll with smooth deceleration
        let rowDelay = f32(r + 1) * 0.12;
        let rowT = clamp((enterProg - rowDelay) / 0.76, 0.0, 1.0);
        let ease = 1.0 - pow(1.0 - rowT, 4.0);
        let enterOffset = (1.0 - ease) * dir * 2.15 - exitEase * dir * 1.65;
        let rowAlpha = smoothstep(0.0, 0.22, rowT);

        let worldX = lp.x - dir * scrollPos * rowSpeed * strideX + stagger * strideX + enterOffset;
        let slotIdx = floor(worldX / strideX + 0.5);
        let localX = worldX - slotIdx * strideX;

        // Per-card hover check in the same row/slot space
        let curWorldX = curP.x - dir * scrollPos * rowSpeed * strideX + stagger * strideX + enterOffset;
        let curSlotIdx = floor(curWorldX / strideX + 0.5);
        let curLocalX = curWorldX - curSlotIdx * strideX;
        let curLocalY = curP.y - rowY;
        let isHovered = select(
          0.0,
          1.0,
          abs(slotIdx - curSlotIdx) < 0.5 &&
            abs(curLocalX) < halfSize.x &&
            abs(curLocalY) < halfSize.y &&
            u.cursor.z > 0.01 &&
            exitProg < 0.01
        );

        let hoverLift = isHovered * smoothstep(0.0, 0.4, u.cursor.z);
        let scaledLocal = vec2f(localX, localY) / (1.0 + hoverLift * 0.028);

        let dCard = sdRoundedBox(scaledLocal, halfSize, cornerR);
        let cMask = (1.0 - smoothstep(-aa, aa, dCard)) * rowAlpha;
        if (cMask > cardMask) {
          cardMask = cMask;
          hitDist = dCard;
          hitHover = hoverLift;
          hitLocal = scaledLocal;
          hitSlot = slotIdx;
          hitRow = fr;
          let expCount = i32(u.labZoom.w);
          let cycle = max(3, ((expCount + 1) / 2) * 3);
          let rawId = i32(slotIdx) + (r + 1) * 2;
          let modId = ((rawId % cycle) + cycle) % cycle;
          let isSpacer = (modId % 3) == 2;
          let expIdx = modId - modId / 3;
          hitMediaIdx = select(select(-1, expIdx, expIdx < expCount), -1, isSpacer);
        }

        let dShadow = sdRoundedBox(scaledLocal - shadowOffset, halfSize, cornerR);
        let sAlpha = exp(-max(dShadow, 0.0) * 52.0) * shadowStrength * rowAlpha;
        shadowAlpha = max(shadowAlpha, sAlpha);
      }

      cardMask *= bezelFade;
      shadowAlpha *= bezelFade;

      if (cardMask > 0.002 || shadowAlpha > 0.002) {
        let shadowCol = mix(vec3f(0.0, 0.0, 0.0), u.fgColor.rgb * 0.22, isLight);
        let bgWithShadowA = shadowAlpha + bg.a * (1.0 - shadowAlpha);
        let bgWithShadowRgb = shadowCol * shadowAlpha + bg.rgb * (1.0 - shadowAlpha);

        if (cardMask > 0.002) {
          // Clean theme-matched matte card surface + optional video atlas preview + 1px hairline border
          let scanline = 0.94 + 0.06 * sin(in.uv.y * res.y * 1.5);
          let darkCard = mix(u.bgColor.rgb, u.fgColor.rgb, 0.09 + hitHover * 0.03);
          let lightCard = mix(u.bgColor.rgb, u.fgColor.rgb, 0.085 + hitHover * 0.03);
          let bezelDarken = 1.0 - bezelPinch * crtScale * mix(0.45, 0.16, isLight);
          var cardCol = mix(darkCard, lightCard, isLight);

          if (hitMediaIdx >= 0) {
            let localUv = clamp(
              vec2f(hitLocal.x / cardW + 0.5, hitLocal.y / cardH + 0.5),
              vec2f(0.008, 0.008),
              vec2f(0.992, 0.992)
            );
            let tileCol = f32(hitMediaIdx % 4);
            let tileRow = f32(hitMediaIdx / 4);
            let atlasUv = vec2f((tileCol + localUv.x) / 4.0, (tileRow + localUv.y) / 2.0);
            let media = textureSampleLevel(labAtlasTex, textSamp, atlasUv, 0.0);
            cardCol = mix(cardCol, media.rgb, media.a);
          } else {
            // Seamless rotated 6-spoke asterisk pattern on empty gallery cards
            let cardSeed = hash21(vec2f(hitSlot + 13.7, hitRow * 31.3 + 5.1));
            let patAngle = select(-0.32, 0.32, cardSeed > 0.5);
            let pc = cos(patAngle);
            let ps = sin(patAngle);
            let rotP = vec2f(
              pc * hitLocal.x - ps * hitLocal.y,
              ps * hitLocal.x + pc * hitLocal.y
            );
            let cell = cardH * 0.34;
            let drift = vec2f(time * 0.012, 0.0);
            let q = (fract((rotP + drift) / cell) - vec2f(0.5, 0.5)) * cell;
            let halfLen = cell * 0.37;
            let halfThick = cell * 0.115;
            let astR = cell * 0.032;
            let c60 = 0.5;
            let s60 = 0.8660254;
            let q1 = vec2f(c60 * q.x - s60 * q.y, s60 * q.x + c60 * q.y);
            let q2 = vec2f(c60 * q.x + s60 * q.y, -s60 * q.x + c60 * q.y);
            let dAst = min(
              sdRoundedBox(q, vec2f(halfThick, halfLen), astR),
              min(
                sdRoundedBox(q1, vec2f(halfThick, halfLen), astR),
                sdRoundedBox(q2, vec2f(halfThick, halfLen), astR)
              )
            );
            let astAa = 1.4 / max(res.y, 1.0);
            let astMask = 1.0 - smoothstep(-astAa, astAa, dAst);
            let astInk = mix(u.fgColor.rgb, u.accentColor.rgb, 0.55 * u.accentColor.w);
            cardCol = mix(
              cardCol,
              astInk,
              astMask * (mix(0.26, 0.22, isLight) + hitHover * 0.1)
            );
          }

          cardCol = cardCol * scanline * bezelDarken;
          let borderPx = 1.15 / max(res.y, 1.0);
          let borderMask = smoothstep(-borderPx - aa, -borderPx + aa, hitDist);
          cardCol = mix(
            cardCol,
            u.fgColor.rgb * bezelDarken,
            borderMask * (mix(0.18, 0.16, isLight) + hitHover * 0.16)
          );

          // Subtle phosphor purity shimmer on magnet/degauss
          if (purityAmt > 0.04) {
            let purityPhase = atan2(toMag.y, toMag.x) * 0.15915494 + magDist * 2.4 - time * 0.25;
            let purityRgb = prismRgb(purityPhase, isLight);
            cardCol = mix(cardCol, purityRgb, purityAmt * mix(0.24, 0.18, isLight));
          }

          let outA = cardMask + bgWithShadowA * (1.0 - cardMask);
          let outPremul = cardCol * cardMask + bgWithShadowRgb * (1.0 - cardMask);
          bg = vec4f(outPremul, outA);
        } else {
          bg = vec4f(bgWithShadowRgb, bgWithShadowA);
        }
      }
    }
  }

  if (textA > 0.004) {
    let outAlpha = textA + bg.a * (1.0 - textA);
    let outPremul = textRgb * textA + bg.rgb * (1.0 - textA);
    return vec4f(outPremul, outAlpha);
  }

  return bg;
}
`

function readCssRgb(cssVar: string): [number, number, number] {
  const probe = document.createElement('span')
  probe.style.color = `var(${cssVar})`
  probe.style.display = 'none'
  document.body.appendChild(probe)
  const computed = getComputedStyle(probe).color
  probe.remove()

  const canvas = document.createElement('canvas')
  canvas.width = 1
  canvas.height = 1
  const ctx = canvas.getContext('2d')
  if (!ctx) return [0.95, 0.95, 0.95]
  ctx.fillStyle = computed
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return [r / 255, g / 255, b / 255]
}

function rgbDiffers(a: [number, number, number], b: [number, number, number]) {
  return (
    Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 0.04
  )
}

export function GpuBackdrop({
  showArtifact = true,
  showLabGrid = false,
  routeKey = '',
  onLabOpen,
}: {
  showArtifact?: boolean
  showLabGrid?: boolean
  routeKey?: string
  onLabOpen?: (slug: string) => void
} = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const labLinkRef = useRef<HTMLAnchorElement>(null)
  const showArtifactRef = useRef(showArtifact)
  const showLabGridRef = useRef(showLabGrid)
  const onLabOpenRef = useRef(onLabOpen)
  onLabOpenRef.current = onLabOpen

  useEffect(() => {
    showArtifactRef.current = showArtifact
    showLabGridRef.current = showLabGrid
    const raf = window.requestAnimationFrame(() => {
      window.dispatchEvent(new CustomEvent('vhs:route-change'))
    })
    return () => window.cancelAnimationFrame(raf)
  }, [showArtifact, showLabGrid, routeKey])

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) return
    const canvas = canvasRef.current
    if (!canvas) return

    let disposed = false
    let rafId = 0
    let cleanup: (() => void) | undefined

    const setup = async () => {
      try {
        const root = await tgpu.init()
        if (disposed) {
          root.destroy()
          return
        }

        const device = root.device
        const context = canvas.getContext('webgpu')
        if (!context) {
          root.destroy()
          return
        }

        const format = navigator.gpu.getPreferredCanvasFormat()
        context.configure({
          device,
          format,
          alphaMode: 'premultiplied',
        })

        const uniformBuffer = root
          .createBuffer(BackdropUniforms)
          .$usage('uniform')

        const shaderModule = device.createShaderModule({ code: SHADER_WGSL })
        const bgPipeline = device.createRenderPipeline({
          layout: 'auto',
          vertex: { module: shaderModule, entryPoint: 'vsMain' },
          fragment: {
            module: shaderModule,
            entryPoint: 'fsBg',
            targets: [{ format: 'rgba8unorm' }],
          },
          primitive: { topology: 'triangle-list' },
        })
        const compPipeline = device.createRenderPipeline({
          layout: 'auto',
          vertex: { module: shaderModule, entryPoint: 'vsMain' },
          fragment: {
            module: shaderModule,
            entryPoint: 'fsComposite',
            targets: [{ format }],
          },
          primitive: { topology: 'triangle-list' },
        })

        let bgBindGroup: GPUBindGroup | null = null

        const textCanvas = document.createElement('canvas')
        const gameCanvas = document.createElement('canvas')
        const bgSampler = device.createSampler({
          magFilter: 'nearest',
          minFilter: 'nearest',
          addressModeU: 'clamp-to-edge',
          addressModeV: 'clamp-to-edge',
        })
        const textSampler = device.createSampler({
          magFilter: 'linear',
          minFilter: 'linear',
          addressModeU: 'clamp-to-edge',
          addressModeV: 'clamp-to-edge',
        })
        let bgTexture: GPUTexture | null = null
        let bgView: GPUTextureView | null = null
        let gameTexture: GPUTexture | null = null
        let textTexture: GPUTexture | null = null
        let compBindGroup: GPUBindGroup | null = null
        let textDirty = true
        let dpr = Math.min(window.devicePixelRatio || 1, 1.5)

        // 4x2 WebGPU texture atlas (640x360 per tile) for /lab card video & poster previews
        const LAB_TILE_W = 640
        const LAB_TILE_H = 360
        const labAtlasTexture = device.createTexture({
          size: [LAB_TILE_W * 4, LAB_TILE_H * 2, 1],
          format: 'rgba8unorm',
          usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT,
        })
        const labAtlasView = labAtlasTexture.createView()

        interface LabMediaSlot {
          index: number
          slug: string
          video: HTMLVideoElement
          ready: boolean
        }
        let labMediaInit = false
        let labMediaSlots: Array<LabMediaSlot> = []
        let lastLabVideoUpload = 0

        const uploadLabPoster = (url: string, idx: number) => {
          const tileX = (idx % 4) * LAB_TILE_W
          const tileY = Math.floor(idx / 4) * LAB_TILE_H
          void fetch(url)
            .then((res) => (res.ok ? res.blob() : null))
            .then((blob) => (blob ? createImageBitmap(blob) : null))
            .then((bmp) => {
              if (!bmp || disposed) {
                bmp?.close()
                return
              }
              const w = Math.min(LAB_TILE_W, bmp.width)
              const h = Math.min(LAB_TILE_H, bmp.height)
              device.queue.copyExternalImageToTexture(
                { source: bmp },
                { texture: labAtlasTexture, origin: [tileX, tileY, 0] },
                [w, h],
              )
              bmp.close()
            })
            .catch(() => {})
        }

        const initLabMedia = () => {
          if (labMediaInit || disposed) return
          labMediaInit = true
          labMediaSlots = LAB_EXPERIMENTS.slice(0, 8).map((exp, idx) => {
            uploadLabPoster(exp.posterUrl, idx)

            const video = document.createElement('video')
            video.crossOrigin = 'anonymous'
            video.src = exp.videoUrl
            video.muted = true
            video.loop = true
            video.playsInline = true
            video.preload = 'auto'
            const slot: LabMediaSlot = {
              index: idx,
              slug: exp.slug,
              video,
              ready: false,
            }
            video.addEventListener('canplay', () => {
              slot.ready = true
              if (showLabGridRef.current && !paused) {
                void video.play().catch(() => {})
              }
            })
            return slot
          })
        }

        const onLabMediaUpdated = (e: Event) => {
          const detail = (e as CustomEvent<{ slug?: string } | null>).detail
          const slug = detail?.slug
          if (!slug || !labMediaInit) return
          const slot = labMediaSlots.find((s) => s.slug === slug)
          const exp = LAB_EXPERIMENTS.find((item) => item.slug === slug)
          if (!slot || !exp) return
          const bust = `?t=${Date.now()}`
          uploadLabPoster(`${exp.posterUrl}${bust}`, slot.index)
          slot.ready = false
          slot.video.src = `${exp.videoUrl}${bust}`
          slot.video.load()
        }

        const syncLabVideoPlayback = () => {
          if (!labMediaInit) {
            if (showLabGridRef.current) initLabMedia()
            else return
          }
          const shouldPlay =
            showLabGridRef.current &&
            !paused &&
            !reducedMotion.matches &&
            !document.hidden
          for (const slot of labMediaSlots) {
            if (shouldPlay) {
              if (slot.video.paused) {
                void slot.video.play().catch(() => {})
              }
            } else if (!slot.video.paused) {
              slot.video.pause()
            }
          }
        }

        const ensureRenderTargets = (
          texW: number,
          texH: number,
          bgW: number,
          bgH: number,
        ) => {
          const textMatches =
            textTexture &&
            textTexture.width === texW &&
            textTexture.height === texH
          const bgMatches =
            bgTexture && bgTexture.width === bgW && bgTexture.height === bgH
          if (textMatches && bgMatches && compBindGroup && bgBindGroup) {
            return
          }
          if (!bgMatches) {
            bgTexture?.destroy()
            bgTexture = device.createTexture({
              size: [bgW, bgH, 1],
              format: 'rgba8unorm',
              usage:
                GPUTextureUsage.TEXTURE_BINDING |
                GPUTextureUsage.RENDER_ATTACHMENT,
            })
            bgView = bgTexture.createView()

            gameTexture?.destroy()
            gameTexture = device.createTexture({
              size: [bgW, bgH, 1],
              format: 'rgba8unorm',
              usage:
                GPUTextureUsage.TEXTURE_BINDING |
                GPUTextureUsage.COPY_DST |
                GPUTextureUsage.RENDER_ATTACHMENT,
            })
            bgBindGroup = device.createBindGroup({
              layout: bgPipeline.getBindGroupLayout(0),
              entries: [
                {
                  binding: 0,
                  resource: { buffer: root.unwrap(uniformBuffer) },
                },
                { binding: 6, resource: gameTexture.createView() },
                { binding: 7, resource: textSampler },
              ],
            })
          }
          if (!textMatches) {
            textTexture?.destroy()
            textTexture = device.createTexture({
              size: [texW, texH, 1],
              format: 'rgba8unorm',
              usage:
                GPUTextureUsage.TEXTURE_BINDING |
                GPUTextureUsage.COPY_DST |
                GPUTextureUsage.RENDER_ATTACHMENT,
            })
            textDirty = true
          }
          compBindGroup = device.createBindGroup({
            layout: compPipeline.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: root.unwrap(uniformBuffer) } },
              { binding: 1, resource: bgView! },
              { binding: 2, resource: bgSampler },
              { binding: 3, resource: textTexture!.createView() },
              { binding: 4, resource: textSampler },
              { binding: 5, resource: labAtlasView },
            ],
          })
        }

        let fg = readCssRgb('--foreground')
        let bgCol = readCssRgb('--background')
        let accent = readCssRgb('--accent')
        let hasAccent = rgbDiffers(fg, accent) ? 1 : 0
        let paused = document.documentElement.dataset.vhs === 'paused'
        let speed = Number(document.documentElement.dataset.vhsSpeed) || 1
        let signal = readVhsSignal()
        const darkMedia = window.matchMedia('(prefers-color-scheme: dark)')
        const reducedMotion = window.matchMedia(
          '(prefers-reduced-motion: reduce)',
        )

        const readIsLight = () => {
          const explicit = document.documentElement.dataset.theme
          if (explicit === 'light') return 1
          if (explicit === 'dark') return 0
          return darkMedia.matches ? 0 : 1
        }

        let isLight = readIsLight()
        let isPrism =
          document.documentElement.dataset.palette === 'prism' ? 1 : 0

        let width = window.innerWidth
        let height = window.innerHeight

        let cursorX = 0.5
        let cursorY = 0.5
        let targetCursorX = 0.5
        let targetCursorY = 0.5
        let velX = 0
        let velY = 0
        let foldDirX = 1
        let foldDirY = 0
        let foldEnergy = 0
        let tiltEnergy = 0
        let tiltTarget = 0
        let wakeStrength = 0
        let idleTime = 0
        let nextGlanceAt = 5

        let glitchStrength = 0
        let glitchBand1 = 0.35
        let glitchBand2 = 0.7
        let glitchSeed = 0
        let glitchTimer = 0

        let celGlitchStrength = 0
        let celGlitchSeed = 0
        let celGlitchTimer = 0
        let audioBass = 0
        let lastAudioGlitchAt = 0
        let themeWave = 0
        let artifactType = desktopStore.state.artifactIndex
        let rasterMode = desktopStore.state.rasterIndex
        let cloudScroll = 0
        let cloudVel = 0.35
        let gameShakeEnergy = 0
        let gameShakeX = 0
        let gameShakeY = 0
        let gameFlash = 0
        let gameBlackout = 0

        // CRT Magnet + Degauss state
        let magnetActive = false
        let magnetPointerId: number | null = null
        let magnetDownX = 0
        let magnetDownY = 0
        let magnetDownTime = 0
        let magnetMoved = false
        let suppressNextClick = false
        let magnetX = 0.5
        let magnetY = 0.5
        let magnetTargetX = 0.5
        let magnetTargetY = 0.5
        let magnetStrength = 0
        let magnetHudActive = false
        let degaussPhase = 0
        let degaussPower = 0

        // Lab optical glass 3-row scroll, drag inertia & staggered entrance state
        let labActive = showLabGridRef.current ? 1 : 0
        let labEnter = showLabGridRef.current
          ? reducedMotion.matches
            ? 1
            : 0
          : 0
        let labScrollPos = 0
        let labScrollTarget = 0
        let labScrollVel = 0
        let labDragging = false
        let labDragStartX = 0
        let labDragStartTarget = 0
        let labDragLastX = 0
        let labDragLastTime = 0
        let labDragThrowVel = 0
        let labLastClickStep = 0
        let labExitProgress = 0

        const readZoom = () => {
          if (width < 640) return 0.4
          const z = Number(document.documentElement.dataset.vhsZoom)
          return Number.isFinite(z) && z > 0 ? z : 1
        }
        let targetZoom = readZoom()
        let introZooming = !reducedMotion.matches && !paused
        let zoom = introZooming ? Math.min(0.4, targetZoom * 0.6) : targetZoom

        let simTime = 0
        let lastNow = performance.now()
        let lastDraw = 0
        let lastGlyphAnimDraw = 0
        let glyphAnimDirty = false

        const drawOnce = () => {
          if (disposed || !compBindGroup || !textTexture || !bgView) return
          const gameActive = desktopStore.state.gameMode !== 'off'
          if (textDirty) {
            textDirty = false
            glyphAnimDirty = false
            if (gameActive) {
              if (
                textCanvas.width !== textTexture.width ||
                textCanvas.height !== textTexture.height
              ) {
                textCanvas.width = textTexture.width
                textCanvas.height = textTexture.height
              }
              textCanvas
                .getContext('2d')
                ?.clearRect(0, 0, textCanvas.width, textCanvas.height)
            } else {
              renderGpuTextCanvas(textCanvas, width, height, dpr, simTime)
            }
            if (
              textCanvas.width === textTexture.width &&
              textCanvas.height === textTexture.height
            ) {
              device.queue.copyExternalImageToTexture(
                { source: textCanvas },
                { texture: textTexture },
                [textTexture.width, textTexture.height],
              )
            }
          } else if (
            !gameActive &&
            glyphAnimDirty &&
            textCanvas.width === textTexture.width &&
            textCanvas.height === textTexture.height
          ) {
            glyphAnimDirty = false
            const rects = updateAnimatedPosterGlyphs(textCanvas, dpr, simTime)
            for (const r of rects) {
              device.queue.copyExternalImageToTexture(
                { source: textCanvas, origin: [r.x, r.y] },
                { texture: textTexture, origin: [r.x, r.y, 0] },
                [r.w, r.h],
              )
            }
          }

          if (gameActive && gameTexture) {
            spaceInvaders.render(
              gameCanvas,
              gameTexture.width,
              gameTexture.height,
              performance.now(),
            )
            device.queue.copyExternalImageToTexture(
              { source: gameCanvas },
              { texture: gameTexture },
              [gameTexture.width, gameTexture.height],
            )
          }

          uniformBuffer.write({
            res: d.vec4f(width, height, simTime, isLight),
            fgColor: d.vec4f(fg[0], fg[1], fg[2], celGlitchStrength),
            cursor: d.vec4f(cursorX, cursorY, wakeStrength, celGlitchSeed),
            glitch: d.vec4f(
              glitchStrength,
              glitchBand1,
              glitchBand2,
              glitchSeed,
            ),
            opts: d.vec4f(isPrism, artifactType, themeWave, zoom),
            signal: d.vec4f(signal.freq, signal.amp, signal.noise, audioBass),
            magnet: d.vec4f(magnetX, magnetY, magnetStrength, degaussPhase),
            degauss: d.vec4f(
              degaussPower,
              rasterMode,
              showArtifactRef.current ? 1 : 0,
              gameActive ? 1 : 0,
            ),
            accentColor: d.vec4f(accent[0], accent[1], accent[2], hasAccent),
            velFold: d.vec4f(foldDirX, foldDirY, foldEnergy, tiltEnergy),
            bgColor: d.vec4f(bgCol[0], bgCol[1], bgCol[2], cloudScroll),
            labState: d.vec4f(labActive, labScrollPos, labScrollVel, labEnter),
            labZoom: gameActive
              ? d.vec4f(gameFlash, gameShakeX, gameShakeY, gameBlackout)
              : d.vec4f(labExitProgress, 0.5, 0.5, LAB_EXPERIMENTS.length),
          })

          // Upload active /lab video previews into atlas tiles (~20fps, GPU-to-GPU)
          if (labActive > 0.01 && labMediaSlots.length > 0) {
            const nowMs = performance.now()
            if (nowMs - lastLabVideoUpload >= 50) {
              lastLabVideoUpload = nowMs
              for (const slot of labMediaSlots) {
                const v = slot.video
                if (
                  v.readyState >= 2 &&
                  v.videoWidth > 0 &&
                  v.videoHeight > 0
                ) {
                  const tileX = (slot.index % 4) * LAB_TILE_W
                  const tileY = Math.floor(slot.index / 4) * LAB_TILE_H
                  const w = Math.min(LAB_TILE_W, v.videoWidth)
                  const h = Math.min(LAB_TILE_H, v.videoHeight)
                  try {
                    device.queue.copyExternalImageToTexture(
                      { source: v },
                      { texture: labAtlasTexture, origin: [tileX, tileY, 0] },
                      [w, h],
                    )
                  } catch {
                    // Ignore transient frame decode states
                  }
                }
              }
            }
          }

          if (!bgBindGroup) return
          const encoder = device.createCommandEncoder()
          // Pass 1: half-res (0.5x CSS px) procedural smoke + 3D artifact (1/9th fragment cost)
          const bgPass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: bgView,
                clearValue: { r: 0, g: 0, b: 0, a: 0 },
                loadOp: 'clear',
                storeOp: 'store',
              },
            ],
          })
          bgPass.setPipeline(bgPipeline)
          bgPass.setBindGroup(0, bgBindGroup)
          bgPass.draw(3)
          bgPass.end()

          // Pass 2: full DPR lightweight composite of half-res backdrop + crisp warped text
          const compPass = encoder.beginRenderPass({
            colorAttachments: [
              {
                view: context.getCurrentTexture().createView(),
                clearValue: { r: 0, g: 0, b: 0, a: 0 },
                loadOp: 'clear',
                storeOp: 'store',
              },
            ],
          })
          compPass.setPipeline(compPipeline)
          compPass.setBindGroup(0, compBindGroup)
          compPass.draw(3)
          compPass.end()
          device.queue.submit([encoder.finish()])
        }

        const shouldRunLoop = () =>
          !disposed && !paused && !reducedMotion.matches && !document.hidden

        const stopLoop = () => {
          if (rafId) {
            window.cancelAnimationFrame(rafId)
            rafId = 0
          }
        }

        const frame = (now: number) => {
          if (!shouldRunLoop()) {
            rafId = 0
            return
          }
          rafId = window.requestAnimationFrame(frame)

          // Smooth 60fps while lab rows are actively dragged/thrown/exiting/entering or magnet coil is humming at cap; 30fps baseline otherwise
          const isLabExiting =
            showLabGridRef.current &&
            routeTransitionStore.state.phase === 'exiting'
          const gameHighFps = desktopStore.state.gameMode !== 'off'
          const labHighFps =
            gameHighFps ||
            magnetStrength > 0.84 ||
            isLabExiting ||
            (labActive > 0.01 &&
              (labDragging ||
                Math.abs(labScrollTarget - labScrollPos) > 0.03 ||
                Math.abs(labScrollVel) > 0.25 ||
                labEnter < 0.995))
          const minFrameMs = labHighFps ? 15 : FRAME_MS
          if (now - lastDraw < minFrameMs) return
          lastDraw = now

          const dt = Math.min(0.06, Math.max(0.001, (now - lastNow) / 1000))
          lastNow = now

          simTime += dt * speed
          idleTime += dt
          if (idleTime >= nextGlanceAt) {
            // Occasionally glance straight back at the viewer; otherwise dart to a random direction
            if (Math.random() < 0.25) {
              targetCursorX = 0.5
              targetCursorY = 0.5
            } else {
              const angle = Math.random() * Math.PI * 2
              const dist = 0.16 + Math.random() * 0.28
              targetCursorX = Math.max(
                0.12,
                Math.min(0.88, 0.5 + Math.cos(angle) * dist),
              )
              targetCursorY = Math.max(
                0.14,
                Math.min(0.86, 0.5 + Math.sin(angle) * dist),
              )
            }
            nextGlanceAt =
              idleTime + (1.4 + Math.random() * 2.2) / Math.max(0.5, speed)
          }
          const mode = desktopStore.state.gameMode
          if (mode !== 'off') {
            const ship = spaceInvaders.getShipState()
            let targetCloudVel = 0.35
            if (mode === 'playing' && ship.alive) {
              const thrustMod = Math.max(-0.25, Math.min(0.45, -ship.vy * 0.5))
              const speedMod = ship.slowActive
                ? 0.34
                : ship.fastActive
                  ? 1.55
                  : 1.0
              targetCloudVel = ship.warping ? 2.5 : (1.0 + thrustMod) * speedMod
              const playW = Math.min(width, height * 1.45)
              const offsetX = (width - playW) * 0.5
              targetCursorX = (offsetX + ship.x * playW) / Math.max(1, width)
              targetCursorY = Math.max(0.05, Math.min(0.95, ship.y))
              idleTime = 0
              if (ship.speed > 0.05) {
                wakeStrength = Math.min(
                  1,
                  Math.max(wakeStrength, ship.speed * 1.15),
                )
              }
            } else if (mode === 'gameover') {
              targetCloudVel = 0.14
            }
            cloudVel += (targetCloudVel - cloudVel) * Math.min(1, dt * 3.5)
            cloudScroll += dt * cloudVel * speed
            if (gameShakeEnergy > 0.001) {
              gameShakeEnergy = Math.max(0, gameShakeEnergy - dt * 3.1)
              const mag = reducedMotion.matches
                ? 0
                : Math.pow(gameShakeEnergy, 1.15) * 0.028
              gameShakeX = (Math.random() * 2 - 1) * mag
              gameShakeY = (Math.random() * 2 - 1) * mag
            } else {
              gameShakeX = 0
              gameShakeY = 0
            }
            const targetBlackout =
              mode === 'playing' && ship.blackoutActive ? 1 : 0
            gameBlackout +=
              (targetBlackout - gameBlackout) * Math.min(1, dt * 6.5)
            if (gameBlackout < 0.004 && targetBlackout === 0) gameBlackout = 0
            if (gameFlash > 0.001) {
              gameFlash = Math.max(0, gameFlash - dt * 5.2)
            }
          } else {
            gameShakeEnergy = 0
            gameShakeX = 0
            gameShakeY = 0
            gameFlash = 0
            gameBlackout = 0
          }
          const prevCursorX = cursorX
          const prevCursorY = cursorY
          cursorX += (targetCursorX - cursorX) * Math.min(1, dt * 8.5)
          cursorY += (targetCursorY - cursorY) * Math.min(1, dt * 8.5)
          const aspect = width / Math.max(1, height)
          const rawVx = ((cursorX - prevCursorX) * aspect) / dt
          const rawVy = (cursorY - prevCursorY) / dt
          velX += (rawVx - velX) * Math.min(1, dt * 11)
          velY += (rawVy - velY) * Math.min(1, dt * 11)
          const speedMag = Math.hypot(velX, velY)
          if (speedMag > 0.12) {
            foldDirX = velX / speedMag
            foldDirY = velY / speedMag
          }
          // Active only on real pointer movement (never during autonomous idle eyeball glances or hold-magnet)
          const normSpeed = Math.min(1, Math.max(0, (speedMag - 0.04) / 1.45))
          const targetFold =
            magnetActive || idleTime > 0.35 ? 0 : Math.pow(normSpeed, 0.72)
          const foldRate = targetFold > foldEnergy ? 11 : 3.2
          foldEnergy += (targetFold - foldEnergy) * Math.min(1, dt * foldRate)
          if (foldEnergy < 0.002) foldEnergy = 0
          tiltEnergy += (tiltTarget - tiltEnergy) * Math.min(1, dt * 4.5)
          if (tiltEnergy < 0.002) tiltEnergy = 0
          if (document.documentElement.dataset.introActive === 'true') {
            if (!reducedMotion.matches && !paused) {
              introZooming = true
              zoom = Math.min(0.4, targetZoom * 0.6)
            }
          } else {
            const zoomRate = introZooming ? 2.2 : 7
            zoom += (targetZoom - zoom) * Math.min(1, dt * zoomRate)
            if (Math.abs(targetZoom - zoom) < 0.002) {
              zoom = targetZoom
              introZooming = false
            }
          }
          wakeStrength = Math.max(0, wakeStrength - dt * 2.1)
          if (glitchStrength > 0) {
            glitchStrength = Math.max(0, glitchStrength - dt * 4.2)
          }
          if (celGlitchStrength > 0) {
            celGlitchStrength = Math.max(0, celGlitchStrength - dt * 3.1)
          }
          const music = vhsAudio.getMusicFeatures()
          if (music.active) {
            const bassRate = music.bass > audioBass ? 18 : 7
            audioBass += (music.bass - audioBass) * Math.min(1, dt * bassRate)
            if (music.spike > 0.14 && now - lastAudioGlitchAt > 95) {
              const hit = Math.min(1, 0.28 + music.spike * 0.85)
              if (hit > celGlitchStrength) {
                celGlitchStrength = hit
                celGlitchSeed = Math.random() * 100
                lastAudioGlitchAt = now
              }
            }
          } else if (audioBass > 0.001) {
            audioBass = Math.max(0, audioBass - dt * 4.5)
          } else {
            audioBass = 0
          }
          if (themeWave > 0) {
            themeWave += dt * 1.45
            if (themeWave >= 1) themeWave = 0
          }
          if (magnetActive) {
            magnetX += (magnetTargetX - magnetX) * Math.min(1, dt * 18)
            magnetY += (magnetTargetY - magnetY) * Math.min(1, dt * 18)
            // Smooth continuous charge from 0 up to cap (1.0) while held
            magnetStrength = Math.min(
              1,
              magnetStrength + dt * (0.58 * (1.12 - magnetStrength)),
            )
          } else if (magnetStrength > 0) {
            magnetStrength = Math.max(0, magnetStrength - dt * 8.5)
          }
          if (degaussPhase > 0) {
            const degSpeed = 2.2 - degaussPower * 0.85
            degaussPhase += dt * degSpeed
            if (degaussPhase >= 1) {
              degaussPhase = 0
              degaussPower = 0
            }
          }
          const isHudActive = magnetStrength > 0.002 || degaussPhase > 0.002
          if (isHudActive || magnetHudActive) {
            magnetHudActive = isHudActive
            publishMagnetCharge({
              charge: magnetStrength,
              degaussPhase,
              degaussPower,
              time: simTime,
            })
          }

          // Lab 3-row staggered entrance, unified routeTransitionStore exit, inertia scroll & detent tick
          const targetLabActive = showLabGridRef.current ? 1 : 0
          labActive += (targetLabActive - labActive) * Math.min(1, dt * 10)
          if (labActive < 0.004 && targetLabActive === 0) labActive = 0
          if (targetLabActive > 0.5) {
            if (reducedMotion.matches) {
              labEnter = 1
            } else if (labEnter < 1) {
              labEnter = Math.min(1, labEnter + dt * 0.62)
            }
          }
          if (isLabExiting) {
            labExitProgress = Math.min(
              1,
              Math.max(
                0,
                (now - routeTransitionStore.state.startedAt) / EXIT_DURATION_MS,
              ),
            )
          } else {
            labExitProgress = 0
          }
          if (labActive > 0.004) {
            if (reducedMotion.matches) {
              labScrollPos = labScrollTarget
              labScrollVel = 0
            } else {
              // Gentle continuous opposing marquee drift (synced to VHS speed, pauses while dragging)
              if (!labDragging) {
                labScrollTarget += dt * 0.12 * speed
              }
              const prevLab = labScrollPos
              const labK = labDragging ? 20 : 6.2
              labScrollPos +=
                (labScrollTarget - labScrollPos) * Math.min(1, dt * labK)
              const rawLabVel = (labScrollPos - prevLab) / dt
              labScrollVel += (rawLabVel - labScrollVel) * Math.min(1, dt * 11)
            }
            const labStep = Math.round(labScrollPos)
            if (labStep !== labLastClickStep) {
              labLastClickStep = labStep
              if (labDragging || Math.abs(labScrollVel) > 0.28) {
                vhsAudio.playClick(920 + (((labStep % 4) + 4) % 4) * 50)
              }
            }
          }
          if (isGpuTransitionRunning()) {
            textDirty = true
          } else if (hasAnimatedGpuText() && now - lastGlyphAnimDraw >= 83) {
            lastGlyphAnimDraw = now
            glyphAnimDirty = true
          }

          drawOnce()
        }

        const syncLoop = (forceRedraw = false) => {
          if (shouldRunLoop()) {
            if (!rafId) {
              lastNow = performance.now()
              lastDraw = 0
              rafId = window.requestAnimationFrame(frame)
            }
          } else {
            stopLoop()
            if (forceRedraw) drawOnce()
          }
        }

        // Split render targets: 0.5x CSS px for dithered smoke/3D artifact (1/9th GPU cost), 1.5x DPR for crisp warped text
        const resize = () => {
          width = window.innerWidth
          height = window.innerHeight
          targetZoom = readZoom()
          if (!shouldRunLoop()) zoom = targetZoom
          dpr = Math.min(window.devicePixelRatio || 1, 1.5)
          canvas.width = Math.max(1, Math.round(width * dpr))
          canvas.height = Math.max(1, Math.round(height * dpr))
          const bgW = Math.max(1, Math.floor(width * 0.5))
          const bgH = Math.max(1, Math.floor(height * 0.5))
          ensureRenderTargets(canvas.width, canvas.height, bgW, bgH)
          drawOnce()
        }
        setGpuTextActive(true)
        resize()
        window.addEventListener('resize', resize, { passive: true })

        const unsubscribeTextDirty = subscribeGpuTextDirty(() => {
          textDirty = true
          if (!rafId) drawOnce()
        })
        const onFontsLoaded = () => {
          if (disposed) return
          textDirty = true
          if (!rafId) drawOnce()
        }
        void document.fonts.ready.then(onFontsLoaded)
        document.fonts.addEventListener('loadingdone', onFontsLoaded)

        const refreshState = () => {
          fg = readCssRgb('--foreground')
          bgCol = readCssRgb('--background')
          accent = readCssRgb('--accent')
          hasAccent = rgbDiffers(fg, accent) ? 1 : 0
          paused = document.documentElement.dataset.vhs === 'paused'
          speed = Number(document.documentElement.dataset.vhsSpeed) || 1
          isLight = readIsLight()
          isPrism = document.documentElement.dataset.palette === 'prism' ? 1 : 0
          textDirty = true
          if (paused || reducedMotion.matches) {
            magnetActive = false
            magnetPointerId = null
          }
          syncLabVideoPlayback()
          syncLoop(true)
        }

        const observer = new MutationObserver(refreshState)
        observer.observe(document.documentElement, {
          attributes: true,
          attributeFilter: [
            'data-theme',
            'data-palette',
            'data-vhs',
            'data-vhs-speed',
          ],
        })
        darkMedia.addEventListener('change', refreshState)
        reducedMotion.addEventListener('change', refreshState)

        const onVisibility = () => {
          syncLabVideoPlayback()
          syncLoop(false)
        }
        document.addEventListener('visibilitychange', onVisibility)

        const isInteractiveTarget = (target: EventTarget | null) =>
          target instanceof Element &&
          !target.closest('a[data-lab-card-link]') &&
          Boolean(
            target.closest(
              'button, a, input, textarea, select, [role="dialog"], [role="slider"], [role="group"], nav',
            ),
          )

        const isOverEye = (clientX: number, clientY: number) => {
          if (!showArtifactRef.current) return false
          const nx = clientX / Math.max(1, width)
          const ny = clientY / Math.max(1, height)
          const aspect = width / Math.max(1, height)
          const celZoom = Math.pow(Math.max(0.25, zoom), 0.7)
          const celX =
            ((nx - 0.5) * aspect) / celZoom + (cursorX - 0.5) * aspect * 0.055
          const celY = (ny - 0.5) / celZoom + (cursorY - 0.5) * 0.055
          return Math.hypot(celX, celY) <= 0.095
        }

        const hitTestLabCard = (clientX: number, clientY: number) => {
          if (
            !showLabGridRef.current ||
            routeTransitionStore.state.phase === 'exiting'
          ) {
            return null
          }
          const isMobile = width < 640
          const crtScale = isMobile ? 0.32 : 1
          const nx = clientX / Math.max(1, width)
          const ny = clientY / Math.max(1, height)
          const aspect = width / Math.max(1, height)
          const mx = (nx - 0.5) * 2
          const my = (ny - 0.5) * 2
          if (Math.abs(mx) > (isMobile ? 0.96 : 0.92)) return null
          const r2 = mx * mx + my * my
          const edgeX = Math.max(0, Math.min(1, (Math.abs(mx) - 0.42) / 0.58))
          const smoothEdge = edgeX * edgeX * (3 - 2 * edgeX)
          const pinch = smoothEdge * smoothEdge
          const px =
            mx * (1 + (0.16 * r2 + pinch * 0.42) * crtScale) * 0.5 * aspect
          const py =
            my *
            (1 + (0.36 * mx * mx + 0.16 * my * my + pinch * 0.24) * crtScale) *
            0.5

          const cardW = isMobile ? 0.23 : 0.3
          const cardH = isMobile ? 0.14 : 0.17
          const strideX = isMobile ? 0.252 : 0.324
          const rowSpacing = isMobile ? 0.168 : 0.194

          const maxRow = isMobile ? 0 : 1
          for (let r = -1; r <= maxRow; r++) {
            const rowY = isMobile ? (r + 0.5) * rowSpacing : r * rowSpacing
            const localY = py - rowY
            if (Math.abs(localY) > cardH * 0.5) continue
            const isMiddle = r === 0
            const dir = isMiddle ? -1 : 1
            const stagger = isMiddle ? 0.5 : 0
            const rowSpeed = isMiddle ? (isMobile ? 1.08 : 1.15) : 1
            const rowDelay = (r + 1) * 0.12
            const rowT = Math.max(0, Math.min(1, (labEnter - rowDelay) / 0.76))
            const ease = 1 - Math.pow(1 - rowT, 4)
            const enterOffset = (1 - ease) * dir * 2.15
            const worldX =
              px -
              dir * labScrollPos * rowSpeed * strideX +
              stagger * strideX +
              enterOffset
            const slotIdx = Math.floor(worldX / strideX + 0.5)
            const localX = worldX - slotIdx * strideX
            if (Math.abs(localX) <= cardW * 0.5) {
              const expCount = LAB_EXPERIMENTS.length
              const cycle = Math.max(3, Math.floor((expCount + 1) / 2) * 3)
              const rawId = slotIdx + (r + 1) * 2
              const modId = ((rawId % cycle) + cycle) % cycle
              if (modId % 3 !== 2) {
                const expIdx = modId - Math.floor(modId / 3)
                const exp = LAB_EXPERIMENTS[expIdx]
                return { exp, nx, ny }
              }
            }
          }
          return null
        }

        let hoveredLabSlug: string | null = null

        const hideLabLink = () => {
          hoveredLabSlug = null
          const link = labLinkRef.current
          if (link && link.style.display !== 'none') {
            link.style.display = 'none'
          }
        }

        const syncLabLink = (
          clientX: number,
          clientY: number,
          hit: ReturnType<typeof hitTestLabCard>,
        ) => {
          const link = labLinkRef.current
          if (
            !link ||
            !hit ||
            magnetActive ||
            routeTransitionStore.state.phase === 'exiting'
          ) {
            hideLabLink()
            return
          }
          const prefix = getLocale() === 'fr' ? '/fr' : ''
          const href = `${prefix}/lab/${hit.exp.slug}`
          if (hoveredLabSlug !== hit.exp.slug) {
            hoveredLabSlug = hit.exp.slug
            link.setAttribute('href', href)
            link.setAttribute('aria-label', hit.exp.title)
          }
          link.style.display = 'block'
          link.style.transform = `translate3d(${Math.round(clientX - 24)}px, ${Math.round(clientY - 24)}px, 0)`
        }

        const triggerLabOpen = (slug: string) => {
          if (
            !onLabOpenRef.current ||
            routeTransitionStore.state.phase === 'exiting'
          ) {
            return
          }
          vhsAudio.playWidget(true)
          hideLabLink()
          setEyeCursor(false)
          onLabOpenRef.current(slug)
        }

        let hoveringEye = false
        const setEyeCursor = (next: boolean) => {
          if (hoveringEye === next) return
          hoveringEye = next
          document.body.style.cursor = next ? 'pointer' : ''
        }

        const releaseMagnet = () => {
          labDragging = false
          if (!magnetActive) return
          const heldMs = performance.now() - magnetDownTime
          const shouldDegauss =
            magnetStrength > 0.08 && (magnetMoved || heldMs > 160)
          if (magnetMoved || heldMs > 220) {
            suppressNextClick = true
          }
          magnetActive = false
          magnetPointerId = null
          if (shouldDegauss && shouldRunLoop()) {
            degaussPower = Math.max(0.15, Math.min(1, magnetStrength))
            degaussPhase = 0.001
            if (degaussPower > 0.65) {
              const kick = (degaussPower - 0.5) * 1.15
              glitchStrength = Math.max(glitchStrength, Math.min(1, kick))
              glitchBand1 = Math.max(0.08, Math.min(0.92, magnetY))
              glitchBand2 = (glitchBand1 + 0.25 + Math.random() * 0.3) % 1
              glitchSeed = Math.random() * 100
              celGlitchStrength = Math.max(
                celGlitchStrength,
                Math.min(1, kick * 0.9),
              )
              celGlitchSeed = Math.random() * 100
            }
            vhsAudio.playDegauss()
          }
        }

        const onPointerDown = (e: PointerEvent) => {
          if (desktopStore.state.gameMode !== 'off') return
          if (e.button !== 0 || isInteractiveTarget(e.target)) return
          if (!shouldRunLoop()) return
          magnetActive = true
          magnetPointerId = e.pointerId
          magnetDownX = e.clientX
          magnetDownY = e.clientY
          magnetDownTime = performance.now()
          magnetMoved = false
          suppressNextClick = false
          const nx = e.clientX / Math.max(1, width)
          const ny = e.clientY / Math.max(1, height)
          magnetTargetX = nx
          magnetTargetY = ny
          if (magnetStrength < 0.05) {
            magnetX = nx
            magnetY = ny
          }
          degaussPhase = 0
          if (showLabGridRef.current) {
            hideLabLink()
            labDragging = true
            labDragStartX = e.clientX
            labDragLastX = e.clientX
            labDragLastTime = performance.now()
            labDragThrowVel = 0
            labScrollTarget = labScrollPos
            labDragStartTarget = labScrollPos
          }
        }

        const onPointerMove = (e: PointerEvent) => {
          idleTime = 0
          nextGlanceAt = 5
          const nx = e.clientX / Math.max(1, width)
          const ny = e.clientY / Math.max(1, height)
          targetCursorX = nx
          targetCursorY = ny
          wakeStrength = Math.min(1, wakeStrength + 0.12)
          if (magnetActive && e.pointerId === magnetPointerId) {
            magnetTargetX = nx
            magnetTargetY = ny
            if (
              !magnetMoved &&
              Math.hypot(e.clientX - magnetDownX, e.clientY - magnetDownY) > 6
            ) {
              magnetMoved = true
            }
          }
          if (labDragging && e.pointerId === magnetPointerId) {
            const now = performance.now()
            const stridePx = Math.max(
              140,
              (width < 640 ? 0.282 : 0.324) * height,
            )
            labScrollTarget =
              labDragStartTarget + (e.clientX - labDragStartX) / stridePx
            const stepDt = Math.max(0.004, (now - labDragLastTime) / 1000)
            const instantVel = (e.clientX - labDragLastX) / stridePx / stepDt
            labDragThrowVel = labDragThrowVel * 0.55 + instantVel * 0.45
            labDragLastX = e.clientX
            labDragLastTime = now
          }
          const labHit =
            !magnetActive && !isInteractiveTarget(e.target)
              ? hitTestLabCard(e.clientX, e.clientY)
              : null
          syncLabLink(e.clientX, e.clientY, labHit)
          setEyeCursor(
            !magnetActive &&
              !isInteractiveTarget(e.target) &&
              (isOverEye(e.clientX, e.clientY) || Boolean(labHit)),
          )
        }

        const onPointerUp = (e: PointerEvent) => {
          if (labDragging && e.pointerId === magnetPointerId) {
            labDragging = false
            const sinceMove = performance.now() - labDragLastTime
            if (
              !reducedMotion.matches &&
              sinceMove < 90 &&
              Math.abs(labDragThrowVel) > 0.08
            ) {
              const clampedThrow = Math.max(-14, Math.min(14, labDragThrowVel))
              labScrollTarget += clampedThrow * 0.26
            }
            labDragThrowVel = 0
          }
          if (magnetActive && e.pointerId === magnetPointerId) {
            releaseMagnet()
          }
        }

        const onLabWheel = (e: WheelEvent) => {
          if (!showLabGridRef.current) return
          if (
            e.target instanceof Element &&
            e.target.closest('[role="dialog"]')
          ) {
            return
          }
          e.preventDefault()
          const delta =
            Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX
          labScrollTarget += delta * 0.0022
        }

        const onLabKeyDown = (e: KeyboardEvent) => {
          if (!showLabGridRef.current) return
          if (
            e.target instanceof HTMLInputElement ||
            e.target instanceof HTMLTextAreaElement
          ) {
            return
          }
          if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault()
            labScrollTarget += 1
          } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault()
            labScrollTarget -= 1
          }
        }

        const onLabLinkClick = (e: MouseEvent) => {
          if (
            e.defaultPrevented ||
            e.button !== 0 ||
            e.metaKey ||
            e.ctrlKey ||
            e.shiftKey ||
            e.altKey
          ) {
            return
          }
          e.preventDefault()
          if (suppressNextClick) {
            suppressNextClick = false
            return
          }
          if (hoveredLabSlug) {
            triggerLabOpen(hoveredLabSlug)
          }
        }

        const onClick = (e: MouseEvent) => {
          if (
            e.target instanceof Element &&
            e.target.closest('a[data-lab-card-link]')
          ) {
            return
          }
          if (suppressNextClick) {
            suppressNextClick = false
            return
          }
          if (e.button !== 0 || isInteractiveTarget(e.target)) return
          if (showLabGridRef.current) {
            const hit = hitTestLabCard(e.clientX, e.clientY)
            if (hit) {
              triggerLabOpen(hit.exp.slug)
            }
            return
          }
          if (!isOverEye(e.clientX, e.clientY)) return
          vhsAudio.playEyeBlip()
          cycleArtifact(true)
        }

        window.addEventListener('pointerdown', onPointerDown, { passive: true })
        window.addEventListener('pointermove', onPointerMove, { passive: true })
        window.addEventListener('pointerup', onPointerUp, { passive: true })
        window.addEventListener('pointercancel', onPointerUp, { passive: true })
        window.addEventListener('blur', releaseMagnet)
        window.addEventListener('click', onClick)
        const labLinkEl = labLinkRef.current
        labLinkEl?.addEventListener('click', onLabLinkClick)
        window.addEventListener('wheel', onLabWheel, { passive: false })
        window.addEventListener('keydown', onLabKeyDown)

        // Mobile gyroscope tilt -> drives 3D smoke depth-parallax & eyeball gaze
        type DeviceOrientationWithPermission = typeof DeviceOrientationEvent & {
          requestPermission?: () => Promise<'granted' | 'denied'>
        }
        const isCoarsePointer = window.matchMedia('(pointer: coarse)').matches
        let gyroAttached = false
        let gyroPermissionRequested = false
        let baseBeta: number | null = null
        let baseGamma: number | null = null
        let prevTiltX = 0.5
        let prevTiltY = 0.5

        const onDeviceOrientation = (e: DeviceOrientationEvent) => {
          if (paused || reducedMotion.matches || document.hidden) return
          if (e.beta === null || e.gamma === null) return

          const orientation = window.screen.orientation as
            | ScreenOrientation
            | undefined
          const angle = orientation?.angle ?? 0
          let rawX = e.gamma
          let rawY = e.beta
          if (angle === 90) {
            rawX = e.beta
            rawY = -e.gamma
          } else if (angle === 270 || angle === -90) {
            rawX = -e.beta
            rawY = e.gamma
          }

          if (baseBeta === null || baseGamma === null) {
            baseGamma = rawX
            baseBeta = rawY
            return
          }

          // Gently adapt resting angle if user shifts posture
          baseGamma += (rawX - baseGamma) * 0.008
          baseBeta += (rawY - baseBeta) * 0.008

          const dx = Math.max(-1, Math.min(1, (rawX - baseGamma) / 24))
          const dy = Math.max(-1, Math.min(1, (rawY - baseBeta) / 24))
          const nextX = 0.5 + dx * 0.46
          const nextY = 0.5 + dy * 0.46

          const delta = Math.hypot(nextX - prevTiltX, nextY - prevTiltY)
          prevTiltX = nextX
          prevTiltY = nextY

          targetCursorX = nextX
          targetCursorY = nextY
          tiltTarget = 1
          if (delta > 0.004) {
            idleTime = 0
            nextGlanceAt = 5
            wakeStrength = Math.min(0.65, wakeStrength + delta * 1.8)
          }
        }

        const onOrientationChange = () => {
          baseBeta = null
          baseGamma = null
        }

        const attachGyro = () => {
          if (gyroAttached || disposed) return
          gyroAttached = true
          window.addEventListener('deviceorientation', onDeviceOrientation, {
            passive: true,
          })
          window.addEventListener('orientationchange', onOrientationChange, {
            passive: true,
          })
        }

        let removeGyroUnlock: (() => void) | null = null
        if (isCoarsePointer && typeof DeviceOrientationEvent !== 'undefined') {
          const Doe = DeviceOrientationEvent as DeviceOrientationWithPermission
          if (typeof Doe.requestPermission === 'function') {
            // iOS Safari requires a user gesture before granting motion access
            const unlockGyro = () => {
              if (gyroPermissionRequested) return
              gyroPermissionRequested = true
              removeGyroUnlock?.()
              removeGyroUnlock = null
              void Doe.requestPermission?.()
                .then((res) => {
                  if (res === 'granted') attachGyro()
                })
                .catch(() => {})
            }
            window.addEventListener('touchend', unlockGyro, { passive: true })
            window.addEventListener('click', unlockGyro, { passive: true })
            removeGyroUnlock = () => {
              window.removeEventListener('touchend', unlockGyro)
              window.removeEventListener('click', unlockGyro)
            }
          } else {
            attachGyro()
          }
        }

        const triggerGlitch = () => {
          if (!shouldRunLoop()) return
          glitchStrength = 1
          glitchBand1 = 0.12 + Math.random() * 0.76
          glitchBand2 = 0.12 + Math.random() * 0.76
          glitchSeed = Math.random() * 100
        }

        const triggerCelGlitch = () => {
          if (!shouldRunLoop()) return
          celGlitchStrength = 1
          celGlitchSeed = Math.random() * 100
        }

        const scheduleNextGlitch = () => {
          const delay = 4000 + Math.random() * 6500
          glitchTimer = window.setTimeout(() => {
            triggerGlitch()
            scheduleNextGlitch()
          }, delay)
        }

        const scheduleNextCelGlitch = () => {
          const delay = 3200 + Math.random() * 5200
          celGlitchTimer = window.setTimeout(() => {
            triggerCelGlitch()
            scheduleNextCelGlitch()
          }, delay)
        }

        scheduleNextGlitch()
        scheduleNextCelGlitch()

        const onBurst = () => {
          triggerGlitch()
          triggerCelGlitch()
        }
        const onThemeWave = () => {
          if (reducedMotion.matches) return
          themeWave = 0.02
          if (!paused) drawOnce()
        }
        const onSignal = () => {
          signal = readVhsSignal()
          drawOnce()
        }
        const onZoom = () => {
          const next = readZoom()
          if (next !== targetZoom) {
            introZooming = false
            targetZoom = next
          }
          if (!shouldRunLoop()) {
            introZooming = false
            zoom = targetZoom
            drawOnce()
          }
        }
        const onArtifact = () => {
          artifactType = desktopStore.state.artifactIndex
          if (shouldRunLoop()) {
            celGlitchStrength = 0.85
            celGlitchSeed = Math.random() * 100
          } else {
            drawOnce()
          }
        }
        const onRaster = (e: Event) => {
          const detail = (e as CustomEvent<{ index: number }>).detail
          rasterMode = detail.index
          if (!shouldRunLoop()) {
            drawOnce()
          }
        }
        const onRouteChange = () => {
          textDirty = true
          if (!showArtifactRef.current) {
            setEyeCursor(false)
          }
          labExitProgress = 0
          hideLabLink()
          if (showLabGridRef.current) {
            labEnter = reducedMotion.matches ? 1 : 0
          } else {
            labDragging = false
            labActive = 0
          }
          syncLabVideoPlayback()
          drawOnce()
        }
        const onGameMode = () => {
          textDirty = true
          if (desktopStore.state.gameMode !== 'off') {
            magnetActive = false
            magnetPointerId = null
            setEyeCursor(false)
          }
          syncLoop(true)
        }
        const onGameDegauss = (e: Event) => {
          const detail = (e as CustomEvent<{ x?: number; y?: number } | null>)
            .detail
          magnetX = typeof detail?.x === 'number' ? detail.x : 0.5
          magnetY = typeof detail?.y === 'number' ? detail.y : 0.85
          degaussPower = 1
          degaussPhase = 0.001
          gameShakeEnergy = Math.max(gameShakeEnergy, 0.85)
          gameFlash = Math.max(gameFlash, 0.9)
          glitchStrength = Math.max(glitchStrength, 0.65)
          glitchBand1 = Math.max(0.08, Math.min(0.92, magnetY))
          glitchBand2 = (glitchBand1 + 0.3) % 1
          glitchSeed = Math.random() * 100
          if (!shouldRunLoop()) drawOnce()
        }
        const onGameShake = (e: Event) => {
          const detail = (
            e as CustomEvent<{ intensity?: number; flash?: number } | null>
          ).detail
          if (typeof detail?.intensity === 'number') {
            gameShakeEnergy = Math.min(
              1.5,
              Math.max(gameShakeEnergy, detail.intensity),
            )
          }
          if (typeof detail?.flash === 'number') {
            gameFlash = Math.min(1, Math.max(gameFlash, detail.flash))
          }
        }
        const onIntroDone = () => {
          if (!reducedMotion.matches && !paused) {
            introZooming = true
            zoom = Math.min(0.4, targetZoom * 0.6)
          }
        }
        window.addEventListener('vhs:intro-done', onIntroDone)
        window.addEventListener('vhs:burst', onBurst)
        window.addEventListener('vhs:theme-wave', onThemeWave)
        window.addEventListener('vhs:signal', onSignal)
        window.addEventListener('vhs:zoom', onZoom)
        window.addEventListener('vhs:artifact', onArtifact)
        window.addEventListener('vhs:raster', onRaster)
        window.addEventListener('vhs:route-change', onRouteChange)
        window.addEventListener('vhs:lab-media-updated', onLabMediaUpdated)
        window.addEventListener('vhs:game-mode', onGameMode)
        window.addEventListener('vhs:game-degauss', onGameDegauss)
        window.addEventListener('vhs:game-shake', onGameShake)

        cleanup = () => {
          stopLoop()
          window.clearTimeout(glitchTimer)
          window.clearTimeout(celGlitchTimer)
          for (const slot of labMediaSlots) {
            slot.video.pause()
            slot.video.src = ''
          }
          labMediaSlots = []
          window.removeEventListener('vhs:intro-done', onIntroDone)
          window.removeEventListener('vhs:burst', onBurst)
          window.removeEventListener('vhs:theme-wave', onThemeWave)
          window.removeEventListener('vhs:signal', onSignal)
          window.removeEventListener('vhs:zoom', onZoom)
          window.removeEventListener('vhs:artifact', onArtifact)
          window.removeEventListener('vhs:raster', onRaster)
          window.removeEventListener('vhs:route-change', onRouteChange)
          window.removeEventListener('vhs:lab-media-updated', onLabMediaUpdated)
          window.removeEventListener('vhs:game-mode', onGameMode)
          window.removeEventListener('vhs:game-degauss', onGameDegauss)
          window.removeEventListener('vhs:game-shake', onGameShake)
          document.removeEventListener('visibilitychange', onVisibility)
          observer.disconnect()
          darkMedia.removeEventListener('change', refreshState)
          reducedMotion.removeEventListener('change', refreshState)
          window.removeEventListener('resize', resize)
          window.removeEventListener('pointerdown', onPointerDown)
          window.removeEventListener('pointermove', onPointerMove)
          window.removeEventListener('pointerup', onPointerUp)
          window.removeEventListener('pointercancel', onPointerUp)
          window.removeEventListener('blur', releaseMagnet)
          window.removeEventListener('click', onClick)
          labLinkEl?.removeEventListener('click', onLabLinkClick)
          hideLabLink()
          window.removeEventListener('wheel', onLabWheel)
          window.removeEventListener('keydown', onLabKeyDown)
          removeGyroUnlock?.()
          if (gyroAttached) {
            window.removeEventListener('deviceorientation', onDeviceOrientation)
            window.removeEventListener('orientationchange', onOrientationChange)
          }
          setEyeCursor(false)
          publishMagnetCharge({
            charge: 0,
            degaussPhase: 0,
            degaussPower: 0,
            time: 0,
          })
          unsubscribeTextDirty()
          document.fonts.removeEventListener('loadingdone', onFontsLoaded)
          setGpuTextActive(false)
          bgTexture?.destroy()
          gameTexture?.destroy()
          textTexture?.destroy()
          labAtlasTexture.destroy()
          root.destroy()
        }

        syncLabVideoPlayback()
        syncLoop(true)
      } catch {
        setGpuTextActive(false)
        // Fallback silently to clean noisy background
      }
    }

    void setup()

    return () => {
      disposed = true
      if (rafId) window.cancelAnimationFrame(rafId)
      cleanup?.()
    }
  }, [])

  return (
    <>
      <canvas
        ref={canvasRef}
        data-gpu-backdrop="true"
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full"
      />
      <a
        ref={labLinkRef}
        data-lab-card-link="true"
        href="/lab"
        tabIndex={-1}
        style={{ display: 'none' }}
        className="fixed top-0 left-0 z-10 h-12 w-12 cursor-pointer opacity-0"
      />
    </>
  )
}
