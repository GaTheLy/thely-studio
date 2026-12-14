// Links typed or pasted by the creator: what counts as one, and how to show it short.

/** The link in `text` as a full address, or undefined if it isn't one. "wirecutter.com/x" becomes "https://wirecutter.com/x". */
export function toLink(text: string): string | undefined {
  const t = text.trim();
  if (!t || /\s/.test(t)) return undefined;
  const full = /^https?:\/\//i.test(t) ? t : /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) ? `https://${t}` : undefined;
  if (!full) return undefined;
  try {
    const u = new URL(full);
    return u.hostname.includes('.') ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

/** A short label for a link: the site without "www.", plus the path when there is one ("reddit.com/r/battlestations"). */
export function linkLabel(url: string): string {
  try {
    const u = new URL(url);
    const path = u.pathname.replace(/\/$/, '');
    return `${u.hostname.replace(/^www\./, '')}${path}`;
  } catch {
    return url;
  }
}
