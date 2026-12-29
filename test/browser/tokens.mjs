import { defaultConfig } from "../../packages/cordwain/src/style/config.ts";

/** A colour of the default theme the way the browser reports it. */
export const colour = (name, scheme) => {
  const hex = defaultConfig.color[name][scheme === "dark" ? 1 : 0];
  return `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
};
