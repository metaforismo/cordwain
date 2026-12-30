import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf, layout } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
test("floor percentage and bare name",()=>{
 const t=render(<kit.Progress label="Upload" value={2} max={3} bare/>);
 expect(one(t,"progressbar","Upload").props.accessibilityValue).toEqual({min:0,max:100,now:66,text:"66%"});
 expect(byType(t,"Text")).toHaveLength(0);
});
test("busy loop stops off screen and on unmount",()=>{
 const t=render(<kit.Progress label="Upload"/>);
 expect(one(t,"progressbar").props.accessibilityState).toMatchObject({busy:true});
 expect(log.loops).toBe(1);
 layout(t,one(t,"progressbar"),300,44,0,900);
 expect(log.loops).toBe(0);
 layout(t,one(t,"progressbar"),300);expect(log.loops).toBe(1);
 t.unmount();expect(log.loops).toBe(0);
});
test("large dark reduced motion",()=>{
 updateNativeEnv({fontScale:2,scheme:"dark",rtl:true,reducedMotion:true});
 const t=render(<kit.Progress label="Upload" detail="Preparing"/>);
 expect(textOf(one(t,"progressbar"))).toContain("Preparing");expect(log.loops).toBe(0);
});
