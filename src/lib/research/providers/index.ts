import { wikipedia } from "./wikipedia";
import { geminiSearch } from "./geminiSearch";
import { brave, tavily } from "./webSearch";
import type { Provider } from "./types";

// every research source, in the order results are shown. add a new adapter here.
export const PROVIDERS: Provider[] = [wikipedia, geminiSearch, tavily, brave];

export type { Provider, BrandQuery } from "./types";
