// Swap to your Cloudflare R2 custom domain (e.g. 'https://media.kirdes.me/lab') once ready
export const LAB_MEDIA_BASE = '/lab'

export interface LabExperiment {
  slug: string
  index: string
  title: string
  year: string
  summaryEn: string
  summaryFr: string
  videoUrl: string
  posterUrl: string
}

export const LAB_EXPERIMENTS: ReadonlyArray<LabExperiment> = [
  {
    slug: 'reaction-diffusion',
    index: '01',
    title: 'REACTION DIFFUSION',
    year: '2026',
    summaryEn: 'Interactive Gray-Scott Turing patterns simulated in WebGPU.',
    summaryFr: 'Motifs de Turing Gray-Scott interactifs simulés en WebGPU.',
    videoUrl: `${LAB_MEDIA_BASE}/reaction-diffusion.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/reaction-diffusion.webp`,
  },
  {
    slug: 'phosphor-flow',
    index: '02',
    title: 'PHOSPHOR FLOW',
    year: '2026',
    summaryEn:
      'Interactive particle curl-noise flow field with phosphor trails and vortex wells.',
    summaryFr:
      'Champ de particules curl-noise interactif avec traînées phosphore et vortex.',
    videoUrl: `${LAB_MEDIA_BASE}/phosphor-flow.mp4`,
    posterUrl: `${LAB_MEDIA_BASE}/phosphor-flow.webp`,
  },
]

export function getLabExperiment(slug: string): LabExperiment | undefined {
  return LAB_EXPERIMENTS.find((item) => item.slug === slug)
}
