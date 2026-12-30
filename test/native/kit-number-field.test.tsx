import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
function sample(extra={}) {
 const changes:number[]=[], commits:number[]=[];
 const t=render(h(kit.NumberField,{label:"Weight",value:0.2,min:0,max:5,step:0.1,onChange:(v:number)=>changes.push(v),onCommit:(v:number)=>commits.push(v),...extra}));
 return {t,changes,commits,edit:(v:string)=>t.act(()=>void call(host(t),"onChangeText",v)),blur:()=>t.act(()=>void call(host(t),"onBlur"))};
}
test("draft until blur",()=>{
 const s=sample();s.edit("12,5");
 expect(host(s.t).props.value).toBe("12,5");
 expect(s.changes).toEqual([]);s.blur();
 expect(s.changes).toEqual([5]); expect(s.commits).toEqual([5]);
});
test("comma and step precision",()=>{const s=sample();s.edit("1,26");s.blur();expect(s.changes).toEqual([1.3]);});
test("increment exactly",()=>{const s=sample(); press(s.t,one(s.t,"button","Increase"));expect(s.changes).toEqual([0.3]);});
test("keyboard",()=>{
 expect(host(sample().t).props).toMatchObject({inputMode:"decimal",accessibilityLabel:"Weight"});
 expect(host(sample({step:1}).t).props.inputMode).toBe("numeric");
});
for(const key of ["disabled","busy"])test(key,()=>{
 const s=sample({[key]:true});s.edit("2");s.blur();press(s.t,one(s.t,"button","Decrease"));expect(s.changes).toEqual([]);
});
test("large dark rtl",()=>{
 updateNativeEnv({scheme:"dark",fontScale:2,rtl:true,reducedMotion:true});
 const {t}=sample();expect(styleOf(host(t)).minHeight).toBe(88);focus(t);t.unmount();
});
