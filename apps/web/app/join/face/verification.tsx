'use client';

import { PixelGuide } from '../../../src/pixel/sprite';
import { usePixelMode } from '../../../src/pixel/world';

import dynamic from 'next/dynamic';
import { useEffect, useRef, useState } from 'react';
import {
  faceOptionsSchema,
  faceResultSchema,
  faceStartSchema,
  type FaceStart,
} from '@resonate/shared';
import { api, json } from '../client';

const AwsCamera = dynamic(() => import('./aws-camera'), { ssr: false });
const nothing = { parse: () => undefined };
type Options = ReturnType<typeof faceOptionsSchema.parse>;

export function FaceFlow() {
  const pixelMode = usePixelMode();
  const [options, setOptions] = useState<Options>();
  const [attempt, setAttempt] = useState<FaceStart>();
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [stream, setStream] = useState<MediaStream>();
  const [passed, setPassed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    void api('onboarding/face/options', faceOptionsSchema)
      .then((result) => {
        if (mounted.current) setOptions(result);
      })
      .catch((failure: Error) => {
        if (mounted.current) setError(failure.message);
      });
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (stream && video.current) {
      video.current.srcObject = stream;
      void video.current.play().catch(() => undefined);
    }
    return () => {
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, [stream, attempt]);

  async function start(camera = true) {
    if (!options || !consent || busy) return;
    setBusy(true);
    setError('');
    let captured: MediaStream | undefined;
    try {
      if (options.provider === 'DEMO' && camera) {
        if (!navigator.mediaDevices)
          throw new Error('Camera access is unavailable. Try the keyless simulation.');
        captured = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false,
        });
      }
      const session = await api(
        'onboarding/face/start',
        faceStartSchema,
        json('POST', { consent }),
      );
      if (!mounted.current) {
        captured?.getTracks().forEach((track) => track.stop());
        return;
      }
      setAttempt(session);
      setStream(captured);
    } catch (failure) {
      captured?.getTracks().forEach((track) => track.stop());
      setError(failure instanceof Error ? failure.message : 'Could not start the check.');
    } finally {
      setBusy(false);
    }
  }

  async function complete(session: FaceStart) {
    setBusy(true);
    setError('');
    try {
      for (let retry = 0; retry < 12; retry++) {
        if (!mounted.current) return;
        const result = await api(
          'onboarding/face/complete',
          faceResultSchema,
          json('POST', { attemptId: session.attemptId }),
        );
        if (result.status === 'PENDING') {
          await new Promise((resolve) => window.setTimeout(resolve, 1200));
          continue;
        }
        setStream(undefined);
        setAttempt(undefined);
        if (result.status === 'VERIFIED') setPassed(true);
        else
          setError(
            'We couldn’t verify your face. Try again with brighter light or contact support.',
          );
        return;
      }
      setError('The result is taking longer than expected. Check again in a moment.');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The check could not finish.');
    } finally {
      setBusy(false);
    }
  }

  async function cancel() {
    setBusy(true);
    try {
      await api('onboarding/face/cancel', nothing, json('POST', {}));
      setAttempt(undefined);
      setStream(undefined);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'The check could not be cancelled.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flow">
      <a href="/join" className="flow-back">
        Back to setup
      </a>
      <h1>{passed ? 'Face check complete.' : 'Let’s make it official.'}</h1>
      <PixelGuide
        slot={passed ? 'face-verified' : 'face-scanner'}
        character="navi"
        prop={passed ? 'badge' : 'camera'}
        anim={passed ? 'cheer' : attempt ? 'think' : 'idle'}
        transition={passed}
      />
      {passed ? (
        <>
          <p>
            {options?.provider === 'DEMO'
              ? 'Demo verification complete.'
              : 'Your profile is verified.'}
          </p>
          <a className="button-link" href="/join">
            Connect your music
          </a>
        </>
      ) : (
        <div className="flow-form">
          {!attempt && options && (
            <>
              <p>
                {options.provider === 'DEMO'
                  ? 'The camera preview stays on this device. The demo simulates a pass and saves the result.'
                  : 'This check streams a short video to AWS Rekognition and compares a reference frame with your profile photos. Resonate stores the result and a confidence band.'}
              </p>
              <label className="flow-check">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => setConsent(event.target.checked)}
                />{' '}
                I consent to this face check
              </label>
              <button
                className="flow-button"
                disabled={!consent || busy}
                onClick={() => void start()}
              >
                Start camera check
              </button>
              {options.provider === 'DEMO' && (
                <button
                  type="button"
                  className="flow-secondary"
                  disabled={!consent || busy}
                  onClick={() => void start(false)}
                >
                  Simulate without a camera
                </button>
              )}
              <button
                type="button"
                className="flow-secondary"
                disabled={busy}
                onClick={() => void cancel()}
              >
                Reset previous check
              </button>
            </>
          )}
          {attempt?.provider === 'DEMO' && (
            <>
              {stream && (
                <div className={pixelMode === 'off' ? undefined : 'px-scanner'}>
                  <video ref={video} muted playsInline aria-label="Live camera preview">
                    <track kind="captions" />
                  </video>
                </div>
              )}
              <p>Look toward the camera and slowly turn your head. This is a simulated check.</p>
              <button
                className="flow-button"
                disabled={busy}
                onClick={() => void complete(attempt)}
              >
                Complete demo check
              </button>
            </>
          )}
          {attempt?.provider === 'AWS' && (
            <>
              <AwsCamera
                session={attempt}
                complete={() => complete(attempt)}
                failure={() => setError('The camera check stopped. You can cancel and retry.')}
              />
              {error && (
                <button
                  className="flow-secondary"
                  disabled={busy}
                  onClick={() => void complete(attempt)}
                >
                  Check result again
                </button>
              )}
            </>
          )}
          {attempt && (
            <button
              type="button"
              className="flow-secondary"
              disabled={busy}
              onClick={() => void cancel()}
            >
              Cancel check
            </button>
          )}
          {error && (
            <p className="flow-error" role="alert">
              {error}
            </p>
          )}
          <details>
            <summary>Get help with verification</summary>
            {options?.supportEmail ? (
              <a href={`mailto:${options.supportEmail}?subject=Face%20verification%20help`}>
                Contact support
              </a>
            ) : (
              <p>Contact the operator of this demo for verification help.</p>
            )}
          </details>
        </div>
      )}
    </main>
  );
}
