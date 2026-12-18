// Turns the WordPress plugin's content endpoint (wordpress/owen-cms, GET /wp-json/owen/v1/content) into
// the shapes in src/lib/schemas.ts, the same as src/content/local/*.json. Pure: no network, no files.

export type WpPhoto = { id: number; url: string; alt: string; width: number; height: number; modified: number };
export type WpContent = {
  cushions: {
    slug: string;
    name: string;
    order: number;
    story: string;
    price: number;
    breed: string;
    size: string;
    cutouts: WpPhoto[];
    shoot: WpPhoto[];
    sold: boolean;
  }[];
  pages: { slug: string; content: string; photos: WpPhoto[] }[];
  slides: WpPhoto[];
};

type Photo = { src: string; alt: string };
type Block = { type: 'paragraph'; html: string } | { type: 'heading'; text: string } | { type: 'list'; items: string[] };

const PAGES = ['story', 'contact', 'shop', 'terms', 'privacy'] as const;

/**
 * Inline HTML down to links (http, https, mailto), emphasis and line breaks; everything else goes, text stays.
 * The output is rebuilt from complete tags it recognises; every other angle bracket is escaped, so a broken or
 * unclosed tag ends up as visible text, never as markup.
 */
export function sanitiseInline(html: string): string {
  const cleaned = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '');
  const escapeText = (text: string) => text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const links: boolean[] = [];
  let out = '';
  let last = 0;
  for (const match of cleaned.matchAll(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^<>]*)>/g)) {
    out += escapeText(cleaned.slice(last, match.index));
    last = match.index + match[0].length;
    const [, close, name, attributes] = match as unknown as [string, string, string, string];
    const tag = name.toLowerCase();
    if (tag === 'em' || tag === 'strong') out += `<${close}${tag}>`;
    else if (tag === 'br') out += close ? '' : '<br>';
    else if (tag === 'a' && close) out += links.pop() ? '</a>' : '';
    else if (tag === 'a') {
      const href = attributes.match(/\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      const value = href ? (href[1] ?? href[2] ?? href[3] ?? '') : '';
      const safe = /^(https?:|mailto:)/i.test(decodeEntities(value).replace(/[\s\u0000-\u001f]/g, ''));
      links.push(safe);
      if (safe) out += `<a href="${value.replace(/"/g, '&quot;')}">`;
    }
  }
  out += escapeText(cleaned.slice(last));
  // Close anything left open, so text after this block isn't swallowed into a link or emphasis.
  return out + links.filter(Boolean).map(() => '</a>').join('');
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === '#') {
      const n = code[1]?.toLowerCase() === 'x' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

const plainText = (html: string) => decodeEntities(html.replace(/<[^>]*>/g, '')).trim();

/** A page's rendered content as paragraphs, headings and lists; anything else is left out. */
export function blocksFromContent(html: string): Block[] {
  const blocks: Block[] = [];
  for (const [, tag, inner] of html.matchAll(/<(p|h[2-4]|ul|ol)\b[^>]*>([\s\S]*?)<\/\1\s*>/gi)) {
    const name = tag!.toLowerCase();
    if (name === 'p') {
      const text = sanitiseInline(inner!).trim();
      if (text) blocks.push({ type: 'paragraph', html: text });
    } else if (name.startsWith('h')) {
      const text = plainText(inner!);
      if (text) blocks.push({ type: 'heading', text });
    } else {
      const items = [...inner!.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li\s*>/gi)].map(([, item]) => sanitiseInline(item!).trim());
      if (items.length) blocks.push({ type: 'list', items });
    }
  }
  return blocks;
}

/** Maps the whole response. `photoPath` says where each downloaded photo sits, relative to the content file. */
export function mapContent(content: WpContent, photoPath: (photo: WpPhoto) => string) {
  const photo = (where: string) => (p: WpPhoto): Photo => {
    if (!p.alt.trim()) {
      const file = decodeURIComponent(new URL(p.url).pathname.split('/').pop() ?? String(p.id));
      throw new Error(`Photo ${file} on ${where} has no description (alt text) in WordPress`);
    }
    return { src: photoPath(p), alt: p.alt.trim() };
  };
  const products = content.cushions.map((c) => ({
    slug: c.slug,
    name: c.name,
    story: c.story,
    price: Math.round(c.price * 100),
    breed: c.breed,
    size: c.size,
    images: c.cutouts.map(photo(`cushion "${c.name}"`)),
    shoot: c.shoot.map(photo(`cushion "${c.name}"`)),
    sold: c.sold,
    order: c.order,
  }));
  const pages = PAGES.map((id) => {
    const page = content.pages.find((p) => p.slug === id);
    if (!page) throw new Error(`No page with the address "${id}" in WordPress`);
    return { id, blocks: blocksFromContent(page.content), photos: page.photos.map(photo(`page "${id}"`)) };
  });
  return { products, pages, slides: [{ id: 'home', photos: content.slides.map(photo('the slideshow')) }] };
}

/** Every photo the content uses, once each. */
export function allPhotos(content: WpContent): WpPhoto[] {
  const all = [
    ...content.cushions.flatMap((c) => [...c.cutouts, ...c.shoot]),
    ...content.pages.flatMap((p) => p.photos),
    ...content.slides,
  ];
  return [...new Map(all.map((p) => [p.id, p])).values()];
}
