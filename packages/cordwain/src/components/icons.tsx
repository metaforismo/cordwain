import { baseStyle } from "../style";

const icon = baseStyle({ display: "block", shrink: 0 });

function make(paths: string, flip = false) {
  return function Icon({ size = 16 }: { readonly size?: number }) {
    return (
      <svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...(flip ? baseStyle(icon, { scale: { rtl: "-1 1" } }) : icon)}>
        <path d={paths} />
      </svg>
    );
  };
}

export const CheckIcon = make("M3.5 8.5l3 3 6-7");
export const CrossIcon = make("M4.5 4.5l7 7M11.5 4.5l-7 7");
export const MinusIcon = make("M4 8h8");
export const DownIcon = make("M4.5 6.25L8 9.75l3.5-3.5");
export const UpDownIcon = make("M5 6.25L8 3.5l3 2.75M5 9.75l3 2.75 3-2.75");
export const EndIcon = make("M6.25 4.5L9.75 8l-3.5 3.5", true);
export const SearchIcon = make("M7.2 11.9a4.7 4.7 0 1 0 0-9.4 4.7 4.7 0 0 0 0 9.4zM10.6 10.6l3 3");
export const WarnIcon = make("M8 2.8l5.6 10H2.4zM8 6.6v2.8M8 11.3v.05");
export const InfoIcon = make("M8 13.5a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11zM8 7.5v3M8 5.3v.05");
export const SpinnerIcon = make("M13.5 8A5.5 5.5 0 1 1 8 2.5");
