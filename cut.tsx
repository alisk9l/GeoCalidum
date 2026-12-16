import React, { useEffect, useRef } from "react";
import * as T from "three";
import { dispose } from "./scene";
import { colors, band, avg } from "./model";
export default function Cut({ h, floor, select, day, detailed, entrance }) {
  let host = useRef(null);
  useEffect(() => {
    let el = host.current,
      w = el.clientWidth,
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(w, 250);
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    el.append(renderer.domElement);
    let scene = new T.Scene(),
      size = Math.max(14, h.l * 1.65),
      cam = new T.OrthographicCamera(
        (-size * w) / 250,
        (size * w) / 250,
        size,
        -size,
        0.1,
        500,
      );
    cam.position.set(13, 16, 54);
    cam.lookAt(0, 0, 0);
    scene.add(new T.AmbientLight(0xffffff, 1.7));
    let light = new T.DirectionalLight(0xffffff, 2);
    light.position.set(6, 14, 20);
    scene.add(light);
    function box(x, y, z, a, b, c, color, i) {
      let mesh = new T.Mesh(
        new T.BoxGeometry(a, b, c),
        new T.MeshStandardMaterial({ color }),
      );
      mesh.position.set(x, y, z);
      mesh.userData.i = i;
      scene.add(mesh);
    }
    for (let i = 1; i <= h.l; i++) {
      let y = (i - (h.l + 1) / 2) * 2.65;
      box(
        0,
        y - 1.08,
        0,
        22,
        0.24,
        7,
        detailed && i === floor
          ? day
            ? "#202020"
            : "#fff"
          : day
            ? "#96999a"
            : "#8292a8",
        i,
      );
      for (let j of [-1, 0, 1]) {
        const category = j === 0;
        const readings = detailed
          ? h.sensors.filter((s) => s.floor === i && s.e === category && !s.off)
          : [];
        const level = detailed
          ? band(avg(readings.map((s) => s.v)), category)
          : category === entrance
            ? h.band
            : 5;
        box(j * 7, y, -1, 6.8, 1.87, 4.2, colors[level], i);
        box(j * 7 - 3.4, y, 0, 0.15, 2, 7, day ? "#bcbfc0" : "#c7d8e6", i);
        for (let k of [-1, 1])
          box(j * 7 + k * 1.55, y, 1.15, 1.6, 1, 0.1, "#213044", i);
      }
    }
    renderer.render(scene, cam);
    if (detailed)
      renderer.domElement.onclick = (e) => {
        let ray = new T.Raycaster();
        ray.setFromCamera(
          new T.Vector2((e.offsetX / w) * 2 - 1, 1 - e.offsetY / 125),
          cam,
        );
        let a = ray.intersectObjects(scene.children)[0];
        if (a) select(a.object.userData.i);
      };
    return () => {
      dispose(scene);
      renderer.dispose();
      el.replaceChildren();
    };
  }, [
    detailed,
    entrance,
    h.band,
    day,
    h.id,
    floor,
    h.loss,
    JSON.stringify(h.sensors),
  ]);
  return (
    <div ref={host} style={{ cursor: detailed ? "pointer" : "default" }} />
  );
}
