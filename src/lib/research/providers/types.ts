import type { Evidence } from "@/lib/types";

export interface BrandQuery {
  name: string; // what we call the brand ("zomato")
  domain?: string; // its official site when known ("zomato.com"), used to check we found the right company
}

/**
 * A research source. Adding a new one means writing one of these and listing it in ./index.ts.
 * - available(): false when its API key isn't configured (it's then reported as skipped, never faked)
 * - fallbackOnly: true for sources that cost money per call; they only run when the homepage can't be read
 */
export interface Provider {
  id: string;
  label: string;
  fallbackOnly: boolean;
  available(): boolean;
  research(q: BrandQuery): Promise<Evidence[]>;
}
