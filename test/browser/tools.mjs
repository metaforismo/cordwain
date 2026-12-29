import assert from "node:assert/strict";

export const test = (name, run) => ({ name, run });
/** Runs after all the others, by itself: for what is measured in time. */
export const alone = (name, run) => ({ name, run, alone: true });
export const is = assert.deepEqual;
/** What the page noted since the last time. */
export const log = (p) => p.run(() => window.log.splice(0));
export const isShown = (p, what) => p.until((what) => Boolean(window.findOne(what)), what);
export const isGone = (p, what) => p.until((what) => !window.findOne(what), what);
export const focused = (p, name) => p.until((name) => window.nameOf(document.activeElement) === name, name);
export const valueOf = (p, what) => p.run((what) => window.findOne(what).value, what);
export const count = (p, selector) => p.run((s) => document.querySelectorAll(s).length, selector);
/** The text of the row the arrow keys are on. */
export const activeRow = (p) => p.run(() => document.getElementById(document.activeElement.getAttribute("aria-activedescendant"))?.textContent ?? null);
