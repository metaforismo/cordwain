import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
import { Keyboard } from "./rn-mock";
import type { HostHandle } from "../../packages/cordwain/src/kit-native/host";
function sample(scroll:boolean) {
 updateNativeEnv({height:852});
 const ref:{current:HostHandle|null}={current:null};
 let frame:{current:HostHandle|null}|undefined;
 function Control() {
  frame=kit.useField()!.frame;
  return h(kit.Input,{value:"",onChange(){}});
 }
 const t=render(h(kit.KeyboardArea,{scroll,ref},h(kit.Field,{label:"Name",hint:"Full name",children:h(Control)})));
 frame!.current!.measureInWindow=done=>done(10,700,300,67);
 const movements:number[]=[];
 ref.current!.scrollTo=to=>movements.push(to.y!);
 focus(t);
 t.act(()=>Keyboard.listeners.get("keyboardWillShow")!({endCoordinates:{height:336}}));
 return {t,movements};
}
test("scroll past the hint",()=>expect(sample(true).movements).toEqual([263]));
test("move the view instead",()=>{
 const {t,movements}=sample(false);
 expect(movements).toEqual([]);
 expect(styleOf(byType(t,"View")[0]!).transform).toEqual([{translateY:-263}]);
 t.act(()=>Keyboard.listeners.get("keyboardWillHide")!({endCoordinates:{height:0}}));
 expect(styleOf(byType(t,"View")[0]!).transform).toEqual([{translateY:0}]);
 t.unmount();expect(Keyboard.listeners.size).toBe(0);
});
for (const scroll of [true, false]) test("grow from one to six lines, scroll=" + scroll, () => {
  updateNativeEnv({ height: 852 });
  const ref: { current: HostHandle | null } = { current: null };
  let frame: { current: HostHandle | null } | undefined;
  function Control() {
    frame = kit.useField()!.frame;
    return h(kit.Area, { value: "", rows: 1, onChange() {} });
  }
  const t = render(h(kit.KeyboardArea, { scroll, ref },
    h(kit.Field, { label: "Notes", hint: "Full notes", children: h(Control) })));
  const outer = () => byType(t, "View").find(node => node.props.collapsable === false)!;
  let height = 92, offset = 0;
  ref.current!.scrollTo = to => { offset = to.y!; };
  frame!.current!.measureInWindow = done => done(10, 700 - offset, 300, height);
  focus(t);
  t.act(() => Keyboard.listeners.get("keyboardWillShow")!({ endCoordinates: { height: 336 } }));
  if (!scroll) offset = -(styleOf(byType(t,"View")[0]!).transform as {translateY:number}[])[0]!.translateY;
  for (let lines = 1; lines <= 6; lines++) {
    t.act(() => void call(host(t), "onContentSizeChange", { nativeEvent: { contentSize: { height: lines * 22, width: 300 } } }));
    height = Math.max(44, Number(styleOf(host(t)).height)) + 48;
    if (scroll) t.act(() => void call(byType(t,"ScrollView")[0]!, "onScroll", { nativeEvent: { contentOffset: { y: offset } } }));
    t.act(() => void call(outer(), "onLayout", { nativeEvent: { layout: { height } } }));
    if (!scroll) offset = -(styleOf(byType(t,"View")[0]!).transform as {translateY:number}[])[0]!.translateY;
    expect(852 - 336 - (700 - offset + height)).toBe(12);
  }
});
