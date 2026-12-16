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
      paint: { "background-color": day ? "#c2d3d9" : "#152235" },
    },
    {
      id: "park",
      type: "fill",
      source: "green",
      paint: { "fill-color": day ? "#a0c9b0" : "#163238" },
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
            ? "#ebf2f5"
            : "#adbfc9"
          : i
            ? "#30435c"
            : "#40516a",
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
    paint: { "fill-color": "#020918", "fill-opacity": day ? 0.17 : 0.38 },
  });
  layers.push({
    id: "lanes",
    type: "line",
    source: "roads",
    filter: [">=", "w", 10],
    paint: {
      "line-color": "#91a7bc",
      "line-opacity": 0.6,
      "line-width": 1,
      "line-dasharray": [8, 7],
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
          (palette.get(h.id) as string) || (s.day ? "#879bad" : "#53667e"),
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
  let root = new T.Group(),
    dots = [],
    pick = [],
    materials = new Map(),
    parts = new Map();
  function material(color) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshPhongMaterial({
          color,
          specular: 0x9caec9,
          shininess: 30,
          side: T.DoubleSide,
        }),
      );
    return materials.get(color);
  }
  function rod(a, b, r, color) {
    let mid = a.clone().lerp(b, 0.5),
      dir = b.clone().sub(a);
    let mat = new T.Matrix4().compose(
      mid,
      new T.Quaternion().setFromUnitVectors(
        new V(0, 1, 0),
        dir.clone().normalize(),
      ),
      new V(r, dir.length(), r),
    );
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color).push(mat);
  }
  let path = route(s.pipes, s.sel);
  for (let pipe of s.pipes) {
    let alert = pipe.id === s.fault,
      active = pipe.id === s.line || path.includes(pipe.id) || alert;
    if (!s.show && !active) continue;
    let { p, z, d } = pipe,
      base = s.pipes.find((a) => a.id === pipe.parent);
    if (p.length < 2 || (z < 0 && !s.under && !active)) continue;
    let r = (d / 2000 + 0.15) * (active ? 1.65 : 1.15);
    for (let sign of [1, -1]) {
      let points = p.map(([x, y]) => new V(x, y, z));
      if (base && base.z !== z) points.unshift(new V(p[0][0], p[0][1], base.z));
      if (pipe.house && z > 0) points.push(new V(p.at(-1)[0], p.at(-1)[1], -2));
      points = points.filter((q, i, a) => !i || q.distanceTo(a[i - 1]) > 0.05);
      if (points.length < 2) continue;
      let curve = new T.CurvePath(),
        last;
      let shifted = points.map((a, i) => {
        let dir = points[Math.min(points.length - 1, i + 1)]
          .clone()
          .sub(points[Math.max(0, i - 1)]);
        return a
          .clone()
          .add(
            new V(-dir.y, dir.x, 0)
              .normalize()
              .multiplyScalar(sign * (r + 0.18)),
          );
      });
      if (base) {
        let prev = base.p.at(-2),
          end = base.p.at(-1),
          q = new V(end[0] - prev[0], end[1] - prev[1], 0).normalize();
        let rb =
          (base.d / 2000 + 0.15) *
          (path.includes(base.id) || base.id === s.line || base.id === s.fault
            ? 1.65
            : 1.15);
        let joint = new V(end[0], end[1], base.z).addScaledVector(
          new V(-q.y, q.x, 0),
          sign * (rb + 0.18),
        );
        if (joint.distanceTo(shifted[0]) > 0.01)
          rod(joint, shifted[0], r, 0xbccbd9);
        rod(
          joint.clone().addScaledVector(q, -0.22),
          joint.clone().addScaledVector(q, 0.22),
          Math.max(rb, r) * 1.17,
          0x98aaba,
        );
      }
      last = shifted[0];
      for (let i = 1; i < shifted.length - 1; i++) {
        let a = shifted[i],
          b = shifted[i + 1],
          q = shifted[i - 1],
          len = Math.min(1.7, a.distanceTo(q) * 0.4, a.distanceTo(b) * 0.4);
        let u = a.clone().lerp(q, len / a.distanceTo(q)),
          v = a.clone().lerp(b, len / a.distanceTo(b));
        curve.add(new T.LineCurve3(last, u));
        curve.add(new T.QuadraticBezierCurve3(u, a, v));
        last = v;
      }
      curve.add(new T.LineCurve3(last, shifted.at(-1)));
      let length = curve.getLength(),
        tint = alert
          ? 0xff3322
          : active
            ? 0xffdc64
            : sign > 0
              ? 0xff562e
              : 0x369cff;
      let tube = new T.Mesh(
        new T.TubeGeometry(
          curve,
          Math.ceil(length / 1.2) + points.length * 3,
          r,
          9,
          false,
        ),
        material(tint),
      );
      tube.userData.id = pipe.id;
      root.add(tube);
      pick.push(tube);
      for (let i = 1; i < length; i += 7) {
        let a = curve.getPointAt(i / length),
          b = curve.getTangentAt(i / length);
        rod(a, a.clone().addScaledVector(b, 0.33), r * 1.14, 0xb6c4cf);
        if (a.z > 1 && i % 14 === 1) {
          rod(a, new V(a.x, a.y, 0), 0.16, 0x8292a5);
          rod(new V(a.x, a.y, 0), new V(a.x, a.y, 0.29), 0.39, 0x636e7d);
        }
        if (!alert && !active && length - i > 3) {
          let mid = curve.getPointAt((i + 1.5) / length),
            stop = curve.getPointAt((i + 3) / length);
          if (mid.distanceTo(a.clone().lerp(stop, 0.5)) < 0.03)
            rod(a, stop, r * 1.03, 0xb7c7d7);
        }
      }
      for (let j = 0; j < length; j += 22)
        dots.push({ curve, sign, r, length, j });
    }
  }
  for (let [color, a] of parts) {
    let mesh = new T.InstancedMesh(
      new T.CylinderGeometry(1, 1, 1, 8),
      material(color),
      a.length,
    );
    a.forEach((v, i) => mesh.setMatrixAt(i, v));
    root.add(mesh);
  }
  let markers = new T.InstancedMesh(
    new T.SphereGeometry(1, 7, 5),
    new T.MeshBasicMaterial({ color: 0xfff6d5 }),
    dots.length,
  );
  markers.frustumCulled = false;
  root.add(markers);
  return {
    root,
    pick,
    run(t) {
      dots.forEach(({ curve, sign, r, length, j }, i) => {
        let a = ((t * 0.004 + j) % length) / length;
        let point = curve.getPointAt(sign === 1 ? a : 1 - a);
        markers.setMatrixAt(
          i,
          new T.Matrix4()
            .makeScale(r * 1.45, r * 1.45, r * 1.45)
            .setPosition(point),
        );
      });
      markers.instanceMatrix.needsUpdate = true;
    },
  };
}
export function dispose(root) {
  root.traverse((o) => {
    o.geometry?.dispose();
    o.material?.dispose();
    if (o.isInstancedMesh) o.dispose();
  });
}
export function atlas(container, labels, choose) {
  const initial = {
    center: ll([28, 60]),
    zoom: Math.min(17.35, Math.max(16.35, 16.9 + Math.log2(innerWidth / 1200))),
    pitch: 53,
    bearing: -24,
  };
  let map = new ml.Map({
    container,
    style: style(false),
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
    ray = new T.Raycaster(),
    ready = false;
  scene.add(cityMesh.mesh, new T.AmbientLight(0xffffff, 1.6));
  let sun = new T.DirectionalLight(0xfff6ec, 2.1);
  sun.position.set(-5, -6, 9);
  scene.add(sun);
  function project(x, y, z) {
    let a = new V(x, y, z).applyMatrix4(camera.projectionMatrix);
    return [
      ((1 + a.x) * container.clientWidth) / 2,
      ((1 - a.y) * container.clientHeight) / 2,
    ];
  }
  function place() {
    if (!s) return;
    const rect = container.getBoundingClientRect();
    const covers = Array.from(
      container.parentElement.querySelectorAll(
        "aside,.legend:not([hidden]),.tools,.reopen",
      ),
    ).map((e: Element) => e.getBoundingClientRect());
    let used = [],
      w = container.clientWidth,
      height = container.clientHeight;
    for (let el of labels.children) {
      let { x, y, z } = el.dataset,
        [u, v] = project(+x, +y, +z);
      let visible =
        u > 42 &&
        u < w - 42 &&
        v > 40 &&
        v < height - 40 &&
        !covers.some(
          (r) =>
            u + rect.left > r.left - 31 &&
            u + rect.left < r.right + 31 &&
            v + rect.top > r.top &&
            v + rect.top < r.bottom + 40,
        ) &&
        !used.some(([a, b]) => Math.abs(a - u) < 105 && Math.abs(v - b) < 70);
      if (visible) used.push([u, v]);
      el.style.display = visible ? "" : "none";
      if (visible)
        el.style.transform =
          "translate(" +
          Math.round(u) +
          "px," +
          Math.round(v) +
          "px) translate(-50%,-100%)" +
          (el.tagName === "SPAN"
            ? " rotate(" +
              Math.atan2(
                project(+x + 10, +y, 0)[1] - v,
                project(+x + 10, +y, 0)[0] - u,
              ) +
              "rad)"
            : "");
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
      ready = true;
    },
    render(gl, args) {
      if (!s) return;
      camera.projectionMatrix
        .fromArray(args.defaultProjectionData.mainMatrix)
        .multiply(local);
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
      renderer.resetState();
      renderer.clearDepth();
      pipes?.run(reduce.matches ? 0 : performance.now());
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
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let timer = setInterval(() => {
    if (
      ready &&
      !reduce.matches &&
      s?.show &&
      !document.hidden &&
      !map.isMoving()
    )
      map.triggerRepaint();
  }, 65);
  map.on("click", (e) => {
    let x = (e.point.x / container.clientWidth) * 2 - 1,
      y = 1 - (e.point.y / container.clientHeight) * 2;
    let a = new V(x, y, -1).unproject(camera),
      b = new V(x, y, 1).unproject(camera);
    ray.set(a, b.sub(a).normalize());
    let pipe = ray.intersectObjects(pipes.pick)[0]?.object.userData.id;
    let hit = ray.intersectObject(cityMesh.mesh, false)[0],
      h = hit && cityMesh.obj[hit.faceIndex];
    choose(h?.a ? h.id : null, pipe, [
      (e.lngLat.lng - 124.707) * 61300,
      (56.658 - e.lngLat.lat) * 111320,
    ]);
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
        s.pipes,
        s.show,
        s.under,
        s.sel,
        s.line,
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
      clearInterval(timer);
      dispose(scene);
      map.remove();
    },
  };
}
