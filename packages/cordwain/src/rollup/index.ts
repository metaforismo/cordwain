/**
 * Rollup plugin for Cordwain (implemented in step 3).
 */
export interface RollupOptions {
  readonly fileName?: string;
}

export function cordwain(_options: RollupOptions = {}): { readonly name: string } {
  return { name: "cordwain" };
}

export default cordwain;
