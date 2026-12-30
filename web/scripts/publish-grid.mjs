import { readFileSync, readdirSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const read = file => JSON.parse(readFileSync(file,"utf8"));
const root = "public/model-grid/";
const seen = new Set();
const tables = new Map();
function save(file, content) {
  const path = root+file;
  const temp = path+"."+process.pid+".tmp";
  writeFileSync(temp,content);
  renameSync(temp,path);
}
const fields = ["tickets","won","refunded","returned","hits","decided","profitable","covered"];
function add(table,id,row) {
  const out = table[id] ??= {};
  for(const field of fields) out[field]=(out[field]??0)+row[field];
}
const percent = (x,n) => n ? (100*x/n).toFixed(3).replace(".",",") : "";
const money = cents => (cents/100).toFixed(2).replace(".",",");
export function publish(report,models,configs,season,i,data,directory) {
  mkdirSync(root,{recursive:true});
  const sources = new Map(report.seasons.map(s=>[s.competition+"_"+s.season,s]));
  const totalGroups = report.seasons.reduce((n,s)=>n+s.batches,0);
  const stakeCents = report.stakeCents;
  function include(file, s, index, group) {
    if(seen.has(file)) return;
    const matches = Math.floor((index+1)*s.matches/s.batches)-Math.floor(index*s.matches/s.batches);
    for(const {count,size} of configs) {
      const key = count+"-"+size;
      if(!tables.has(key)) tables.set(key,{seasons:new Map(),totals:{}});
      const table = tables.get(key);
      const name = s.competition+"_"+s.season;
      if(!table.seasons.has(name)) table.seasons.set(name,{...s,batches:0,matches:0,results:{}});
      const part = table.seasons.get(name);
      part.batches++;
      part.matches+=matches;
      for(const {id} of models) {
        const row = group[key].results[id];
        add(part.results,id,row);
        add(table.totals,id,row);
      }
    }
    seen.add(file);
  }
  if(!seen.size) {
    for(const file of readdirSync(directory)) {
      const m = file.match(/^(.+)_(\d+)\.json$/);
      if(m) include(file,sources.get(m[1]),Number(m[2]),read(directory+"/"+file));
    }
  } else if(season) include(season.competition+"_"+season.season+"_"+i+".json",season,i,data);
  if(!seen.size) return;
  const csv = ["Modèle;ID;Tickets par simulation;Matchs par ticket;Groupes évalués;Simulations générées;Lots non générés;Tickets générés;Tickets gagnés;Remboursés;Mise totale;Retour;Net;ROI (%);Tickets gagnés (%);Paris justes (%);Simulations avec gain sur un ticket (%);Simulations bénéficiaires (%)"];
  const progress = {processed:seen.size,totalGroups,updated:new Date().toISOString()};
  for(const {count,size} of configs) {
    const key = count+"-"+size;
    const {seasons,totals} = tables.get(key);
    save(key+".json",JSON.stringify({stakeCents,size,ticketCount:count,...progress,seasons:[...seasons.values()]}));
    for(const {id,name} of models) {
      const r=totals[id], n=r.tickets/count, spent=r.tickets*stakeCents;
      csv.push(['"'+name.replaceAll('"','""')+'"',id,count,size,seen.size,n,seen.size-n,r.tickets,r.won,r.refunded,
        money(spent),money(r.returned),money(r.returned-spent),percent(r.returned-spent,spent),
        percent(r.won,r.tickets),percent(r.hits,r.decided),percent(r.covered,n),percent(r.profitable,n)].join(";"));
    }
  }
  save("results.csv","\uFEFF"+csv.join("\r\n"));
  save("index.json",JSON.stringify(progress));
}

if(process.argv[1]===fileURLToPath(import.meta.url)) {
  const a=read("node_modules/.cache/grid/active.json");
  publish(read("public/model-report.json"),a.models,a.configs,null,null,null,a.directory);
}
