import { build } from "esbuild";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";

// One document, no external assets. A reviewer can try it from a local file.
async function bundle(file) {
  const result = await build({
    entryPoints: [file],
    bundle: true,
    write: false,
    minify: true,
    charset: "utf8",
    target: ["es2022"],
    legalComments: "none",
  });
  if (result.outputFiles.length !== 1) throw new Error("Expected a single output");
  return result.outputFiles[0].text.trim();
}

const script = await bundle("src/main.ts");
const style = await bundle("src/viewer.css");
// Normalize checkout-dependent line endings for a reproducible artifact.
const template = (await readFile("template.html", "utf8")).replace(/\r\n?/g, "\n");
const hash = (text) => "'sha256-" + createHash("sha256").update(text).digest("base64") + "'";
const policy = [
  "default-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "img-src data:",
  "script-src " + hash(script),
  "style-src " + hash(style),
].join("; ");

if (/<\/script/i.test(script) || /<\/style/i.test(style)) {
  throw new Error("Bundle contains an unexpected end tag");
}
const html = template
  .replace("INLINE_POLICY", () => policy)
  .replace("<!-- INLINE_STYLE -->", () => "<style>" + style + "</style>")
  .replace("<!-- INLINE_SCRIPT -->", () => "<script>" + script + "</script>");
if (/INLINE_(STYLE|SCRIPT|POLICY)/.test(html)) throw new Error("Template was not filled");
await mkdir("dist", { recursive: true });
await writeFile("dist/index.html", html);
console.log("dist/index.html", Buffer.byteLength(html), "bytes");
