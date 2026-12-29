import {HttpError} from './http.js';

/** Photos one address may take in ten minutes: an album of 200 and its retries fit. */
const PHOTOS = 300;
const TEN_MINUTES = 10 * 60 * 1000;
let since = 0;
const taken = new Map<string, number>();

/**
 * The photos pass through this server and count in Vercel's monthly allowance, which all the sites share: only Blotted's
 * own page gets them, and only so many at a time. Counted in this server's memory: a brake, not a wall.
 */
export function checkVisitor(request: Request, now = Date.now()) {
  const site = request.headers.get('sec-fetch-site');
  if (site && 'same-origin' !== site) throw new HttpError(403, "Only Blotted's page gets photos here");
  if (now - since > TEN_MINUTES) {
    since = now;
    taken.clear();
  }
  const address = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const count = (taken.get(address) ?? 0) + 1;
  taken.set(address, count);
  if (count > PHOTOS) throw new HttpError(429, 'Too many photos at once, try again in ten minutes');
}
