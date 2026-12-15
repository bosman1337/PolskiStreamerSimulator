import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import html from '../index.html?raw';
import robots from '../public/robots.txt?raw';
import sitemap from '../public/sitemap.xml?raw';

// The public page of the game: what a search engine and a social network read from it.
const ORIGIN = 'https://polskistreamersimulator.pl';

/** The `content` of the first <meta> with this name or property, or the href of the canonical link. */
function tag(attribute: 'name' | 'property', key: string): string | undefined {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (
    doc.querySelector(`meta[${attribute}="${key}"]`)?.getAttribute('content') ??
    undefined
  );
}

const doc = new DOMParser().parseFromString(html, 'text/html');

describe('the tags of the public page', () => {
  it('has a title and a description that fits a search result', () => {
    expect(doc.title).toBe('Polski Streamer Simulator');
    const description = tag('name', 'description') ?? '';
    expect(description.length).toBeGreaterThan(50);
    expect(description.length).toBeLessThanOrEqual(160);
  });

  it('has a canonical address on the production domain, with no query or secret', () => {
    expect(
      doc.querySelector('link[rel="canonical"]')?.getAttribute('href'),
    ).toBe(`${ORIGIN}/`);
  });

  it('has the Open Graph tags', () => {
    expect(tag('property', 'og:type')).toBe('website');
    expect(tag('property', 'og:title')).toBe(doc.title);
    expect(tag('property', 'og:description')).toBe(tag('name', 'description'));
    expect(tag('property', 'og:url')).toBe(`${ORIGIN}/`);
    expect(tag('property', 'og:image')).toBe(`${ORIGIN}/og-image.png`);
    expect(tag('property', 'og:image:alt')).toBeTruthy();
  });

  it('has the Twitter card, large image, saying the same as Open Graph', () => {
    expect(tag('name', 'twitter:card')).toBe('summary_large_image');
    expect(tag('name', 'twitter:title')).toBe(tag('property', 'og:title'));
    expect(tag('name', 'twitter:description')).toBe(
      tag('property', 'og:description'),
    );
    expect(tag('name', 'twitter:image')).toBe(tag('property', 'og:image'));
  });

  it('names a preview image that exists and has the size it says', () => {
    const png = readFileSync(
      join(import.meta.dirname, '..', 'public', 'og-image.png'),
    );
    // A PNG starts with its signature, then the IHDR chunk with the width and the height.
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect(png.readUInt32BE(16)).toBe(
      Number(tag('property', 'og:image:width')),
    );
    expect(png.readUInt32BE(20)).toBe(
      Number(tag('property', 'og:image:height')),
    );
    expect(png.length).toBeLessThan(300_000);
  });

  it('keeps every address of the tags on one origin, and none of a development host', () => {
    const addresses = [
      doc.querySelector('link[rel="canonical"]')?.getAttribute('href'),
      ...Array.from(
        doc.querySelectorAll(
          'meta[property="og:url"], meta[property="og:image"], meta[name="twitter:image"]',
        ),
      ).map((meta) => meta.getAttribute('content')),
    ];
    for (const address of addresses) {
      expect(new URL(address ?? '').origin).toBe(ORIGIN);
    }
    expect(html).not.toMatch(/localhost|\.dev\.|admin\./);
  });
});

describe('robots.txt and sitemap.xml', () => {
  it('lets crawlers in, keeps them off the API and points to the sitemap', () => {
    expect(robots).toMatch(/^User-agent: \*$/m);
    expect(robots).toMatch(/^Allow: \/$/m);
    expect(robots).toMatch(/^Disallow: \/api\/$/m);
    expect(robots).toMatch(
      new RegExp(`^Sitemap: ${ORIGIN}/sitemap\\.xml$`, 'm'),
    );
  });

  it('lists the one public page, the canonical one', () => {
    const urls = new DOMParser()
      .parseFromString(sitemap, 'application/xml')
      .querySelectorAll('urlset > url > loc');
    expect(Array.from(urls, (loc) => loc.textContent)).toEqual([`${ORIGIN}/`]);
    expect(sitemap).toContain('http://www.sitemaps.org/schemas/sitemap/0.9');
  });
});
