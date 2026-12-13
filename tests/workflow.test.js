import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { DatabaseSync } from "node:sqlite";
import { EVENTS, demoMap } from "../src/lib/events.ts";
import { isOpen, buildCatalog, campaignsForEvent } from "../src/lib/catalog.js";
import { inspectImages } from "../src/lib/imagga.server.js";
import { generate, allowed } from "../src/lib/gemini.server.js";

// Load the actual handlers with stubbed framework wiring and an in-memory SQLite binding.
const mocks = {
  "base44:runtime":
    "export const secrets={get:k=>k==='HARDWARE_DEMO'?'true':undefined}",
  "cloudflare:workers":
    "export const env={get FANVAULT_LOCAL(){return globalThis.fixture}}",
  "@/lib/auth-middleware": "export const requireUser={}",
  "@tanstack/react-start": `export function createServerFn() {return {
    middleware(){return this},validator(schema){this.schema=schema;return this},
    handler(fn){return async (context,input)=>fn({context,data:this.schema?.parse(input)})}
  }}`,
};
registerHooks({
  resolve(spec, ctx, next) {
    if (Object.hasOwn(mocks, spec))
      return {
        url: "data:text/javascript," + encodeURIComponent(mocks[spec]),
        shortCircuit: true,
      };
    if (spec.startsWith("@/"))
      return next(
        new URL(
          "../src/" + spec.slice(2) + (spec.endsWith(".ts") ? "" : ".js"),
          import.meta.url,
        ).href,
        ctx,
      );
    if (spec.startsWith("./") && !/\.[jt]s$/.test(spec))
      return next(spec + ".js", ctx);
    return next(spec, ctx);
  },
});
const { localStore } = await import("../src/lib/local-store.server.js");
const core = await import("../src/lib/api/core.js");
const community = await import("../src/lib/api/community.js");
const staff = await import("../src/lib/api/ops.js");
const tickets = await import("../src/lib/api/tickets.js");
const locker = await import("../src/lib/api/locker.js");
const { hardware, giftCode } = await import("../src/lib/api/hardware.js");
const { exchange } = await import("../src/lib/hardware.server.js");
const { reply } = await import("../src/lib/vaultbot.server.js");
function setup() {
  const connection = new DatabaseSync(":memory:");
  globalThis.fixture = {
    prepare(sql) {
      const stmt = connection.prepare(sql);
      let params = [];
      return {
        bind(...values) {
          params = values;
          return this;
        },
        run: () => ({ meta: stmt.run(...params) }),
        all: () => ({ results: stmt.all(...params) }),
      };
    },
  };
  const db = localStore({
    integrations: {
      Core: {
        CreateFileSignedUrl: async () => ({
          signed_url: "https://example.test/private",
        }),
      },
    },
  });
  return {
    db,
    as: (id, role = "user") => ({
      user: { id, role },
      getUserDb: () => db,
      getPublicDb: () => db,
    }),
  };
}
test("Sketchbook likes, private bookmarks and poll choices are independent", async () => {
  const { db, as } = setup();
  const fan = as("fan"), other = as("other");
  const feed = () => community.getCommunity(fan);
  const { artworks, polls } = await feed();
  const poll = polls.find(p => p.id === "sketchbook-choice");
  assert.equal(poll.options.length, 2);
  assert.deepEqual(artworks.map(a => a.image), ["/fan-art/pearl-noir.jpg", "/fan-art/blue-ink.jpg"]);
  const [a,b] = poll.options;
  const react = (user,kind,active=true) => community.setArtworkReaction(user, {kind,active,artwork_id:a.artwork_id});
  await Promise.all([react(fan,"like"),react(fan,"like")]);
  await react(other,"like");
  await react(fan,"save");
  assert.equal((await feed()).artworks[0].likes, 2);
  assert.equal((await feed()).artworks[0].votes, 0);
  assert.deepEqual((await community.getMyVotes(other)).saved, []);
  for (const option of [a,b]) await community.votePoll(fan,{poll_id:poll.id,option_ids:[option.id]});
  assert.deepEqual((await feed()).artworks.map(art=>art.votes), [0,1]);
  await react(fan,"like",false);
  assert.equal((await feed()).artworks[0].likes, 1);
  assert.deepEqual((await community.getMyVotes(fan)).saved,[a.artwork_id]);
  await react(fan,"save",false);
  assert.deepEqual((await community.getMyVotes(fan)).saved,[]);
  assert.deepEqual((await community.getMyVotes(fan)).votes[poll.id],[b.id]);
  await react(other, "save");
  await core.deleteMyData(other);
  assert.equal((await feed()).artworks[0].likes, 0);
  assert.deepEqual((await community.getMyVotes(other)).saved, []);
  await db.entities.ArtworkPublication.update(a.artwork_id,{publication_consent:false});
  await assert.rejects(react(fan,"like"));
  await assert.rejects(community.votePoll(fan,{poll_id:poll.id,option_ids:[a.id]}));
  assert.equal((await feed()).artworks.length,1);
  assert.equal((await feed()).polls.find(p=>p.id===poll.id).options.length,1);
});

