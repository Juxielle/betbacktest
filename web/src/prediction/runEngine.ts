import type { AutomaticRequest, AutomaticPlan, EngineRequest, EngineReply, ModelTestRequest } from "./request";
import type { Decision, Guarded } from "./prudence";

export function runEngine(request: Guarded): Promise<Decision>;
export function runEngine(request: EngineRequest | ModelTestRequest): Promise<string[][]>;
export function runEngine(request: AutomaticRequest): Promise<AutomaticPlan>;
export function runEngine(request: EngineRequest | ModelTestRequest | AutomaticRequest): Promise<string[][] | AutomaticPlan> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../../engine/play.worker.ts", import.meta.url), { type: "module" });
    const timeout = window.setTimeout(() => finish({ error: "Calcul trop long. Réduisez la sélection de matchs." }), 60000);
    function finish(reply: EngineReply) {
      window.clearTimeout(timeout);
      worker.terminate();
      if ("error" in reply) reject(Error(reply.error));
      else resolve("plan" in reply ? reply.plan : reply.tickets);
    }
    worker.onmessage = (event: MessageEvent<EngineReply>) => finish(event.data);
    worker.onerror = () => finish({ error: "Impossible de charger le moteur de génération." });
    worker.postMessage(request);
  });
}
