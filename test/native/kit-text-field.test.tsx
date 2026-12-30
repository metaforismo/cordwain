import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
inputCases(p=>h(kit.TextField,{...p,label:"Name"}));
test("counts codepoints with a suffix",()=>{
 const t=render(h(kit.TextField,{label:"Name",value:"😀a",limit:1,end:"kg",onChange(){}}));
 expect(textOf(one(t,"alert"))).toBe("1 character too many.");
 expect(byType(t,"Text").map(textOf)).toContain("2 of 1");
 expect(byType(t,"Text").map(textOf)).toContain("kg");
});
