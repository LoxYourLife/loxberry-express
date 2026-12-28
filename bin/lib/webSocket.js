const WebSocket = require('ws');
const http = require('http');
const _ = require('lodash');

const websockets = {};
const maxWaitForHandler = 10000;

const onUpgrade = (app) => (req, sock, head) => {
  if (_.get(req, 'headers.upgrade', '').toLowerCase() !== 'websocket') {
    return sock.destroy();
  }

  req.url = wsUrl(req.url);
  req.wsHandled = false;
  if (!websockets[req.url]) {
    websockets[req.url] = new WebSocket.Server({ noServer: true });
  }

  websockets[req.url].handleUpgrade(req, sock, head, (websocket) => {
    req.ws = websocket;
    // The handler of the plugin is attached later. Until then messages have to wait, otherwise they would be lost.
    websocket.pause();
    websocket.on('close', () => {
      if (websockets[req.url] && websockets[req.url].clients.size === 0) {
        delete websockets[req.url];
      }
    });

    const closeUnhandled = () => {
      if (!req.wsHandled) {
        sock.destroy();
      }
    };
    const res = new http.ServerResponse(req);
    // Nobody would read this websocket, e.g. because the plugin is unknown (404) or has no such route
    res.end = closeUnhandled;

    setTimeout(closeUnhandled, maxWaitForHandler).unref();

    app.handle(req, res, closeUnhandled);
  });
};

const wsUrl = (url) => {
  if (url.indexOf('?') > -1) {
    return url.replace('?', '.ws?');
  }
  return `${url}.ws`;
};

const addWsToRouter = (router) => {
  router.ws = (route, handler) => {
    const wsRoute = wsUrl(route);
    router.get(wsRoute, (req, res, next) => {
      if (_.isNil(req.ws)) {
        return next();
      }

      req.wsHandled = true;
      try {
        handler(req.ws, req, () => {});
        req.ws.emit('open');
        next();
      } catch (error) {
        next(error);
      } finally {
        req.ws.resume();
      }
    });
  };
  return router;
};

module.exports = {
  onUpgrade,
  wsUrl,
  addWsToRouter
};
