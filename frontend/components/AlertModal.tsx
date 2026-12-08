"use client";

import { X, AlertCircle, CheckCircle, AlertTriangle, Info } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

interface AlertModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  message: string;
  type?: "success" | "error" | "warning" | "info";
  onConfirm?: () => void;
  confirmText?: string;
  cancelText?: string;
  showCancel?: boolean;
}

export default function AlertModal({
  isOpen,
  onClose,
  title,
  message,
  type = "info",
  onConfirm,
  confirmText = "OK",
  cancelText = "Cancel",
  showCancel = false,
}: AlertModalProps) {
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

  const getIcon = () => {
    switch (type) {
      case "success":
        return <CheckCircle size={48} className="text-success" />;
      case "error":
        return <AlertCircle size={48} className="text-danger" />;
      case "warning":
        return <AlertTriangle size={48} className="text-warning" />;
      default:
        return <Info size={48} className="text-primary" />;
    }
  };

  const getTitle = () => {
    if (title) return title;
    switch (type) {
      case "success":
        return "Success";
      case "error":
        return "Error";
      case "warning":
        return "Warning";
      default:
        return "Information";
    }
  };

  const handleConfirm = () => {
    if (onConfirm) {
      onConfirm();
    }
    onClose();
  };

  const modalContent = (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 animate-fade-in backdrop-blur-sm"
      style={{ backgroundColor: "rgba(0, 0, 0, 0.4)" }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="bg-surface rounded-2xl shadow-xl max-w-sm w-full border border-border/50 overflow-hidden animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 text-center">
          <div className="mb-3 flex justify-center">
            {type === "success" && <CheckCircle size={32} className="text-success" />}
            {type === "error" && <AlertCircle size={32} className="text-danger" />}
            {type === "warning" && <AlertTriangle size={32} className="text-warning" />}
            {type === "info" && <Info size={32} className="text-primary" />}
          </div>
          <p
            className="text-[13px] text-text-primary leading-relaxed mb-4"
            style={{ fontFamily: "Sora, sans-serif" }}
          >
            {message}
          </p>
          {showCancel ? (
            <div className="flex gap-2">
              <button
                onClick={onClose}
                className="flex-1 py-2 px-4 rounded-lg bg-background text-text-secondary hover:bg-border-light transition-all text-[12px] font-semibold border-0 cursor-pointer"
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                {cancelText}
              </button>
              <button
                onClick={handleConfirm}
                className="flex-1 py-2 px-4 rounded-lg bg-primary text-white hover:bg-primary-vivid transition-all text-[12px] font-semibold border-0 cursor-pointer"
                style={{ fontFamily: "Sora, sans-serif" }}
              >
                {confirmText}
              </button>
            </div>
          ) : (
            <button
              onClick={onClose}
              className="w-full py-2 px-4 rounded-lg bg-primary text-white hover:bg-primary-vivid transition-all text-[12px] font-semibold border-0 cursor-pointer"
              style={{ fontFamily: "Sora, sans-serif" }}
            >
              {confirmText}
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
