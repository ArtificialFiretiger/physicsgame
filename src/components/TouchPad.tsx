import React, { useCallback, useRef, useState } from 'react';

export interface TouchAction {
  id: string;
  label: string;
  ariaLabel?: string;
  active?: boolean;
  tone?: 'default' | 'primary' | 'danger';
  hold?: boolean;
  onPress: () => void;
  onRelease?: () => void;
}

interface TouchPadProps {
  onMove: (x: number, y: number) => void;
  moveLabel?: string;
  actions?: TouchAction[];
  show?: boolean;
}

const JOYSTICK_RADIUS = 44;

export function TouchPad({
  onMove,
  moveLabel = 'Move',
  actions = [],
  show = false,
}: TouchPadProps) {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const emitFromEvent = useCallback(
    (clientX: number, clientY: number) => {
      const base = baseRef.current;
      if (!base) return;
      const rect = base.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > JOYSTICK_RADIUS) {
        const scale = JOYSTICK_RADIUS / dist;
        dx *= scale;
        dy *= scale;
      }
      setKnob({ x: dx, y: dy });
      onMove(dx / JOYSTICK_RADIUS, dy / JOYSTICK_RADIUS);
    },
    [onMove],
  );

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    setDragging(false);
    setKnob({ x: 0, y: 0 });
    onMove(0, 0);
  }, [onMove]);

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== null) return;
    e.stopPropagation();
    pointerIdRef.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    emitFromEvent(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    emitFromEvent(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerIdRef.current !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture was already released.
    }
    resetStick();
  };

  return (
    <div className={`touch-layer${show ? ' is-forced' : ''}`}>
      <div
        ref={baseRef}
        className={`touch-joystick${dragging ? ' is-active' : ''}`}
        role="application"
        aria-label={moveLabel}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        onLostPointerCapture={resetStick}
      >
        <div className="touch-joystick-crosshair" />
        <div
          className="touch-knob"
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
        />
      </div>

      {actions.length > 0 && (
        <div className="touch-actions">
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              className={`touch-action-btn${action.active ? ' is-active' : ''}${
                action.tone === 'primary'
                  ? ' is-primary'
                  : action.tone === 'danger'
                    ? ' is-danger'
                    : ''
              }`}
              aria-label={action.ariaLabel ?? action.label}
              onPointerDown={(e) => {
                e.stopPropagation();
                if (action.hold) {
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {
                    // Ignore capture errors on synthetic events.
                  }
                }
                action.onPress();
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                if (action.hold) {
                  try {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  } catch {
                    // Ignore if already released.
                  }
                  action.onRelease?.();
                }
              }}
              onPointerCancel={(e) => {
                e.stopPropagation();
                if (action.hold) {
                  action.onRelease?.();
                }
              }}
              onLostPointerCapture={() => {
                if (action.hold) {
                  action.onRelease?.();
                }
              }}
              onContextMenu={(e) => e.preventDefault()}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
