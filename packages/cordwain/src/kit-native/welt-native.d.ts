// The part of `welt/native` the kit uses. Welt is looked up by the app, never a dependency of Cordwain.
// `tsconfig.json` points "welt/native" here.
import type { ComponentType, ReactNode } from "react";

type Props = Readonly<Record<string, unknown>> & { readonly children?: ReactNode };
export const View: ComponentType<Props>;
export const Text: ComponentType<Props>;
export const Pressable: ComponentType<Props>;
export const TextField: ComponentType<Props>;
export const TextArea: ComponentType<Props>;
export const Scroll: ComponentType<Props>;
export const Image: ComponentType<Props>;
export const Switch: ComponentType<Props>;
export const ProgressView: ComponentType<Props>;
export function getNativeEnvironment(): WeltEnvironment;
export function useNativeEnvironment(): WeltEnvironment;
export interface WeltEnvironment {
  readonly platform: string;
  readonly colorScheme: "light" | "dark";
  readonly fontScale: number;
  readonly reduceMotion: boolean;
  readonly highContrast: boolean;
  readonly isRTL: boolean;
  readonly keyboardHeight: number;
  readonly safeArea: { readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  readonly window: { readonly width: number; readonly height: number };
}
