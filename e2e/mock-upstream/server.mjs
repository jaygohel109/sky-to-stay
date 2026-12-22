// Stand-in for the Monster Reservations Group API, used by the Functions emulator during
// automated tests so the real endpoint is never called. Behavior is chosen by flight number:
//   ZZ5…  → HTTP 500 with an internal-looking body (must never reach the browser)
//   ZZ4…  → HTTP 400
//   ZZ9…  → success after a 1.5 s delay (for in-flight / double-click tests)
//   other → HTTP 200
// GET /__requests lists what the proxy forwarded (headers and body) so tests can verify the
// contract; DELETE /__requests clears it.
import { createServer } from 'node:http';

const port = Number(process.env.MOCK_UPSTREAM_PORT ?? 4010);
const received = [];

const send = (res, status, body) => {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${req.headers.host}`);

  if (url.pathname === '/__health') return send(res, 200, { ok: true });
  if (url.pathname === '/__requests' && req.method === 'GET') return send(res, 200, received);
  if (url.pathname === '/__requests' && req.method === 'DELETE') {
    received.length = 0;
    return send(res, 204, {});
  }
  if (url.pathname !== '/flightInfoChallenge' || req.method !== 'POST') {
    return send(res, 404, { error: 'not found' });
  }

  let raw = '';
  for await (const chunk of req) raw += chunk;
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return send(res, 400, { error: 'invalid json' });
  }

  received.push({
    receivedAt: new Date().toISOString(),
    headers: {
      'content-type': req.headers['content-type'],
      candidate: req.headers['candidate'],
      token: req.headers['token'],
    },
    body,
  });

  const flightNumber = String(body?.flightNumber ?? '');
  if (flightNumber.startsWith('ZZ5')) {
    return send(res, 500, { error: 'Internal failure at db-node-7: stack trace hidden' });
  }
  if (flightNumber.startsWith('ZZ4')) return send(res, 400, { error: 'Bad request' });
  if (flightNumber.startsWith('ZZ9')) await new Promise((resolve) => setTimeout(resolve, 1500));
  // Mirrors the real endpoint, which was observed to answer HTTP 200 with the JSON body `true`.
  return send(res, 200, true);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Mock upstream listening on http://127.0.0.1:${port}`);
});
