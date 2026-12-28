const mockRequest = jest.fn();
const mockHttp = jest.fn(() => ({ request: mockRequest }));
jest.mock('jayson/promise', () => ({ Client: { http: mockHttp } }), { virtual: true });
jest.mock('../../../../bin/lib/fileHandler');

const fileHandler = require('../../../../bin/lib/fileHandler');
const { getHeader } = require('../../../../bin/lib/loxberry/jsonRpc');

describe('jsonRpc', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockRequest.mockResolvedValue({ result: 'header' });
  });

  it.each([
    ['the port of the LoxBerry settings', { Webserver: { Port: '8080' } }, '8080'],
    ['port 80 without a setting', {}, 80]
  ])('uses %s', async (name, config, port) => {
    fileHandler.readJson.mockResolvedValue(config);
    expect(await getHeader()).toBe('header');
    expect(mockHttp).toHaveBeenCalledWith(expect.objectContaining({ host: 'localhost', port, path: '/admin/system/jsonrpc.php' }));
  });

  it('uses port 80 when the settings can not be read', async () => {
    fileHandler.readJson.mockRejectedValue(Error('no file'));
    expect(await getHeader()).toBe('header');
    expect(mockHttp).toHaveBeenCalledWith(expect.objectContaining({ port: 80 }));
  });

  it('rejects when the LoxBerry reports an error', async () => {
    fileHandler.readJson.mockResolvedValue({});
    mockRequest.mockResolvedValue({ error: { message: 'wrong' } });
    await expect(getHeader()).rejects.toThrow('Loxberry JsonRpc not available. wrong');
  });
});
