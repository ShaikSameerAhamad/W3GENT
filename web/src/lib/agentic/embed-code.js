// The code a share's owner copies into a host page. The provider's name ends up in HTML
// attributes on someone else's page, so every attribute value is escaped.
const escapeAttr = (s) => String(s).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export const SANDBOX = "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox";

export function embedCode({ token, providerName }, origin) {
  const link = `${origin}/embed/${token}`;
  const name = escapeAttr(providerName);
  return {
    link,
    iframe: `<iframe src="${escapeAttr(link)}" title="${name} on W3GENT" referrerpolicy="origin" sandbox="${SANDBOX}" style="width:100%;height:320px;border:0"></iframe>`,
    snippet: `<div data-w3gent-embed="${escapeAttr(token)}" data-w3gent-title="${name}"></div>\n<script src="${escapeAttr(origin)}/embed.js" async></script>`,
  };
}
