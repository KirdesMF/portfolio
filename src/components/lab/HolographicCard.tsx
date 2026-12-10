import { useEffect, useRef, useState } from 'react'
import tgpu from 'typegpu'
import * as d from 'typegpu/data'
import { isLabCaptureActive, notifyLabCanvasFrame } from '../../lib/lab-capture'
import { LAB_MEDIA_BASE } from '../../lib/lab-registry'
import { vhsAudio } from '../../lib/vhs-audio'
import { LabStage } from './LabStage'

type HoloStyleId = 'holo' | 'reverse'
type HoloPatternId = 'squares' | 'cosmos' | 'ice' | 'etched'

interface HoloStylePreset {
  id: HoloStyleId
  label: string
  styleIndex: number
}

interface HoloPatternPreset {
  id: HoloPatternId
  label: string
  patternIndex: number
}

const HOLO_STYLES: ReadonlyArray<HoloStylePreset> = [
  { id: 'holo', label: 'HOLO', styleIndex: 0 },
  { id: 'reverse', label: 'REVERSE HOLO', styleIndex: 1 },
]

const HOLO_PATTERNS: ReadonlyArray<HoloPatternPreset> = [
  { id: 'squares', label: 'SQUARES', patternIndex: 0 },
  { id: 'cosmos', label: 'COSMOS', patternIndex: 1 },
  { id: 'ice', label: 'CRACKED ICE', patternIndex: 2 },
  { id: 'etched', label: 'ETCHED', patternIndex: 3 },
]

// Classic collectible card proportions: 2.5 x 3.5 (5:7)
const TEX_W = 1000
const TEX_H = 1400
const MIP_LEVELS = 6

const FRONT_POSTER_URL = `${LAB_MEDIA_BASE}/holographic-card/poster-front.webp`

const CARD_HALF_W = 0.56
const CARD_HALF_H = 0.784
const CARD_CORNER_R = 0.056
const BASE_CAM_Z = 3.35
const FOCAL_LEN = 1.78
const MIN_FIT_ASPECT = 0.92

const MAX_TILT_X = 0.38
const MAX_TILT_Y = 0.44
const SPRING_K = 190
const SPRING_D = 18

const HoloUniforms = d.struct({
  res: d.vec4f, // width, height, aspect, time
  angles: d.vec4f, // tiltX, tiltY, flipAngle, style (0 = holo, 1 = reverse)
  foil: d.vec4f, // pattern (0..3), camZ, flipLift, hoverStrength
})

