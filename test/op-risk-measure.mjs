import { spawnSync } from "node:child_process";
import { performance } from "node:perf_hooks";

/** @typedef {{ pass: boolean, ms: number, peakRssMb: number | null, heapMb: number, stdout: string, stderr: string, status: number | null, findings: string[] }} OpResult */

const reportRows = [];

export function scaleSize() {
  return process.env.SDD_SCALE === "1" ? 500 : 10;
}

export function isFullScale() {
  return process.env.SDD_SCALE === "1";
}

/**
 * @param {string} simulation
 * @param {string} operation
 * @param {() => { pass: boolean, findings?: string[] }} fn
 * @returns {OpResult}
 */
export function measureOp(simulation, operation, fn) {
  const heapBefore = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  const { pass, findings = [] } = fn();
  const t1 = performance.now();
  const heapAfter = process.memoryUsage();
  const row = {
    simulation,
    operation,
    pass,
    ms: Math.round(t1 - t0),
    peakRssMb: null,
    heapMb: Math.round(Math.max(heapBefore, heapAfter.heapUsed, heapAfter.rss) / 1024 / 1024),
    findings,
  };
  reportRows.push(row);
  return row;
}

/**
 * Run a shell command under GNU time when available for Max resident set size.
 * @param {string} simulation
 * @param {string} operation
 * @param {string} command
 * @param {string} cwd
 * @param {(status: number, stdout: string, stderr: string) => { pass: boolean, findings?: string[] }} assess
 */
export function measureShell(simulation, operation, command, cwd, assess) {
  const timeBin = "/usr/bin/time";
  const wrapped = `${timeBin} -v bash -lc ${JSON.stringify(command)}`;
  const heapBefore = process.memoryUsage().heapUsed;
  const t0 = performance.now();
  const result = spawnSync("bash", ["-lc", wrapped], { cwd, encoding: "utf8", env: process.env });
  const t1 = performance.now();
  const heapAfter = process.memoryUsage();
  let peakRssMb = null;
  const rssMatch = /Maximum resident set size \(kbytes\):\s*(\d+)/.exec(result.stderr || "");
  if (rssMatch) peakRssMb = Math.round(Number(rssMatch[1]) / 1024);
  const { pass, findings = [] } = assess(result.status ?? 1, result.stdout || "", result.stderr || "");
  const row = {
    simulation,
    operation,
    pass,
    ms: Math.round(t1 - t0),
    peakRssMb,
    heapMb: Math.round(Math.max(heapBefore, heapAfter.heapUsed, heapAfter.rss) / 1024 / 1024),
    findings,
  };
  reportRows.push(row);
  return row;
}

export function flushOperationalRiskReport() {
  const payload = {
    scale: scaleSize(),
    fullScale: isFullScale(),
    rows: reportRows,
  };
  console.log(`\n--- OPERATIONAL_RISK_REPORT ---\n${JSON.stringify(payload, null, 2)}\n--- END OPERATIONAL_RISK_REPORT ---\n`);
  return payload;
}

export function resetReport() {
  reportRows.length = 0;
}