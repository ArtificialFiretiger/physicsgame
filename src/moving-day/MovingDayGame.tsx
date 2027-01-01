import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Hand,
  RotateCcw,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MovingDayEngine } from './engine';
import { MOVING_LEVELS } from './levels';
import type { MovingHudSnapshot } from './types';
import { TouchPad } from '../components/TouchPad';

const INITIAL_HUD: MovingHudSnapshot = {
  levelIndex: 0,
  levelCount: MOVING_LEVELS.length,
  levelTitle: MOVING_LEVELS[0].title,
  levelSubtitle: MOVING_LEVELS[0].subtitle,
  objective: MOVING_LEVELS[0].objective,
  cashEarned: 0,
  damageCost: 0,
  deliveredCount: 0,
  totalCargo: MOVING_LEVELS[0].cargo.length,
  carryingName: null,
  carryingKind: null,
  stamina: 1,
  comOffset: 0,
  tiltDeg: 0,
  waterLevel: 1,
  drawerExtension: 0,
  cargoIntegrity: 1,
  partnerHelping: true,
  elevatorWarning: false,
  elapsedSec: 0,
  toast: null,
  cleared: false,
  muted: false,
  completedLevels: [],
  webglError: null,
};

interface Props {
  onBack: () => void;
}

export default function MovingDayGame({ onBack }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MovingDayEngine | null>(null);
  const [hud, setHud] = useState<MovingHudSnapshot>(INITIAL_HUD);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new MovingDayEngine(el, (snap) => setHud(snap));
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') setDockCollapsed((c) => !c);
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
          <h1 style={{ margin: '0 0 8px', fontSize: 20 }}>Center of Mass: Moving Day</h1>
          <p style={{ margin: '0 0 16px', color: '#475569' }}>{hud.webglError}</p>
          <button type="button" className="banner-btn primary" onClick={onBack}>
            All Games
          </button>
        </div>
      </div>
    );
  }

  const netPay = hud.cashEarned - hud.damageCost;
  const isLast = hud.levelIndex === hud.levelCount - 1;
  const comPct = 50 + hud.comOffset * 42;
  const bubbleColor =
    Math.abs(hud.comOffset) > 0.72
      ? '#ef4444'
      : Math.abs(hud.comOffset) > 0.42
      ? '#f59e0b'
      : '#10b981';

  return (
    <div className="app-root">
      <div ref={mountRef} className="viewport-mount" aria-label="3D moving day apartment viewport" />

      <header className="hud-title">
        <div className="hud-title-row">
          <button type="button" className="back-link" onClick={onBack} aria-label="Back to games">
            <ArrowLeft size={14} />
            <span>Games</span>
          </button>
          <h1>Center of Mass</h1>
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
            {hud.elapsedSec}s
          </span>
        </p>
      </header>

      <aside className="hud-topright" aria-label="Moving day crew stats">
        <div className="room-tabs" role="tablist" aria-label="Moving day levels">
          {MOVING_LEVELS.map((lvl, idx) => {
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
          <span className="ink-label">Loaded</span>
          <span className="ink-num" style={{ minWidth: 34 }}>
            {hud.deliveredCount}/{hud.totalCargo}
          </span>
          <span className="hud-sep" aria-hidden="true">
            ·
          </span>
          <span className="ink-label">Net</span>
          <span
            className="ink-num"
            style={{ minWidth: 52, color: netPay < 0 ? '#dc2626' : '#047857' }}
          >
            ${netPay}
          </span>
        </div>

        <div className="ink-readout">
          <span className="ink-label">Grip</span>
          <div className="ink-bar-track" style={{ width: 92 }}>
            <div
              className="ink-bar-fill"
              style={{
                width: '100%',
                transform: `scaleX(${hud.stamina})`,
                backgroundColor: hud.stamina < 0.28 ? '#ef4444' : '#2563eb',
              }}
            />
          </div>
          <span className="ink-num" style={{ minWidth: 36 }}>
            {Math.round(hud.stamina * 100)}%
          </span>
        </div>

        {hud.carryingName && (
          <div className="tension-stack" style={{ minWidth: 220 }}>
            <div className="tension-row">
              <span className="tension-label">{hud.carryingName}</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>{hud.tiltDeg}°</span>
            </div>
            <div className="bubble-track" aria-label="Center of mass balance level">
              <div className="bubble-center-mark" />
              <div
                className="bubble-dot"
                style={{ left: `${comPct}%`, backgroundColor: bubbleColor }}
              />
            </div>
            {hud.carryingKind === 'aquarium' && (
              <div className="tension-row">
                <span className="tension-label">Water</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                  {Math.round(hud.waterLevel * 100)}%
                </span>
              </div>
            )}
            {hud.carryingKind === 'cabinet' && (
              <div className="tension-row">
                <span className="tension-label">Drawers Open</span>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11 }}>
                  {Math.round(hud.drawerExtension * 100)}%
                </span>
              </div>
            )}
          </div>
        )}

        {hud.elevatorWarning && (
          <div className="elevator-alert" role="alert">
            Freight elevator weight limit exceeded!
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
          <span className="key-cap">WASD</span> Walk
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">Space</span> Grab / Set Down
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">Q / E or Mouse</span> Counter-Lean
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">F</span> Toggle Co-Carrier
        </span>
      </div>

      {!hud.cleared && (
        <TouchPad
          moveLabel="Move character"
          onMove={(x, y) => engineRef.current?.setMoveInput(x, y)}
          actions={[
            {
              id: 'lean-l',
              label: 'Lean L',
              ariaLabel: 'Hold to lean left',
              hold: true,
              onPress: () => engineRef.current?.setLeanInput(1),
              onRelease: () => engineRef.current?.setLeanInput(0),
            },
            {
              id: 'lean-r',
              label: 'Lean R',
              ariaLabel: 'Hold to lean right',
              hold: true,
              onPress: () => engineRef.current?.setLeanInput(-1),
              onRelease: () => engineRef.current?.setLeanInput(0),
            },
            {
              id: 'grab',
              label: hud.carryingName ? 'Drop' : 'Grab',
              ariaLabel: hud.carryingName ? 'Set down cargo' : 'Grab cargo',
              tone: 'primary',
              onPress: () => engineRef.current?.grabOrDrop(),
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

        <div className="dock-bar" role="toolbar" aria-label="Moving day controls">
          <div className="dock-group">
            <button
              type="button"
              className="dock-btn primary"
              onClick={() => engineRef.current?.grabOrDrop()}
              title="Grab or set down nearest cargo item (Space)"
            >
              <Hand size={14} />
              <span>{hud.carryingName ? 'Set Down' : 'Grab Cargo'}</span>
              <span className="shortcut-num">Space</span>
            </button>

            <button
              type="button"
              className={`dock-btn${hud.partnerHelping ? ' active' : ''}`}
              onClick={() => engineRef.current?.togglePartner()}
              title="Toggle AI co-carrier to share weight & steady heavy ends (F)"
              style={
                hud.partnerHelping
                  ? { borderColor: '#38bdf8', backgroundColor: 'rgba(14,165,233,0.28)' }
                  : undefined
              }
            >
              <Users size={14} />
              <span>{hud.partnerHelping ? '2-Mover Crew' : 'Solo Carry'}</span>
              <span className="shortcut-num">F</span>
            </button>
          </div>

          <div className="dock-divider" aria-hidden="true" />

          <div className="dock-group">
            <button
              type="button"
              className="dock-btn icon-only"
              onClick={() => engineRef.current?.resetLevel()}
              title="Reset level (R)"
              aria-label="Reset level"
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
        <div className="clear-banner" role="dialog" aria-label="Moving job complete">
          <h2>{hud.levelSubtitle} Complete</h2>
          <p>
            Earned <strong>${hud.cashEarned}</strong> in {hud.elapsedSec}s · Building & spill
            damage <strong>-${hud.damageCost}</strong> · Net payout <strong>${netPay}</strong>.
          </p>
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
              {isLast ? 'Back to Level 01' : 'Next Job'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
