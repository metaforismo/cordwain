import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
inputCases(p=>h(kit.InputOTP,{...p,label:"Code"}));
test("paste into one autofill field",()=>{
 const values:string[]=[], complete:string[]=[];
 const t=render(h(kit.InputOTP,{label:"Code",value:"",onChange:(v:string)=>values.push(v),onComplete:(v:string)=>complete.push(v)}));
 expect(byType(t,"TextInput")).toHaveLength(1);
 expect(host(t).props).toMatchObject({accessibilityLabel:"Code",textContentType:"oneTimeCode",inputMode:"numeric"});
 t.act(()=>void call(host(t),"onChangeText","012-34 56"));
 expect(values).toEqual(["012345"]);
 expect(complete).toEqual(["012345"]);
});
test("capital letters",()=>{
 let value="";
 const t=render(h(kit.InputOTP,{letters:true,value,onChange:(v:string)=>{value=v;}}));
 t.act(()=>void call(host(t),"onChangeText","b4-z"));
 expect(value).toBe("B4Z");
});
