// The two public routes of the API, for the browser tests of /essayer. The answers are the engine's own,
// recorded and held to it by backend/tests/test_arrivals.py.
import { readFileSync } from "node:fs";
import { createServer } from "node:http";

const { reading, preview } = JSON.parse(readFileSync(new URL("../src/features/arrival/example-answer.json", import.meta.url), "utf8"));
const body = async (req) => { const chunks = []; for await (const c of req) chunks.push(c); return Buffer.concat(chunks); };

createServer(async (req, res) => {
  const say = (status, answer) => res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(answer));
  if (req.url === "/api/v1/public/arrivals/read") return (await body(req)).subarray(0, 5).toString() === "%PDF-" ? say(200, reading) : say(422, { code: "NO_TEXT_LAYER" });
  if (req.url === "/api/v1/public/arrivals/preview") {
    const asked = JSON.parse(await body(req));
    return say(200, asked.assumed_coefficient ? preview : { ...preview, forgotten: null, goods: preview.goods.map((g) => ({ ...g, believed_margin: null })) });
  }
  return say(200, {});
}).listen(3199, "127.0.0.1");
