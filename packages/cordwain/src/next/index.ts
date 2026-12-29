/**
 * Next.js adapter for Cordwain: configures both Webpack (loader + plugin) and Turbopack (loader rule + aliases).
 */
import type { Config } from "../style/config";
import { CompilerSession } from "../compiler/session";
import { CordwainWebpackPlugin, loaderPath, virtualAliases, type WebpackOptions } from "../webpack";

export interface NextOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly sources?: readonly string[];
  readonly fileName?: string;
  /** CSS output path written by the loader under Turbopack. */
  readonly outputCSS?: string;
  readonly tokens?: boolean;
  readonly wasmPath?: string;
}

export interface NextWebpackConfig {
  resolve?: { alias?: Record<string, string | false | string[]> };
  module?: { rules?: unknown[] };
  plugins?: unknown[];
}

export interface NextConfigLike {
  webpack?: (config: NextWebpackConfig, context: { readonly dev?: boolean; readonly isServer?: boolean }) => NextWebpackConfig;
  turbopack?: {
    resolveAlias?: Record<string, string>;
    rules?: Record<string, { readonly loaders: readonly { readonly loader: string; readonly options?: Record<string, unknown> }[] }>;
  };
  [key: string]: unknown;
}

export function withCordwain<T extends NextConfigLike>(nextConfig: T = {} as T, options: NextOptions = {}): T & {
  readonly webpack: NonNullable<NextConfigLike["webpack"]>;
  readonly turbopack: NonNullable<NextConfigLike["turbopack"]>;
  readonly _cordwainSession?: CompilerSession;
} {
  const session = new CompilerSession({
    config: options.config,
    configFile: options.configFile,
    sources: options.sources,
    tokens: options.tokens ?? true,
    wasmPath: options.wasmPath,
  });
  const webpackOptions: WebpackOptions = {
    config: options.config,
    configFile: options.configFile,
    sources: options.sources,
    fileName: options.fileName ?? "static/css/cordwain.css",
    outputCSS: options.outputCSS,
    tokens: options.tokens ?? true,
    session,
    wasmPath: options.wasmPath,
  };
  const plugin = new CordwainWebpackPlugin(webpackOptions);
  const aliases = virtualAliases();

  const prevWebpack = nextConfig.webpack;
  const turbopackLoaderOptions: Record<string, unknown> = {
    ...(options.configFile ? { configFile: options.configFile } : {}),
    ...(options.sources ? { sources: options.sources } : {}),
    ...(options.outputCSS ? { outputCSS: options.outputCSS } : {}),
    ...(options.tokens !== undefined ? { tokens: options.tokens } : {}),
  };

  return {
    ...nextConfig,
    turbopack: {
      ...nextConfig.turbopack,
      resolveAlias: {
        ...aliases,
        ...(nextConfig.turbopack?.resolveAlias ?? {}),
      },
      rules: {
        ...(nextConfig.turbopack?.rules ?? {}),
        "*.{ts,tsx,js,jsx,mts,mjs}": {
          loaders: [
            {
              loader: loaderPath,
              options: turbopackLoaderOptions,
            },
          ],
        },
      },
    },
    webpack(config: NextWebpackConfig, context: { readonly dev?: boolean; readonly isServer?: boolean }) {
      config.resolve ??= {};
      config.resolve.alias = {
        ...(config.resolve.alias ?? {}),
        ...aliases,
      };
      config.module ??= {};
      config.module.rules ??= [];
      config.module.rules.push({
        test: /\.[mc]?[jt]sx?$/,
        exclude: /node_modules/,
        use: [
          {
            loader: loaderPath,
            options: { ...webpackOptions, dev: Boolean(context?.dev), session },
          },
        ],
      });
      config.plugins ??= [];
      config.plugins.push(plugin);
      return prevWebpack ? prevWebpack(config, context) : config;
    },
    _cordwainSession: session,
  };
}

export default withCordwain;
