import { automaticPlan, play } from "./play";
import type { AutomaticRequest, EngineRequest, EngineReply, ModelTestRequest } from "../src/prediction/request";
import { modelTestPlan } from "./modelTestPlan";

self.onmessage = (event: MessageEvent<EngineRequest | ModelTestRequest | AutomaticRequest>) => {
  let reply: EngineReply;
  try {
    const request = event.data;
    reply = "budget" in request ? { plan: automaticPlan(request) }
      : { tickets: "goal" in request ? modelTestPlan(request) : play(request) };
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : "Génération impossible." };
  }
  self.postMessage(reply);
};
