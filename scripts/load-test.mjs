#!/usr/bin/env node
/**
 * HELPMORE GLOBAL — Node.js Concurrency & Verification Load Tester
 * Usage:
 *   node scripts/load-test.mjs --url http://localhost:3000 --concurrency 20 --requests 100
 *   node scripts/load-test.mjs --url http://localhost:3000 --concurrency 20 --requests 100 --live-submit
 */

import crypto from 'node:crypto';

const args = process.argv.slice(2);
function getArg(name, fallback) {
  const idx = args.indexOf(name);
  if (idx !== -1 && args[idx + 1]) return args[idx + 1];
  return fallback;
}

const baseUrl = getArg('--url', 'http://localhost:3000').replace(/\/+$/, '');
const concurrency = Math.max(1, Number.parseInt(getArg('--concurrency', '10'), 10));
const totalRequests = Math.max(1, Number.parseInt(getArg('--requests', '50'), 10));
const liveSubmit = args.includes('--live-submit');

const STATES = ['Lagos', 'FCT Abuja', 'Oyo', 'Rivers', 'Kano', 'Enugu', 'Kaduna'];
const LEVELS = ['100 Level', '200 Level', '300 Level', '400 Level'];
const CHOICES = ['Laptop', '₦175,000 Grant'];

function parseMathQuestion(question) {
  const match = /(\d+)\s*\+\s*(\d+)/.exec(question || '');
  if (!match) return null;
  return String(Number(match[1]) + Number(match[2]));
}

async function runSingleIteration(index) {
  const started = performance.now();

  if (!liveSubmit) {
    const res = await fetch(`${baseUrl}/api/challenge`);
    const elapsed = performance.now() - started;
    return { status: res.status, elapsed };
  }

  const chalRes = await fetch(`${baseUrl}/api/challenge`);
  if (!chalRes.ok) {
    return { status: chalRes.status, elapsed: performance.now() - started };
  }
  const chal = await chalRes.json();
  const answer = parseMathQuestion(chal.question);
  if (!answer) {
    return { status: 0, elapsed: performance.now() - started };
  }

  const suffix = String(10000000 + index).slice(-8);
  const phone = `0803${suffix}`;

  const regRes = await fetch(`${baseUrl}/api/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: `Staging Test Student ${index}`,
      school: 'University of Lagos (UNILAG)',
      matricNo: `TST/2026/${suffix}`,
      course: 'Computer Science',
      level: LEVELS[index % LEVELS.length],
      phone,
      whatsapp: phone,
      state: STATES[index % STATES.length],
      choice: CHOICES[index % CHOICES.length],
      reason: 'Automated staging load test verification for HELPMORE GLOBAL concurrency.',
      idempotencyKey: crypto.randomUUID(),
      challengeToken: chal.token,
      challengeAnswer: answer,
      website: '',
    }),
  });

  return { status: regRes.status, elapsed: performance.now() - started };
}

async function main() {
  console.log(`Target: ${baseUrl}`);
  console.log(`Mode: ${liveSubmit ? 'LIVE STAGING SUBMIT' : 'CHALLENGE & HEALTH BENCHMARK'}`);
  console.log(`Requests: ${totalRequests}, Concurrency: ${concurrency}\n`);

  const health = await fetch(`${baseUrl}/api/health`).then((r) => r.json()).catch(() => null);
  console.log('Health check:', health);

  const latencies = [];
  const statusCounts = new Map();
  let nextIdx = 0;

  async function worker() {
    while (true) {
      const current = nextIdx++;
      if (current >= totalRequests) break;
      try {
        const result = await runSingleIteration(current);
        latencies.push(result.elapsed);
        statusCounts.set(result.status, (statusCounts.get(result.status) ?? 0) + 1);
      } catch {
        statusCounts.set('ERR', (statusCounts.get('ERR') ?? 0) + 1);
      }
    }
  }

  const wallStart = performance.now();
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  const wallMs = performance.now() - wallStart;

  latencies.sort((a, b) => a - b);
  const p50 = latencies[Math.floor(latencies.length * 0.5)] ?? 0;
  const p95 = latencies[Math.floor(latencies.length * 0.95)] ?? 0;
  const p99 = latencies[Math.floor(latencies.length * 0.99)] ?? 0;

  console.log('\n--- Results ---');
  console.log(`Total time: ${(wallMs / 1000).toFixed(2)}s`);
  console.log(`Throughput: ${((totalRequests / wallMs) * 1000).toFixed(1)} req/s`);
  console.log(`Latency p50=${p50.toFixed(1)}ms p95=${p95.toFixed(1)}ms p99=${p99.toFixed(1)}ms`);
  console.log('Status codes:', Object.fromEntries(statusCounts));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
