const path = require('node:path');
const { packagingConfig } = require('./build-local-desktop.cjs');
const root = path.resolve(__dirname, '..');
module.exports = packagingConfig(root, require(path.join(root, 'package.json')).build);
