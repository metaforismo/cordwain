import type { Config } from "../style/config";

const cache = new WeakMap<Config, Config>();

/** On a phone the sizes a browser uses for a finger are the sizes: what the config says under `(pointer: coarse)`. */
export function touchConfig(config: Config): Config {
  let made = cache.get(config);
  if (made) return made;
  made = config;
  for (const media of config.media) {
    if (!media.query.includes("pointer: coarse")) continue;
    const text: Config["text"] = Object.fromEntries(Object.entries(made.text).map(([name, style]) => [name, { ...style, ...media.text?.[name] }]));
    made = { ...made, control: { ...made.control, ...media.control }, radius: { ...made.radius, ...media.radius }, text };
  }
  cache.set(config, made);
  return made;
}
