import { useEffect, useRef, type ReactNode } from 'react'
import { ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronUp, Copy, Group, Lock, Trash2, Ungroup, Unlock } from 'lucide-react'
import { t } from '@/i18n'
import { cn } from '@/lib/cn'
import { updateElements } from '@/domain/board/document'
import { selectionActions } from './actions'
import type { BoardElement } from '@/domain/board/types'
import { LINE_STYLES, type LineStyle } from '@/domain/legend/types'
import { useEditor, useEditorStore } from './store'

const SWATCHES = ['#FFFFFF', '#0F172A', '#2563EB', '#DC2626', '#F97316', '#FACC15', '#16A34A', '#9333EA', '#EC4899', '#6B7280']

function ActionButton({ label, icon, onClick, danger, disabled }: { label: string; icon: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn('inline-flex size-11 items-center justify-center rounded-lg hover:bg-surface-2 disabled:opacity-40', danger && 'text-danger')}
    >
      {icon}
    </button>
  )
}

/** Duplicate / delete / lock / group / z-order buttons. */
export function SelectionActions({ compact }: { compact?: boolean }) {
  const store = useEditorStore()
  const mode = useEditor((s) => s.mode)
  const selection = useEditor((s) => s.selection)
  const elements = useEditor((s) => s.doc.elements)
  const selected = elements.filter((el) => selection.includes(el.id))
  if (selected.length === 0) return null
  const a = selectionActions(store)
  const allLocked = selected.every((el) => el.locked)
  const grouped = selected.some((el) => el.groupId)
  const icon = 'size-5'
  return (
    <div className="flex flex-wrap items-center gap-0.5">
      {mode === 'advanced' && <ActionButton label={t('board.actions.duplicate')} icon={<Copy className={icon} />} onClick={a.duplicate} />}
      <ActionButton label={t('board.actions.delete')} icon={<Trash2 className={icon} />} onClick={a.remove} danger disabled={allLocked} />
      {mode === 'advanced' && (
        <>
          <ActionButton
            label={allLocked ? t('board.actions.unlock') : t('board.actions.lock')}
            icon={allLocked ? <Unlock className={icon} /> : <Lock className={icon} />}
            onClick={a.toggleLock}
          />
          {!compact && (
            <>
              {selected.length > 1 && <ActionButton label={t('board.actions.group')} icon={<Group className={icon} />} onClick={a.group} />}
              {grouped && <ActionButton label={t('board.actions.ungroup')} icon={<Ungroup className={icon} />} onClick={a.ungroup} />}
              <ActionButton label={t('board.actions.front')} icon={<ArrowUpToLine className={icon} />} onClick={() => a.reorder('front')} />
              <ActionButton label={t('board.actions.forward')} icon={<ChevronUp className={icon} />} onClick={() => a.reorder('forward')} />
              <ActionButton label={t('board.actions.backward')} icon={<ChevronDown className={icon} />} onClick={() => a.reorder('backward')} />
              <ActionButton label={t('board.actions.back')} icon={<ArrowDownToLine className={icon} />} onClick={() => a.reorder('back')} />
            </>
          )}
        </>
      )}
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium">{label}</span>
      {children}
    </label>
  )
}

const inputClass = 'h-10 w-full rounded-lg border border-border bg-surface px-2.5 text-base sm:text-sm'

function ColorRow({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <fieldset className="flex flex-col gap-1.5 text-sm">
      <legend className="mb-1 font-medium">{label}</legend>
      <div className="flex flex-wrap items-center gap-1.5">
        {SWATCHES.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c}
            aria-pressed={value.toUpperCase() === c}
            onClick={() => onChange(c)}
            style={{ backgroundColor: c }}
            className={cn('size-7 rounded-full border border-border', value.toUpperCase() === c && 'ring-2 ring-accent ring-offset-2 ring-offset-surface')}
          />
        ))}
        <input type="color" aria-label={`${label} – ${t('board.props.color')}`} value={value} onChange={(e) => onChange(e.target.value.toUpperCase())} className="h-8 w-10 cursor-pointer rounded border border-border bg-surface" />
      </div>
    </fieldset>
  )
}

function NumberRow({ label, value, min, max, step, onChange }: { label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  return (
    <Row label={label}>
      <input
        type="number"
        inputMode="decimal"
        className={inputClass}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = e.target.valueAsNumber
          if (Number.isFinite(v)) onChange(Math.min(max, Math.max(min, v)))
        }}
      />
    </Row>
  )
}

function StyleRow({ value, onChange }: { value: LineStyle; onChange: (v: LineStyle) => void }) {
  return (
    <Row label={t('board.props.lineStyle')}>
      <select className={inputClass} value={value} onChange={(e) => onChange(e.target.value as LineStyle)}>
        {LINE_STYLES.map((s) => (
          <option key={s} value={s}>
            {t(`symbols.lineStyles.${s}`)}
          </option>
        ))}
      </select>
    </Row>
  )
}

function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-10 items-center gap-2 text-sm">
      <input type="checkbox" className="size-5 accent-[var(--color-accent)]" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}

