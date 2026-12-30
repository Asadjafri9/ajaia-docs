import { useCallback, useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { AlertCircle, FileUp, Loader2, UploadCloud, X } from 'lucide-react';
import { apiClient } from '../api/client';
import type { DocumentDetail } from '../types';

export const ALLOWED_EXTENSIONS = ['.txt', '.md', '.docx'] as const;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

interface UploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploaded: (doc: DocumentDetail) => void;
}

export function validateUploadFile(file: File): string | null {
  const nameLower = file.name.toLowerCase();
  const hasAllowedExtension = ALLOWED_EXTENSIONS.some((ext) =>
    nameLower.endsWith(ext)
  );
  if (!hasAllowedExtension) {
    return `Unsupported file type "${file.name}". Supported formats: .txt, .md, .docx.`;
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    return `File is too large (${(file.size / (1024 * 1024)).toFixed(
      2
    )} MB). Maximum allowed size is 5 MB.`;
  }
  if (file.size === 0) {
    return 'Selected file is empty.';
  }
  return null;
}

export function UploadModal({ isOpen, onClose, onUploaded }: UploadModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [customTitle, setCustomTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const resetForm = useCallback(() => {
    setSelectedFile(null);
    setCustomTitle('');
    setError(null);
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }, []);

  const handleResetAndClose = useCallback(() => {
    if (isUploading) return;
    resetForm();
    onClose();
  }, [isUploading, onClose, resetForm]);

  useEffect(() => {
    if (!isOpen) {
      resetForm();
      return;
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        handleResetAndClose();
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handleResetAndClose, resetForm]);

  if (!isOpen) return null;

  function handleFileSelected(file: File | undefined | null) {
    if (!file) return;
    const validationError = validateUploadFile(file);
    if (validationError) {
      setError(validationError);
      setSelectedFile(null);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
      return;
    }
    setError(null);
    setSelectedFile(file);
    const defaultTitle = file.name.replace(/\.[^.]+$/, '');
    setCustomTitle(defaultTitle);
  }

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    handleFileSelected(e.target.files?.[0]);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelected(e.dataTransfer.files?.[0]);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!selectedFile) {
      setError('Please choose a .txt, .md, or .docx file to upload.');
      return;
    }
    const validationError = validateUploadFile(selectedFile);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setIsUploading(true);
    try {
      const created = await apiClient.uploadDocument(
        selectedFile,
        customTitle.trim() || undefined
      );
      resetForm();
      onUploaded(created);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Failed to import document.'
      );
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1A1918]/35 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          handleResetAndClose();
        }
      }}
    >
      <div className="modal-enter w-full max-w-lg rounded-2xl bg-[#FCFBF8] shadow-[0_20px_50px_-12px_rgba(26,25,24,0.22)] border border-[#E3DFD6] overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E3DFD6]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-[#F9EBE6] text-[#C45335] flex items-center justify-center">
              <FileUp className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="upload-modal-title"
                className="font-display text-base font-semibold text-[#1A1918]"
              >
                Import Document
              </h2>
              <p className="text-xs text-[#57534E]">
                Supported formats: <strong>.txt</strong>, <strong>.md</strong>,{' '}
                <strong>.docx</strong> (max 5 MB)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Close upload modal"
            className="rounded-lg p-1.5 text-[#8A837A] hover:bg-[#EFECE4] hover:text-[#1A1918] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-[#C45335]/30 bg-[#F9EBE6] px-3.5 py-2.5 text-xs text-[#A94328]"
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors cursor-pointer ${
              isDragging
                ? 'border-[#C45335] bg-[#F9EBE6]/70'
                : 'border-[#D0C9BC] bg-[#F7F5F0]/70 hover:border-[#C45335] hover:bg-[#F9EBE6]/30'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.md,.docx"
              aria-label="Choose file to upload"
              onChange={handleFileChange}
              className="hidden"
            />
            <UploadCloud className="mx-auto h-9 w-9 text-[#C45335] mb-2" />
            {selectedFile ? (
              <div>
                <p className="text-sm font-semibold text-[#1A1918]">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-[#57534E] mt-0.5">
                  {(selectedFile.size / 1024).toFixed(1)} KB · Click to replace
                </p>
              </div>
            ) : (
              <div>
                <p className="text-sm font-medium text-[#1A1918]">
                  Drag & drop a file here, or{' '}
                  <span className="text-[#C45335] underline">browse</span>
                </p>
                <p className="text-xs text-[#57534E] mt-1">
                  Converts .txt, .md, or .docx directly into an editable Ajaia
                  document (max 5 MB)
                </p>
              </div>
            )}
          </div>

          <div>
            <label
              htmlFor="upload-doc-title"
              className="block text-xs font-medium text-[#1A1918] mb-1"
            >
              Document Title (optional)
            </label>
            <input
              id="upload-doc-title"
              type="text"
              value={customTitle}
              onChange={(e) => setCustomTitle(e.target.value)}
              placeholder="Defaults to uploaded filename"
              className="w-full rounded-lg border border-[#D0C9BC] bg-[#F7F5F0]/50 px-3 py-2 text-sm text-[#1A1918] placeholder:text-[#8A837A] focus:border-[#C45335] focus:bg-[#FCFBF8] focus:outline-none focus:ring-2 focus:ring-[#C45335]/15"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={isUploading}
              onClick={handleResetAndClose}
              className="rounded-lg border border-[#D0C9BC] px-4 py-2 text-xs font-medium text-[#1A1918] hover:bg-[#EFECE4] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isUploading || !selectedFile}
              className="inline-flex items-center gap-2 rounded-lg bg-[#C45335] px-4 py-2 text-xs font-semibold text-[#FCFBF8] hover:bg-[#A94328] disabled:opacity-50 cursor-pointer"
            >
              {isUploading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Import & Open
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
