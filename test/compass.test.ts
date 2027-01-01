import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  angularDelta,
  DeviceCompass,
  headingFromEvent,
  IDLE_COMPASS,
  requiresCompassPermission,
  smoothHeading,
  type CompassEventLike,
  type CompassSnapshot,
} from '../src/compass';

describe('headingFromEvent', () => {
  it('reads webkitCompassHeading on iOS and adjusts for screen rotation', () => {
    expect(headingFromEvent({ webkitCompassHeading: 140, webkitCompassAccuracy: 15 })).toBe(140);
    expect(headingFromEvent({ webkitCompassHeading: 350 }, 90)).toBe(80);
    expect(headingFromEvent({ webkitCompassHeading: -1 })).toBeNull();
    expect(headingFromEvent({ webkitCompassHeading: 90, webkitCompassAccuracy: -1 })).toBeNull();
  });

  it('reads absolute alpha on Android/W3C and ignores non-absolute events', () => {
    expect(headingFromEvent({ absolute: true, alpha: 90 })).toBe(270);
    expect(headingFromEvent({ absolute: true, alpha: 0 })).toBe(0);
    expect(headingFromEvent({ absolute: true, alpha: 90 }, 90)).toBe(0);
    expect(headingFromEvent({ absolute: false, alpha: 90 })).toBeNull();
    expect(headingFromEvent({ alpha: 90 })).toBeNull();
    expect(headingFromEvent({ absolute: true, alpha: null })).toBeNull();
  });
});

describe('angularDelta and smoothHeading', () => {
  it('computes the shortest angular distance across north', () => {
    expect(angularDelta(350, 10)).toBeCloseTo(20);
    expect(angularDelta(10, 350)).toBeCloseTo(20);
    expect(angularDelta(0, 180)).toBeCloseTo(180);
    expect(angularDelta(90, 90)).toBe(0);
  });

  it('smooths along the shortest path without jumping across 0°/360°', () => {
    expect(smoothHeading(null, 370)).toBe(10);
    expect(smoothHeading(350, 10, 0.5)).toBeCloseTo(0);
    expect(smoothHeading(10, 350, 0.25)).toBeCloseTo(5);
  });
});

