#!/usr/bin/env node
/**
 * Converts flow JSON under fixtures/manutencaoFrota/flowJson/ into
 * fixtures/manutencaoFrota/target/{endpoints,usecases}/*.defs.ts
 */
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "manutencaoFrota");
const sourceRoot = join(root, "flowJson");
const targetRoot = join(root, "target");
const SCHEMA_VERSION = "2026-12-14-d1v2";
const GENERATED_BY = "agentDefsL1v2";
const FILE_PREFIX = "_102021_/l2/agentDefsL1v2/fixtures/manutencaoFrota/target";

function rewriteOrigin(value) {
  if (typeof value !== "string") return value;
  let next = value
    .replaceAll("entrada.", "input.")
    .replaceAll("sessão.pessoa.id", "session.person.id")
    .replaceAll("sessão.ator", "session.actor");
  if (next === "sistema") return "system";
  return next;
}

function walk(node) {
  if (Array.isArray(node)) return node.map(walk);
  if (node !== null && typeof node === "object") {
    const out = {};
    for (const [key, value] of Object.entries(node)) {
      out[key] = walk(value);
    }
    return out;
  }
  return rewriteOrigin(node);
}

function emitDefs(relDir, fileName, artifactType, body) {
  const destDir = join(targetRoot, relDir);
  mkdirSync(destDir, { recursive: true });
  const base = fileName.replace(/\.json$/, "");
  const relFile = `${relDir}/${base}.defs.ts`;
  const fileReference = `${FILE_PREFIX}/${relFile}`;
  const definition = {
    artifactType,
    schemaVersion: SCHEMA_VERSION,
    generatedBy: GENERATED_BY,
    ...body,
  };
  const json = JSON.stringify(definition, null, 2);
  const text =
    `/// <mls fileReference="${fileReference}" enhancement="_blank"/>\n\n` +
    `export const definition = ${json} as const;\n` +
    `export default definition;\n`;
  writeFileSync(join(destDir, `${base}.defs.ts`), text);
}

function convertDir(relDir, artifactType) {
  const dir = join(sourceRoot, relDir);
  for (const name of readdirSync(dir).sort()) {
    if (!name.endsWith(".json")) continue;
    const raw = JSON.parse(readFileSync(join(dir, name), "utf8"));
    emitDefs(relDir, name, artifactType, walk(raw));
  }
}

convertDir("endpoints", "l1Endpoint");
convertDir("usecases", "l1Usecase");
