import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { collection, quads } from './collection.mjs';
import { equivalent, memory } from './node.mjs';

// The only served dataset is the bundled fictional fixture. Neither the
// endpoint nor any URL arguments can select a file, graph, or credential.
const data = collection(JSON.parse(await readFile(new URL('../fixtures/reading-list.json', import.meta.url))),
  { label: 'Zotero DKG fictional demo' });
const client = memory({ node: process.env.DKG_API_URL, token: process.env.DKG_AUTH_TOKEN, graph: process.env.ZOTERO_DKG_DEMO_GRAPH });
const wanted = quads(data);
const receipt = await client.import(data.digest, wanted);
const esc = (x) => String(x).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const html = `<!doctype html>
<html lang="en"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Zotero DKG | An auditable reading list</title>
<style>
body{background:#f5f1e8;color:#24322d;font:17px/1.5 system-ui;margin:0}
main{max-width:740px;margin:6vh auto;padding:28px} h1{font:clamp(2.7rem,9vw,5rem)/.99 Georgia,serif;letter-spacing:-.045em;margin:10px 0 18px}
small{font-weight:700;letter-spacing:.12em;color:#466356} section{background:#fcfaf5;border:1px solid #c4cec2;padding:22px;margin:16px 0;border-radius:16px}
h2{font:1.35rem/1.2 Georgia,serif;margin:0} code{overflow-wrap:anywhere;font-size:.82em}
a{color:#204f45}
</style><main><small>ZOTERO DKG / FICTIONAL EXAMPLE</small><h1>A reading list<br>with a receipt.</h1>
<p>Two Zotero-style citations were imported into private Working Memory. This demo serves only its own bundled sample and discloses no DKG token.</p>
${data.records.map(work => `<section><h2>${esc(work.title)}</h2>
<p>${esc(work.authors.join(' · '))} · ${esc(work.issued)}</p>
<small>${esc(work.doi ? 'DOI ' + work.doi : 'CONTENT-IDENTIFIED RECORD')}</small></section>`).join('')}
<section><strong>DKG ${esc(receipt.version)} · ${receipt.triples} verified triples</strong>
<p><code>SHA-256 ${data.digest}</code></p><p><a href="/api/receipt">Read back from Working Memory →</a></p></section></main></html>`;
const port = Number(process.env.ZOTERO_DKG_DEMO_PORT || 8787);
if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Demo port must be 1024–65535.');
createServer(async (req, res) => {
  const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'" };
  if (req.method !== 'GET') { res.writeHead(405, { ...headers, Allow: 'GET' }).end(); return; }
  if (req.url === '/') { res.writeHead(200, { ...headers, 'Content-Type': 'text/html; charset=utf-8' }).end(html); return; }
  if (req.url === '/api/receipt') {
    try {
      const actual = await client.read(data.digest);
      if (!actual || !equivalent(actual, wanted)) throw new Error('Snapshot unavailable');
      res.writeHead(200, { ...headers, 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ version: receipt.version, layer: 'WM', digest: data.digest, fixture: 'fictional', works: data.records.length, triples: actual.length }));
    } catch { res.writeHead(503, headers).end('Fixture read-back unavailable'); }
    return;
  }
  res.writeHead(404, headers).end();
}).listen(port, process.env.ZOTERO_DKG_DEMO_PUBLIC === '1' ? '0.0.0.0' : '127.0.0.1', () => console.log('Fixture demo listening on port ' + port));
