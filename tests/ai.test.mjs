// AI engine tests with the provider APIs mocked at the fetch level (no network, no key needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "studyloop-ai-"));
process.env.AI_PROVIDER = "anthropic";
process.env.AI_MODEL = "test-model";
process.env.AI_API_KEY = "test-key";

const { config } = await import("../src/config.js");
const { openDatabase, db } = await import("../src/db.js");
const { teachTopic, normaliseAiTopic, tutorAnswer } = await import("../src/engine/teach.js");
openDatabase();

const lesson = {
  title: "The Accounting Equation",
  summary: "Everything a business owns is paid for by someone.",
  explanation: "### The big idea\nAssets = Liabilities + Equity.",
  key_points: ["Assets equal liabilities plus equity."],
  terms: [{ term: "Asset", definition: "A resource the business controls." }],
  analogy: "Like a market stall funded by you and a loan.",
  example: "Borrow 1,000,000 naira: cash and loans both rise.",
  bites: [{ title: "Owning", body: "Assets are what the business controls." }, { title: "Owing", body: "Liabilities are what it owes." }, { title: "Balance", body: "Both sides always match." }],
  flashcards: [{ front: "What is an asset?", back: "A resource the business controls." }],
  questions: [
    { type: "mcq", prompt: "Which is an asset?", options: ["Cash", "Bank loan", "Capital", "Rent expense"], answer: 0, explanation: "Cash is controlled.", source_quote: "Examples of assets include cash", difficulty: 1 },
    { type: "tf", prompt: "True or false: the equation can be out of balance.", answer: false, explanation: "It always balances.", source_quote: "must always balance", difficulty: 1 },
    { type: "fill", prompt: "Assets = Liabilities + _____", answer: "Equity", explanation: "Owner's equity.", source_quote: "assets equal liabilities plus owner's equity", difficulty: 2 },
    { type: "mcq", prompt: "Broken", options: ["a", "a", "b"], answer: 0 },
    { type: "mcq", prompt: "Bad index", options: ["a", "b", "c", "d"], answer: 9 },
  ],
};

function mockFetch(handler) {
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init, body: init?.body && typeof init.body === "string" ? JSON.parse(init.body) : null });
    return handler(String(url), init);
  };
  return calls;
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json" } });
const topic = { title: "Unit 2", paragraphs: ["The accounting equation states that assets equal liabilities plus owner's equity. This equation must always balance."], words: 20 };

test("anthropic: lesson generated, validated and usage logged", async () => {
  const calls = mockFetch(() => json({ content: [{ type: "text", text: "```json\n" + JSON.stringify(lesson) + "\n```" }], usage: { input_tokens: 1200, output_tokens: 900 }, stop_reason: "end_turn" }));
  const out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "ACC 101" });
  assert.equal(out.engine, "ai");
  assert.equal(out.questions.length, 3, "malformed questions are dropped");
  assert.deepEqual(out.questions.map((q) => q.type), ["mcq", "tf", "fill"]);
  assert.equal(out.questions[1].answer, "1", "false maps to option index 1");
  assert.ok(out.bites.some((b) => b.type === "check") && out.bites.some((b) => b.type === "analogy"));
  assert.equal(calls[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(calls[0].init.headers["x-api-key"], "test-key");
  assert.equal(calls[0].body.model, "test-model");
  const usage = db.get("SELECT * FROM ai_usage ORDER BY id DESC LIMIT 1");
  assert.equal(usage.input_tokens, 1200);
  assert.equal(usage.ok, 1);
});

test("AI failure falls back to the built-in engine", async () => {
  mockFetch(() => json({ error: { message: "overloaded" } }, 529));
  const out = await teachTopic(topic, { idf: () => 1, packTerms: [] }, { useAi: true, userId: "u1", courseTitle: "ACC 101" });
  assert.equal(out.engine, "builtin");
  assert.match(out.aiError, /529/);
  assert.equal(db.get("SELECT ok FROM ai_usage ORDER BY id DESC LIMIT 1").ok, 0);
});

test("incomplete AI output is rejected", () => {
  assert.throws(() => normaliseAiTopic({ ...lesson, questions: [] }, "x"));
});

