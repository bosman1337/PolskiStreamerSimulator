/**
 * jsdom has no layout, so it has no ResizeObserver; Radix measures the hidden input
 * of a radio or a switch that sits inside a form with it. A browser has it; here it
 * only has to exist.
 */
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver ??= ResizeObserverStub;
