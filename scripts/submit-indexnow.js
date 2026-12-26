// Run after publishing:  node scripts/submit-indexnow.js
const HOST = "www.calllead.in";
const KEY = "e3601ac5116730b9fdb6a4fbe77f206d";

async function main() {
  const res = await fetch(`https://${HOST}/sitemap.xml`);
  if (!res.ok) throw new Error(`sitemap.xml returned ${res.status}`);
  const urlList = [...(await res.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  const out = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: HOST, key: KEY, keyLocation: `https://${HOST}/${KEY}.txt`, urlList }),
  });
  console.log(`Submitted ${urlList.length} URLs: HTTP ${out.status}`);
  if (!out.ok) process.exitCode = 1;
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; });
