/**
 * Next.js plugin for Cordwain (webpack and Turbopack, implemented in step 3).
 */
export interface NextOptions {
  readonly fileName?: string;
}

export function withCordwain<T extends Record<string, unknown>>(nextConfig: T = {} as T, _options: NextOptions = {}): T {
  return nextConfig;
}

export default withCordwain;
