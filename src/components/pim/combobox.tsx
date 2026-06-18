'use client'

import * as React from 'react'
import { Check, ChevronsUpDown, Plus, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'

interface BaseProps {
  options: string[]
  /** Existing saved values that should appear in the list even if not in `options`. */
  extraValues?: (string | null | undefined)[]
  placeholder?: string
  disabled?: boolean
}

/**
 * Single-select combobox with free-text "Add custom" support.
 * Used for the Country field.
 */
export function ComboboxSingle({
  options,
  extraValues,
  value,
  onChange,
  placeholder,
  disabled,
}: BaseProps & {
  value: string
  onChange: (value: string) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const allOptions = React.useMemo(() => mergeUnique(options, extraValues), [options, extraValues])
  const filtered = React.useMemo(
    () => allOptions.filter((o) => o.toLowerCase().includes(query.trim().toLowerCase())),
    [allOptions, query],
  )
  const exactMatch = filtered.some((o) => o.toLowerCase() === query.trim().toLowerCase())
  const canAddCustom = query.trim().length > 0 && !exactMatch

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between font-normal"
          disabled={disabled}
        >
          <span className={cn('truncate', !value && 'text-muted-foreground')}>
            {value || placeholder || 'Select…'}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Search…" value={query} onValueChange={setQuery} />
          <CommandList>
            <CommandEmpty>{canAddCustom ? 'No match — add as custom below.' : 'No options.'}</CommandEmpty>
            <CommandGroup>
              {filtered.map((opt) => (
                <CommandItem
                  key={opt}
                  value={opt}
                  onSelect={() => {
                    onChange(opt)
                    setOpen(false)
                    setQuery('')
                  }}
                >
                  <Check
                    className={cn('mr-2 h-4 w-4', value.toLowerCase() === opt.toLowerCase() ? 'opacity-100' : 'opacity-0')}
                  />
                  {opt}
                </CommandItem>
              ))}
            </CommandGroup>
            {canAddCustom && (
              <CommandGroup>
                <CommandItem
                  value={`__add__${query.trim()}`}
                  onSelect={() => {
                    onChange(query.trim())
                    setOpen(false)
                    setQuery('')
                  }}
                  className="text-primary"
                >
                  <Plus className="mr-2 h-4 w-4" />
                  Add “{query.trim()}”
                </CommandItem>
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}

/**
 * Multi-select combobox with chip display, search and "Add custom".
 * Used for the Colors and Materials fields.
 */
export function ComboboxMulti({
  options,
  extraValues,
  values,
  onChange,
  placeholder,
  disabled,
}: BaseProps & {
  values: string[]
  onChange: (values: string[]) => void
}) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const allOptions = React.useMemo(() => mergeUnique(options, extraValues), [options, extraValues])
  const filtered = React.useMemo(
    () => allOptions.filter((o) => o.toLowerCase().includes(query.trim().toLowerCase())),
    [allOptions, query],
  )
  const exactMatch = filtered.some((o) => o.toLowerCase() === query.trim().toLowerCase())
  const canAddCustom = query.trim().length > 0 && !exactMatch

  const toggle = (opt: string) => {
    const lower = opt.toLowerCase()
    if (values.some((v) => v.toLowerCase() === lower)) {
      onChange(values.filter((v) => v.toLowerCase() !== lower))
    } else {
      onChange([...values, opt])
    }
  }

  const remove = (opt: string) => onChange(values.filter((v) => v !== opt))

  const addCustom = () => {
    const v = query.trim()
    if (!v) return
    if (!values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v])
    setQuery('')
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1.5 rounded-md border bg-card p-2 min-h-[42px]">
        {values.length === 0 && (
          <span className="self-center text-xs text-muted-foreground">{placeholder ?? 'No selection'}</span>
        )}
        {values.map((v) => (
          <Badge key={v} variant="secondary" className="gap-1 font-normal">
            {v}
            <button
              type="button"
              onClick={() => remove(v)}
              className="ml-0.5 rounded-full hover:bg-background/80"
              aria-label={`Remove ${v}`}
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            role="combobox"
            aria-expanded={open}
            className="w-full justify-between font-normal"
            disabled={disabled}
          >
            <span className="text-muted-foreground">Add {placeholder?.toLowerCase() ?? 'option'}…</span>
            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
          </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
          <Command shouldFilter={false}>
            <CommandInput placeholder="Search or type to add…" value={query} onValueChange={setQuery} />
            <CommandList>
              <CommandEmpty>{canAddCustom ? 'No match — add as custom below.' : 'No options.'}</CommandEmpty>
              <CommandGroup>
                {filtered.map((opt) => {
                  const selected = values.some((v) => v.toLowerCase() === opt.toLowerCase())
                  return (
                    <CommandItem
                      key={opt}
                      value={opt}
                      onSelect={() => toggle(opt)}
                    >
                      <Check
                        className={cn('mr-2 h-4 w-4', selected ? 'opacity-100' : 'opacity-0')}
                      />
                      {opt}
                    </CommandItem>
                  )
                })}
              </CommandGroup>
              {canAddCustom && (
                <CommandGroup>
                  <CommandItem
                    value={`__add__${query.trim()}`}
                    onSelect={addCustom}
                    className="text-primary"
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add “{query.trim()}”
                  </CommandItem>
                </CommandGroup>
              )}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </div>
  )
}

function mergeUnique(base: string[], extra: (string | null | undefined)[]): string[] {
  const set = new Set(base)
  for (const v of extra) {
    if (v && v.trim()) set.add(v.trim())
  }
  return Array.from(set)
}
