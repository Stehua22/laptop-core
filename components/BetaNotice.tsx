'use client';

import { useEffect, useState } from 'react';

const STORAGE_KEY = 'lc-beta-notice-ack';

/**
 * Full-screen warning shown before the site. It covers every page until the
 * visitor clicks "I understand". It comes back in a new browser session.
 * Animation: the screen fades in, the card rises in, and both fade out on continue.
 */
export default function BetaNotice() {
  const [open, setOpen] = useState(true); // true on first render, so the site is never visible before the warning
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(STORAGE_KEY) === '1') setOpen(false);
    } catch {
      // storage blocked: keep the notice up
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function accept() {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // ignore
    }
    setClosing(true);
    window.setTimeout(() => setOpen(false), 260);
  }

  if (!open) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="lc-beta-title"
      aria-describedby="lc-beta-desc"
      className={closing ? 'lc-beta-overlay lc-beta-out' : 'lc-beta-overlay'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        background: 'var(--bg, #0f1219)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <style>{`
        @keyframes lc-beta-fade-in { from { opacity: 0; } to { opacity: 1; } }
        @keyframes lc-beta-fade-out { from { opacity: 1; } to { opacity: 0; } }
        @keyframes lc-beta-rise {
          from { opacity: 0; transform: translateY(18px) scale(0.98); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes lc-beta-sink {
          from { opacity: 1; transform: translateY(0) scale(1); }
          to { opacity: 0; transform: translateY(10px) scale(0.98); }
        }
        .lc-beta-overlay { animation: lc-beta-fade-in 0.3s ease both; }
        .lc-beta-overlay.lc-beta-out { animation: lc-beta-fade-out 0.26s ease both; }
        .lc-beta-card { animation: lc-beta-rise 0.45s cubic-bezier(0.16, 1, 0.3, 1) 0.08s both; }
        .lc-beta-overlay.lc-beta-out .lc-beta-card { animation: lc-beta-sink 0.26s ease both; }
        .lc-beta-btn { transition: opacity 0.15s, transform 0.15s; }
        .lc-beta-btn:hover { opacity: 0.9; }
        .lc-beta-btn:active { transform: scale(0.98); }
        @media (prefers-reduced-motion: reduce) {
          .lc-beta-overlay, .lc-beta-card, .lc-beta-overlay.lc-beta-out, .lc-beta-overlay.lc-beta-out .lc-beta-card { animation: none !important; }
        }
      `}</style>

      <div
        className="lc-beta-card"
        style={{
          width: '100%',
          maxWidth: 460,
          background: 'var(--surface, #171b25)',
          border: '1px solid var(--border, #262c3a)',
          borderTop: '3px solid #d97706',
          borderRadius: 10,
          padding: '28px 26px 24px',
          color: 'var(--text, #eef0f5)',
        }}
      >
        <div
          style={{
            fontSize: 11,
            fontWeight: 700,
            letterSpacing: '0.1em',
            textTransform: 'uppercase',
            color: '#d97706',
            marginBottom: 10,
          }}
        >
          Beta notice
        </div>

        <h2
          id="lc-beta-title"
          style={{ margin: 0, fontSize: 22, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.25 }}
        >
          Don&rsquo;t buy a membership yet
        </h2>

        <p
          id="lc-beta-desc"
          style={{ margin: '12px 0 0', fontSize: 14.5, lineHeight: 1.6, color: 'var(--text-muted, #98a1b3)' }}
        >
          LaptopCore is still in beta. Please don&rsquo;t purchase a Premium or Ultra membership right now. Features
          may change, break or be unfinished while we test, so wait until the beta is over before paying for anything.
        </p>

        <button
          className="lc-beta-btn"
          onClick={accept}
          autoFocus
          style={{
            marginTop: 22,
            width: '100%',
            border: 'none',
            borderRadius: 8,
            background: 'var(--accent, #4a74e0)',
            color: '#fff',
            fontSize: 14,
            fontWeight: 600,
            padding: '11px 16px',
            cursor: 'pointer',
            fontFamily: 'inherit',
          }}
        >
          I understand, continue
        </button>
      </div>
    </div>
  );
}