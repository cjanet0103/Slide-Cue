// Copies the on-device speech engine (sherpa-onnx, Apache-2.0) from node_modules to public/speech-engine.
// The npm package is built for Node: outside Node it throws, and it reads files from disk. In the browser
// we keep the engine's own in-memory files, with a small stand-in for Node's path module. Runs before `dev` and `build`; the output isn't committed.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const from = dirname(createRequire(import.meta.url).resolve("sherpa-onnx"));
const to = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "speech-engine");
mkdirSync(to, { recursive: true });

// Only simple absolute paths such as /tokens.txt or /dev/tty are used.
const nodePath = `(() => {
  const clean = (p) => {
    const out = [];
    for (const s of p.split("/")) if (s === "..") out.pop(); else if (s && s !== ".") out.push(s);
    return (p.startsWith("/") ? "/" : "") + out.join("/") || ".";
  };
  const resolve = (...ps) => clean("/" + ps.slice(Math.max(0, ps.findLastIndex((p) => p.startsWith("/")))).join("/"));
  return {
    isAbsolute: (p) => p.startsWith("/"),
    normalize: clean,
    dirname: (p) => clean(p).replace(/\\/?[^/]*$/, "") || (p.startsWith("/") ? "/" : "."),
    basename: (p) => clean(p).split("/").pop(),
    join: (...ps) => clean(ps.filter(Boolean).join("/")),
    posix: {
      resolve,
      relative: (from, to) => {
        const a = resolve(from).split("/").filter(Boolean), b = resolve(to).split("/").filter(Boolean);
        while (a.length && a[0] === b[0]) a.shift(), b.shift();
        return [...a.map(() => ".."), ...b].join("/");
      },
    },
  };
})()`;

let engine = readFileSync(join(from, "sherpa-onnx-wasm-nodejs.js"), "utf8");
for (const [find, put] of [
  ['if(!ENVIRONMENT_IS_NODE){throw new Error("NODERAWFS is currently only supported on Node.js environment.")}', ""],
  ['require("path")', nodePath],
  ["for(var _key in NODERAWFS)", "for(var _key in ENVIRONMENT_IS_NODE?NODERAWFS:{})"],
]) {
  // A new package version may differ: fail the build rather than ship a broken engine.
  if (engine.split(find).length !== 2) throw new Error(`sherpa-onnx changed; update scripts/copy-speech-engine.mjs (${find.slice(0, 40)})`);
  engine = engine.replace(find, () => put);
}
writeFileSync(join(to, "engine.js"), `${engine}\nexport default Module;\n`);
writeFileSync(join(to, "asr.js"), `${readFileSync(join(from, "sherpa-onnx-asr.js"), "utf8")}\nexport { createOnlineRecognizer };\n`);
copyFileSync(join(from, "sherpa-onnx-wasm-nodejs.wasm"), join(to, "engine.wasm"));
