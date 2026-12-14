import { cn } from '@/lib/utils'

interface LogoProps {
  className?: string
  iconOnly?: boolean
  variant?: 'primary' | 'reverse' | 'monochrome'
  size?: 'sm' | 'md' | 'lg'
}

/**
 * Wordmark do NexGarage (ver docs/design-system.md, seção 7): o mesmo
 * monograma "N" da família Nex (NexLab, NexWash) sobre o quadrado
 * azul-petróleo, com uma porca sextavada laranja — a oficina. É a marca do
 * produto, igual para toda oficina; o logo de cada oficina (tenant) aparece à
 * parte no Topbar e nos PDFs, vindo de `empresas.logo_url`.
 */
const SIZE = {
  sm: { icon: 28, text: 'text-lg', gap: 'gap-2' },
  md: { icon: 36, text: 'text-2xl', gap: 'gap-2.5' },
  lg: { icon: 48, text: 'text-3xl', gap: 'gap-3' },
} as const

export function Logo({ className, iconOnly = false, variant = 'primary', size = 'sm' }: LogoProps) {
  const config = SIZE[size]
  const reverse = variant === 'reverse'
  const monochrome = variant === 'monochrome'

  return (
    <div className={cn('flex items-center', config.gap, className)} aria-label="NexGarage">
      <svg
        width={config.icon}
        height={config.icon}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect
          x="1"
          y="1"
          width="26"
          height="26"
          rx="8"
          className={cn(reverse ? 'fill-brand-500' : monochrome ? 'fill-ink' : 'fill-brand-600')}
        />
        <path d="M7.5 19V9L15 16.5V9" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d="M20.25 10.4L22.6 11.75V14.45L20.25 15.8L17.9 14.45V11.75Z"
          className={monochrome ? 'stroke-white' : 'stroke-accent-500'}
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <circle cx="20.25" cy="13.1" r="0.9" className={monochrome ? 'fill-white' : 'fill-accent-500'} />
        <path
          d="M17.9 19H22.6"
          className={monochrome ? 'stroke-white' : 'stroke-accent-500'}
          strokeWidth="1.8"
          strokeLinecap="round"
        />
      </svg>
      {!iconOnly && (
        <span className={cn(config.text, 'font-bold tracking-[-0.045em]', reverse ? 'text-white' : 'text-ink')}>
          <span className={reverse || monochrome ? undefined : 'text-brand-600'}>Nex</span>Garage
        </span>
      )}
    </div>
  )
}