const HOLO_CARD_WGSL = /* wgsl */ `
struct HoloUniforms {
  res: vec4f,
  angles: vec4f,
  foil: vec4f,
};

@group(0) @binding(0) var<uniform> u: HoloUniforms;
@group(0) @binding(1) var cardSamp: sampler;
@group(0) @binding(2) var frontArtTex: texture_2d<f32>;
@group(0) @binding(3) var frontMaskTex: texture_2d<f32>;
@group(0) @binding(4) var backArtTex: texture_2d<f32>;
@group(0) @binding(5) var backMaskTex: texture_2d<f32>;

const PI: f32 = 3.14159265359;
const TAU: f32 = 6.28318530718;

const HALF_SIZE: vec2f = vec2f(0.56, 0.784);
const CORNER_R: f32 = 0.056;
const HALF_THICK: f32 = 0.0095;
const BEVEL_R: f32 = 0.0045;
const FOCAL: f32 = 1.78;

struct VertOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
};

@vertex
fn vsMain(@builtin(vertex_index) vIdx: u32) -> VertOut {
  var pos = array<vec2f, 3>(
    vec2f(-1.0, -1.0),
    vec2f(3.0, -1.0),
    vec2f(-1.0, 3.0),
  );
  var out: VertOut;
  let p = pos[vIdx];
  out.pos = vec4f(p, 0.0, 1.0);
  out.uv = p * 0.5 + 0.5;
  return out;
}

fn hash21(p: vec2f) -> f32 {
  var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

fn hash22(p: vec2f) -> vec2f {
  var p3 = fract(vec3f(p.x, p.y, p.x) * vec3f(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

fn rotX(a: f32) -> mat3x3f {
  let c = cos(a);
  let s = sin(a);
  return mat3x3f(
    vec3f(1.0, 0.0, 0.0),
    vec3f(0.0, c, s),
    vec3f(0.0, -s, c),
  );
}

fn rotY(a: f32) -> mat3x3f {
  let c = cos(a);
  let s = sin(a);
  return mat3x3f(
    vec3f(c, 0.0, -s),
    vec3f(0.0, 1.0, 0.0),
    vec3f(s, 0.0, c),
  );
}

fn sdRoundedBox(p: vec2f, b: vec2f, r: f32) -> f32 {
  let q = abs(p) - b + vec2f(r);
  return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

// Extruded rounded-edge 3D card slab with chamfered bevel
fn sdCard3D(p: vec3f) -> f32 {
  let d2 = sdRoundedBox(p.xy, HALF_SIZE - vec2f(BEVEL_R), CORNER_R - BEVEL_R);
  let dz = abs(p.z) - HALF_THICK;
  let w = vec2f(d2, dz);
  return min(max(w.x, w.y), 0.0) + length(max(w, vec2f(0.0))) - BEVEL_R;
}

fn calcCardNormal(p: vec3f) -> vec3f {
  let e = 0.00075;
  let k1 = vec3f(1.0, -1.0, -1.0);
  let k2 = vec3f(-1.0, -1.0, 1.0);
  let k3 = vec3f(-1.0, 1.0, -1.0);
  let k4 = vec3f(1.0, 1.0, 1.0);
  return normalize(
    k1 * sdCard3D(p + k1 * e) +
    k2 * sdCard3D(p + k2 * e) +
    k3 * sdCard3D(p + k3 * e) +
    k4 * sdCard3D(p + k4 * e)
  );
}

fn intersectBox(ro: vec3f, rd: vec3f, halfExt: vec3f) -> vec2f {
  let invRd = vec3f(1.0) / select(rd, vec3f(1e-6), abs(rd) < vec3f(1e-6));
  let t0 = (-halfExt - ro) * invRd;
  let t1 = (halfExt - ro) * invRd;
  let tmin = min(t0, t1);
  let tmax = max(t0, t1);
  let enter = max(max(tmin.x, tmin.y), tmin.z);
  let exit = min(min(tmax.x, tmax.y), tmax.z);
  return vec2f(enter, exit);
}

// Vivid metallic thin-film diffraction spectrum in linear RGB
fn diffractionSpectrum(phase: f32) -> vec3f {
  let p = phase * TAU;
  let raw = vec3f(
    0.5 + 0.5 * cos(p + 0.0),
    0.5 + 0.5 * cos(p + 2.0943951),
    0.5 + 0.5 * cos(p + 4.1887902),
  );
  let sat = pow(max(raw, vec3f(0.0)), vec3f(1.65));
  return mix(vec3f(0.10), sat, 0.92) * 1.25;
}

fn ggxDistribution(ndoth: f32, roughness: f32) -> f32 {
  let a = roughness * roughness;
  let a2 = a * a;
  let d = ndoth * ndoth * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d + 1e-5);
}

fn fresnelSchlick(cosTheta: f32, f0: vec3f) -> vec3f {
  let x = clamp(1.0 - cosTheta, 0.0, 1.0);
  let x2 = x * x;
  return f0 + (vec3f(1.0) - f0) * (x2 * x2 * x);
}

// Khronos PBR Neutral tone mapper: preserves true deep obsidian blacks & pure white
// typography while rolling intense HDR holographic glints into luminous highlights
fn pbrNeutralToneMap(col: vec3f) -> vec3f {
  let startCompression = 0.8 - 0.04;
  let desaturation = 0.14;

  let x = min(col.r, min(col.g, col.b));
  let offset = select(0.04, x - 6.25 * x * x, x < 0.08);
  var color = col - vec3f(offset);

  let peak = max(color.r, max(color.g, color.b));
  if (peak < startCompression) {
    return max(color, vec3f(0.0));
  }

  let d = 1.0 - startCompression;
  let newPeak = 1.0 - d * d / (peak + d - startCompression);
  color *= newPeak / peak;

  let g = 1.0 - 1.0 / (desaturation * (peak - newPeak) + 1.0);
  return clamp(mix(color, vec3f(newPeak), g), vec3f(0.0), vec3f(1.0));
}

fn linearToSrgb(c: vec3f) -> vec3f {
  let lo = c * 12.92;
  let hi = 1.055 * pow(max(c, vec3f(0.0)), vec3f(1.0 / 2.4)) - 0.055;
  return select(hi, lo, c <= vec3f(0.0031308));
}

// Ray-traced perimeter studio light ring in reflection space.
// When the card lies flat facing the viewer, reflection rays point back into the
// dark viewer zone -> zero holo at rest. Tilting or flipping swings the reflected
// rays outward across the studio light ring, sweeping a tight, localized holographic
// band across only the tilted region of the card while the rest stays deep obsidian.
fn evalStudioLightBand(hitW: vec3f, R_refl: vec3f, cardTilt: f32) -> vec2f {
  let facing = smoothstep(0.02, 0.32, R_refl.z);
  let reflP = R_refl.xy + hitW.xy * 0.28;
  // Slightly elliptical studio light ring oriented at a natural angle
  let r = length(reflP * vec2f(1.0, 0.92));
  let distFromLight = r - 0.76;

  let core = exp(-pow(distFromLight / 0.19, 2.0));
  let wide = exp(-pow(distFromLight / 0.32, 2.0));

  let gate = facing * cardTilt;
  return vec2f(core * gate, wide * gate);
}

// 2D Voronoi returning vec4f(cellId.x, cellId.y, minDist, edgeDist)
fn voronoiShards(p: vec2f) -> vec4f {
  let n = floor(p);
  let f = fract(p);

  var md = 8.0;
  var md2 = 8.0;
  var bestCell = vec2f(0.0);

  for (var j = -1; j <= 1; j++) {
    for (var i = -1; i <= 1; i++) {
      let g = vec2f(f32(i), f32(j));
      let cell = n + g;
      let o = hash22(cell);
      let r = g + o - f;
      let d = dot(r, r);
      if (d < md) {
        md2 = md;
        md = d;
        bestCell = cell;
      } else if (d < md2) {
        md2 = d;
      }
    }
  }

  let d1 = sqrt(md);
  let d2 = sqrt(md2);
  return vec4f(bestCell.x, bestCell.y, d1, d2 - d1);
}

// Parallax vintage Cosmos star & hollow bokeh orb layer with progressive band reveal
fn cosmosLayer(
  uv: vec2f,
  grid: vec2f,
  seed: vec2f,
  hitW: vec3f,
  N: vec3f,
  T: vec3f,
  B: vec3f,
  V: vec3f,
  H1: vec3f,
  bandWide: f32,
  cardTilt: f32,
  basePhase: f32,
  pxScale: f32,
) -> vec3f {
  let p = uv * grid;
  let cell = floor(p);
  let local = fract(p);
  let rnd = hash22(cell + seed);
  let rnd2 = hash22(cell * 1.91 + seed + vec2f(17.3, 9.1));

  let center = 0.22 + rnd * 0.56;
  let d = local - center;
  let dist = length(d);

  // Per-star tilted micro-normal evaluated directly against the studio light ring
  let tilt = (rnd2 - vec2f(0.5)) * 0.24;
  let nFacet = normalize(N + T * tilt.x + B * tilt.y);
  let fBand = evalStudioLightBand(hitW, reflect(-V, nFacet), cardTilt);

  // Progressive threshold: stars awaken one-by-one as the light band sweeps over them
  let thresh = rnd.y * 0.46;
  let reveal = smoothstep(thresh, thresh + 0.34, max(bandWide, fBand.y));
  let peak = pow(fBand.x, 1.4);

  let kind = hash21(cell + seed + vec2f(4.7, 12.3));
  let isStar = kind > 0.42;
  let isDot = kind < 0.14;

  let starCross =
    exp(-abs(d.x) * 32.0 - abs(d.y) * 5.2) +
    exp(-abs(d.x) * 5.2 - abs(d.y) * 32.0);
  let starCore = exp(-dot(d, d) * 62.0);
  let starShape = starCross * 0.90 + starCore * 1.15;

  let orbR = 0.14 + rnd.x * 0.14;
  let ringW = max(0.032, pxScale * 1.6);
  let orbRing = exp(-pow((dist - orbR) / ringW, 2.0)) * 0.90;
  let orbFill = smoothstep(orbR * 1.05, 0.0, dist) * 0.24;
  let orbShape = orbRing + orbFill;

  let dotShape = exp(-dot(d, d) * 95.0) * 1.25;

  var shape = select(orbShape, starShape, isStar);
  shape = select(shape, dotShape, isDot);

  let phase = basePhase + rnd.x * 0.78 + dot(H1, T * tilt.x + B * tilt.y) * 2.5;
  let col = diffractionSpectrum(phase);
  let whiteCore = vec3f(1.0, 0.99, 0.98) * starCore * select(0.18, 0.95, isStar) * peak;

  return (col * (0.45 + peak * 1.85) + whiteCore) * shape * reveal;
}

// Embossed concentric guilloché fingerprint heightfield for ETCHED foil
fn etchedHeight(uv: vec2f, isBack: bool) -> f32 {
  let center = select(vec2f(0.5, 0.43), vec2f(0.5, 0.50), isBack);
  let p = (uv - center) * vec2f(1.0, 1.4);
  let r = length(p);
  let ang = atan2(p.y, p.x);

  let wave1 = sin(r * 215.0 + sin(ang * 6.0) * 2.2 + cos(ang * 12.0) * 0.85);
  let g1 = sin((p.x + p.y) * 180.0);
  let g2 = sin((p.x - p.y) * 180.0);
  let guilloche = g1 * g2;

  let blend = smoothstep(0.14, 0.55, r);
  return mix(wave1, guilloche * 0.75 + wave1 * 0.45, blend * 0.52);
}

@fragment
fn fsMain(in: VertOut) -> @location(0) vec4f {
  let aspect = u.res.z;
  let screenP = (in.uv - vec2f(0.5)) * vec2f(aspect, 1.0);

  let tiltX = u.angles.x;
  let tiltY = u.angles.y;
  let flipAngle = u.angles.z;
  let style = u.angles.w;   // 0 = HOLO, 1 = REVERSE HOLO
  let pattern = u.foil.x;   // 0 = SQUARES, 1 = COSMOS, 2 = ICE, 3 = ETCHED
  let camZ = u.foil.y;
  let flipLift = u.foil.z;

  // World-space tilt applied after local Y flip so front & back tilt identically
  let R = rotX(tiltX) * rotY(tiltY + flipAngle);
  let RT = transpose(R);

  let ro = vec3f(0.0, 0.0, camZ - flipLift);
  let rd = normalize(vec3f(screenP.x, screenP.y, -FOCAL));

  let roL = RT * ro;
  let rdL = RT * rd;

  // =========================================================================
  // 1. REAL 3D EXTRUDED SLAB RAYMARCH + ANALYTICAL SILHOUETTE AA
  // =========================================================================
  let boxExt = vec3f(HALF_SIZE + vec2f(0.008), HALF_THICK + BEVEL_R + 0.006);
  let boxT = intersectBox(roL, rdL, boxExt);

  var hit = false;
  var tHit = max(boxT.x, 0.001);
  var minSignedD = 1e4;
  var tClosest = tHit;

  if (boxT.y > max(boxT.x, 0.0)) {
    var t = max(boxT.x, 0.001);
    let tEnd = boxT.y;
    for (var i = 0; i < 36; i++) {
      let p = roL + rdL * t;
      let d = sdCard3D(p);
      if (d < minSignedD) {
        minSignedD = d;
        tClosest = t;
      }
      if (d < 0.00035) {
        hit = true;
        tHit = t;
        break;
      }
      t += max(d, 0.0008);
      if (t > tEnd) {
        break;
      }
    }
  }

  let pixelWorld = tClosest / (FOCAL * max(u.res.y, 1.0));
  let aaWidth = max(pixelWorld * 1.15, 0.0009);
  let cardAlpha = select(smoothstep(aaWidth, -aaWidth * 0.25, minSignedD), 1.0, hit);

  // Soft 3D studio shadow that tracks tilt & compresses cleanly during 90° flips
  let shadowPlaneZ = -0.34;
  let tShadow = (shadowPlaneZ - ro.z) / rd.z;
  let shadowW = ro + rd * tShadow;
  let shadowCenter = vec2f(0.06, -0.09) * (1.0 + flipLift * 0.85);
  let shadowExtent = vec2f(
    HALF_SIZE.x * max(0.055, abs(cos(tiltY + flipAngle))),
    HALF_SIZE.y * max(0.18, abs(cos(tiltX))),
  );
  let dShadow = sdRoundedBox(
    shadowW.xy - shadowCenter,
    shadowExtent * 0.98,
    min(CORNER_R, min(shadowExtent.x, shadowExtent.y)),
  );
  let shadowSoft = 0.16 + flipLift * 0.10;
  let shadowAlpha = smoothstep(shadowSoft, -0.04, dShadow) * (0.18 - flipLift * 0.04);

  // =========================================================================
  // 2. UNIFORM-CONTROL-FLOW UV, DERIVATIVES & MIPMAPPED TEXTURES
  // =========================================================================
  let safeRdZ = select(1.0, rdL.z, abs(rdL.z) > 0.0005);
  let tPlane = -roL.z / safeRdZ;
  let tEff = select(tClosest, tHit, hit);
  let use3D = hit || (cardAlpha > 0.002);
  let pHitL = select(roL + rdL * tPlane, roL + rdL * tEff, use3D);

  let localN = select(
    vec3f(0.0, 0.0, select(1.0, -1.0, rdL.z > 0.0)),
    calcCardNormal(pHitL),
    use3D,
  );

  let faceWeight = smoothstep(0.55, 0.88, abs(localN.z));
  let isBack = select(rdL.z > 0.0, localN.z < 0.0, use3D && faceWeight > 0.25);

  let rawU = pHitL.x / (2.0 * HALF_SIZE.x) + 0.5;
  let uCoord = select(rawU, 1.0 - rawU, isBack);
  let vCoord = 0.5 - pHitL.y / (2.0 * HALF_SIZE.y);
  let cardUV = clamp(vec2f(uCoord, vCoord), vec2f(0.001), vec2f(0.999));

  let frontArt = textureSample(frontArtTex, cardSamp, cardUV);
  let frontMask = textureSample(frontMaskTex, cardSamp, cardUV);
  let backArt = textureSample(backArtTex, cardSamp, cardUV);
  let backMask = textureSample(backMaskTex, cardSamp, cardUV);

  let art = select(frontArt, backArt, isBack);
  let mask = select(frontMask, backMask, isBack);
  let reliefMask = mask.b;

  let uvGrad = max(length(dpdx(cardUV)), length(dpdy(cardUV)));
  let reliefDx = dpdx(reliefMask);
  let reliefDy = dpdy(reliefMask);

  if (cardAlpha <= 0.002) {
    return vec4f(0.0, 0.0, 0.0, shadowAlpha);
  }

  // Mask channels:
  // R = HOLO art window, G = REVERSE HOLO outer body, B = metallic foil-stamp accents
  let holoRegion = select(mask.r, mask.g, style > 0.5);
  let foilStamp = mask.b;

  // =========================================================================
  // 3. SURFACE FRAME & LOCALIZED STUDIO SOFTBOX REFLECTION BAND
  // =========================================================================
  let faceSign = select(1.0, -1.0, isBack);
  let baseN = normalize(R * localN);
  let T = normalize(R * vec3f(faceSign, 0.0, 0.0));
  let B = normalize(R * vec3f(0.0, -1.0, 0.0));
  let V = normalize(-rd);
  let hitW = ro + rd * tEff;

  let N_card = normalize(baseN + (T * reliefDx + B * reliefDy) * (0.24 * faceWeight));
  let NdotV = max(dot(N_card, V), 0.001);
  let R_view = reflect(-V, N_card);

  // Primary directional light for diffuse card shading & grating diffraction vector
  let L1 = normalize(vec3f(-1.10, 1.55, 2.85) - hitW);
  let L2 = normalize(vec3f(1.65, -0.90, 2.40) - hitW);
  let H1 = normalize(L1 + V);
  let H2 = normalize(L2 + V);
  let NdotL1 = max(dot(N_card, L1), 0.0);
  let NdotL2 = max(dot(N_card, L2), 0.0);

  // Purely geometric tilt factor from the card's 3D normal:
  // 0.0 when flat (front OR back at rest) -> 1.0 as soon as card tilts or flips.
  let cardTilt = smoothstep(0.02, 0.20, length(baseN.xy));

  // Localized studio reflection band on the tilted card face:
  // Zero when flat; sweeps cleanly across ~35-45% of the card when tilted or flipped.
  let lightBand = evalStudioLightBand(hitW, R_view, cardTilt);
  let bandCore = lightBand.x;
  let bandWide = lightBand.y;

  // Subtle refractive depth parallax into the recessed holographic substrate
  let vTan = vec2f(dot(V, T), dot(V, B));
  let holoUV = cardUV - vTan * 0.014;

  // =========================================================================
  // 4. DIFFRACTION GRATING IRIDESCENCE (Strictly zero at rest, vivid when tilted)
  // =========================================================================
  let G_diag = normalize(T * 0.78 + B * 0.62);
  let opd =
    dot(H1, G_diag) * 2.65 +
    dot(V, G_diag) * 1.05 +
    dot(holoUV, vec2f(0.85, 0.65)) +
    (1.0 - NdotV) * 0.75;

  let foilSpectrum = diffractionSpectrum(opd);
  let brushed = 0.92 + 0.08 * sin(holoUV.y * 420.0 + holoUV.x * 65.0) * smoothstep(0.005, 0.0012, uvGrad);
  let baseFoil =
    foilSpectrum * brushed * (bandWide * 0.26 + bandCore * 0.46) +
    vec3f(0.92, 0.95, 1.0) * pow(bandCore, 2.2) * 0.16;

  // =========================================================================
  // 5. FOUR DISTINCT MICRO-FACET PATTERNS (Progressive reveal inside light band)
  // =========================================================================
  let faceSeed = select(vec2f(0.0), vec2f(41.7, 19.3), isBack);
  var patternLight = vec3f(0.0);

  if (pattern < 0.5) {
    // --- PATTERN 0: PRISM SQUARES (Micro-grating mosaic tiles) ---
    let grid = vec2f(36.0, 50.4);
    let p = holoUV * grid;
    let cell = floor(p);
    let local = fract(p);

    let aaGrid = max(uvGrad * 54.0, 0.045);
    let seam =
      smoothstep(0.04, 0.04 + aaGrid, local.x) *
      smoothstep(0.04, 0.04 + aaGrid, 1.0 - local.x) *
      smoothstep(0.04, 0.04 + aaGrid, local.y) *
      smoothstep(0.04, 0.04 + aaGrid, 1.0 - local.y);

    let cellRnd = hash22(cell + faceSeed);
    let cellHash = hash21(cell * 1.71 + faceSeed);
    let qAng = floor(cellHash * 4.0) * (PI * 0.25);
    let gTile = normalize(T * cos(qAng) + B * sin(qAng));

    // Per-tile 3D micro-normal tested directly against the studio light ring
    let tileTilt = (cellRnd - vec2f(0.5)) * 0.22;
    let nTile = normalize(N_card + T * tileTilt.x + B * tileTilt.y);
    let tBand = evalStudioLightBand(hitW, reflect(-V, nTile), cardTilt);

    // Progressive emergence inside the sweeping reflection zone
    let thresh = cellHash * 0.50;
    let cellReveal = smoothstep(thresh, thresh + 0.32, max(bandWide * 0.95, tBand.y));
    let flash = pow(tBand.x, 1.55);

    let tilePhase = dot(H1, gTile) * 2.8 + dot(V, gTile) * 1.1 + cellHash * 0.72 + (cell.x + cell.y) * 0.025;
    let tileCol = diffractionSpectrum(tilePhase);
    let peakWhite = vec3f(1.0, 0.99, 0.98) * pow(tBand.x, 2.5) * 0.90;

    patternLight = (tileCol * (0.28 + flash * 1.75) + peakWhite) * cellReveal * seam;
  } else if (pattern < 1.5) {
    // --- PATTERN 1: COSMOS (3-depth parallax stars & hollow bokeh orbs) ---
    let uv1 = cardUV - vTan * 0.008;
    let uv2 = cardUV - vTan * 0.020;
    let uv3 = cardUV - vTan * 0.032;

    let layer1 = cosmosLayer(uv1, vec2f(10.0, 14.0), faceSeed + vec2f(2.1, 7.3), hitW, N_card, T, B, V, H1, bandWide, cardTilt, opd, uvGrad * 12.0);
    let layer2 = cosmosLayer(uv2, vec2f(16.0, 22.4), faceSeed + vec2f(23.7, 11.9), hitW, N_card, T, B, V, H1, bandWide, cardTilt, opd + 0.34, uvGrad * 20.0) * 0.76;
    let layer3 = cosmosLayer(uv3, vec2f(25.0, 35.0), faceSeed + vec2f(53.1, 37.4), hitW, N_card, T, B, V, H1, bandWide, cardTilt, opd + 0.62, uvGrad * 30.0) * 0.45;

    let swirl = sin(holoUV.x * 8.0 + sin(holoUV.y * 5.8) * 1.3 + dot(H1, T) * 4.5);
    let nebula = diffractionSpectrum(opd + swirl * 0.25) * bandCore * (0.18 + 0.14 * swirl);

    patternLight = nebula + (layer1 + layer2 + layer3) * 0.90;
  } else if (pattern < 2.5) {
    // --- PATTERN 2: CRACKED ICE (Voronoi crystalline mirror shards) ---
    let vor = voronoiShards(holoUV * vec2f(13.5, 18.9) + faceSeed * 0.1);
    let cellId = vor.xy;
    let edgeDist = vor.w;

    let cellRnd = hash22(cellId + faceSeed);
    let cellRnd2 = hash21(cellId * 2.13 + faceSeed + vec2f(7.4, 3.1));

    // Each polygon shard has its own tilted 3D mirror normal catching the studio light
    let shardTilt = (cellRnd - vec2f(0.5)) * 0.28;
    let nShard = normalize(N_card + T * shardTilt.x + B * shardTilt.y);
    let sBand = evalStudioLightBand(hitW, reflect(-V, nShard), cardTilt);

    let gAng = cellRnd2 * PI;
    let gShard = normalize(T * cos(gAng) + B * sin(gAng));
    let shardPhase = dot(H1, gShard) * 2.6 + dot(V, gShard) * 1.1 + cellRnd2 * 0.85;
    let shardCol = diffractionSpectrum(shardPhase);

    let thresh = cellRnd2 * 0.46;
    let shardReveal = smoothstep(thresh, thresh + 0.32, max(bandWide * 0.85, sBand.y));
    let mirrorFlash = pow(sBand.x, 1.50);

    let aaEdge = max(uvGrad * 22.0, 0.018);
    let interior = smoothstep(0.015, 0.015 + aaEdge, edgeDist);
    let crackRim = smoothstep(0.058 + aaEdge, 0.012, edgeDist) * (bandWide * 0.55 + bandCore * 0.65);

    let peakWhite = vec3f(1.0, 0.99, 0.98) * pow(sBand.x, 2.4) * 0.95;
    patternLight =
      (shardCol * (0.24 + mirrorFlash * 1.80) + peakWhite) * shardReveal * interior +
      (shardCol * 0.65 + vec3f(0.65)) * crackRim * 0.55;
  } else {
    // --- PATTERN 3: ETCHED (Embossed concentric guilloché fingerprint relief) ---
    let eps = max(uvGrad * 0.65, 0.00055);
    let hC = etchedHeight(cardUV, isBack);
    let hX = etchedHeight(cardUV + vec2f(eps, 0.0), isBack);
    let hY = etchedHeight(cardUV + vec2f(0.0, eps), isBack);
    let grad = vec2f(hX - hC, hY - hC) / eps;

    let nyquistFade = smoothstep(0.007, 0.0014, uvGrad);
    let nEtched = normalize(N_card + (T * grad.x + B * grad.y) * (-0.0016 * nyquistFade));
    let eBand = evalStudioLightBand(hitW, reflect(-V, nEtched), cardTilt);

    let ridgeDir = normalize(T * (grad.x + 1e-4) + B * (grad.y + 1e-4));
    let etchPhase = opd + dot(H1, ridgeDir) * 0.78 + hC * 0.08;
    let etchCol = diffractionSpectrum(etchPhase);

    let ridgeMask = smoothstep(-0.35, 0.95, hC) * 0.45 + 0.55;
    let eFlash = pow(eBand.x, 1.45);
    let ePeak = vec3f(1.0, 0.99, 0.98) * pow(eBand.x, 2.4) * 0.72;
    patternLight = (etchCol * (eBand.y * 0.45 + eFlash * 1.65) + ePeak) * ridgeMask;
  }

  // Fine pinpoint sparkle dust emerging strictly inside the sweeping reflection band
  let sparkGrid = vec2f(92.0, 128.8);
  let spCell = floor(holoUV * sparkGrid);
  let spLocal = fract(holoUV * sparkGrid);
  let spRnd = hash22(spCell + faceSeed + vec2f(91.3, 41.7));
  let spTilt = (spRnd - vec2f(0.5)) * 0.36;
  let nSpark = normalize(N_card + T * spTilt.x + B * spTilt.y);
  let spBand = evalStudioLightBand(hitW, reflect(-V, nSpark), cardTilt);
  let spReveal = smoothstep(spRnd.x * 0.55, spRnd.x * 0.55 + 0.28, bandWide);
  let spDot = smoothstep(0.40, 0.06, length(spLocal - (0.24 + spRnd * 0.52)));
  let spFade = smoothstep(0.0055, 0.0012, uvGrad);
  let microDust =
    (diffractionSpectrum(opd + spRnd.y * 0.9) * 0.72 + vec3f(0.65)) *
    pow(spBand.x, 1.7) * spReveal * spDot * spFade * 1.15;

  // =========================================================================
  // 6. CLEAN LAYERED COMPOSITION (Obsidian Ink + Localized Foil + Clear-Coat)
  // =========================================================================
  let diffuseLight = 0.80 + 0.26 * NdotL1 + 0.10 * NdotL2;
  let artLum = dot(art.rgb, vec3f(0.2126, 0.7152, 0.0722));

  // Keep bright typography razor-sharp even in Reverse Holo by gently attenuating
  // foil overlay right over bright printed ink
  let inkKeep = smoothstep(0.32, 0.78, artLum);
  let foilCoverage = holoRegion * mix(1.0, 0.22, inkKeep);

  var faceColor = art.rgb * diffuseLight;
  // Deepen unlit holo substrate slightly while tilted for rich obsidian-to-prism contrast
  faceColor *= mix(1.0, 0.84, foilCoverage * cardTilt * (1.0 - bandWide * 0.5));
  faceColor += (baseFoil + patternLight * 0.95 + microDust) * foilCoverage;

  // Hot-stamped metallic silver/holo foil accents (only ignite when tilted)
  let stampSheen =
    mix(vec3f(0.84, 0.88, 0.96), diffractionSpectrum(opd * 1.1 + 0.2), 0.50) *
    (bandWide * 0.52 + pow(bandCore, 1.8) * 1.20);
  faceColor += stampSheen * foilStamp;

  // Crisp glossy laminate clear-coat sheen sweeping across the tilted card
  let coatFresnel = fresnelSchlick(NdotV, vec3f(0.04)).r;
  let coatGlare =
    vec3f(1.0, 0.995, 0.99) * (pow(bandCore, 3.0) * 0.26 + bandWide * 0.04) +
    vec3f(0.88, 0.92, 1.0) * coatFresnel * (0.04 + bandWide * 0.30);
  faceColor += coatGlare;

  // =========================================================================
  // 7. REAL 3D METALLIC CARD EDGE / BEVEL SHADING
  // =========================================================================
  let edgeAngle = atan2(pHitL.y, pHitL.x);
  let edgeSpec1 = ggxDistribution(max(dot(baseN, H1), 0.0), 0.18) * 0.34;
  let edgeSpec2 = ggxDistribution(max(dot(baseN, H2), 0.0), 0.22) * 0.22;
  let coreLine = smoothstep(0.0045, 0.0005, abs(pHitL.z));
  let edgeIridescence = diffractionSpectrum(edgeAngle / TAU + dot(H1, baseN) * 1.4);
  let edgeBase = mix(vec3f(0.11, 0.13, 0.18), vec3f(0.65, 0.70, 0.78), coreLine * 0.65);
  let edgeColor =
    edgeBase * (0.38 + (edgeSpec1 + edgeSpec2) * 0.5) +
    mix(vec3f(0.95, 0.97, 1.0), edgeIridescence, 0.45 + coreLine * 0.30) *
      (edgeSpec1 + edgeSpec2 + fresnelSchlick(max(dot(baseN, V), 0.0), vec3f(0.22)).r * 0.18);

  var color = mix(edgeColor, faceColor, faceWeight);

  // Calibrated linear tone map -> sRGB output
  color = pbrNeutralToneMap(color);
  color = linearToSrgb(color);

  // Premultiplied alpha composite over subtle grounding shadow
  let outRgb = color * cardAlpha;
  let outAlpha = clamp(cardAlpha + shadowAlpha * (1.0 - cardAlpha), 0.0, 1.0);
  return vec4f(outRgb, outAlpha);
}
`

