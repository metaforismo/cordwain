import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf, layout } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
test("draws slots in order",()=>{
 const t=render(<kit.Card media="Image" title="Title" aside="More" description="Description" footer="Footer">Body</kit.Card>);
 expect(textOf(t.toJSON())).toBe("ImageTitleDescriptionMoreBodyFooter");
 expect(textOf(one(t,"heading"))).toBe("Title");
});
test("linked selected card opens once",()=>{
 updateNativeEnv({scheme:"dark",rtl:true,fontScale:2,reducedMotion:true});
 const t=render(<kit.Card title="Details" href="https://example.test" selected/>);
 const link=one(t,"link","Details");
 expect(link.props.accessibilityState).toMatchObject({selected:true});
 expect(styleOf(link).minHeight).toBeGreaterThanOrEqual(44);
 press(t,link);expect(log.opened).toEqual(["https://example.test"]);
});
test("sunk changes surface",()=>{
 const face=(sunk:boolean)=>styleOf(render(<kit.Card sunk={sunk}>Body</kit.Card>).toJSON()!).backgroundColor;
 expect(face(true)).not.toBe(face(false));
});
