const prohibited =
  /\b(food|snack|fruit|bread|candy|chocolate|cake|pizza|sandwich|hamburger|meat|vegetable|drink|beverage|liquid|battery|electronics?|powder|sharp|sealed package)\b/i;

export async function inspectImages(db, images, key, secret, request = fetch) {
  const found = new Map();
  let flag;
  for (const file_uri of images) {
    if (/^https?:/i.test(file_uri) || file_uri.includes("..")) throw Error("Private upload required");
    const { signed_url } = await db.integrations.Core.CreateFileSignedUrl({ file_uri, expires_in: 300 });
    const original = await request(signed_url, { redirect: "manual", signal: AbortSignal.timeout(6000) });
    if (!original.ok) throw Error("Upload unavailable");
    const image = await original.blob();
    if (!image.size || image.size > 8 * 1024 * 1024) throw Error("Invalid image");
    const form = new FormData();
    form.append("image", image, "creation.jpg");
    const response = await request("https://api.imagga.com/v2/tags", {
      method: "POST",
      headers: { Authorization: "Basic " + btoa(key + ":" + secret) },
      body: form,
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error("Imagga unavailable");
    const tags = (await response.json()).result?.tags;
    if (!Array.isArray(tags) || !tags.some((t) => t.tag?.en && Number.isFinite(t.confidence)))
      throw Error("No tags");
    for (const t of tags) {
      const name = t.tag?.en;
      if (typeof name !== "string" || !Number.isFinite(t.confidence)) continue;
      const score = t.confidence / 100;
      if (score >= 0.45 && prohibited.test(name)) flag ??= name;
      found.set(name, Math.max(found.get(name) ?? 0, score));
    }
  }
  const labels = [...found]
    .map(([name, score]) => ({ name, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  return { labels, flag };
}
