import type { Match, Single } from './types'
import type { MarketScenario } from './scoring'
export interface HistoricalMatch { match:Match; result:Single; status?:'final'|'scheduled'|'cancelled'|'abandoned'; finalAt?:string; goals?:{home:number;away:number}; observedAt?:string; scenarios?:MarketScenario[] }