test("Only admins can put distinct, published art in a new poll",async()=>{
  const {as}=setup();
  const admin=as("staff","admin");
  const data={title:"Favorite portrait",poll_type:"artwork",options:["pearl-noir","blue-ink"]};
  await assert.rejects(community.createPoll(as("fan"),data));
  await assert.rejects(community.createPoll(admin,{...data,options:["blue-ink","blue-ink"]}));
  await assert.rejects(community.createPoll(admin,{...data,options:["blue-ink","missing"]}));
  const {id}=await community.createPoll(admin,data);
  const poll=(await community.getCommunity(admin)).polls.find(p=>p.id===id);
  assert.deepEqual(poll.options.map(o=>o.artwork_id),data.options);
  assert.equal(poll.options[0].title,"Pearl Noir");
});
test("event reconciliation and campaign guards", () => {
  const existing = { id: "remote", name: "NIBIRU NIGHTS" };
  const cat = buildCatalog([existing]);
  assert.equal(cat.events.length, 2);
  assert.equal(campaignsForEvent(cat, "remote").length, 5);
  assert.equal(new Set(cat.campaigns.map((c) => c.id)).size, 10);
  assert.equal(
    buildCatalog(cat.events, cat.artists, cat.campaigns).campaigns.length,
    10,
  );
  assert.equal(campaignsForEvent({ campaigns: [undefined, {}] }).length, 0);
  assert.equal(isOpen(undefined), false);
  assert.equal(
    isOpen({ ...cat.campaigns[0], submission_deadline: "invalid" }),
    false,
  );
  assert.equal(
    isOpen({ ...cat.campaigns[0], submission_deadline: null }),
    true,
  );
  for (const event of EVENTS) {
    const map = demoMap(event);
    assert.deepEqual(
      map.lockers.map((l) => l.compartments_count),
      [16, 12, 12, 8],
    );
    assert.equal(map.cells.length, 48);
  }
});
test("submit, protect ownership, correct, review, verify ticket, select, inspect, scan, deposit and deliver", async () => {
  const { db, as } = setup();
  const fan = as("alice"),
    other = as("bob"),
    admin = as("staff", "admin");
  const input = {
    campaign_id: "demo-nibiru-ar_kairo",
    title: "A drawing",
    category: "Drawing",
    images: ["test.jpg"],
    phash: "1234567890abcdef",
    message: "PRIVATE LETTER",
    confirmed: true,
  };
  await assert.rejects(
    core.createSubmission(fan, { ...input, campaign_id: "missing" }),
  );
  const { id } = await core.createSubmission(fan, input);
  const own = () => core.getMySubmission(fan, { id });
  assert.equal((await core.listMySubmissions(fan))[0].id, id);
  await assert.rejects(core.getMySubmission(other, { id }));
  await assert.rejects(core.resubmitSubmission(other, { ...input, id }));
  await assert.rejects(staff.reviewSubmission(fan, { id, action: "approve" }));
  await assert.rejects(staff.confirmDelivery(admin, { submission_id: id }));
  await staff.reviewSubmission(admin, { id, action: "request_photos" });
  await core.resubmitSubmission(fan, { ...input, id });
  await staff.reviewSubmission(admin, { id, action: "approve" });
  await db.entities.FestivalPass.deleteMany({ event_id: "nibiru" });
  const draw = () =>
    staff.closeCampaign(admin, { campaign_id: input.campaign_id });
  await assert.rejects(draw());
  const ticket = await tickets.submitTicket(fan, {
    event_id: "nibiru",
    code: "EXAMPLE12345",
  });
  await tickets.reviewTicket(admin, {
    pass_id: ticket.pass.id,
    decision: "verify",
  });
  assert.equal((await draw()).mode, "automatic");
  await assert.rejects(draw());
  assert.equal((await own()).pass.token, null);
  await staff.recordClearance(admin, {
    submission_id: id,
    clearance_type: "physical_inspection",
    result: "approved",
  });
  const { pass, compartment } = await own();
  assert.ok(pass.token);
  assert.match(compartment.locker_id, /^NB-/);
  const bot = await reply(fan, {
    event: "nibiru",
    lang: "en",
    question: "Unde este lockerul meu?",
    history: [],
  });
  assert.match(bot.answer, /Stație/);
  assert.ok(
    !JSON.stringify(bot).includes(pass.token) &&
      !JSON.stringify(bot).includes(input.message),
  );
  await assert.rejects(
    locker.scanPass(admin, { token: pass.token, locker_id: "BP-A" }),
  );
  await locker.scanPass(admin, { token: pass.token });
  await assert.rejects(locker.scanPass(admin, { token: pass.token }));
  await locker.submitDeposit(admin, {
    token: pass.token,
    phash: input.phash,
    door_closed: true,
  });
  assert.equal((await own()).submission.status, "DEPOSITED");
  await staff.confirmDelivery(admin, { submission_id: id });
  assert.equal((await own()).submission.status, "DELIVERED");
  assert.equal((await own()).pass.token, null);
  assert.equal((await db.entities.Deposit.list()).length, 1);
});
for (const demo of [false, true])
  test(
    "hardware eligibility, atomic scan and one-shot result, demo=" + demo,
    async () => {
      const { db, as } = setup();
      const admin = { ...as("staff", "admin"), localBase44: demo };
      const fan = { ...as("fan"), localBase44: demo };
      const campaign_id = "demo-nibiru-ar_kairo";
      const { id } = await core.createSubmission(fan, {
        campaign_id,
        title: "Landscape",
        category: "Drawing",
        images: ["private.jpg"],
        confirmed: true,
      });
      const { token } = await giftCode(fan, { id });
      assert.match(token, /^FV1-[a-f0-9]{48}$/);
      await assert.rejects(giftCode(as("other"), { id }));
      await assert.rejects(hardware(fan, { action: "scan" }));
      const run = (action, station = "") =>
        hardware(admin, { action, id: station });
      const read = async () => (await run("read")).station;
      const scan = async () => {
        const last = await read();
        if (last) await new Promise((resolve) => setTimeout(resolve, 4));
        await run("scan", last?.id);
        return {
          ...(await exchange(db, admin, null)),
          token,
          address: "192.168.1.12",
        };
      };
      await exchange(db, admin, await scan());
      assert.equal((await read()).phase, "error");
      if (demo) {
        await giftCode(fan, { id, authorize: true });
      } else {
        await assert.rejects(giftCode(fan, { id, authorize: true }));
        await staff.reviewSubmission(admin, { id, action: "approve" });
        const ticket = await tickets.submitTicket(fan, {
          event_id: "nibiru",
          code: "EXAMPLE12345",
        });
        await tickets.reviewTicket(admin, {
          pass_id: ticket.pass.id,
          decision: "verify",
        });
        await staff.closeCampaign(admin, { campaign_id });
        await staff.recordClearance(admin, {
          submission_id: id,
          clearance_type: "physical_inspection",
          result: "approved",
        });
      }
      const [qr] = await db.entities.ArtworkQR.list();
      await db.entities.ArtworkQR.update(qr.id, { expires_at: "2001-01-01" });
      await exchange(db, admin, await scan());
      assert.equal((await read()).phase, "error");
      await db.entities.ArtworkQR.update(qr.id, { expires_at: qr.expires_at });
      const job = await scan();
      const scans = await Promise.allSettled([
        exchange(db, admin, job),
        exchange(db, admin, job),
      ]);
      assert.equal(scans.filter((s) => s.status === "fulfilled").length, 1);
      assert.equal((await read()).phase, "object");
      await assert.rejects(run("scan", job.id));
      await run("capture", job.id);
      const report = {
        id: job.id,
        phase: "capture",
        address: job.address,
        preview: "data:image/jpeg;base64,/9j/AA==",
        comparison: {
          result: "OBJECT MISMATCH",
          manual_review: true,
          matches: 1,
          inliers: 0,
          hash_distance: 33,
          features_a: 400,
          features_b: 490,
          method: "test",
        },
      };
      await assert.rejects(exchange(db, admin, report));
      report.challenge = (await exchange(db, admin, null)).challenge;
      await exchange(db, admin, report);
      assert.equal((await run("read")).result.result, "OBJECT MISMATCH");
      await exchange(db, admin, report);
      assert.equal((await db.entities.Deposit.list()).length, demo ? 0 : 1);
      assert.equal((await giftCode(fan, { id })).state, "used");
      if (!demo)
        assert.equal(
          (await db.entities.Submission.get(id)).status,
          "FINAL_SECURITY_REVIEW",
        );
      await exchange(db, admin, await scan());
      assert.equal((await read()).phase, "error");
    },
  );
