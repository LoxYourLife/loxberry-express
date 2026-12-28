const jayson = require('jayson/promise');
const System = require('./system');

const getPort = async () => {
  try {
    return (await new System().getWebserverPort()) || 80;
  } catch {
    return 80;
  }
};

const getClient = async () =>
  jayson.Client.http({
    host: 'localhost',
    port: await getPort(),
    path: '/admin/system/jsonrpc.php',
    timeout: 5000
  });
// const client = jayson.Client.http({
//   host: '10.10.1.4',
//   path: '/admin/system/jsonrpc.php',
//   auth: 'user:pass'
// });

const request = async (method, params, id) => {
  try {
    const client = await getClient();
    const response = await client.request(method, params, id);
    if (response.error) {
      throw Error(response.error.message);
    }
    if (response.result) return response.result;
  } catch (e) {
    throw Error(`Loxberry JsonRpc not available. ${e.message}`);
  }
};

module.exports = {
  request,
  getHeader: () => request('LBWeb::get_lbheader', ['{{title}}', '{{LB_helpLink}}', '{{LB_help}}'], undefined),
  getFooter: () => request('LBWeb::get_lbfooter', [], undefined)
};
