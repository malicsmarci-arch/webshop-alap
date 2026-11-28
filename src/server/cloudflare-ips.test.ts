import { describe, expect, it } from "vitest";
import { CLOUDFLARE_IPV4, CLOUDFLARE_IPV6, isCloudflareIp } from "./cloudflare-ips";

describe("Cloudflare edge-címek felismerése", () => {
  it("IPv4: tartományon belül és kívül, határok", () => {
    expect(isCloudflareIp("172.70.1.2")).toBe(true); // 172.64.0.0/13
    expect(isCloudflareIp("104.16.0.0")).toBe(true);
    expect(isCloudflareIp("104.23.255.255")).toBe(true);
    expect(isCloudflareIp("104.24.0.0")).toBe(true); // 104.24.0.0/14
    expect(isCloudflareIp("104.28.0.0")).toBe(false);
    expect(isCloudflareIp("1.1.1.1")).toBe(false); // a Cloudflare DNS-e, nem edge-proxy tartomány
    expect(isCloudflareIp("::ffff:162.158.10.10")).toBe(true);
    expect(isCloudflareIp("999.1.1.1")).toBe(false);
  });
  it("IPv6: tömörített alak, határok, érvénytelen bemenet", () => {
    expect(isCloudflareIp("2606:4700::6810:84e5")).toBe(true);
    expect(isCloudflareIp("[2400:cb00:2049:1::a29f:1804]")).toBe(true);
    expect(isCloudflareIp("2a06:98c7:ffff::1")).toBe(true); // /29
    expect(isCloudflareIp("2a06:98c8::1")).toBe(false);
    expect(isCloudflareIp("2001:db8::1")).toBe(false);
    expect(isCloudflareIp("nem-ip")).toBe(false);
    expect(isCloudflareIp("1:2:3")).toBe(false);
  });
  it("a lista formátuma érvényes CIDR", () => {
    for (const c of CLOUDFLARE_IPV4) expect(c).toMatch(/^\d+\.\d+\.\d+\.\d+\/\d{1,2}$/);
    for (const c of CLOUDFLARE_IPV6) expect(c).toMatch(/^[0-9a-f:]+\/\d{1,3}$/);
  });
});
