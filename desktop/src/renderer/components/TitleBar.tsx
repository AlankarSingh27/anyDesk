export function TitleBar() {
  return (
    <header className="titlebar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 20 20">
            <rect x="2" y="3.5" width="11" height="8" rx="2" />
            <rect x="7" y="8.5" width="11" height="8" rx="2" />
          </svg>
        </span>
        <span className="brand-name">RemoteDesk</span>
      </div>
      <div className="window-controls">
        <button
          className="win-btn"
          aria-label="Minimize"
          onClick={() => window.remoteDesk.window.minimize()}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M2 6h8" />
          </svg>
        </button>
        <button
          className="win-btn"
          aria-label="Maximize"
          onClick={() => window.remoteDesk.window.maximize()}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <rect x="2.5" y="2.5" width="7" height="7" rx="1" />
          </svg>
        </button>
        <button
          className="win-btn win-close"
          aria-label="Close"
          onClick={() => window.remoteDesk.window.close()}
        >
          <svg viewBox="0 0 12 12" aria-hidden="true">
            <path d="M3 3l6 6M9 3l-6 6" />
          </svg>
        </button>
      </div>
    </header>
  );
}
