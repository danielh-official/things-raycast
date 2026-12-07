// Minimal stand-in for @raycast/api. Icon/Color members resolve to their own
// names so tests can assert on them; extend as more of the API is exercised.
const names = (): Record<string, string> =>
  new Proxy({} as Record<string, string>, { get: (_target, key) => String(key) });

export const Icon = names();
export const Color = names();
export const AI = { ask: async (_prompt: string) => '' };
export type Image = { ImageLike: unknown };
