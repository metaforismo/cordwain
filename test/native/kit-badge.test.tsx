import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf, layout } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
test("count cap is visual only",()=>{
 const t=render(<kit.Badge count={120} countOf="unread"/>);
 expect(textOf(t.toJSON())).toBe("99+");expect(t.toJSON()!.props.accessibilityLabel).toBe("120 unread");
 expect(render(<kit.Badge count={0}/>).toJSON()).toBeNull();
});
test("distinct tones at 2x",()=>{
 updateNativeEnv({fontScale:2,scheme:"dark",rtl:true,reducedMotion:true});
 const colors=(["neutral","accent","success","warning","danger"] as const).map(tone=>styleOf(byType(render(<kit.Badge tone={tone}>New</kit.Badge>),"Text")[0]!).color);
 expect(new Set(colors).size).toBe(5);
});
