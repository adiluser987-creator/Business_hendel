import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface BottomSheetModalProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  maxWidthClass?: string;
  headerSlot?: React.ReactNode;
  children: React.ReactNode;
}

export const BottomSheetModal: React.FC<BottomSheetModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-lg',
  headerSlot,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`sheet-enter bg-white border border-[#E5E1D8] rounded-t-3xl sm:rounded-2xl ${maxWidthClass} w-full max-h-[92dvh] flex flex-col shadow-2xl overflow-hidden`}
      >
        {/* Mobile drag affordance */}
        <div className="pt-2.5 pb-1 flex justify-center sm:hidden shrink-0">
          <div className="w-10 h-1 bg-stone-300 rounded-full" />
        </div>

        {/* Sticky sheet header */}
        {(title || headerSlot) && (
          <div className="px-5 sm:px-6 pt-2 sm:pt-5 pb-3.5 border-b border-[#ECE9E1] flex items-start justify-between gap-3 shrink-0 bg-white">
            <div className="min-w-0 flex-1">
              {headerSlot ? (
                headerSlot
              ) : (
                <>
                  <h3 className="text-base sm:text-lg font-display font-bold text-stone-900 leading-snug">
                    {title}
                  </h3>
                  {subtitle && (
                    <p className="text-xs text-stone-500 mt-0.5 leading-relaxed">{subtitle}</p>
                  )}
                </>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] -mr-2 -mt-1 flex items-center justify-center rounded-xl text-stone-500 hover:text-stone-900 hover:bg-stone-100 transition-colors shrink-0"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        {/* Scrollable sheet body */}
        <div className="flex-1 min-h-0 touch-scroll px-5 sm:px-6 py-4 sm:py-5 overflow-y-auto overscroll-y-contain pb-safe">
          {children}
        </div>
      </div>
    </div>
  );
};
