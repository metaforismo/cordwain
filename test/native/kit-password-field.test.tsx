import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
inputCases(p=>h(kit.PasswordField,{...p,label:"Password"}));
test("show and hide keep the selection",()=>{
 const t=render(h(kit.PasswordField,{label:"Password",value:"abcdef",onChange(){}}));
 const selection={start:3,end:3};
 expect(host(t).props.secureTextEntry).toBe(true);
 t.act(()=>void call(host(t),"onSelectionChange",{nativeEvent:{selection}}));
 press(t,one(t,"button","Show password"));
 expect(host(t).props).toMatchObject({secureTextEntry:false,selection});
 press(t,one(t,"button","Hide password"));
 expect(host(t).props).toMatchObject({secureTextEntry:true,selection});
});
test("busy cannot reveal",()=>{
 const t=render(h(kit.PasswordField,{busy:true,label:"Password",value:"abc",onChange(){}}));
 press(t,one(t,"button","Show password"));
 expect(host(t).props.secureTextEntry).toBe(true);
});
