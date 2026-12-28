const fs = require('fs').promises;
const path = require('path');
const PRODUCTION = process.env.NODE_ENV === 'production';
const { getHeader, getFooter } = require('./jsonRpc');

const layoutFile = path.resolve(__dirname, '../../views/layouts/main.hbs');
const blankLayout = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>{{title}}</title>
</head>
<body>
  {{{body}}}
</body>
</html>`;

let currentLayout = null;
let runningUpdate = null;

const fetchLayout = async () => {
  const [header, footer] = await Promise.all([getHeader(), getFooter()]);

  const fixedHeader = header
    .replaceAll('{{', '\\{{')
    .replaceAll('\\{{title', '{{title')
    .replaceAll('\\{{LB_helpLink', '{{LB_helpLink')
    .replaceAll('\\{{LB_help', '{{LB_help');

  return `${fixedHeader}\t\t\t\t\t{{{body}}}\n\t\t\t\t\t${footer.replaceAll('{{', '\\{{')}`;
};

// When this fails, the file with the last layout stays as it is.
const updateLayout = async (logger) => {
  try {
    const layout = PRODUCTION ? await fetchLayout() : blankLayout;
    if (layout === currentLayout) return;

    // Another request may read the file at the same moment, so it is replaced as a whole.
    await fs.writeFile(`${layoutFile}.new`, layout);
    await fs.rename(`${layoutFile}.new`, layoutFile);
    currentLayout = layout;
  } catch (error) {
    logger.error('Fetching Layout failed', error);
  }
};

// Never rejects. Requests at the same time share one update.
module.exports = (logger) => {
  if (!runningUpdate) {
    runningUpdate = updateLayout(logger).finally(() => {
      runningUpdate = null;
    });
  }
  return runningUpdate;
};
