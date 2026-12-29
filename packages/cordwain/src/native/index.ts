/**
 * Cordwain native runtime for React Native 0.8x (New Architecture) and Welt's phone host.
 * - Frozen `StyleSheet`-shaped style tables with slots (`createTable`, `resolveStyle`, `resolveProps`, `resolveStateStyle`, `mergeNative`).
 * - Single-subscription reactive environment (`useEnv`, `connectReactNative`, `updateNativeEnv`, `getNativeEnv`).
 * - Themes (`Theme`, `setTheme`, `useTheme`, `registerThemes`, `setHostThemeDriver`).
 * - Interaction gaps filled (`Group`, `PeerScope`, `Container`, `useInteractiveState`).
 * - Motion (`springFromDurationBounce`, `parseTransition`, `InterruptibleMotionValue`, `useTransitionValue`, `Presence`, `usePresence`, `registerAnimated`).
 * - Host binary tables (`decodeHostBundle`, `registerHostBundle`, `HostStyleEngine`, `defaultHostEngine`, `hostStyle`).
 */
export {
  formatRgba,
  mixOklch,
  mixSrgb,
  packRgba32,
  parseBoxShadow,
  parseColor,
  resolveColorString,
  resolveGradientString,
  resolveScaleToken,
  type BoxShadowValue,
  type Rgba,
  type TokenLookup,
} from "./color";

export {
  ContainerWidthContext,
  DEP_CONTRAST,
  DEP_GROUP,
  DEP_ORIENTATION,
  DEP_PEER,
  DEP_REDUCED,
  DEP_RTL,
  DEP_SCHEME,
  DEP_SIZE,
  DEP_STATE,
  DEP_TEXT_SIZE,
  DEP_THEME,
  DEP_TOUCH,
  GroupContext,
  PeerContext,
  ThemeContext,
  connectReactNative,
  getNativeEnv,
  nativeEnvStore,
  updateNativeEnv,
  useEnv,
  type GroupState,
  type HostThemeDriver,
  type NativeEnv,
  type NativePlatform,
  type PeerState,
  type ReactNativeEnvBindings,
  type ThemeContextValue,
} from "./env";

export {
  createTable,
  depsOf,
  evaluateNativeProps,
  matchCondition,
  mergeEntries,
  mergeNative,
  registerStyleSheet,
  resolveProps,
  resolveStateStyle,
  resolveStyle,
  useNativeStyle,
  type FrozenCondRule,
  type FrozenTableEntry,
  type InteractionState,
  type MergeableNativeInput,
  type NativeBundle,
  type NativeDescriptor,
  type NativeStyleProps,
  type NativeStyleValue,
  type RNStyle,
  type RawCondRule,
  type RawDynVal,
  type RawSlotSpec,
  type RawTableEntry,
  type RawTokenBinding,
  type SlottedEntry,
  type StyleSheetLike,
} from "./table";

export {
  Theme,
  getThemeId,
  registerThemes,
  setHostThemeDriver,
  setTheme,
  useTheme,
  type NativeThemeProps,
} from "./theme";

export {
  Container,
  Group,
  PeerScope,
  useInteractiveState,
  type ContainerProps,
  type GroupProps,
  type InteractiveEventHandlers,
  type PeerController,
  type PeerScopeProps,
} from "./interaction";

export {
  InterruptibleMotionValue,
  NATIVE_DRIVER_PROPERTIES,
  Presence,
  canUseNativeDriver,
  createFallbackAnimated,
  getAnimated,
  getMotionDriver,
  registerMotionDriver,
  type MotionDriver,
  type MotionDriverProps,
  parseTransition,
  registerAnimated,
  springFromDurationBounce,
  usePresence,
  useTransitionValue,
  type AnimatedModuleLike,
  type AnimatedSpringConfig,
  type AnimatedTimingConfig,
  type AnimatedValueLike,
  type CompositeAnimationLike,
  type PresenceContextValue,
  type PresenceProps,
  type RecordedAnimationCall,
  type SpringPhysics,
  type TransitionConfig,
  type TransitionInput,
} from "./motion";

export {
  CWHT_MAGIC,
  CWHT_VERSION,
  HOST_ENV_ANDROID,
  HOST_ENV_CONTRAST,
  HOST_ENV_DARK,
  HOST_ENV_IOS,
  HOST_ENV_LANDSCAPE,
  HOST_ENV_LIGHT,
  HOST_ENV_PORTRAIT,
  HOST_ENV_REDUCED,
  HOST_ENV_RTL,
  HOST_ENV_TOUCH,
  HOST_STATE_CHECKED,
  HOST_STATE_DISABLED,
  HOST_STATE_ENTER,
  HOST_STATE_FOCUS,
  HOST_STATE_GROUP_HOVER,
  HOST_STATE_HOVER,
  HOST_STATE_INVALID,
  HOST_STATE_OPEN,
  HOST_STATE_PEER_CHECKED,
  HOST_STATE_PEER_FOCUS,
  HOST_STATE_PEER_HOVER,
  HOST_STATE_PRESS,
  HOST_STATE_SELECTED,
  HOST_STATE_WITHIN,
  HOST_TABLE_FLAG_HAS_MOTION,
  HOST_TABLE_FLAG_MIN_H_SCALES,
  HostStyleEngine,
  THEME_ANY,
  decodeBase64,
  decodeHostBundle,
  defaultHostEngine,
  hostStyle,
  registerHostBundle,
  type DecodedHostBundle,
  type DecodedHostRecord,
  type DecodedHostTable,
  type DecodedHostTheme,
  type DecodedHostVariant,
  type HostEvalQuery,
} from "./host-runtime";

/** Backwards-compatible helper preserved from step 1 stub. */
export interface NativeStyleTable {
  readonly target: "native" | "host";
  readonly entries: readonly unknown[];
}

export function createNativeStyleTable(entries: readonly unknown[] = []): NativeStyleTable {
  return { target: "native", entries: Object.freeze([...entries]) };
}
