const express = require('express');
const fs = require('fs').promises;
const fsConst = require('fs').constants;
const path = require('path');
const _ = require('lodash');
const { addWsToRouter } = require('../lib/webSocket');
const i18next = require('i18next');
const loxberry = require('../lib/loxberry');

const getModule = async (plugindata, auth) => {
  const expressFileName = auth ? 'express.auth.js' : 'express.js';
  const modulePath = plugindata.directories.lbphtmlauthdir;
  const expressFile = path.join(modulePath, 'express', expressFileName);

  try {
    await fs.access(expressFile, fsConst.F_OK);
    return expressFile;
  } catch {
    return false;
  }
};

const getLanguage = async (defaultLanguage, templatePath) => {
  let languages = {};
  try {
    const files = await fs.readdir(templatePath);
    languages = _.reduce(
      _.filter(files, (file) => file.endsWith('.js')),
      (acc, file) => {
        const content = require(path.resolve(templatePath, file));
        const language = file.replace('.js', '');
        acc[language] = {
          translation: content
        };
        return acc;
      },
      {}
    );
  } catch {
    languages = {};
  }

  // Own instance per request. The global one would hand out the translations of whichever plugin was requested last.
  return i18next.createInstance().init({
    lng: defaultLanguage,
    fallbackLng: Object.keys(languages),
    debug: false,
    resources: languages
  });
};

// Express 4 does not catch errors of async handlers, they would end the whole server and with it all other plugins.
const secureHandler = (handler) => {
  if (Array.isArray(handler)) return handler.map(secureHandler);
  if (!_.isFunction(handler)) return handler;
  // Express detects error handlers by their 4 arguments
  if (handler.length === 4) {
    return async (error, req, res, next) => {
      try {
        await handler(error, req, res, next);
      } catch (e) {
        next(e);
      }
    };
  }
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (e) {
      next(e);
    }
  };
};

const routerMethods = [
  'all',
  'get',
  'post',
  'put',
  'patch',
  'delete',
  'options',
  'head',
  'link',
  'unlink',
  'purge',
  'lock',
  'unlock',
  'propfind',
  'use'
];

const secureRouter = (router) => {
  routerMethods.forEach((method) => {
    const originalMethod = router[method].bind(router);
    router[method] = (...args) => originalMethod(...args.map(secureHandler));
  });

  return router;
};

module.exports = ({ app, language, config, auth }) => {
  const router = express.Router();
  const expressLogger = require('../lib/Logger')('Express', config);

  router.use('/:name', async (req, res, next) => {
    const pluginName = req.params.name;
    const { system } = loxberry(pluginName);

    let pluginData;
    try {
      pluginData = await system.pluginData();
    } catch {
      expressLogger.error(`No plugin with name "${pluginName}" installed.`);
      return res.status(404).send('404');
    }

    const templatePath = pluginData.directories.lbptemplatedir;
    const languagePath = path.resolve(templatePath, 'lang');

    const logger = require('../lib/Logger')(pluginData.title, config);
    logger.info(`ACCESS ${req.method} ${req.url}`);

    const pluginFile = await getModule(pluginData, auth);
    if (false === pluginFile) {
      expressLogger.error(`Plugin "${pluginData.title}" does not provide an express${auth ? '.auth' : ''}.js file in "htmlauth" folder.`);
      return res.status(404).send('404');
    }

    try {
      const translate = await getLanguage(language, languagePath);

      const module = require(pluginFile);
      const plugin = module({
        router: secureRouter(addWsToRouter(express.Router())),
        expressStatic: express.static,
        logger: logger,
        _,
        translate,
        loxberry: loxberry(pluginName)
      });

      const handlbarsTranslate = (context, options) => {
        if (options && options.hash) {
          return translate(context, options.hash);
        }
        return translate(context);
      };

      const originalRender = res.render;

      res.render = (view, options, fn) => {
        if (_.isFunction(options)) {
          fn = options;
          options = {};
        }
        options = options || {};
        options.helpers = _.assign({ t: handlbarsTranslate }, options.helpers);
        if (!options.cache) {
          options.cache = false;
        }

        // The template is looked up synchronously. Only add the folder of this plugin for that moment, otherwise
        // other plugins would get this template if they use the same name.
        const views = app.get('views');
        app.set('views', [...views, templatePath]);
        try {
          return originalRender.call(res, view, options, fn);
        } finally {
          app.set('views', views);
        }
      };

      // Only called when no route of the plugin has answered or when something went wrong
      plugin(req, res, (e) => {
        if (e) {
          logger.error('Something went wrong', e);
          if (req.ws) return req.ws.terminate();
          if (res.writableEnded) return;
          if (res.headersSent) return res.destroy();
          return res.status(500).send('error');
        }

        // closes the websocket when there is no handler for it
        if (req.ws) return next();

        expressLogger.info(`Plugin "${pluginData.title}" has no route for ${req.method} ${req.url}`);
        res.status(404).send('404');
      });
    } catch (e) {
      expressLogger.error('Something went wrong', e);
      res.status(500).send('error');
    }
  });

  return router;
};
