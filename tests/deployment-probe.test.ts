import assert from "node:assert/strict";
import {once} from "node:events";
import {test} from "node:test";
import express from "express";
Object.assign(process.env,{DOTENV_CONFIG_PATH:"/dev/null",NODE_ENV:"test",ADMIN_ENABLED:"false",CONTRIBUTIONS_ENABLED:"false",TURNSTILE_ENABLED:"false"});
const {env}=await import("../src/config/env.js");
const {default:router}=await import("../src/routes/deployment-probe.js");
test("deployment probe hides topology unless its temporary bearer token matches",async()=>{
 const app=express();app.use(router);const server=app.listen(0,"127.0.0.1");await once(server,"listening");
 const address=server.address();assert.ok(address&&typeof address==="object");const origin=`http://127.0.0.1:${address.port}/deployment-probe`;
 try{
  assert.equal((await fetch(origin)).status,404);
  env.DEPLOYMENT_PROBE_TOKEN="synthetic-probe-token-for-tests-only";
  assert.equal((await fetch(origin,{headers:{Authorization:"Bearer wrong"}})).status,404);
  const good=await fetch(origin,{headers:{Authorization:`Bearer ${env.DEPLOYMENT_PROBE_TOKEN}`}});
  assert.equal(good.status,200);assert.equal(good.headers.get("cache-control"),"no-store");
  assert.ok((await good.json()).peer);
  env.DEPLOYMENT_PROBE_TOKEN=undefined;
  assert.equal((await fetch(origin)).status,404);
 }finally{await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
});