test("openai and gemini request shapes", async () => {
  config.ai.provider = "openai";
  let calls = mockFetch(() => json({ choices: [{ message: { content: JSON.stringify(lesson) }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 6 } }));
  let out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "C" });
  assert.equal(out.engine, "ai");
  assert.equal(calls[0].url, "https://api.openai.com/v1/chat/completions");
  assert.equal(calls[0].body.response_format.type, "json_object");
  assert.equal(calls[0].body.messages[0].role, "system");
  assert.ok(calls[0].body.max_completion_tokens && !("max_tokens" in calls[0].body), "plain api.openai.com starts with max_completion_tokens");

  // OpenRouter, or any other OpenAI-compatible proxy reached via AI_BASE_URL (the app adds /v1/chat/completions
  // itself), starts with max_tokens instead (what OpenRouter's own models expect), and still adapts either way if
  // a particular model wants the other key.
  config.ai.baseUrl = "https://openrouter.ai/api";
  calls = mockFetch(() => json({ choices: [{ message: { content: JSON.stringify(lesson) }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 6 } }));
  out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "C" });
  assert.equal(out.engine, "ai");
  assert.equal(calls[0].url, "https://openrouter.ai/api/v1/chat/completions");
  assert.ok(calls[0].body.max_tokens && !("max_completion_tokens" in calls[0].body));
  let n2 = 0;
  calls = mockFetch(() => {
    n2++;
    if (n2 === 1) return json({ error: { message: "max_tokens is not supported with this model. Use max_completion_tokens instead." } }, 400);
    return json({ choices: [{ message: { content: JSON.stringify(lesson) }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 6 } });
  });
  out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "C" });
  assert.equal(out.engine, "ai");
  assert.ok(!calls[0].body.max_completion_tokens && calls[1].body.max_completion_tokens, "adapted from max_tokens to max_completion_tokens");

  // A proxy model that always reasons first (Muse Spark, o-series, …) can spend the whole limit on hidden
  // thinking before the visible answer; one retry with a much larger limit, as Gemini also gets, covers that.
  const { complete: completeOpenai } = await import("../src/engine/ai.js");
  calls = mockFetch((_u, init) => {
    const n = JSON.parse(init.body).max_tokens;
    return n === 100
      ? json({ choices: [{ message: { content: "" }, finish_reason: "length" }], usage: { prompt_tokens: 5, completion_tokens: 100 } })
      : json({ choices: [{ message: { content: "OK" }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 50 } });
  });
  assert.equal(await completeOpenai({ system: "s", maxTokens: 100, messages: [{ role: "user", content: "hi" }] }), "OK");
  assert.deepEqual(calls.map((c) => c.body.max_tokens), [100, 2448]);
  // A real, final cut-off (even at the larger limit) still surfaces as an error, not a silent empty reply.
  calls = mockFetch(() => json({ choices: [{ message: { content: "" }, finish_reason: "length" }], usage: { prompt_tokens: 5, completion_tokens: 100 } }));
  await assert.rejects(() => completeOpenai({ system: "s", maxTokens: 100, messages: [{ role: "user", content: "hi" }] }), /cut off/);
  assert.equal(calls.length, 2, "tried once more at the larger limit, then gave up");
  config.ai.baseUrl = "";

  config.ai.provider = "gemini";
  calls = mockFetch(() => json({ candidates: [{ content: { parts: [{ text: JSON.stringify(lesson) }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 8 } }));
  out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "C" });
  assert.equal(out.engine, "ai");
  assert.match(calls[0].url, /generativelanguage\.googleapis\.com\/v1beta\/models\/test-model:generateContent$/);
  assert.equal(calls[0].init.headers["x-goog-api-key"], "test-key");
  assert.equal(calls[0].body.generationConfig.responseMimeType, "application/json");

  // Gemini refuses to transcribe text that closely matches its training data (RECITATION, common on well-known
  // books). Google's advice is to retry with a higher temperature; the app does this twice before giving up.
  const { complete } = await import("../src/engine/ai.js");
  calls = mockFetch(() => json({ candidates: [{ content: { parts: [{ text: "" }] }, finishReason: "RECITATION" }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 0 } }));
  await assert.rejects(() => complete({ system: "s", messages: [{ role: "user", content: "transcribe" }] }), /closely matches a known published work/);
  assert.equal(calls.length, 3, "the first try, plus two retries at a higher temperature");
  assert.ok(!calls[0].body.generationConfig.temperature);
  assert.equal(calls[1].body.generationConfig.temperature, 1);
  assert.equal(calls[2].body.generationConfig.temperature, 1);
  // A retry that succeeds is used, and stops the loop.
  let n = 0;
  calls = mockFetch(() => {
    n++;
    return n === 1
      ? json({ candidates: [{ content: { parts: [{ text: "" }] }, finishReason: "RECITATION" }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 0 } })
      : json({ candidates: [{ content: { parts: [{ text: "Transcribed text." }] }, finishReason: "STOP" }], usageMetadata: { promptTokenCount: 7, candidatesTokenCount: 4 } });
  });
  assert.equal(await complete({ system: "s", messages: [{ role: "user", content: "transcribe" }] }), "Transcribed text.");
  assert.equal(calls.length, 2);
  config.ai.provider = "anthropic";
});

