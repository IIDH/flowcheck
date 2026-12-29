import { useEffect } from 'react'
import { createPortal } from 'react-dom'

/**
 * Fondo de los diálogos. Se dibuja directo en <body>: dentro de .fa-main (que
 * crea su propia capa) la barra de navegación del celular tapaba los botones.
 */
export default function Modal({ className = '', onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  // La página de atrás no se mueve mientras el diálogo está abierto
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
  return createPortal(<div className={`modal-backdrop ${className}`} onClick={onClose}>{children}</div>, document.body)
}
