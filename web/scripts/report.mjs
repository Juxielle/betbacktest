import { rolldown } from "rolldown";

const build = await rolldown({ input: "scripts/report.ts", platform: "node" });
await build.write({ file: "node_modules/.cache/model-replay/report.cjs", format: "cjs" });
await build.close();
await import("../node_modules/.cache/model-replay/report.cjs");
