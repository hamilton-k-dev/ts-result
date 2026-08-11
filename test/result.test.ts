import assert from "node:assert/strict";
import { test } from "node:test";
import {
  all,
  andThen,
  err,
  filter,
  fromNullable,
  fromPromise,
  fromThrowable,
  isErr,
  isOk,
  map,
  mapErr,
  match,
  ok,
  orElse,
  partition,
  pipe,
  tap,
  tapErr,
  toPromise,
  tryCatch,
  unwrap,
  unwrapErr,
  unwrapOr,
  unwrapOrElse,
} from "../src/index.ts";

test("ok / err build plain, serialisable data", () => {
  assert.deepEqual(ok(42), { ok: true, value: 42 });
  assert.deepEqual(err("boom"), { ok: false, error: "boom" });
  // La promesse centrale de la représentation: ça traverse JSON.
  assert.deepEqual(JSON.parse(JSON.stringify(ok(42))), { ok: true, value: 42 });
});

test("guards narrow", () => {
  const r = ok(1) as ReturnType<typeof ok<number>> | ReturnType<typeof err<string>>;
  assert.equal(isOk(r), true);
  assert.equal(isErr(r), false);
});

test("match runs exactly one branch", () => {
  assert.equal(match(ok(2), { ok: (v) => v * 2, err: () => -1 }), 4);
  assert.equal(match(err("x"), { ok: () => "?", err: (e) => e.toUpperCase() }), "X");
});

test("map and mapErr touch only their side", () => {
  assert.deepEqual(map((n: number) => n + 1)(ok(1)), ok(2));
  assert.deepEqual(map((n: number) => n + 1)(err("e")), err("e"));
  assert.deepEqual(mapErr((e: string) => e.length)(err("abc")), err(3));
  assert.deepEqual(mapErr((e: string) => e.length)(ok(1)), ok(1));
});

test("andThen chains and short-circuits", () => {
  const half = (n: number) => (n % 2 === 0 ? ok(n / 2) : err("odd"));
  assert.deepEqual(andThen(half)(ok(8)), ok(4));
  assert.deepEqual(andThen(half)(ok(7)), err("odd"));
  assert.deepEqual(andThen(half)(err("earlier")), err("earlier"));
});

test("orElse recovers only from Err", () => {
  assert.deepEqual(orElse(() => ok(0))(err("e")), ok(0));
  assert.deepEqual(orElse(() => ok(0))(ok(9)), ok(9));
});

test("unwrapOr / unwrapOrElse", () => {
  assert.equal(unwrapOr(0)(err("e")), 0);
  assert.equal(unwrapOr(0)(ok(5)), 5);
  assert.equal(unwrapOrElse((e: string) => e.length)(err("abcd")), 4);
});

test("unwrap throws, and preserves an Error cause", () => {
  assert.equal(unwrap(ok(1)), 1);
  const boom = new TypeError("nope");
  assert.throws(() => unwrap(err(boom)), TypeError);
  assert.throws(() => unwrap(err("plain string")), /plain string/);
  assert.equal(unwrapErr(err("e")), "e");
  assert.throws(() => unwrapErr(ok(1)), /unwrapErr on an Ok/);
});

test("tap observes without changing the value", () => {
  const seen: number[] = [];
  const r = tap<number>((v) => seen.push(v))(ok(3));
  assert.deepEqual(r, ok(3));
  assert.deepEqual(seen, [3]);

  const errs: string[] = [];
  tapErr<string>((e) => errs.push(e))(err("bad"));
  assert.deepEqual(errs, ["bad"]);
});

test("filter demotes values that fail the predicate", () => {
  const positive = filter((n: number) => n > 0, (n) => `not positive: ${n}`);
  assert.deepEqual(positive(ok(3)), ok(3));
  assert.deepEqual(positive(ok(-1)), err("not positive: -1"));
  assert.deepEqual(positive(err("earlier")), err("earlier"));
});

test("all stops at the first Err; partition keeps every one", () => {
  assert.deepEqual(all([ok(1), ok(2)]), ok([1, 2]));
  assert.deepEqual(all([ok(1), err("a"), err("b")]), err("a"));
  assert.deepEqual(partition([ok(1), err("a"), ok(2), err("b")]), {
    values: [1, 2],
    errors: ["a", "b"],
  });
});

test("pipe applies left to right", () => {
  const out = pipe(
    ok(4),
    map((n: number) => n * 2),
    andThen((n: number) => (n > 5 ? ok(n) : err("too small"))),
    unwrapOr(0),
  );
  assert.equal(out, 8);

  const short = pipe(
    ok(1),
    andThen((n: number) => (n > 5 ? ok(n) : err("too small"))),
    map((n: number) => n * 100),
    unwrapOr(-1),
  );
  assert.equal(short, -1);
});

test("tryCatch and fromThrowable capture throws", () => {
  assert.deepEqual(tryCatch(() => JSON.parse('{"a":1}'), String), ok({ a: 1 }));
  assert.equal(isErr(tryCatch(() => JSON.parse("{oops"), () => "bad json")), true);

  const parse = fromThrowable(JSON.parse, () => "bad json");
  assert.deepEqual(parse('{"a":1}'), ok({ a: 1 }));
  assert.deepEqual(parse("{oops"), err("bad json"));
});

test("fromPromise handles both settlements", async () => {
  assert.deepEqual(await fromPromise(Promise.resolve(1), String), ok(1));
  assert.deepEqual(await fromPromise(Promise.reject(new Error("x")), () => "caught"), err("caught"));
});

test("fromNullable and toPromise", async () => {
  assert.deepEqual(fromNullable(5, () => "missing"), ok(5));
  assert.deepEqual(fromNullable(null, () => "missing"), err("missing"));
  assert.deepEqual(fromNullable(undefined, () => "missing"), err("missing"));
  assert.deepEqual(fromNullable(0, () => "missing"), ok(0)); // 0 n'est pas nullish

  assert.equal(await toPromise(ok(7)), 7);
  await assert.rejects(() => toPromise(err(new Error("nope"))), /nope/);
});
