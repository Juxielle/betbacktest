import { automaticPlan, play } from "./play";
import type { AutomaticRequest, EngineRequest, EngineReply, ModelTestRequest } from "../src/prediction/request";
import { modelTestPlan } from "./modelTestPlan";
import { simulatePrudent } from "./prudentPlan";
import { simulateV2 } from "./metaV2";
import type { Guarded } from "../src/prediction/prudence";

self.onmessage = (event: MessageEvent<EngineRequest | ModelTestRequest | AutomaticRequest | Guarded>) => {
  let reply: EngineReply;
  try {
    const request = event.data;
    reply = "context" in request ? { plan: request.goal === "v2" ? simulateV2(request) : simulatePrudent(request) }
      : "budget" in request ? { plan: automaticPlan(request) }
      : { tickets: "goal" in request ? modelTestPlan(request) : play(request) };
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : "Génération impossible." };
  }
  self.postMessage(reply);
};
