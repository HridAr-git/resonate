'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Script from 'next/script';
import { AudioLines } from 'lucide-react';
import {
  authOptionsSchema,
  otpRequestedSchema,
  viewerSchema,
  type OnboardingStatus,
} from '@resonate/shared';
import { api, json } from './client';
import { ProfileFlow } from './profile';

type Turnstile = {
  render(
    element: HTMLElement,
    options: {
      sitekey: string;
      action: 'otp';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ): string;
  reset(id: string): void;
};

const countries = [
  ['+91', 'India (+91)'],
  ['+1', 'US & Canada (+1)'],
  ['+44', 'United Kingdom (+44)'],
  ['+61', 'Australia (+61)'],
  ['+49', 'Germany (+49)'],
  ['+33', 'France (+33)'],
  ['+81', 'Japan (+81)'],
  ['+82', 'South Korea (+82)'],
  ['+', 'Other international number'],
];

export function PhoneFlow() {
  const [stage, setStage] = useState<'loading' | 'phone' | 'otp' | OnboardingStatus>('loading');
  const [country, setCountry] = useState('+91');
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [siteKey, setSiteKey] = useState<string | null>(null);
  const [botToken, setBotToken] = useState('');
  const widget = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string>(null);
  const turnstile = () => (window as Window & { turnstile?: Turnstile }).turnstile;

  useEffect(() => {
    let active = true;
    void api('auth/options', authOptionsSchema)
      .then(({ turnstileSiteKey }) => {
        if (active) setSiteKey(turnstileSiteKey);
      })
      .catch(() => {
        if (active) setError('Sign-in is temporarily unavailable.');
      });
    void api('auth/session', viewerSchema)
      .then((viewer) => {
        if (active) setStage(viewer.onboardingStatus);
      })
      .catch(() => {
        if (active) setStage('phone');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!seconds) return;
    const timer = window.setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);

  const number = phone.trim().startsWith('+')
    ? phone.trim()
    : country + phone.replace(/[^\d]/g, '').replace(/^0+/, '');

  async function submit(event: FormEvent, resend = false) {
    event.preventDefault();
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (stage === 'otp' && !resend) {
        const viewer = await api(
          'auth/otp/verify',
          viewerSchema,
          json('POST', { phone: number, code }),
        );
        setStage(viewer.onboardingStatus);
        setCode('');
        setPhone('');
      } else {
        const result = await api(
          'auth/otp/request',
          otpRequestedSchema,
          json('POST', {
            phone: number,
            turnstileToken: botToken || undefined,
          }),
        );
        setSeconds(result.resendAfter);
        setStage('otp');
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Please try again.');
    } finally {
      if ((stage === 'phone' || resend) && widgetId.current) {
        turnstile()?.reset(widgetId.current);
        setBotToken('');
      }
      setBusy(false);
    }
  }

  if (stage === 'loading')
    return (
      <main className="flow">
        <p role="status">Loading…</p>
      </main>
    );
  if (stage === 'PROFILE') return <ProfileFlow onComplete={setStage} />;
  if (stage === 'FACE')
    return (
      <main className="flow">
        <h1>One quick face check.</h1>
        <p>Verify that your profile photos are yours before you connect your music.</p>
        <a className="button-link" href="/join/face">
          Continue to face check
        </a>
      </main>
    );
  if (stage !== 'phone' && stage !== 'otp') {
    return (
      <main className="flow">
        <h1>You’re signed in.</h1>
        <p>Your next step is profile setup.</p>
      </main>
    );
  }

  return (
    <main className="flow">
      <a href="/" className="flow-back">
        <AudioLines size={20} aria-hidden="true" /> Back to home
      </a>
      <h1>{stage === 'phone' ? 'Start with hello.' : 'Check your texts.'}</h1>
      <p>
        {stage === 'phone'
          ? 'Enter your phone number to get a one-time code.'
          : 'Enter the six-digit code. In demo mode, it appears in the API terminal.'}
      </p>
      <form className="flow-form" onSubmit={(event) => void submit(event)}>
        {stage === 'phone' ? (
          <div className="phone-fields">
            <label>
              Country code
              <select value={country} onChange={(event) => setCountry(event.target.value)}>
                {countries.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Phone number
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                required
              />
            </label>
          </div>
        ) : (
          <label>
            Verification code
            <input
              className="otp-input"
              value={code}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{6}"
              onChange={(event) => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))}
              required
            />
          </label>
        )}
        {siteKey && (
          <>
            <div ref={widget} />
            <Script
              src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
              onReady={() => {
                if (widget.current && !widgetId.current) {
                  widgetId.current =
                    turnstile()?.render(widget.current, {
                      sitekey: siteKey,
                      action: 'otp',
                      callback: setBotToken,
                      'expired-callback': () => setBotToken(''),
                      'error-callback': () => setError('The verification check could not load.'),
                    }) ?? null;
                }
              }}
            />
          </>
        )}
        {error && (
          <p className="flow-error" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          className="flow-button"
          disabled={busy || (stage === 'phone' && Boolean(siteKey && !botToken))}
        >
          {busy ? 'One moment…' : stage === 'phone' ? 'Send code' : 'Verify code'}
        </button>
        {stage === 'otp' && (
          <div className="flow-actions">
            <button
              type="button"
              onClick={() => {
                setStage('phone');
                setCode('');
                setError('');
              }}
            >
              Change number
            </button>
            <button
              type="button"
              disabled={seconds > 0 || busy || Boolean(siteKey && !botToken)}
              onClick={(event) => void submit(event, true)}
            >
              {seconds ? `Resend in ${seconds}s` : 'Resend code'}
            </button>
          </div>
        )}
      </form>
    </main>
  );
}
