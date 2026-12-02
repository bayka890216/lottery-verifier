import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { draw } from "./packages/draw-core/index.js";
const { input, expected } = JSON.parse(await readFile(new URL("./example.json", import.meta.url), "utf8"));
const { commitment, winners, resultHash } = draw(input);
assert.deepEqual({ commitment, winners, resultHash }, expected);
console.log(JSON.stringify({ commitment, winners, resultHash }, null, 2));
