// Fixture host page (browser tests only): mounts the W3GENT share given in ?token= with the
// community snippet served by the local W3GENT, and lists the status words it receives.
const token = new URLSearchParams(location.search).get("token") || "";
const slot = document.getElementById("slot");
slot.addEventListener("w3gent:status", (e) => {
  const li = document.createElement("li");
  li.textContent = e.detail.status;
  document.getElementById("statuses").append(li);
});
const s = document.createElement("script");
s.src = "http://localhost:3100/embed.js";
s.onload = () => window.W3GENTEmbed.mount(slot, token);
document.head.append(s);
