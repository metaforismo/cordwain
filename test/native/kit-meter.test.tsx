import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf, layout } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
test("clamped range and words",()=>{
 const t=render(<kit.Meter label="Stock" min={10} max={20} value={24} detail="Full"/>);
 expect(one(t,"meter","Stock").props.accessibilityValue).toEqual({min:10,max:20,now:20,text:"Full"});
});
test("thresholds change ink",()=>{
 updateNativeEnv({fontScale:2,scheme:"dark",rtl:true,reducedMotion:true});
 const colors=[0.1,0.5,0.9].map(value=>{
 const t=render(<kit.Meter label="Stock" value={value} low={.2} high={.8} best="high"/>);
 return styleOf(byType(t,"View").find(n=>styleOf(n).width===value*100+"%")!).backgroundColor;
 });
 expect(new Set(colors).size).toBe(3);
});
