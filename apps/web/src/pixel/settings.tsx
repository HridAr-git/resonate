'use client';

import { useRef, useState } from 'react';
import type { Mode } from './motion';
import { PixelGuide } from './sprite';
import { usePixelWorld } from './world';

export function PixelSettings() {
  const [preview, setPreview] = useState<'Sign out' | 'Delete account'>('Sign out');
  const confirm = useRef<HTMLDialogElement>(null);
  const mode = usePixelWorld((state) => state.mode);
  const season = usePixelWorld((state) => state.season);
  const setMode = usePixelWorld((state) => state.setMode);
  const setSeason = usePixelWorld((state) => state.setSeason);
  return (
    <section className="px-settings sound-section" aria-labelledby="pixel-settings">
      <h2 id="pixel-settings">Settings</h2>
      <div className="flow-form">
        <label>
          Pixel animations
          <select value={mode} onChange={(event) => setMode(event.target.value as Mode)}>
            <option value="full">Full</option>
            <option value="reduced">Reduced</option>
            <option value="off">Off</option>
          </select>
        </label>
        <label className="flow-check">
          <input
            type="checkbox"
            checked={season}
            onChange={(event) => setSeason(event.target.checked)}
          />
          Seasonal scenery
        </label>
        <details>
          <summary>Safety centre</summary>
          <PixelGuide
            slot="safety"
            character="navi"
            prop="badge"
            message="Take things at your own pace."
          />
          <p>
            Take things at your own pace. Keep contact details private until you feel comfortable
            sharing them.
          </p>
        </details>
        <details>
          <summary>Preview account confirmations</summary>
          <div className="flow-actions">
            {(['Sign out', 'Delete account'] as const).map((label) => (
              <button
                key={label}
                type="button"
                className="flow-secondary"
                onClick={() => {
                  setPreview(label);
                  confirm.current?.showModal();
                }}
              >
                Preview {label.toLowerCase()}
              </button>
            ))}
          </div>
        </details>
      </div>
      <dialog className="flow px-dialog" ref={confirm} aria-labelledby="pixel-confirm-title">
        <PixelGuide slot="account-goodbye" character="june" anim="sad" prop="letter" />
        <h2 id="pixel-confirm-title">{preview}</h2>
        <p>This is a preview of the confirmation. Your account stays as it is.</p>
        <form method="dialog" className="px-demo-actions">
          <button className="flow-button">Close preview</button>
        </form>
      </dialog>
    </section>
  );
}
