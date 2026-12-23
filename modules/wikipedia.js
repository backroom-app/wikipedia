/* @8spine-meta
 * type: WIKIPEDIA
 * category: modules
 */


const WIKIDATA = 'https://www.wikidata.org/w/api.php';
const SUMMARY = 'https://en.wikipedia.org/api/rest_v1/page/summary/';
const HEADERS = { 'User-Agent': 'Backroom/1.0 (iOS)', 'Accept': 'application/json' };
const TIMEOUT_MS = 20000;
const ALBUM = 'Q482994';

function query(params) {
    return Object.keys(params).sort().map(function (k) {
        return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]);
    }).join('&');
}

async function json(url) {
    let timer;
    const timeout = new Promise(function (resolve) { timer = setTimeout(function () { resolve(null); }, TIMEOUT_MS); });
    try {
        const res = await Promise.race([fetch(url, { headers: HEADERS }).catch(function () { return null; }), timeout]);
        if (!res || !res.ok) return null;
        return JSON.parse(await res.text());
    } catch (e) { return null; } finally { clearTimeout(timer); }
}

function folded(name) {
    return String(name || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

function search(term) {
    return json(WIKIDATA + '?' + query({ action: 'wbsearchentities', search: term, language: 'en', uselang: 'en', type: 'item', limit: '10', format: 'json' }));
}

function entity(id) {
    return json(WIKIDATA + '?' + query({ action: 'wbgetentities', ids: id, props: 'claims|sitelinks', sitefilter: 'enwiki', format: 'json' }));
}

function words(text) { return String(text || '').toLowerCase().split(/[^\p{L}]+/u); }

const MUSICIAN_WORDS = ['singer', 'rapper', 'musician', 'band', 'group', 'songwriter', 'producer', 'dj',
    'duo', 'composer', 'vocalist', 'guitarist', 'pianist', 'drummer', 'music'];

function isMusician(description) {
    if (typeof description !== 'string') return false;
    const all = words(description);
    return MUSICIAN_WORDS.some(function (w) { return all.indexOf(w) !== -1; });
}

function artistCandidates(found, name) {
    const wanted = folded(name);
    const hits = (found && found.search) || [];
    const exact = hits.filter(function (h) {
        return /^Q/.test(h.id || '') && typeof h.label === 'string' && folded(h.label) === wanted && isMusician(h.description);
    });
    return exact.slice(0, 3).map(function (h) { return h.id; });
}

function albumCandidates(found, title) {
    const wanted = folded(title);
    return ((found && found.search) || []).filter(function (h) {
        return /^Q/.test(h.id || '') && typeof h.label === 'string' && folded(h.label) === wanted
            && typeof h.description === 'string' && words(h.description).indexOf('album') !== -1;
    }).slice(0, 3).map(function (h) { return h.id; });
}

function item(data, id) { return data && data.entities && data.entities[id]; }

function values(claims, property) {
    return ((claims && claims[property]) || []).map(function (c) {
        const v = c && c.mainsnak && c.mainsnak.datavalue && c.mainsnak.datavalue.value;
        return v && v.id;
    }).filter(Boolean);
}

function englishTitle(data, id) {
    const links = item(data, id) && item(data, id).sitelinks;
    const title = links && links.enwiki && links.enwiki.title;
    return title ? title : null;
}

function isAlbum(data, id, performers) {
    const claims = item(data, id) && item(data, id).claims;
    if (values(claims, 'P31').indexOf(ALBUM) === -1) return false;
    const made = values(claims, 'P175');
    return performers.some(function (p) { return made.indexOf(p) !== -1; });
}

async function summary(title) {
    const page = encodeURIComponent(title.replace(/ /g, '_'));
    const found = await json(SUMMARY + page);
    if (!found || found.type === 'disambiguation' || typeof found.extract !== 'string' || typeof found.title !== 'string') return null;
    const text = found.extract.split(/\s+/).filter(Boolean).join(' ');
    return text ? { text: text, title: found.title } : null;
}

async function artistText(name) {
    for (const id of artistCandidates(await search(name), name)) {
        const title = englishTitle(await entity(id), id);
        if (title) return summary(title);
    }
    return null;
}

async function albumText(title, artist) {
    const performers = artistCandidates(await search(artist), artist);
    if (!performers.length) return null;
    for (const id of albumCandidates(await search(title), title)) {
        const data = await entity(id);
        const page = englishTitle(data, id);
        if (page && isAlbum(data, id, performers)) return summary(page);
    }
    return null;
}

async function getDescription(input) {
    try {
        const artist = String((input && input.artist) || '').trim();
        if (!artist) return null;
        if (input.kind === 'album') {
            const title = String(input.title || '').trim();
            return title ? await albumText(title, artist) : null;
        }
        return await artistText(artist);
    } catch (e) { return null; }
}

return {
    id: 'wikipedia',
    name: 'Wikipedia',
    version: '1.0.0',
    type: 'WIKIPEDIA',
    hosts: ['www.wikidata.org', 'en.wikipedia.org'],
    description: 'Wikipedia summaries for artists and albums, credited by the app.',
    getDescription: getDescription,
};
