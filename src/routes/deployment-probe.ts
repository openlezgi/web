import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { env } from "../config/env.js";

const router = Router();
// Disabled unless a temporary deployment token is configured. Remove the token
// after verifying proxy boundaries; never log it or put it in a query string.
router.get("/deployment-probe", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    const expected = env.DEPLOYMENT_PROBE_TOKEN;
    const received = req.get("authorization") ?? "";
    const supplied = Buffer.from(received);
    const required = Buffer.from(`Bearer ${expected ?? ""}`);
    if (!expected || supplied.length !== required.length || !timingSafeEqual(supplied, required)) {
        res.sendStatus(404); return;
    }
    res.json({ ip: req.ip, ips: req.ips, peer: req.socket.remoteAddress,
        forwardedFor: req.get("x-forwarded-for") ?? null,
        forwardedProto: req.get("x-forwarded-proto") ?? null,
        connectingIp: req.get("cf-connecting-ip") ?? null,
        secure: req.secure });
});
export default router;
