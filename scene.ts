import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import * as T from "three";
import ml from "maplibre-gl/dist/maplibre-gl.js";
import city from "./data.json";
import { H, route, colors, fmt, band } from "./model";
const ll = ([x, y]) =>
  [124.707 + x / 61300, 56.658 - y / 111320] as [number, number];
const offset = ml.MercatorCoordinate.fromLngLat(ll([0, 0])),
  m = offset.meterInMercatorCoordinateUnits();
const local = new T.Matrix4()
  .makeTranslation(offset.x, offset.y, 0)
  .scale(new T.Vector3(m, m, m));
const V = T.Vector3;
function style(day) {
  let features = city.r.map(([p, w]) => ({
    type: "Feature",
    properties: { w },
    geometry: { type: "LineString", coordinates: p.map(ll) },
  }));
  let layers: any[] = [
    {
      id: "floor",
      type: "background",
      paint: { "background-color": day ? "#e1e3e3" : "#202326" },
    },
    {
      id: "park",
      type: "fill",
      source: "green",
      paint: { "fill-color": day ? "#c3d6c6" : "#26322f" },
    },
  ];
  for (let i = 0; i < 2; i++)
    layers.push({
      id: "road" + i,
      type: "line",
      source: "roads",
      layout: { "line-join": "round", "line-cap": "round" },
      paint: {
        "line-color": day
          ? i
            ? "#ffffff"
            : "#c4c7c8"
          : i
            ? "#404448"
            : "#54595d",
        "line-width": [
          "interpolate",
          ["exponential", 2],
          ["zoom"],
          13,
          ["*", 0.18, ["+", i ? 0 : 1.6, ["get", "w"]]],
          21,
          ["*", 46, ["+", i ? 0 : 1.6, ["get", "w"]]],
        ],
        "line-opacity": ["case", ["<", ["get", "w"], 3], 0.48, 1],
      },
    });
  layers.push({
    id: "shadows",
    type: "fill",
    source: "shadows",
    paint: { "fill-color": "#101010", "fill-opacity": day ? 0.12 : 0.38 },
  });
  layers.push({
    id: "lanes",
    type: "line",
    source: "roads",
    filter: [">=", "w", 10],
    paint: {
      "line-color": "#91a7bc",
      "line-opacity": 0.28,
      "line-width": 1,
    },
  });
  return {
    version: 8,
    sources: {
      shadows: {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: city.b.map((h) => ({
            type: "Feature",
            properties: {},
            geometry: {
              type: "Polygon",
              coordinates: [
                [...h.p, h.p[0]].map(([x, y]) =>
                  ll([x + 1.2 * h.l, y + 0.76 * h.l]),
                ),
              ],
            },
          })),
        },
      },
      roads: { type: "geojson", data: { type: "FeatureCollection", features } },
      green: {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: city.g
            .filter((p) => p.length > 3)
            .map((p) => ({
              type: "Feature",
              properties: {},
              geometry: {
                type: "Polygon",
                coordinates: [[...p, p[0]].map(ll)],
              },
            })),
        },
      },
    },
    layers,
  } as any;
}
function blocks() {
  let pos = [],
    uv = [],
    rgb = [],
    ranges = [],
    obj = [];
  for (let h of city.b) {
    let start = pos.length / 3,
      poly = h.p.slice(0, -1).map(([x, y]) => new T.Vector2(x, y)),
      z = h.l * 3.2;
    if (poly.length < 3) continue;
    for (let f of T.ShapeUtils.triangulateShape(poly, []))
      for (let i of f) {
        let v = poly[i];
        pos.push(v.x, v.y, z);
        uv.push(-1, 0);
      }
    for (let i = 0; i < poly.length; i++) {
      let a = poly[i],
        b = poly[(i + 1) % poly.length],
        w = a.distanceTo(b);
      for (let [s, t] of [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
        [1, 1],
        [0, 1],
      ]) {
        let p = s ? b : a;
        pos.push(p.x, p.y, z * t);
        uv.push(s * w, t * z);
      }
    }
    let end = pos.length / 3;
    ranges.push({ h, start, end });
    for (let i = start; i < end; i++) {
      rgb.push(0, 0, 0);
      if (i % 3 === 0) obj.push(h);
    }
  }
  let geo = new T.BufferGeometry();
  for (let [n, a, s] of [
    ["position", pos, 3],
    ["uv", uv, 2],
    ["color", rgb, 3],
  ] as any)
    geo.setAttribute(n, new T.Float32BufferAttribute(a, s));
  geo.computeVertexNormals();
  let mat = new T.ShaderMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    vertexShader: `varying vec3 c; varying vec2 v; varying vec3 n;
void main(){n=normal;v=uv;c=color;gl_Position=projectionMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 c; varying vec2 v; varying vec3 n;
void main(){vec3 col=c;
if(v.x>=0.){
vec2 a=fract(v/vec2(3.55,3.2));
float windowMask=step(.24,a.x)*step(a.x,.76)*step(.25,a.y)*step(a.y,.8);
col*= (.50+.24*abs(n.y))*(.74+.26*smoothstep(0.,18.,v.y));
col*=1.-.65*windowMask; if(a.x>.48&&a.x<.52)col+=c*.20*windowMask;col+=vec3(.025,.034,.05)*windowMask;
if(a.y<.045)col*=.64;
}else{col=col*.91+.026;}
gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}`,
  });
  let mesh = new T.Mesh(geo, mat);
  mesh.frustumCulled = false;
  let rim = [];
  for (let h of city.b.filter((h) => h.a))
    for (let i = 1; i < h.p.length; i++)
      rim.push(...h.p[i - 1], h.l * 3.2 + 0.06, ...h.p[i], h.l * 3.2 + 0.06);
  let edge = new T.BufferGeometry();
  edge.setAttribute("position", new T.Float32BufferAttribute(rim, 3));
  mesh.add(
    new T.LineSegments(
      edge,
      new T.LineBasicMaterial({
        color: 0xc9f0ff,
        opacity: 0.45,
        transparent: true,
      }),
    ),
  );
  return {
    mesh,
    obj,
    paint(s) {
      let selected = new Set(
        s.homes.filter((a) => a.band === s.level).map((a) => a.id),
      );
      let palette = new Map(s.homes.map((h) => [h.id, colors[h.band]]));
      for (let { h, start, end } of ranges) {
        let c = new T.Color(
          (palette.get(h.id) as string) || (s.day ? "#acb1b2" : "#606569"),
        );
        if (s.level >= 0 && !selected.has(h.id)) c.multiplyScalar(0.16);
        if (s.sel && h.id !== s.sel) c.multiplyScalar(0.48);
        if (s.under && h.id !== s.sel) c.multiplyScalar(0.4);
        for (let j = start; j < end; j++)
          geo.attributes.color.setXYZ(j, c.r, c.g, c.b);
      }
      geo.attributes.color.needsUpdate = true;
    },
  };
}
function tubing(s) {
  const root = new T.Group();
  const path = new Set(route(s.pipes, s.sel));
  const sets: number[][] = [[], [], []];
  const byId = new Map<number, any>(s.pipes.map((p) => [p.id, p]));
  for (const pipe of s.pipes) {
    const kind = pipe.id === s.fault ? 2 : path.has(pipe.id) ? 1 : 0;
    if (!kind && (!s.show || (pipe.z < 0 && !s.under))) continue;
    const positions = sets[kind],
      parent = byId.get(pipe.parent);
    const { p, z } = pipe;
    if (parent && parent.z !== z) positions.push(...p[0], parent.z, ...p[0], z);
    for (let i = 1; i < p.length; i++)
      positions.push(...p[i - 1], z, ...p[i], z);
  }
  sets.forEach((v, k) => {
    if (!v.length) return;
    const g = new LineSegmentsGeometry().setPositions(v);
    const mat = new LineMaterial({
      color: (s.day
        ? [0x384148, 0x006c71, 0x761b99]
        : [0xc6d4da, 0x42f1e4, 0xe29bff])[k],
      linewidth: [1.55, 2.4, 3][k],
      dashed: false,
      depthWrite: false,
    });
    const mesh = new LineSegments2(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = 10 + k;
    root.add(mesh);
  });
  return { root };
}
export function dispose(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
}
export function atlas(container, labels, initialDay, choose) {
  const initial = {
    center: ll([28, 60]),
    zoom: Math.min(17.1, Math.max(16.35, 16.62 + Math.log2(innerWidth / 1200))),
    pitch: 53,
    bearing: -24,
  };
  let map = new ml.Map({
    container,
    style: style(initialDay),
    ...initial,
    minZoom: 14,
    maxZoom: 21,
    maxPitch: 82,
    attributionControl: false,
    canvasContextAttributes: { antialias: true },
    maxBounds: [ll([-2110, 1950]), ll([2220, -1810])],
  });
  let camera = new T.Camera(),
    scene = new T.Scene(),
    cityMesh = blocks(),
    pipes,
    s,
    renderer,
    last = "",
    ray = new T.Raycaster();
  scene.add(cityMesh.mesh, new T.AmbientLight(0xffffff, 1.6));
  let sun = new T.DirectionalLight(0xfff6ec, 2.1);
  sun.position.set(-5, -6, 9);
  scene.add(sun);
  const roads = city.r
    .filter(([p, w, n]) => n && w >= 6 && isNaN(Number(n)))
    .flatMap(([points, w, name]: any) => {
      const parts = [];
      for (let i = 1; i < points.length; i++) {
        let [x, y] = points[i - 1],
          [u, v] = points[i];
        let length = Math.hypot(u - x, v - y);
        if (length < 9) continue;
        let count = Math.ceil(length / 55);
        for (let j = 0; j < count; j++) {
          let t = (j + 0.5) / count;
          parts.push({
            x: x + t * (u - x),
            y: y + t * (v - y),
            dx: (u - x) / length,
            dy: (v - y) / length,
            name: name.replace("проспект", "пр-т").replace("улица", "ул."),
            w,
          });
        }
      }
      return parts;
    });
  const numbered = city.b
    .filter((h) => /\s\d/.test(h.n))
    .sort((a, b) => Number(b.a) - Number(a.a));
  const v3 = new V();
  function place() {
    if (!s) return;
    const rect = container.getBoundingClientRect(),
      width = rect.width,
      height = rect.height;
    const canvas = labels.firstElementChild as HTMLCanvasElement;
    const ratio = Math.min(2, devicePixelRatio);
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const boxes = Array.from(
      container.parentElement.querySelectorAll(
        "aside,.legend:not([hidden]),.tools,.reopen,.credit",
      ),
    ).map((e: Element) => {
      const r = e.getBoundingClientRect();
      return [
        r.left - rect.left,
        r.top - rect.top,
        r.right - rect.left,
        r.bottom - rect.top,
      ];
    });
    function reserve(x, y, w, h) {
      let a = x - w / 2,
        b = y - h / 2,
        c = x + w / 2,
        d = y + h / 2;
      if (
        a < 3 ||
        b < 2 ||
        c > width - 3 ||
        d > height - 2 ||
        boxes.some((r) => a < r[2] && b < r[3] && c > r[0] && d > r[1])
      )
        return false;
      boxes.push([a, b, c, d]);
      return true;
    }
    function screen(x, y, z) {
      v3.set(x, y, z).applyMatrix4(camera.projectionMatrix);
      return [((1 + v3.x) * width) / 2, ((1 - v3.y) * height) / 2, v3.z];
    }
    const tagged = new Set();
    function drawTags() {
      for (let el of labels.querySelectorAll("button")) {
        const { x, y, z } = el.dataset,
          [u, v, depth] = screen(+x, +y, +z);
        const visible =
          depth < 1 &&
          reserve(u, v - 13, el.textContent.length > 7 ? 85 : 73, 31);
        el.style.display = visible ? "" : "none";
        if (visible) {
          el.style.transform =
            "translate(" +
            Math.round(u) +
            "px," +
            Math.round(v) +
            "px) translate(-50%,-100%)";
          tagged.add(+x + ":" + +y);
        }
      }
    }
    if (width >= 750 || s.sel) drawTags();
    ctx.lineJoin = "round";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "600 12px Arial";
    let placed = [];
    const candidates = [];
    for (let r of roads) {
      const [x, y, depth] = screen(r.x, r.y, 0);
      if (depth >= 1 || x < 10 || x > width - 10 || y < 10 || y > height - 10)
        continue;
      const [u, v] = screen(r.x + 10 * r.dx, r.y + 10 * r.dy, 0);
      const scale = Math.hypot(u - x, v - y);
      if (scale < 4) continue;
      const angle = Math.atan2(v - y, u - x);
      candidates.push({
        x,
        y,
        angle,
        name: r.name,
        rank: Math.hypot(x - width * 0.57, y - height * 0.48) - r.w * 12,
      });
    }
    for (let r of candidates.sort((a, b) => a.rank - b.rank)) {
      let { x, y, angle, name } = r;
      if (
        placed.some(
          (a) =>
            a.name === name &&
            Math.hypot(a.x - x, a.y - y) < Math.min(650, width * 0.78),
        )
      )
        continue;
      if (Math.abs(angle) > Math.PI / 2) angle += Math.PI;
      const len = ctx.measureText(name).width + 14;
      if (
        !reserve(
          x,
          y,
          Math.abs(Math.cos(angle)) * len + 17,
          Math.abs(Math.sin(angle)) * len + 18,
        )
      )
        continue;
      placed.push(r);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = s.day ? "#ffffff" : "#252525";
      ctx.fillStyle = s.day ? "#303030" : "#fafafa";
      ctx.strokeText(name, 0, 0);
      ctx.fillText(name, 0, 0);
      ctx.restore();
    }
    if (width < 750 && !s.sel) drawTags();
    ctx.font = "bold 11px Arial";
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = s.day ? "#fff" : "#202020";
    ctx.fillStyle = s.day ? "#202020" : "#fff";
    for (const h of numbered) {
      if (tagged.has(h.x + ":" + h.y) || (!h.a && map.getZoom() < 16.65))
        continue;
      let [x, y, z] = screen(h.x, h.y, h.l * 3.2);
      if (z >= 1 || x < 0 || y < 0 || x > width || y > height) continue;
      let num = h.n.split(" ").at(-1);
      if (num.length > 7 || !reserve(x, y, num.length * 7 + 18, 24)) continue;
      ctx.strokeText(num, x, y);
      ctx.fillText(num, x, y);
    }
  }

  let layer = {
    id: "model",
    type: "custom",
    renderingMode: "3d",
    onAdd(map, gl) {
      renderer = new T.WebGLRenderer({
        canvas: map.getCanvas(),
        context: gl,
        antialias: true,
      });
      renderer.autoClear = false;
    },
    render(gl, args) {
      if (!s) return;
      camera.projectionMatrix
        .fromArray(args.defaultProjectionData.mainMatrix)
        .multiply(local);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.clearDepth();

      if (!s.under) {
        renderer.render(scene, camera);
      } else {
        scene.remove(pipes.root);
        renderer.render(scene, camera);
        scene.add(pipes.root);
        renderer.clearDepth();
        cityMesh.mesh.visible = false;
        renderer.render(scene, camera);
        cityMesh.mesh.visible = true;
      }
      place();
    },
  };
  map.on("load", () => map.addLayer(layer as any));
  map.on("click", (e) => {
    let x = (e.point.x / container.clientWidth) * 2 - 1,
      y = 1 - (e.point.y / container.clientHeight) * 2;
    let a = new V(x, y, -1).unproject(camera),
      b = new V(x, y, 1).unproject(camera);
    ray.set(a, b.sub(a).normalize());
    let hit = ray.intersectObject(cityMesh.mesh, false)[0],
      h = hit && cityMesh.obj[hit.faceIndex];
    choose(h?.a ? h.id : null);
  });
  return {
    map,
    reset() {
      map.easeTo(initial);
    },
    go(h, zoom = 18) {
      map.easeTo({
        center: ll([h.x, h.y]),
        zoom,
        pitch: 55,
        offset: innerWidth > 830 ? [165, 0] : [0, -105],
        duration: 650,
      });
    },
    update(next) {
      if (s && s.day !== next.day) {
        let st = style(next.day);
        for (let l of st.layers)
          for (let [k, v] of Object.entries(l.paint))
            map.setPaintProperty(l.id, k, v);
      }
      s = next;
      cityMesh.paint(s);
      let key = JSON.stringify([
        s.day,
        s.pipes,
        s.show,
        s.under,
        s.sel,
        s.fault,
      ]);
      if (key !== last) {
        last = key;
        if (pipes) {
          scene.remove(pipes.root);
          dispose(pipes.root);
        }
        pipes = tubing(s);
        scene.add(pipes.root);
      }
      map.triggerRepaint();
    },
    destroy() {
      dispose(scene);
      map.remove();
    },
  };
}
