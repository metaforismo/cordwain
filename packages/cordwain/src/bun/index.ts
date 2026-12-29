/**
 * Bun plugin for Cordwain (implemented in step 3).
 */
export interface BunOptions {
  readonly outfile?: string;
}

export function cordwain(_options: BunOptions = {}): { readonly name: string; setup(_build: unknown): void } {
  return { name: "cordwain", setup() {} };
}

export default cordwain;
