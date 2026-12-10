// Runs before anything else (first import in server.js). Shared hosting counts every thread of every process against
// the account's process limit (cPanel "Number of Processes"). A Node instance starts with about 13 threads: libuv's
// file/DNS pool of 4, V8's helper threads, and the main thread. A small school app doesn't need that many, so the
// pool is cut to 2 here. Must be set before the first file or DNS call, which is why this file is imported first.
if (!process.env.UV_THREADPOOL_SIZE) process.env.UV_THREADPOOL_SIZE = "2";
export const threadPool = Number(process.env.UV_THREADPOOL_SIZE) || 4;
