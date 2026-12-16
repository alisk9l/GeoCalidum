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
