import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
inputCases(p=>h(kit.SearchField,{...p,label:"Find"}));
function sample(value:string) {
 const changes:string[]=[], submissions:string[]=[];
 const t=render(h(kit.SearchField,{label:"Find",value,testID:"query",onChange:(v:string)=>changes.push(v),onSubmit:(v:string)=>submissions.push(v)}));
 return {t,changes,submissions};
}
test("no clear when empty",()=>expect(all(sample("").t,"button")).toHaveLength(0));
test("clear and refocus",()=>{
 const {t,changes}=sample("hat");
 const button=one(t,"button","Clear");
 expect(styleOf(button)).toMatchObject({width:44,minHeight:44});
 press(t,button);
 expect(changes).toEqual([""]);
 expect(log.focused).toEqual(["query"]);
});
test("submit once",()=>{
 const {t,submissions}=sample("hat");
 expect(host(t).props.returnKeyType).toBe("search");
 t.act(()=>void call(host(t),"onSubmitEditing"));
 expect(submissions).toEqual(["hat"]);
});
