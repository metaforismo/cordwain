import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf, layout } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
test("picture falls back to initials",()=>{
 const t=render(<kit.Avatar name="Ines Moreau" src="file:local" present/>);
 expect(one(t,"img","Ines Moreau, here now")).toBeDefined();
 t.act(()=>void call(byType(t,"Image")[0]!,"onError"));
 expect(textOf(t.toJSON())).toBe("IM");
});
test("small agent with large type",()=>{
 updateNativeEnv({scheme:"dark",rtl:true,fontScale:2,reducedMotion:true});
 const t=render(<kit.Avatar name="A B" kind="agent" size={20}/>);
 expect(textOf(t.toJSON())).toBe("A");expect(styleOf(one(t,"img")).minWidth).toBeGreaterThanOrEqual(40);
});
