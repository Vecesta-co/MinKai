import { FakeEventSource } from './fake-event-source';

/** jsdom lacks a few APIs that cmdk/sonner/Radix touch; stub them once. */
export function stubDomApis(): void {
  if (!window.EventSource) {
    window.EventSource = FakeEventSource as unknown as typeof EventSource;
  }
  if (!window.matchMedia) {
    window.matchMedia = (query: string): MediaQueryList =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => undefined,
        removeListener: () => undefined,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList;
  }
  if (!window.ResizeObserver) {
    window.ResizeObserver = class {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    };
  }
  if (!Element.prototype.scrollIntoView) {
    Element.prototype.scrollIntoView = () => undefined;
  }
  // jsdom logs a not-implemented error the first time React Flow's minimap asks
  // for a canvas context. Returning null keeps the test output readable; the
  // minimap still renders its SVG nodes.
  HTMLCanvasElement.prototype.getContext = (() =>
    null) as typeof HTMLCanvasElement.prototype.getContext;
}
