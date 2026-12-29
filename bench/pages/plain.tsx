import "./plain.css";
import { LABELS, run } from "./shared";

run({
  buttons: () => LABELS.map((l) => <button key={l} type="button" className="b">{l}</button>),
  list: () => <div style={{ height: 560, width: 300, overflow: "auto" }}>{LABELS.map((l) => <div key={l} className="r">{l}</div>)}</div>,
});
