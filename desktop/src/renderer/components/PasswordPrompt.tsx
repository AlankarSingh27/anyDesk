import { useState, type FormEvent } from 'react';
import { remote } from '../services/remote';
import { useAppSelector } from '../store';

export function PasswordPrompt() {
  const message = useAppSelector((state) => state.session.message);
  const [password, setPassword] = useState('');

  const submit = (event: FormEvent): void => {
    event.preventDefault();
    if (password) {
      remote.submitPassword(password);
      setPassword('');
    }
  };

  return (
    <div className="overlay">
      <form className="dialog" onSubmit={submit} role="dialog" aria-label="Authentication">
        <span className="dialog-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="4.5" y="10" width="15" height="10.5" rx="2.5" />
            <path d="M8 10V7.5a4 4 0 0 1 8 0V10M12 14.5v2" />
          </svg>
        </span>
        <span className="label">Authentication</span>
        <h2>Password required</h2>
        <p className="muted">The remote device is protected by an unattended access password.</p>
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Password"
          autoFocus
        />
        {message && <p className="error">{message}</p>}
        <div className="actions">
          <button className="ghost" type="button" onClick={() => remote.end()}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={!password}>
            Connect
          </button>
        </div>
      </form>
    </div>
  );
}