test("github models request shape and adaptations", async () => {
  config.ai.provider = "github";
  config.ai.model = "openai/gpt-4.1";
  let n = 0;
  const calls = mockFetch((c) => {
    n++;
    if (n === 1) return json({ error: { message: "Unsupported parameter: 'max_tokens' is not supported with this model. Use 'max_completion_tokens' instead." } }, 400);
    if (n === 2) return json({ error: { message: "response_format json_object is not supported" } }, 400);
    return json({ choices: [{ message: { content: JSON.stringify(lesson) }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 6 } });
  });
  const out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "C" });
  assert.equal(out.engine, "ai");
  assert.equal(calls[0].url, "https://models.github.ai/inference/chat/completions");
  assert.equal(calls[0].init.headers.authorization, "Bearer test-key");
  assert.equal(calls[0].init.headers["x-github-api-version"], "2022-11-28");
  assert.ok(calls[0].body.max_tokens);
  assert.ok(calls[1].body.max_completion_tokens && !calls[1].body.max_tokens);
  assert.ok(calls[1].body.response_format);
  assert.ok(!calls[2].body.response_format);
  assert.equal(config.aiAudio(), false);
  config.ai.provider = "anthropic";
});

test("morph uses the Anthropic Messages format at its own address", async () => {
  config.ai.provider = "morph";
  config.ai.model = "morph-glm53-744b";
  const calls = mockFetch(() => json({ content: [{ type: "thinking", thinking: "hmm" }, { type: "text", text: JSON.stringify(lesson) }], usage: { input_tokens: 4, output_tokens: 5 }, stop_reason: "end_turn" }));
  const out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "C" });
  assert.equal(out.engine, "ai");
  assert.equal(calls[0].url, "https://api.morphllm.com/v1/messages");
  assert.equal(calls[0].init.headers["x-api-key"], "test-key");
  assert.ok(calls[0].body.system && !calls[0].body.messages.some((m) => m.role === "system"));
  assert.equal(config.aiAudio(), false);
  config.ai.provider = "anthropic";
});

