import fs from 'node:fs';
import assert from 'node:assert/strict';

const answers = new Map();
const asked = [];
globalThis.fetch = async (url) => {
  asked.push(url);
  for (const [part, body] of answers) {
    if (url.includes(part)) return { ok: true, text: async () => JSON.stringify(body) };
  }
  return { ok: false, text: async () => '' };
};
const mod = new Function('AsyncStorage', fs.readFileSync(new URL('./modules/wikipedia.js', import.meta.url), 'utf8'))(new Map());

function reset() { answers.clear(); asked.length = 0; }
const item = (claims, title) => ({ claims, sitelinks: title ? { enwiki: { title } } : {} });
const claim = (id) => ({ mainsnak: { datavalue: { value: { id } } } });

assert.equal(mod.id, 'wikipedia', 'the app knows this module by its id');
assert.deepEqual(mod.hosts, ['www.wikidata.org', 'en.wikipedia.org'], 'it talks only to Wikidata and Wikipedia');
assert.equal(typeof mod.getDescription, 'function', 'the module offers getDescription, so the app lists it as a description source');

reset();
answers.set('search=Ken%20Carson', { search: [
  { id: 'Q5', label: 'Ken Carson', description: 'American football player' },
  { id: 'Q7', label: 'Ken Carson', description: 'American rapper' },
] });
answers.set('ids=Q7', { entities: { Q7: item({}, 'Ken Carson (rapper)') } });
answers.set('summary/Ken_Carson_(rapper)', { type: 'standard', title: 'Ken Carson (rapper)', extract: 'Ken Carson is an\n American   rapper.' });
assert.deepEqual(await mod.getDescription({ kind: 'artist', artist: 'Ken Carson' }),
  { text: 'Ken Carson is an American rapper.', title: 'Ken Carson (rapper)' }, 'an artist gets the English summary of the musician with that name, spaces folded');
assert.ok(!asked.some((u) => u.includes('ids=Q5')), 'a namesake who is not a musician is never read');

reset();
answers.set('search=Ken%20Carson', { search: [{ id: 'Q7', label: 'Ken Carson', description: 'American rapper' }] });
answers.set('search=More%20Chaos', { search: [
  { id: 'Q1', label: 'More Chaos', description: '2024 studio album by Ken Carson' },
  { id: 'Q2', label: 'More Chaos', description: 'song' },
  { id: 'Q3', label: 'Chaos', description: 'album' },
] });
answers.set('ids=Q1', { entities: { Q1: item({ P31: [claim('Q482994')], P175: [claim('Q7')] }, 'More Chaos') } });
answers.set('summary/More_Chaos', { type: 'standard', title: 'More Chaos', extract: 'A rap album.' });
assert.deepEqual(await mod.getDescription({ kind: 'album', title: 'More Chaos', artist: 'Ken Carson' }),
  { text: 'A rap album.', title: 'More Chaos' }, 'an album gets its summary when the item is an album by that artist');
assert.ok(!asked.some((u) => u.includes('ids=Q2') || u.includes('ids=Q3')), 'only items labeled with the title and described as an album are read');

reset();
answers.set('search=Ken%20Carson', { search: [{ id: 'Q7', label: 'Ken Carson', description: 'American rapper' }] });
answers.set('search=More%20Chaos', { search: [{ id: 'Q1', label: 'More Chaos', description: 'album' }] });
answers.set('ids=Q1', { entities: { Q1: item({ P31: [claim('Q482994')], P175: [claim('Q99')] }, 'More Chaos') } });
answers.set('summary/More_Chaos', { type: 'standard', title: 'More Chaos', extract: 'Someone else.' });
assert.equal(await mod.getDescription({ kind: 'album', title: 'More Chaos', artist: 'Ken Carson' }), null, "another performer's album of that name gives nothing");

reset();
answers.set('search=Ken%20Carson', { search: [{ id: 'Q7', label: 'Ken Carson', description: 'rapper' }] });
answers.set('search=More%20Chaos', { search: [{ id: 'Q1', label: 'More Chaos', description: 'album' }] });
answers.set('ids=Q1', { entities: { Q1: item({ P31: [claim('Q134556')], P175: [claim('Q7')] }, 'More Chaos') } });
assert.equal(await mod.getDescription({ kind: 'album', title: 'More Chaos', artist: 'Ken Carson' }), null, 'a single (not an album item) gives nothing');

reset();
answers.set('search=Mercury', { search: [{ id: 'Q8', label: 'Mercury', description: 'band' }] });
answers.set('ids=Q8', { entities: { Q8: item({}, 'Mercury') } });
answers.set('summary/Mercury', { type: 'disambiguation', title: 'Mercury', extract: 'Mercury may refer to:' });
assert.equal(await mod.getDescription({ kind: 'artist', artist: 'Mercury' }), null, 'a disambiguation page gives nothing');

reset();
assert.equal(await mod.getDescription({ kind: 'artist', artist: 'Nobody' }), null, 'a failed or refused request gives nothing');
assert.equal(await mod.getDescription({ kind: 'artist', artist: '  ' }), null, 'a blank artist asks nothing');
assert.equal(asked.filter((u) => u.includes('search=%20')).length, 0);
assert.equal(await mod.getDescription({ kind: 'album', title: '', artist: 'Ken Carson' }), null, 'an album with no title gives nothing');

reset();
answers.set('search=Beyonce', { search: [{ id: 'Q9', label: 'Beyoncé', description: 'American singer' }] });
answers.set('ids=Q9', { entities: { Q9: item({}, 'Beyoncé') } });
answers.set('summary/Beyonc', { type: 'standard', title: 'Beyoncé', extract: 'A singer.' });
assert.deepEqual(await mod.getDescription({ kind: 'artist', artist: 'Beyonce' }), { text: 'A singer.', title: 'Beyoncé' }, 'names match without accents');

assert.equal(mod.type, 'WIKIPEDIA', 'Backroom refuses a WEB module with no web pages');
console.log('getDescription: all checks passed');
