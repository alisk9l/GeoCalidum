const assert = require("node:assert/strict");
const mod = { exports: {} };
new Function(
  "module",
  "exports",
  require("esbuild").buildSync({
    entryPoints: ["model.ts"],
    bundle: true,
    format: "cjs",
    write: false,
  }).outputFiles[0].text,
)(mod, mod.exports);
const { H, route, group, band, monitor, drop, seed } = mod.exports;
for (let [entr, A] of [
  [false, [19.9, 20, 20.9, 21, 23, 23.1, 24, 24.1, NaN]],
  [true, [13.9, 14, 15.9, 16, 18, 18.1, 20, 20.1, NaN]],
])
  assert.deepEqual(
    A.map((v) => band(v, entr)),
    [4, 3, 3, 2, 2, 1, 1, 0, 5],
  );
const state = seed();
for (let h of H) {
  let path = route(state.pipes, h.id);
  assert.equal(path.at(-1), 1);
}
for (let p of state.pipes)
  if (p.parent)
    assert.deepEqual(
      p.p[0],
      state.pipes.find((a) => a.id === p.parent).p.at(-1),
    );
const { p, homes } = group(state.pipes);
state.sim = { start: 0, ids: homes.map((a) => a.id) };
let ids = monitor(state, 10000, false)
  .filter((h) => h.loss > 0)
  .map((h) => h.id);
assert.equal(ids.length, 3);
assert.equal(
  route(state.pipes, ids[0]).find((k) =>
    ids.every((id) => route(state.pipes, id).includes(k)),
  ),
  p.id,
);
assert.equal(drop({ ...state.sim, fix: 10000, depth: 5.5 }, 17000), 0);
console.log("OK", H.length, state.pipes.length, state.sensors.length);
assert.equal(seed().sensors.length, 200);
for (const h of H) {
  const list = seed().sensors.filter((s) => s.home === h.id);
  assert.deepEqual(
    list.filter((s) => !s.e).map((s) => s.floor),
    [1, Math.ceil(h.l / 2), h.l],
  );
  assert.deepEqual(
    list.filter((s) => s.e).map((s) => s.floor),
    [1],
  );
}
const legacy = seed();
delete legacy.layoutVersion;
legacy.tickets = [{ id: 7 }];
legacy.sensors.push({ ...legacy.sensors[0], id: "manual" });
const migrated = mod.exports.normalizeLayout(legacy);
assert.equal(migrated.sensors.length, 201);
assert.deepEqual(migrated.tickets, legacy.tickets);
assert.equal(mod.exports.normalizeLayout(migrated), migrated);
const sample = seed();
const residents = () => monitor(sample, 0, false, true)[0];
assert.ok(Number.isFinite(residents().t));
assert.deepEqual(residents().sensors, []);
assert.ok(Number.isNaN(residents().min));
sample.sensors[0].off = true;
assert.equal(residents().band, 5);
assert.ok(Number.isNaN(residents().t));
assert.ok(Number.isFinite(monitor(sample, 0, true, true)[0].t));
assert.ok(Number.isFinite(monitor(sample, 0, false)[0].t));
const findHomes = mod.exports.findHomes;
const addresses = [{n:"проспект Ленина 10/1"}, {n:"проспект Ленина 10"}];
assert.equal(findHomes(addresses, "пр-т Ленина, д. 10")[0], addresses[1]);
assert.equal(findHomes(addresses, "Ленина дом 10/1")[0], addresses[0]);
assert.deepEqual(findHomes(addresses, "   "), []);
assert.ok(state.pipes.every(p => p.z < 0));
const oldNet = seed();
oldNet.pipes = oldNet.pipes.map(p => ({...p,z:2.4}));
oldNet.tickets.push({id:9});
const restored = mod.exports.normalizeLayout(oldNet);
assert.ok(restored.pipes.every(p => p.z < 0));
assert.deepEqual(restored.tickets,oldNet.tickets);
assert.equal(mod.exports.names[0],"Жарко");
