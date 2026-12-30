import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { rolldown } from "rolldown";

const archive = "../backend/storage/app/private/training";
const cache = "node_modules/.cache/model-replay";
const target = resolve(cache, "replay.cjs");
if (isMainThread) {
  mkdirSync(cache, { recursive: true });
  const build = await rolldown({ input: "scripts/season.ts", platform: "node" });
  await build.write({ file: target, format: "cjs" });
  await build.close();
  const files = readdirSync(archive).filter(f => f.endsWith(".json")).sort();
  const start = Date.now();
  let completed = 0;
  const pool = Math.min(6, availableParallelism(), files.length);
  await Promise.all(Array.from({ length: pool }, (_, i) => new Promise((ok, fail) => {
    const worker = new Worker(new URL(import.meta.url), { workerData: files.filter((_, j) => j % pool === i) });
    worker.on("message", ({ file, n, errors }) => {
      console.log(++completed, files.length, file, n, errors, Math.round((Date.now() - start) / 1000));
    });
    worker.on("error", fail);
    worker.on("exit", code => code ? fail(Error("Replay failed")) : ok());
  })));
} else {
  const { replay } = createRequire(import.meta.url)(target);
  for (const file of workerData) {
    const result = replay(JSON.parse(readFileSync(archive + "/" + file, "utf8")));
    writeFileSync(cache + "/" + file, JSON.stringify(result));
    parentPort.postMessage({ file, n: result.length, errors: result.reduce((s, r) => s + Object.keys(r.errors).length, 0) });
  }
}
