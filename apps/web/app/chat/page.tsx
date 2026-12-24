'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ListeningPreview } from '../../components/listening-preview';
import { PixelCharacter, PixelProp } from '../../src/pixel/sprite';

type Message = { text: string; mine: boolean; song?: boolean };

export default function ChatPage() {
  const [messages, setMessages] = useState<Message[]>([
    { text: 'What’s the last song you played twice?', mine: false },
  ]);
  const [draft, setDraft] = useState('');
  const [typing, setTyping] = useState(false);
  const [reaction, setReaction] = useState<'idle' | 'cheer' | 'think' | 'dance'>('idle');

  useEffect(() => {
    if (!typing) return;
    const timer = window.setTimeout(() => {
      setMessages((previous) => [
        ...previous,
        { text: 'That belongs on a late-night playlist.', mine: false },
      ]);
      setTyping(false);
      setReaction('idle');
    }, 1450);
    return () => window.clearTimeout(timer);
  }, [typing]);

  function send(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setMessages((previous) => [...previous, { text, mine: true }]);
    setDraft('');
    setReaction('cheer');
    setTyping(true);
  }

  return (
    <main className="flow sound px-demo" data-pixel-page="chat">
      <header className="px-chat-header">
        <h1>Chat</h1>
        <p>Try a local conversation with demo listener June.</p>
        <PixelCharacter
          character="june"
          anim={typing && reaction !== 'dance' ? 'think' : reaction}
          accessory={reaction === 'dance' ? 'note' : undefined}
        />
      </header>
      <ul className="px-chat-list" aria-label="Demo messages" aria-live="polite">
        {messages.map(({ text, mine, song }, index) => (
          <li key={index} data-me={mine}>
            <span className="sr-only">{mine ? 'You' : 'June'} sent </span>
            {song ? <ListeningPreview /> : text}
          </li>
        ))}
      </ul>
      {typing && (
        <p role="status">
          <PixelProp kind="equalizer" animate scale={1} /> June is typing…
        </p>
      )}
      <form className="flow-form" onSubmit={send}>
        <label>
          Message
          <input maxLength={500} value={draft} onChange={(event) => setDraft(event.target.value)} />
        </label>
        <div className="px-demo-actions">
          <button type="submit" className="flow-button" disabled={!draft.trim()}>
            Send message
          </button>
          <button
            type="button"
            className="flow-secondary"
            onClick={() => {
              setMessages((previous) => [
                ...previous,
                { text: 'Sunset Circuit', mine: true, song: true },
              ]);
              setReaction('dance');
              setTyping(true);
            }}
          >
            Share demo track
          </button>
        </div>
      </form>
    </main>
  );
}
