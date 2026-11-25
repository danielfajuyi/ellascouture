import { useEffect, useMemo, useState } from 'react'
import { useConfig } from '../context/ConfigContext'
import { MEASURE_FIELDS } from './constants'

// Fields = built-in body-map fields + any custom ones the studio added in Settings.
export function useMeasureFields() {
  const { measure } = useConfig()
  return useMemo(() => {
    const custom = (measure?.fields || []).filter((f) => f?.key && !MEASURE_FIELDS.some((m) => m.key === f.key)).map((f) => ({ key: f.key, group: f.group || 'Custom', kind: 'length', custom: true }))
    return [...MEASURE_FIELDS, ...custom]
  }, [measure])
}
// Display unit: the studio default, overridable per device.
export function useUnit() {
  const { measure } = useConfig()
  const [u, setU] = useState(() => localStorage.getItem('ellas-unit') || '')
  const unit = u || measure?.unit || 'in'
  useEffect(() => { if (u) localStorage.setItem('ellas-unit', u) }, [u])
  return [unit, setU]
}
