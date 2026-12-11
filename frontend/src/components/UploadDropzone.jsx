import { useEffect, useId, useMemo, useRef, useState } from "react";
import { ImagePlus, Upload, X } from "lucide-react";

export default function UploadDropzone({
  label,
  helperText,
  files,
  onFilesChange,
  maxFiles = 5,
  required = false,
  disabled = false,
  scanning = false,
  compact = false,
  buttonLabel = "Select screenshots",
}) {
  const inputId = useId();
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);

  const previews = useMemo(
    () =>
      files.map((file) => ({
        file,
        key: `${file.name}-${file.size}-${file.lastModified}`,
        url: URL.createObjectURL(file),
      })),
    [files]
  );

  useEffect(() => {
    return () => {
      for (const preview of previews) {
        URL.revokeObjectURL(preview.url);
      }
    };
  }, [previews]);

  function appendFiles(fileList) {
    if (disabled || !fileList || fileList.length === 0) return;
    const incoming = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
    if (incoming.length === 0) return;

    const existing = new Set(files.map((f) => `${f.name}-${f.size}-${f.lastModified}`));
    const merged = [...files];
    for (const file of incoming) {
      const key = `${file.name}-${file.size}-${file.lastModified}`;
      if (!existing.has(key) && merged.length < maxFiles) {
        merged.push(file);
        existing.add(key);
      }
    }
    onFilesChange(merged);
  }

  function removeFile(idx) {
    onFilesChange(files.filter((_, i) => i !== idx));
  }

  return (
    <div className="flex h-full flex-col space-y-2.5">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={inputId} className="text-sm font-medium text-ink">
          {label}
          {required && <span className="ml-2 text-xs font-medium text-accent-dark">Wajib</span>}
        </label>
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          {files.length}/{maxFiles}
        </span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          appendFiles(e.dataTransfer.files);
        }}
        className={`flex flex-1 flex-col justify-between rounded-xl border border-dashed p-5 transition-colors duration-150 ${
          isDragging
            ? "border-accent bg-accent-soft"
            : "border-line-strong bg-muted/50 hover:border-ink-muted"
        } ${disabled ? "opacity-60" : ""}`}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          multiple={maxFiles > 1}
          disabled={disabled}
          onChange={(e) => {
            appendFiles(e.target.files);
            e.target.value = "";
          }}
          className="sr-only"
        />

        <div
          className={`flex flex-col gap-4 ${
            compact ? "h-full justify-between" : "sm:flex-row sm:items-center sm:justify-between"
          }`}
        >
          <div className="flex items-start gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-surface text-ink-muted">
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0 space-y-0.5">
              <p className="text-sm font-medium text-ink">Lepas file PNG, JPG, atau WebP di sini</p>
              <p className="text-xs leading-relaxed text-ink-muted">{helperText}</p>
            </div>
          </div>

          <div
            className={`flex shrink-0 items-center gap-2 ${
              compact ? "w-full pt-1" : "w-full sm:w-auto"
            }`}
          >
            <button
              type="button"
              disabled={disabled || files.length >= maxFiles}
              onClick={() => inputRef.current?.click()}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink shadow-card transition-colors hover:bg-muted disabled:opacity-50 ${
                compact ? "flex-1" : "w-full sm:w-auto"
              }`}
            >
              <Upload className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              <span className="whitespace-nowrap">{buttonLabel}</span>
            </button>

            {files.length > 0 && (
              <button
                type="button"
                disabled={disabled}
                onClick={() => onFilesChange([])}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl px-3 text-xs font-medium text-ink-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-50"
              >
                Bersihkan
              </button>
            )}
          </div>
        </div>

        {previews.length > 0 && (
          <ul className="mt-4 grid grid-cols-2 gap-2.5 border-t border-line pt-4 sm:grid-cols-3">
            {previews.map((item, idx) => (
              <li
                key={item.key}
                className="overflow-hidden rounded-lg border border-line bg-surface"
              >
                <div className="relative overflow-hidden">
                  <img
                    src={item.url}
                    alt={item.file.name}
                    width={320}
                    height={180}
                    className="aspect-video w-full object-cover"
                  />
                  {scanning && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-accent/[0.06]"
                    >
                      <div className="animate-scan-sweep h-5 w-full bg-gradient-to-b from-transparent via-accent/35 to-transparent">
                        <div className="h-[1.5px] w-full bg-accent" />
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex items-center justify-between gap-1.5 px-2.5 py-1.5">
                  <span className="truncate text-[11px] text-ink-muted" title={item.file.name}>
                    {item.file.name}
                  </span>
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => removeFile(idx)}
                    aria-label={`Remove ${item.file.name}`}
                    className="-my-1 -mr-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-md text-ink-muted hover:bg-muted hover:text-ink"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
