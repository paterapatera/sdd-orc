#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runCliResult } from "./engine.mjs";

function resolvedPath(target) {
  if (!target) return "";
  try {
    return fs.realpathSync(target);
  } catch {
    return path.resolve(target);
  }
}

const argvScript = process.argv[1] ? resolvedPath(process.argv[1]) : "";
const selfPath = resolvedPath(fileURLToPath(import.meta.url));
const isDirect = argvScript && argvScript === selfPath;
if (isDirect) process.exit(runCliResult(process.cwd(), process.argv.slice(2)));
