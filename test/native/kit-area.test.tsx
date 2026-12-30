import "./kit-setup";
import { expect, test } from "bun:test";
import { h, render, one, setup, styleOf, press, call, log, byType, textOf, all } from "./kit-utils";
import { updateNativeEnv } from "../../packages/cordwain/src/native";
import { inputCases, host, focus } from "./kit-input-cases";
const kit = await import("../../packages/cordwain/src/kit-native");
setup();
inputCases(p=>h(kit.Area,p));
test("grow and scroll then shrink",()=>{
 const t=render(h(kit.Area,{value:"",onChange(){},rows:2,maxRows:4}));
 const check=(height:number,expected:number,scroll:boolean)=>{
  t.act(()=>void call(host(t),"onContentSizeChange",{nativeEvent:{contentSize:{height,width:300}}}));
  expect(styleOf(host(t)).height).toBe(expected);
  expect(host(t).props.scrollEnabled).toBe(scroll);
 };
 expect(host(t).props.multiline).toBe(true);
 check(22,44,false);check(66,66,false);check(110,88,true);check(44,44,false);
});
