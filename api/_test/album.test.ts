import {beforeEach, expect, it, vi} from 'vitest';
import {GET} from '../album.js';

const PHOTO = 'https://lh3.googleusercontent.com/pw/AP1Gcz-photo_1';
const asked: string[] = [];

beforeEach(() => {
  asked.length = 0;
  vi.stubGlobal('fetch', async (input: string) => {
    asked.push(input);
    return new Response('photo', {headers: {'content-type': 'image/jpeg'}});
  });
});

const ask = (photo: string, headers: Record<string, string> = {}) =>
  GET(new Request(`https://blotted.test/api/album?photo=${encodeURIComponent(photo)}&w=800&h=600`, {headers}));

it('gives a photo of an album, at the size asked for', async () => {
  expect((await ask(PHOTO, {'sec-fetch-site': 'same-origin'})).status).toBe(200);
  expect(asked).toEqual([`${PHOTO}=w800-h600`]);
});

it('gives nothing but photos, and none to another site', async () => {
  for (const photo of [`${PHOTO}=dv?`, `${PHOTO}?x`, `${PHOTO}#x`, 'https://evil.example/pw/x'])
    expect((await ask(photo)).status).toBe(400);
  expect((await ask(PHOTO, {'sec-fetch-site': 'cross-site'})).status).toBe(403);
  expect(asked).toEqual([]);
});

it('slows down an address that takes too many', async () => {
  const take = (address: string) => ask(PHOTO, {'x-forwarded-for': address});
  for (let count = 0; count < 300; count += 1) expect((await take('203.0.113.1')).status).toBe(200);
  expect((await take('203.0.113.1')).status).toBe(429);
  expect((await take('203.0.113.2')).status).toBe(200);
});
