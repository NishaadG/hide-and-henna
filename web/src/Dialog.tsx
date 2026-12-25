import { useEffect, useRef, type ReactNode } from 'react'

export function Dialog({ title, onClose, children, wide = false }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    document.documentElement.classList.add('held')
    return () => document.documentElement.classList.remove('held')
  }, [])
  return (
    <dialog ref={ref} className={wide ? 'wide' : ''} aria-label={title} onCancel={(e) => (e.preventDefault(), onClose())} onMouseDown={(e) => e.target === ref.current && onClose()}>
      <div className="sheet">
        <button type="button" className="close" onClick={onClose} aria-label="Close">×</button>
        <h2>{title}</h2>
        {children}
      </div>
    </dialog>
  )
}
