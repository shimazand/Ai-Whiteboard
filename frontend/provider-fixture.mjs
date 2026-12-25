// Test-only deterministic HTTP fixture. Never deployed as a provider.
import http from 'node:http';
http
  .createServer((req, res) => {
    req.resume();
    res.setHeader('Content-Type', 'application/json');
    const content = JSON.stringify({ nodes: ['API', 'DB'], edges: [[0, 1]] });
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  })
  .listen(15438, '127.0.0.1');
