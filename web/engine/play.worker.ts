import { play } from "./play";
import type { EngineRequest, EngineReply } from "../src/prediction/request";

self.onmessage = (event: MessageEvent<EngineRequest>) => {
  let reply: EngineReply;
  try {
    reply = { tickets: play(event.data) };
  } catch (error) {
    reply = { error: error instanceof Error ? error.message : "Génération impossible." };
  }
  self.postMessage(reply);
};
