import mark from '../assets/kasuwa-mark.svg'

export function LogoMark({ size = 40 }: { size?: number }) {
  return <img src={mark} width={size} height={size} alt="" aria-hidden="true" style={{ borderRadius: size * 0.22, display: 'block' }} />
}

export function Logo({ size = 40 }: { size?: number }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
      <LogoMark size={size} />
      <span className="wordmark">Kasuwa</span>
    </span>
  )
}
