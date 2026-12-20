import { parseTrace } from "../engine/trace.ts";
import captions from "./captions.json" with { type: "json" };
import brut from "./trace.json" with { type: "json" };

export { captions };
export const loadTrace = () => parseTrace(brut);
