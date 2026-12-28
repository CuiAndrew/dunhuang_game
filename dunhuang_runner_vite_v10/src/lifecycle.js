/**
 * v9.0.1: keep desktop windows playable; only guard touch-only devices.
 * Callback names are unchanged so this file can replace v9 src/lifecycle.js.
 */
export class GameLifecycle {
  constructor({
    onHidden = () => {},
    onVisible = () => {},
    onPortrait = () => {},
    onLandscape = () => {},
  } = {}) {
    this.onHidden = onHidden;
    this.onVisible = onVisible;
    // Compatibility: onPortrait means "orientation does not block play".
    // It also applies to landscape desktop windows with a portrait game area.
    this.onPortrait = onPortrait;
    this.onLandscape = onLandscape;

    this.check = () => {
      const matches = query => window.matchMedia?.(query)?.matches === true;
      const touchOnly =
        (window.navigator?.maxTouchPoints || 0) > 0 &&
        matches('(pointer: coarse)') &&
        matches('(hover: none)') &&
        !matches('(any-hover: hover)');

      // Window aspect ratio alone does NOT identify a mobile device.
      // Prefer actual screen orientation so a soft keyboard cannot fake a turn.
      const type = window.screen?.orientation?.type;
      let landscape;
      if (typeof type === 'string' && /^(portrait|landscape)-/.test(type)) {
        landscape = type.startsWith('landscape-');
      } else if (typeof window.orientation === 'number') {
        // Older mobile browsers expose rotation as 0/90/180/-90 degrees.
        landscape = Math.abs(window.orientation) % 180 === 90;
      } else {
        landscape = window.innerWidth > window.innerHeight;
      }

      if (touchOnly && landscape) this.onLandscape();
      else this.onPortrait();
    };

    // Aggregate visibility and focus: one event must not undo another blocker.
    let focused = true;
    const reportVisibility = () => {
      if (document.hidden || !focused) this.onHidden();
      else this.onVisible();
    };
    this._cleanup = [];
    let rotationTimer;
    const listen = (target, event, handler) => {
      target?.addEventListener?.(event, handler);
      this._cleanup.push(() => target?.removeEventListener?.(event, handler));
    };
    listen(document, 'visibilitychange', reportVisibility);
    listen(window, 'blur', () => { focused = false; reportVisibility(); });
    listen(window, 'focus', () => { focused = true; reportVisibility(); });
    listen(window, 'resize', this.check);
    listen(window, 'orientationchange', () => {
      clearTimeout(rotationTimer);
      rotationTimer = setTimeout(this.check, 80);
    });
    listen(window.screen?.orientation, 'change', this.check);
    for (const query of ['(pointer: coarse)', '(hover: none)', '(any-hover: hover)']) {
      listen(window.matchMedia?.(query), 'change', this.check);
    }
    this._cleanup.push(() => clearTimeout(rotationTimer));
    this.check();
  }

  dispose() {
    this._cleanup.splice(0).forEach(remove => remove());
  }
}
