export function formatTime(iso: string) {
  try {
    // Fixed locale (studio is client-mounted; avoid SSR/client locale drift)
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function escapeHtml(text: string) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function sitePathForFileUrl(
  href: string,
  projectId?: string,
  workspacePath?: string,
) {
  if (!projectId || !workspacePath) return href;
  if (!href.startsWith("file:")) return href;

  try {
    const decoded = decodeURIComponent(href.replace(/^file:\/\//, ""));
    const root = workspacePath.replace(/\/$/, "");
    if (!decoded.startsWith(root)) return href;
    let rel = decoded.slice(root.length).replace(/^\/+/, "");
    if (!rel || rel.endsWith("/")) rel = `${rel}index.html`.replace(/^\//, "");
    return `/api/projects/${projectId}/site/${rel
      .split("/")
      .map(encodeURIComponent)
      .join("/")}`;
  } catch {
    return href;
  }
}

function linkifyHref(
  href: string,
  projectId?: string,
  workspacePath?: string,
) {
  const rewritten = sitePathForFileUrl(href, projectId, workspacePath);
  return escapeHtml(rewritten);
}

export function renderLiteMarkdown(
  text: string,
  opts?: { projectId?: string; workspacePath?: string },
) {
  const escaped = escapeHtml(text);
  const { projectId, workspacePath } = opts ?? {};

  return escaped
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, href) => {
      const safe = linkifyHref(href, projectId, workspacePath);
      return `<a href="${safe}" target="_blank" rel="noreferrer">${label}</a>`;
    })
    .replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noreferrer">$1</a>',
    )
    .replace(/(file:\/\/[^\s<]+)/g, (href) => {
      const safe = linkifyHref(href, projectId, workspacePath);
      const label = href.replace(/^file:\/\//, "").split("/").slice(-2).join("/");
      return `<a href="${safe}" target="_blank" rel="noreferrer">${escapeHtml(label || href)}</a>`;
    })
    .replace(/\n/g, "<br />");
}
