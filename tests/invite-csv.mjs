import test from "node:test";
import assert from "node:assert/strict";
import { parseInvites, sendBatch } from "../lib/invite-csv.ts";

const parse = text => parseInvites(text, (name,email) => name.length > 1 && email.includes("@"));
test("handles UTF-8 BOM, quoted commas and doubled quotes", () => {
  const rows = parse('\ufeffName,Email\r\n"Okoro, ""Chi""", Test@school.test\r\n');
  assert.deepEqual(rows,[{line:2,name:'Okoro, "Chi"',email:"test@school.test",problem:""}]);
});
test("rejects malformed or oversized files before any invitation", () => {
  for (const body of ["name,email,role\nx,a@b,ADMIN","name,email", 'name,email\n"hello,x@y',
    "name,email\nA,A@a,ADMIN","name,email\n"+"A,a@b\n".repeat(101),"x".repeat(65537)]) {
    assert.throws(()=>parse(body));
  }
});
test("rejects both duplicate addresses, skips invalid students",async()=>{
  const rows = parse("name,email\nAnna,A@a\nBob,a@a\nClare,bad\nDave,d@a");
  const sent=[];
  await sendBatch(rows, async r=>{sent.push(r.email);return "Sent"},()=>{},()=>false);
  assert.deepEqual(sent,["d@a"]);
});
test("stops on a lost response, preserving account checks",async()=>{
  const rows = parse("name,email\nAnna,a@a\nBob,b@b\nCal,c@c");
  const result=[];
  await sendBatch(rows,async r=>{if(r.line===2)return "Existing account";throw Error("timeout")},
    (line,status)=>result.push([line,status]),()=>false);
  assert.deepEqual(result,[[2,"Existing account"],[3,"Check account"]]);
});
test("honours stop after current row and provider pause",async()=>{
  const rows=parse("name,email\nAnna,a@a\nBob,b@b");
  for(const status of ["Sent","Paused"]){
    let count=0;
    await sendBatch(rows,async()=>status,()=>{count++},()=>status==="Sent" && count>0);
    assert.equal(count,1);
  }
});

test("skips sample addresses",()=>{
  assert.ok(parse("name,email\nAda,ada@example.com")[0].problem);
});
