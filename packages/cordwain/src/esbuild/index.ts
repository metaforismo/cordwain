/**
 * esbuild plugin for Cordwain (implemented in step 3).
 */
export interface EsbuildOptions {
  readonly outfile?: string;
}

export function cordwain(_options: EsbuildOptions = {}): { readonly name: string; setup(_build: unknown): void } {
  return { name: "cordwain", setup() {} };
}

export default cordwain;
