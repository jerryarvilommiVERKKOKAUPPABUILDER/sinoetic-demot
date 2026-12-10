// Jäljittelee GitHub Pagesin osoitekäytöstä, jotta kaikki demolinkit pysyvät samoina.
// Tiedostot, jotka löytyvät suoraan, jaetaan ilman tätä koodia (paitsi videot).

const VIDEO = /\.(mp4|mov|webm)$/i;

export default {
  async fetch(request, env) {
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
    }
    const url = new URL(request.url);
    const polku = url.pathname;

    if (VIDEO.test(polku)) return video(request, env);

    const hae = (p) => {
      const u = new URL(url);
      u.pathname = p;
      return env.ASSETS.fetch(new Request(u, request));
    };

    if (polku.endsWith("/")) {
      const r = await hae(polku + "index.html");
      return r.status === 404 ? eiLoydy(request) : r;
    }

    const sivu = await hae(polku + ".html");
    if (sivu.status !== 404) return sivu;

    const kansio = await hae(polku + "/index.html");
    if (kansio.status !== 404) {
      const u = new URL(url);
      u.pathname = polku + "/";
      return Response.redirect(u.href, 301);
    }
    return eiLoydy(request);
  },
};

async function video(request, env) {
  const otsikot = new Headers(request.headers);
  const alue = otsikot.get("Range");
  const ehto = otsikot.get("If-Range");
  otsikot.delete("Range");
  otsikot.delete("If-Range");

  const r = await env.ASSETS.fetch(new Request(request.url, { method: request.method, headers: otsikot }));
  if (r.status === 404) return eiLoydy(request);

  const h = new Headers(r.headers);
  h.set("Accept-Ranges", "bytes");
  const osuma = alue && /^bytes=(\d*)-(\d*)$/.exec(alue.trim());
  const vanhentunut = ehto && ehto !== r.headers.get("ETag");
  if (r.status !== 200 || request.method === "HEAD" || !osuma || vanhentunut || (!osuma[1] && !osuma[2])) {
    return new Response(r.body, { status: r.status, headers: h });
  }

  const data = await r.arrayBuffer();
  const koko = data.byteLength;
  let alku, loppu;
  if (osuma[1]) {
    alku = Number(osuma[1]);
    loppu = osuma[2] ? Math.min(Number(osuma[2]), koko - 1) : koko - 1;
  } else {
    alku = Math.max(koko - Number(osuma[2]), 0);
    loppu = koko - 1;
  }
  h.delete("Content-Length");
  if (alku >= koko || alku > loppu) {
    h.set("Content-Range", `bytes */${koko}`);
    return new Response(null, { status: 416, headers: h });
  }
  h.set("Content-Range", `bytes ${alku}-${loppu}/${koko}`);
  return new Response(data.slice(alku, loppu + 1), { status: 206, headers: h });
}

function eiLoydy(request) {
  const html = `<!doctype html><html lang="fi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Sivua ei löydy</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:18px/1.5 system-ui,sans-serif;color:#1b2430;background:#fff;text-align:center;padding:0 16px;box-sizing:border-box}h1{font-size:28px;margin:0 0 8px}p{margin:0}</style></head><body><main><h1>Sivua ei löydy</h1><p>Tarkista osoite.</p></main></body></html>`;
  return new Response(request.method === "HEAD" ? null : html, {
    status: 404,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}