test("meta: chat completions at api.meta.ai, room for thinking, and the Responses API for web search", async () => {
  const { complete, completeJsonFull } = await import("../src/engine/ai.js");
  const { webSearchEnabled } = await import("../src/config.js");
  const { priceOf } = await import("../src/cost.js");
  config.ai.provider = "meta";
  config.ai.model = "muse-spark-1.3-contributor";
  const chat = (text, extra = {}) => json({ choices: [{ message: { role: "assistant", content: text }, finish_reason: "stop", ...extra }], usage: { prompt_tokens: 900, completion_tokens: 650, completion_tokens_details: { reasoning_tokens: 150 } } });

  // A lesson: the plain chat dialect, signed with the key, asking for JSON and leaving room for the model's thinking.
  let calls = mockFetch(() => chat(JSON.stringify(lesson)));
  const out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "C" });
  assert.equal(out.engine, "ai");
  assert.equal(calls[0].url, "https://api.meta.ai/v1/chat/completions");
  assert.equal(calls[0].init.headers.authorization, "Bearer test-key");
  const b = calls[0].body;
  assert.deepEqual([b.model, b.reasoning_effort, b.response_format], ["muse-spark-1.3-contributor", "low", { type: "json_object" }]);
  assert.equal(b.messages[0].role, "system");
  assert.ok(!("max_tokens" in b) && b.max_completion_tokens >= 4096 + 1000, "the limit covers the answer plus thinking");
  const usage = db.get("SELECT * FROM ai_usage ORDER BY id DESC LIMIT 1");
  assert.deepEqual([usage.provider, usage.model, usage.input_tokens, usage.output_tokens, usage.ok], ["meta", "muse-spark-1.3-contributor", 900, 650, 1]);
  assert.deepEqual(priceOf("muse-spark-1.3-contributor"), [0.1, 0.2]);
  assert.deepEqual(priceOf("muse-spark-1.3"), [1.25, 4.25]);

  // Quick Solve thinks harder; a photo travels as a data URL; AI_REASONING_EFFORT overrides both.
  calls = mockFetch(() => chat("x = 6"));
  await complete({ system: "s", smart: true, messages: [{ role: "user", parts: [{ image: { mime: "image/png", data: "AAAA" } }, { text: "Solve" }] }] });
  assert.equal(calls[0].body.reasoning_effort, "medium");
  assert.deepEqual(calls[0].body.messages[1].content[0], { type: "image_url", image_url: { url: "data:image/png;base64,AAAA" } });
  assert.ok(!calls[0].body.response_format);
  config.ai.reasoningEffort = "minimal";
  await complete({ system: "s", smart: true, messages: [{ role: "user", content: "hi" }] });
  assert.equal(calls[1].body.reasoning_effort, "minimal");
  config.ai.reasoningEffort = "";

  // A model that refuses an optional field is asked again without it, and the refusal is remembered.
  config.ai.model = "muse-spark-picky";
  let n = 0;
  calls = mockFetch(() => {
    n++;
    if (n === 1) return json({ error: { message: "response_format of type json_object is not supported by this model", type: "invalid_request_error" } }, 400);
    if (n === 2) return json({ error: { message: "max_completion_tokens is too large: the maximum is 8192", type: "invalid_request_error" } }, 400);
    return chat('{"a":1}');
  });
  assert.deepEqual((await completeJsonFull({ system: "s", maxTokens: 4000, messages: [{ role: "user", content: "json please" }] })).data, { a: 1 });
  assert.equal(calls.length, 3);
  assert.ok(calls[0].body.response_format && !calls[1].body.response_format);
  assert.ok(calls[1].body.max_completion_tokens > 4000 && calls[2].body.max_completion_tokens === 4000);
  await completeJsonFull({ system: "s", maxTokens: 4000, messages: [{ role: "user", content: "again" }] });
  assert.equal(calls.length, 4, "no wasted request the second time");
  assert.ok(!calls[3].body.response_format && calls[3].body.max_completion_tokens === 4000);
  config.ai.model = "muse-spark-1.3-contributor";

  // Cut-off and declined replies are errors, and a wrong key is reported as Meta said it.
  mockFetch(() => chat("half a less", { finish_reason: "length" }));
  await assert.rejects(() => complete({ system: "s", messages: [{ role: "user", content: "hi" }] }), /cut off/);
  mockFetch(() => chat(null, { finish_reason: "content_filter" }));
  await assert.rejects(() => complete({ system: "s", messages: [{ role: "user", content: "hi" }] }), /declined to answer/);
  mockFetch(() => json({ error: { message: "Invalid API key", type: "authentication_error", code: "invalid_api_key" } }, 401));
  await assert.rejects(() => complete({ system: "s", messages: [{ role: "user", content: "hi" }] }), /meta API error 401: Invalid API key/);
  await assert.rejects(() => complete({ system: "s", messages: [{ role: "user", content: "hi" }] }), /AI paused for 5 minutes/, "a wrong key or model stops further calls");
  (await import("../src/engine/ai.js")).clearAiPause();

  // Web search goes to the Responses API; the pages it cites come back as sources.
  assert.equal(webSearchEnabled(), true);
  calls = mockFetch(() => json({
    status: "completed",
    output: [
      { type: "reasoning", summary: [] },
      { type: "web_search_call", status: "completed" },
      { type: "message", role: "assistant", content: [{ type: "output_text", text: '{"found":true}', annotations: [{ type: "url_citation", url: "https://icanig.org/pathfinder", title: "ICAN", start_index: 0, end_index: 5 }, { type: "url_citation", url: "https://icanig.org/pathfinder", title: "ICAN" }, { type: "file_citation", file_id: "f1" }] }] },
    ],
    usage: { input_tokens: 3000, output_tokens: 1200, output_tokens_details: { reasoning_tokens: 400 } },
  }));
  const found = await completeJsonFull({ system: "sys", web: true, maxTokens: 2000, messages: [{ role: "user", content: "past questions" }, { role: "assistant", content: "ok" }, { role: "user", parts: [{ text: "more" }, { image: { mime: "image/jpeg", data: "BBBB" } }] }] });
  assert.deepEqual(found, { data: { found: true }, sources: [{ url: "https://icanig.org/pathfinder", title: "ICAN" }] });
  assert.equal(calls[0].url, "https://api.meta.ai/v1/responses");
  const w = calls[0].body;
  assert.deepEqual([w.tools, w.reasoning, w.store], [[{ type: "web_search" }], { effort: "low" }, false]);
  assert.ok(w.max_output_tokens > 2000 && !w.response_format && !w.text);
  assert.deepEqual(w.input[0], { role: "developer", content: [{ type: "input_text", text: "sys" }] });
  assert.deepEqual(w.input.slice(1).map((m) => [m.role, m.content.map((c) => c.type).join("+")]), [["user", "input_text"], ["assistant", "output_text"], ["user", "input_text+input_image"]]);
  assert.equal(w.input[3].content[1].image_url, "data:image/jpeg;base64,BBBB");
  const web = db.get("SELECT * FROM ai_usage ORDER BY id DESC LIMIT 1");
  assert.deepEqual([web.input_tokens, web.output_tokens], [3000, 1200]);
  mockFetch(() => json({ status: "incomplete", incomplete_details: { reason: "max_output_tokens" }, output: [], usage: { input_tokens: 10, output_tokens: 2000 } }));
  await assert.rejects(() => complete({ system: "s", web: true, messages: [{ role: "user", content: "hi" }] }), /cut off/);

  // What Meta's API is not used for: lecture recordings. And learners are told when the plan lets Meta learn from uploads.
  const { transcribe, readImage } = await import("../src/engine/ai.js");
  assert.equal(config.aiAudio(), false);
  await assert.rejects(() => transcribe(Buffer.alloc(10), "audio/mpeg", "a.mp3", "u1"), /Meta Model API cannot transcribe/);
  await assert.rejects(() => readImage(Buffer.alloc(10), "image/heic", "u1"), /JPG or PNG/);
  assert.equal(config.aiTrainsOnData(), true);
  config.ai.model = "muse-spark-1.3";
  assert.equal(config.aiTrainsOnData(), false);
  config.ai.provider = "anthropic";
  config.ai.model = "test-model";
});

