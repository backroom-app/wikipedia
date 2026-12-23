# Wikipedia module

`getDescription({ kind: "artist", artist })` or `({ kind: "album", title, artist })` gives `{ text, title }` (the English Wikipedia summary of the matching Wikidata musician, or of an album item of that title performed by them) or null. Backroom shows it as the "From Wikipedia" block with a credit link, below Apple's own description. It talks only to www.wikidata.org and en.wikipedia.org. Add it by link in Settings > Modules.

`node test-offline.mjs` checks it with sample replies.
