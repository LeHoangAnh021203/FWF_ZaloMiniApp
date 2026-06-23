import { readdir, readFile, writeFile } from 'node:fs/promises';

const rootAppConfigPath = new URL('../app-config.json', import.meta.url);
const wwwAppConfigPath = new URL('../www/app-config.json', import.meta.url);
const assetsPath = new URL('../www/assets/', import.meta.url);
const appConfig = JSON.parse(await readFile(wwwAppConfigPath, 'utf8'));

const assetFiles = await readdir(assetsPath).catch(() => []);
const syncJsFiles = assetFiles
  .filter((fileName) => fileName.endsWith('.module.js'))
  .sort()
  .map((fileName) => `assets/${fileName}`);

if (syncJsFiles.length > 0) {
  const entryFile = syncJsFiles.find((fileName) => /^assets\/index\.[\w-]+\.module\.js$/.test(fileName)) ?? syncJsFiles[0];
  appConfig.listSyncJS = [entryFile];
  appConfig.listAsyncJS = syncJsFiles.filter((fileName) => fileName !== entryFile);
}

for (const key of ['listCSS', 'listSyncJS', 'listAsyncJS']) {
  if (Array.isArray(appConfig[key])) {
    appConfig[key] = [...new Set(appConfig[key])];
  }
}

await writeFile(wwwAppConfigPath, `${JSON.stringify(appConfig)}\n`);

const rootAppConfig = JSON.parse(await readFile(rootAppConfigPath, 'utf8'));
rootAppConfig.listCSS = appConfig.listCSS;
rootAppConfig.listSyncJS = appConfig.listSyncJS;
rootAppConfig.listAsyncJS = appConfig.listAsyncJS;

await writeFile(rootAppConfigPath, `${JSON.stringify(rootAppConfig, null, 2)}\n`);
