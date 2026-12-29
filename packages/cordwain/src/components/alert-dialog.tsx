import { useState, type ReactNode } from "react";
import { baseStyle, type Classes } from "../style";
import { Button } from "./button";
import { Dialog } from "./dialog";
import { WarnIcon } from "./icons";

export interface AlertDialogProps extends Classes {
  readonly open: boolean;
  readonly onClose: () => void;
  /** The question: "Delete 3 orders?" */
  readonly title: string;
  /** What happens, and whether it can be undone. */
  readonly description: ReactNode;
  /** The verb of the question: "Delete". */
  readonly confirm: string;
  /** The words on the harmless button. */
  readonly cancel?: string;
  /** It destroys something. The focus starts on the way out. */
  readonly danger?: boolean;
  /** Closes it when it is done. When it fails the question stays, with the reason. */
  readonly onConfirm: () => Promise<unknown> | void;
  /** Words for a failure. The error is given to it. */
  readonly failed?: (error: unknown) => string;
}

/** A question that has to be answered before anything else. */
export function AlertDialog({ open, onClose, title, description, confirm, cancel = "Cancel", danger = false, onConfirm, failed = () => "That did not work. Nothing has changed.", className, style }: AlertDialogProps) {
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const close = () => {
    setWrong(null);
    onClose();
  };
  const run = async () => {
    setWrong(null);
    setBusy(true);
    try {
      await onConfirm();
      close();
    } catch (error) {
      setWrong(failed(error));
      reportError(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      alert
      onClose={() => !busy && close()}
      dismissable={false}
      title={title}
      description={description}
      width={420}
      footer={
        <>
          <Button onClick={close} disabled={busy} data-autofocus={danger ? "" : undefined}>{cancel}</Button>
          <Button variant={danger ? "danger" : "primary"} busy={busy} onClick={() => void run()} data-autofocus={danger ? undefined : ""}>{confirm}</Button>
        </>
      }
      className={className}
      style={style}
    >
      <div role="alert" {...baseStyle({ display: wrong ? "flex" : "none", gap: 6, color: "danger" })}>{wrong && <><span {...baseStyle({ mt: 2 })}><WarnIcon /></span>{wrong}</>}</div>
    </Dialog>
  );
}
