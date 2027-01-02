import { automaticPlan, play } from "./play";
import type { AutomaticRequest, EngineRequest, EngineReply, ModelTestRequest } from "../src/prediction/request";
import { modelTestPlan } from "./modelTestPlan";
import { prudentPlan, simulatePrudent } from "./prudentPlan";
import { metaV2, simulateV2 } from "./metaV2";
import type { Guarded } from "../src/prediction/prudence";

self.onmessage = (event: MessageEvent<EngineRequest | ModelTestRequest | AutomaticRequest | Guarded>) => {
  let reply: EngineReply;
  try {
    const request = event.data;
    // Saved pre-match tickets must pass the actual objective criteria.
    if ("context" in request && "live" in request && request.live) {
      reply = { plan: request.goal === "v2" ? metaV2(request) : prudentPlan(request) };
    } else reply = "context" in request ? { plan: request.goal === "v2" ? simulateV2(request) : simulatePrudent(request) }
      : "budget" in request ? { plan: automaticPlan(request) }
      : { tickets: "goal" in request ? modelTestPlan(request) : play(request) };
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : "Génération impossible." };
  }
  self.postMessage(reply);
};
