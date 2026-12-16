#!/usr/bin/env node
const path = require("path");
const projectRoot = path.resolve(__dirname, "..");

// Ensure working directory is apps/mobile
process.chdir(projectRoot);

// Ensure Node resolves modules from apps/mobile/node_modules and workspace root node_modules
const modulePaths = [
  path.join(projectRoot, "node_modules"),
  path.resolve(projectRoot, "../../node_modules")
];
if (process.env.NODE_PATH) {
  modulePaths.push(process.env.NODE_PATH);
}
process.env.NODE_PATH = modulePaths.join(path.delimiter);
require("module").Module._initPaths();

const expoDir = path.dirname(require.resolve("expo/package.json", { paths: [projectRoot] }));
const cliPath = require.resolve("@expo/cli", { paths: [expoDir] });
require(cliPath);
