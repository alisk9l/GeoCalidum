import city from "./data.json";
export const H = city.b.filter((h) => h.a),
  house = (id: number) => H.find((h) => h.id === id);
export const colors = [
    "#ff564b",
    "#ece1c3",
    "#32d5a0",
    "#ffda54",
    "#469fff",
    "#8493a6",
  ],
  names = [
    "Жарко",
    "Тепло",
    "Оптимально",
    "Прохладно",
    "Холодно",
    "Нет данных",
  ];
export function band(t: number, e = false) {
  let [a, b, c, d] = e ? [14, 16, 18, 20] : [20, 21, 23, 24];
  return !Number.isFinite(t)
    ? 5
    : t < a
      ? 4
      : t < b
        ? 3
        : t <= c
          ? 2
          : t <= d
            ? 1
            : 0;
}
export function route(pipes, id) {
  let p = pipes.find((p) => p.house === id),
    out = [];
  while (p && !out.includes(p.id)) {
    out.push(p.id);
    p = pipes.find((q) => q.id === p.parent);
  }
  return out;
}
export function group(pipes) {
  let routes = H.map((h) => route(pipes, h.id));
  return pipes
    .map((p) => ({ p, homes: H.filter((h, i) => routes[i].includes(p.id)) }))
    .filter((a) => a.homes.length >= 2)
    .sort((a, b) => score(a) - score(b))[0];
  function score(a) {
    let [x, y] = a.p.p.at(-1);
    return (
      Math.abs(a.homes.length - 3) * 200 +
      Math.hypot(x, y - 50) +
      (a.p.d === 500 ? 150 : 0)
    );
  }
}
function initialSensors(legacy = false) {
  let sensors = H.flatMap((h, i) =>
    (legacy
      ? Array.from({ length: h.l * 2 }, (_, j) => j)
      : [0, 1, 2 * (Math.ceil(h.l / 2) - 1), 2 * (h.l - 1)]
    ).map((j) => {
      let e = !!(j % 2),
        base = [22.2, 21.6, 20.5, 23.5, 22.7, 21.8, 19.1, 22.4, 24.7, 21.4][
          i % 10
        ];
      return {
        id: h.id + "-" + j,
        home: h.id,
        floor: 1 + Math.floor(j / 2),
        e,
        temp: +(
          (e ? 17 + (base - 22) * 0.86 : base) +
          Math.sin(i + j) * 0.45
        ).toFixed(1),
        off: i === 12 || (i === 20 && j === 0),
      };
    }),
  );
  return sensors;
}
export function normalizeLayout(state) {
  if (state.pipes.some(p => p.z >= 0)) {
    state = { ...state, pipes: state.pipes.map(p => p.z >= 0 ? {...p, z:-2} : p) };
  }
  if (state.layoutVersion === 2) return state;
  const standard = new Set(initialSensors().map((s) => s.id));
  const legacy = new Map(initialSensors(true).map((s) => [s.id, s]));
  const sensors = state.sensors.filter((s) => {
    const original = legacy.get(s.id);
    return (
      !original ||
      standard.has(s.id) ||
      Object.keys(original).some((key) => original[key] !== s[key])
    );
  });
  return { ...state, sensors, layoutVersion: 2 };
}
export function seed() {
  return {
    pipes: city.pipes,
    layoutVersion: 2,
    sensors: initialSensors(),
    tickets: [],
    ack: [],
    sim: null,
    rev: 0,
  };
}
export const fmt = (t) =>
  Number.isFinite(t) ? t.toFixed(1).replace(".", ",") + "°" : "—";
export const avg = (a) =>
  a.length ? +(a.reduce((s, n) => s + n, 0) / a.length).toFixed(1) : NaN;
export function drop(sim, now) {
  if (!sim) return 0;
  return sim.fix
    ? Math.max(0, sim.depth - (now - sim.fix) / 1200)
    : Math.min(5.5, Math.max(0, (now - sim.start) / 1700));
}
export function monitor(state, now, e, resident = false) {
  let delta = drop(state.sim, now);
  return H.map((h) => {
    let loss = state.sim?.ids.includes(h.id) ? delta : 0;
    let sensors = state.sensors
      .filter((s) => s.home === h.id)
      .map((s) => ({ ...s, v: s.off ? NaN : +(s.temp - loss).toFixed(1) }));
    let temps = sensors.filter((s) => s.e === e && !s.off).map((s) => s.v),
      t = resident && !e && temps.length < 3 ? NaN : avg(temps);
    return {
      ...h,
      t,
      sensors: resident ? [] : sensors,
      loss,
      band: band(t, e),
      min: !resident && temps.length ? Math.min(...temps) : NaN,
    };
  });
}
export function findHomes(homes, query: string) {
  const clean = (s: string) => s.toLowerCase()
    .replace(/проспект|пр-т|улица|ул[.]|дом|д[.]|№|,|\s/g, "");
  const term = clean(query);
  if (!term) return [];
  return homes.filter(h => clean(h.n).includes(term))
    .sort((a,b) => Number(clean(b.n) === term) - Number(clean(a.n) === term));
}
