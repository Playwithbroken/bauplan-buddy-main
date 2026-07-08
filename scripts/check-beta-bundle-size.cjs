#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

const distAssetsDir = path.join(process.cwd(), "dist", "assets");
const maxJavaScriptBytes = 500 * 1024;

function fail(message) {
  process.stderr.write(`[beta-bundle-size] ERROR: ${message}\n`);
  process.exit(1);
}

if (!fs.existsSync(distAssetsDir)) {
  fail("dist/assets is missing. Run npm run build before this check.");
}

const javaScriptAssets = fs
  .readdirSync(distAssetsDir)
  .filter((fileName) => fileName.endsWith(".js"))
  .map((fileName) => {
    const filePath = path.join(distAssetsDir, fileName);
    return {
      fileName,
      size: fs.statSync(filePath).size,
    };
  })
  .sort((left, right) => right.size - left.size);

if (javaScriptAssets.length === 0) {
  fail("dist/assets contains no JavaScript chunks");
}

const tooLargeAssets = javaScriptAssets.filter((asset) => asset.size > maxJavaScriptBytes);

if (tooLargeAssets.length > 0) {
  for (const asset of tooLargeAssets) {
    process.stderr.write(
      `[beta-bundle-size] ${asset.fileName}: ${asset.size} bytes exceeds ${maxJavaScriptBytes} bytes\n`,
    );
  }

  fail("one or more JavaScript chunks exceed the desktop beta size budget");
}

const largestAsset = javaScriptAssets[0];
process.stdout.write(
  `[beta-bundle-size] OK: ${javaScriptAssets.length} JavaScript chunk(s), largest ${largestAsset.fileName} ${largestAsset.size} bytes, limit ${maxJavaScriptBytes} bytes\n`,
);
