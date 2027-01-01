import { normalizeDegrees } from './wind';

/**
 * Device compass heading: extracts magnetic/true heading from `deviceorientationabsolute`
 * (Android/W3C) or `webkitCompassHeading` (iOS Safari/WKWebView), smooths magnetometer jitter,
 * throttles updates, and manages the live/fixed toggle state. Falls back silently on devices
 * without an absolute compass (desktop, non-HTTPS contexts).
 */

export interface CompassEventLike {
  alpha?: number | null;
  absolute?: boolean;
  webkitCompassHeading?: number;
  webkitCompassAccuracy?: number;
}

export type CompassStartState = 'listening' | 'prompt' | 'unsupported';

export interface CompassSnapshot {
  /** Live heading in degrees when active, `null` when paused, unsupported or awaiting permission. */
  heading: number | null;
  /** Whether the dial toggle button should be shown (compass detected or iOS permission pending). */
  canToggle: boolean;
  /** Whether live compass tracking is currently active. */
  active: boolean;
}

export const IDLE_COMPASS: CompassSnapshot = { heading: null, canToggle: false, active: false };

interface DeviceOrientationStatic {
  requestPermission?: () => Promise<'granted' | 'denied'>;
}

/**
 * Bearing (degrees clockwise from North, `[0, 360)`) that the top of the screen points to,
 * or `null` when the event does not carry an absolute compass heading.
 */
export function headingFromEvent(ev: CompassEventLike, screenAngle = 0): number | null {
  if (typeof ev.webkitCompassHeading === 'number' && Number.isFinite(ev.webkitCompassHeading)) {
    if (typeof ev.webkitCompassAccuracy === 'number' && ev.webkitCompassAccuracy < 0) return null;
    if (ev.webkitCompassHeading < 0) return null;
    return normalizeDegrees(ev.webkitCompassHeading + screenAngle);
  }
  if (ev.absolute === true && typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)) {
    return normalizeDegrees(360 - ev.alpha + screenAngle);
  }
  return null;
}

/** Shortest angular distance (degrees, `[0, 180]`) between two bearings. */
export function angularDelta(a: number, b: number): number {
  return Math.abs(((((b - a) % 360) + 540) % 360) - 180);
}

/** Exponential smoothing along the shortest angular path, so crossing 0°/360° never jumps. */
export function smoothHeading(current: number | null, next: number, factor = 0.25): number {
  if (current === null) return normalizeDegrees(next);
  const delta = ((((next - current) % 360) + 540) % 360) - 180;
  return normalizeDegrees(current + delta * factor);
}

/** Whether the platform requires an explicit user gesture to read the compass (iOS 13+). */
export function requiresCompassPermission(): boolean {
  const ctor = globalThis.DeviceOrientationEvent as DeviceOrientationStatic | undefined;
  return typeof ctor?.requestPermission === 'function';
}

function currentScreenAngle(): number {
  const angle = globalThis.screen?.orientation?.angle;
  return typeof angle === 'number' && Number.isFinite(angle) ? angle : 0;
}

const MIN_INTERVAL_MS = 80;
const MIN_DELTA_DEG = 1.5;

/** Listens to the device's absolute compass while visible, with live/fixed toggling. */
export class DeviceCompass {
  private listening = false;
  private visible = true;
  private hasAbsolute = false;
  private hasCompass = false;
  private prompt = false;
  private paused = false;
  private denied = false;
  private smoothed: number | null = null;
  private emitted: number | null = null;
  private lastEmit = 0;
  private lastSnapshot: CompassSnapshot = IDLE_COMPASS;

  constructor(private readonly onChange: (snapshot: CompassSnapshot) => void) {}

