const express = require('../../../bin/node_modules/express');
const WebSocket = require('../../../bin/node_modules/ws');
const { onUpgrade, addWsToRouter } = require('../../../bin/lib/webSocket');

describe('websockets', () => {
  let server;

  // sends the messages as soon as the connection is open
  const talk = (url, messages, answers = messages.length) =>
    new Promise((resolve, reject) => {
      const received = [];
      const ws = new WebSocket(`ws://localhost:${server.address().port}${url}`);
      const timer = setTimeout(() => ws.terminate(), 1500);
      ws.on('open', () => messages.forEach((message) => ws.send(message)));
      ws.on('message', (message) => {
        received.push(message.toString());
        if (received.length === answers) ws.close();
      });
      ws.on('close', (code) => {
        clearTimeout(timer);
        resolve({ received, code });
      });
      ws.on('error', reject);
    });

  beforeAll(async () => {
    const app = express();
    const router = addWsToRouter(express.Router());
    router.ws('/echo', (ws) => ws.on('message', (message) => ws.send(`echo ${message}`)));
    // the endpoint for plugins reads some files before it calls the plugin
    app.use((req, res, next) => setTimeout(next, 100));
    app.use('/missing', (req, res) => res.status(404).send('404'));
    app.use(router);
    server = app.listen(0, 'localhost');
    server.on('upgrade', onUpgrade(app));
    await new Promise((resolve) => server.on('listening', resolve));
  });

  afterAll(() => new Promise((resolve) => server.close(resolve)));

  it('delivers messages that are sent right after connecting', async () => {
    const { received } = await talk('/echo', ['a', 'b', 'c']);
    expect(received).toEqual(['echo a', 'echo b', 'echo c']);
  });

  it('delivers messages if the url has a query', async () => {
    const { received } = await talk('/echo?a=1', ['a']);
    expect(received).toEqual(['echo a']);
  });

  it.each(['/nothing', '/missing'])('closes the websocket if nobody handles it: %s', async (url) => {
    const start = Date.now();
    await talk(url, ['a']);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});
