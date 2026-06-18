'use client'

import { useState } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Plus, Trash2, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface RepeaterProps<T extends { id?: string }> {
  label: string
  description?: string
  placeholder?: string
  items: T[]
  onChange: (items: T[]) => void
  getValue: (item: T) => string
  setValue: (item: T, value: string) => T
  makeEmpty: () => T
  multiline?: boolean
}

export function Repeater<T extends { id?: string }>({
  label,
  description,
  placeholder,
  items,
  onChange,
  getValue,
  setValue,
  makeEmpty,
  multiline,
}: RepeaterProps<T>) {
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const [activeId, setActiveId] = useState<string | null>(null)

  const ids = items.map((_, i) => `item-${i}`)

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    setActiveId(null)
    if (!over || active.id === over.id) return
    const oldIndex = ids.indexOf(active.id as string)
    const newIndex = ids.indexOf(over.id as string)
    if (oldIndex < 0 || newIndex < 0) return
    onChange(arrayMove(items, oldIndex, newIndex))
  }

  const update = (index: number, value: string) => {
    const next = items.slice()
    next[index] = setValue(next[index], value)
    onChange(next)
  }

  const remove = (index: number) => {
    onChange(items.filter((_, i) => i !== index))
  }

  const add = () => {
    onChange([...items, makeEmpty()])
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">{label}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
        <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={add}>
          <Plus className="h-3.5 w-3.5" />
          Add
        </Button>
      </div>

      {items.length === 0 ? (
        <p className="rounded-md border border-dashed py-6 text-center text-xs text-muted-foreground">
          No {label.toLowerCase()} yet. Click “Add” to create the first one.
        </p>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={(e) => setActiveId(e.active.id as string)}
          onDragEnd={handleDragEnd}
          onDragCancel={() => setActiveId(null)}
        >
          <SortableContext items={ids} strategy={verticalListSortingStrategy}>
            <div className="space-y-2">
              {items.map((item, index) => (
                <SortableRow
                  key={ids[index]}
                  id={ids[index]}
                  active={activeId === ids[index]}
                  value={getValue(item)}
                  onChange={(v) => update(index, v)}
                  onRemove={() => remove(index)}
                  placeholder={placeholder}
                  multiline={multiline}
                  index={index}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  )
}

function SortableRow({
  id,
  active,
  value,
  onChange,
  onRemove,
  placeholder,
  multiline,
  index,
}: {
  id: string
  active: boolean
  value: string
  onChange: (v: string) => void
  onRemove: () => void
  placeholder?: string
  multiline?: boolean
  index: number
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.6 : 1,
  }
  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'flex items-start gap-2 rounded-md border bg-card p-2',
        active && 'ring-2 ring-ring',
      )}
    >
      <button
        type="button"
        className="mt-2 cursor-grab touch-none rounded p-1 text-muted-foreground hover:bg-muted active:cursor-grabbing"
        {...attributes}
        {...listeners}
        aria-label="Drag to reorder"
      >
        <GripVertical className="h-4 w-4" />
      </button>
      {multiline ? (
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={2}
          className="flex-1 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      ) : (
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1"
        />
      )}
      <span className="mt-2 hidden w-6 text-center text-xs text-muted-foreground sm:block">
        {index + 1}
      </span>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="mt-0.5 h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
        onClick={onRemove}
        aria-label="Remove"
      >
        <X className="h-4 w-4" />
      </Button>
    </div>
  )
}

// Also export a simple non-draggable bulk editor for chip-style multi fields
// (colors, materials, additional info) where quick typing matters more than
// drag ordering.
export function BulkTagEditor({
  label,
  description,
  placeholder,
  values,
  onChange,
}: {
  label: string
  description?: string
  placeholder?: string
  values: string[]
  onChange: (values: string[]) => void
}) {
  const [input, setInput] = useState('')

  const addFromInput = () => {
    const parts = input
      .split(/[|,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length) {
      onChange([...values, ...parts])
      setInput('')
    }
  }

  const remove = (i: number) => onChange(values.filter((_, idx) => idx !== i))

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold">{label}</h3>
          {description && <p className="text-xs text-muted-foreground">{description}</p>}
        </div>
      </div>
      <div className="flex gap-2">
        <Input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addFromInput()
            }
          }}
          placeholder={placeholder ?? 'Type and press Enter (supports | , ; )'}
        />
        <Button type="button" variant="outline" onClick={addFromInput}>
          Add
        </Button>
      </div>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-2 rounded-md border bg-card p-2">
          {values.map((v, i) => (
            <span
              key={i}
              className="inline-flex items-center gap-1 rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-secondary-foreground"
            >
              {v}
              <button
                type="button"
                onClick={() => remove(i)}
                className="ml-0.5 rounded-full hover:bg-background/80"
                aria-label={`Remove ${v}`}
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  )
}
