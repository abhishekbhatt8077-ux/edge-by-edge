import { test } from "node:test";
import assert from "node:assert/strict";
import { ScrapeError, finalHost, normalizeUrl, privateIp } from "../src/lib/scrape";
import { pairProblem, sameBrand } from "../src/lib/brandInput";
import { sameSite } from "../src/lib/research/net";

test("private, loopback and cloud-metadata addresses are blocked", () => {
  for (const ip of ["127.0.0.1", "10.0.0.5", "192.168.1.1", "172.16.4.4", "169.254.169.254", "100.64.0.1", "0.0.0.0", "::1", "::ffff:127.0.0.1", "fc00::1", "fe80::1"]) {
    assert.equal(privateIp(ip), true, ip);
  }
  for (const ip of ["8.8.8.8", "93.184.216.34", "2606:4700::1111"]) assert.equal(privateIp(ip), false, ip);
});

test("links to private hosts are refused before any request", () => {
  for (const u of ["localhost", "http://localhost:3000", "192.168.0.10", "http://[::1]/", "printer.local"]) {
    assert.throws(() => normalizeUrl(u), ScrapeError, u);
  }
  assert.throws(() => normalizeUrl("not a website"), ScrapeError);
  assert.equal(normalizeUrl("zomato.com").hostname, "zomato.com");
});

test("redirect follower never reaches private addresses", async () => {
  assert.equal(await finalHost("http://localhost"), null);
  assert.equal(await finalHost("http://127.0.0.1"), null);
});

test("site matching allows subdomains, not lookalikes", () => {
  assert.equal(sameSite("https://www.zomato.com/", "zomato.com"), true);
  assert.equal(sameSite("blog.zomato.com", "zomato.com"), true);
  assert.equal(sameSite("notzomato.com", "zomato.com"), false);
  assert.equal(sameSite("swiggy.com", "swiggy.com/instamart"), true);
});

test("brand inputs: empty, short, same brand, sub-brand paths", () => {
  assert.equal(pairProblem("", "")?.msg, "type both brands first");
  assert.equal(pairProblem("boat", "")?.side, "b");
  assert.match(pairProblem("a", "boat")!.msg, /at least 2/);
  assert.equal(sameBrand("Apple", "https://www.apple.com/"), true);
  assert.equal(sameBrand("swiggy.com", "swiggy.com/instamart"), false);
  assert.equal(pairProblem("zepto", "instamart"), null);
});

test("judge lines about technology or our reading limits are caught, marketing critiques pass", async () => {
  const { TECH } = await import("../src/lib/judge");
  for (const t of ["unreadable page and very thin copy", "relies on javascript for core homepage copy", "even automated readers cannot find it", "push its value props into static html", "hidden behind corporate profile notes", "relies entirely on external public profile summaries", "relies so heavily on scripts that it forgot to tell us a story", "relies on bare minimum text snippets", "its instagram was unread"]) assert.equal(TECH.test(t), true, t);
  for (const t of ["a headline that needs coffee", "plays it too safe", "talks to everyone, lands with no one"]) assert.equal(TECH.test(t), false, t);
});
