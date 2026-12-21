import { appNameSchema } from '@resonate/shared';
import { AudioLines, ArrowDown, Headphones, Heart, MessagesSquare } from 'lucide-react';
import { ButtonLink, Pill, PromptCard } from '../components/ui';

const steps = [
  {
    icon: Headphones,
    title: 'Bring your music',
    body: 'Build a taste profile from the artists, albums, and tracks you keep coming back to.',
  },
  {
    icon: Heart,
    title: 'Meet one listener',
    body: 'See who shares your taste and discover the artists, genres, or songs that brought you together.',
  },
  {
    icon: MessagesSquare,
    title: 'See if it clicks',
    body: 'Start with a song. If you both want to keep talking, the conversation stays open.',
  },
];

export default function Home() {
  const appName = appNameSchema.parse(process.env.APP_NAME);

  return (
    <>
      <header className="top-bar frame">
        <a className="brand" href="#top">
          <span className="brand-mark" aria-hidden="true">
            <AudioLines size={20} />
          </span>
          {appName}
        </a>
        <a className="top-link" href="#how-it-works">
          How it works
        </a>
      </header>
      <main id="top" className="frame">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <Pill>
              <AudioLines size={14} aria-hidden="true" /> Dating through music
            </Pill>
            <h1 id="hero-title">
              Meet someone on your <em>wavelength.</em>
            </h1>
            <p>One match at a time, built around the music you both love.</p>
            <ButtonLink href="#how-it-works">
              See how it works <ArrowDown size={17} aria-hidden="true" />
            </ButtonLink>
          </div>
          <figure className="cover">
            <div className="cover-lines" aria-hidden="true" />
            <div className="record" aria-hidden="true">
              <div className="record-label">
                <AudioLines size={28} />
                <span />
              </div>
            </div>
            <PromptCard>
              <p>The song I’d play on a first date is…</p>
              <footer>
                <AudioLines size={15} aria-hidden="true" /> Profile prompt
              </footer>
            </PromptCard>
          </figure>
        </section>
        <section className="how" id="how-it-works" aria-labelledby="how-title">
          <h2 id="how-title">How it works</h2>
          <ol className="steps">
            {steps.map(({ icon: Icon, title, body }) => (
              <li key={title}>
                <Icon size={23} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{body}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>
      <footer className="site-footer frame">
        {appName} <span>·</span> Prototype
      </footer>
    </>
  );
}
