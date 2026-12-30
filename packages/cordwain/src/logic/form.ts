import { useLayoutEffect, useRef, useState, type FormEvent } from "react";

/** Standard Schema 1, the interface that Zod, Valibot, ArkType and others share (standardschema.dev). */
export interface Schema<Out> {
  readonly "~standard": {
    readonly version: 1;
    readonly vendor: string;
    readonly validate: (value: unknown) => SchemaResult<Out> | Promise<SchemaResult<Out>>;
    readonly types?: { readonly input: unknown; readonly output: Out } | undefined;
  };
}
type SchemaResult<Out> = { readonly value: Out; readonly issues?: undefined } | { readonly issues: readonly SchemaIssue[] };
interface SchemaIssue {
  readonly message: string;
  readonly path?: readonly (PropertyKey | { readonly key: PropertyKey })[] | undefined;
}

/** What is wrong, by the name of the field. The empty name is for the whole form. */
export type Errors = Readonly<Record<string, string>>;
type Answer = Readonly<Record<string, string | undefined>> | void;
export interface FormOptions<In extends object, Out> {
  readonly initial: In;
  readonly schema?: Schema<Out>;
  /** Sends it. What the server finds wrong comes back as errors by the name of the field, "" for the whole form. */
  readonly onSubmit: (values: Out) => Promise<Answer> | Answer;
}

/** The first message for each field, with "address.street" for a nested one. */
export function errorsOf(issues: readonly SchemaIssue[]): Errors {
  const errors: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const { message, path = [] } of issues) {
    const name = path.map((p) => String(typeof p === "object" ? p.key : p)).join(".");
    errors[name] ??= message;
  }
  return errors;
}

const NONE: Errors = {};
/** Without the ones that say nothing. */
const present = (errors: Readonly<Record<string, string | undefined>>): Errors => Object.fromEntries(Object.entries(errors).filter((e): e is [string, string] => Boolean(e[1])));
const FAILED = "This could not be sent. Nothing is lost, so try again.";

/**
 * The values of a form, what is wrong with them, and sending them once. Nothing is called wrong before it was sent,
 * and after that a field is right again as soon as it is.
 */
export function useFormCore<In extends object, Out = In>({ initial, schema, onSubmit }: FormOptions<In, Out>) {
  const [values, setValues] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [errors, setErrors] = useState<Errors>(NONE);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  /** Goes up each time the focus should go to the first field that is wrong. */
  const [asked, setAsked] = useState(0);
  const now = useRef(values);
  const running = useRef(false);
  const check = useRef(0);


  const validate = async (value: In): Promise<{ value: Out } | { errors: Errors }> => {
    if (!schema) return { value: value as unknown as Out };
    const result = await schema["~standard"].validate(value);
    return result.issues ? { errors: errorsOf(result.issues) } : { value: result.value };
  };

  const set = <K extends keyof In & string>(name: K, value: In[K]) => {
    now.current = { ...now.current, [name]: value };
    setValues(now.current);
    setSent(false);
    const mine = (key: string) => key === name || key.startsWith(`${name}.`);
    if (!Object.keys(errors).some((key) => mine(key) || key === "")) return;
    const turn = ++check.current;
    // What a server said about this field was about the old value. The schema is asked again.
    void validate(now.current).then((result) => {
      if (turn !== check.current) return;
      const found = "errors" in result ? result.errors : NONE;
      setErrors((old) => Object.fromEntries(Object.entries(old).flatMap(([key, text]) => (key === "" ? [] : mine(key) ? (found[key] ? [[key, found[key]]] : []) : [[key, text]]))) as Errors);
    });
  };

  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (running.current) return;
    running.current = true;
    check.current++;
    setBusy(true);
    let wrong: Errors = NONE;
    const sending = now.current;
    try {
      const result = await validate(sending);
      wrong = "errors" in result ? result.errors : present((await onSubmit(result.value)) ?? NONE);
    } catch (error) {
      wrong = { "": FAILED };
      reportError(error);
    }
    running.current = false;
    setBusy(false);
    setErrors(wrong);
    if (Object.keys(wrong).length) setAsked((n) => n + 1);
    else {
      setSaved(sending);
      setSent(true);
    }
  };

  const latest = useRef(set);
  latest.current = set;
  const handlers = useRef(new Map<string, (value: never) => void>());
  function change<K extends keyof In & string>(name: K) {
    if (!handlers.current.has(name)) handlers.current.set(name, value => latest.current(name, value));
    return handlers.current.get(name) as (value: In[K]) => void;
  }

  return {
    values, errors, busy, sent, set, submit, asked,
    changed: Object.keys(values).some((k) => values[k as keyof In] !== saved[k as keyof In]),
    reset: () => {
      check.current++;
      now.current = saved;
      setValues(saved);
      setErrors(NONE);
      setSent(false);
    },
    /** For a control inside a `Field`: its value, its name and what to do when it changes. */
    bind: <K extends keyof In & string>(name: K) => ({ name, value: values[name], onChange: change(name) }),
    /** The same with its error, for `TextField` and everything else that has a label itself. */
    field: <K extends keyof In & string>(name: K) => ({ name, value: values[name], onChange: change(name), error: errors[name] }),
  };
}
export function useForm<In extends object, Out = In>(options: FormOptions<In, Out>) {
  const { asked, ...state } = useFormCore(options);
  const element = useRef<HTMLFormElement>(null);
  useLayoutEffect(() => {
    if (!asked) return;
    const wrong = element.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    const usable = "input:not([type=hidden]),textarea,select,button,[tabindex]:not([tabindex='-1'])";
    const target = wrong?.matches(usable) ? wrong : wrong?.querySelector<HTMLElement>(usable);
    // Nothing in particular is wrong: then to the message about all of it.
    (target ?? element.current?.querySelector<HTMLElement>("[data-form-error]"))?.focus();
  }, [asked]);

  return { ...state, ref: element };
}

export type FormState = Pick<ReturnType<typeof useForm<Record<string, unknown>, unknown>>, "submit" | "ref" | "errors" | "busy">;
