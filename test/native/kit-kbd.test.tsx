import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf, layout } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
test("hidden on touch phones",()=>expect(render(<kit.Kbd keys="Mod K"/>).toJSON()).toBeNull());
test("visible shortcut and spoken sequence",()=>{
 updateNativeEnv({touch:false,platform:"ios",rtl:true,fontScale:2,reducedMotion:true,scheme:"dark"});
 const t=render(<kit.Kbd keys="Mod K, then Enter"/>);
 expect(t.toJSON()!.props.accessibilityLabel).toBe("Command K, then Enter");
 expect(textOf(t.toJSON())).toBe("⌘Kthen↵");
});
