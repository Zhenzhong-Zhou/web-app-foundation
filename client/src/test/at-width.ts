import { vi } from 'vitest';

/**
 * The window as `width` px wide for MUI's media queries, a phone's 390
 * among them (useCards); undone after the test by `vi.unstubAllGlobals`.
 */
export function atWidth(width: number) {
  vi.stubGlobal('matchMedia', (query: string) => {
    const min = /min-width:\s*([\d.]+)px/.exec(query);
    const max = /max-width:\s*([\d.]+)px/.exec(query);
    return {
      matches:
        (!min || width >= Number(min[1])) && (!max || width <= Number(max[1])),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };
  });
}
