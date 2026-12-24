// Run: node --test node/38-head-representation.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';

test('HEAD exposes the GET byte length and metadata without a response body', async () => {
  const body = JSON.stringify({ label: 'café ☕' });
  const server = createServer((req, res) => {
    if (req.url !== '/sample') { res.writeHead(404).end(); return; }
    if (!['GET','HEAD'].includes(req.method)) {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return;
    }
    res.writeHead(200, {'Content-Type':'application/json; charset=utf-8',
      'Content-Length': Buffer.byteLength(body)});
    res.end(req.method === 'HEAD' ? undefined : body);
  });
  server.listen(0, '127.0.0.1');
  try {
    await once(server, 'listening');
    const url = 'http://127.0.0.1:' + server.address().port + '/sample';
    const get = await fetch(url);
    const head = await fetch(url, { method:'HEAD' });
    assert.equal(get.status, 200);
    assert.equal(head.status, 200);
    assert.equal(await get.text(), body);
    assert.ok(Buffer.byteLength(body) > body.length);
    assert.equal(head.headers.get('content-length'), String(Buffer.byteLength(body)));
    assert.equal(head.headers.get('content-type'), get.headers.get('content-type'));
    assert.equal(await head.text(), '');
    const post = await fetch(url, {method:'POST'});
    assert.equal(post.status, 405);
    assert.equal(post.headers.get('allow'), 'GET, HEAD');
  } finally {
    server.closeAllConnections();
    await new Promise((resolve, reject) => server.close(err => err ? reject(err) : resolve()));
  }
});
