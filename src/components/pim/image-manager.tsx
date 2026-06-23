'use client'

import { useCallback, useRef, useState } from 'react'
import { useDropzone } from 'react-dropzone'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  useSortable,
  horizontalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ImageIcon, Star, Trash2, UploadCloud, Loader2, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { api, ApiError } from '@/lib/api-client'
import type { ProductImage } from '@/lib/types'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

interface Props {
  images: ProductImage[]
  onChange: (images: ProductImage[]) => void
}

export function ImageManager({ images, onChange }: Props) {
  const [uploading, setUploading] = useState(false)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  const onDrop = useCallback(
    async (accepted: File[]) => {
      if (accepted.length === 0) return
      setUploading(true)
      try {
        const results = await api.uploadImages(accepted)
        const next = [...images]
        results.forEach((r) => {
          next.push({
            imageUrl: r.imageUrl,
            thumbUrl: r.thumbUrl,
            isPrimary: next.length === 0,
            sortOrder: next.length,
          })
        })
        onChange(next)
        toast.success(`Uploaded ${results.length} image${results.length > 1 ? 's' : ''}`)
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : 'Upload failed')
      } finally {
        setUploading(false)
      }
    },
    [images, onChange],
  )

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'image/*': ['.jpg', '.jpeg', '.png', '.webp', '.gif'] },
    multiple: true,
  })

  const ids = images.map((_, i) => `img-${i}`)

  const handleDragEnd = (e: DragEndEvent) => {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const oldIndex = ids.indexOf(active.id as string)
    const newIndex = ids.indexOf(over.id as string)
    if (oldIndex < 0 || newIndex < 0) return
    const reordered = arrayMove(images, oldIndex, newIndex).map((img, i) => ({
      ...img,
      sortOrder: i,
      isPrimary: i === 0 ? img.isPrimary : false,
    }))
    // Keep whatever the primary currently is, but if none set primary to first.
    const hasPrimary = reordered.some((i) => i.isPrimary)
    if (!hasPrimary && reordered.length) reordered[0].isPrimary = true
    onChange(reordered)
  }

  const setPrimary = (index: number) => {
    onChange(images.map((img, i) => ({ ...img, isPrimary: i === index })))
  }

  const remove = (index: number) => {
    const next = images.filter((_, i) => i !== index).map((img, i) => ({ ...img, sortOrder: i }))
    if (next.length && !next.some((i) => i.isPrimary)) next[0].isPrimary = true
    onChange(next)
  }

  // Replace a single image in-place: uploads the new file, swaps the URL +
  // thumbUrl, and preserves isPrimary + sortOrder.  Used when staff want to
  // swap a product photo without losing its position or primary status.
  const [replacingIndex, setReplacingIndex] = useState<number | null>(null)
  const replace = useCallback(
    async (index: number, file: File) => {
      setReplacingIndex(index)
      try {
        const results = await api.uploadImages([file])
        const r = results[0]
        const next = images.map((img, i) =>
          i === index
            ? { ...img, imageUrl: r.imageUrl, thumbUrl: r.thumbUrl }
            : img,
        )
        onChange(next)
        toast.success('Image replaced — sort order + primary status preserved')
      } catch (e) {
        toast.error(e instanceof ApiError ? e.message : 'Replace failed')
      } finally {
        setReplacingIndex(null)
      }
    },
    [images, onChange],
  )

  return (
    <div className="space-y-4">
      <div
        {...getRootProps()}
        className={cn(
          'flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed px-6 py-8 text-center transition-colors',
          isDragActive
            ? 'border-primary bg-primary/5'
            : 'border-muted-foreground/25 hover:border-muted-foreground/50',
        )}
      >
        <input {...getInputProps()} />
        {uploading ? (
          <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" />
        ) : (
          <UploadCloud className="h-7 w-7 text-muted-foreground" />
        )}
        <p className="mt-2 text-sm font-medium">
          {uploading ? 'Uploading & compressing…' : isDragActive ? 'Drop images here' : 'Drag & drop images here'}
        </p>
        <p className="text-xs text-muted-foreground">
          or click to browse · JPG, PNG, WEBP · auto-compressed + thumbnails generated
        </p>
      </div>

      {images.length > 0 && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={ids} strategy={horizontalListSortingStrategy}>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
              {images.map((img, index) => (
                <ImageTile
                  key={ids[index]}
                  id={ids[index]}
                  image={img}
                  replacing={replacingIndex === index}
                  onSetPrimary={() => setPrimary(index)}
                  onRemove={() => remove(index)}
                  onReplace={(file) => replace(index, file)}
                />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}

      {images.length === 0 && (
        <p className="flex items-center justify-center gap-2 rounded-md border border-dashed py-6 text-xs text-muted-foreground">
          <ImageIcon className="h-4 w-4" />
          No images yet. The first uploaded image becomes the primary by default.
        </p>
      )}
    </div>
  )
}

function ImageTile({
  id,
  image,
  replacing,
  onSetPrimary,
  onRemove,
  onReplace,
}: {
  id: string
  image: ProductImage
  replacing: boolean
  onSetPrimary: () => void
  onRemove: () => void
  onReplace: (file: File) => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })
  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
  }

  // Hidden file input for the Replace action.  When the user clicks Replace,
  // we programmatically click this input to open the file picker.
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleReplaceClick = () => {
    fileInputRef.current?.click()
  }

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) onReplace(file)
    // Reset the input so the same file can be selected again later.
    e.target.value = ''
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        'group relative aspect-square overflow-hidden rounded-lg border bg-muted',
        image.isPrimary && 'ring-2 ring-primary ring-offset-1',
      )}
    >
      {replacing ? (
        <div className="flex h-full w-full items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : (
        <img
          src={image.thumbUrl ?? image.imageUrl}
          alt=""
          className="h-full w-full cursor-grab object-cover active:cursor-grabbing"
          {...attributes}
          {...listeners}
        />
      )}
      {image.isPrimary && (
        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
          <Star className="h-2.5 w-2.5 fill-current" />
          Primary
        </span>
      )}
      {/* Hidden file input for Replace */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={handleFileSelected}
      />
      <div className="absolute inset-x-0 bottom-0 flex justify-end gap-1 bg-gradient-to-t from-black/70 to-transparent p-1.5 opacity-0 transition-opacity group-hover:opacity-100">
        {!image.isPrimary && (
          <Button
            type="button"
            variant="secondary"
            size="icon"
            className="h-7 w-7"
            onClick={onSetPrimary}
            aria-label="Set as primary"
          >
            <Star className="h-3.5 w-3.5" />
          </Button>
        )}
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="h-7 w-7"
          onClick={handleReplaceClick}
          disabled={replacing}
          aria-label="Replace image"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="icon"
          className="h-7 w-7 text-destructive hover:text-destructive"
          onClick={onRemove}
          aria-label="Delete image"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}
