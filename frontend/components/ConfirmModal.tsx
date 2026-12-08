"use client";

import { X, AlertTriangle } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

interface ConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  type?: "danger" | "warning" | "info";
}

export default function ConfirmModal({
  isOpen,
  onClose,
  onConfirm,
  title = "Confirm Action",
  message,
  confirmText = "Confirm",
  cancelText = "Cancel",
  type = "warning",
}: ConfirmModalProps) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  if (!isOpen || !mounted) return null;

  const handleConfirm = () => {
    onConfirm();
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-fade-in"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.5)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="bg-surface rounded-xl shadow-2xl max-w-md w-full border border-border overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between p-4 border-b border-border">
          <h2
            className="text-[15px] font-bold text-text-primary"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            {title}
          </h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-border-light transition-all border-0 bg-transparent cursor-pointer"
          >
            <X size={18} className="text-text-muted" />
          </button>
        </div>

        <div className="p-6 text-center">
          <div className="mb-4 flex justify-center">
            <AlertTriangle
              size={48}
              className={
                type === "danger"
                  ? "text-danger"
                  : type === "warning"
                  ? "text-warning"
                  : "text-primary"
              }
            />
          </div>
          <p
            className="text-[14px] text-text-secondary leading-relaxed whitespace-pre-line"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            {message}
          </p>
        </div>

        <div className="p-4 border-t border-border bg-background/30 flex gap-2">
          <button onClick={onClose} className="btn-secondary flex-1">
            {cancelText}
          </button>
          <button
            onClick={handleConfirm}
            className={`flex-1 ${
              type === "danger"
                ? "bg-danger text-white hover:bg-danger/90"
                : type === "warning"
                ? "bg-warning text-white hover:bg-warning/90"
                : "btn-primary"
            } px-4 py-2 rounded-lg text-[13px] font-semibold border-0 cursor-pointer transition-all`}
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
