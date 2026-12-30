import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf, layout } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
test("busy, off screen, return, unmount",()=>{
 const t=render(<kit.Spinner/>);
 const node=one(t,"status","Loading");
 expect(node.props.accessibilityState).toMatchObject({busy:true});
 expect(log.loops).toBe(1);layout(t,node,44,44,0,900);expect(log.loops).toBe(0);
 layout(t,one(t,"status"),44);expect(log.loops).toBe(1);
 t.unmount();expect(log.loops).toBe(0);
});
test("still busy with reduced motion",()=>{
 updateNativeEnv({fontScale:2,scheme:"dark",rtl:true,reducedMotion:true});
 const t=render(<kit.Spinner/>);
 expect(one(t,"status","Loading").props.accessibilityState).toMatchObject({busy:true});expect(log.loops).toBe(0);
});
test("late waits before animating",()=>{const t=render(<kit.Spinner late/>);expect(log.loops).toBe(0);t.unmount();});
