import { supabase } from './supabase'

const idx = (y, m) => y * 12 + (m - 1)
const fromIdx = (i) => ({ year: Math.floor(i / 12), month: (i % 12) + 1 })

/**
 * Mes "activo": el que estás viviendo con la plata, no necesariamente el del calendario.
 * Un mes empieza cuando te pagan, así que si ya abriste diciembre a fines de noviembre,
 * el activo es diciembre.
 *  - El último mes abierto (sin cerrar) hasta el próximo mes del calendario.
 *  - Si no hay, el primer mes abierto más adelante.
 *  - Si todo está cerrado (o no hay meses), el mes del calendario.
 */
export async function findActivePeriod(now = new Date()) {
  const cal = idx(now.getFullYear(), now.getMonth() + 1)
  try {
    const { data, error } = await supabase.from('months').select('year, month, closed')
    if (error || !data?.length) return fromIdx(cal)
    const open = data.filter((m) => !m.closed).map((m) => idx(m.year, m.month)).sort((a, b) => a - b)
    const upToNext = open.filter((i) => i <= cal + 1)
    if (upToNext.length) return fromIdx(upToNext[upToNext.length - 1])
    if (open.length) return fromIdx(open[0])
    return fromIdx(cal)
  } catch {
    return fromIdx(cal)
  }
}

export const samePeriod = (a, b) => a?.year === b?.year && a?.month === b?.month