test("Imagga receives actual bytes via multipart and reports prohibited tags", async () => {
  const db = {
    integrations: {
      Core: { CreateFileSignedUrl: async () => ({ signed_url: "test" }) },
    },
  };
  const result = await inspectImages(
    db,
    ["image"],
    "test",
    "fixture",
    async (url, req) => {
      if (url === "test") return new Response("mock-bytes");
      assert.equal(url, "https://api.imagga.com/v2/tags");
      assert.equal(await req.body.get("image").text(), "mock-bytes");
      assert.equal(req.redirect, "manual");
      assert.equal(req.headers.Authorization, "Basic " + btoa("test:fixture"));
      return Response.json({
        result: { tags: [{ tag: { en: "food" }, confidence: 83.2 }] },
      });
    },
  );
  assert.equal(result.flag, "food");
  assert.equal(result.labels[0].score, 83.2 / 100);
});
test("Gemini request, error mapping and rate limit", async () => {
  const payload = {
    key: "fixture",
    lang: "ro",
    question: "ce pot trimite?",
    history: [],
    facts: { event: "NIBIRU" },
  };
  const result = await generate(payload, async (url, r) => {
    assert.match(url, /flash-lite:generateContent$/);
    assert.ok(!r.body.includes("fixture"));
    assert.equal(r.redirect, "manual");
    assert.equal(r.headers["x-goog-api-key"], "fixture");
    return Response.json({
      candidates: [{ content: { parts: [{ text: "Desene." }] } }],
    });
  });
  assert.equal(result.answer, "Desene.");
  for (const [code, error] of [
    [401, "invalid"],
    [429, "rate"],
    [404, "model"],
    [200, "empty"],
  ]) {
    assert.equal(
      (await generate(payload, async () => Response.json({}, { status: code })))
        .error,
      error,
    );
  }
  assert.equal((await generate({ ...payload, key: "" })).error, "missing");
  assert.equal(
    (
      await generate(payload, async () => {
        throw new DOMException("timeout", "TimeoutError");
      })
    ).error,
    "timeout",
  );
  assert.equal(
    (
      await generate(payload, async () => {
        throw Error();
      })
    ).error,
    "network",
  );
  assert.ok(allowed("fixture", 10000));
  assert.ok(!allowed("fixture", 10001));
});

