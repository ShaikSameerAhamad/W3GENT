/*! W3GENT embed snippet (Apache-2.0). https://w3gent.vercel.app/embed.js
 *
 * <div data-w3gent-embed="SHARE_TOKEN"></div>
 * <script src="https://w3gent.vercel.app/embed.js" async></script>
 *
 * Or: W3GENTEmbed.mount(element, "SHARE_TOKEN")
 *
 * It frames the share in an isolated iframe and speaks the w3gent.embed/v1 envelope with it: a
 * hello with a fresh nonce (so the embed knows which page it is on), then height and status
 * words only. Status events arrive on the element as "w3gent:status" ({ detail: { status } }).
 * Nothing personal ever crosses: no references, inputs or results.
 */
(function () {
  "use strict";
  var PROTOCOL = "w3gent.embed/v1";
  var TOKEN = /^[A-Za-z0-9_-]{43}$/;
  var SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox";
  var script = document.currentScript;
  var DEFAULT_ORIGIN = "https://w3gent.vercel.app";
  try {
    if (script && script.src) DEFAULT_ORIGIN = new URL(script.src).origin;
  } catch (e) {}

  function nonce() {
    var bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    var s = "";
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function mount(el, token, opts) {
    if (!el || !TOKEN.test(String(token))) return null;
    var origin = (opts && opts.origin) || DEFAULT_ORIGIN;
    var n = nonce();
    var frame = document.createElement("iframe");
    frame.src = origin + "/embed/" + token;
    frame.setAttribute("sandbox", SANDBOX);
    frame.setAttribute("referrerpolicy", "origin");
    frame.setAttribute("loading", "lazy");
    frame.title = (el.getAttribute("data-w3gent-title") || "Capability") + " on W3GENT";
    frame.style.width = "100%";
    frame.style.border = "0";
    frame.style.height = "260px";
    window.addEventListener("message", function (e) {
      if (e.source !== frame.contentWindow || e.origin !== origin || !e.data || e.data.protocol !== PROTOCOL) return;
      if (e.data.type === "ready") {
        frame.contentWindow.postMessage({ protocol: PROTOCOL, type: "hello", nonce: n }, origin);
        return;
      }
      if (e.data.nonce !== n) return;
      if (e.data.type === "resize" && typeof e.data.height === "number") frame.style.height = Math.max(80, Math.min(2000, e.data.height)) + "px";
      if (e.data.type === "status" && typeof e.data.status === "string") el.dispatchEvent(new CustomEvent("w3gent:status", { detail: { status: e.data.status } }));
    });
    el.appendChild(frame);
    return frame;
  }

  window.W3GENTEmbed = { mount: mount, PROTOCOL: PROTOCOL };
  var found = document.querySelectorAll("[data-w3gent-embed]");
  for (var i = 0; i < found.length; i++) mount(found[i], found[i].getAttribute("data-w3gent-embed"));
})();
