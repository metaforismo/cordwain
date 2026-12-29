/** What the compiled styles of the kit call, in place of the general runtime: tables as they are, read by `look.ts`. */
import type { NativeStyleValue, RawDynVal, RawTokenBinding } from "../native/table";

export type Style = Record<string, NativeStyleValue>;
interface Branch {
  readonly s?: Style;
  readonly light?: Style;
  readonly dark?: Style;
  readonly tok?: Readonly<Record<string, RawTokenBinding>>;
  readonly dyn?: Readonly<Record<string, RawDynVal>>;
  readonly props?: Readonly<Record<string, NativeStyleValue>>;
}
export interface Entry extends Branch {
  readonly rules?: readonly (Branch & { readonly c: readonly string[] })[];
}
/** What a `baseStyle` of the kit is once compiled. */
export interface Compiled {
  readonly __cw: Entry;
}

export const createTable = <T extends Record<string, Entry>>(table: T): T => table;
export const resolveProps = (entry: Entry): Compiled => ({ __cw: entry });
