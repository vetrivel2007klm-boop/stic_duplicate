"use client";

import { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Upload, FileText, Loader2, CheckCircle } from "lucide-react";
import { api } from "@/lib/api";

interface UploadSignedOfferModalProps {
  isOpen: boolean;
  onClose: () => void;
  internshipId: string;
  studentName: string;
  onSuccess: () => void;
}

export default function UploadSignedOfferModal({
  isOpen,
  onClose,
  internshipId,
  studentName,
  onSuccess,
}: UploadSignedOfferModalProps) {
  const [mounted, setMounted] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      // Validate file type
      const validTypes = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
      if (!validTypes.includes(file.type)) {
        setError("Please select a PDF or image file (JPEG, PNG)");
        return;
      }

      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        setError("File size must be less than 10MB");
        return;
      }

      setSelectedFile(file);
      setError("");

      // Create preview for images
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
      } else {
        setPreviewUrl(null);
      }
    }
  };

  const handleUpload = async () => {
    if (!selectedFile) {
      setError("Please select a file to upload");
      return;
    }

    setUploading(true);
    setError("");

    try {
      await api.uploadSignedOffer(internshipId, selectedFile);
      setSuccess(true);
      
      // Auto-close after success and trigger refresh
      setTimeout(() => {
        onSuccess();
        handleClose();
      }, 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to upload signed offer letter");
    } finally {
      setUploading(false);
    }
  };

  const handleClose = () => {
    setSelectedFile(null);
    setError("");
    setSuccess(false);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
    onClose();
  };

  if (!isOpen || !mounted) return null;

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !uploading) {
          handleClose();
        }
      }}
    >
      <div 
        className="bg-surface rounded-xl shadow-2xl max-w-md w-full border border-border overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div>
            <h2 className="text-[15px] font-bold text-text-primary" style={{ fontFamily: "Sora, sans-serif" }}>
              Upload Signed Offer Letter
            </h2>
            <p className="text-[11px] text-text-muted mt-0.5">
              {studentName}
            </p>
          </div>
          <button
            onClick={handleClose}
            className="p-1.5 rounded-lg hover:bg-border-light transition-all border-0 bg-transparent cursor-pointer"
            disabled={uploading}
          >
            <X size={18} className="text-text-muted" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5">
          {success ? (
            <div className="flex flex-col items-center justify-center py-8">
              <CheckCircle size={48} className="text-success mb-3" />
              <p className="text-[14px] font-semibold text-text-primary mb-1">
                Upload Successful!
              </p>
              <p className="text-[12px] text-text-muted text-center">
                Signed offer letter uploaded. You can now activate the internship.
              </p>
            </div>
          ) : (
            <>
              {error && (
                <div className="mb-4 p-3 bg-danger-light rounded-lg text-danger text-[12px] font-medium">
                  {error}
                </div>
              )}

              {/* File Input */}
              <div className="mb-4">
                <label className="block text-[12px] font-medium text-text-primary mb-2">
                  Select Signed Document *
                </label>
                <div className="relative">
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleFileChange}
                    className="hidden"
                    id="file-upload"
                    disabled={uploading}
                  />
                  <label
                    htmlFor="file-upload"
                    className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-border rounded-lg cursor-pointer hover:border-primary/40 transition-all bg-background/30"
                  >
                    {selectedFile ? (
                      <div className="flex flex-col items-center">
                        <FileText size={32} className="text-primary mb-2" />
                        <p className="text-[12px] font-medium text-text-primary text-center px-2">
                          {selectedFile.name}
                        </p>
                        <p className="text-[10px] text-text-muted mt-1">
                          {(selectedFile.size / 1024).toFixed(1)} KB
                        </p>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center">
                        <Upload size={32} className="text-text-muted mb-2" />
                        <p className="text-[12px] font-medium text-text-primary">
                          Click to upload
                        </p>
                        <p className="text-[10px] text-text-muted mt-1">
                          PDF, JPEG, or PNG (Max 10MB)
                        </p>
                      </div>
                    )}
                  </label>
                </div>
              </div>

              {/* Image Preview */}
              {previewUrl && (
                <div className="mb-4">
                  <label className="block text-[12px] font-medium text-text-primary mb-2">
                    Preview
                  </label>
                  <div className="border border-border rounded-lg overflow-hidden">
                    <img
                      src={previewUrl}
                      alt="Preview"
                      className="w-full h-auto max-h-64 object-contain bg-background"
                    />
                  </div>
                </div>
              )}

              {/* Instructions */}
              <div className="bg-primary-light/20 border border-primary/20 rounded-lg p-3 mb-4">
                <p className="text-[11px] text-text-secondary">
                  <strong>Note:</strong> Upload the signed copy of the offer letter. After uploading, you&apos;ll be able to activate the internship from the Actions menu.
                </p>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        {!success && (
          <div className="flex items-center gap-2 p-4 border-t border-border bg-background/30">
            <button
              onClick={handleClose}
              className="btn-secondary flex-1"
              disabled={uploading}
            >
              Cancel
            </button>
            <button
              onClick={handleUpload}
              className="btn-primary flex-1"
              disabled={!selectedFile || uploading}
            >
              {uploading ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  Uploading...
                </>
              ) : (
                <>
                  <Upload size={15} />
                  Upload
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
