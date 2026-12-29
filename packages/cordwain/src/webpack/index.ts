/**
 * Webpack loader and plugin for Cordwain (implemented in step 3).
 */
export interface WebpackOptions {
  readonly fileName?: string;
}

export class CordwainWebpackPlugin {
  constructor(readonly options: WebpackOptions = {}) {}
  apply(_compiler: unknown): void {}
}

export default CordwainWebpackPlugin;
