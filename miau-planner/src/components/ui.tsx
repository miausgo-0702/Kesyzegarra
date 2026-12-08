import * as Dialog from '@radix-ui/react-dialog'
import * as Tooltip from '@radix-ui/react-tooltip'
import { AnimatePresence, motion } from 'framer-motion'
import { CheckCircle2, Info, X, XCircle } from 'lucide-react'
import type { ReactNode } from 'react'
import type { PostStatus } from '@shared/types'
import { STATUS_MAP } from '@shared/constants'
import { useApp } from '@/store/useApp'
import { cn } from '@/lib/cn'
import logo from '@/assets/miau-logo.png'
import logoWhite from '@/assets/miau-logo-white.png'

export function MiauLogo({ className, white }: { className?: string; white?: boolean }) {
  const dark = useApp((s) => s.settings?.theme === 'dark')
  return <img src={white || dark ? logoWhite : logo} alt="MIAU Estudio Creativo" className={cn('select-none', className)} draggable={false} />
}

export function StatusBadge({ status, compact }: { status: PostStatus; compact?: boolean }) {
  const s = STATUS_MAP[status]
  return (
    <span className="chip text-white" style={{ background: s.color }}>
      {compact ? s.short : s.label}
    </span>
  )
}

export function StatusDot({ status, className }: { status: PostStatus; className?: string }) {
  return <span className={cn('inline-block h-2 w-2 shrink-0 rounded-full', className)} style={{ background: STATUS_MAP[status].color }} />
}

export function Tip({ label, children, side = 'top' }: { label: ReactNode; children: ReactNode; side?: 'top' | 'right' | 'bottom' | 'left' }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content side={side} sideOffset={6} className="z-[100] rounded-lg bg-ink/90 px-2.5 py-1.5 text-xs font-medium text-white shadow-lg ring-1 ring-white/10 backdrop-blur-md">
          {label}
          <Tooltip.Arrow className="fill-ink/90" />
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  )
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  width = 'max-w-lg'
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description?: string
  children: ReactNode
  width?: string
}) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/40 backdrop-blur-sm data-[state=open]:animate-[fadeIn_.15s]" />
        <Dialog.Content
          className={cn(
            'glass-strong fixed left-1/2 top-1/2 z-50 max-h-[88vh] w-[92vw] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl p-6 data-[state=open]:animate-[popIn_.22s_cubic-bezier(.22,1,.36,1)]',
            width
          )}
        >
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
              {description && <Dialog.Description className="mt-0.5 text-sm text-slate-500">{description}</Dialog.Description>}
            </div>
            <Dialog.Close className="btn-ghost -mr-2 -mt-1 p-2">
              <X size={18} />
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export function Toasts() {
  const toasts = useApp((s) => s.toasts)
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[200] flex flex-col items-end gap-2">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div
            key={t.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, x: 40 }}
            className={cn(
              'pointer-events-auto flex max-w-md items-start gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium shadow-xl',
              t.kind === 'error' ? 'bg-rose-600/90 text-white backdrop-blur-xl' : t.kind === 'info' ? 'bg-ink/85 text-white ring-1 ring-white/10 backdrop-blur-xl' : 'glass-strong text-ink dark:text-white'
            )}
          >
            {t.kind === 'ok' ? <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-500" /> : t.kind === 'error' ? <XCircle size={18} className="mt-0.5 shrink-0" /> : <Info size={18} className="mt-0.5 shrink-0" />}
            <span className="whitespace-pre-line">{t.text}</span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function EmptyState({ icon, title, text, action }: { icon: ReactNode; title: string; text: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-16 text-center">
      <div className="grid h-16 w-16 place-items-center rounded-3xl bg-miau-100 text-miau shadow-[0_0_32px_rgba(124,77,255,.35)] dark:bg-miau/20">{icon}</div>
      <h3 className="text-lg font-bold">{title}</h3>
      <p className="max-w-sm text-sm text-slate-500">{text}</p>
      {action}
    </div>
  )
}

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="inline-flex items-center gap-2 text-sm">
      <span className={cn('relative h-5 w-9 rounded-full transition', checked ? 'bg-miau' : 'bg-slate-300 dark:bg-slate-700')}>
        <span className={cn('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
      </span>
      {label}
    </button>
  )
}
