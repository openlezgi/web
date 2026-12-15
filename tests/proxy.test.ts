import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express from "express";
import { parseTrustedProxyCidrs } from "../src/config/proxy.js";

test("proxy ranges reject unrestricted, malformed and out-of-range settings", () => {
    for (const value of ["0.0.0.0/0", "::/0", "10.0.0.0/33", "::1/129", "true", "127.0.0.1,", "127.0.0.1/1/2"]) assert.throws(()=>parseTrustedProxyCidrs(value));
    assert.deepEqual(parseTrustedProxyCidrs("127.0.0.1/32, ::1/128"),["127.0.0.1/32","::1/128"]);
});

test("address-based trust handles different chain lengths and ignores untrusted forwarded protocol", async () => {
    const app=express(); app.set("trust proxy",parseTrustedProxyCidrs("127.0.0.1/32, 192.0.2.0/24"));
    app.get("/",(req,res)=>res.json({ip:req.ip,secure:req.secure}));
    const server=app.listen(0,"127.0.0.1"); await once(server,"listening");
    const address=server.address();assert.ok(address && typeof address==="object");const origin=`http://127.0.0.1:${address.port}`;
    try {
        for (const chain of ["198.51.100.200, 203.0.113.5", "198.51.100.200, 203.0.113.5, 192.0.2.8"]) {
            const response=await fetch(origin,{headers:{"X-Forwarded-For":chain}});
            assert.equal((await response.json()).ip,"203.0.113.5");
        }
        app.set("trust proxy",parseTrustedProxyCidrs("192.0.2.0/24"));
        const response=await fetch(origin,{headers:{"X-Forwarded-For":"198.51.100.200","X-Forwarded-Proto":"https"}});
        const result=await response.json();assert.equal(result.ip,"127.0.0.1");assert.equal(result.secure,false);
    } finally { await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve())); }
});
