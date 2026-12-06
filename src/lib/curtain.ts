// The slam: two halves close along the jagged edge, the page changes behind them, then they split open.
// Anything can ask for it; the <Curtain /> in the root layout performs it and survives the navigation.
export function enter(href: string) {
  window.dispatchEvent(new CustomEvent("ebe:curtain", { detail: { href } }));
}
