import type { EngineRequest, EngineReply } from "./request";

export function runEngine(request: EngineRequest): Promise<string[][]> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../../engine/play.worker.ts", import.meta.url), { type: "module" });
    const timeout = window.setTimeout(() => finish({ error: "Calcul trop long. Réduisez le nombre de tickets ou de matchs." }), 60000);
    function finish(reply: EngineReply) {
      window.clearTimeout(timeout);
      worker.terminate();
      if ("error" in reply) reject(Error(reply.error));
      else resolve(reply.tickets);
    }
    worker.onmessage = (event: MessageEvent<EngineReply>) => finish(event.data);
    worker.onerror = () => finish({ error: "Impossible de charger le moteur de génération." });
    worker.postMessage(request);
  });
}
