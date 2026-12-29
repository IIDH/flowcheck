import { useCallback, useEffect, useState } from 'react'
import CloseMonthDialog from '../components/CloseMonthDialog'
import { useApp } from '../context/AppContext'
import { monthFigures } from '../lib/figures'
import { friendlyError } from '../lib/format'
import { supabase } from '../lib/supabase'

/** Mes anterior a `period` que exista (puede no ser el inmediatamente anterior). */
export const previousMonth = ({ year, month }) =>
  supabase
    .from('months')
    .select('*')
    .or(`year.lt.${year},and(year.eq.${year},month.lt.${month})`)
    .order('year', { ascending: false })
    .order('month', { ascending: false })
    .limit(1)
    .maybeSingle()

/**
 * Cerrar un mes desde cualquier pantalla: `ask(mes)` calcula lo que sobró o faltó
 * y abre el diálogo. Hay que renderizar `dialog`.
 */
export function useCloseMonth({ onDone, confirmLabel }) {
  const { notify } = useApp()
  const [state, setState] = useState(null)
  const [loading, setLoading] = useState(false)

  const ask = useCallback(async (month) => {
    setLoading(true)
    const [rows, prev, savings] = await Promise.all([
      supabase.from('month_account_summary').select('*').eq('month_id', month.id),
      previousMonth(month),
      supabase.from('accounts').select('*').eq('kind', 'ahorro').eq('archived', false).order('sort').order('name')
    ])
    setLoading(false)
    const error = rows.error || prev.error || savings.error
    if (error) return notify(friendlyError(error), 'error')
    const carryIn = prev.data?.closed ? Number(prev.data.carry_out ?? 0) : 0
    const f = monthFigures({ income: month.income, carryIn, rows: rows.data })
    setState({ month, available: Math.round((f.totalIncome - f.spent - f.saved) * 100) / 100, savingsAccounts: savings.data })
  }, [notify])

  const dialog = state && (
    <CloseMonthDialog
      period={state.month}
      available={state.available}
      savingsAccounts={state.savingsAccounts}
      confirmLabel={confirmLabel}
      onClose={() => setState(null)}
      onDone={() => { setState(null); onDone(state.month) }}
    />
  )
  return { ask, dialog, loading }
}

/**
 * Qué mes conviene cerrar mirando `period`:
 * - previous: el mes anterior quedó abierto (lo que sobró aún no pasa a este).
 * - current: el mismo mes, si sigue abierto; `due` si ya termina o el siguiente ya existe.
 */
export function useClosable(period) {
  const [state, setState] = useState({ previous: null, current: null, due: false })
  const { year, month } = period
  const load = useCallback(async () => {
    const next = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 }
    const at = (p) => supabase.from('months').select('*').eq('year', p.year).eq('month', p.month).maybeSingle()
    const [cur, prev, nxt] = await Promise.all([at({ year, month }), previousMonth({ year, month }), at(next)])
    const lastDays = new Date(year, month, 0 - 4) // quinto día antes del fin de mes
    return {
      previous: prev.data && !prev.data.closed ? prev.data : null,
      current: cur.data && !cur.data.closed ? cur.data : null,
      due: Boolean(nxt.data) || new Date() >= lastDays
    }
  }, [year, month])
  useEffect(() => {
    let alive = true
    setState({ previous: null, current: null, due: false })
    const run = () => load().then((s) => alive && setState(s)).catch(() => {})
    run()
    window.addEventListener('fa-months', run)
    return () => {
      alive = false
      window.removeEventListener('fa-months', run)
    }
  }, [load])
  return state
}
