import { automaticPlan, play } from "./play";
import type { AutomaticRequest, EngineRequest, EngineReply } from "../src/prediction/request";

self.onmessage = (event: MessageEvent<EngineRequest | AutomaticRequest>) => {
  let reply: EngineReply;
  try {
    reply = "budget" in event.data ? { plan: automaticPlan(event.data) } : { tickets: play(event.data) };
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : "Génération impossible." };
  }
  self.postMessage(reply);
};
