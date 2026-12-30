import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf, layout } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
test("named empty view and working action",()=>{
 updateNativeEnv({fontScale:2,scheme:"dark",rtl:true,reducedMotion:true});
 let presses=0;
 const t=render(<kit.EmptyState title="Empty" icon={<kit.CheckIcon/>} action={<kit.Button onClick={()=>presses++}>Add</kit.Button>}>Start here</kit.EmptyState>);
 expect(textOf(one(t,"heading"))).toBe("Empty");expect(textOf(t.toJSON())).toContain("Start here");
 const action=one(t,"button");expect(styleOf(action).minHeight).toBeGreaterThanOrEqual(44);press(t,action);expect(presses).toBe(1);
});
