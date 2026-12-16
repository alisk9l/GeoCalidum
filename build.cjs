const fs = require("fs"),
  es = require("esbuild");
const files = es.buildSync({
  entryPoints: ["app.tsx"],
  bundle: true,
  loader: { ".png": "dataurl", ".woff2": "dataurl" },
  write: false,
  outdir: "dist",
  minify: true,
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "inline",
}).outputFiles;
let html =
  '<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="data:image/png;base64,' +
  fs.readFileSync("logo.png", "base64") +
  '"><title>GeoCalidum · Нерюнгри</title><style>' +
  files.find((f) => f.path.endsWith("css")).text +
  '</style><body><div id="app"></div><script>' +
  files
    .find((f) => f.path.endsWith("js"))
    .text.replace(/<\/script/gi, "<\\/script") +
  "</script></body></html>";
let notices = [
  "maplicense.txt",
  ...[
    "react",
    "react-dom",
    "scheduler",
    "three",
    "lucide-react",
    "idb-keyval",
    "@fontsource/manrope",
  ].map((n) => {
    let dir = "node_modules/" + n + "/";
    return dir + fs.readdirSync(dir).find((f) => /^licen[cs]e/i.test(f));
  }),
]
  .map((f) => f + "\n" + fs.readFileSync(f, "utf8"))
  .join("\n");
html += "\n<!-- " + notices.replaceAll("--", "—") + " -->";
fs.writeFileSync(process.argv[2] || "index.html", html);
