import { ArrowRight } from 'lucide-react';
import centerOfMassPreview from './assets/images/center_of_mass_preview_1798735639340.jpg';
import elasticSpiderTowPreview from './assets/images/elastic_spidertow_preview_1798734495184.jpg';
import gravityPaintbrushPreview from './assets/images/gravity_paintbrush_preview_1798734496165.jpg';

export type GameId = 'gravity-paintbrush' | 'elastic-spider-tow' | 'center-of-mass';

interface Props {
  onSelect: (game: GameId) => void;
}

const GAMES: Array<{
  id: GameId;
  index: string;
  title: string;
  genre: string;
  summary: string;
  details: string;
  image: string;
  accent: string;
}> = [
  {
    id: 'gravity-paintbrush',
    index: '01',
    title: 'Gravity Paintbrush',
    genre: '3D Physics Puzzle-Platformer',
    summary:
      'Paint concrete walls and ceilings to project finite directional gravity volumes, redirect falling boulders, balance counterweight seesaws, and bend orbs past spike shafts.',
    details: '4 chambers · Pull, Low-G, High-G & Bounce paints · Scrub to reclaim ink',
    image: gravityPaintbrushPreview,
    accent: '#4f46e5',
  },
  {
    id: 'elastic-spider-tow',
    index: '02',
    title: 'Elastic Spider-Tow',
    genre: '3D Maritime Tether Arcade',
    summary:
      'Fire twin bungee harpoons to link tugboats, icebergs, fragile glass crates, and heavy fuel drums. Winch tight around whirlpools and snap-release to launch cargo across sandbars.',
    details: '3 harbors · Dual one-way bungee springs · Brittle ice floes & whirlpools',
    image: elasticSpiderTowPreview,
    accent: '#0284c7',
  },
  {
    id: 'center-of-mass',
    index: '03',
    title: 'Center of Mass: Moving Day',
    genre: '3D Slapstick Co-Op Physics',
    summary:
      'Haul sloshing aquariums, unlocked filing cabinets, swaying grandfather clocks, and fragile sculptures across creaking floorboards and pitching houseboat docks into the moving truck.',
    details: '3 moving jobs · Live bubble-level CoM · Weak floors & grip fatigue',
    image: centerOfMassPreview,
    accent: '#d97706',
  },
];

export default function LandingPage({ onSelect }: Props) {
  return (
    <div className="landing-shell">
      <div className="landing-inner landing-wide">
        <header className="landing-header">
          <span className="landing-brand">Physics Game Lab</span>
          <span className="landing-submeta">Three playable 3D WebGL experiments</span>
        </header>

        <section className="landing-intro">
          <h1>Choose a physics prototype</h1>
          <p>
            All three games run directly in your browser with custom Three.js physics, procedural
            sound effects, and zero downloads.
          </p>
        </section>

        <main className="game-grid game-grid-3">
          {GAMES.map((g) => (
            <article key={g.id} className="game-card">
              <button
                type="button"
                className="game-card-media"
                onClick={() => onSelect(g.id)}
                aria-label={`Play ${g.title}`}
              >
                <img src={g.image} alt={`${g.title} preview`} referrerPolicy="no-referrer" />
              </button>

              <div className="game-card-body">
                <div className="game-card-kicker">
                  <span>{g.index}</span>
                  <span aria-hidden="true">·</span>
                  <span>{g.genre}</span>
                </div>

                <h2>{g.title}</h2>
                <p className="game-card-desc">{g.summary}</p>
                <p className="game-card-meta">{g.details}</p>

                <div className="game-card-footer">
                  <button
                    type="button"
                    className="play-cta"
                    style={{ backgroundColor: g.accent }}
                    onClick={() => onSelect(g.id)}
                  >
                    <span>Play {g.title.split(':')[0]}</span>
                    <ArrowRight size={15} />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </main>
      </div>
    </div>
  );
}
