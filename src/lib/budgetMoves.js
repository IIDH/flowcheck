import { supabase } from './supabase'

/**
 * Plata que se mueve entre cuentas (solo cambia el presupuesto del mes).
 *
 * - exceso: te pasaste en una cuenta; la diferencia sale de otra
 *   (o de la plata libre, other = null). La primera sube y la otra baja.
 * - sobrante: salió más barato; lo que sobró va a otra cuenta (o a la plata
 *   libre). La primera baja y la otra sube.
 *
 * Sin gasto asociado (transaction_id null) es plata que el usuario movió a mano.
 *
 * No es plata que entra o sale: solo mueve el presupuesto del mes. Cada ajuste
 * queda registrado en budget_moves para verlo en Gastos.
 */
const sign = (reason) => (reason === 'exceso' ? 1 : -1)

function shifted(plan, move, direction) {
  const s = sign(move.reason) * direction * Number(move.amount)
  const out = { [move.account_id]: Math.max((plan[move.account_id] ?? 0) + s, 0) }
  if (move.other_account_id) out[move.other_account_id] = Math.max((plan[move.other_account_id] ?? 0) - s, 0)
  return out
}

async function savePlan(monthId, changes) {
  const rows = Object.entries(changes).map(([account_id, planned]) => ({ month_id: monthId, account_id, planned }))
  return supabase.from('budget_items').upsert(rows, { onConflict: 'month_id,account_id' })
}

/** Aplica un ajuste. `plan` = { account_id: planned } del mes. */
export async function applyMove({ plan, ...move }) {
  const up = await savePlan(move.month_id, shifted(plan, move, 1))
  if (up.error) return { error: up.error }
  const log = await supabase.from('budget_moves').insert(move)
  return { error: null, logError: log.error }
}

/**
 * Mueve plata a mano entre dos cuentas (null = plata libre). Lee los montos
 * frescos para no pisar cambios hechos en otro dispositivo.
 */
export async function moveMoney({ monthId, from, to, amount, date }) {
  const cur = await supabase.from('month_account_summary').select('account_id, planned, actual').eq('month_id', monthId)
  if (cur.error) return { error: cur.error }
  const plan = Object.fromEntries(cur.data.map((r) => [r.account_id, Number(r.planned)]))
  if (from) {
    const src = cur.data.find((r) => r.account_id === from)
    if (!src || Number(src.planned) - Number(src.actual) < amount) return { error: new Error('Esa cuenta ya no tiene suficiente plata disponible. Actualiza y vuelve a intentar.') }
  }
  const move = from
    ? { account_id: from, other_account_id: to, reason: 'sobrante' }
    : { account_id: to, other_account_id: null, reason: 'exceso' }
  const { error, logError } = await applyMove({ plan, month_id: monthId, transaction_id: null, amount, occurred_on: date, ...move })
  if (error) return { error }
  if (logError) {
    // Sin registro no se podría deshacer ni volver al presupuesto base el próximo mes
    const back = await savePlan(monthId, Object.fromEntries([from, to].filter(Boolean).map((id) => [id, plan[id] ?? 0])))
    return { error: back.error ?? logError }
  }
  return { error: null }
}

/**
 * Deshace ajustes (al borrar el gasto que los originó o el ajuste mismo).
 * `strict`: no deshace si la cuenta que recibió la plata ya la pasó a otra.
 */
export async function revertMoves(moves, { strict = false } = {}) {
  for (const move of moves) {
    const cur = await supabase.from('budget_items').select('account_id, planned').eq('month_id', move.month_id)
    if (cur.error) return { error: cur.error }
    const plan = Object.fromEntries((cur.data ?? []).map((r) => [r.account_id, Number(r.planned)]))
    const receiver = move.reason === 'exceso' ? move.account_id : move.other_account_id
    if (strict && receiver && (plan[receiver] ?? 0) < Number(move.amount)) {
      return { error: new Error('Esa plata ya no está en la cuenta que la recibió. Deshaz primero el movimiento más nuevo o súbele el monto en Presupuesto.') }
    }
    const up = await savePlan(move.month_id, shifted(plan, move, -1))
    if (up.error) return { error: up.error }
    const del = await supabase.from('budget_moves').delete().eq('id', move.id)
    if (del.error) return { error: del.error }
  }
  return { error: null }
}

/** Ajustes ligados a un gasto (vacío si la tabla aún no existe). */
export async function movesOf(transactionId) {
  const r = await supabase.from('budget_moves').select('*').eq('transaction_id', transactionId)
  return r.error ? [] : (r.data ?? [])
}

/** Texto del ajuste: "Transporte → Salud" / "Gasto por exceso en Luz" / "Abono por diferencia en Internet". */
export function moveLabel(move, nameOf) {
  const fixed = nameOf(move.account_id)
  const other = nameOf(move.other_account_id)
  if (!move.transaction_id) {
    const [from, to] = move.reason === 'exceso' ? [other, fixed] : [fixed, other]
    return { title: `${from} → ${to}`, detail: 'Solo por este mes', transfer: true }
  }
  return move.reason === 'exceso'
    ? { title: `Gasto por exceso en ${fixed}`, detail: `Cubierto con ${other}`, plus: false }
    : { title: `Abono por diferencia en ${fixed}`, detail: `Pasó a ${other}`, plus: true }
}
