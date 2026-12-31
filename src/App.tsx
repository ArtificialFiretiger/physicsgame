import { useState } from 'react';
import GravityPaintbrushGame from './GravityPaintbrushGame';
import LandingPage, { type GameId } from './LandingPage';
import MovingDayGame from './moving-day/MovingDayGame';
import SpiderTowGame from './spider-tow/SpiderTowGame';

export default function App() {
  const [activeGame, setActiveGame] = useState<GameId | null>(null);

  if (activeGame === 'gravity-paintbrush') {
    return <GravityPaintbrushGame onBack={() => setActiveGame(null)} />;
  }

  if (activeGame === 'elastic-spider-tow') {
    return <SpiderTowGame onBack={() => setActiveGame(null)} />;
  }

  if (activeGame === 'center-of-mass') {
    return <MovingDayGame onBack={() => setActiveGame(null)} />;
  }

  return <LandingPage onSelect={(id) => setActiveGame(id)} />;
}