  start(): CompassStartState {
    if (this.denied) return 'unsupported';
    if (this.paused || this.listening) return 'listening';
    if (this.prompt) return 'prompt';
    if (
      typeof window === 'undefined' ||
      window.isSecureContext === false ||
      typeof globalThis.DeviceOrientationEvent === 'undefined'
    ) {
      return 'unsupported';
    }
    if (requiresCompassPermission()) {
      this.prompt = true;
      this.emit();
      return 'prompt';
    }
    this.attach();
    return 'listening';
  }

  async requestPermission(): Promise<boolean> {
    const ctor = globalThis.DeviceOrientationEvent as DeviceOrientationStatic | undefined;
    if (typeof ctor?.requestPermission !== 'function') {
      this.attach();
      return true;
    }
    try {
      const result = await ctor.requestPermission();
      if (result === 'granted') {
        this.prompt = false;
        this.hasCompass = true;
        this.attach();
        this.emit();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  /** Toggles between live device compass and fixed orientation. */
  async toggle(): Promise<void> {
    if (this.listening) {
      this.paused = true;
      this.detach();
      this.emit();
      return;
    }
    this.paused = false;
    if (this.prompt || requiresCompassPermission()) {
      const granted = await this.requestPermission();
      if (!granted) {
        this.denied = true;
        this.prompt = false;
        this.hasCompass = false;
        this.detach();
        this.emit();
      }
      return;
    }
    this.attach();
    this.emit();
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
  }

  /** Detaches listeners (e.g. off-DOM disconnect) while keeping user pause state across reconnects. */
  suspend(): void {
    this.detach();
  }

  /** Stops listening and resets all state. */
  stop(): void {
    this.detach();
    this.hasCompass = false;
    this.prompt = false;
    this.paused = false;
    this.denied = false;
    this.lastSnapshot = IDLE_COMPASS;
  }

  private detach(): void {
    if (this.listening && typeof window !== 'undefined') {
      window.removeEventListener('deviceorientationabsolute', this.onAbsolute as EventListener);
      window.removeEventListener('deviceorientation', this.onOrientation as EventListener);
    }
    this.listening = false;
    this.hasAbsolute = false;
    this.smoothed = null;
    this.emitted = null;
    this.lastEmit = 0;
  }

  private attach(): void {
    if (this.listening || typeof window === 'undefined') return;
    this.listening = true;
    window.addEventListener('deviceorientationabsolute', this.onAbsolute as EventListener);
    window.addEventListener('deviceorientation', this.onOrientation as EventListener);
  }

  private emit(): void {
    const next: CompassSnapshot = {
      heading: this.emitted,
      canToggle: !this.denied && (this.prompt || this.hasCompass),
      active: this.listening && this.hasCompass,
    };
    if (
      next.heading === this.lastSnapshot.heading &&
      next.canToggle === this.lastSnapshot.canToggle &&
      next.active === this.lastSnapshot.active
    ) {
      return;
    }
    this.lastSnapshot = next;
    this.onChange(next);
  }

  private onAbsolute = (ev: CompassEventLike): void => {
    this.hasAbsolute = true;
    this.handle({
      alpha: ev.alpha,
      absolute: true,
      webkitCompassHeading: ev.webkitCompassHeading,
      webkitCompassAccuracy: ev.webkitCompassAccuracy,
    });
  };

  private onOrientation = (ev: CompassEventLike): void => {
    // On Android Chrome both events fire: prefer the dedicated absolute event once seen.
    if (this.hasAbsolute) return;
    this.handle(ev);
  };

  private handle(ev: CompassEventLike): void {
    if (!this.visible) return;
    const raw = headingFromEvent(ev, currentScreenAngle());
    if (raw === null) return;
    this.hasCompass = true;
    this.smoothed = smoothHeading(this.smoothed, raw);
    const now = performance.now();
    if (
      this.emitted === null ||
      (now - this.lastEmit >= MIN_INTERVAL_MS && angularDelta(this.emitted, this.smoothed) >= MIN_DELTA_DEG)
    ) {
      this.emitted = this.smoothed;
      this.lastEmit = now;
      this.emit();
    }
  }
}
