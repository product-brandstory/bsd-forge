/**
 * Normalize checkout redirect URLs for the browser.
 * Strips Docker bind hosts (0.0.0.0) so customers stay on the public site.
 */
export function checkoutRedirectUrl(url: string, planId: string): string {
  const trimmed = (url || "").trim();
  if (!trimmed) {
    return `/billing/pay?plan=${encodeURIComponent(planId)}`;
  }
  if (trimmed.startsWith("/")) return trimmed;
  if (/^https:\/\/checkout\.stripe\.com\b/i.test(trimmed)) return trimmed;

  try {
    const u = new URL(trimmed);
    if (/^(0\.0\.0\.0|127\.0\.0\.1|localhost)$/i.test(u.hostname)) {
      return `${u.pathname}${u.search}${u.hash}` || `/billing/pay?plan=${encodeURIComponent(planId)}`;
    }
    return trimmed;
  } catch {
    return `/billing/pay?plan=${encodeURIComponent(planId)}`;
  }
}