test("byteplus: chat completions at the regional address, thinking off except for Quick Solve", async () => {
  const { complete, completeJsonFull, transcribe, readScannedPdf } = await import("../src/engine/ai.js");
  const { webSearchEnabled } = await import("../src/config.js");
  config.ai.provider = "byteplus";
  config.ai.model = "seed-2-0-mini-260428";
  const chat = (text, extra = {}) => json({ choices: [{ message: { role: "assistant", content: text, reasoning_content: "" }, finish_reason: "stop", ...extra }], usage: { prompt_tokens: 700, completion_tokens: 500, completion_tokens_details: { reasoning_tokens: 0 } } });

  // A lesson: OpenAI-style chat at the Singapore address, thinking switched off, no forced-JSON field.
  let calls = mockFetch(() => chat("```json\n" + JSON.stringify(lesson) + "\n```"));
  const out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "C" });
  assert.equal(out.engine, "ai");
  assert.equal(calls[0].url, "https://ark.ap-southeast.bytepluses.com/api/v3/chat/completions");
  assert.equal(calls[0].init.headers.authorization, "Bearer test-key");
  const b = calls[0].body;
  assert.deepEqual([b.model, b.thinking, b.messages[0].role], ["seed-2-0-mini-260428", { type: "disabled" }, "system"]);
  assert.ok(b.max_tokens > 0 && !("max_completion_tokens" in b) && !("response_format" in b) && !("reasoning_effort" in b));
  const usage = db.get("SELECT * FROM ai_usage ORDER BY id DESC LIMIT 1");
  assert.deepEqual([usage.provider, usage.model, usage.input_tokens, usage.output_tokens, usage.ok], ["byteplus", "seed-2-0-mini-260428", 700, 500, 1]);

  // Quick Solve lets the model think (its default); a photo travels as a data URL.
  calls = mockFetch(() => chat("x = 6"));
  await complete({ system: "s", smart: true, messages: [{ role: "user", parts: [{ image: { mime: "image/jpeg", data: "AAAA" } }, { text: "Solve" }] }] });
  assert.ok(!("thinking" in calls[0].body) && !("reasoning_effort" in calls[0].body));
  assert.deepEqual(calls[0].body.messages[1].content[0], { type: "image_url", image_url: { url: "data:image/jpeg;base64,AAAA" } });

  // AI_REASONING_EFFORT turns thinking on everywhere; a European key uses the European address.
  config.ai.reasoningEffort = "xhigh";
  config.ai.baseUrl = "https://ark.eu-west.bytepluses.com/api/v3";
  await complete({ system: "s", messages: [{ role: "user", content: "hi" }] });
  assert.equal(calls[1].url, "https://ark.eu-west.bytepluses.com/api/v3/chat/completions");
  assert.ok(calls[1].body.reasoning_effort === "high" && !("thinking" in calls[1].body));
  config.ai.reasoningEffort = "";
  config.ai.baseUrl = "";

  // A hosted model that takes neither `thinking` nor a long answer: asked again without, and remembered.
  config.ai.model = "some-hosted-model";
  let n = 0;
  calls = mockFetch(() => {
    n++;
    if (n === 1) return json({ error: { code: "InvalidParameter", message: "The parameter `thinking` specified in the request is not valid for this model." } }, 400);
    if (n === 2) return json({ error: { code: "InvalidParameter", message: "max_tokens: 16000 is greater than the model's limit of 8192" } }, 400);
    return chat('{"a":1}');
  });
  assert.deepEqual((await completeJsonFull({ system: "s", maxTokens: 16000, messages: [{ role: "user", content: "json please" }] })).data, { a: 1 });
  assert.deepEqual(calls.map((c) => [!!c.body.thinking, c.body.max_tokens]), [[true, 16000], [false, 16000], [false, 8192]]);
  await complete({ system: "s", maxTokens: 16000, messages: [{ role: "user", content: "again" }] });
  assert.equal(calls.length, 4, "no wasted request the second time");
  assert.deepEqual([!!calls[3].body.thinking, calls[3].body.max_tokens], [false, 8192]);
  await complete({ system: "s", maxTokens: 2000, messages: [{ role: "user", content: "short" }] });
  assert.equal(calls[4].body.max_tokens, 2000, "shorter answers are not raised to the cap");
  config.ai.model = "seed-2-0-mini-260428";

  // Errors are readable: a model not switched on in the console, a cut-off reply.
  mockFetch(() => json({ error: { code: "ModelNotOpen", message: "Your account has not activated the model seed-2-0-mini-260428. Please activate the model service in the Ark Console.", type: "NotFound" } }, 404));
  await assert.rejects(() => complete({ system: "s", messages: [{ role: "user", content: "hi" }] }), /byteplus API error 404: Your account has not activated the model/);
  await assert.rejects(() => complete({ system: "s", messages: [{ role: "user", content: "hi" }] }), /AI paused for 5 minutes/, "a wrong key or model stops further calls");
  (await import("../src/engine/ai.js")).clearAiPause();
  mockFetch(() => chat("half", { finish_reason: "length" }));
  await assert.rejects(() => complete({ system: "s", messages: [{ role: "user", content: "hi" }] }), /cut off/);

  // Not offered with BytePlus: web search, lecture recordings, PDF pages as pictures.
  assert.equal(webSearchEnabled(), false);
  assert.equal(config.aiAudio(), false);
  assert.equal(config.aiTrainsOnData(), false);
  await assert.rejects(() => complete({ system: "s", web: true, messages: [{ role: "user", content: "hi" }] }), /Searching the web needs/);
  await assert.rejects(() => transcribe(Buffer.alloc(10), "audio/mpeg", "a.mp3", "u1"), /BytePlus cannot transcribe/);
  await assert.rejects(() => readScannedPdf(Buffer.alloc(10), 2, "u1"), /cannot read PDF pages as pictures/);
  config.ai.provider = "anthropic";
  config.ai.model = "test-model";
});

