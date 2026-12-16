import React, { useEffect, useRef, useState as use } from "react";
import { createRoot } from "react-dom/client";
import { get, update } from "idb-keyval";
import {
  Map as MapIcon,
  MapPin,
  ChartNoAxesCombined,
  ClipboardList,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Plus,
  Minus,
  Sun,
  Moon,
  LocateFixed,
  Layers,
  TriangleAlert,
  Search,
  Bell,
  Building2,
  Radio,
  UserRound,
  HardHat,
  Activity,
  Box,
  Network,
  PencilRuler,
  X,
  Thermometer,
  Compass,
  ArrowLeft,
  Check,
  Trash2,
  Undo2,
  Play,
  Menu,
  Info,
  RotateCw,
  RotateCcw,
} from "lucide-react";
import { atlas } from "./scene";
import Cut from "./cut";
import {
  seed,
  H,
  colors,
  names,
  monitor,
  fmt,
  avg,
  band,
  drop,
  group,
  route,
  house,
} from "./model";
import "maplibre-gl/dist/maplibre-gl.css";
import "./ui.css";
const bus = new BroadcastChannel("geocalidum-v1"),
  key = "tg1",
  init = seed();
let clock = (t) =>
  new Date(t).toLocaleTimeString("ru", {
    timeZone: "Asia/Yakutsk",
    hour: "2-digit",
    minute: "2-digit",
  });
