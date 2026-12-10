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
]

export function getLabExperiment(slug: string): LabExperiment | undefined {
  return LAB_EXPERIMENTS.find((item) => item.slug === slug)
}
