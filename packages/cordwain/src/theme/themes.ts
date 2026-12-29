import type { Config } from "../style/config";

/**
 * Two more themes, as far from the first as the tokens go. They change the edge, the depth, the seam, the type and the
 * time as well as the colours: a theme is another workshop, not another dye.
 */

/** Loud: a market stall. Thick black lines, flat colour, big round corners, shadows cut from paper. */
const fair = {
  scheme: "light",
  color: {
    well: "#FFD9A8", base: "#FFF1D6", raised: "#FFFFFF", overlay: "#FFFFFF", control: "#FFE3B8", "control-hover": "#FFD08A", selected: "#C9F2D9",
    ink: "#17120B", "ink-secondary": "#40382B", "ink-tertiary": "#5E5341", line: "#17120B", "line-strong": "#17120B", "line-control": "#17120B",
    accent: "#1D3FD1", "accent-hover": "#1531AD", "on-accent": "#FFFFFF", "accent-ink": "#1A38BC", thread: "#D92B6A", focus: "#D92B6A",
    success: "#0B6B3A", warning: "#7A4B00", danger: "#B41527", "danger-hover": "#9E1022", "on-danger": "#FFFFFF", "danger-fill": "#D3202F", "danger-fill-hover": "#B01524", info: "#1A5FA8", knob: "#FFFFFF", scrim: "rgb(23 18 11 / .5)",
  },
  radius: { xs: "8px", sm: "14px", md: "17px", lg: "24px", xl: "30px" },
  control: { sm: "32px", md: "42px", lg: "52px", box: "22px" },
  width: { hairline: "2px", edge: "2px", ring: "3px", seam: "4px", stitch: "4px", pitch: "9px", hole: "1.5px" },
  font: { ui: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, system-ui, sans-serif', display: 'ui-rounded, "SF Pro Rounded", "Arial Rounded MT Bold", Nunito, system-ui, sans-serif' },
  shadow: {
    thumb: "none", lip: "0 3px 0 #17120B", crease: "0 3px 0 #17120B", groove: "none", float: "5px 6px 0 #17120B", dialog: "8px 10px 0 #17120B",
  },
  dur: { fast: "160ms", base: "260ms", slow: "360ms", spring: "560ms" },
  ease: { spring: "linear(0, .42 12%, 1.02 27%, 1.13 36%, 1.09 46%, .985 62%, 1.01 78%, 1)" },
  text: { label: { size: "14px", line: "18px", weight: 750 }, body: { size: "15px", line: "21px", weight: 500 }, strong: { size: "15px", line: "21px", weight: 750 }, input: { size: "15px", line: "21px", weight: 550 }, title: { size: "23px", line: "27px", weight: 800 }, headline: { size: "44px", line: "46px", weight: 850 }, figure: { size: "38px", line: "40px", weight: 850 } },
} as const;

/** Severe: a ledger. No corner, no shadow, no time. One line, one face, and red ink for where you are. */
const ledger = {
  scheme: "light",
  color: {
    well: "#EDEDED", base: "#FFFFFF", raised: "#FFFFFF", overlay: "#FFFFFF", control: "#F1F1F1", "control-hover": "#E2E2E2", selected: "#E6E6E6",
    ink: "#000000", "ink-secondary": "#3D3D3D", "ink-tertiary": "#5C5C5C", line: "#C9C9C9", "line-strong": "#8A8A8A", "line-control": "#000000",
    accent: "#000000", "accent-hover": "#333333", "on-accent": "#FFFFFF", "accent-ink": "#000000", thread: "#D00000", focus: "#D00000",
    success: "#1B5E20", warning: "#6B4E00", danger: "#B00000", "danger-hover": "#8A0000", "on-danger": "#FFFFFF", "danger-fill": "#B00000", "danger-fill-hover": "#8A0000", info: "#0B4F8A", knob: "#FFFFFF", scrim: "rgb(255 255 255 / .8)",
  },
  radius: { xs: "0px", sm: "0px", md: "0px", lg: "0px", xl: "0px", full: "0px" },
  control: { sm: "24px", md: "30px", lg: "38px", box: "14px" },
  width: { hairline: "1px", edge: "1px", ring: "2px", seam: "3px", stitch: "100%", pitch: "6px", hole: ".7px" },
  font: { ui: '"Helvetica Neue", Helvetica, Arial, sans-serif', display: '"Helvetica Neue", Helvetica, Arial, sans-serif' },
  shadow: { thumb: "none", lip: "none", crease: "none", groove: "none", float: "0 0 0 1px #000000", dialog: "0 0 0 1px #000000" },
  dur: { press: "0ms", fast: "0ms", base: "80ms", slow: "80ms", spring: "80ms" },
  text: { caption: { size: "11px", line: "15px", weight: 400 }, label: { size: "12px", line: "16px", weight: 500 }, body: { size: "13px", line: "19px", weight: 400 }, strong: { size: "13px", line: "19px", weight: 700 }, input: { size: "13px", line: "19px", weight: 400 }, title: { size: "16px", line: "20px", weight: 700 }, headline: { size: "28px", line: "32px", weight: 700 }, figure: { size: "28px", line: "32px", weight: 400 } },
} as const;

export const themes = { fair, ledger } satisfies Config["themes"];
