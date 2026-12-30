import { memo } from "react";
import { useRef } from "react";
import { Text, Platform } from "#platform";
import { TextField, type TextFieldProps } from "./text-field";
import { IconButton } from "./icon-button";
import { CrossIcon, SearchIcon } from "./icons";
import type { HostHandle } from "./host";
import { paint, useKit } from "./kit";
import { unseen } from "./look";

export interface SearchFieldProps extends Omit<TextFieldProps, "start" | "end" | "type" | "limit" | "optional" | "error" | "clearButtonMode"> {
  readonly onSubmit?: (value: string) => void;
  readonly onSearch?: (value: string) => void;
  readonly found?: number;
  readonly look?: "kit" | "system";
}

export const SearchField = /* @__PURE__ */ memo(function SearchField({ hideLabel = true, found, look, onSubmit, onSearch, ref, onSubmitEditing, onKeyPress, ...rest }: SearchFieldProps) {
  const env = useKit();
  const input = useRef<HostHandle | null>(null);
  const editable = !rest.disabled && !rest.busy && !rest.readOnly && rest.editable !== false;
  const system = look === "system" && Platform.OS === "ios";
  const clear = () => {
    rest.onChange("");
    input.current?.focus?.();
  };
  return <>
    <TextField role="searchbox" enterKeyHint="search" autoComplete="off" placeholder={rest.label}
      {...rest} hideLabel={hideLabel} type="search" ref={node => {
        input.current = node;
        if (typeof ref === "function") ref(node);
        else if (ref) ref.current = node;
      }}
      clearButtonMode={system && editable ? "while-editing" : "never"}
      start={<SearchIcon />} end={rest.value && editable && !system ?
        <IconButton size="sm" label="Clear" onClick={clear}><CrossIcon /></IconButton> : undefined}
      onKeyPress={event => {
        onKeyPress?.(event);
        if (editable && rest.value && event.nativeEvent.key === "Escape") clear();
      }}
      onSubmitEditing={() => {
        if (!editable) return;
        onSubmitEditing?.();
        (onSubmit ?? onSearch)?.(rest.value);
      }} />
    {found !== undefined && <Text role="status" aria-live="polite" style={paint(env, 0, unseen)}>{rest.value ? found + " found" : ""}</Text>}
  </>;
});
