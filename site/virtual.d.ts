declare module "virtual:docs" {
  const pages: readonly import("./tools/pages").PageData[];
  export default pages;
}
declare module "virtual:docs-index" {
  const index: {
    readonly groups: readonly { readonly file: string; readonly name: string; readonly pages: readonly { readonly name: string; readonly slug: string; readonly doc: string }[] }[];
    readonly words: readonly (readonly [slug: string, name: string, what: string])[];
  };
  export default index;
}
declare module "*.md?raw" {
  const text: string;
  export default text;
}
interface ImportMeta {
  glob<T>(pattern: string): Readonly<Record<string, () => Promise<T>>>;
}
