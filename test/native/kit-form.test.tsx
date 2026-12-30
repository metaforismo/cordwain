import "./kit-setup";
import { act } from "react";
import { expect, test } from "bun:test";
import { h, render, one, all, setup, styleOf, press, call, log, byType, textOf } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { Keyboard } from "./rn-mock";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();

function sample(extra: { fail?: boolean; reject?: boolean; multiline?: boolean; own?: boolean; pending?: Promise<void>; server?: Record<string,string>; toggle?: boolean; disabled?: boolean } = {}) {
  const sent: number[] = [];
  function useSample(initial: string) {
    return kit.useForm({
      initial: { a: initial, b: "2" },
      schema: { "~standard": { version: 1, vendor: "test", validate(value: unknown) {
        const { a } = value as { a: string };
        if (extra.fail && a !== "3") return {issues:[{path:["a"],message:"Wrong A"},{path:["b","child"],message:"Wrong B"}]};
        return {value:Number(a)};
      }}},
      async onSubmit(value: number) {
        sent.push(value);
        await extra.pending;
        if (extra.reject) throw Error("offline");
        return extra.server;
      },
    });
  }
  let form!: ReturnType<typeof useSample>;
  let own = 0;
  function Demo({initial = "1", hide = false}) {
    form = useSample(initial);
    return <kit.KeyboardArea scroll={false}><kit.Form form={form}>
      {!hide && <kit.TextField label="A" {...form.field("a")} {...extra.own && { enterKeyHint:"go", onSubmitEditing:()=>own++ }} />}
      {extra.toggle ? <kit.Field label="B" name="b" error={form.errors.b}><kit.Label>B</kit.Label></kit.Field> :
       extra.multiline ? <kit.TextArea label="B" {...form.field("b")} /> : <kit.TextField label="B" {...form.field("b")} />}
      <kit.Button type="submit" disabled={extra.disabled} busy={form.busy}>Send</kit.Button>
    </kit.Form></kit.KeyboardArea>;
  }
  const t = render(h(Demo,{}));
  const inputs = () => byType(t,"TextInput");
  const frames = () => byType(t,"View").filter(n=>n.props.collapsable===false);
  return {t, inputs, frames, sent, get own(){return own;}, get form(){return form;},
    update:(initial:string,hide=false)=>t.update(h(Demo,{initial,hide})),
    edit:(v:string)=>t.act(()=>void call(inputs()[0]!,"onChangeText",v)),
    submit:async()=>{await act(async()=>{await form.submit();});},
    enter:async(i:number)=>{await act(async()=>{call(inputs()[i]!,"onSubmitEditing");});},
    send:()=>press(t,one(t,"button"))};
}
test("no message or empty gap",()=>{
 const s=sample(), root=one(s.t,"form");
 expect(styleOf(root).rowGap).toBe(18);
 expect(root.children).toHaveLength(3);
 expect(all(s.t,"alert")).toHaveLength(0);
});
test("seed once, dirty, reset and save typed output",async()=>{
 const s=sample();s.update("9");expect(s.form.values.a).toBe("1");
 s.edit("4");expect(s.form.changed).toBe(true);
 s.t.act(()=>s.form.reset());expect(s.form.values.a).toBe("1");
 s.edit("3");await s.submit();expect(s.sent).toEqual([3]);expect(s.form.sent).toBe(true);
 s.edit("4");s.t.act(()=>s.form.reset());expect(s.form.values.a).toBe("3");expect(s.form.changed).toBe(false);
 s.update("9",true);expect(s.form.values.a).toBe("3");
});
test("submit first, then recheck only the edited error",async()=>{
 const s=sample({fail:true});s.edit("2");s.t.act(()=>void call(s.inputs()[0]!,"onBlur"));
 expect(s.form.errors).toEqual({});await s.submit();expect(s.sent).toEqual([]);
 expect(all(s.t,"alert").map(textOf)).toEqual(["Wrong A","Wrong B"]);
 await act(async()=>{s.edit("3");});expect(s.form.errors).toEqual({"b.child":"Wrong B"});
});
for(const rtl of [false,true]) test("first in spatial order, nested key, once, rtl="+rtl,async()=>{
 updateNativeEnv({rtl,height:852});
 const s=sample({fail:true});
 log.positions.set("A",[10,760]);log.positions.set("B",[20,700]);
 s.t.act(()=>Keyboard.listeners.get("keyboardWillShow")!({endCoordinates:{height:336}}));
 await s.submit();expect(log.focused).toEqual(["B"]);expect(log.announced).toEqual(["Wrong B"]);
 expect(styleOf(byType(s.t,"View")[0]!).transform).toEqual([{translateY:-240}]);
 log.positions.set("A",[10,700]);await s.submit();expect(log.focused).toEqual(["B",rtl?"B":"A"]);
});
test("non keyboard field gets accessibility focus",async()=>{
 const s=sample({toggle:true,server:{b:"Pick B"}});await s.submit();
 expect(s.frames()[1]!.props.accessible).toBe(true);
 expect(log.events).toEqual([{host:expect.any(Object),eventType:"focus"}]);
 expect(log.focused).toEqual([]);
});
test("whole error is focused and spoken",async()=>{
 const s=sample({server:{"":"Closed"}});await s.submit();
 expect(one(s.t,"alert").props).toMatchObject({accessible:true,"aria-live":"polite"});
 expect(styleOf(one(s.t,"alert"))).toMatchObject({columnGap:10,paddingTop:11,borderRadius:11});
 expect(textOf(one(s.t,"alert"))).toBe("Closed");expect(log.events).toHaveLength(1);
});
test("pending button sends one typed value",async()=>{
 let release!:()=>void;
 const s=sample({pending:new Promise<void>(r=>{release=r;})});
 await act(async()=>{s.send();s.send();});expect(s.sent).toEqual([1]);
 expect(one(s.t,"form").props["aria-busy"]).toBe(true);
 expect(one(s.t,"button").props["aria-busy"]).toBe(true);
 await act(async()=>{s.send();release();});expect(s.sent).toEqual([1]);
});
test("disabled does not submit",async()=>{const s=sample({disabled:true});await act(async()=>{s.send();});expect(s.sent).toEqual([]);});
test("next and done",async()=>{
 const s=sample();expect(s.inputs().map(n=>n.props.returnKeyType)).toEqual(["next","done"]);
 await s.enter(0);expect(log.focused).toEqual(["B"]);await s.enter(1);expect(s.sent).toEqual([1]);
});
test("own return wins and textarea stays multiline",async()=>{
 const s=sample({own:true,multiline:true});await s.enter(0);expect(s.own).toBe(1);
 expect(s.inputs()[1]!.props.submitBehavior).toBe("newline");expect(s.sent).toEqual([]);expect(log.focused).toEqual([]);
});
test("rejection keeps input and displays the retry sentence",async()=>{
 const old=globalThis.reportError;
 globalThis.reportError=()=>{};
 try {const s=sample({reject:true});s.edit("8");await s.submit();expect(s.form.values.a).toBe("8");
 expect(textOf(one(s.t,"alert"))).toBe("This could not be sent. Nothing is lost, so try again.");}
 finally {globalThis.reportError=old;}
});
test("unknown key retained and warned once",async()=>{
 const warnings:string[]=[]; const old=console.warn;console.warn=v=>warnings.push(v);
 Object.assign(globalThis,{__DEV__:true});
 try {const s=sample({server:{lost:"Where?"}});await s.submit();await s.submit();
 expect(s.form.errors.lost).toBe("Where?");expect(all(s.t,"alert")).toHaveLength(0);
 expect(warnings).toEqual(['Form: the error for "lost" has no field on the screen.']);}
 finally {console.warn=old;Reflect.deleteProperty(globalThis,"__DEV__");}
});
test("one edit draws only field 7",()=>{
 const names=Array.from({length:30},(_,i)=>String(i));
 function Demo(){
  const form=kit.useForm({initial:Object.fromEntries(names.map(n=>[n,""])),onSubmit(){}});
  return <kit.Form form={form}>{names.map(n=><kit.TextField key={n} label={n} {...form.field(n)}/>)}</kit.Form>;
 }
 const t=render(h(Demo));log.draws.clear();
 t.act(()=>void call(byType(t,"TextInput")[7]!,"onChangeText","x"));
 expect(log.draws.get("7")).toBe(1);
 expect(names.filter(n=>n!=="7").map(n=>log.draws.get(n)??0)).toEqual(Array(29).fill(0));
});
test("password without a caller return action advances",async()=>{
 function Demo(){
  const form=kit.useForm({initial:{a:"",b:""},onSubmit(){}});
  return <kit.Form form={form}><kit.PasswordField label="A" {...form.field("a")}/><kit.TextField label="B" {...form.field("b")}/></kit.Form>;
 }
 const t=render(h(Demo));const first=byType(t,"TextInput")[0]!;
 expect(first.props.returnKeyType).toBe("next");
 await act(async()=>{call(first,"onSubmitEditing");});expect(log.focused).toEqual(["B"]);
});
