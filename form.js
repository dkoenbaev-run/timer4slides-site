// Timer for Google Slides: the uninstall and feedback pages send one short answer to a Google Form.
//
// The answer is posted straight to the form's formResponse endpoint (no iframe), so the pages stay light.
// Responses land in the form's Google Sheet; "Meta" carries the page, the extension version and Chrome's language.
(function () {
  "use strict";

  // Google Form: https://docs.google.com/forms/d/e/<id>/formResponse and the entry.<n> ids of its three questions
  // (reason, comment, meta), taken from FB_PUBLIC_LOAD_DATA_ of the public form page. One form serves both pages.
  // Empty = not configured yet: the Send button reports an error and tools/package.py --release refuses to build.
  var FORM_ACTION = "https://docs.google.com/forms/d/e/1FAIpQLSeJr49PkRfJQpUhT1MliE7yK0II-XFC3qIDtz2yFUnw3GNuLw/formResponse";
  var FIELDS = { reason: "entry.1220915241", comment: "entry.629902154", meta: "entry.410207256" };
  // Chrome Web Store id; empty until the extension is published (store links stay hidden).
  var STORE_EXTENSION_ID = "dfobiglianekcobaamkfponfemgjkfgo";

  var params = new URLSearchParams(window.location.search);
  var version = (params.get("v") || "").slice(0, 20);
  var lang = (params.get("lang") || navigator.language || "en").slice(0, 20);
  var pageName = document.body.dataset.page || "?";

  var form = document.getElementById("bye-form");
  var send = document.getElementById("send");
  var error = document.getElementById("form-error");
  var thanks = document.getElementById("thanks");
  var comment = document.getElementById("comment");

  function chosenReason() {
    var checked = form.querySelector("input[name=reason]:checked");
    return checked ? checked.value : "";
  }

  // A reason or a comment is enough; both are optional on their own.
  function updateButton() {
    send.disabled = !chosenReason() && !comment.value.trim();
  }

  function payload() {
    var body = new URLSearchParams();
    body.set(FIELDS.reason, chosenReason());
    body.set(FIELDS.comment, comment.value.trim());
    body.set(FIELDS.meta, "page=" + pageName + "; v=" + (version || "?") + "; lang=" + lang);
    return body;
  }

  function submit(event) {
    event.preventDefault();
    if (send.disabled) return;
    error.hidden = true;
    if (!FORM_ACTION || !FIELDS.reason || !FIELDS.comment || !FIELDS.meta) {
      console.error("[slides-timer] form is not configured (FORM_ACTION or FIELDS is empty)");
      error.hidden = false;
      return;
    }
    send.disabled = true;
    // Google Forms sends no CORS headers: the response is opaque, only network errors are visible.
    fetch(FORM_ACTION, { method: "POST", mode: "no-cors", body: payload() })
      .then(function () {
        form.hidden = true;
        thanks.hidden = false;
        thanks.focus();
      })
      .catch(function (err) {
        console.error("[slides-timer] form failed", err);
        error.hidden = false;
        send.disabled = false;
      });
  }

  // Store links: "Install again" on the uninstall page, "Leave a review" on the feedback page.
  if (/^[a-p]{32}$/.test(STORE_EXTENSION_ID)) {
    var base = "https://chromewebstore.google.com/detail/" + STORE_EXTENSION_ID;
    document.querySelectorAll("[data-store]").forEach(function (link) {
      link.href = link.dataset.store === "reviews" ? base + "/reviews" : base;
      link.closest("[hidden]") && (link.closest("[hidden]").hidden = false);
    });
  }
  form.addEventListener("change", updateButton);
  form.addEventListener("input", updateButton);
  form.addEventListener("submit", submit);
})();
