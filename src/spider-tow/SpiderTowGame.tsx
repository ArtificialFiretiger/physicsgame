import { useEffect, useRef, useState } from 'react';
import {
  Anchor,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Link2,
  RotateCcw,
  Scissors,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ElasticSpiderTowEngine } from './engine';
import { HARBOR_LEVELS } from './levels';
import type { SpiderTowHudSnapshot } from './types';
import { TouchPad } from '../components/TouchPad';

const INITIAL_HUD: SpiderTowHudSnapshot = {
  levelIndex: 0,
  levelCount: HARBOR_LEVELS.length,
  levelTitle: HARBOR_LEVELS[0].title,
  levelSubtitle: HARBOR_LEVELS[0].subtitle,
  objective: HARBOR_LEVELS[0].objective,
  deliveredCount: 0,
  requiredCount: HARBOR_LEVELS[0].requiredCargoIds.length,
  tethers: [],
  linkMode: false,
  linkPendingLabel: null,
  winching: false,
  cleared: false,
  failed: null,
  muted: false,
  toast: null,
  completedLevels: [],
  speedKnots: 0,
  webglError: null,
};

interface Props {
  onBack: () => void;
}

export default function SpiderTowGame({ onBack }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ElasticSpiderTowEngine | null>(null);
  const [hud, setHud] = useState<SpiderTowHudSnapshot>(INITIAL_HUD);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new ElasticSpiderTowEngine(el, (snap) => setHud(snap));
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') setDockCollapsed((p) => !p);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  if (hud.webglError) {
    return (
      <div className="webgl-fallback">
        <div>
          <h1 style={{ margin: '0 0 8px', fontSize: 20 }}>Elastic Spider-Tow</h1>
          <p style={{ margin: '0 0 16px', color: '#475569' }}>{hud.webglError}</p>
          <button type="button" className="banner-btn primary" onClick={onBack}>
            All Games
          </button>
        </div>
      </div>
    );
  }

  const isLast = hud.levelIndex === hud.levelCount - 1;

  return (
    <div className="app-root">
      <div ref={mountRef} className="viewport-mount" aria-label="3D arctic harbor viewport" />

      <header className="hud-title">
        <div className="hud-title-row">
          <button
            type="button"
            className="back-link"
            onClick={onBack}
            aria-label="Back to games"
          >
            <ArrowLeft size={14} />
            <span>Games</span>
          </button>
          <h1>Elastic Spider-Tow</h1>
        </div>
        <p className="hud-meta">
          <span>{hud.levelTitle}</span>
          <span className="hud-sep" aria-hidden="true">
            ·
          </span>
          <span>{hud.levelSubtitle}</span>
          <span className="hud-sep" aria-hidden="true">
            ·
          </span>
          <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums' }}>
            {hud.speedKnots.toFixed(1)} kn
          </span>
        </p>
      </header>

      <aside className="hud-topright" aria-label="Harbor switcher and cargo status">
        <div className="room-tabs" role="tablist" aria-label="Harbors">
          {HARBOR_LEVELS.map((lvl, idx) => {
            const active = idx === hud.levelIndex;
            const done = hud.completedLevels.includes(idx);
            return (
              <button
                key={lvl.id}
                role="tab"
                aria-selected={active}
                className={`room-tab${active ? ' active' : ''}`}
                onClick={() => engineRef.current?.loadLevel(idx)}
                title={lvl.subtitle}
              >
                {String(idx + 1).padStart(2, '0')}
                {done ? ' ✓' : ''}
              </button>
            );
          })}
        </div>

        <div className="ink-readout" aria-live="polite">
          <span className="ink-label">Cargo</span>
          <span className="ink-num" style={{ minWidth: 34 }}>
            {hud.deliveredCount}/{hud.requiredCount}
          </span>
          <span className="hud-sep" aria-hidden="true">
            ·
          </span>
          <span className="ink-label">Lines</span>
          <span className="ink-num" style={{ minWidth: 32 }}>
            {hud.tethers.length}/2
          </span>
        </div>

        {hud.tethers.length > 0 && (
          <div className="tension-stack">
            {hud.tethers.map((t) => {
              const color = t.slack
                ? '#94a3b8'
                : t.tension < 0.45
                ? '#0284c7'
                : t.tension < 0.78
                ? '#d97706'
                : '#dc2626';
              return (
                <div key={t.slot} className="tension-row">
                  <span className="tension-label">
                    {t.slot}. {t.aLabel} ↔ {t.bLabel}
                  </span>
                  <div className="ink-bar-track" style={{ width: 64 }}>
                    <div
                      className="ink-bar-fill"
                      style={{
                        width: '100%',
                        transform: `scaleX(${t.slack ? 0.08 : t.tension})`,
                        backgroundColor: color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="objective-line">{hud.objective}</div>
      </aside>

      {hud.toast && (
        <div className="toast-msg" role="status">
          {hud.toast}
        </div>
      )}

      <div className={`controls-hint${dockCollapsed ? ' hidden' : ''}`}>
        <span>
          <span className="key-cap">Click</span> Harpoon
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">Shift+Click</span> Link Pair
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">WASD</span> Steer
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">Space</span> Winch
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">E</span> Snap Release
        </span>
      </div>

      {!hud.cleared && !hud.failed && (
        <TouchPad
          moveLabel="Steer tugboat"
          onMove={(x, y) => engineRef.current?.setSteerInput(-x, -y)}
          actions={[
            {
              id: 'snap',
              label: 'Snap',
              ariaLabel: 'Snap release all tethers',
              tone: 'danger',
              onPress: () => engineRef.current?.releaseAllTethers(),
            },
            {
              id: 'winch',
              label: 'Winch',
              ariaLabel: 'Hold to winch tethers',
              tone: 'primary',
              active: hud.winching,
              hold: true,
              onPress: () => engineRef.current?.setWinching(true),
              onRelease: () => engineRef.current?.setWinching(false),
            },
          ]}
        />
      )}

      <div className={`dock-wrapper${dockCollapsed ? ' collapsed' : ''}`}>
        <button
          type="button"
          className="dock-toggle"
          onClick={() => setDockCollapsed((c) => !c)}
          aria-expanded={!dockCollapsed}
        >
          {dockCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        <div className="dock-bar" role="toolbar" aria-label="Tugboat harpoon controls">
          <div className="dock-group">
            <button
              type="button"
              className={`dock-btn${hud.linkMode ? ' active' : ''}`}
              onClick={() => engineRef.current?.toggleLinkMode()}
              title="Toggle object-to-object link mode (L)"
              style={
                hud.linkMode
                  ? { borderColor: '#38bdf8', backgroundColor: 'rgba(14,165,233,0.28)' }
                  : undefined
              }
            >
              <Link2 size={14} />
              <span>{hud.linkMode ? 'Linking Pair' : 'Harpoon'}</span>
              <span className="shortcut-num">L</span>
            </button>

            <button
              type="button"
              className={`dock-btn${hud.winching ? ' primary' : ''}`}
              onPointerDown={() => engineRef.current?.setWinching(true)}
              onPointerUp={() => engineRef.current?.setWinching(false)}
              onPointerLeave={() => engineRef.current?.setWinching(false)}
              onPointerCancel={() => engineRef.current?.setWinching(false)}
              onLostPointerCapture={() => engineRef.current?.setWinching(false)}
              title="Hold to reel in active tethers (Space)"
            >
              <Anchor size={14} />
              <span>Winch</span>
              <span className="shortcut-num">Space</span>
            </button>

            <button
              type="button"
              className="dock-btn"
              onClick={() => engineRef.current?.releaseAllTethers()}
              title="Snap-release all tethers at peak stretch (E)"
            >
              <Scissors size={14} />
              <span>Snap Release</span>
              <span className="shortcut-num">E</span>
            </button>
          </div>

          <div className="dock-divider" aria-hidden="true" />

          <div className="dock-group">
            <button
              type="button"
              className="dock-btn icon-only"
              onClick={() => engineRef.current?.resetLevel()}
              title="Reset harbor (R)"
              aria-label="Reset harbor"
            >
              <RotateCcw size={15} />
            </button>

            <button
              type="button"
              className="dock-btn icon-only"
              onClick={() => engineRef.current?.toggleMute()}
              title={hud.muted ? 'Unmute audio' : 'Mute audio'}
              aria-label={hud.muted ? 'Unmute audio' : 'Mute audio'}
            >
              {hud.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
            </button>
          </div>
        </div>
      </div>

      {hud.cleared && (
        <div className="clear-banner" role="dialog" aria-label="Harbor cleared">
          <h2>{hud.levelSubtitle} Cleared</h2>
          <p>All cargo reached the lighthouse dock intact.</p>
          <div className="banner-actions">
            <button
              type="button"
              className="banner-btn"
              onClick={() => engineRef.current?.resetLevel()}
            >
              Replay
            </button>
            <button
              type="button"
              className="banner-btn primary"
              onClick={() => engineRef.current?.nextLevel()}
            >
              {isLast ? 'Back to Harbor 01' : 'Next Harbor'}
            </button>
          </div>
        </div>
      )}

      {hud.failed && (
        <div className="clear-banner" role="dialog" aria-label="Cargo lost">
          <h2>Cargo Shattered</h2>
          <p>{hud.failed}</p>
          <div className="banner-actions">
            <button
              type="button"
              className="banner-btn primary"
              onClick={() => engineRef.current?.resetLevel()}
            >
              Retry Harbor
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
