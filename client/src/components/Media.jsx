import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'

const DARK = ['#2b2520', '#362d27', '#201b17', '#3d332b']
const LIGHT = ['#d9cfbf', '#cfc3b0', '#e2d9ca', '#c6b9a4']

// Placeholder artwork: a flowing gown drawn in a single gold line, so empty slots still feel designed.
function Art({ tone }) {
  const t = tone % 4
  return (
    <svg className="media-art" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true" fill="none" stroke="var(--gold)" strokeLinecap="round">
      <defs><radialGradient id={`g${t}`} cx={['30%', '70%', '50%', '20%'][t]} cy="25%" r="80%"><stop offset="0" stopColor="#C8A97E" stopOpacity=".28" /><stop offset="1" stopColor="#C8A97E" stopOpacity="0" /></radialGradient></defs>
      <rect width="300" height="400" fill={`url(#g${t})`} stroke="none" />
      <g strokeWidth="1.2" opacity=".75"><ellipse cx="150" cy="78" rx="15" ry="19" /><path d="M141 96 L136 118 Q150 128 164 118 L159 96" /><path d="M136 118 Q120 134 124 168 Q126 190 138 206 Q132 226 120 296 Q100 350 70 392" /><path d="M164 118 Q180 134 176 168 Q174 190 162 206 Q168 226 180 296 Q200 350 230 392" /><path d="M138 206 Q150 214 162 206" opacity=".7" /></g>
      <g strokeWidth=".7" opacity=".4">{[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${142 + i * 3} 214 Q${128 - i * 10} 300 ${112 - i * 26} 392`} />)}{[0, 1, 2, 3, 4, 5].map((i) => <path key={'r' + i} d={`M${158 - i * 3} 214 Q${172 + i * 10} 300 ${188 + i * 26} 392`} />)}</g>
    </svg>
  )
}

// Shows a Cloudinary image when `src` exists, otherwise an elegant placeholder.
export default function Media({ src, alt = '', ratio = '3/4', label = 'Photo', tone = 0, light = false, parallax = true, className = '', style }) {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], ['-7%', '7%'])
  const bg = (light ? LIGHT : DARK)[tone % 4]
  return (
    <div ref={ref} className={`media ${light ? 'lt' : ''} ${className}`} style={{ aspectRatio: ratio, ...style }}>
      <motion.div className="media-in" style={{ y: parallax ? y : 0, background: src ? undefined : bg }}>
        {src ? <img src={src} alt={alt} loading="lazy" /> : <><Art tone={tone} /><span className="media-label">{label}</span></>}
      </motion.div>
    </div>
  )
}
