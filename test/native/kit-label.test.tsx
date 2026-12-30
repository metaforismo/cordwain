import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
const { Label, Input, Box } = kit;
function sample() {
  return render(h(Box,{},h(Label,{htmlFor:"email"},"Email"),h(Input,{id:"email",testID:"target",value:"",onChange(){}})));
}
test("label focus",()=>{const t=sample();press(t,byType(t,"Text")[0]!);expect(log.focused).toEqual(["target"]);});
test("label speaks",()=>expect(host(sample()).props.accessibilityLabel).toBe("Email"));
