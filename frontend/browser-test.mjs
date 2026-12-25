import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';

// Same-origin test proxy for the production bundle, isolated from local dev ports.
const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    const proxy = http.request(
      { host: '127.0.0.1', port: 15436, path: req.url, headers: req.headers, method: req.method },
      (response) => {
        res.writeHead(response.statusCode, response.headers);
        response.pipe(res);
      },
    );
    req.pipe(proxy);
    return;
  }
  const file = req.url.split('?')[0].slice(1) || 'index.html';
  if (!/^[\w.-]+$/.test(file) || !fs.existsSync('frontend/dist/frontend/browser/' + file)) {
    res.writeHead(404).end();
    return;
  }
  res.setHeader(
    'Content-Type',
    file.endsWith('.js')
      ? 'application/javascript'
      : file.endsWith('.css')
        ? 'text/css'
        : 'text/html',
  );
  fs.createReadStream('frontend/dist/frontend/browser/' + file).pipe(res);
});
server.on('upgrade', (req, socket, head) => {
  const upstream = net.connect(15434, '127.0.0.1', () => {
    upstream.write(
      'GET /sync HTTP/1.1\r\n' +
        Object.entries(req.headers)
          .map(([k, v]) => k + ': ' + v)
          .join('\r\n') +
        '\r\n\r\n',
    );
    upstream.write(head);
    socket.pipe(upstream).pipe(socket);
  });
  socket.on('error', () => upstream.destroy());
  upstream.on('error', () => socket.destroy());
});
server.listen(15437, '127.0.0.1');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const origin = 'http://127.0.0.1:15437';
  const page = await browser.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', (error) => console.error(error.message));
  const button = (name) => page.getByRole('button', { name, exact: true });
  const session = await (await page.request.post(origin + '/api/eval/session')).json();
  const open = async (p, id, key) => {
    await p.addInitScript(([id, key]) => sessionStorage.setItem('board:' + id, key), [id, key]);
    await p.goto(origin + '/?board=' + id);
    await p.getByText('connected', { exact: true }).waitFor();
  };
  await open(page, session.board_id, session.owner_token);
  const viewer = await browser.newPage();
  await open(viewer, session.board_id, session.viewer_token);
  await button('Sticky').click();
  await viewer.locator('.object').waitFor();
  assert(
    (await viewer.locator('.object textarea').isDisabled()) ||
      !(await viewer.locator('.object textarea').isEditable()),
  );
  await page.locator('.object textarea').fill('Browser test');
  await viewer.waitForFunction(
    () => document.querySelector('.object textarea')?.value === 'Browser test',
  );
  await page.getByText('Comments ·').click();
  await page.getByPlaceholder('Start a thread').fill('@editor test');
  await button('Post comment').click();
  await button('Resolve').waitFor();
  await button('Close').click();
  await button('Tools & sharing').click();
  for (const format of ['SVG', 'PNG']) {
    const [download] = await Promise.all([page.waitForEvent('download'), button(format).click()]);
    assert(fs.statSync(await download.path()).size > 100);
  }
  // Intercept the native dialog and render its content with Chrome's PDF backend.
  await page.evaluate(() => {
    const open = window.open.bind(window);
    window.open = () => {
      const p = open();
      p.print = () => (p.document.title = 'Print requested');
      return p;
    };
  });
  const [popup] = await Promise.all([page.waitForEvent('popup'), button('Print / PDF').click()]);
  await popup.locator('svg').waitFor();
  assert.equal(await popup.title(), 'Print requested');
  assert((await popup.pdf()).length > 500);
  await popup.close();
  await page.getByPlaceholder('Describe your diagram').fill('API to DB');
  await button('Create diagram').click();
  await page.getByText('Added to board.', { exact: false }).waitFor();
  await viewer.waitForFunction(() => document.querySelector('.connector-line')?.getTotalLength() > 0);
  await button('Undo').click();
  await viewer.locator('.connector-line').waitFor({ state: 'detached' });
  console.log('local fixture diagram pipeline passed');
  await button('Retro').click();
  await page.locator('.object').nth(6).waitFor();
  await button('Undo').click();
  await page.locator('.object').nth(1).waitFor({ state: 'detached' });
  console.log('Chrome collaboration, comments, exports, template and undo passed');
  const { path, token } = JSON.parse(fs.readFileSync(process.env.PGDATA + '/session.json'));
  const large = await browser.newPage();
  console.time('Chrome 2000 DOM objects');
  await open(large, path.split('/')[1], token);
  await large.locator('.object').nth(1999).waitFor({ state: 'attached' });
  console.timeEnd('Chrome 2000 DOM objects');
} finally {
  await browser.close();
  server.close();
}

