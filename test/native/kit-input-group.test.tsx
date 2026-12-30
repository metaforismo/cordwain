import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
const { InputGroup, Input } = kit;
inputCases(p=>h(InputGroup,{children:h(Input,p)}));
test("pressing the group focuses the field",()=>{
  const t=render(h(InputGroup,{start:"€",end:"kg",children:h(Input,{value:"",onChange(){},testID:"amount"})}));
  press(t,one(t,"presentation")); expect(log.focused).toEqual(["amount"]);
});
test("disabled group blocks the input",()=>expect(host(render(h(InputGroup,{disabled:true,children:h(Input,{value:"",onChange(){}})}))).props.editable).toBe(false));
