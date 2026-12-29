/**
 * Next.js adapter for Cordwain:
 * - Configures both Webpack (client + server/RSC builds sharing one CSS session) and Turbopack (loader rules + aliases).
 * - React Server Components: `style()` compiles to pure `className` and stateless helpers (`helpers.ts`)
 *   with zero `"use client"`, zero DOM/insert runtime, and zero client bundle code, while emitting all RSC CSS rules.
 */
import type { Config } from "../style/config";
import { CompilerSession } from "../compiler/session";
import { CordwainWebpackPlugin, loaderPath, virtualAliases, type WebpackOptions } from "../webpack";

export interface NextOptions {
  readonly config?: Config;
  readonly configFile?: string;
  readonly sources?: readonly string[];
  readonly fileName?: string;
  /** CSS output path written by the loader under Turbopack / Server Components. */
  readonly outputCSS?: string;
  readonly tokens?: boolean;
  readonly wasmPath?: string;
}

export interface NextWebpackConfig {
  resolve?: { alias?: Record<string, string | false | string[]> };
  module?: { rules?: unknown[] };
  plugins?: unknown[];
}

export interface NextTurboConfig {
  resolveAlias?: Record<string, string>;
  rules?: Record<string, { readonly loaders: readonly { readonly loader: string; readonly options?: Record<string, unknown> }[] }>;
}

export interface NextConfigLike {
  webpack?: (config: NextWebpackConfig, context: { readonly dev?: boolean; readonly isServer?: boolean; readonly nextRuntime?: string }) => NextWebpackConfig;
  turbopack?: NextTurboConfig;
  experimental?: {
    turbo?: NextTurboConfig;
    [key: string]: unknown;
  };
  [key: string]: unknown;
}

export function withCordwain<T extends NextConfigLike>(nextConfig: T = {} as T, options: NextOptions = {}): T & {
  readonly webpack: NonNullable<NextConfigLike["webpack"]>;
  readonly turbopack: NextTurboConfig;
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
  // Turbopack loader options must stay JSON-serializable; `rsc: true` ensures files without `"use client"`
  // never receive client DOM `insert.ts` injection under Turbopack dev or prod!
  const turbopackLoaderOptions: Record<string, unknown> = {
    rsc: true,
    ...(options.configFile ? { configFile: options.configFile } : {}),
    ...(options.sources ? { sources: options.sources } : {}),
    ...(options.outputCSS ? { outputCSS: options.outputCSS } : {}),
    ...(options.tokens !== undefined ? { tokens: options.tokens } : {}),
  };

  const turboBlock: NextTurboConfig = {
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
  };

  return {
    ...nextConfig,
    turbopack: turboBlock,
    webpack(config: NextWebpackConfig, context: { readonly dev?: boolean; readonly isServer?: boolean; readonly nextRuntime?: string }) {
      const isServer = Boolean(context?.isServer);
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
            options: {
              ...webpackOptions,
              // Never inject client-only DOM CSS runtime into server / RSC bundles.
              dev: isServer ? false : Boolean(context?.dev),
              isServer,
              rsc: isServer,
              session,
            },
          },
        ],
      });
      // Emit collected CSS (including all Server Component atoms!) into client assets, and also update outputCSS if configured.
      if (!isServer || options.outputCSS) {
        config.plugins ??= [];
        config.plugins.push(plugin);
      }
      return prevWebpack ? prevWebpack(config, context) : config;
    },
    _cordwainSession: session,
  };
}

export default withCordwain;
