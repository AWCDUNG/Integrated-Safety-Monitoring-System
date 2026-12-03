// src/hooks/useEscapeKey.js
// Đóng modal / overlay khi người dùng bấm phím Escape
import { useEffect } from 'react';

export default function useEscapeKey(active, onEscape) {
  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onEscape();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [active, onEscape]);
}
