import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { restoreDocLinks } from "./doc-links";

const root = path.resolve(__dirname, "..");

const source = `
/**
 * Sent in response to {@link ListToolsRequest | tools/list}. Each entry is a
 * {@link Tool}. See {@link MetaObject | \`_meta\` key naming rules} and
 * {@linkcode Tool.name | the "name" field}.
 */`;

test("puts back the separator that is dropped from a link with text", () => {
  const generated = JSON.stringify({
    description:
      'Sent in response to {@link ListToolsRequesttools/list}. Each entry is a {@link Tool}. See {@link MetaObject`_meta` key naming rules} and {@linkcode Tool.namethe "name" field}.',
  });
  assert.deepEqual(JSON.parse(restoreDocLinks(generated, source)), {
    description:
      'Sent in response to {@link ListToolsRequest | tools/list}. Each entry is a {@link Tool}. See {@link MetaObject | `_meta` key naming rules} and {@linkcode Tool.name | the "name" field}.',
  });
});

test("restores a link whose target the compiler could not resolve", () => {
  const generated = JSON.stringify({
    description: "Sent in response to {@link ListToolsRequest tools/list}.",
  });
  assert.match(
    restoreDocLinks(generated, source),
    /\{@link ListToolsRequest \| tools\/list\}/,
  );
});

test("leaves a schema that is already correct unchanged", () => {
  const generated = JSON.stringify({
    description: "See {@link ListToolsRequest | tools/list} and {@link Tool}.",
  });
  assert.equal(restoreDocLinks(generated, source), generated);
});

test("fails on a link that the source does not contain", () => {
  const generated = JSON.stringify({ description: "See {@link Prompt}." });
  assert.throws(
    () => restoreDocLinks(generated, source),
    /not in schema\.ts.*\{@link Prompt\}/s,
  );
});

test("fails when a generated link could come from two source links", () => {
  for (const ambiguous of [
    "/** {@link Tool | Kit} and {@link ToolKit} */",
    "/** {@link Tool | Kits} and {@link ToolKit | s} */",
  ]) {
    assert.throws(() => restoreDocLinks("{}", ambiguous), /ambiguous/i);
  }
});

test("accepts one link written with two spellings", () => {
  const twice = "/** {@link Tool| the tool} and {@link Tool | the tool} */";
  assert.doesNotThrow(() => restoreDocLinks("{}", twice));
});

test("fails on a link that is wrapped across lines", () => {
  const wrapped = "/**\n * {@link Tool |\n * the tool}\n */";
  assert.throws(() => restoreDocLinks("{}", wrapped), /one line/);
});

test("committed schemas contain only links written in their source", () => {
  const links = (text: string) => text.match(/\{@link[^}]*\}/g) ?? [];
  const versions = readdirSync(path.join(root, "schema"), {
    withFileTypes: true,
  }).filter((entry) => entry.isDirectory());
  for (const { name } of versions) {
    const read = (file: string) =>
      readFileSync(path.join(root, "schema", name, file), "utf8");
    const schemaJson = read("schema.json");
    assert.deepEqual(
      links(schemaJson),
      links(restoreDocLinks(schemaJson, read("schema.ts"))),
      `schema/${name}/schema.json has links that differ from schema.ts`,
    );
  }
});