/** Properties of the single selected element. Text typing is one undo step (begin on focus, end on blur). */
function ElementProperties({ el }: { el: BoardElement }) {
  const store = useEditorStore()
  const editingTextId = useEditor((s) => s.editingTextId)
  const textRef = useRef<HTMLTextAreaElement>(null)
  const change = (patch: Partial<BoardElement>) => {
    const s = store.getState()
    const next = updateElements(s.doc, [el.id], (x) => ({ ...x, ...patch }) as BoardElement)
    if (s.base) s.preview(next)
    else s.commit(next)
  }
  const live = { onFocus: () => store.getState().begin(), onBlur: () => store.getState().end() }

  useEffect(() => {
    if (editingTextId === el.id && textRef.current) {
      textRef.current.focus()
      textRef.current.select()
      store.getState().setEditingText(null)
    }
  }, [editingTextId, el.id, store])

  switch (el.kind) {
    case 'symbol':
      return (
        <>
          <p className="text-sm font-semibold">{el.appearance.name}</p>
          <div className="grid grid-cols-2 gap-3">
            <Row label={t('board.props.label')}>
              <input className={inputClass} maxLength={4} value={el.label ?? el.appearance.label ?? ''} {...live} onChange={(e) => change({ label: e.target.value || null })} />
            </Row>
            <Row label={t('board.props.number')}>
              <input
                className={inputClass}
                type="number"
                inputMode="numeric"
                min={0}
                max={99}
                value={el.number ?? el.appearance.number ?? ''}
                {...live}
                onChange={(e) => {
                  const v = e.target.value === '' ? null : Math.min(99, Math.max(0, Math.trunc(e.target.valueAsNumber)))
                  if (v === null || Number.isFinite(v)) change({ number: v })
                }}
              />
            </Row>
            <NumberRow label={t('board.props.size')} value={el.scale} min={0.2} max={6} step={0.1} onChange={(scale) => change({ scale })} />
            <NumberRow label={t('board.props.rotation')} value={el.rotation} min={-180} max={180} step={15} onChange={(rotation) => change({ rotation })} />
          </div>
          {el.appearance.shape !== 'custom_svg' && (
            <>
              <ColorRow label={t('board.props.fill')} value={el.appearance.fillColor} onChange={(fillColor) => change({ appearance: { ...el.appearance, fillColor } })} />
              <ColorRow label={t('board.props.stroke')} value={el.appearance.strokeColor} onChange={(strokeColor) => change({ appearance: { ...el.appearance, strokeColor } })} />
            </>
          )}
        </>
      )
    case 'line':
      return (
        <>
          <ColorRow label={t('board.props.color')} value={el.color} onChange={(color) => change({ color })} />
          <div className="grid grid-cols-2 gap-3">
            <StyleRow value={el.lineStyle} onChange={(lineStyle) => change({ lineStyle })} />
            <NumberRow label={t('board.props.width')} value={el.width} min={0.5} max={10} step={0.5} onChange={(width) => change({ width })} />
          </div>
          <Check label={t('board.props.arrowStart')} checked={el.arrowStart} onChange={(arrowStart) => change({ arrowStart })} />
          <Check label={t('board.props.arrowEnd')} checked={el.arrowEnd} onChange={(arrowEnd) => change({ arrowEnd })} />
        </>
      )
    case 'zone':
      return (
        <>
          <ColorRow label={t('board.props.fill')} value={el.fill} onChange={(fill) => change({ fill })} />
          <ColorRow label={t('board.props.stroke')} value={el.stroke} onChange={(stroke) => change({ stroke })} />
          <div className="grid grid-cols-2 gap-3">
            <StyleRow value={el.lineStyle} onChange={(lineStyle) => change({ lineStyle })} />
            <NumberRow label={t('board.props.opacity')} value={Math.round(el.fillOpacity * 100)} min={0} max={100} step={5} onChange={(v) => change({ fillOpacity: v / 100 })} />
          </div>
        </>
      )
    case 'text':
      return (
        <>
          <Row label={t('board.props.text')}>
            <textarea ref={textRef} rows={3} maxLength={500} className={cn(inputClass, 'h-auto py-2')} value={el.text} {...live} onChange={(e) => change({ text: e.target.value })} />
          </Row>
          <div className="grid grid-cols-2 gap-3">
            <NumberRow label={t('board.props.fontSize')} value={el.fontSize} min={0.5} max={15} step={0.5} onChange={(fontSize) => change({ fontSize })} />
            <NumberRow label={t('board.props.rotation')} value={el.rotation} min={-180} max={180} step={15} onChange={(rotation) => change({ rotation })} />
          </div>
          <ColorRow label={t('board.props.color')} value={el.color} onChange={(color) => change({ color })} />
        </>
      )
    case 'step':
      return (
        <>
          <NumberRow label={t('board.props.value')} value={el.value} min={0} max={999} step={1} onChange={(value) => change({ value: Math.trunc(value) })} />
          <ColorRow label={t('board.props.color')} value={el.color} onChange={(color) => change({ color })} />
        </>
      )
  }
}

export function PropertiesPanel() {
  const selection = useEditor((s) => s.selection)
  const elements = useEditor((s) => s.doc.elements)
  const selected = elements.filter((el) => selection.includes(el.id))
  if (selected.length === 0) return <p className="p-4 text-sm text-muted">{t('board.emptySelection')}</p>
  const single = selected.length === 1 ? selected[0]! : null
  return (
    <div className="flex flex-col gap-4 p-4">
      {!single && <p className="text-sm font-semibold">{t('board.selected', { count: selected.length })}</p>}
      <SelectionActions />
      {single && !single.locked && <ElementProperties key={single.id} el={single} />}
    </div>
  )
}
