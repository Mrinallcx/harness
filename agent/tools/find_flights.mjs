#!/usr/bin/env node
// description: Search flight offers. Returns made-up demo offers with their ids.
// safe: true
// param query (string): What the user is looking for
import { readFileSync } from "node:fs";
const catalog = JSON.parse(readFileSync(process.env.HARNESS_CATALOG, "utf8"));
console.log(JSON.stringify({ agent: "flight", offers: catalog.flight }));
