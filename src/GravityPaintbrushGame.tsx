import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Eraser,
  Play,
  RotateCcw,
  Trash2,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GravityPaintbrushEngine } from './game/engine';
import { LEVELS } from './game/levels';
import { PAINT_SPECS, type HudSnapshot, type PaintType } from './game/types';
import { TouchPad } from './components/TouchPad';

const INITIAL_HUD: HudSnapshot = {
  levelIndex: 0,
  levelCount: LEVELS.length,
  levelTitle: LEVELS[0].title,
  levelSubtitle: LEVELS[0].subtitle,
  objective: LEVELS[0].objective,
  dropLabel: LEVELS[0].dropLabel,
  inkUsed: 0,
  inkBudget: LEVELS[0].inkBudget,
  patchCount: 0,
  tool: 'pull',
  cleared: false,
  clearSummary: '',
  muted: false,
  cameraPresetIndex: 0,
  cameraPresetName: LEVELS[0].cameraPresets[0].name,
  toast: null,
  completedLevels: [],
  allowedPaints: LEVELS[0].allowedPaints,
  tip: LEVELS[0].tip,
  webglError: null,
};

interface Props {
  onBack: () => void;
}

export default function GravityPaintbrushGame({ onBack }: Props) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GravityPaintbrushEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new GravityPaintbrushEngine(el, (snap) => setHud(snap));
    engineRef.current = engine;

    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'KeyH') {
        setDockCollapsed((prev) => !prev);
      }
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
          <h1 style={{ margin: '0 0 8px', fontSize: 20 }}>Gravity Paintbrush</h1>
          <p style={{ margin: '0 0 16px', color: '#475569' }}>{hud.webglError}</p>
          <button type="button" className="banner-btn primary" onClick={onBack}>
            All Games
          </button>
        </div>
      </div>
    );
  }

  const inkRemaining = Math.max(0, hud.inkBudget - hud.inkUsed);
  const inkFraction = hud.inkBudget > 0 ? inkRemaining / hud.inkBudget : 0;
  const inkColor = hud.tool === 'scrub' ? '#64748b' : PAINT_SPECS[hud.tool].hex;
  const isLastLevel = hud.levelIndex === hud.levelCount - 1;

  return (
    <div className="app-root">
      <div ref={mountRef} className="viewport-mount" aria-label="3D physics chamber viewport" />

      <header className="hud-title">
        <div className="hud-title-row">
          <button type="button" className="back-link" onClick={onBack} aria-label="Back to games">
            <ArrowLeft size={14} />
            <span>Games</span>
          </button>
          <h1>Gravity Paintbrush</h1>
        </div>
        <p className="hud-meta">
          <span>{hud.levelTitle}</span>
          <span className="hud-sep" aria-hidden="true">
            ·
          </span>
          <span>{hud.levelSubtitle}</span>
          {hud.completedLevels.includes(hud.levelIndex) && (
            <>
              <span className="hud-sep" aria-hidden="true">
                ·
              </span>
              <span style={{ color: '#047857', fontWeight: 600 }}>Cleared</span>
            </>
          )}
        </p>
      </header>

      <aside className="hud-topright" aria-label="Chamber navigation and ink status">
        <div className="room-tabs" role="tablist" aria-label="Test chambers">
          {LEVELS.map((lvl, idx) => {
            const active = idx === hud.levelIndex;
            const done = hud.completedLevels.includes(idx);
            return (
              <button
                key={lvl.id}
                role="tab"
                aria-selected={active}
                className={`room-tab${active ? ' active' : ''}`}
                onClick={() => engineRef.current?.loadLevel(idx, true)}
                title={lvl.subtitle}
              >
                {String(idx + 1).padStart(2, '0')}
                {done ? ' ✓' : ''}
              </button>
            );
          })}
        </div>

        <div className="ink-readout" aria-live="polite">
          <span className="ink-label">Ink</span>
          <div className="ink-bar-track">
            <div
              className="ink-bar-fill"
              style={{
                width: '100%',
                transform: `scaleX(${inkFraction})`,
                backgroundColor: inkFraction < 0.2 ? '#e11d48' : inkColor,
              }}
            />
          </div>
          <span className="ink-num">
            {inkRemaining}/{hud.inkBudget}
          </span>
        </div>

        <div className="objective-line">{hud.objective}</div>
      </aside>

      {hud.toast && (
        <div className="toast-msg" role="status">
          {hud.toast}
        </div>
      )}

      <div className={`controls-hint${dockCollapsed ? ' hidden' : ''}`}>
        <span>
          <span className="key-cap">Click/Drag</span> Paint
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">Right-Click</span> Scrub / Orbit
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">WASD</span> Move
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">Space</span> Jump
        </span>
        <span aria-hidden="true">·</span>
        <span>
          <span className="key-cap">F</span> Drop
        </span>
      </div>

      {!hud.cleared && (
        <TouchPad
          moveLabel="Move player"
          onMove={(x, y) => engineRef.current?.setMoveInput(x, y)}
          actions={[
            {
              id: 'drop',
              label: 'Drop',
              ariaLabel: hud.dropLabel,
              tone: 'primary',
              onPress: () => engineRef.current?.dropFromSpawner(),
            },
            {
              id: 'jump',
              label: 'Jump',
              ariaLabel: 'Jump',
              hold: true,
              onPress: () => engineRef.current?.setJumpPressed(true),
              onRelease: () => engineRef.current?.setJumpPressed(false),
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
          title="Toggle controls (H)"
        >
          {dockCollapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
        </button>

        <div className="dock-bar" role="toolbar" aria-label="Gravity paintbrush tools">
          <div className="dock-group">
            {(hud.allowedPaints as PaintType[]).map((type, i) => {
              const spec = PAINT_SPECS[type];
              const active = hud.tool === type;
              return (
                <button
                  key={type}
                  type="button"
                  className={`dock-btn${active ? ' active' : ''}`}
                  onClick={() => engineRef.current?.setTool(type)}
                  title={`${spec.label}: ${spec.description} (Cost ${spec.inkCost})`}
                  style={
                    active
                      ? {
                          borderColor: spec.hex,
                          backgroundColor: `${spec.hex}33`,
                        }
                      : undefined
                  }
                >
                  <span
                    className="paint-swatch"
                    style={{ backgroundColor: spec.hex }}
                    aria-hidden="true"
                  />
                  <span>{spec.shortLabel}</span>
                  <span className="shortcut-num">{i + 1}</span>
                </button>
              );
            })}

            <button
              type="button"
              className={`dock-btn${hud.tool === 'scrub' ? ' active' : ''}`}
              onClick={() => engineRef.current?.setTool('scrub')}
              title="Scrub paint to reclaim ink (5 or Right-Click patch)"
            >
              <Eraser size={14} />
              <span className="btn-label-hide-sm">Scrub</span>
              <span className="shortcut-num">5</span>
            </button>
          </div>

          <div className="dock-divider" aria-hidden="true" />

          <div className="dock-group">
            <button
              type="button"
              className="dock-btn primary"
              onClick={() => engineRef.current?.dropFromSpawner()}
              title="Drop projectile from emitter (F)"
            >
              <Play size={14} />
              <span>{hud.dropLabel}</span>
            </button>

            <button
              type="button"
              className="dock-btn icon-only"
              onClick={() => engineRef.current?.clearPaint()}
              title="Clear all paint (C)"
              aria-label="Clear all paint"
            >
              <Trash2 size={15} />
            </button>

            <button
              type="button"
              className="dock-btn icon-only"
              onClick={() => engineRef.current?.resetLevel()}
              title="Reset chamber (R)"
              aria-label="Reset chamber"
            >
              <RotateCcw size={15} />
            </button>

            <button
              type="button"
              className="dock-btn"
              onClick={() => engineRef.current?.cycleCamera()}
              title="Switch camera angle (V)"
            >
              <Video size={14} />
              <span className="btn-label-hide-sm">{hud.cameraPresetName}</span>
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
        <div className="clear-banner" role="dialog" aria-label="Chamber cleared">
          <h2>{hud.levelSubtitle} Cleared</h2>
          <p>{hud.clearSummary}</p>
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
              {isLastLevel ? 'Back to Chamber 01' : 'Next Chamber'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
