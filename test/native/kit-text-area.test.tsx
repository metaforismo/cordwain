import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
inputCases(p=>h(kit.TextArea,{...p,label:"Notes"}));
test("names the growing area and reports overflow",()=>{
 const t=render(h(kit.TextArea,{label:"Notes",value:"abc",limit:1,onChange(){}}));
 expect(host(t).props).toMatchObject({multiline:true,accessibilityLabel:"Notes",accessibilityHint:"2 characters too many."});
 expect(styleOf(host(t)).height).toBe(66);
});
