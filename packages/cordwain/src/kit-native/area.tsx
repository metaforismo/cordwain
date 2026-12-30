import { memo } from "react";
import { useState } from "react";
import { Input, type InputProps } from "./input";
import { useKit } from "./kit";

export interface AreaProps extends Omit<InputProps, "multiline" | "scrollEnabled" | "type"> {
  /** Lines to keep free. */
  readonly rows?: number;
  /** Lines before the text scrolls. */
  readonly maxRows?: number;
}

export const Area = /* @__PURE__ */ memo(function Area({ rows = 3, maxRows = 12, style, onContentSizeChange, ...rest }: AreaProps) {
  const [content, resize] = useState(0);
  const line = 22 * useKit().fontScale;
  const max = Math.max(rows, maxRows) * line;
  const height = Math.max(rows * line, Math.min(content, max));
  return <Input {...rest} multiline scrollEnabled={content > max}
    style={[{ height, paddingVertical: 0, textAlignVertical: "top" }, style]}
    onContentSizeChange={event => {
      resize(event.nativeEvent.contentSize.height);
      onContentSizeChange?.(event);
    }} />;
});
