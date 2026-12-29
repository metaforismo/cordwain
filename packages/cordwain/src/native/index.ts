/**
 * Native runtime and style-table entry point.
 * Step 2 implements the React Native / host back end here.
 */
export interface NativeStyleTable {
  readonly target: "native" | "host";
  readonly entries: readonly unknown[];
}

export function createNativeStyleTable(entries: readonly unknown[] = []): NativeStyleTable {
  return { target: "native", entries: Object.freeze([...entries]) };
}
