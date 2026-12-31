"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function GuardPagination({
  label,
  page,
  totalItems,
  pageSize,
  onPageChange,
}: {
  label: string;
  page: number;
  totalItems: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalPages <= 1) return null;

  const currentPage = Math.min(Math.max(1, page), totalPages);
  const start = (currentPage - 1) * pageSize;
  const end = Math.min(start + pageSize, totalItems);

  return (
    <nav aria-label={label} className="mt-3 flex items-center justify-between gap-2">
      <button
        type="button"
        onClick={() => onPageChange(Math.max(1, currentPage - 1))}
        disabled={currentPage <= 1}
        className="inline-flex h-14 shrink-0 items-center gap-1 rounded-2xl border-4 border-black bg-white px-4 text-base font-black text-black active:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
      >
        <ChevronLeft size={20} /> Prev
      </button>

      <div className="min-w-0 text-center">
        <p className="text-base font-black leading-tight text-black">
          Page {currentPage} of {totalPages}
        </p>
        <p className="text-sm font-semibold text-slate-600">
          {start + 1}–{end} of {totalItems}
        </p>
      </div>

      <button
        type="button"
        onClick={() => onPageChange(Math.min(totalPages, currentPage + 1))}
        disabled={currentPage >= totalPages}
        className="inline-flex h-14 shrink-0 items-center gap-1 rounded-2xl border-4 border-black bg-white px-4 text-base font-black text-black active:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
      >
        Next <ChevronRight size={20} />
      </button>
    </nav>
  );
}
