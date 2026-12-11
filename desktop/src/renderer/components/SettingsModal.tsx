import { useState, type FormEvent } from 'react';
import { remote } from '../services/remote';
import { useAppDispatch, useAppSelector } from '../store';
import { deviceActions } from '../store/deviceSlice';
import type { ConfigPatch } from '../../shared/api';

interface SettingsModalProps {
  onClose: () => void;
}

export function SettingsModal({ onClose }: SettingsModalProps) {
  const dispatch = useAppDispatch();
  const { name, serverUrl, hasPassword } = useAppSelector((state) => state.device);
  const [draftName, setDraftName] = useState(name);
  const [draftUrl, setDraftUrl] = useState(serverUrl);
  const [password, setPassword] = useState('');
  const [clearPassword, setClearPassword] = useState(false);
  const [saving, setSaving] = useState(false);

  const save = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setSaving(true);

    const patch: ConfigPatch = { name: draftName, serverUrl: draftUrl };
    if (clearPassword) {
      patch.password = null;
    } else if (password) {
      patch.password = password;
    }

    const saved = await window.remoteDesk.saveConfig(patch);
    dispatch(deviceActions.settingsSaved(saved));
    if (saved.name !== name || saved.serverUrl !== serverUrl) {
      remote.start(saved);
    }
    setSaving(false);
    onClose();
  };

  return (
    <div className="overlay">
      <form className="dialog" onSubmit={(event) => void save(event)} role="dialog" aria-label="Settings">
        <span className="dialog-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
            <circle cx="15" cy="7" r="2.2" />
            <circle cx="9" cy="17" r="2.2" />
          </svg>
        </span>
        <span className="label">Settings</span>
        <h2>This device</h2>
        <label className="field">
          <span>Device name</span>
          <input value={draftName} onChange={(event) => setDraftName(event.target.value)} />
        </label>
        <label className="field">
          <span>Signaling server</span>
          <input value={draftUrl} onChange={(event) => setDraftUrl(event.target.value)} />
        </label>
        <label className="field">
          <span>Unattended password</span>
          <input
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder={hasPassword ? 'Leave blank to keep current' : 'Not set'}
            disabled={clearPassword}
          />
        </label>
        {hasPassword && (
          <label className="checkbox">
            <input
              type="checkbox"
              checked={clearPassword}
              onChange={(event) => setClearPassword(event.target.checked)}
            />
            <span>Remove the current password</span>
          </label>
        )}
        <div className="actions">
          <button className="ghost" type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
