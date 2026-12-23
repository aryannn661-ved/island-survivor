// ISLAND SURVIVOR — Online Multiplayer Expansion (VEDANSHHH GAMES)
// Client application bootstrap wiring Babylon.js GameController, Colyseus NetworkClient, and UIManager.
import { NetworkClient } from "./game/NetworkClient.js";
import { GameController } from "./game/GameController.js";
import { UIManager } from "./ui/UIManager.js";

const canvas = document.getElementById("renderCanvas");
const uiRoot = document.getElementById("uiRoot");

let ui;
let gc;

const net = new NetworkClient({
  onStatus(status, err) {
    if (!ui) return;
    if (status === "reconnecting") {
      ui.setConnectionOverlay({
        title: "Reconnecting...",
        desc: "Lost connection to the island server. Attempting to restore your session.",
      });
    } else if (status === "error" && err) {
      ui.setConnectionOverlay({
        title: "Connection Issue",
        desc: err,
        onRetry: () => net.tryReconnect(),
      });
    } else if (status === "connected") {
      ui.setConnectionOverlay(null);
    }
  },
  onStateChange(state) {
    if (gc && ui) {
      if (ui.mode === "lobby") {
        if (state.phase === "playing") {
          gc.enterMultiplayerGame(net.room);
        } else {
          ui.onLobbyStateUpdate();
        }
      }
    }
  },
  onGameStarted() {
    if (gc && net.room) {
      gc.enterMultiplayerGame(net.room);
      ui?.toast("ok", "Expedition started! Survive together!");
    }
  },
  onReconcile(msg) {
    gc?.reconcileLocal(msg);
  },
  onHarvest(msg) {
    gc?.sound.playPickup();
    const extra = msg.bonus ? ` +1 ${msg.bonus}` : "";
    ui?.toast("ok", `+${msg.qty} ${msg.item}${extra}`);
  },
  onCraft(msg) {
    gc?.sound.playCraft();
    ui?.toast("ok", `Crafted ${msg.qty}x ${msg.item}`);
  },
  onBuild() {
    gc?.sound.playBuild();
  },
  onMission(msg) {
    gc?.sound.playMission();
    ui?.toast("ok", `Team Mission Complete: ${msg.title}!`);
  },
  onToast(kind, text) {
    ui?.toast(kind, text);
  },
  onLeave(reason) {
    if (reason === "dropped") {
      ui?.toast("warn", "Network dropped — reconnecting...");
    }
  },
});

try {
  gc = new GameController(canvas, net, {
    onModeChanged(mode) {
      ui?.setMode(mode);
    },
    onHudUpdate(snap) {
      ui?.updateHud(snap);
    },
    onPerfUpdate(perf) {
      ui?.updateFpsBadge(perf);
    },
    onSettingsChanged(settings) {
      ui?.onSettingsChanged(settings);
    },
    onBuildModeChanged() {
      ui?._renderBuildToolbar();
    },
    onTogglePanel(panel) {
      ui?.togglePanel(panel);
    },
    onOpenStorage(id) {
      ui?.openStorage(id);
    },
    onFocusChat() {
      ui?.focusChat();
    },
    onEscape() {
      ui?.handleEscape();
    },
    onToast(kind, text) {
      ui?.toast(kind, text);
    },
    onMission() {
      // toast already emitted
    },
  });

  // Rotate building blueprint with R key
  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyR" && gc?.buildType) {
      gc.rotateBuild();
    }
  });

  ui = new UIManager(uiRoot, gc, net);

  // Expose minimal debug handle for automated verification
  window.__ISLAND_SURVIVOR__ = { gc, net, ui };
} catch (err) {
  console.error("[ISLAND SURVIVOR] Initialization failed:", err);
  uiRoot.innerHTML = `<div style="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:#0c2734;color:#f5eedc;font-family:sans-serif;padding:24px;text-align:center;">
    <div><h2 style="margin:0 0 8px;">Unable to initialize 3D WebGL view</h2><p style="opacity:0.8;max-width:460px;">${String(err?.message || err)}</p></div>
  </div>`;
}
