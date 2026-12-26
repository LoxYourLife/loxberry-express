const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');

const mockHome = fs.mkdtempSync(path.join(os.tmpdir(), 'loxberry-express-'));
jest.mock('../../../bin/lib/directories', () => ({ systemData: mockHome, systemConfig: mockHome }));

const express = require('../../../bin/node_modules/express');
const { engine } = require('../../../bin/node_modules/express-handlebars');
const plugins = require('../../../bin/endpoints/plugins');

const config = { loglevel: { info: false, debug: false, warning: false, error: false } };

const addPlugin = (name, files) => {
  const directories = { lbphtmlauthdir: path.join(mockHome, name, 'htmlauth'), lbptemplatedir: path.join(mockHome, name, 'templates') };
  Object.entries(files).forEach(([file, content]) => {
    const fileName = path.join(mockHome, name, file);
    fs.mkdirSync(path.dirname(fileName), { recursive: true });
    fs.writeFileSync(fileName, content);
  });
  return { name, title: name, directories };
};

describe('plugins endpoint', () => {
  let server;

  const get = (url) =>
    new Promise((resolve, reject) => {
      const request = http.get({ port: server.address().port, path: `/plugins${url}`, agent: false, timeout: 1500 }, (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ status: res.statusCode, body }));
      });
      request.on('timeout', () => request.destroy(Error('no answer')));
      request.on('error', reject);
    });

  beforeAll(async () => {
    const first = addPlugin('first', {
      'templates/index.hbs': 'first {{t "hello"}}',
      'templates/lang/en.js': 'module.exports = { hello: "hello from first" };',
      'htmlauth/assets/app.js': 'asset',
      'htmlauth/express/express.js': `
        const wait = () => new Promise((resolve) => setTimeout(resolve, 200));
        module.exports = ({ router, expressStatic, translate }) => {
          router.use('/assets', expressStatic(require('path').join(__dirname, '../assets')));
          router.get('/', (req, res) => res.render('index', { layout: false }));
          router.get('/plain', (req, res) => res.render('index'));
          router.get('/error', async () => { throw Error('failed'); });
          router.get('/slow', async (req, res) => { await wait(); res.send(translate('hello')); });
          router.get('/late', (req, res) => { wait().then(() => res.render('index', { layout: false })); });
          return router;
        };`
    });
    const second = addPlugin('second', {
      'templates/index.hbs': 'second {{t "hello"}}',
      'templates/lang/en.js': 'module.exports = { hello: "hello from second" };',
      'htmlauth/express/express.js': `
        module.exports = ({ router }) => {
          router.use((req, res, next) => { req.user = 'me'; next(); });
          router.get('/', (req, res) => res.render('index', { layout: false }));
          router.get('/chain', (req, res, next) => { req.user += '!'; next(); }, async (req, res) => res.send(req.user));
          router.get('/handled', async () => { throw Error('failed'); });
          router.use((error, req, res, next) => res.status(418).send(error.message));
          return router;
        };`
    });
    const third = addPlugin('third', {
      'templates/index.hbs': 'third',
      'htmlauth/express/express.js': `
        module.exports = ({ router }) => {
          router.get('/', (req, res) => res.render('index', { layout: false }));
          return router;
        };`
    });
    fs.writeFileSync(path.join(mockHome, 'plugindatabase.json'), JSON.stringify({ plugins: { first, second, third } }));

    const app = express();
    app.engine('.hbs', engine({ extname: '.hbs', defaultLayout: false }));
    app.set('view engine', '.hbs');
    app.set('views', [path.join(mockHome, 'views')]);
    app.use('/plugins', plugins({ app, language: 'en', config, auth: false }));
    await new Promise((resolve) => (server = app.listen(0, resolve)));
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(mockHome, { recursive: true, force: true });
  });

  it('should render the page of a plugin with its translations', async () => {
    await expect(get('/first')).resolves.toEqual({ status: 200, body: 'first hello from first' });
  });

  it('should render the page of the requested plugin after another plugin had an error', async () => {
    await expect(get('/first/error')).resolves.toEqual({ status: 500, body: 'error' });
    await expect(get('/third')).resolves.toEqual({ status: 200, body: 'third' });
  });

  it('should render the page of the requested plugin while another plugin is still busy', async () => {
    const slow = get('/first/slow');
    await new Promise((resolve) => setTimeout(resolve, 100));
    await expect(get('/third')).resolves.toEqual({ status: 200, body: 'third' });
    await slow;
  });

  it('should not mix the translations of two plugins', async () => {
    const slow = get('/first/slow');
    await new Promise((resolve) => setTimeout(resolve, 100));
    await get('/second');
    await expect(slow).resolves.toEqual({ status: 200, body: 'hello from first' });
  });

  it('should render a page after the handler has returned', async () => {
    await expect(get('/first/late')).resolves.toEqual({ status: 200, body: 'first hello from first' });
  });

  it('should render a page without options', async () => {
    await expect(get('/first/plain')).resolves.toEqual({ status: 200, body: 'first hello from first' });
  });

  it('should answer with 404 when the plugin has no matching route', async () => {
    await expect(get('/first/unknown')).resolves.toEqual({ status: 404, body: '404' });
  });

  it('should serve assets and answer with 404 when they are missing', async () => {
    await expect(get('/first/assets/app.js')).resolves.toEqual({ status: 200, body: 'asset' });
    await expect(get('/first/assets/missing.js')).resolves.toEqual({ status: 404, body: '404' });
  });

  it('should support middleware, several handlers and error handlers', async () => {
    await expect(get('/second/chain')).resolves.toEqual({ status: 200, body: 'me!' });
    await expect(get('/second/handled')).resolves.toEqual({ status: 418, body: 'failed' });
  });
});
