"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

interface PaginationControlsProps {
  currentPage: number;
  totalItems: number;
  pageSize?: number;
  onPageChange: (page: number) => void;
  itemLabel?: string;
}

export default function PaginationControls({
  currentPage,
  totalItems,
  pageSize = 10,
  onPageChange,
  itemLabel = "records",
}: PaginationControlsProps) {
  if (totalItems === 0) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(totalItems, safePage * pageSize);

  const pageNumbers: number[] = [];
  for (let p = 1; p <= totalPages; p++) {
    if (p === 1 || p === totalPages || Math.abs(p - safePage) <= 1) {
      pageNumbers.push(p);
    }
  }

  return (
    <div className="px-4 py-3 border-t border-border-light flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <p className="text-[11px] text-text-muted m-0">
        Showing <strong className="text-text-primary">{start}</strong>–
        <strong className="text-text-primary">{end}</strong> of{" "}
        <strong className="text-text-primary">{totalItems}</strong> {itemLabel}
      </p>
      {totalPages > 1 && (
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => onPageChange(safePage - 1)}
            className="btn-secondary py-1 px-2.5 text-[11px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft size={13} /> Prev
          </button>
          {pageNumbers.map((page, idx) => {
            const prev = pageNumbers[idx - 1];
            const showEllipsis = prev !== undefined && page - prev > 1;
            return (
              <span key={page} className="inline-flex items-center gap-1">
                {showEllipsis && <span className="px-1 text-[11px] text-text-muted">...</span>}
                <button
                  type="button"
                  onClick={() => onPageChange(page)}
                  className={`min-w-[28px] h-7 px-2 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                    page === safePage
                      ? "bg-primary text-white border-primary"
                      : "bg-surface text-text-secondary border-border hover:border-primary/40 hover:text-primary"
                  }`}
                >
                  {page}
                </button>
              </span>
            );
          })}
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => onPageChange(safePage + 1)}
            className="btn-secondary py-1 px-2.5 text-[11px] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            Next <ChevronRight size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
