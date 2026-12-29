/** What happened on the page, for the tests to read. */
export const log = (...what: unknown[]) => (window as unknown as { log: string[] }).log.push(what.join(" "));
