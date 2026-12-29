import { Button, List } from "cordwain";
import { style } from "cordwain/style";
import { counted, LABELS, run } from "./shared";

const Styled = ({ label }: { readonly label: string }) => {
  counted();
  return (
    <button type="button" {...style({ display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, h: 28, minW: 24, m: 0, px: 12, border: "line-control", r: "sm", bg: { default: "control", hover: "control-hover" }, color: "ink", text: "body", font: "inherit", whiteSpace: "nowrap", userSelect: "none", cursor: { default: "pointer", disabled: "not-allowed" }, outline: { focus: "2px focus" }, outlineOffset: { focus: 2 }, opacity: { disabled: 0.5 }, transition: "background-color, border-color", duration: "press" })}>{label}</button>
  );
};
run({
  styled: () => LABELS.map((l) => <Styled key={l} label={l} />),
  buttons: () => LABELS.map((l) => <Button key={l}>{l}</Button>),
  list: () => <List {...style({ h: 560, w: 300 })} label="Rows" items={LABELS} itemKey={String} itemLabel={String} selected={null} onSelect={() => undefined} />,
});
