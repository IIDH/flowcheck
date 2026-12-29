import { useState } from 'react'
import { useApp } from '../context/AppContext'
import { moveMoney } from '../lib/budgetMoves'
import { friendlyError, money, parseAmount, typingAmount } from '../lib/format'
import { FREE_COLOR, FREE_LABEL } from '../lib/freeBalance'
import { IconX } from './Icons'
import Modal from './Modal'

const FREE = '__free__'

/** Mover plata de una cuenta a otra (o a/desde la plata libre), solo por este mes. */
export default function MoveMoneySheet({ monthId, rows, free, accountId, date, onClose, onDone }) {
  const { currency, notify } = useApp()
  const m = (v) => money(v, currency)
  const options = [
    ...rows.filter((r) => !r.is_free && r.kind !== 'ingreso').map((r) => ({ id: r.account_id, name: r.name, color: r.color, left: r.planned - r.actual })),
    { id: FREE, name: FREE_LABEL, color: FREE_COLOR, left: free }
  ]
  const opened = options.find((o) => o.id === accountId)
  // Si a la cuenta le queda plata, sale de ahí; si no, es la que la necesita
  const [from, setFrom] = useState(opened?.left > 0 ? accountId : '')
  const [to, setTo] = useState(opened?.left > 0 ? '' : accountId)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)

  const source = options.find((o) => o.id === from)
  const target = options.find((o) => o.id === to)
  const value = parseAmount(amount)
  const tooMuch = source && value > source.left
  const sources = options.filter((o) => o.left > 0 && (o.id !== to || o.id === from))
  const ready = source && target && value > 0 && !tooMuch

  function pickFrom(id) {
    setFrom(id)
    if (id === to) setTo('')
  }

  async function submit(e) {
    e.preventDefault()
    if (!source) return notify('Elige de dónde sale la plata', 'error')
    if (!target) return notify('Elige a qué cuenta va', 'error')
    if (!(value > 0)) return notify('Ingresa un monto mayor a 0', 'error')
    if (tooMuch) return notify(`En ${source.name} solo quedan ${m(source.left)}`, 'error')
    setBusy(true)
    const { error } = await moveMoney({ monthId, from: from === FREE ? null : from, to: to === FREE ? null : to, amount: value, date })
    setBusy(false)
    if (error) return notify(friendlyError(error), 'error')
    notify(`${m(value)} de ${source.name} a ${target.name}`)
    onDone()
  }

  const chip = (o, on, pick, sub) => (
    <button type="button" key={o.id} className={`cat-chip ${on ? 'on' : ''} ${o.id === FREE ? 'free' : ''}`} aria-pressed={on} onClick={() => pick(o.id)}>
      <span className="swatch" style={{ background: o.color }} />
      {o.name}
      {sub && <small className="num">{sub}</small>}
    </button>
  )

  return (
    <Modal className="sheet-backdrop" onClose={onClose}>
      <form className="sheet card" onClick={(e) => e.stopPropagation()} onSubmit={submit} noValidate role="dialog" aria-modal="true" aria-labelledby="mv-title">
        <div className="sheet-head">
          <div className="sheet-grip" aria-hidden="true" />
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h3 id="mv-title" className="card-title">Mover plata</h3>
            <button type="button" className="dc-icon-btn" onClick={onClose} aria-label="Cerrar"><IconX size={16} /></button>
          </div>
        </div>
        <div className="sheet-body">
          <div className="field">
            <span className="label">¿De dónde sale?</span>
            {sources.length ? (
              <div className="cat-chips">{sources.map((o) => chip(o, from === o.id, pickFrom, `quedan ${m(o.left)}`))}</div>
            ) : (
              <p className="muted" style={{ fontSize: 13 }}>Ninguna otra cuenta tiene plata disponible este mes.</p>
            )}
          </div>
          <div className="field">
            <span className="label">¿A dónde va?</span>
            <div className="cat-chips">{options.filter((o) => o.id !== from).map((o) => chip(o, to === o.id, setTo))}</div>
          </div>
          <label className="sheet-amount">
            <span className="label">¿Cuánto?</span>
            <input inputMode="decimal" enterKeyHint="done" placeholder="$0" value={amount} onChange={(e) => setAmount(typingAmount(e.target.value))} aria-label="Monto a mover" />
          </label>
          {source && (
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="chip" onClick={() => setAmount(typingAmount(String(source.left).replace('.', ',')))}>Todo: {m(source.left)}</button>
              {tooMuch && <span style={{ fontSize: 13, color: 'var(--danger)' }}>Solo quedan {m(source.left)} en {source.name}.</span>}
            </div>
          )}
          <p className="follow-note">
            {ready && <><b>{source.name}</b> queda con {m(source.left - value)} y <b>{target.name}</b> con {m(target.left + value)}. </>}
            Vale solo por este mes: el próximo parte con tu presupuesto de siempre.
          </p>
        </div>
        <div className="sheet-foot">
          <button className="btn dc-cta btn-block sheet-cta" disabled={busy || !ready}>{busy ? 'Moviendo…' : 'Mover plata'}</button>
        </div>
      </form>
    </Modal>
  )
}