test("a reply that is not JSON gives a readable error", async () => {
  config.ai.provider = "github";
  config.ai.model = "openai/gpt-4.1";
  mockFetch(() => new Response("<html>Gateway page</html>", { status: 200, headers: { "content-type": "text/html" } }));
  await assert.rejects(() => teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "C" }).then((r) => { if (r.engine === "ai") throw new Error("should not succeed"); throw new Error(r.error || "fallback"); }), /./);
  const { complete } = await import("../src/engine/ai.js");
  await assert.rejects(() => complete({ system: "s", messages: [{ role: "user", content: "hi" }] }), /not JSON \(HTTP 200 from models\.github\.ai: <html>Gateway page/);
  config.ai.provider = "anthropic";
});

test("tutor cites the passages it used", async () => {
  mockFetch(() => json({ content: [{ type: "text", text: "Assets always equal liabilities plus equity [1]. Quick check: what happens to cash when you borrow?" }], usage: {} }));
  const topics = [{ id: "t1", title: "Unit 2", paragraphs: topic.paragraphs }];
  const r = await tutorAnswer({ question: "What does the accounting equation say?", topics, history: [], useAi: true, userId: "u1", courseTitle: "ACC 101" });
  assert.match(r.content, /\[1\]/);
  assert.deepEqual(r.citations.map((c) => c.topicId), ["t1"]);
});

