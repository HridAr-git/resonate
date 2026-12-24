import Image from 'next/image';
import {
  ArrowDown,
  ArrowUpRight,
  Disc3,
  Headphones,
  HeartHandshake,
  MessagesSquare,
  Music2,
} from 'lucide-react';
import { ButtonLink, PixelHeart } from '../components/ui';
import { ListeningPreview } from '../components/listening-preview';
import { PixelScene } from '../src/pixel/scene';

const steps = [
  {
    icon: Headphones,
    color: 'peach',
    title: 'Connect your music',
    body: 'Bring your favorite artists and tracks, or try a sample taste profile.',
  },
  {
    icon: HeartHandshake,
    color: 'lilac',
    title: 'Find your overlap',
    body: 'Get to know someone through the songs, genres, and artists you have in common.',
  },
  {
    icon: MessagesSquare,
    color: 'butter',
    title: 'Break the ice',
    body: 'Start with a song you’d put on a first-date playlist.',
  },
];

export default function Home() {
  return (
    <main className="frame home">
      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-copy">
          <div className="hero-kicker">
            <span className="pixel-heart" aria-hidden="true">
              <PixelHeart />
            </span>
            Dating through music
          </div>
          <h1 id="hero-title">
            Good music.
            <br />
            <em>Better company.</em>
          </h1>
          <p>
            Meet someone who gets your taste. One connection at a time, starting with the music you
            both love.
          </p>
          <div className="hero-actions">
            <ButtonLink href="/join" prefetch={false}>
              Get started <ArrowUpRight size={19} aria-hidden="true" />
            </ButtonLink>
            <a className="hero-more" href="#how-it-works">
              How it works <ArrowDown size={17} aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="feature">
          <div className="feature-photo">
            <Image
              src="/art/record-shop.webp"
              alt="Two people smiling as they listen to music together at a record shop"
              fill
              priority
              sizes="(max-width: 767px) 92vw, (max-width: 1230px) 48vw, 560px"
            />
          </div>
          <span className="feature-sticker" aria-hidden="true">
            <PixelHeart />
          </span>
          <span className="feature-note" aria-hidden="true">
            <Music2 size={22} />
          </span>
          <ListeningPreview />
        </div>
      </section>
      <div className="px-stage-band">
        <PixelScene scene="skyline" slot="landing-skyline" />
      </div>
      <section className="how" id="how-it-works" aria-labelledby="how-title">
        <div className="section-title">
          <h2 id="how-title">How it works</h2>
          <Disc3 size={28} aria-hidden="true" />
        </div>
        <ol className="steps">
          {steps.map(({ icon: Icon, title, body, color }) => (
            <li key={title}>
              <span className={`step-icon ${color}`}>
                <Icon size={22} aria-hidden="true" />
              </span>
              <h3>{title}</h3>
              <p>{body}</p>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
