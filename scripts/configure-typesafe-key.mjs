/** Local secret handoff: hidden terminal input, no key in chat or shell history. */
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { readFile, writeFile, rename } from "node:fs/promises";
import { resolve } from "node:path";

async function main() {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error("Run this helper in your own terminal.");
  const target = resolve(import.meta.dirname, "../.env.local");
  process.stdout.write("粘贴 TypeSafe API Key 后按回车（输入不回显，不会上传）：");
  const muted = new Writable({ write(_chunk, _encoding, done) { done(); } });
  const prompt = createInterface({ input: process.stdin, output: muted, terminal: true });
  const key = (await new Promise((done) => prompt.question("", done))).trim();
  prompt.close();
  process.stdout.write("\n");
  if (!/^[\x21-\x7e]{16,4096}$/.test(key) || /["'\\]/.test(key)) throw new Error("Key format was not accepted; no file was changed.");
  let previous = "";
  try { previous = await readFile(target, "utf8"); } catch (error) { if (error.code !== "ENOENT") throw error; }
  const preserved = previous.split(/\r?\n/).filter((line) => !/^\s*(?:export\s+)?TYPESAFE_API_KEY\s*=/.test(line));
  while (preserved.at(-1) === "") preserved.pop();
  const next = [...preserved, `TYPESAFE_API_KEY=${JSON.stringify(key)}`, ""].join("\n");
  const temporary = `${target}.tmp-${process.pid}`;
  await writeFile(temporary, next, { encoding: "utf8", mode: 0o600, flag: "wx" });
  await rename(temporary, target);
  console.log("已安全保存到 Pre-daily 的 .env.local（仅本人可读写）。未调用模型，未开启自动充值或后台任务。");
}
main().catch(() => { console.error("密钥配置未完成；没有输出或上传密钥。请在自己的终端重新运行。"); process.exitCode = 1; });
