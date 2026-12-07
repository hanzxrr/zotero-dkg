const path = '/api/knowledge-assets';
const maxBody = 2 * 1024 * 1024;
const expectedDigest = /^[a-f0-9]{64}$/;
const graphPattern = /^[a-zA-Z0-9][a-zA-Z0-9_.:/-]{0,254}$/;

export function loopbackUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Invalid DKG_API_URL.'); }
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname)
    || url.username || url.password || url.pathname !== '/' || url.search || url.hash)
    throw new Error('DKG_API_URL must be a loopback HTTP origin, e.g. http://127.0.0.1:9200.');
  return url.origin;
}

export function equivalent(actual, wanted) {
  const triples = (list) => new Set(list.map(q => JSON.stringify([q.subject, q.predicate, q.object])));
  const a = triples(actual), b = triples(wanted);
  return a.size === b.size && [...b].every(x => a.has(x));
}

export function memory({ node = 'http://127.0.0.1:9200', token, graph, fetcher = fetch }) {
  const origin = loopbackUrl(node);
  if (typeof token !== 'string' || !token.trim() || /\s/u.test(token.trim()))
    throw new Error('Set DKG_AUTH_TOKEN to the token of the local DKG node.');
  if (typeof graph !== 'string' || !graphPattern.test(graph))
    throw new Error('Use --graph with an existing DKG project ID.');
  const headers = { authorization: 'Bearer ' + token.trim(), 'content-type': 'application/json' };
  const name = (digest) => {
    if (!expectedDigest.test(digest)) throw new Error('Snapshot must be a 64-character lowercase SHA-256 digest.');
    return 'zotero-' + digest.slice(0, 48);
  };
  const route = (digest) => path + '/' + name(digest) + '/wm/quads?contextGraphId=' + encodeURIComponent(graph);

  async function request(method, endpoint, payload, acceptable = []) {
    const response = await fetcher(origin + endpoint, {
      method, headers, redirect: 'error', signal: AbortSignal.timeout(15000),
      ...(payload === undefined ? {} : { body: payload }),
    });
    if (acceptable.includes(response.status)) return { status: response.status };
    if (!response.ok) throw new Error('DKG ' + method + ' ' + endpoint.split('?')[0] + ' failed (HTTP ' + response.status + ').');
    return { status: response.status, data: await response.json() };
  }
  async function read(digest) {
    const r = await request('GET', route(digest), undefined, [404]);
    if (r.status === 404) return null;
    const list = Array.isArray(r.data) ? r.data : r.data?.quads;
    if (!Array.isArray(list) || list.some(q => !q || !['subject', 'predicate', 'object'].every(k => typeof q[k] === 'string')))
      throw new Error('Unexpected Working Memory reply; refusing to treat it as a missing snapshot.');
    return list.length ? list : null;
  }


  return {
    read,
    async import(digest, wanted) {
      const n = name(digest);
      const body = JSON.stringify({ contextGraphId: graph, quads: wanted.map(({ subject, predicate, object }) => ({ subject, predicate, object })) });
      if (Buffer.byteLength(body) > maxBody) throw new Error('Snapshot exceeds 2 MiB. Export a smaller collection.');
      const status = await request('GET', '/api/status');
      const version = String(status.data?.version ?? '');
      if (!/^10\./u.test(version)) throw new Error('This integration requires a DKG v10 node.');
      const prior = await read(digest);
      if (prior?.length) {
        if (!equivalent(prior, wanted)) throw new Error('Existing snapshot contents differ. No existing data was changed.');
        return { assertion: n, graph, version, unchanged: true, triples: wanted.length };
      }
      await request('POST', path, JSON.stringify({ contextGraphId: graph, name: n }), [409]);
      // Re-read after create, including a conflict from a concurrent importer.
      const created = await read(digest);
      if (created?.length) {
        if (!equivalent(created, wanted)) throw new Error('Concurrent snapshot contents differ. No existing data was changed.');
        return { assertion: n, graph, version, unchanged: true, triples: wanted.length };
      }
      await request('POST', path + '/' + n + '/wm/write', body);
      const actual = await read(digest);
      if (!actual || !equivalent(actual, wanted)) throw new Error('Import could not verify exact Working Memory read-back.');
      return { assertion: n, graph, version, unchanged: false, triples: wanted.length };
    },
  };
}
