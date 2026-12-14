import { onRequestPost as __api_reactions_toggle_ts_onRequestPost } from "C:\\Users\\gonta\\clode_food\\apps\\web\\functions\\api\\reactions\\toggle.ts"
import { onRequestGet as __api_reactions__campaignId__ts_onRequestGet } from "C:\\Users\\gonta\\clode_food\\apps\\web\\functions\\api\\reactions\\[campaignId].ts"
import { onRequestGet as __api_ingest_ts_onRequestGet } from "C:\\Users\\gonta\\clode_food\\apps\\web\\functions\\api\\ingest.ts"
import { onRequestPost as __api_ingest_ts_onRequestPost } from "C:\\Users\\gonta\\clode_food\\apps\\web\\functions\\api\\ingest.ts"

export const routes = [
    {
      routePath: "/api/reactions/toggle",
      mountPath: "/api/reactions",
      method: "POST",
      middlewares: [],
      modules: [__api_reactions_toggle_ts_onRequestPost],
    },
  {
      routePath: "/api/reactions/:campaignId",
      mountPath: "/api/reactions",
      method: "GET",
      middlewares: [],
      modules: [__api_reactions__campaignId__ts_onRequestGet],
    },
  {
      routePath: "/api/ingest",
      mountPath: "/api",
      method: "GET",
      middlewares: [],
      modules: [__api_ingest_ts_onRequestGet],
    },
  {
      routePath: "/api/ingest",
      mountPath: "/api",
      method: "POST",
      middlewares: [],
      modules: [__api_ingest_ts_onRequestPost],
    },
  ]