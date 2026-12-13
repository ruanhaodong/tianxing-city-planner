import { readFileSync, writeFileSync } from "node:fs";
const source = (f) => readFileSync("dist/" + f, "utf8");
const page = source("index.html")
  .replace(
    /<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/,
    (_, f) =>
      '<script type="module">' +
      source(f).replaceAll("</script", "<\\/script") +
      "</script>",
  )
  .replace(
    /<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/,
    (_, f) => "<style>" + source(f) + "</style>",
  );
if (page.includes("./assets/")) throw Error("离线包有外部资源");
const license = readFileSync("node_modules/three/LICENSE", "utf8");
writeFileSync("dist/城舆.html", page + "\n<!-- Three.js\n" + license + "\n-->");
