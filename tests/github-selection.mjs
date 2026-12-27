import test from "node:test";
import assert from "node:assert/strict";
import {projectChoices,taskBinding} from "../lib/github-selection.ts";

const pin={folder:"calculator",version:"1.0.0",revision:"a".repeat(40),tasks:["task-0"],id:"verified"};
const versions=[pin,{...pin,revision:"b".repeat(40)},{...pin,folder:"other"}];
test("current pin stays available when GitHub is unavailable",()=>{
  assert.deepEqual(projectChoices(null,pin,"calculator").map(v=>v.value),["keep"]);
});
test("same version at a new SHA requires an explicit change",()=>{
  assert.deepEqual(projectChoices(versions,pin,"calculator").map(v=>v.value),["keep","1.0.0@"+"b".repeat(40)]);
});
test("changing folders cannot retain a previous pin",()=>{
  assert.deepEqual(projectChoices(versions,pin,"other").map(v=>v.value),["1.0.0@"+pin.revision]);
  assert.deepEqual(projectChoices(versions,null,""),[]);
});
test("task mapping uses a folder with a version, or neither",()=>{
  const fields=new FormData();
  fields.set("githubTask","task-0");
  assert.equal(taskBinding(fields).github_task_folder,null);
  fields.set("versionPin","verified");
  assert.deepEqual(taskBinding(fields),{github_version_id:"verified",github_task_folder:"task-0"});
  fields.set("githubTask","-");
  assert.equal(taskBinding(fields).github_version_id,null);
});
