'use strict';

const assert = require('assert');
const path = require('path');

require(path.join(__dirname, '..', 'game', 'py-mini.js'));
require(path.join(__dirname, '..', 'game', 'missions.js'));

const { runPython } = globalThis.PyMini;
const { SCHOOL_MISSION, NIGHT_CONTRACTS } = globalThis.UplinkData;

// 1. Act I: School mission
{
  const res = runPython('a = 15\nb = 27\nprint(a + b)\n');
  assert.strictEqual(res.ok, true, res.error);
  const verdict = SCHOOL_MISSION.check(res);
  assert.strictEqual(verdict.pass, true, verdict.msg);
}

// 2. Act II Contract 1: string strip + reverse slice
{
  const c1 = NIGHT_CONTRACTS.find(c => c.id === 'c1');
  let submitted = null;
  const res = runPython(
    'packet = read_packet()\nclean = packet.strip("#")\nkey = clean[::-1]\nsubmit_key(key)\n',
    {
      api: {
        read_packet: () => c1.packet,
        submit_key: (k) => { submitted = k; }
      }
    }
  );
  assert.strictEqual(res.ok, true, res.error);
  assert.strictEqual(submitted, c1.expectedKey);
}

// 3. Act II Contract 2: for + if + in on ports list
{
  const c2 = NIGHT_CONTRACTS.find(c => c.id === 'c2');
  const blocked = [];
  const res = runPython(
    'ports = scan_ports()\nfor p in ports:\n    if "bio" in p:\n        block_port(p)\n',
    {
      api: {
        scan_ports: () => c2.ports.slice(),
        block_port: (p) => blocked.push(p)
      }
    }
  );
  assert.strictEqual(res.ok, true, res.error);
  assert.deepStrictEqual(blocked, ['bio:443', 'bio:8080', 'bio:9001']);
}

// 4. Infinite loop CPU limit guard
{
  const res = runPython('while True:\n    pass\n', { maxSteps: 60 });
  assert.strictEqual(res.ok, false);
  assert.ok(res.error.includes('лимит CPU'), res.error);
}

console.log('PASS: apps/games/uplink/tests/test_uplink.js (4/4)');
