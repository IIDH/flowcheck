import { useApp } from '../context/AppContext'
import { samePeriod } from '../lib/activeMonth'
import { periodLabel } from '../lib/format'
import { IconChevL, IconChevR } from './Icons'

export default function MonthPicker() {
  const { period, shiftMonth, setPeriod, activePeriod, refreshActive } = useApp()
  const isActive = samePeriod(period, activePeriod)
  // Va al mes activo (el último abierto), recalculándolo por si cambió
  const goActive = async () => setPeriod((await refreshActive()) ?? activePeriod)

  return (
    <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
      <div className="month-picker">
        <button onClick={() => shiftMonth(-1)} aria-label="Mes anterior"><IconChevL size={16} /></button>
        <span className="month-picker-label">{periodLabel(period)}</span>
        <button onClick={() => shiftMonth(1)} aria-label="Mes siguiente"><IconChevR size={16} /></button>
      </div>
      {!isActive && (
        <button className="btn btn-ghost btn-sm" onClick={goActive} title="Ir al mes en curso">
          Mes actual
        </button>
      )}
    </div>
  )
}
