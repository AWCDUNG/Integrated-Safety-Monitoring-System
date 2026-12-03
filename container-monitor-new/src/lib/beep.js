// File: src/lib/beep.js
// ★ Shared audio alarm — tránh duplicate qua 3 pages (Gas, Security, Motion)

/**
 * Phát 3 tiếng beep ngắn cảnh báo (880Hz, square wave)
 * Sử dụng Web Audio API — tự xử lý khi trình duyệt chặn autoplay
 */
export const beep = () => {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.25, 0.5].forEach((delay) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'square';
      o.frequency.value = 880;
      g.gain.value = 0.15;
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + delay);
      o.stop(ctx.currentTime + delay + 0.18);
    });
    setTimeout(() => ctx.close(), 1200);
  } catch { /* trình duyệt chặn âm thanh */ }
};

