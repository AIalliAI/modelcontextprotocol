/**
 * Restores `{@link}` tags in the descriptions of a generated schema.json.
 *
 * typescript-json-schema builds a description by joining the display parts
 * that the TypeScript compiler returns for a doc comment. For a link with
 * display text, such as `{@link Tool | the tool}`, the compiler returns the
 * target and the text as separate parts and drops the separator between them,
 * so the description ends up with `{@link Toolthe tool}`.
 *
 * Remove this module once typescript-json-schema writes the separator itself.
 */

const LINK = /\{@(link(?:code|plain)?)\s+[^}]*\}/g;
const LINK_WITH_TEXT =
  /^\{@(link(?:code|plain)?)\s+([^\s|}]+)\s*(?:\|\s*|\s+)([^}]+?)\s*\}$/;

/** A string as it appears inside a JSON string literal. */
function inJson(text: string): string {
  return JSON.stringify(text).slice(1, -1);
}

/**
 * Returns `schemaJson` with every link written the way it is in `schemaTs`.
 * Throws if a link in `schemaTs` is wrapped across lines, if two of its links
 * cannot be told apart once generated, or if a link remains in `schemaJson`
 * that `schemaTs` does not contain.
 */
export function restoreDocLinks(schemaJson: string, schemaTs: string): string {
  const sourceLinks = schemaTs.match(LINK) ?? [];
  const wrapped = sourceLinks.filter((link) => /[\r\n]/.test(link));
  if (wrapped.length > 0) {
    throw new Error(
      `Doc links must be written on one line, because the compiler ends a link at a line break: ${wrapped.join(", ")}`,
    );
  }
  const written = new Set(sourceLinks.map(inJson));

  // How each link with text can come out of the generator: target and text
  // joined, or separated by a space when the compiler cannot resolve the target.
  const generated = new Map<string, { source: string; parts: string }>();
  for (const link of sourceLinks) {
    const [, tag, target, text] = LINK_WITH_TEXT.exec(link) ?? [];
    if (!tag) continue;
    const parts = [tag, target, text].join("\n");
    for (const separator of ["", " "]) {
      const form = inJson(`{@${tag} ${target}${separator}${text}}`);
      if (form === inJson(link)) continue;
      const other = generated.get(form);
      if (written.has(form) || (other && other.parts !== parts)) {
        throw new Error(
          `Ambiguous doc links: ${link} is generated as ${form}, and so is another link in schema.ts.`,
        );
      }
      generated.set(form, { source: inJson(link), parts });
    }
  }

  const unknown = new Set<string>();
  const restored = schemaJson.replace(LINK, (link) => {
    if (written.has(link)) return link;
    const source = generated.get(link)?.source;
    if (source === undefined) unknown.add(link);
    return source ?? link;
  });
  if (unknown.size > 0) {
    throw new Error(
      `Doc links in the generated schema that are not in schema.ts: ${[...unknown].join(", ")}`,
    );
  }
  return restored;
}
