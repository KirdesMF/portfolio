import type { CSSProperties, SVGProps } from 'react'

const BAR_X = 14.4
const BAR_Y = 2
const BAR_W = 11.2
const BAR_H = 36
const BAR_RX = 1.6

const ASTERISK_MASK_URL = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" fill="black"><rect x="${BAR_X}" y="${BAR_Y}" width="${BAR_W}" height="${BAR_H}" rx="${BAR_RX}"/><rect x="${BAR_X}" y="${BAR_Y}" width="${BAR_W}" height="${BAR_H}" rx="${BAR_RX}" transform="rotate(60 20 20)"/><rect x="${BAR_X}" y="${BAR_Y}" width="${BAR_W}" height="${BAR_H}" rx="${BAR_RX}" transform="rotate(120 20 20)"/></svg>`,
)}")`

const SHINE_MASK_STYLE: CSSProperties = {
  WebkitMaskImage: ASTERISK_MASK_URL,
  maskImage: ASTERISK_MASK_URL,
  WebkitMaskSize: '100% 100%',
  maskSize: '100% 100%',
  WebkitMaskRepeat: 'no-repeat',
  maskRepeat: 'no-repeat',
}

interface AsteriskIconProps extends SVGProps<SVGSVGElement> {
  shine?: boolean
}

export function AsteriskIcon({
  shine = false,
  className,
  ...props
}: AsteriskIconProps) {
  if (shine) {
    return (
      <span
        aria-hidden="true"
        className={['play-shine-glow inline-flex shrink-0', className]
          .filter(Boolean)
          .join(' ')}
      >
        <span
          style={SHINE_MASK_STYLE}
          className="animate-play-shine-shape block h-full w-full"
        />
      </span>
    )
  }

  return (
    <svg
      viewBox="0 0 40 40"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      {...props}
    >
      <rect x={BAR_X} y={BAR_Y} width={BAR_W} height={BAR_H} rx={BAR_RX} />
      <rect
        x={BAR_X}
        y={BAR_Y}
        width={BAR_W}
        height={BAR_H}
        rx={BAR_RX}
        transform="rotate(60 20 20)"
      />
      <rect
        x={BAR_X}
        y={BAR_Y}
        width={BAR_W}
        height={BAR_H}
        rx={BAR_RX}
        transform="rotate(120 20 20)"
      />
    </svg>
  )
}