const deepJson = {
  hook: "You run a market stall and need to know if you can afford next week's stock.",
  predict: { question: "If you borrow money to buy stock, what happens to what you own?", options: ["It goes down", "It goes up", "Nothing"], answer: 1, reveal: "You own more (stock) but also owe more." },
  real_world: { title: "At Mama Tolu's stall", scenario: "Mama Tolu borrows 50,000 naira to buy more tomatoes. Her stock rises by 50,000 and her loan rises by 50,000.", insight: "Both sides of the equation move together." },
  order: { prompt: "Put the steps in order", steps: ["Borrow", "Buy stock", "Sell stock", "Repay loan"] },
  apply: [{ scenario: "A shop owner pays rent in cash.", prompt: "What happens to assets?", options: ["They fall", "They rise", "They stay"], answer: 0, explanation: "Cash is an asset; paying it out reduces assets." }, { scenario: "bad", prompt: "no options", options: ["a"], answer: 3 }],
  traps: [{ myth: "Equity is the same as cash.", truth: "Equity is the owner's claim, not a pile of cash." }],
  beyond: { title: "Why 'balance'?", body: "Double-entry bookkeeping dates back to medieval Italy and is why every entry has two sides.", why: "It explains why the books always balance." },
  teach_back: { prompt: "Explain the equation to a friend who runs a stall.", checklist: ["Assets equal liabilities plus equity", "Both sides always balance"], model_answer: "Everything you own was paid for by you or by a lender." },
  share: "Here's a neat way to see it: everything a business owns is paid for either by the owner or by someone it owes.",
};

test("understanding-first lesson: two AI calls, personalised, woven into the steps", async () => {
  const calls = mockFetch((url, init) => {
    const body = JSON.parse(init.body);
    const prompt = JSON.stringify(body.messages);
    const payload = /understanding-first extras/.test(prompt) ? deepJson : lesson;
    return json({ content: [{ type: "text", text: JSON.stringify(payload) }], usage: { input_tokens: 500, output_tokens: 400 }, stop_reason: "end_turn" });
  });
  const out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "ACC 101", student: "Name: Simrah\nStudying: BSc Accounting (Level 2)\nFinds hard: Statistics" });
  assert.equal(calls.length, 2, "one call for the lesson, one for the extras");
  assert.match(JSON.stringify(calls[0].body.messages), /BSc Accounting/, "student profile is sent to the model");
  assert.match(calls[0].body.system, /UNDERSTANDS the idea, can APPLY it/);
  const types = out.bites.map((b) => b.type);
  for (const t of ["intro", "why", "predict", "learn", "check", "realworld", "order", "analogy", "match", "apply", "traps", "beyond", "teachback", "recap", "share"])
    if (t !== "match") assert.ok(types.includes(t), `missing ${t} in ${types}`);
  assert.ok(types.indexOf("why") < types.indexOf("learn") && types.indexOf("predict") < types.indexOf("learn"), "curiosity comes before the explanation");
  assert.ok(types.indexOf("apply") > types.indexOf("realworld") && types.indexOf("teachback") > types.indexOf("apply") && types.indexOf("share") === types.length - 1);
  assert.equal(out.deep.apply.length, 1, "malformed apply scenarios are dropped");
  const apply = out.bites.find((b) => b.type === "apply");
  assert.equal(out.questions[apply.question].difficulty, 3);
  assert.equal(out.questions.length, 4, "3 valid core questions + 1 scenario");
  assert.equal(out.bites.find((b) => b.type === "beyond").title, "Why 'balance'?");
});

test("if the extras call fails the core lesson still ships with offline extras", async () => {
  let n = 0;
  mockFetch(() => (++n === 1 ? json({ content: [{ type: "text", text: JSON.stringify(lesson) }], usage: {}, stop_reason: "end_turn" }) : json({ error: { message: "overloaded" } }, 529)));
  const out = await teachTopic(topic, {}, { useAi: true, userId: "u1", courseTitle: "ACC 101" });
  assert.equal(out.engine, "ai");
  assert.ok(out.aiError);
  assert.ok(out.bites.some((b) => b.type === "teachback") && out.bites.some((b) => b.type === "share"));
});