let addr = (n) => n.replace("проспект", "пр-т").replace("улица", "ул.");
function Icon({ I, title, click }) {
  return (
    <button className="icon" title={title} aria-label={title} onClick={click}>
      <I />
    </button>
  );
}
function Tabs({ list, value, set }) {
  return (
    <div className="tabs">
      {list.map((v, i) => (
        <button
          key={i}
          aria-pressed={value === i}
          className={value === i ? "on" : ""}
          onClick={() => set(i)}
        >
          {v}
        </button>
      ))}
    </div>
  );
}
function Chart({ h }) {
  let [k, K] = use(0);
  if (!Number.isFinite(h.t)) return <p>Нет показаний</p>;
  let a = Array.from(
      { length: [24, 28, 30][k] },
      (_, i) => 0.42 * Math.sin(i * 1.1 + k) + 0.24 * Math.cos(i * 0.64 + h.id),
    ),
    last = a.at(-1);
  let data = a.map(
      (v, i) => h.t + (i === a.length - 1 ? 0 : h.loss + v - last),
    ),
    min = Math.min(...data) - 0.3,
    max = Math.max(...data) + 0.3;
  let line = data
    .map((v, i) =>
      [(i * 273) / (a.length - 1), 82 - (76 * (v - min)) / (max - min)].join(
        ",",
      ),
    )
    .join(" ");
  return (
    <>
      <Tabs list={["Сутки", "Неделя", "Месяц"]} value={k} set={K} />
      <svg
        viewBox="0 0 310 94"
        className="chart"
        role="img"
        aria-label={
          "Динамика температуры, минимум " +
          fmt(Math.min(...data)) +
          ", максимум " +
          fmt(Math.max(...data))
        }
      >
        {[max, (max + min) / 2, min].map((v, i) => (
          <g key={i}>
            <path d={"M0 " + (6 + i * 38) + "h273"} stroke="#344457" />
            <text x="278" y={11 + i * 38} fill="#abbccd" fontSize="10">
              {fmt(v)}
            </text>
          </g>
        ))}
        <polygon points={"0,90 " + line + " 273,90"} fill="#39d9ad22" />
        <polyline fill="none" stroke="#44dfb5" strokeWidth="2" points={line} />
      </svg>
      <small className="row">
        {["24 ч назад", "7 дней назад", "30 дней назад"][k]}
        <span>Сейчас</span>
      </small>
    </>
  );
}
function App() {
  const [level, setLevel] = use(-1);
  const [lookup, findAddress] = use(false);

  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (lookup) {
      search.current?.focus();
      findAddress(false);
    }
  }, [lookup]);
  useEffect(() => {
    function keydown(e) {
      if (e.key === "Escape") {
        if (role) R(false);
        else if (q) Q("");
        else if (level >= 0) setLevel(-1);
        else V(false);
      }
    }
    function outside(e) {
      if (!e.target.closest(".popup,.role")) R(false);
    }
    document.addEventListener("keydown", keydown);
    document.addEventListener("pointerdown", outside);
    return () => {
      document.removeEventListener("keydown", keydown);
      document.removeEventListener("pointerdown", outside);
    };
  });
  let [state, S] = use<any>(init),
    [tab, T] = use("Карта"),
    [op, O] = use(!location.search.includes("resident")),
    [role, R] = use(false),
    [now, N] = use(Date.now()),
    [sel, A] = use(0),
    [day, D] = use(false),
    [under, U] = use(false),
    [show, W] = use(true),
    [entr, E] = use(0),
    [labels, L] = use(true),
    [q, Q] = use(""),
    [floor, F] = use(1),
    [cut, C] = use(false),
    [msg, M] = use(""),
    [draft, B] = use<any>(null),
    [line, P] = use(0),
    [point, J] = use(-1),
    [ed, Ed] = use(0),
    [sensor, G] = use(""),
    [text, Y] = use(""),
    [open, V] = use(innerWidth > 750),
    [undo, Z] = use([]),
    [loaded, Ready] = use(false);
  let view = useRef<any>(null),
    handler = useRef<any>(null),
    label = useRef(null),
    container = useRef(null);
  let db = draft || state,
    pipes = db.pipes,
    sim = state.sim,
    depth = drop(sim, now),
    homes = monitor(db, now, !!entr),
    h = homes.find((a) => a.id === sel),
    p = pipes.find((a) => a.id === line),
    s = db.sensors.find((s) => s.id === sensor),
    issue = sim && depth >= 0.9 && !sim.fix,
    admin = tab === "Редактор",
    bad = db.sensors.filter((a) => a.off),
    temps = homes.map((a) => a.t).filter(Number.isFinite),
    cold = homes.filter((h) => h.band === 4),
    hot = homes.filter((h) => h.band === 0);
  let alerts = [
    ...(issue
      ? [
          {
            key: "sim" + sim.start,
            title: "Падение на " + fmt(depth) + "C · ветка №" + sim.pipe,
            id: sim.ids[0],
          },
        ]
      : []),
    ...bad
      .filter((a, i) => bad.findIndex((b) => b.home === a.home) === i)
      .map((a) => ({
        key: a.id,
        title:
          "Нет связи · " +
          bad.filter((b) => b.home === a.home).length +
          " датч.",
        id: a.home,
      })),
    ...cold.map((a) => ({
      key: "c" + a.id + entr,
      title: "Ниже нормы · " + fmt(a.t) + "C",
      id: a.id,
    })),
    ...hot.map((a) => ({
      key: "h" + a.id + entr,
      title: "Перегрев · " + fmt(a.t) + "C",
      id: a.id,
    })),
  ];
  let declining = homes.filter((a) => a.loss >= 0.9 && Number.isFinite(a.t)),
    common =
      declining.length > 1
        ? route(pipes, declining[0].id).find((n) =>
            declining.every((a) => route(pipes, a.id).includes(n)),
          )
        : null;
  let rate = sim && !sim.fix ? Math.max(0, depth - drop(sim, now - 1700)) : 0;
  let prediction = avg(declining.map((a) => a.t - rate));
  let unread = alerts.filter((a) => !state.ack.includes(a.key));
  const filtered = level >= 0 && tab === "Карта" && !q;
  async function commit(change, notice = "") {
    try {
      let fresh;
      await update(key, (old) => {
        let base = old || init;
        fresh = { ...base, ...change(base), rev: base.rev + 1 };
        return fresh;
      });
      S(fresh);
      bus.postMessage(fresh);
      if (notice) M(notice);
      return true;
    } catch {
      M("Не удалось сохранить. Проверьте доступ к IndexedDB.");
      return false;
    }
  }
  useEffect(() => {
    get(key)
      .then((d) => {
        if (d) S(d);
        Ready(true);
      })
      .catch(() => M("Хранилище недоступно"));
    bus.onmessage = (e) => S((old) => (old.rev < e.data.rev ? e.data : old));
    let timer = setInterval(() => N(Date.now()), 500);
    view.current = atlas(container.current, label.current, (...a) =>
      handler.current(...a),
    );
    return () => {
      clearInterval(timer);
      view.current.destroy();
    };
  }, []);
  useEffect(() => {
    if (msg) {
      let id = setTimeout(() => M(""), 3500);
      return () => clearTimeout(id);
    }
  }, [msg]);
  useEffect(() => {
    view.current.update({
      level: filtered ? level : -1,
      homes,
      sel: admin ? 0 : sel,
      day,
      show,
      under,
      pipes,
      line: admin ? line : 0,
      fault: issue ? common : 0,
    });
  }, [
    state,
    depth,
    level,
    filtered,
    sel,
    day,
    show,
    under,
    draft,
    line,
    entr,
    labels,
    tab,
    open,
  ]);
  function panel(t) {
    if (
      admin &&
      draft &&
      t !== "Редактор" &&
      undo.length &&
      !confirm("Отменить несохранённые изменения?")
    )
      return false;
    if (t !== "Редактор") {
      B(null);
      Z([]);
      J(-1);
      P(0);
    }
    setLevel(-1);
    T(t);
    V(true);
    R(false);
    Q("");
    C(false);
    if (t !== "Дом" && t !== "Обращение") A(0);
    return true;
  }
  function focus(a) {
    if (!a || !panel("Дом")) return;
    A(a.id);
    F(1);
    view.current.go(a);
    U(true);
  }
  function patch(kind, data) {
    Z((a) => [...a.slice(-24), db]);
    B({ ...db, [kind]: data });
  }
  function pipeChange(ch) {
    patch(
      "pipes",
      pipes.map((x) => (x === p ? { ...x, ...ch } : x)),
    );
  }
  function sensorChange(ch) {
    patch(
      "sensors",
      db.sensors.map((x) => (x === s ? { ...x, ...ch } : x)),
    );
  }
  function choosePipe(id) {
    P(id);
    J(-1);
    Ed(0);
  }
  handler.current = (id, pid, xy) => {
    if (admin) {
      if (!ed && p && point > 0 && point < p.p.length - 1) {
        let arr = p.p.slice();
        arr[point] = xy.map((n) => +n.toFixed(1));
        pipeChange({ p: arr });
        J(-1);
        V(true);
        return;
      }
      if (!ed && pid) {
        choosePipe(pid);
        V(true);
        return;
      }
      if (id) {
        if (ed) {
          G(db.sensors.find((a) => a.home === id)?.id || "");
          A(id);
        } else choosePipe(pipes.find((v) => v.house === id)?.id);
        V(true);
      }
      return;
    }
    if (id) focus(homes.find((a) => a.id === id));
    else if (tab === "Дом") panel("Карта");
  };
  function editor() {
    if (active) {
      M("Дождитесь завершения ремонта");
      return;
    }
    panel("Редактор");
    B(state);
    Z([]);
    W(true);
    U(true);
    let a = h || homes[21];
    A(a.id);
    choosePipe(pipes.find((v) => v.house === a.id).id);
    G(a.sensors[0]?.id || "");
    view.current.go(a, 18.6);
  }
  function start() {
    let a = group(state.pipes);
    if (!a) return;
    let [x, y] = a.p.p.at(-1);
    view.current.go(
      {
        x: (x + avg(a.homes.map((h) => h.x))) / 2,
        y: (y + avg(a.homes.map((h) => h.y))) / 2,
      },
      innerWidth > 750 ? 17.1 : 16.5,
    );
    panel("Карта");
    W(true);
    U(true);
    E(0);
    commit(() => ({
      sim: { start: Date.now(), ids: a.homes.map((h) => h.id), pipe: a.p.id },
    }));
  }
  function ticket(accident = false) {
    let id = accident ? sim.ids[0] : sel,
      note = accident
        ? "Проверить ветку №" +
          sim.pipe +
          " · " +
          sim.ids.map((id) => addr(house(id).n)).join(", ")
        : text.trim();
    if (!note) return;
    commit(
      (a) => ({
        tickets: [
          {
            id: Date.now(),
            home: id,
            note,
            status: 0,
            accident: accident ? sim.start : 0,
          },
          ...a.tickets,
        ],
      }),
      "Заявка зарегистрирована",
    );
    Y("");
    panel("Заявки");
  }
  let status = ["Новая", "В работе", "Закрыта"];
  function fix() {
    commit(
      (a) => ({
        sim: { ...a.sim, fix: Date.now(), depth: drop(a.sim, Date.now()) },
        tickets: a.tickets.map((t) =>
          t.accident === a.sim.start ? { ...t, status: 2 } : t,
        ),
      }),
      "Ремонт завершён. Температура растёт",
    );
    panel("Карта");
  }
  const tabs = [
    ["Карта", MapIcon],
    ["Заявки", ClipboardList],
    ["Аналитика", ChartNoAxesCombined],
  ];
  let active = sim && (!sim.fix || depth > 0),
    aTicket = sim && state.tickets.find((t) => t.accident === sim.start);
  let normal = q.toLowerCase().replace(/проспект|пр-т|ул\.|улица|,|\s/g, "");
  let found = homes.filter((a) =>
    a.n
      .toLowerCase()
      .replace(/проспект|улица|\s/g, "")
      .includes(normal),
  );
  function toggle(I, title, v, fn) {
    return (
      <button
        className="row layer"
        role="switch"
        aria-checked={v}
        onClick={() => fn(!v)}
      >
        <I />
        {title}
        <i className={v ? "tog yes" : "tog"} />
      </button>
    );
  }
  function roles(res) {
    if (!panel("Карта")) return;
    O(res);
    if (location.protocol !== "file:")
      history.replaceState(
        null,
        "",
        location.pathname + (res ? "" : "?resident"),
      );
  }
  const options = homes.map((a) => (
    <option key={a.id} value={a.id}>
      {addr(a.n)}
    </option>
  ));
  return (
    <>
      <header>
        <button
          className="logo"
          onClick={() => {
            if (panel("Карта")) view.current.reset();
          }}
        >
          <svg width="37" height="40" viewBox="0 0 40 42">
            <path
              fill="#ff703b"
              d="M20 1C19 10 5 15 5 25a15 15 0 0030 0C35 16 28 9 20 1Z"
            />
            <path
              d="M13 30v-6m7 6V16m7 14V20"
              stroke="#121a28"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
          GeoCalidum
        </button>
        <nav>
          {tabs.map(([t, I]: any) => (
            <button
              key={t}
              className={
                t === tab ||
                (t === "Карта" && !["Заявки", "Аналитика"].includes(tab))
                  ? "active"
                  : ""
              }
              onClick={() => panel(t)}
            >
              <I />
              {t}
              {t === "Заявки" && state.tickets.some((t) => t.status < 2) ? (
                <b>{state.tickets.filter((t) => t.status < 2).length}</b>
              ) : null}
            </button>
          ))}
        </nav>
        <div className="spacer" />
        <div className="clock">
          {clock(now)} <small>ЯКТ</small>
        </div>
        <button
          className="icon bell"
          aria-label={"Оповещения, непрочитанных " + unread.length}
          title="Оповещения"
          onClick={() => panel("Оповещения")}
        >
          <Bell />
          {unread.length > 0 && <b />}
        </button>
        <button className="role" aria-expanded={role} onClick={() => R(!role)}>
          {op ? <HardHat /> : <UserRound />}
          {op ? "Диспетчер" : "Житель"}
          <ChevronDown size={15} />
        </button>
        {role && (
          <div className="popup glass">
            {["Диспетчер", "Житель"].map((t, i) => (
              <button key={t} onClick={() => roles(!i)}>
                {t}
                {op === !i && <Check />}
              </button>
            ))}
          </div>
        )}
      </header>
      <main>
        <div ref={container} className="map" />
        <div className="shade" />
        <div ref={label} className="labels">
          {labels &&
            !admin &&
            homes
              .filter(
                (a) =>
                  (!sel || a.id === sel) && (!filtered || a.band === level),
              )
              .sort(
                (a, b) =>
                  Number(!!b.loss) - Number(!!a.loss) ||
                  (a.id % 9) - (b.id % 9),
              )
              .map((a) => (
                <button
                  key={a.id}
                  title={a.n + " · " + names[a.band]}
                  aria-label={a.n + " " + names[a.band] + " " + fmt(a.t)}
                  data-x={a.x}
                  data-y={a.y}
                  data-z={a.l * 3.2 + 2}
                  onClick={() => focus(a)}
                  style={{ color: colors[a.band] }}
                >
                  {fmt(a.t)}
                </button>
              ))}
          {!admin &&
            [-232, 72, 365].map((x) => (
              <span key={x} data-x={x} data-y={55} data-z={0}>
                пр-т Дружбы Народов
              </span>
            ))}
          {admin &&
            p &&
            !ed &&
            p.p.map(([x, y], i) => (
              <button
                key={i}
                data-x={x}
                data-y={y}
                data-z={p.z}
                onClick={() => {
                  if (i > 0 && i < p.p.length - 1) J(i);
                  else M("Узел закреплён. Добавьте изгиб между узлами.");
                }}
              >
                {i + 1}
              </button>
            ))}
        </div>
        {!open && (
          <button
            className="glass reopen"
            onClick={() => {
              V(true);
              if (tab === "Карта") {
                setLevel(-1);
                findAddress(true);
              }
            }}
          >
            {tab === "Карта" ? <Search /> : <Menu />}
            {tab === "Карта" ? "Найти дом" : tab}
          </button>
        )}
        {open && (
          <aside key={tab} className="glass">
            <div className="row heading">
              {tab !== "Карта" ? (
                <Icon
                  I={ArrowLeft}
                  title="Назад"
                  click={() => panel("Карта")}
                />
              ) : (
                <MapPin className="accent" />
              )}
              <h2>
                {tab === "Карта"
                  ? "Нерюнгри"
                  : tab === "Дом"
                    ? "Карточка дома"
                    : tab}
              </h2>
              {tab === "Карта" && <small className="demo">Демо</small>}
              <div className="spacer" />
              <Icon I={ChevronLeft} title="Свернуть" click={() => V(false)} />
            </div>
            {tab === "Карта" && (
              <>
                <div className="search">
                  <Search />
                  <input
                    aria-label="Поиск по адресу"
                    ref={search}
                    placeholder="Поиск по адресу"
                    value={q}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && found[0]) focus(found[0]);
                    }}
                    onChange={(e) => {
                      setLevel(-1);
                      Q(e.target.value);
                    }}
                  />
                  {q && <Icon I={X} title="Очистить" click={() => Q("")} />}
                </div>
                {filtered ? (
                  <>
                    <div className="row sub">
                      <h3>
                        {names[level]} ·{" "}
                        {homes.filter((a) => a.band === level).length}
                      </h3>
                      <button className="clear" onClick={() => setLevel(-1)}>
                        Все дома
                      </button>
                    </div>
                    <small>
                      {entr ? "Подъезды" : "Квартиры"} ·{" "}
                      {level === 5 ? "Нет показаний" : "Средняя температура"}
                    </small>
                    {homes
                      .filter((a) => a.band === level)
                      .sort((a, b) => a.t - b.t)
                      .map((a) => (
                        <button
                          key={a.id}
                          className="row item"
                          onClick={() => focus(a)}
                        >
                          {addr(a.n)}
                          <strong style={{ color: colors[a.band] }}>
                            {fmt(a.t)}
                          </strong>
                          <ChevronRight />
                        </button>
                      ))}
                    {!homes.some((a) => a.band === level) && (
                      <p>Нет домов в этом диапазоне.</p>
                    )}
                  </>
                ) : q ? (
                  <div>
                    {found.map((a) => (
                      <button
                        key={a.id}
                        className="row item"
                        onClick={() => focus(a)}
                      >
                        {addr(a.n)}
                        <strong style={{ color: colors[a.band] }}>
                          {fmt(a.t)}
                        </strong>
                      </button>
                    ))}
                    {!found.length && (
                      <p>Адрес вне демозоны. Попробуйте «Ленина».</p>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="row sub">
                      <h3>Мониторинг</h3>
                      <span className="live">
                        <i />{" "}
                        {loaded
                          ? db.sensors.length -
                            bad.length +
                            " из " +
                            db.sensors.length +
                            " в сети"
                          : "Загрузка"}
                      </span>
                    </div>
                    <Tabs
                      list={["Квартиры", "Подъезды"]}
                      value={entr}
                      set={E}
                    />
                    <div className="stats">
                      {[
                        [
                          Thermometer,
                          fmt(avg(temps)) + (temps.length ? "C" : ""),
                          "В среднем",
                        ],
                        [Building2, homes.length, "Домов"],
                        [TriangleAlert, hot.length + cold.length, "Отклонения"],
                      ].map(([I, n, t]: any) => (
                        <button
                          key={t}
                          onClick={() =>
                            panel(
                              t === "Отклонения" ? "Оповещения" : "Аналитика",
                            )
                          }
                        >
                          <strong>{n}</strong>
                          <small>{t}</small>
                        </button>
                      ))}
                    </div>
                    <div className="bar">
                      {[4, 3, 2, 1, 0, 5].map((i) => (
                        <i
                          key={i}
                          style={{
                            flex: homes.filter((a) => a.band === i).length,
                            background: colors[i],
                          }}
                        />
                      ))}
                    </div>
                    <hr />
                    <h3>Слои карты</h3>
                    {toggle(Thermometer, "Метки температуры", labels, L)}
                    {toggle(Network, "Теплотрассы", show, (v) => {
                      W(v);
                      if (!v) U(false);
                    })}
                    {toggle(Layers, "Прозрачный грунт", under, (v) => {
                      U(v);
                      if (v) W(true);
                    })}
                    {!op && (
                      <>
                        <hr />
                        <button
                          className="wide primary"
                          onClick={() => {
                            A(0);
                            panel("Обращение");
                          }}
                        >
                          <ClipboardList />
                          Сообщить о проблеме
                        </button>
                      </>
                    )}
                    {op && (
                      <>
                        <hr />
                        {!active && (
                          <button className="wide" onClick={editor}>
                            <PencilRuler />
                            Редактор сети
                          </button>
                        )}
                        {!active && (
                          <button className="wide primary" onClick={start}>
                            <Play />
                            Симуляция аварии
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}
              </>
            )}
            {active && !admin && (
              <div className="alert" role="status">
                <h3>
                  {sim.fix
                    ? "Восстановление"
                    : issue
                      ? "Резкое похолодание"
                      : "Симуляция запущена"}
                </h3>
                <p>
                  {common ? "Общий участок №" + common : "Проверка датчиков"} ·
                  −{fmt(depth)}C
                </p>
                {issue && (
                  <p>
                    Домов с падением: {declining.length} ·{" "}
                    {depth < 5.5
                      ? "Прогноз среднего через 1 ч: " + fmt(prediction) + "C"
                      : "Температура стабилизировалась"}
                  </p>
                )}
                {op &&
                  issue &&
                  (!aTicket ? (
                    <button
                      className="wide primary"
                      onClick={() => ticket(true)}
                    >
                      Создать заявку
                    </button>
                  ) : (
                    <button className="wide primary" onClick={fix}>
                      Имитировать ремонт
                    </button>
                  ))}
              </div>
            )}
            {tab === "Дом" && h && (
              <>
                <h2>{addr(h.n)}</h2>
                <p>
                  {h.l} эт. · {names[h.band]} · минимум {fmt(h.min)}
                </p>
                <Tabs list={["Квартиры", "Подъезды"]} value={entr} set={E} />
                <div className="row sub">
                  <h3>Средняя температура</h3>
                  <strong style={{ color: colors[h.band] }}>
                    {fmt(h.t)}
                    {Number.isFinite(h.t) && "C"}
                  </strong>
                </div>
                <Chart h={h} />
                <button className="wide" onClick={() => C(!cut)}>
                  <Box />
                  {cut ? "Скрыть разрез" : "Поэтажный 3D-разрез"}
                </button>
                {cut && (
                  <>
                    <Cut h={h} floor={floor} select={F} />
                    <small>Условная планировка · выберите этаж</small>
                    <select
                      aria-label="Выберите этаж"
                      value={floor}
                      onChange={(e) => F(+e.target.value)}
                    >
                      {Array.from({ length: h.l }, (_, i) => (
                        <option key={i} value={i + 1}>
                          Этаж {i + 1}
                        </option>
                      ))}
                    </select>
                  </>
                )}
                {op && (
                  <details open={cut}>
                    <summary>Датчики · {h.sensors.length}</summary>
                    {h.sensors
                      .filter((a) => !cut || a.floor === floor)
                      .map((a) => (
                        <div key={a.id} className="row item">
                          {a.floor} эт. · {a.e ? "Подъезд" : "Квартира"}
                          <b style={{ color: colors[band(a.v, a.e)] }}>
                            {a.off ? "Нет связи" : fmt(a.v)}
                          </b>
                        </div>
                      ))}
                  </details>
                )}
                <button
                  className="wide primary"
                  onClick={() => panel("Обращение")}
                >
                  Создать обращение
                </button>
                {op && (
                  <button className="wide" onClick={editor}>
                    Редактировать сеть
                  </button>
                )}
              </>
            )}
            {tab === "Обращение" && (
              <>
                <label htmlFor="address">Адрес дома</label>
                <select
                  id="address"
                  value={sel}
                  onChange={(e) => A(+e.target.value)}
                >
                  <option value={0} disabled>
                    Выберите дом
                  </option>
                  {options}
                </select>
                <label htmlFor="message">Описание проблемы</label>
                <textarea
                  id="message"
                  value={text}
                  placeholder="Что произошло?"
                  maxLength={500}
                  onChange={(e) => Y(e.target.value)}
                />
                <button
                  className="wide primary"
                  disabled={!sel || !text.trim()}
                  onClick={() => ticket()}
                >
                  Отправить
                </button>
              </>
            )}
            {tab === "Заявки" && (
              <>
                <button
                  className="wide"
                  onClick={() => {
                    A(0);
                    panel("Обращение");
                  }}
                >
                  <Plus />
                  Новое обращение
                </button>
                {!state.tickets.length && <p>Пока нет заявок</p>}
                {state.tickets.map((t) => (
                  <section key={t.id}>
                    <small>
                      № {String(t.id).slice(-6)} · {clock(t.id)}
                    </small>
                    <button
                      className="row item"
                      onClick={() => focus(homes.find((a) => a.id === t.home))}
                    >
                      {addr(house(t.home).n)}
                      <ChevronRight />
                    </button>
                    <p>{t.note}</p>
                    {op ? (
                      <select
                        aria-label="Статус заявки"
                        value={t.status}
                        onChange={(e) => {
                          let status = Number(e.target.value);
                          commit(
                            (a) => ({
                              tickets: a.tickets.map((v) =>
                                v.id === t.id ? { ...v, status } : v,
                              ),
                            }),
                            "Статус изменён",
                          );
                        }}
                      >
                        {status.map((n, i) => (
                          <option key={n} value={i}>
                            {n}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <strong>{status[t.status]}</strong>
                    )}
                  </section>
                ))}
              </>
            )}
            {tab === "Аналитика" && (
              <>
                <p>Демозона · {homes.length} домов Нерюнгри</p>
                <Tabs list={["Квартиры", "Подъезды"]} value={entr} set={E} />
                {names.map((n, i) => (
                  <div className="row item" key={i}>
                    <i className="dot" style={{ background: colors[i] }} />
                    {n}
                    <b>{homes.filter((a) => a.band === i).length}</b>
                  </div>
                ))}
                <hr />
                <p>
                  Датчиков в сети · {db.sensors.length - bad.length} из{" "}
                  {db.sensors.length}
                </p>
                <p>Участков теплосети · {pipes.length}</p>
                <h3>Температура по домам</h3>
                {homes
                  .sort((a, b) => a.t - b.t)
                  .map((a) => (
                    <button
                      key={a.id}
                      className="row item"
                      onClick={() => focus(a)}
                    >
                      {addr(a.n)}
                      <b style={{ color: colors[a.band] }}>{fmt(a.t)}</b>
                    </button>
                  ))}
              </>
            )}
            {tab === "Оповещения" && (
              <>
                {op && (
                  <button
                    className="wide"
                    onClick={() =>
                      commit(() => ({ ack: alerts.map((a) => a.key) }))
                    }
                  >
                    Отметить все прочитанными
                  </button>
                )}
                {alerts.map((a) => (
                  <section key={a.key}>
                    <small>
                      {state.ack.includes(a.key) ? "Просмотрено" : a.title}
                    </small>
                    <button
                      className="row item"
                      onClick={() => focus(homes.find((h) => h.id === a.id))}
                    >
                      {addr(house(a.id).n)}
                      <ChevronRight />
                    </button>
                    {state.ack.includes(a.key) && a.title}
                  </section>
                ))}
              </>
            )}
            {admin && op && (
              <>
                <Tabs
                  list={["Трубы", "Датчики"]}
                  value={ed}
                  set={(i) => {
                    Ed(i);
                    J(-1);
                  }}
                />
                {!ed && p && (
                  <>
                    <p>Выберите трубу или дом на карте.</p>
                    <select
                      aria-label="Участок сети"
                      value={p.id}
                      onChange={(e) => {
                        let id = +e.target.value;
                        choosePipe(id);
                        let [x, y] = pipes.find((a) => a.id === id).p.at(-1);
                        view.current.go({ x, y }, 19);
                      }}
                    >
                      {pipes.map((a) => (
                        <option key={a.id} value={a.id}>
                          №{a.id} ·{" "}
                          {a.house
                            ? addr(house(a.house).n)
                            : a.d === 500
                              ? "Магистраль"
                              : "Ответвление"}
                        </option>
                      ))}
                    </select>
                    <label>
                      Диаметр, мм
                      <select
                        value={p.d}
                        onChange={(e) => pipeChange({ d: +e.target.value })}
                      >
                        {[100, 150, 200, 250, 300, 400, 500, 600].map((n) => (
                          <option key={n}>{n}</option>
                        ))}
                      </select>
                    </label>
                    <Tabs
                      list={["Под землёй", "Над землёй"]}
                      value={+(p.z > 0)}
                      set={(i) => pipeChange({ z: i ? 2.4 : -2 })}
                    />
                    <label>
                      {p.z > 0 ? "Высота" : "Глубина"} ·{" "}
                      {Math.abs(p.z).toFixed(1)} м
                      <input
                        type="range"
                        min="1"
                        max="6"
                        step=".1"
                        value={Math.abs(p.z)}
                        onChange={(e) =>
                          pipeChange({ z: +e.target.value * Math.sign(p.z) })
                        }
                      />
                    </label>
                    <h3>Маршрут</h3>
                    <small>Концы закреплены за узлами сети</small>
                    {p.p.slice(1, -1).map((a, i) => (
                      <div key={i} className="row">
                        <button onClick={() => J(i + 1)}>
                          {point === i + 1
                            ? "Нажмите точку на карте"
                            : "Переместить точку " + (i + 2)}
                        </button>
                        <Icon
                          I={Trash2}
                          title="Удалить точку"
                          click={() => {
                            pipeChange({
                              p: p.p.filter((_, j) => j !== i + 1),
                            });
                            J(-1);
                          }}
                        />
                      </div>
                    ))}
                    <button
                      className="wide"
                      onClick={() => {
                        let path = p.p.slice(),
                          v = path.at(-1),
                          u = path.at(-2);
                        path.splice(
                          -1,
                          0,
                          u.map((n, i) => (n + v[i]) / 2),
                        );
                        pipeChange({ p: path });
                        J(path.length - 2);
                        if (innerWidth < 750) V(false);
                      }}
                    >
                      <Plus />
                      Добавить изгиб
                    </button>
                    {point >= 0 && <p>Укажите новое положение на карте</p>}
                  </>
                )}
                {!!ed && (
                  <>
                    <p>Выберите дом для обслуживания</p>
                    <select
                      aria-label="Дом"
                      value={sel}
                      onChange={(e) => {
                        let id = +e.target.value;
                        A(id);
                        G(db.sensors.find((a) => a.home === id)?.id || "");
                        view.current.go(house(id), 18.6);
                      }}
                    >
                      {options}
                    </select>
                    <select
                      aria-label="Датчик"
                      value={sensor}
                      onChange={(e) => G(e.target.value)}
                    >
                      <option value="">Выберите датчик</option>
                      {h.sensors.map((a, i) => (
                        <option key={a.id} value={a.id}>
                          №{i + 1} · {a.floor} эт. ·{" "}
                          {a.e ? "Подъезд" : "Квартира"} · {fmt(a.v)}
                        </option>
                      ))}
                    </select>
                    {s && (
                      <>
                        <label>
                          Переместить в дом
                          <select
                            value={s.home}
                            onChange={(e) => {
                              let home = +e.target.value;
                              sensorChange({ home, floor: 1 });
                              A(home);
                              view.current.go(house(home));
                            }}
                          >
                            {options}
                          </select>
                        </label>
                        <label>
                          Этаж
                          <select
                            value={s.floor}
                            onChange={(e) =>
                              sensorChange({ floor: +e.target.value })
                            }
                          >
                            {Array.from({ length: h.l }, (_, i) => (
                              <option key={i}>{i + 1}</option>
                            ))}
                          </select>
                        </label>
                        <Tabs
                          list={["Квартира", "Подъезд"]}
                          value={+s.e}
                          set={(i) => sensorChange({ e: !!i })}
                        />
                        <label>
                          Температура · {fmt(s.temp)}C
                          <input
                            type="range"
                            min="5"
                            max="35"
                            step=".1"
                            value={s.temp}
                            onChange={(e) =>
                              sensorChange({ temp: +e.target.value })
                            }
                          />
                        </label>
                        {toggle(Radio, "Связь", !s.off, (v) =>
                          sensorChange({ off: !v }),
                        )}
                        <button
                          className="wide"
                          onClick={() => {
                            patch(
                              "sensors",
                              db.sensors.filter((v) => v !== s),
                            );
                            G("");
                          }}
                        >
                          <Trash2 />
                          Удалить датчик
                        </button>
                      </>
                    )}
                    <button
                      className="wide"
                      onClick={() => {
                        let id = String(Date.now());
                        patch("sensors", [
                          ...db.sensors,
                          {
                            home: sel,
                            id,
                            e: false,
                            temp: 22,
                            floor: 1,
                            off: false,
                          },
                        ]);
                        G(id);
                      }}
                    >
                      <Plus />
                      Добавить датчик
                    </button>
                  </>
                )}
                <div className="row">
                  <button
                    disabled={!undo.length}
                    className="wide"
                    onClick={() => {
                      B(undo.at(-1));
                      Z(undo.slice(0, -1));
                      J(-1);
                      G("");
                    }}
                  >
                    <Undo2 />
                    Отмена
                  </button>
                  <button
                    className="wide primary"
                    onClick={async () => {
                      if (
                        await commit(
                          () => ({ pipes, sensors: db.sensors }),
                          "Изменения сохранены",
                        )
                      ) {
                        B(null);
                        Z([]);
                        T("Карта");
                        P(0);
                        A(0);
                      }
                    }}
                  >
                    Сохранить
                  </button>
                </div>
              </>
            )}
            {tab === "О проекте" && (
              <>
                <p>
                  GeoCalidum · Нерюнгри. Пилотная зона рядом с проспектом Дружбы
                  Народов. Серо-синие здания за её пределами служат фоном.
                </p>
                <p>
                  Карта © OpenStreetMap contributors, ODbL. Высота при
                  отсутствии этажности оценочная. Подключения, размеры,
                  измерения, история и прогноз смоделированы. Двухтрубная модель
                  учитывает{" "}
                  <a
                    href="https://nerungri.sakha.gov.ru/api/containers/attachments/download/108938-filename"
                    target="_blank"
                  >
                    городскую документацию
                  </a>
                  . Не использовать для инженерных работ.
                </p>
                <p>
                  В симуляции 1,7 секунды соответствуют часу охлаждения. Прогноз
                  продолжает изменение за последний модельный час. Это учебный
                  сценарий.
                </p>
                <p>
                  Подача показана красным, обратная линия синим. Выбранный путь
                  выделяется жёлтым. Для осмотра труб приблизьте карту. Правая
                  кнопка мыши поворачивает и наклоняет вид.
                </p>
                <p>
                  ГОСТ 30494-2011, таблица 1. Холодный период. Жилые комнаты в
                  северном профиле 20–24 °C, оптимально 21–23 °C. Лестничные
                  клетки 14–20 °C, оптимально 16–18 °C.
                </p>
                <p>
                  Хранилище общее для вкладок одного браузера. Все роли
                  демонстрационные.
                </p>
                <a href="?resident" target="_blank">
                  Открыть вкладку жителя
                </a>
              </>
            )}
          </aside>
        )}
        <div className="tools">
          <div className="glass">
            <Icon
              I={day ? Moon : Sun}
              title={day ? "Ночной режим" : "Дневной режим"}
              click={() => D(!day)}
            />
          </div>
          <div className="glass">
            <Icon
              I={Plus}
              title="Приблизить"
              click={() => view.current.map.zoomIn()}
            />
            <Icon
              I={Minus}
              title="Отдалить"
              click={() => view.current.map.zoomOut()}
            />
          </div>
          <div className="glass">
            <Icon
              I={RotateCcw}
              title="Поворот влево"
              click={() =>
                view.current.map.rotateTo(view.current.map.getBearing() - 30)
              }
            />
            <Icon
              I={RotateCw}
              title="Поворот вправо"
              click={() =>
                view.current.map.rotateTo(view.current.map.getBearing() + 30)
              }
            />
            <Icon
              I={LocateFixed}
              title="Исходный вид"
              click={() => view.current.reset()}
            />
          </div>
          <div className="glass">
            <Icon I={Info} title="О проекте" click={() => panel("О проекте")} />
          </div>
        </div>
        <div
          className="legend glass"
          aria-label="Фильтр домов по температуре"
          hidden={admin}
        >
          {[4, 3, 2, 1, 0, 5].map((i, j) => (
            <button
              key={i}
              aria-pressed={filtered && level === i}
              onClick={() => {
                let clear = filtered && level === i;
                if (panel("Карта") && !clear) {
                  setLevel(i);
                  let first = homes.find((a) => a.band === i);
                  if (first) view.current.go(first, 16.9);
                }
              }}
            >
              <i style={{ background: colors[i] }} />
              <span>
                {names[i]}
                <small>
                  {
                    (entr
                      ? ["<14°", "14–15,9°", "16–18°", "18,1–20°", ">20°", "—"]
                      : [
                          "<20°",
                          "20–20,9°",
                          "21–23°",
                          "23,1–24°",
                          ">24°",
                          "—",
                        ])[j]
                  }
                </small>
              </span>
            </button>
          ))}
        </div>
        <div className="credit">
          Демо · Сеть и датчики условные ·{" "}
          <a href="https://www.openstreetmap.org/copyright" target="_blank">
            © OpenStreetMap
          </a>
        </div>
        {msg && (
          <div role="status" className="glass toast">
            {msg}
          </div>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("app")).render(<App />);
