const path = require('path');

jest.mock('../../../../bin/lib/loxberry/jsonRpc', () => ({ getHeader: jest.fn(), getFooter: jest.fn() }));

const layoutFile = path.resolve(__dirname, '../../../../bin/views/layouts/main.hbs');
const environment = process.env.NODE_ENV;

describe('getLayout', () => {
  let fs, rpc, getLayout, logger, files;

  const load = (nodeEnv) => {
    process.env.NODE_ENV = nodeEnv;
    jest.resetModules();
    fs = require('fs').promises;
    rpc = require('../../../../bin/lib/loxberry/jsonRpc');
    getLayout = require('../../../../bin/lib/loxberry/getLayout');
    files = {};
    jest.spyOn(fs, 'writeFile').mockImplementation(async (name, content) => {
      files[name] = content;
    });
    jest.spyOn(fs, 'rename').mockImplementation(async (from, to) => {
      files[to] = files[from];
      delete files[from];
    });
    logger = { error: jest.fn() };
    rpc.getHeader.mockResolvedValue('<title>{{title}}</title>{{LB_helpLink}}{{LB_help}}<nav>{{element.Name}}</nav>');
    rpc.getFooter.mockResolvedValue('<footer>{{x}}</footer>');
  };

  beforeEach(() => load('production'));
  afterEach(() => {
    process.env.NODE_ENV = environment;
    jest.restoreAllMocks();
  });

  it('writes header, body and footer and escapes the placeholders of the LoxBerry', async () => {
    await getLayout(logger);
    expect(Object.keys(files)).toEqual([layoutFile]);
    const [head, foot] = files[layoutFile].split(/\s*{{{body}}}\s*/);
    expect(head).toBe('<title>{{title}}</title>{{LB_helpLink}}{{LB_help}}<nav>\\{{element.Name}}</nav>');
    expect(foot).toBe('<footer>\\{{x}}</footer>');
  });

  it('uses a changed header the next time', async () => {
    await getLayout(logger);
    rpc.getHeader.mockResolvedValue('new menu');
    await getLayout(logger);
    expect(files[layoutFile]).toContain('new menu');
  });

  it('does not write the file again without a change', async () => {
    await getLayout(logger);
    await getLayout(logger);
    expect(rpc.getHeader).toHaveBeenCalledTimes(2);
    expect(fs.writeFile).toHaveBeenCalledTimes(1);
  });

  it('keeps the last layout when the LoxBerry does not answer and recovers afterwards', async () => {
    await getLayout(logger);
    const layout = files[layoutFile];
    rpc.getHeader.mockRejectedValue(Error('not available'));
    await getLayout(logger);
    expect(files[layoutFile]).toBe(layout);
    expect(logger.error).toHaveBeenCalledTimes(1);
    rpc.getHeader.mockResolvedValue('new menu');
    await getLayout(logger);
    expect(files[layoutFile]).toContain('new menu');
  });

  it('does not fail when the file can not be written', async () => {
    fs.writeFile.mockRejectedValue(Error('disk full'));
    await getLayout(logger);
    expect(fs.rename).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it('shares one update between requests at the same time', async () => {
    await Promise.all([getLayout(logger), getLayout(logger), getLayout(logger)]);
    expect(rpc.getHeader).toHaveBeenCalledTimes(1);
  });

  it('uses a blank layout without a LoxBerry', async () => {
    load('development');
    await getLayout(logger);
    expect(rpc.getHeader).not.toHaveBeenCalled();
    expect(files[layoutFile]).toContain('{{{body}}}');
  });
});
