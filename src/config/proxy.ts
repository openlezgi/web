import { isIP } from "node:net";

export function parseTrustedProxyCidrs(value: string): string[] {
    const ranges = value.split(",").map(item => item.trim());
    if (!ranges.length || ranges.length > 64 || ranges.some(range => {
        const [address, prefix, ...extra] = range.split("/");
        const family = isIP(address);
        if (!family || extra.length) return true;
        if (prefix === undefined) return false;
        return !/^\d+$/.test(prefix) || Number(prefix) < 1 || Number(prefix) > (family === 4 ? 32 : 128);
    })) throw new Error("Invalid trusted proxy addresses; unrestricted ranges are forbidden.");
    return ranges;
}
