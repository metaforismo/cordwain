import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
inputCases(p=>h(kit.Field,{...p,label:"Name"}));
function sample(error?:string) {
 return render(h(kit.Field,{label:"Name",hint:"Full name",error,value:"",onChange(){},testID:"target"}));
}
test("spoken name and hint",()=>expect(host(sample()).props).toMatchObject({accessibilityLabel:"Name",accessibilityHint:"Full name"}));
test("label focuses",()=>{const t=sample();press(t,byType(t,"Text")[0]!);expect(log.focused).toEqual(["target"]);});
test("error spoken instead of hint",()=>{
 const t=sample("Try again");
 expect(host(t).props.accessibilityHint).toBe("Try again");
 expect(textOf(one(t,"alert"))).toBe("Try again");
 expect(one(t,"alert").props["aria-live"]).toBe("polite");
 expect(byType(t,"Text").map(textOf)).not.toContain("Full name");
});
test("one-line note keeps its height",()=>{
 const note=byType(sample(),"Text").at(-1)!;
 expect(styleOf(note).lineHeight).toBeGreaterThan(0);
 expect(styleOf(one(sample("Try again"),"alert")).lineHeight).toBe(styleOf(note).lineHeight);
});
test("required announced",()=>expect(host(render(h(kit.Field,{required:true,label:"Name",value:"",onChange(){}}))).props.accessibilityHint).toBe("Required"));
for (const fontScale of [1, 2]) test("decorative warning at scale " + fontScale, () => {
  updateNativeEnv({ fontScale });
  const tree = sample("Try again");
  const row = byType(tree, "View").find(node => node.children.some(child =>
    typeof child !== "string" && child.props.role === "alert"))!;
  expect(styleOf(row).columnGap).toBe(5);
  const icon = row.children[0]!;
  if (typeof icon === "string") throw new Error("Missing warning icon");
  expect(icon.props["aria-hidden"]).toBe(true);
  expect(styleOf(icon)).toMatchObject({ width: 16 * fontScale, height: 16 * fontScale });
  expect(textOf(row)).toBe("Try again");
});