describe('DeviceCompass', () => {
  let now = 1000;
  let listeners: Map<string, Set<(ev: CompassEventLike) => void>>;
  let secure = true;

  const fire = (type: string, ev: CompassEventLike) => {
    for (const fn of listeners.get(type) ?? []) fn(ev);
  };

  beforeEach(() => {
    now = 1000;
    secure = true;
    listeners = new Map();

    vi.stubGlobal('performance', { now: () => now });
    vi.stubGlobal('screen', { orientation: { angle: 0 } });
    vi.stubGlobal('DeviceOrientationEvent', {});
    vi.stubGlobal('window', {
      get isSecureContext() {
        return secure;
      },
      addEventListener: vi.fn((type: string, fn: (ev: CompassEventLike) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      }),
      removeEventListener: vi.fn((type: string, fn: (ev: CompassEventLike) => void) => {
        listeners.get(type)?.delete(fn);
      }),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('reports unsupported in insecure contexts or without DeviceOrientationEvent', () => {
    expect(IDLE_COMPASS).toEqual({ heading: null, canToggle: false, active: false });
    secure = false;
    const c = new DeviceCompass(vi.fn());
    expect(c.start()).toBe('unsupported');

    secure = true;
    vi.stubGlobal('DeviceOrientationEvent', undefined);
    expect(c.start()).toBe('unsupported');
  });

  it('emits smoothed, throttled headings and prefers deviceorientationabsolute', () => {
    const onChange = vi.fn<(s: CompassSnapshot) => void>();
    const c = new DeviceCompass(onChange);
    expect(c.start()).toBe('listening');
    expect(c.start()).toBe('listening');

    // First valid absolute event emits immediately (alpha 270 -> heading 90).
    fire('deviceorientationabsolute', { alpha: 270 });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ heading: 90, canToggle: true, active: true });

    // Plain deviceorientation is ignored once absolute has been seen.
    fire('deviceorientation', { webkitCompassHeading: 200 });
    expect(onChange).toHaveBeenCalledTimes(1);

    // Too-soon events (< 80 ms) do not emit even on large changes.
    now += 30;
    fire('deviceorientationabsolute', { alpha: 180 });
    expect(onChange).toHaveBeenCalledTimes(1);

    // Enough time and angular change emits smoothed heading.
    now += 100;
    fire('deviceorientationabsolute', { alpha: 180 });
    expect(onChange).toHaveBeenCalledTimes(2);

    // Tiny jitter (< 1.5°) after interval does not emit.
    const current = onChange.mock.calls[1][0].heading!;
    now += 200;
    fire('deviceorientationabsolute', { alpha: (360 - current) % 360 });
    expect(onChange).toHaveBeenCalledTimes(2);

    // Paused when off-screen.
    c.setVisible(false);
    now += 200;
    fire('deviceorientationabsolute', { alpha: 0 });
    expect(onChange).toHaveBeenCalledTimes(2);

    c.stop();
    expect(listeners.get('deviceorientationabsolute')?.size ?? 0).toBe(0);
    expect(listeners.get('deviceorientation')?.size ?? 0).toBe(0);
  });

  it('toggles cleanly between live compass and fixed orientation on Android, preserving pause across reconnects', async () => {
    const onChange = vi.fn<(s: CompassSnapshot) => void>();
    const c = new DeviceCompass(onChange);
    c.start();
    fire('deviceorientationabsolute', { alpha: 270 });
    expect(onChange).toHaveBeenLastCalledWith({ heading: 90, canToggle: true, active: true });

    // Toggle off -> returns to fixed orientation while keeping the button available.
    await c.toggle();
    expect(onChange).toHaveBeenLastCalledWith({ heading: null, canToggle: true, active: false });
    expect(listeners.get('deviceorientationabsolute')?.size ?? 0).toBe(0);

    // Suspend + start (DOM reparenting) respects the paused state.
    c.suspend();
    expect(c.start()).toBe('listening');
    expect(listeners.get('deviceorientationabsolute')?.size ?? 0).toBe(0);

    // Toggle back on -> resumes listening and emits headings again.
    await c.toggle();
    expect(onChange).toHaveBeenLastCalledWith({ heading: null, canToggle: true, active: true });
    fire('deviceorientationabsolute', { alpha: 180 });
    expect(onChange).toHaveBeenLastCalledWith({ heading: 180, canToggle: true, active: true });
    c.stop();

    // Toggling before any compass event arrives does not emit redundant identical snapshots.
    const onIdle = vi.fn<(s: CompassSnapshot) => void>();
    const idle = new DeviceCompass(onIdle);
    idle.start();
    await idle.toggle();
    await idle.toggle();
    expect(onIdle).not.toHaveBeenCalled();
    idle.stop();
  });

  it('handles iOS permission prompt, live/fixed toggle, and denial', async () => {
    const requestPermission = vi.fn().mockResolvedValue('granted');
    vi.stubGlobal('DeviceOrientationEvent', { requestPermission });
    expect(requiresCompassPermission()).toBe(true);

    const onChange = vi.fn<(s: CompassSnapshot) => void>();
    const c = new DeviceCompass(onChange);
    expect(c.start()).toBe('prompt');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ heading: null, canToggle: true, active: false });

    // Calling start() again while awaiting permission must be a no-op (prevents Lit render loops).
    expect(c.start()).toBe('prompt');
    expect(c.start()).toBe('prompt');
    expect(onChange).toHaveBeenCalledTimes(1);

    // Tap to enable -> requests permission and activates immediately.
    await c.toggle();
    expect(requestPermission).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ heading: null, canToggle: true, active: true });

    // Ignored invalid reading, then valid iOS reading.
    fire('deviceorientation', { alpha: 90, absolute: false });
    fire('deviceorientation', { webkitCompassHeading: 140, webkitCompassAccuracy: 10 });
    expect(onChange).toHaveBeenLastCalledWith({ heading: 140, canToggle: true, active: true });

    // Tap to pause -> returns to fixed orientation.
    await c.toggle();
    expect(onChange).toHaveBeenLastCalledWith({ heading: null, canToggle: true, active: false });

    // Tap to re-enable -> resumes in one tap.
    await c.toggle();
    expect(requestPermission).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenLastCalledWith({ heading: null, canToggle: true, active: true });
    c.stop();
  });

  it('hides the toggle when iOS permission is denied or throws, and works without requestPermission', async () => {
    vi.stubGlobal('DeviceOrientationEvent', {
      requestPermission: vi.fn().mockResolvedValue('denied'),
    });
    const onDenied = vi.fn<(s: CompassSnapshot) => void>();
    const c1 = new DeviceCompass(onDenied);
    expect(c1.start()).toBe('prompt');
    await c1.toggle();
    expect(onDenied).toHaveBeenLastCalledWith({ heading: null, canToggle: false, active: false });
    expect(c1.start()).toBe('unsupported');

    vi.stubGlobal('DeviceOrientationEvent', {
      requestPermission: vi.fn().mockRejectedValue(new Error('not a gesture')),
    });
    const c2 = new DeviceCompass(vi.fn());
    expect(await c2.requestPermission()).toBe(false);

    vi.stubGlobal('DeviceOrientationEvent', {});
    expect(requiresCompassPermission()).toBe(false);
    const c3 = new DeviceCompass(vi.fn());
    expect(await c3.requestPermission()).toBe(true);
    c3.stop();
  });
});
