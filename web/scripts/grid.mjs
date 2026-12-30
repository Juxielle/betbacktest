import { readFileSync, mkdirSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import { createRequire } from "node:module";
import { rolldown } from "rolldown";
import { createHash } from "node:crypto";
import { publish } from "./publish-grid.mjs";

const read = file => JSON.parse(readFileSync(file, "utf8"));
const report = read("public/model-report.json");
const root = "node_modules/.cache/grid";
const bundle = root + "/engine.cjs";
const configs = [2,5,8,10,15,18,20].flatMap(size => [2,4,6,8,10].map(count => ({size,count})));
const archive = "../backend/storage/app/private/training/";
const require = createRequire(import.meta.url);
if (isMainThread) {
  mkdirSync(root, {recursive:true});
  const build = await rolldown({ input:"scripts/grid.ts", platform:"node" });
  await build.write({file:bundle, format:"cjs"});
  await build.close();
  const { models } = require("../" + bundle);
  const hash = createHash("sha256").update(readFileSync(bundle)).update(JSON.stringify(report));
  for (const s of report.seasons) hash.update(readFileSync(archive+s.competition+"_"+s.season+".json"));
  const directory = root+"/"+hash.digest("hex").slice(0,16);
  mkdirSync(directory, {recursive:true});
  writeFileSync(root+"/active.json", JSON.stringify({directory, models, configs}));
  // Interleave competitions and seasons. Every group is tested independently.
  const seasons = [...report.seasons].sort((a,b) => b.end.localeCompare(a.end));
  const queues = new Map();
  for (const s of seasons) {
    if (!queues.has(s.competition)) queues.set(s.competition, []);
    queues.get(s.competition).push(s);
  }
  const order = [...queues.keys()].sort((a,b) => Number(b==="Premier_League")-Number(a==="Premier_League"));
  const jobs = [];
  for(let i=0;i<Math.max(...seasons.map(s=>s.batches));i++)
    for(let j=0;j<seasons.length;j++) for(const competition of order) {
      const season=queues.get(competition)[j];
      if(season && i<season.batches) jobs.push({season,i});
    }
  const workers = Array.from({length:Math.min(6,Math.max(1,availableParallelism()-1))},
    () => new Worker(new URL(import.meta.url)));
  function run(worker, task) {
    return new Promise((resolve,reject) => {
      const failed = error => { worker.off("message",done); reject(error); };
      const done = data => { worker.off("error",failed); resolve(data); };
      worker.once("message",done);
      worker.once("error",failed);
      worker.postMessage(task);
    });
  }
  const start = Date.now();
  try {
    publish(report,models,configs,null,null,null,directory);
    for(const [index,{season,i}] of jobs.entries()) {
      const file = season.competition+"_"+season.season;
      const destination = directory+"/"+file+"_"+i+".json";
      if(existsSync(destination)) continue;
      const pending = configs.slice();
      const partial = destination+".partial";
      const data = existsSync(partial) ? read(partial) : {};
      await Promise.all(workers.map(async worker=>{
        while(pending.length) {
          const {count,size} = pending.shift();
          const key = count+"-"+size;
          if(data[key]) continue;
          const result=await run(worker,{file,i,count,size,label:season.label});
          data[key]=result;
          writeFileSync(partial+".tmp",JSON.stringify(data));
          renameSync(partial+".tmp",partial);
          console.log(index+1,jobs.length,file,i,key,Object.keys(result.errors).length,Math.round((Date.now()-start)/1000));
        }
      }));
      renameSync(partial,destination);
      publish(report,models,configs,season,i,data,directory);
    }
  } finally {
    await Promise.all(workers.map(w=>w.terminate()));
  }
} else {
  const {prepareSeason,simulate}=require("../"+bundle);
  let current, batches;
  parentPort.on("message",({file,i,count,size,label})=>{
    if(current!==file) {
      batches=prepareSeason(read(archive+file+".json"));
      current=file;
    }
    parentPort.postMessage(simulate(batches[i], report, label, count, size));
  });
}
