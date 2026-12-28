const REVIEW_PROJECT_PATH = /^\/review\/(?:project|flow)\/[^/?#]+\/?$/;
const REVIEW_INVITE_PATH = /^\/review\/invite\/[^/?#]+\/?$/;

function getPathname(value: string): string | null {
  try {
    return new URL(value, "https://berryon.invalid").pathname;
  } catch {
    return null;
  }
}

export function isReviewUrl(value: string): boolean {
  const pathname = getPathname(value);
  return (
    pathname !== null && (REVIEW_PROJECT_PATH.test(pathname) || REVIEW_INVITE_PATH.test(pathname))
  );
}

export function sanitizeReviewUrl(value: string): string {
  const pathname = getPathname(value);
  if (pathname === null) return value;

  let sanitizedPathname = pathname;
  if (REVIEW_INVITE_PATH.test(pathname)) {
    sanitizedPathname = pathname.replace(/(\/review\/invite\/)[^/?#]+/, "$1[redacted]");
  } else if (!REVIEW_PROJECT_PATH.test(pathname)) {
    return value;
  }

  const pathnameIndex = value.indexOf(pathname);
  return pathnameIndex === -1
    ? sanitizedPathname
    : `${value.slice(0, pathnameIndex)}${sanitizedPathname}`;
}
