// Mounts one published W3GENT live widget (two shops) with W3GENT's public snippet. ?token= tries another.
// The token names a public widget; it isn't a secret.
(function () {
  var TOKEN = "2HgDJ6DV1mwnnnz-1PLcvOo2Jfp6tYjVv5QdAEbzslo";
  var token = new URLSearchParams(location.search).get("token") || TOKEN;
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return;
  var s = document.createElement("script");
  s.src = "https://w3gent.vercel.app/embed.js";
  s.onload = function () {
    window.W3GENTEmbed.mount(document.getElementById("slot"), token);
  };
  document.head.appendChild(s);
})();
