'use client';

import { useEffect, useRef } from 'react';
import type { Dispatch, FocusEvent, KeyboardEvent, SetStateAction } from 'react';

/**
 * Shared dismissal behaviour for the read/archive controls: pointer down
 * outside the wrapper, focus leaving it, and Escape all close the popover.
 */
export function usePopoverDismiss(
  open: boolean,
  setOpen: Dispatch<SetStateAction<boolean>>
) {
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutside = (event: PointerEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('pointerdown', closeOnOutside);
    return () => window.removeEventListener('pointerdown', closeOnOutside);
  }, [open, setOpen]);

  const onBlurCapture = (event: FocusEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      setOpen(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') setOpen(false);
  };

  return { wrapperRef, onBlurCapture, onKeyDown };
}