test("draft resume, real event separation and duplicate protection", async () => {
  const { as } = setup();
  const user = as("user");
  const input = {
    campaign_id: "demo-beach-please-ar_kairo",
    category: "Drawing",
    title: "Poster",
    images: ["test.jpg"],
  };
  const { id } = await core.saveDraft(user, input);
  assert.equal((await core.listMySubmissions(user))[0].status, "DRAFT");
  await assert.rejects(core.saveDraft(as("other"), { ...input, id }));
  await assert.rejects(
    core.resubmitSubmission(user, {
      ...input,
      id,
      campaign_id: "demo-nibiru-ar_kairo",
      confirmed: true,
    }),
  );
  await core.resubmitSubmission(user, { ...input, id, confirmed: true });
  await assert.rejects(
    core.createSubmission(user, { ...input, confirmed: true }),
  );
  assert.equal(
    (await core.getMySubmission(user, { id })).submission.event_id,
    "beach-please",
  );
});
test("above capacity uses a random draw and exact capacity selects everyone", async () => {
  const { as } = setup();
  const admin = as("staff", "admin");
  const draw = await staff.closeCampaign(admin, {
    campaign_id: "demo-beach-please-ar_selene",
  });
  assert.equal(draw.mode, "raffle");
  assert.equal(draw.selected, 5);
  assert.equal(draw.waitlisted, 7);
  assert.equal(
    new Set([...draw.raffle.selected_submissions, ...draw.raffle.waiting_list])
      .size,
    12,
  );
  const full = await staff.closeCampaign(admin, {
    campaign_id: "demo-nibiru-ar_aztec",
  });
  assert.equal(full.mode, "automatic");
  assert.equal(full.selected, 40);
});

test("demo seeding is idempotent and preserves existing records", async () => {
  const { provisionDemo } = await import("../src/lib/festival-seed.server.js");
  const { db } = setup();
  const event = await db.entities.Event.get("beach-please");
  await db.entities.Event.update(event.id, { location_label: "Retained" });
  await db.entities.Compartment.delete("NB-B-3");
  await provisionDemo(db);
  await provisionDemo(db);
  assert.equal(
    (await db.entities.Event.get(event.id)).location_label,
    "Retained",
  );
  assert.equal((await db.entities.Event.list()).length, 2);
  assert.equal((await db.entities.Compartment.list()).length, 96);
  assert.equal((await db.entities.ArtistCampaign.list()).length, 10);
});
test("local answers are grounded in the event and limited to the caller", async () => {
  const { as } = setup();
  const info = { event: "nibiru", lang: "en", history: [] };
  const user = as("privateFan");
  const faq = await reply(user, {
    ...info,
    question: "Which artists are participating?",
  });
  assert.equal(faq.source, "faq");
  assert.match(faq.answer, /KAIRO/);
  const status = await reply(user, {
    ...info,
    question: "Did I win the raffle?",
  });
  assert.match(status.answer, /No gifts/);
  const ro = await reply(user, {
    ...info,
    question: "Unde este lockerul meu?",
  });
  assert.match(ro.answer, /Nu ai încă/);
});