test("teach-back is judged by the AI when available", async () => {
  const { evaluateTeachBack } = await import("../src/engine/teach.js");
  mockFetch(() => json({ content: [{ type: "text", text: JSON.stringify({ score: 2, got: ["balance"], missed: ["equity"], feedback: "Good start — mention who owns the rest." }) }], usage: {}, stop_reason: "end_turn" }));
  const r = await evaluateTeachBack({ topic: { title: "Equation", source_text: "Assets = Liabilities + Equity" }, answer: "Everything balances out on both sides.", checklist: ["balance", "equity"], useAi: true, userId: "u1" });
  assert.equal(r.ai, true);
  assert.equal(r.score, 2);
  assert.match(r.feedback, /Good start/);
});

test("Simrah with AI: persona, help notes and passages go in the prompt; citations come back", async () => {
  const { assistantAnswer } = await import("../src/engine/assistant.js");
  const calls = mockFetch(() => json({ content: [{ type: "text", text: "Assets equal liabilities plus equity [1]. Now you: what happens if you borrow?" }], usage: { input_tokens: 300, output_tokens: 40 }, stop_reason: "end_turn" }));
  const topics = [{ id: "t1", title: "Unit 2", paragraphs: topic.paragraphs }];
  const r = await assistantAnswer({ question: "What does the accounting equation say?", user: { id: "u1", name: "Simrah A" }, topics, useAi: true, student: "Learner type: working professional" });
  assert.equal(r.kind, "material");
  assert.deepEqual(r.citations.map((c) => c.topicId), ["t1"]);
  assert.match(calls[0].body.system, /You are Simrah/);
  const last = calls[0].body.messages.at(-1).content;
  const sent = typeof last === "string" ? last : last.map((p) => p.text || "").join("");
  assert.match(sent, /<help>/);
  assert.match(sent, /\[1\] \(Unit 2\)/);
  assert.match(sent, /working professional/);
  assert.equal(db.get("SELECT purpose FROM ai_usage ORDER BY id DESC LIMIT 1").purpose, "assistant");
});

test("v1.8.5 Test the AI: says which configured model the key cannot use, and works through a pause", async () => {
  const { diagnoseAi, complete, aiPaused, clearAiPause } = await import("../src/engine/ai.js");
  const saved = { ...config.ai };
  Object.assign(config.ai, { provider: "meta", model: "muse-spark-1.3-contributor", fastModel: "muse-spark-1.2-contributor", solveModel: "" });
  const calls = mockFetch((url, init) => {
    if (url.endsWith("/v1/models")) return json({ object: "list", data: [{ id: "muse-spark-1.3" }, { id: "muse-spark-1.3-contributor" }] });
    const body = JSON.parse(init.body);
    if (body.model !== "muse-spark-1.3-contributor") return json({ error: { message: "model not found", type: "not_found_error" } }, 404);
    return json({ choices: [{ message: { content: "OK" }, finish_reason: "stop" }], usage: { prompt_tokens: 5, completion_tokens: 3 } });
  });
  // v2.47 a fast model the key can't use is set aside and the main model answers instead, with no pause.
  assert.equal(await complete({ system: "s", fast: true, messages: [{ role: "user", content: "hi" }] }), "OK");
  assert.equal(aiPaused(), "");
  assert.ok(calls.some((c) => /muse-spark-1\.2-contributor/.test(c.init?.body || "")), "the fast model was tried first");
  const r = await diagnoseAi();
  assert.equal(calls.find((c) => c.url.endsWith("/v1/models")).init.headers.authorization, "Bearer test-key");
  assert.deepEqual(r.available, ["muse-spark-1.3", "muse-spark-1.3-contributor"]);
  assert.deepEqual(r.tests.map((t) => [t.model, t.ok]), [["muse-spark-1.3-contributor", true], ["muse-spark-1.2-contributor", false]]);
  assert.ok(r.advice.some((a) => /AI_FAST_MODEL is "muse-spark-1.2-contributor", which this key cannot use/.test(a)));
  assert.equal(aiPaused(), "", "the main model answered, so the pause is lifted");
  assert.equal(r.key.length, 8);
  clearAiPause();
  Object.assign(config.ai, saved);
});
