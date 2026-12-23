// Unified cross-platform PC (WASD/Mouse) + Mobile (Virtual Joystick/Touch Camera) input manager

export class ControlsManager {
  constructor(canvas, callbacks = {}) {
    this.canvas = canvas;
    this.cb = callbacks;
    this.keys = new Set();
    this.isTouchDevice =
      "ontouchstart" in window || navigator.maxTouchPoints > 0 || window.innerWidth <= 820;

    // Movement vector in camera-relative X/Z space (-1..1)
    this.moveX = 0;
    this.moveZ = 0;
    this.joyX = 0;
    this.joyZ = 0;
    this.sprint = false;
    this.jumpQueued = false;

    // Camera orbit angles
    this.camYaw = Math.PI * 0.15;
    this.camPitch = 0.42;
    this.camDist = this.isTouchDevice ? 12.5 : 10.5;

    this._dragging = false;
    this._lastPtrX = 0;
    this._lastPtrY = 0;
    this._camTouchId = null;
    this.enabled = false;
    this.chatFocused = false;
    this.sensitivity = 1.0;

    this._bindEvents();
  }

  setSensitivity(mult) {
    this.sensitivity = Math.max(0.4, Math.min(2.2, Number(mult) || 1.0));
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!on) {
      this.keys.clear();
      this.joyX = 0;
      this.joyZ = 0;
      this.sprint = false;
    }
  }

  setChatFocused(focused) {
    this.chatFocused = Boolean(focused);
    if (focused) this.keys.clear();
  }

  setJoystick(x, y) {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyZ = Math.max(-1, Math.min(1, -y));
  }

  setSprint(on) {
    this.sprint = Boolean(on);
  }

  queueJump() {
    this.jumpQueued = true;
  }

  consumeJump() {
    const j = this.jumpQueued;
    this.jumpQueued = false;
    return j;
  }

  getInputVector() {
    let x = this.joyX;
    let z = this.joyZ;
    if (this.enabled && !this.chatFocused) {
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) z += 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) z -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) x += 1;
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) x -= 1;
    }
    const len = Math.hypot(x, z);
    if (len > 1) {
      x /= len;
      z /= len;
    }
    return {
      x,
      z,
      sprint: this.sprint || (this.enabled && !this.chatFocused && (this.keys.has("ShiftLeft") || this.keys.has("ShiftRight"))),
    };
  }

  _bindEvents() {
    window.addEventListener("keydown", (e) => {
      if (this.chatFocused) {
        if (e.code === "Escape" || e.key === "Escape") this.cb.onEscape?.();
        return;
      }
      if (!this.enabled) return;

      const k = typeof e.key === "string" ? e.key.toLowerCase() : "";
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      this.keys.add(e.code);

      if (e.code === "Space" || k === " ") this.jumpQueued = true;
      if (e.code === "KeyE" || k === "e") this.cb.onInteract?.();
      if (e.code === "KeyF" || k === "f") this.cb.onAttack?.();
      if (e.code === "KeyB" || k === "b") this.cb.onToggleBuild?.();
      if (e.code === "KeyC" || k === "c") this.cb.onToggleCraft?.();
      if (e.code === "KeyM" || k === "m") this.cb.onToggleMap?.();
      if (e.code === "KeyT" || k === "t" || e.code === "Enter" || e.key === "Enter") {
        e.preventDefault();
        this.cb.onFocusChat?.();
      }
      if (e.code === "Escape" || e.key === "Escape") this.cb.onEscape?.();
      if (e.code === "Digit1" || k === "1") this.cb.onHotbar?.(0);
      if (e.code === "Digit2" || k === "2") this.cb.onHotbar?.(1);
      if (e.code === "Digit3" || k === "3") this.cb.onHotbar?.(2);
      if (e.code === "Digit4" || k === "4") this.cb.onHotbar?.(3);
      if (e.code === "Digit5" || k === "5") this.cb.onHotbar?.(4);
    });

    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    });

    // Mouse camera drag (works seamlessly without jarring forced pointer lock!)
    this.canvas.addEventListener("pointerdown", (e) => {
      if (!this.enabled || e.pointerType === "touch") return;
      this._dragging = true;
      this._lastPtrX = e.clientX;
      this._lastPtrY = e.clientY;
    });

    window.addEventListener("pointermove", (e) => {
      if (!this._dragging || !this.enabled) return;
      const dx = e.clientX - this._lastPtrX;
      const dy = e.clientY - this._lastPtrY;
      this._lastPtrX = e.clientX;
      this._lastPtrY = e.clientY;
      // In Babylon left-handed world, +yaw swings camera left so the view turns naturally right
      this.camYaw += dx * 0.0065 * this.sensitivity;
      this.camPitch = Math.max(0.14, Math.min(1.18, this.camPitch + dy * 0.0055 * this.sensitivity));
    });

    window.addEventListener("pointerup", () => {
      this._dragging = false;
    });

    this.canvas.addEventListener("wheel", (e) => {
      if (!this.enabled) return;
      this.camDist = Math.max(5.5, Math.min(22, this.camDist + e.deltaY * 0.01));
    }, { passive: true });

    // Multi-touch camera drag for Android & iPhone (only fingers touching the 3D canvas)
    this.canvas.addEventListener("touchstart", (e) => {
      if (!this.enabled) return;
      for (const touch of e.changedTouches) {
        if (touch.target === this.canvas && this._camTouchId === null) {
          this._camTouchId = touch.identifier;
          this._lastPtrX = touch.clientX;
          this._lastPtrY = touch.clientY;
        }
      }
    }, { passive: true });

    this.canvas.addEventListener("touchmove", (e) => {
      if (!this.enabled || this._camTouchId === null) return;
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._camTouchId) {
          const dx = touch.clientX - this._lastPtrX;
          const dy = touch.clientY - this._lastPtrY;
          this._lastPtrX = touch.clientX;
          this._lastPtrY = touch.clientY;
          this.camYaw += dx * 0.0072 * this.sensitivity;
          this.camPitch = Math.max(0.16, Math.min(1.14, this.camPitch + dy * 0.0058 * this.sensitivity));
        }
      }
    }, { passive: true });

    const endTouch = (e) => {
      for (const touch of e.changedTouches) {
        if (touch.identifier === this._camTouchId) {
          this._camTouchId = null;
        }
      }
    };
    this.canvas.addEventListener("touchend", endTouch, { passive: true });
    this.canvas.addEventListener("touchcancel", endTouch, { passive: true });
  }
}
