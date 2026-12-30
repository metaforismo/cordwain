import { style } from "../../packages/cordwain/src/style";
export const a = style({ px: 4, bg: "control", color: { default: "ink", hover: "accent", dark: { default: "ink", hover: "accent/40" }, ">=600": "danger", "@md": "info" } });
export const b = style({ "::before": { content: "", inset: 0 }, gap: "sm", mt: "-sm", shadow: "float", "--row": 3, columns: "1fr 2fr", w: "100%", border: "2px dashed line" }, a, false, { className: "x" });
// @ts-expect-error a typo in a token
export const c = style({ bg: "acent" });
// @ts-expect-error a typo in a property
export const d = style({ bgg: "accent" });
// @ts-expect-error a typo in a condition
export const e = style({ bg: { default: "accent", hoover: "ink" } });
// @ts-expect-error no unit
export const f = style({ w: "12" });
// @ts-expect-error wrong keyword
export const g = style({ display: "flexx" });

import { Calendar as PhoneCalendar } from "../../packages/cordwain/src/kit-native";
// @ts-expect-error Calendar is not on the phone.
export const unavailableCalendar = <PhoneCalendar open />;
