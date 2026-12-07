import { createHash } from 'node:crypto';

const schema = 'https://schema.org/';
const dct = 'http://purl.org/dc/terms/';
const prov = 'http://www.w3.org/ns/prov#';
const rdfType = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#type';
const base = 'urn:zotero-dkg:';
const hash = (text) => createHash('sha256').update(text).digest('hex');
const order = (a, b) => a < b ? -1 : a > b ? 1 : 0;
function text(value, limit = 4096) {
  return typeof value === 'string'
    ? Array.from(value.toWellFormed().normalize('NFC').trim()).slice(0, limit).join('')
    : '';
}
function doi(value) {
  const input = text(value, 512).replace(/^(https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '');
  return /^10\.\d{4,9}\/[^\s]+$/u.test(input) ? input.toLowerCase() : '';
}
function httpUrl(value) {
  if (!value) return '';
  let url;
  try { url = new URL(text(value, 2048)); } catch { return ''; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return '';
  // Sources may contain access tokens in URLs. Only opt-in can keep a
  // bibliographic URL, and query strings / fragments are never imported.
  url.search = '';
  url.hash = '';
  return url.href;
}
function issued(value) {
  const p = value?.['date-parts']?.[0];
  if (!Array.isArray(p) || !Number.isInteger(p[0]) || p[0] < 1 || p[0] > 9999) return '';
  let out = String(p[0]).padStart(4, '0');
  if (!Number.isInteger(p[1]) || p[1] < 1 || p[1] > 12) return out;
  out += '-' + String(p[1]).padStart(2, '0');
  if (!Number.isInteger(p[2]) || p[2] < 1 || p[2] > 31) return out;
  const full = out + '-' + String(p[2]).padStart(2, '0');
  const date = new Date(full + 'T00:00:00Z');
  return !Number.isNaN(+date) && date.toISOString().slice(0, 10) === full ? full : out;
}
function authors(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 150).map(person => text(person?.literal, 300) ||
    [text(person?.given, 150), text(person?.['non-dropping-particle'], 80),
      text(person?.family, 150), text(person?.suffix, 80)].filter(Boolean).join(' ')).filter(Boolean);
}

export function collection(input, options = {}) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 1000)
    throw new Error('Expected a Zotero CSL JSON array of 1–1000 records.');
  const label = text(options.label, 120);
  if (!label) throw new Error('Provide a collection label with --label.');
  const seen = new Map();
  let collapsed = 0;
  for (const [index, item] of input.entries()) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Invalid item ' + (index + 1));
    const title = text(item.title);
    if (!title) throw new Error('Missing title in item ' + (index + 1));
    const record = {
      title,
      doi: doi(item.DOI),
      type: text(item.type, 128),
      authors: authors(item.author),
      issued: issued(item.issued),
      venue: text(item['container-title'], 512),
      url: options.includeUrls ? httpUrl(item.URL) : '',
    };
    // An exported CSL id can be reassigned by Zotero. Do not use it as
    // cross-export identity. DOI-less fingerprints intentionally use selected
    // bibliographic facts, so corrections produce a new snapshot.
    const key = record.doi ? 'doi:' + record.doi : 'bibliographic:' +
      hash(JSON.stringify([record.title, record.authors, record.issued, record.type, record.venue]));
    if (seen.has(key)) {
      if (JSON.stringify(seen.get(key)) !== JSON.stringify(record))
        throw new Error('Conflicting metadata for the same work at item ' + (index + 1) + '; resolve it in Zotero and re-export.');
      collapsed++;
    } else seen.set(key, record);
  }
  const records = [...seen].sort(([a], [b]) => order(a, b)).map(([id, record]) => ({ id: base + 'work:' + hash(id), ...record }));
  const digest = hash(JSON.stringify({ label, records }));
  const snapshot = base + 'collection:' + digest;
  return { label, digest, snapshot, records, collapsed };
}

function lit(value) {
  return '"' + String(value).replace(/[\x00-\x1f\x7f"\\]/g, c => {
    const special = { '"': '\\"', '\\': '\\\\', '\n': '\\n', '\r': '\\r', '\t': '\\t' };
    return special[c] ?? '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0');
  }) + '"';
}
export function quads(data) {
  const q = [];
  const iri = (subject, predicate, object) => q.push({ subject, predicate, object, graph: '' });
  const literal = (s, p, v) => { if (v) iri(s, p, lit(v)); };
  iri(data.snapshot, rdfType, schema + 'Collection');
  literal(data.snapshot, dct + 'title', data.label);
  literal(data.snapshot, dct + 'identifier', 'sha256:' + data.digest);
  literal(data.snapshot, dct + 'format', 'application/vnd.citationstyles.csl+json');
  for (const record of data.records) {
    const s = data.snapshot + ':item:' + record.id.split(':').at(-1);
    iri(data.snapshot, dct + 'hasPart', s);
    iri(s, rdfType, schema + 'CreativeWork');
    iri(s, prov + 'specializationOf', record.id);
    literal(s, dct + 'title', record.title);
    literal(s, dct + 'type', record.type);
    literal(s, dct + 'issued', record.issued);
    literal(s, schema + 'isPartOf', record.venue);
    literal(s, dct + 'identifier', record.doi ? 'doi:' + record.doi : '');
    if (record.url) iri(s, schema + 'url', record.url);
    record.authors.forEach((name, index) => {
      const author = s + ':author:' + (index + 1);
      iri(s, schema + 'author', author);
      iri(author, rdfType, schema + 'Person');
      literal(author, schema + 'name', name);
      iri(author, schema + 'position', '"' + (index + 1) + '"^^<http://www.w3.org/2001/XMLSchema#integer>');
    });
  }
  return q;
}

export function difference(before, after) {
  const previous = new Map(before.records.map(r => [r.id, r]));
  const next = new Map(after.records.map(r => [r.id, r]));
  const added = [], removed = [], changed = [];
  for (const record of after.records) {
    const old = previous.get(record.id);
    if (!old) added.push(record);
    else if (JSON.stringify(old) !== JSON.stringify(record)) {
      const fields = Object.keys(record).filter(k => JSON.stringify(old[k]) !== JSON.stringify(record[k]));
      changed.push({ id: record.id, before: old, after: record, fields });
    }
  }
  for (const record of before.records) if (!next.has(record.id)) removed.push(record);
  return { before: before.digest, after: after.digest, added, removed, changed };
}
