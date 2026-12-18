// Timer for Google Slides welcome page: shows the pin guide or the usage guide.
//
// Sources of truth, in order:
//   1. Manual choice — a "#pin" / "#usage" hash or a click on the switch link. Wins over everything.
//   2. Live pin state — asked from the extension via chrome.runtime.sendMessage
//      (allowed by "externally_connectable" in the extension manifest).
//   3. "?pinned=1|0" — the state the extension saw when it opened this page after install.
//   4. Default — the pin guide.
(function () {
  "use strict";

  // Published Chrome Web Store id; "?id=" (sent by the extension after install) takes priority.
  // Empty until the extension is published: without "?id=" the page then doesn't ask any extension.
  var STORE_EXTENSION_ID = "dfobiglianekcobaamkfponfemgjkfgo";
  var POLL_INTERVAL_MS = 1500;

  var params = new URLSearchParams(window.location.search);
  var idParam = params.get("id") || "";
  var extensionId = /^[a-p]{32}$/.test(idParam) ? idParam : STORE_EXTENSION_ID;
  var manual = false;
  var pollTimer = 0;
  var extensionReachable = Boolean(extensionId);
  var pinnedTracked = false;
  var guideShown = false; // the initial mode is set; later switches come from the live pin state or the user
  var ANALYTICS_WAIT_MS = 10000;

  // Sends an Umami event. The Umami script is deferred, so wait for it a little; drop the event if it never loads
  // (blocked by an ad blocker or the network) — analytics must never break the page.
  function track(name, data) {
    var started = Date.now();
    (function attempt() {
      var umami = window.umami;
      if (umami && typeof umami.track === "function") {
        try {
          umami.track(name, data);
        } catch (err) {
          console.warn("Slides Timer: analytics event failed", name, err);
        }
        return;
      }
      if (Date.now() - started < ANALYTICS_WAIT_MS) window.setTimeout(attempt, 250);
    })();
  }

  function setMode(mode) {
    if (mode !== "pin" && mode !== "usage") return;
    if (document.body.dataset.mode === mode) return;
    // The extension reports it got pinned while the pin guide was open: the guide worked.
    if (mode === "usage" && document.body.dataset.mode === "pin" && guideShown && !manual && !pinnedTracked) {
      pinnedTracked = true;
      track("pinned-from-guide");
    }
    document.body.dataset.mode = mode;
    window.scrollTo(0, 0);
  }

  function modeFromHash() {
    var hash = window.location.hash.replace("#", "");
    return hash === "pin" || hash === "usage" ? hash : null;
  }

  function stopPolling() {
    window.clearInterval(pollTimer);
    pollTimer = 0;
  }

  // Ask the extension whether its icon is on the toolbar right now.
  function checkPinState() {
    if (manual || !extensionReachable) return;
    var runtime = window.chrome && window.chrome.runtime;
    // chrome.runtime is only exposed to pages listed in some extension's externally_connectable.
    if (!runtime || typeof runtime.sendMessage !== "function") {
      extensionReachable = false;
      stopPolling();
      return;
    }
    try {
      runtime.sendMessage(extensionId, { type: "getPinState" }, function (reply) {
        if (runtime.lastError) {
          // Extension not installed, disabled, or a version without the listener.
          console.info("Slides Timer: pin state unavailable:", runtime.lastError.message);
          extensionReachable = false;
          stopPolling();
          return;
        }
        if (manual || !reply || typeof reply.isOnToolbar !== "boolean") return;
        setMode(reply.isOnToolbar ? "usage" : "pin");
      });
    } catch (err) {
      console.warn("Slides Timer: failed to ask the extension for its pin state", err);
      extensionReachable = false;
      stopPolling();
    }
  }

  function startPolling() {
    if (pollTimer || manual || !extensionReachable) return;
    pollTimer = window.setInterval(function () {
      if (document.visibilityState === "visible") checkPinState();
    }, POLL_INTERVAL_MS);
  }

  function init() {
    // The extension opens this page once, right after install, with "?id=": count that visit as an install.
    if (/^[a-p]{32}$/.test(idParam)) {
      var pinned = params.get("pinned");
      track("install", { pinned: pinned === "1" || pinned === "0" ? pinned : "unknown" });
    }

    var hashMode = modeFromHash();
    if (hashMode) {
      manual = true;
      setMode(hashMode);
    } else {
      setMode(params.get("pinned") === "1" ? "usage" : "pin");
      guideShown = true;
      checkPinState();
      startPolling();
    }

    // The switch links are a manual choice: stop following the live state.
    document.addEventListener("click", function (event) {
      var link = event.target.closest("[data-switch]");
      if (!link) return;
      event.preventDefault();
      manual = true;
      stopPolling();
      history.replaceState(null, "", "#" + link.dataset.switch);
      setMode(link.dataset.switch);
    });

    window.addEventListener("hashchange", function () {
      var mode = modeFromHash();
      if (!mode) return;
      manual = true;
      stopPolling();
      setMode(mode);
    });
  }

  init();
})();
