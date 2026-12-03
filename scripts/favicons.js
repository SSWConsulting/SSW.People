const { favicons } = require('favicons');
const path = require('path');
const fs = require('fs');

const {
  siteTitleShort,
  themeColor,
  backgroundColor,
} = require('../site-config');

const dir = path.resolve(__dirname, '../public/icons/');
if (!fs.existsSync(dir)) {
  fs.mkdirSync(dir);
}

const source = 'src/images/branding/icon.png';
const configuration = {
  path: '/icons/',
  appName: siteTitleShort,
  appDescription: null,
  developerName: null,
  developerURL: null,
  dir: 'auto',
  lang: 'en-US',
  background: backgroundColor,
  theme_color: themeColor,
  display: 'standalone',
  orientation: 'any',
  start_url: '/',
  version: '1.0',
  logging: true,
  icons: {
    android: false,
    appleIcon: true,
    appleStartup: true,
    coast: false,
    favicons: true,
    firefox: false,
    windows: true,
    yandex: false,
  },
};

const writeAll = (folder, items) =>
  Promise.all(
    items.map((item) =>
      fs.promises.writeFile(path.resolve(folder, item.name), item.contents)
    )
  );

favicons(source, configuration)
  .then((res) =>
    Promise.all([
      writeAll(dir, res.images),
      writeAll(path.resolve(__dirname, '../public/'), res.files),
    ])
  )
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exitCode = 1;
  });
