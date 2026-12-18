import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { blocksFromContent, mapContent, sanitiseInline, type WpContent } from '../src/loaders/wp-map';

const fixture: WpContent = JSON.parse(readFileSync('tests/fixtures/wp/content.json', 'utf8'));
const path = (photo: { id: number }) => `./${photo.id}.webp`;
const mapped = () => mapContent(structuredClone(fixture), path);

describe('cushions', () => {
  test('pounds become pence', () => {
    expect(mapped().products.map((p) => [p.slug, p.price])).toEqual([
      ['swirl', 39950],
      ['bramble', 42500],
    ]);
  });
  test('photos keep the editor’s order, as local paths with their descriptions', () => {
    const bramble = mapped().products.find((p) => p.slug === 'bramble')!;
    expect(bramble.images.map((i) => i.alt)).toEqual(['Chequered cushion, front', 'Chequered cushion, back']);
    expect(bramble.images[0]!.src).toMatch(/^\.\/\d+\.webp$/);
  });
  test('fields map onto the site’s shape', () => {
    expect(mapped().products[0]).toMatchObject({ slug: 'swirl', name: 'Swirl', story: 'A spiral.', breed: 'Jacob', size: '40cm', sold: false, order: 1, shoot: [] });
  });
  test('missing alt fails the build naming the photo', () => {
    const content = structuredClone(fixture);
    content.cushions[1]!.cutouts[1]!.alt = '';
    expect(() => mapContent(content, path)).toThrow(/01-2\.webp on cushion "Bramble" has no description/);
  });
});

describe('pages', () => {
  test('headings and lists become blocks', () => {
    expect(mapped().pages.find((p) => p.id === 'terms')!.blocks).toEqual([
      { type: 'heading', text: 'Returns' },
      { type: 'paragraph', html: 'Fourteen days.' },
      { type: 'list', items: ['One', 'Two'] },
    ]);
  });
  test('links survive', () => {
    expect(mapped().pages.find((p) => p.id === 'story')!.blocks[1]).toEqual({
      type: 'paragraph',
      html: 'Two <a href="https://example.com">link</a>.',
    });
  });
  test('story keeps its four photos and contact its one', () => {
    const pages = mapped().pages;
    expect(pages.find((p) => p.id === 'story')!.photos).toHaveLength(4);
    expect(pages.find((p) => p.id === 'contact')!.photos).toHaveLength(1);
  });
  test('a missing page fails the build by name', () => {
    const content = structuredClone(fixture);
    content.pages = content.pages.filter((p) => p.slug !== 'shop');
    expect(() => mapContent(content, path)).toThrow(/page with the address "shop"/);
  });
});

test('the slideshow keeps its order', () => {
  expect(mapped().slides).toEqual([{ id: 'home', photos: [expect.objectContaining({ alt: 'Shoot photo doorway' }), expect.objectContaining({ alt: 'Shoot photo 6842' })] }]);
});

describe('sanitising text', () => {
  test('scripts and styles in text are dropped', () => {
    expect(sanitiseInline('Hi<script>alert(1)</script><style>p{}</style> there')).toBe('Hi there');
  });
  test('only links, emphasis and line breaks are kept', () => {
    expect(sanitiseInline('<span class="x"><strong>Bold</strong> <em>it</em><br/><img src=x onerror=y></span>')).toBe(
      '<strong>Bold</strong> <em>it</em><br>',
    );
  });
  test('links keep only a safe address', () => {
    expect(sanitiseInline('<a href="javascript:alert(1)" onclick="x">no</a> <a href="mailto:hi@example.com" target="_blank">mail</a>')).toBe(
      'no <a href="mailto:hi@example.com">mail</a>',
    );
  });
  test('entities stay as they are and quotes in addresses are escaped', () => {
    expect(sanitiseInline('Fish &amp; chips <a href="https://e.com/?a=1&amp;b=&quot;2&quot;">x</a>')).toBe(
      'Fish &amp; chips <a href="https://e.com/?a=1&amp;b=&quot;2&quot;">x</a>',
    );
  });
  test('an unclosed tag cannot slip through', () => {
    const out = sanitiseInline('hi <img src=x onerror=alert(1)//');
    expect(out).not.toMatch(/<img/i);
    expect(out).toBe('hi &lt;img src=x onerror=alert(1)//');
  });
  test('stray angle brackets are escaped', () => {
    expect(sanitiseInline('a < b > c <<em>d</em>')).toBe('a &lt; b &gt; c &lt;<em>d</em>');
  });
  test('a broken script tag cannot slip through', () => {
    expect(sanitiseInline('<scr<script>ipt>alert(1)</script>')).not.toMatch(/<script|<scr/i);
  });
  test('unknown block types are ignored', () => {
    expect(blocksFromContent('<p>a</p><table><tr><td>x</td></tr></table><h3>b</h3>')).toEqual([
      { type: 'paragraph', html: 'a' },
      { type: 'heading', text: 'b' },
    ]);
  });
});
