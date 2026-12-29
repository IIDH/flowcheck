import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useApp } from '../context/AppContext'
import { openMonth } from '../lib/api'
import { friendlyError, money, parseAmount, periodLabel } from '../lib/format'
import { previousMonth, useCloseMonth } from '../hooks/useCloseMonth'
import { IconArrow, IconCalendar, IconLock } from './Icons'

/**
 * Mes sin presupuesto: lo crea copiando el del último mes (con el sueldo que indiques).
 * Si el anterior sigue abierto, ofrece cerrarlo en el mismo paso.
 */
export default function EmptyMonth({ onOpened, hasAccounts = true }) {
  const { period, notify, currency } = useApp()
  const [income, setIncome] = useState('')
  const [prev, setPrev] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    previousMonth({ year: period.year, month: period.month }).then(({ data }) => alive && setPrev(data ?? null))
    return () => { alive = false }
  }, [period.year, period.month])

  const name = periodLabel(period).split(' ')[0]
  const prevOpen = prev && !prev.closed
  const prevName = prev ? periodLabel(prev).split(' ')[0] : ''
  const closing = useCloseMonth({
    confirmLabel: `Cerrar y crear ${name}`,
    onDone: () => {
      setPrev((p) => ({ ...p, closed: true }))
      create()
    }
  })

  async function create() {
    setBusy(true)
    try {
      const r = await openMonth(period, income.trim() === '' ? undefined : parseAmount(income))
      notify(r.copiedFrom ? 'Listo: partimos con el presupuesto del mes anterior' : 'Presupuesto del mes creado')
      onOpened?.(r.month)
    } catch (err) {
      notify(friendlyError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (!hasAccounts) {
    return (
      <div className="card empty dc-current" style={{ maxWidth: 520, margin: '24px auto' }}>
        <div className="empty-icon"><IconCalendar size={26} /></div>
        <h2 style={{ fontSize: 22 }}>Aún no armas tu presupuesto</h2>
        <p className="lead" style={{ margin: '10px auto 22px' }}>Toma un minuto: tu sueldo y en qué gastas.</p>
        <Link to="/" className="btn dc-cta">Empezar <IconArrow className="arrow" size={16} /></Link>
      </div>
    )
  }

  return (
    <div className="card empty dc-current" style={{ maxWidth: 520, margin: '24px auto' }}>
      <div className="empty-icon"><IconCalendar size={26} /></div>
      <h2 style={{ fontSize: 22, textTransform: 'none' }}>Empecemos {periodLabel(period)}</h2>
      <p className="lead" style={{ margin: '10px auto 22px' }}>
        {prev ? <>Copiamos el presupuesto de {periodLabel(prev)} para que no partas de cero. ¿Cambió tu sueldo?</> : <>¿Cuánto ganas este mes?</>}
      </p>
      <form onSubmit={(e) => { e.preventDefault(); prevOpen ? closing.ask(prev) : create() }} className="row" style={{ maxWidth: 420, margin: '0 auto', flexWrap: 'wrap', justifyContent: 'center' }}>
        <input
          className="input input-money"
          style={{ flex: '1 1 180px' }}
          inputMode="decimal"
          placeholder={prev ? `Igual: ${money(prev.income, currency)}` : 'Tu sueldo del mes'}
          value={income}
          onChange={(e) => setIncome(e.target.value)}
          aria-label="Sueldo del mes"
        />
        <button className="btn dc-cta" disabled={busy || closing.loading}>
          {busy ? 'Creando…' : prevOpen ? <><IconLock size={16} /> Cerrar {prevName} y crear {name}</> : <>Empezar {name} <IconArrow className="arrow" size={16} /></>}
        </button>
      </form>
      {prevOpen && (
        <>
          <p className="muted" style={{ fontSize: 13, margin: '16px auto 6px', maxWidth: 380 }}>Al cerrar {prevName}, lo que te sobró (o faltó) pasa a {name}. Antes de confirmar ves cuánto es.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={create} disabled={busy || closing.loading}>Crear {name} sin cerrar {prevName}</button>
        </>
      )}
      {closing.dialog}
    </div>
  )
}
