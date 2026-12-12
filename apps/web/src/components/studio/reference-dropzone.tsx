import { useRef, useState, type DragEvent } from 'react';
import { ImagePlus, Loader2, X } from 'lucide-react';
import { REFERENCE_IMAGE_MIME_TYPES, type Asset } from '@minkai/shared';
import { Button, Label, cn, toast } from '@minkai/ui';
import { AssetMedia } from './asset-media';

const ACCEPT = REFERENCE_IMAGE_MIME_TYPES.join(',');

export function ReferenceDropzone({
  reference,
  uploading,
  needsReference,
  onUpload,
  onClear,
}: {
  reference: Asset | null;
  uploading: boolean;
  needsReference: boolean;
  onUpload: (file: File) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function handleFiles(files: FileList | null): void {
    const file = files?.[0];
    if (!file) return;
    if (!(REFERENCE_IMAGE_MIME_TYPES as readonly string[]).includes(file.type)) {
      toast.error('Use a PNG, JPEG, or WebP image.');
      return;
    }
    onUpload(file);
  }

  function handleDrop(event: DragEvent<HTMLButtonElement>): void {
    event.preventDefault();
    setDragging(false);
    handleFiles(event.dataTransfer.files);
  }

  if (reference) {
    return (
      <div className="flex flex-col gap-1.5">
        <Label>Reference image</Label>
        <div className="flex items-center gap-3 rounded-lg border bg-secondary/40 p-2">
          <AssetMedia
            asset={reference}
            alt="Reference preview"
            variant="thumb"
            className="size-14 shrink-0 rounded-md"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">Reference attached</p>
            <p className="text-xs text-muted-foreground">
              {reference.width && reference.height
                ? `${reference.width}×${reference.height} · `
                : ''}
              drives image-to-{needsReference ? 'video' : 'image'}
            </p>
          </div>
          <Button variant="ghost" size="icon" aria-label="Remove reference" onClick={onClear}>
            <X aria-hidden />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <Label>
        Reference image{' '}
        {needsReference ? (
          <span className="text-destructive">(required)</span>
        ) : (
          <span className="text-muted-foreground">(optional)</span>
        )}
      </Label>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={cn(
          'flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed px-4 py-6 text-center transition-colors',
          dragging
            ? 'border-primary bg-primary/10'
            : 'border-input bg-secondary/30 hover:border-primary/60 hover:bg-secondary/60',
        )}
      >
        {uploading ? (
          <Loader2 aria-hidden className="size-5 animate-spin text-muted-foreground" />
        ) : (
          <ImagePlus aria-hidden className="size-5 text-muted-foreground" />
        )}
        <span className="text-sm font-medium">
          {uploading ? 'Uploading…' : 'Drag & drop or click to upload'}
        </span>
        <span className="text-xs text-muted-foreground">PNG, JPEG, WebP · up to 10 MB</span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        aria-label="Upload reference image"
        onChange={(event) => handleFiles(event.target.files)}
      />
    </div>
  );
}
