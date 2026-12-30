import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
const { Input } = kit;
inputCases(p => h(Input,p));
const sample = (p={}) => render(h(Input,{ value:"",onChange() {}, ...p }));
const look = (p={}) => styleOf(host(sample(p)));
test("rest height",()=>expect(look().minHeight).toBe(44));
test("type size",()=>expect(look().fontSize).toBe(17));
test("disabled",()=>expect(look({disabled:true}).opacity).toBe(0.45));
test("read only",()=>expect(host(sample({readOnly:true})).props.editable).toBe(false));
test("focus ring",()=>{const t=sample(); focus(t); expect(styleOf(host(t))).toMatchObject({outlineWidth:2,outlineColor:"#b56a17"});});
test("rtl",()=>{updateNativeEnv({rtl:true}); expect(look().textAlign).toBe("right");});
test("email keyboard",()=>expect(host(sample({type:"email",autoComplete:"email",enterKeyHint:"next"})).props).toMatchObject({keyboardType:"email-address",autoComplete:"email",textContentType:"emailAddress",returnKeyType:"next"}));
test("decimal keyboard",()=>expect(host(sample({inputMode:"decimal"})).props.keyboardType).toBe("decimal-pad"));
function luminance(hex:string) {
  return [1,3,5].reduce((sum,i,j)=>{
    const c=parseInt(hex.slice(i,i+2),16)/255;
    return sum + [0.2126,0.7152,0.0722][j]! * (c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4);
  },0);
}
for (const scheme of ["light","dark"] as const) test("placeholder contrast "+scheme,()=>{
  updateNativeEnv({scheme});
  const n=host(sample());
  expect(n.props.placeholderTextColor).toBe(scheme==="light"?"#6c5f62":"#b8acae");
  const a=luminance(n.props.placeholderTextColor as string), b=luminance(styleOf(n).backgroundColor as string);
  expect((Math.max(a,b)+0.05)/(Math.min(a,b)+0.05)).toBeGreaterThanOrEqual(4.5);
});
