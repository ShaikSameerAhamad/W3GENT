// Mounts the W3GENT share given in ?token= with W3GENT's public embed snippet, and lists the
// status words the embed reports (never references, inputs or results).
(function () {
  var token = new URLSearchParams(location.search).get("token") || "";
  var slot = document.getElementById("slot");
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    document.getElementById("hint").hidden = false;
    return;
  }
  slot.addEventListener("w3gent:status", function (e) {
    var li = document.createElement("li");
    li.textContent = e.detail.status;
    document.getElementById("statuses").appendChild(li);
  });
  var s = document.createElement("script");
  s.src = "https://w3gent.vercel.app/embed.js";
  s.onload = function () {
    window.W3GENTEmbed.mount(slot, token);
  };
  document.head.appendChild(s);
})();
