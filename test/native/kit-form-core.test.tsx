import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, setup } from "./kit-utils";
import { useFormCore } from "../../packages/cordwain/src/logic/form";
setup();
test("field and bind keep one handler per name and use the latest values", () => {
  function useSample() { return useFormCore({ initial: { a: "", b: "" }, onSubmit() {} }); }
  let form!: ReturnType<typeof useSample>;
  function Demo() { form = useSample(); return null; }
  const t = render(h(Demo));
  const edit = form.field("a").onChange;
  t.act(() => form.set("b", "two"));
  expect(form.field("a").onChange).toBe(edit);
  expect(form.bind("a").onChange).toBe(edit);
  t.act(() => edit("one"));
  expect(form.values).toEqual({ a: "one", b: "two" });
  expect(form.asked).toBe(0);
  expect("ref" in form).toBe(false);
});
