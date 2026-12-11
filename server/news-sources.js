// "From beyond the block": where the newsstand's outside headlines come from. Edit freely.
// All free and keyless; the Worker fetches them server-side (server/news.js), keeps the result
// for NEWS.outsideEvery, and shows only headline + source + time + link, never article text.
//
//   name   shown on the paper as the source
//   url    the feed
//   kind   'rss' (RSS or Atom XML) · 'hn' (Hacker News front page, through its public Algolia API)
//          · 'bsky' (a public Bluesky feed, read without logging in)
//   take   how many headlines from this source (default 3)
//   on     false to keep a source listed but unused
//
// X/Twitter isn't here: its API isn't free. Bluesky works without a key, but its posts are anyone's
// words rather than edited headlines, so it's off until someone picks a feed they trust.

export const SOURCES = [
  { name: 'BBC News', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', kind: 'rss', take: 3, on: false }, // off for now: too heavy for the plaza (Jose, 2026-12-11)
  { name: 'NPR', url: 'https://feeds.npr.org/1001/rss.xml', kind: 'rss', take: 3, on: false }, // off for now, as above
  { name: 'BBC Tech', url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', kind: 'rss', take: 3 },
  { name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml', kind: 'rss', take: 3 },
  { name: 'Hacker News', url: 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=10', kind: 'hn', take: 4 },
  { name: 'Bluesky', url: 'https://public.api.bsky.app/xrpc/app.bsky.feed.getFeed?feed=at://did:plc:z72i7hdynmk6r22z27h6tvur/app.bsky.feed.generator/whats-hot&limit=10', kind: 'bsky', take: 2, on: false },
];
