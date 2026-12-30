import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Text, View } from "#platform";
import { useFormCore, type FormOptions } from "../logic/form";
import { baseStyle } from "../style";
import { colorOf, paint, useKit } from "./kit";
import { FormContext, type Entry } from "./form-context";
import { WarnIcon } from "./icons";
import type { HostHandle, HostProps } from "./host";

declare const __DEV__: boolean;

function registry() {
  const fields = new Set<Entry>();
  let generation = 0;
  function measure(done: (ordered: Entry[]) => void) {
    const positions: { field: Entry; x: number; y: number }[] = [];
    let left = fields.size;
    if (!left) return done([]);
    for (const field of fields) {
      const receive = (x: number, y: number) => {
        positions.push({ field, x, y });
        if (!--left) {
          positions.sort((a,b) => a.y - b.y || (api.rtl ? b.x - a.x : a.x - b.x));
          done(positions.map(p => p.field).filter(item => fields.has(item)));
        }
      };
      if (field.node.measureInWindow) field.node.measureInWindow(receive);
      else receive(0, 0);
    }
  }
  const api = {
    rtl: false,
    submit: () => {},
    add(field: Entry) {
      fields.add(field);
      return () => { fields.delete(field); api.order(); };
    },
    order() {
      const ticket = ++generation;
      measure(ordered => {
        if (ticket !== generation) return;
        let next: Entry | undefined;
        for (const item of ordered.reverse()) {
          item.next(next?.focus ?? undefined);
          if (item.focus) next = item;
        }
      });
    },
    measure,
  };
  return api;
}

export function useForm<In extends object, Out = In>(options: FormOptions<In, Out>) {
  const state = useFormCore(options);
  const [book] = useState(registry);
  book.submit = state.submit;
  return { ...state, book, field<K extends keyof In & string>(name: K) {
    const props = state.field(name);
    const nested = Object.keys(state.errors).find(key => key.startsWith(name + "."));
    return { ...props, error: props.error ?? (nested ? state.errors[nested] : undefined) };
  }};
}

type FormState = Pick<ReturnType<typeof useForm>, "book" | "asked" | "errors" | "busy">;
export interface FormProps extends HostProps {
  readonly form: FormState;
  readonly children: ReactNode;
}

const stack = baseStyle({ gap: 18, minW: 0 });
const message = baseStyle({ flexDirection: "row", gap: 10, px: 14, py: 11, r: "md", border: "edge danger", bg: "raised" });
const icon = baseStyle({ color: "danger" });
const words = baseStyle({ text: "body", color: "ink", shrink: 1 });

export function Form({ form: { book, asked, errors, busy }, children, style, ...rest }: FormProps) {
  const env = useKit();
  const whole = errors[""];
  const alert = useRef<HostHandle | null>(null);
  const warned = useRef(new Set<string>());
  book.rtl = env.rtl;
  useLayoutEffect(() => { book.order(); }, [book, env.rtl]);
  useLayoutEffect(() => {
    if (!asked) return;
    let active = true;
    book.measure(fields => {
      if (!active) return;
      const keys = Object.keys(errors);
      const matches = (entry: Entry, key: string) => key === entry.name || key.startsWith(entry.name + ".");
      if (typeof __DEV__ !== "undefined" && __DEV__) {
        for (const key of keys) {
          if (!key || warned.current.has(key) || fields.some(f => matches(f,key))) continue;
          warned.current.add(key);
          console.warn('Form: the error for "' + key + '" has no field on the screen.');
        }
      }
      const target = fields.find(f => keys.some(key => matches(f,key)));
      if (target?.focus) {
        target.focus();
        AccessibilityInfo.announceForAccessibility(errors[keys.find(key => matches(target,key))!]!);
      } else {
        const node = target?.node ?? alert.current;
        if (node) AccessibilityInfo.sendAccessibilityEvent(node, "focus");
      }
    });
    return () => { active = false; };
  }, [book, asked]);
  return <FormContext.Provider value={book}>
    <View {...rest} role="form" aria-busy={busy || undefined} style={[paint(env, 0, stack), style]}>
      {!!whole && <View ref={alert} accessible role="alert" aria-live="polite" style={paint(env, 0, message)}>
        <WarnIcon color={colorOf(env, icon)} /><Text style={paint(env, 0, words)}>{whole}</Text>
      </View>}
      {children}
    </View>
  </FormContext.Provider>;
}
