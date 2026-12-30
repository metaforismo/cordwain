import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf, layout } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
test("every state has a spoken name",()=>{
 for(const status of ["passed","failed","warning","skipped","unknown"] as const){
 const t=render(<kit.StatusDot status={status} showLabel/>);
 expect(one(t,"status").props.accessibilityLabel).toBe(textOf(t.toJSON()));
 }
});
test("running stops and respects motion preference",()=>{
 const t=render(<kit.StatusDot status="running" label="Working"/>);
 expect(one(t,"status","Working").props.accessibilityState).toMatchObject({busy:true});
 expect(log.loops).toBe(1);t.unmount();expect(log.loops).toBe(0);
 updateNativeEnv({scheme:"dark",rtl:true,fontScale:2,reducedMotion:true});
 render(<kit.StatusDot status="running"/>);expect(log.loops).toBe(0);
});
