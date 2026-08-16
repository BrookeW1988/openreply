export interface MessageTrackedLink {
  slug: string;
  destinationUrl: string;
}

const URL_PATTERN = /https?:\/\/[^\s<>"')\]]+/i;

function trimTrailingPunctuation(url: string) {
  return url.replace(/[.,!?;:]+$/, "");
}

export function extractFirstUrl(message: string): string | null {
  const match = message.match(URL_PATTERN);
  if (!match) return null;

  try {
    const url = trimTrailingPunctuation(match[0]);
    return new URL(url).toString();
  } catch {
    return null;
  }
}

export function replaceUrlWithTrackedPlaceholder(
  message: string,
  destinationUrl: string | null | undefined
) {
  if (!destinationUrl) return message;
  if (message.includes(destinationUrl)) {
    return message.replace(destinationUrl, "{link}");
  }

  const withoutTrailingSlash = destinationUrl.replace(/\/$/, "");
  return message.replace(withoutTrailingSlash, "{link}");
}

/**
 * Personalize {username} and strip the {link} token — used when the link is
 * delivered as a separate button rather than inline in the message text.
 */
export function renderMessageWithoutLink({
  message,
  commenterName,
}: {
  message: string;
  commenterName?: string | null;
}) {
  return message
    .replace(/\{username\}/gi, commenterName ?? "there")
    .replace(/\s*\{link\}\s*/gi, " ")
    .trim();
}

export function buildTrackedUrl(slug: string, baseUrl?: string) {
  const resolvedBaseUrl =
    baseUrl ??
    (typeof window !== "undefined"
      ? window.location.origin
      : process.env.NEXTAUTH_URL ?? "http://localhost:3000");

  return `${resolvedBaseUrl.replace(/\/$/, "")}/r/${slug}`;
}

function stripUrlOccurrences(message: string, url: string) {
  if (!url) return message;
  // Longest form first, so stripping the bare URL never leaves a stray slash
  // behind when the copy wrote it with a trailing one.
  const withoutTrailingSlash = url.replace(/\/$/, "");
  return message
    .replaceAll(`${withoutTrailingSlash}/`, "")
    .replaceAll(withoutTrailingSlash, "");
}

function tidyWhitespace(message: string) {
  return message
    .replace(/[^\S\n]{2,}/g, " ")
    .replace(/[^\S\n]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Render a public comment reply.
 *
 * The public reply is the one message the whole comments section can see, so it
 * must NEVER carry the link. Posting it there hands the reveal to every reader
 * and bypasses the DM — and with it the follow gate, which is the entire point
 * of gating. So {username} is personalized, {link} is dropped rather than
 * expanded, and any campaign URL pasted into the copy (tracked or raw
 * destination) is removed as well.
 *
 * Returns an empty string when nothing but the link was there — callers must
 * treat that as "no reply to post" rather than sending a blank comment.
 */
export function renderPublicReply({
  message,
  commenterName,
  trackedLinks,
  baseUrl,
}: {
  message: string;
  commenterName?: string | null;
  trackedLinks?: MessageTrackedLink[];
  baseUrl?: string;
}) {
  let rendered = message.replace(/\{username\}/gi, commenterName ?? "there");

  for (const link of trackedLinks ?? []) {
    if (link.slug) {
      rendered = stripUrlOccurrences(rendered, buildTrackedUrl(link.slug, baseUrl));
    }
    rendered = stripUrlOccurrences(rendered, link.destinationUrl);
  }

  return tidyWhitespace(rendered.replace(/\{link\}/gi, ""));
}

export function renderMessageWithTracking({
  message,
  commenterName,
  trackedLinks,
  baseUrl,
}: {
  message: string;
  commenterName?: string | null;
  trackedLinks?: MessageTrackedLink[];
  baseUrl?: string;
}) {
  let rendered = message.replace(/\{username\}/gi, commenterName ?? "there");
  const primaryLink = trackedLinks?.[0];

  if (!primaryLink) return rendered;

  const trackedUrl = buildTrackedUrl(primaryLink.slug, baseUrl);

  if (/\{link\}/i.test(rendered)) {
    return rendered.replace(/\{link\}/gi, trackedUrl);
  }

  if (rendered.includes(primaryLink.destinationUrl)) {
    rendered = rendered.replaceAll(primaryLink.destinationUrl, trackedUrl);
  } else {
    const withoutTrailingSlash = primaryLink.destinationUrl.replace(/\/$/, "");
    rendered = rendered.replaceAll(withoutTrailingSlash, trackedUrl);
  }

  return rendered;
}
