import { useRef } from 'react'
import { motion, useScroll, useTransform } from 'framer-motion'

const DARK = ['#2b2520', '#362d27', '#201b17', '#3d332b']
const LIGHT = ['#d9cfbf', '#cfc3b0', '#e2d9ca', '#c6b9a4']

// Shows a Cloudinary image when `src` exists, otherwise an elegant placeholder.
export default function Media({ src, alt = '', ratio = '3/4', label = 'Photo', tone = 0, light = false, parallax = true, className = '', style }) {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const y = useTransform(scrollYProgress, [0, 1], ['-7%', '7%'])
  const bg = (light ? LIGHT : DARK)[tone % 4]
  return (
    <div ref={ref} className={`media ${light ? 'lt' : ''} ${className}`} style={{ aspectRatio: ratio, ...style }}>
      <motion.div className="media-in" style={{ y: parallax ? y : 0, background: src ? undefined : bg }}>
        {src ? <img src={src} alt={alt} loading="lazy" /> : <span className="media-label">{label}</span>}
      </motion.div>
    </div>
  )
}