function drawSixPointAsterisk(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  thicknessRatio = 0.24,
) {
  const halfThick = radius * thicknessRatio
  const cornerR = radius * 0.09
  ctx.save()
  ctx.translate(cx, cy)
  for (let i = 0; i < 3; i++) {
    ctx.save()
    ctx.rotate((i * Math.PI) / 3)
    ctx.beginPath()
    ctx.roundRect(-halfThick, -radius, halfThick * 2, radius * 2, cornerR)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

function buildFrontTextures(posterImg: ImageBitmap | null): {
  art: HTMLCanvasElement
  mask: HTMLCanvasElement
} {
  const art = document.createElement('canvas')
  art.width = TEX_W
  art.height = TEX_H
  const ctx = art.getContext('2d')!

  const mask = document.createElement('canvas')
  mask.width = TEX_W
  mask.height = TEX_H
  const mctx = mask.getContext('2d')!

  // Deep obsidian fallback base while poster loads
  const bgGrad = ctx.createLinearGradient(0, 0, TEX_W, TEX_H)
  bgGrad.addColorStop(0, '#11141d')
  bgGrad.addColorStop(0.5, '#090b10')
  bgGrad.addColorStop(1, '#141824')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, TEX_W, TEX_H)

  if (posterImg) {
    // Full-bleed cover fit of the editorial portrait poster
    const scale = Math.max(TEX_W / posterImg.width, TEX_H / posterImg.height)
    const drawW = posterImg.width * scale
    const drawH = posterImg.height * scale
    const dx = (TEX_W - drawW) * 0.5
    const dy = (TEX_H - drawH) * 0.5
    ctx.drawImage(posterImg, dx, dy, drawW, drawH)

    // Subtle dark vignette frame so edge bevels blend cleanly
    const vig = ctx.createRadialGradient(
      TEX_W * 0.5,
      TEX_H * 0.48,
      TEX_W * 0.32,
      TEX_W * 0.5,
      TEX_H * 0.5,
      TEX_H * 0.65,
    )
    vig.addColorStop(0, 'rgba(0,0,0,0)')
    vig.addColorStop(1, 'rgba(4,6,12,0.28)')
    ctx.fillStyle = vig
    ctx.fillRect(0, 0, TEX_W, TEX_H)

    // Derive smart holographic foil mask directly from poster pixels:
    // R = HOLO (vivid foil on dark backdrop, jacket, visor & poster graphics; softer on warm skin)
    // G = REVERSE HOLO (rich full-poster diffraction with stronger outer graphic border)
    // B = Hot-stamped metallic foil on bright crisp typography ("05 // SIGNAL", prism, crosshairs)
    const srcData = ctx.getImageData(0, 0, TEX_W, TEX_H)
    const maskImg = mctx.createImageData(TEX_W, TEX_H)
    const src = srcData.data
    const dst = maskImg.data

    for (let y = 0; y < TEX_H; y++) {
      const ny = y / TEX_H
      for (let x = 0; x < TEX_W; x++) {
        const nx = x / TEX_W
        const i = (y * TEX_W + x) * 4
        const r = src[i]
        const g = src[i + 1]
        const b = src[i + 2]
        const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b

        // Detect warm skin midtones near the face region so the portrait stays natural in HOLO mode
        const inFaceZone =
          nx > 0.24 && nx < 0.74 && ny > 0.22 && ny < 0.62 ? 1 : 0
        const warmDelta = r - b
        const isSkin =
          inFaceZone && r > 85 && g > 55 && warmDelta > 22 && lum < 215 ? 1 : 0

        // Bright crisp poster ink (headline, prism, crosshairs, visor glints)
        const isBrightInk = lum > 195 && Math.abs(r - b) < 42

        // Outer poster border zone for Reverse Holo emphasis
        const edgeDist = Math.min(nx, 1 - nx, ny, 1 - ny)
        const inBorder = edgeDist < 0.095

        // R: HOLO mode foil strength
        const holoR = isSkin ? 55 : isBrightInk ? 110 : 250
        // G: REVERSE HOLO mode foil strength
        const revG = inBorder ? 255 : isSkin ? 130 : 210
        // B: Hot-stamped metallic silver/holo foil accents
        const stampB = isBrightInk ? 245 : 0

        dst[i] = holoR
        dst[i + 1] = revG
        dst[i + 2] = stampB
        dst[i + 3] = 255
      }
    }
    mctx.putImageData(maskImg, 0, 0)
  } else {
    mctx.fillStyle = 'rgb(240, 220, 0)'
    mctx.fillRect(0, 0, TEX_W, TEX_H)
  }

  // Crisp subtle outer metallic card border hairline
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'
  ctx.lineWidth = 2.4
  ctx.beginPath()
  ctx.roundRect(22, 22, TEX_W - 44, TEX_H - 44, 44)
  ctx.stroke()

  mctx.strokeStyle = 'rgb(255, 255, 220)'
  mctx.lineWidth = 8
  mctx.beginPath()
  mctx.roundRect(22, 22, TEX_W - 44, TEX_H - 44, 44)
  mctx.stroke()

  return { art, mask }
}

function buildBackTextures(): {
  art: HTMLCanvasElement
  mask: HTMLCanvasElement
} {
  const art = document.createElement('canvas')
  art.width = TEX_W
  art.height = TEX_H
  const ctx = art.getContext('2d')!

  const mask = document.createElement('canvas')
  mask.width = TEX_W
  mask.height = TEX_H
  const mctx = mask.getContext('2d')!

  // Back mask: G = outer card (Reverse Holo), R = magnetic stripe + seal (Holo)
  mctx.fillStyle = 'rgb(0, 225, 0)'
  mctx.fillRect(0, 0, TEX_W, TEX_H)

  const bgGrad = ctx.createLinearGradient(0, 0, TEX_W, TEX_H)
  bgGrad.addColorStop(0, '#11141c')
  bgGrad.addColorStop(0.5, '#090a10')
  bgGrad.addColorStop(1, '#141822')
  ctx.fillStyle = bgGrad
  ctx.fillRect(0, 0, TEX_W, TEX_H)

  // Inner hairline bezel
  ctx.strokeStyle = 'rgba(255,255,255,0.20)'
  ctx.lineWidth = 2.6
  ctx.beginPath()
  ctx.roundRect(26, 26, TEX_W - 52, TEX_H - 52, 44)
  ctx.stroke()

  mctx.strokeStyle = 'rgb(0, 255, 220)'
  mctx.lineWidth = 10
  mctx.beginPath()
  mctx.roundRect(26, 26, TEX_W - 52, TEX_H - 52, 44)
  mctx.stroke()

  // Brushed holographic magnetic stripe
  ctx.fillStyle = '#1b202e'
  ctx.fillRect(28, 132, TEX_W - 56, 146)
  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  ctx.fillRect(28, 132, TEX_W - 56, 2.5)
  ctx.fillRect(28, 276, TEX_W - 56, 2.5)

  mctx.fillStyle = 'rgb(255, 255, 160)'
  mctx.fillRect(28, 132, TEX_W - 56, 146)

  // Clean spec rows
  const rows: Array<[string, string]> = [
    ['HANDLE', '@KIRDES'],
    ['REGION', 'FRANCE · UTC+1'],
    ['FOCUS', 'WEBGPU / UI'],
    ['SITE', 'KIRDES.DEV'],
    ['SERIES', 'LAB // 2026'],
  ]

  let y = 434
  for (const [k, v] of rows) {
    ctx.font = "500 27px 'Geist Mono Variable', ui-monospace, monospace"
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    ctx.fillStyle = 'rgba(230, 236, 248, 0.48)'
    ctx.fillText(k, 74, y)

    ctx.textAlign = 'right'
    ctx.fillStyle = 'rgba(248, 250, 255, 0.94)'
    ctx.fillText(v, TEX_W - 74, y)

    ctx.fillStyle = 'rgba(255,255,255,0.14)'
    ctx.fillRect(74, y + 48, TEX_W - 148, 2)
    y += 104
  }

  // Holographic authenticity seal (bottom-right)
  const sealS = 192
  const sealX = TEX_W - 74 - sealS
  const sealY = 1054
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(sealX, sealY, sealS, sealS, 20)
  ctx.fillStyle = '#202638'
  ctx.fill()
  ctx.strokeStyle = 'rgba(255,255,255,0.38)'
  ctx.lineWidth = 2.6
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  drawSixPointAsterisk(ctx, sealX + sealS * 0.5, sealY + sealS * 0.5, 42, 0.25)
  ctx.restore()

  mctx.save()
  mctx.beginPath()
  mctx.roundRect(sealX, sealY, sealS, sealS, 20)
  mctx.fillStyle = 'rgb(255, 255, 220)'
  mctx.fill()
  mctx.restore()

  // Crisp barcode (bottom-left)
  const barPattern = [
    6, 4, 12, 4, 8, 4, 4, 12, 8, 4, 8, 12, 4, 4, 8, 4, 12, 8, 4, 8, 4, 12,
  ]
  let bx = 74
  ctx.fillStyle = 'rgba(240, 246, 255, 0.80)'
  for (const bw of barPattern) {
    ctx.fillRect(bx, 1076, bw, 112)
    bx += bw + 7.5
  }

  ctx.textAlign = 'left'
  ctx.fillStyle = 'rgba(230, 236, 248, 0.52)'
  ctx.font = "500 24px 'Geist Mono Variable', ui-monospace, monospace"
  ctx.fillText('17708101985 // AUTH', 74, 1232)

  return { art, mask }
}

/**
 * Generates and uploads a full mipmap pyramid for crisp, alias-free rendering
 * at any viewing angle or display pixel ratio.
 */
function uploadCanvasWithMipmaps(
  device: GPUDevice,
  texture: GPUTexture,
  source: HTMLCanvasElement,
  mipLevels: number,
) {
  let current = source
  let w = source.width
  let h = source.height

  for (let level = 0; level < mipLevels; level++) {
    device.queue.copyExternalImageToTexture(
      { source: current },
      { texture, mipLevel: level },
      [w, h],
    )
    if (level + 1 >= mipLevels) break

    const nextW = Math.max(1, w >> 1)
    const nextH = Math.max(1, h >> 1)
    const down = document.createElement('canvas')
    down.width = nextW
    down.height = nextH
    const dctx = down.getContext('2d')!
    dctx.imageSmoothingEnabled = true
    dctx.imageSmoothingQuality = 'high'
    dctx.drawImage(current, 0, 0, nextW, nextH)
    current = down
    w = nextW
    h = nextH
  }
}

export function HolographicCard() {
  const [styleIdx, setStyleIdx] = useState(0)
  const [patternIdx, setPatternIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [unsupported, setUnsupported] = useState(false)

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const controlRef = useRef({
    styleIndex: 0,
    patternIndex: 0,
    flipped: false,
  })
  controlRef.current.styleIndex = HOLO_STYLES[styleIdx].styleIndex
  controlRef.current.patternIndex = HOLO_PATTERNS[patternIdx].patternIndex
  controlRef.current.flipped = flipped

  const toggleFlip = () => {
    setFlipped((prev) => {
      const next = !prev
      vhsAudio.playClick(next ? 780 : 620)
      return next
    })
  }

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let disposed = false
    let rafId = 0
    let cleanup: (() => void) | null = null
    let root: Awaited<ReturnType<typeof tgpu.init>> | null = null

    const init = async () => {
      if (!('gpu' in navigator)) {
        setUnsupported(true)
        return
      }

      try {
        root = await tgpu.init()
      } catch {
        setUnsupported(true)
        return
      }
      if (disposed) {
        root.destroy()
        return
      }

      const device = root.device
      const context = canvas.getContext('webgpu')
      if (!context) {
        setUnsupported(true)
        root.destroy()
        return
      }

      const format = navigator.gpu.getPreferredCanvasFormat()
      context.configure({
        device,
        format,
        alphaMode: 'premultiplied',
      })

      const uniformBuffer = root.createBuffer(HoloUniforms).$usage('uniform')
      const sampler = device.createSampler({
        magFilter: 'linear',
        minFilter: 'linear',
        mipmapFilter: 'linear',
        maxAnisotropy: 8,
        addressModeU: 'clamp-to-edge',
        addressModeV: 'clamp-to-edge',
      })

      const makeTexture = (texFormat: GPUTextureFormat) =>
        device.createTexture({
          size: [TEX_W, TEX_H],
          mipLevelCount: MIP_LEVELS,
          format: texFormat,
          usage:
            GPUTextureUsage.TEXTURE_BINDING |
            GPUTextureUsage.COPY_DST |
            GPUTextureUsage.RENDER_ATTACHMENT,
        })

      const frontArtTex = makeTexture('rgba8unorm-srgb')
      const frontMaskTex = makeTexture('rgba8unorm')
      const backArtTex = makeTexture('rgba8unorm-srgb')
      const backMaskTex = makeTexture('rgba8unorm')

      let posterBitmap: ImageBitmap | null = null
      const uploadCardTextures = () => {
        const front = buildFrontTextures(posterBitmap)
        const back = buildBackTextures()
        uploadCanvasWithMipmaps(device, frontArtTex, front.art, MIP_LEVELS)
        uploadCanvasWithMipmaps(device, frontMaskTex, front.mask, MIP_LEVELS)
        uploadCanvasWithMipmaps(device, backArtTex, back.art, MIP_LEVELS)
        uploadCanvasWithMipmaps(device, backMaskTex, back.mask, MIP_LEVELS)
      }

      uploadCardTextures()

      void fetch(FRONT_POSTER_URL)
        .then((res) => (res.ok ? res.blob() : null))
        .then((blob) => (blob ? createImageBitmap(blob) : null))
        .then((bmp) => {
          if (!bmp) return
          if (disposed) {
            bmp.close()
            return
          }
          posterBitmap = bmp
          uploadCardTextures()
        })
        .catch(() => {})

      if ('fonts' in document) {
        void Promise.allSettled([
          document.fonts.load("600 54px 'Switzer'"),
          document.fonts.load("500 26px 'Geist Mono Variable'"),
          document.fonts.ready,
        ]).then(() => {
          if (!disposed) uploadCardTextures()
        })
      }

      const module = device.createShaderModule({ code: HOLO_CARD_WGSL })
      const pipeline = device.createRenderPipeline({
        layout: 'auto',
        vertex: { module, entryPoint: 'vsMain' },
        fragment: {
          module,
          entryPoint: 'fsMain',
          targets: [{ format }],
        },
        primitive: { topology: 'triangle-list' },
      })

      const bindGroup = device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: root.unwrap(uniformBuffer) } },
          { binding: 1, resource: sampler },
          { binding: 2, resource: frontArtTex.createView() },
          { binding: 3, resource: frontMaskTex.createView() },
          { binding: 4, resource: backArtTex.createView() },
          { binding: 5, resource: backMaskTex.createView() },
        ],
      })

      let width = 1
      let height = 1
      const getCamZ = () => {
        const aspect = width / Math.max(1, height)
        return Math.max(
          BASE_CAM_Z,
          BASE_CAM_Z * (MIN_FIT_ASPECT / Math.max(aspect, 0.4)),
        )
      }

      const resize = () => {
        const rect = canvas.getBoundingClientRect()
        const dpr = Math.min(window.devicePixelRatio || 1, 2)
        width = Math.max(1, rect.width)
        height = Math.max(1, rect.height)
        const pxW = Math.max(1, Math.round(width * dpr))
        const pxH = Math.max(1, Math.round(height * dpr))
        if (canvas.width !== pxW || canvas.height !== pxH) {
          canvas.width = pxW
          canvas.height = pxH
        }
      }
      resize()

      const resizeObserver = new ResizeObserver(resize)
      resizeObserver.observe(canvas)

      const reducedMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      )

      const s = {
        rx: 0,
        ry: 0,
        vx: 0,
        vy: 0,
        flipAngle: 0,
        flipVel: 0,
        targetRx: 0,
        targetRy: 0,
        hoverStrength: 0,
        targetHover: 0,
        hovering: false,
        draggingTouch: false,
        suppressNextClick: false,
        downX: 0,
        downY: 0,
        movedDist: 0,
        idleTime: 0,
      }

      const getCardLocalCoords = (
        clientX: number,
        clientY: number,
        pad = 1.0,
      ) => {
        const rect = canvas.getBoundingClientRect()
        if (rect.width <= 0 || rect.height <= 0) return null
        const camZ = getCamZ()
        const scale = FOCAL_LEN / camZ
        const halfW = rect.height * (CARD_HALF_W * scale) * pad
        const halfH = rect.height * (CARD_HALF_H * scale) * pad
        const cx = rect.left + rect.width * 0.5
        const cy = rect.top + rect.height * 0.5
        const nx = (clientX - cx) / Math.max(1, halfW)
        const ny = (clientY - cy) / Math.max(1, halfH)
        const rx = Math.max(0, Math.abs(nx) - (1 - CARD_CORNER_R / CARD_HALF_W))
        const ry = Math.max(0, Math.abs(ny) - (1 - CARD_CORNER_R / CARD_HALF_H))
        const inside =
          Math.abs(nx) <= 1 &&
          Math.abs(ny) <= 1 &&
          Math.hypot(rx * CARD_HALF_W, ry * CARD_HALF_H) <= CARD_CORNER_R + 0.02
        return {
          nx: Math.max(-1, Math.min(1, nx)),
          ny: Math.max(-1, Math.min(1, ny)),
          inside,
        }
      }

      const applyPointerTilt = (nx: number, ny: number) => {
        s.targetRy = nx * MAX_TILT_Y
        s.targetRx = ny * MAX_TILT_X
      }

      const onPointerDown = (e: PointerEvent) => {
        const hit = getCardLocalCoords(e.clientX, e.clientY, 1.05)
        s.downX = e.clientX
        s.downY = e.clientY
        s.movedDist = 0
        s.suppressNextClick = false
        if (e.pointerType !== 'mouse' && hit?.inside) {
          s.draggingTouch = true
          s.hovering = true
          s.targetHover = 1
          applyPointerTilt(hit.nx, hit.ny)
          canvas.setPointerCapture(e.pointerId)
        }
      }

      const onPointerMove = (e: PointerEvent) => {
        if (s.draggingTouch) {
          s.movedDist = Math.max(
            s.movedDist,
            Math.hypot(e.clientX - s.downX, e.clientY - s.downY),
          )
          const hit = getCardLocalCoords(e.clientX, e.clientY, 1.15)
          if (hit) {
            applyPointerTilt(hit.nx, hit.ny)
          }
          return
        }

        const hit = getCardLocalCoords(
          e.clientX,
          e.clientY,
          s.hovering ? 1.1 : 1.0,
        )
        if (!hit || !hit.inside) {
          s.hovering = false
          s.targetHover = 0
          canvas.style.cursor = 'default'
          return
        }
        s.hovering = true
        s.targetHover = 1
        applyPointerTilt(hit.nx, hit.ny)
        canvas.style.cursor = 'pointer'
      }

      const onPointerUp = (e: PointerEvent) => {
        if (s.draggingTouch) {
          s.draggingTouch = false
          s.hovering = false
          s.targetHover = 0
          if (canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId)
          }
          if (s.movedDist < 10) {
            s.suppressNextClick = true
            toggleFlip()
          }
        }
      }

      const onPointerCancel = (e: PointerEvent) => {
        if (s.draggingTouch) {
          s.draggingTouch = false
          s.hovering = false
          s.targetHover = 0
          if (canvas.hasPointerCapture(e.pointerId)) {
            canvas.releasePointerCapture(e.pointerId)
          }
        }
      }

      const onPointerLeave = () => {
        if (s.draggingTouch) return
        s.hovering = false
        s.targetHover = 0
        canvas.style.cursor = 'default'
      }

      const onClick = (e: MouseEvent) => {
        if (s.suppressNextClick) {
          s.suppressNextClick = false
          return
        }
        if (s.movedDist >= 10) return
        const hit = getCardLocalCoords(e.clientX, e.clientY, 1.04)
        if (!hit || !hit.inside) return
        toggleFlip()
      }

      canvas.addEventListener('pointerdown', onPointerDown)
      canvas.addEventListener('pointermove', onPointerMove, { passive: true })
      canvas.addEventListener('pointerup', onPointerUp)
      canvas.addEventListener('pointercancel', onPointerCancel)
      canvas.addEventListener('pointerleave', onPointerLeave, { passive: true })
      canvas.addEventListener('click', onClick)

      cleanup = () => {
        resizeObserver.disconnect()
        canvas.removeEventListener('pointerdown', onPointerDown)
        canvas.removeEventListener('pointermove', onPointerMove)
        canvas.removeEventListener('pointerup', onPointerUp)
        canvas.removeEventListener('pointercancel', onPointerCancel)
        canvas.removeEventListener('pointerleave', onPointerLeave)
        canvas.removeEventListener('click', onClick)
        frontArtTex.destroy()
        frontMaskTex.destroy()
        backArtTex.destroy()
        backMaskTex.destroy()
        posterBitmap?.close()
        posterBitmap = null
      }

      let lastNow = performance.now()
      const frame = (now: number) => {
        if (disposed) return
        rafId = window.requestAnimationFrame(frame)
        if (document.hidden && !isLabCaptureActive()) return

        const dt = Math.min(0.032, Math.max(0.001, (now - lastNow) / 1000))
        lastNow = now

        const paused =
          document.documentElement.dataset.vhs === 'paused' &&
          !isLabCaptureActive()

        if (!paused) {
          if (!s.hovering) {
            if (isLabCaptureActive() && !reducedMotion.matches) {
              s.idleTime += dt
              s.targetRx = Math.sin(s.idleTime * 1.15) * 0.28
              s.targetRy = Math.sin(s.idleTime * 0.62) * 0.36
              s.targetHover = 1
            } else {
              // Calm, composed rest pose (no fidgety idle wobble); the soft studio
              // light band catches the upper-left corner until you tilt or flip it.
              s.targetRx = 0
              s.targetRy = 0
              s.targetHover = 0
            }
          }

          const targetFlip = controlRef.current.flipped ? Math.PI : 0

          if (reducedMotion.matches) {
            s.rx = s.targetRx
            s.ry = s.targetRy
            s.flipAngle = targetFlip
            s.hoverStrength = s.targetHover
          } else {
            const ax = (s.targetRx - s.rx) * SPRING_K - s.vx * SPRING_D
            const ay = (s.targetRy - s.ry) * SPRING_K - s.vy * SPRING_D
            s.vx += ax * dt
            s.vy += ay * dt
            s.rx += s.vx * dt
            s.ry += s.vy * dt

            const af = (targetFlip - s.flipAngle) * 145 - s.flipVel * 16
            s.flipVel += af * dt
            s.flipAngle += s.flipVel * dt

            s.hoverStrength +=
              (s.targetHover - s.hoverStrength) * Math.min(1, dt * 6)
          }
        }

        const flipLift =
          Math.sin(Math.min(Math.PI, Math.max(0, s.flipAngle))) * 0.14

        uniformBuffer.write({
          res: d.vec4f(
            canvas.width,
            canvas.height,
            width / Math.max(1, height),
            s.idleTime,
          ),
          angles: d.vec4f(
            s.rx,
            s.ry,
            s.flipAngle,
            controlRef.current.styleIndex,
          ),
          foil: d.vec4f(
            controlRef.current.patternIndex,
            getCamZ(),
            flipLift,
            s.hoverStrength,
          ),
        })

        const encoder = device.createCommandEncoder()
        const pass = encoder.beginRenderPass({
          colorAttachments: [
            {
              view: context.getCurrentTexture().createView(),
              clearValue: { r: 0, g: 0, b: 0, a: 0 },
              loadOp: 'clear',
              storeOp: 'store',
            },
          ],
        })
        pass.setPipeline(pipeline)
        pass.setBindGroup(0, bindGroup)
        pass.draw(3)
        pass.end()
        device.queue.submit([encoder.finish()])
        notifyLabCanvasFrame(canvas)
      }

      rafId = window.requestAnimationFrame(frame)
    }

    void init()

    return () => {
      disposed = true
      if (rafId) window.cancelAnimationFrame(rafId)
      cleanup?.()
      root?.destroy()
    }
  }, [])

  return (
    <LabStage
      ariaLabel="WebGPU Holographic Collector Card experiment"
      controls={
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 rounded-xl border border-foreground/10 bg-background/55 px-3.5 py-2 text-3xs uppercase tracking-[0.18em] backdrop-blur-[2px]">
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
            {HOLO_STYLES.map((st, i) => (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  setStyleIdx(i)
                  vhsAudio.playClick(860 + i * 70)
                }}
                className={[
                  'hover:animate-vhs-glitch cursor-pointer transition-colors',
                  styleIdx === i
                    ? 'text-foreground'
                    : 'text-foreground/40 hover:text-foreground',
                ].join(' ')}
              >
                {styleIdx === i ? `[${st.label}]` : st.label}
              </button>
            ))}
          </div>
          <span
            aria-hidden="true"
            className="hidden text-foreground/20 sm:inline"
          >
            |
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
            {HOLO_PATTERNS.map((p, i) => (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setPatternIdx(i)
                  vhsAudio.playClick(760 + i * 60)
                }}
                className={[
                  'hover:animate-vhs-glitch cursor-pointer transition-colors',
                  patternIdx === i
                    ? 'text-foreground'
                    : 'text-foreground/40 hover:text-foreground',
                ].join(' ')}
              >
                {patternIdx === i ? `[${p.label}]` : p.label}
              </button>
            ))}
          </div>
          <span aria-hidden="true" className="text-foreground/20">
            /
          </span>
          <button
            type="button"
            onClick={toggleFlip}
            className="hover:animate-vhs-glitch cursor-pointer text-foreground/60 transition-colors hover:text-foreground"
          >
            {flipped ? 'FRONT ↺' : 'FLIP ↻'}
          </button>
        </div>
      }
    >
      {unsupported ? (
        <p className="px-6 text-center text-2xs uppercase tracking-[0.2em] text-foreground/50">
          WEBGPU REQUIRED FOR OPTICAL SHADER
        </p>
      ) : (
        <canvas
          ref={canvasRef}
          aria-label="Interactive WebGPU holographic collector card — hover or drag to tilt, click or tap to flip"
          className="h-full w-full touch-none"
        />
      )}
    </LabStage>
  )
}
