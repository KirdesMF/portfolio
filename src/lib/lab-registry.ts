// Swap to your Cloudflare R2 custom domain (e.g. 'https://media.kirdes.dev/lab') once ready
export const LAB_MEDIA_BASE = '/lab'

export interface LabExperiment {
  slug: string
  index: string
  title: string
  year: string
  tags: ReadonlyArray<string>
  summaryEn: string
  summaryFr: string
  videoUrl: string
  posterUrl: string
}

export const LAB_EXPERIMENTS: ReadonlyArray<LabExperiment> = [
  {
    slug: 'sine-type',
    index: '01',
    title: 'SINE TYPE',
    year: '2026',
    tags: ['WebGPU', 'Typography', 'Shader'],
    summaryEn:
      'Interactive typography bent along real-time sine waves in WebGPU.',
    summaryFr:
      'Typographie interactive déformée le long d’ondes sinusoïdales en temps réel en WebGPU.',
    videoUrl: `${LAB_MEDIA_BASE}/sine-type.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/sine-type.webp`,
  },
  {
    slug: 'elastic-trails',
    index: '02',
    title: 'ELASTIC TRAILS',
    year: '2026',
    tags: ['SVG', 'Spring Physics', 'Motion'],
    summaryEn:
      'Interactive SVG bars that stretch with spring-driven elastic trails on pointer contact.',
    summaryFr:
      'Barres SVG interactives qui s’étirent avec des traînées élastiques à ressorts au survol.',
    videoUrl: `${LAB_MEDIA_BASE}/elastic-trails.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/elastic-trails.webp`,
  },
  {
    slug: 'liquid-glass',
    index: '03',
    title: 'LIQUID GLASS',
    year: '2026',
    tags: ['Accessibility', '@ui-sdk/react', 'SVG Optics'],
    summaryEn:
      'Accessible @ui-sdk/react slider with a macOS-inspired SVG optical glass refraction thumb.',
    summaryFr:
      'Slider accessible @ui-sdk/react avec curseur en verre optique réfractif inspiré de macOS.',
    videoUrl: `${LAB_MEDIA_BASE}/liquid-glass.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/liquid-glass.webp`,
  },
  {
    slug: 'orbital-type',
    index: '04',
    title: 'ORBITAL TYPE',
    year: '2026',
    tags: ['WebGPU', 'Typography', 'Shader'],
    summaryEn:
      'Concentric rotating typography rings with staggered radial scale waves rendered in WebGPU.',
    summaryFr:
      'Anneaux typographiques concentriques en rotation avec ondes d’échelle radiales décalées en WebGPU.',
    videoUrl: `${LAB_MEDIA_BASE}/orbital-type.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/orbital-type.webp`,
  },
  {
    slug: 'holographic-card',
    index: '05',
    title: 'HOLOGRAPHIC CARD',
    year: '2026',
    tags: ['WebGPU', 'Shader', 'Pixel Foil'],
    summaryEn:
      'WebGPU double-sided studio pass with physical diffraction grating iridescence and micro-facet pixel-square glitter holo.',
    summaryFr:
      'Badge studio WebGPU recto-verso avec diffraction holographique physique et paillettes pixel-foil à micro-facettes.',
    videoUrl: `${LAB_MEDIA_BASE}/holographic-card.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/holographic-card.webp`,
  },
  {
    slug: 'parallax-card',
    index: '06',
    title: '2.5D PARALLAX CARD',
    year: '2026',
    tags: ['TypeGPU', 'WebGPU', '2.5D Parallax'],
    summaryEn:
      'Interactive TypeGPU 2.5D multi-plane holographic card built from 4 Nano Banana RGBA layers with real-time ray-plane depth, exploded 3D stack view, and diffraction foil.',
    summaryFr:
      'Carte holographique 2.5D interactive en TypeGPU construite à partir de 4 calques RGBA Nano Banana avec profondeur rayon-plan en temps réel, vue éclatée 3D et diffraction.',
    videoUrl: `${LAB_MEDIA_BASE}/parallax-card.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/parallax-card.webp`,
  },
  {
    slug: 'rotary-dial',
    index: '07',
    title: 'ROTARY DETENT DIAL',
    year: '2026',
    tags: ['UI/UX', 'SVG', 'Spring Physics'],
    summaryEn:
      'Hardware-inspired rotary encoder with magnetic detents, momentum inertia, Shift micro-precision, and mechanical audio ticks.',
    summaryFr:
      'Encodeur rotatif inspiré du matériel audio avec crans magnétiques, inertie, micro-précision Shift et clics mécaniques.',
    videoUrl: `${LAB_MEDIA_BASE}/rotary-dial.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/rotary-dial.webp`,
  },
  {
    slug: 'action-island',
    index: '08',
    title: 'ACTION ISLAND',
    year: '2026',
    tags: ['UI/UX', 'Spring Physics', 'Micro-Interaction'],
    summaryEn:
      'Morphing command pill with spring-interpolated geometry across async deploy, live recording, elastic hold-to-confirm, and undo states.',
    summaryFr:
      'Pilule d’action morphing à géométrie pilotée par ressorts : déploiement asynchrone, enregistrement, maintien élastique et annulation.',
    videoUrl: `${LAB_MEDIA_BASE}/action-island.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/action-island.webp`,
  },
]

export function getLabExperiment(slug: string): LabExperiment | undefined {
  return LAB_EXPERIMENTS.find((item) => item.slug === slug)
}
