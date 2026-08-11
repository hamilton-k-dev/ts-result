/**
 * Type-level tests. No runtime, no test runner: `npm run typecheck` fails the
 * build if any assertion below stops holding.
 *
 * These matter more than the runtime tests — the whole point of the library is
 * what the compiler knows, not what the functions return.
 */
import {
  andThen,
  err,
  filter,
  fromNullable,
  fromPromise,
  map,
  mapErr,
  match,
  ok,
  orElse,
  pipe,
  tryCatch,
  unwrapOr,
  type Result,
} from "../src/index.ts";

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Expect<T extends true> = T;

/* ------------------------------------------------------------ constructors */

type _Ok = Expect<Equal<ReturnType<typeof ok<number>>, { readonly ok: true; readonly value: number }>>;
type _Err = Expect<Equal<ReturnType<typeof err<string>>, { readonly ok: false; readonly error: string }>>;

/* -------------------------------------------------------------- combinators */

declare const r: Result<number, "parse">;

// map leaves the error channel untouched
type _Map = Expect<Equal<ReturnType<ReturnType<typeof map<number, string>>>, Result<string, unknown>>>;

// The load-bearing one: andThen must UNION the two error types, so a chain
// accumulates every way it can fail instead of silently dropping one.
const chained = andThen((n: number) => (n > 0 ? ok(n) : err("negative" as const)))(r);
type _AndThenUnions = Expect<Equal<typeof chained, Result<number, "parse" | "negative">>>;

// orElse removes the handled error and adopts the recovery's
const recovered = orElse((_e: "parse") => ok(0))(r);
type _OrElse = Expect<Equal<typeof recovered, Result<number, never>>>;

// filter widens the error union with the rejection type
const filtered = filter((n: number) => n > 0, () => "not-positive" as const)(r);
type _Filter = Expect<Equal<typeof filtered, Result<number, "parse" | "not-positive">>>;

// mapErr rewrites only the error side
const remapped = mapErr((e: "parse") => e.length)(r);
type _MapErr = Expect<Equal<typeof remapped, Result<number, number>>>;

/* -------------------------------------------------------------------- match */

const matched = match(r, { ok: (v) => v.toFixed(2), err: (e) => e.length });
type _Match = Expect<Equal<typeof matched, string | number>>;

// @ts-expect-error — a missing branch is a compile error, which is the entire
// reason match() exists rather than an if/else.
match(r, { ok: (v) => v });

// @ts-expect-error — handlers receive the narrowed type: e is "parse", not any.
match(r, { ok: (v) => v, err: (e: number) => e });

/* ------------------------------------------------------------------ interop */

const parsed = tryCatch(() => JSON.parse("{}") as { a: number }, () => "bad" as const);
type _TryCatch = Expect<Equal<typeof parsed, Result<{ a: number }, "bad">>>;

declare const maybe: string | null | undefined;
const nonNull = fromNullable(maybe, () => "missing" as const);
type _FromNullable = Expect<Equal<typeof nonNull, Result<string, "missing">>>;

declare const promise: Promise<number>;
const awaited = fromPromise(promise, () => "rejected" as const);
type _FromPromise = Expect<Equal<typeof awaited, Promise<Result<number, "rejected">>>>;

/* --------------------------------------------------------------------- pipe */

const piped = pipe(
  ok(2 as number),
  map((n: number) => n.toString()),
  andThen((s: string) => (s.length > 0 ? ok(s) : err("empty" as const))),
  unwrapOr("fallback"),
);
type _Pipe = Expect<Equal<typeof piped, string>>;

export type { _Ok, _Err, _Map, _AndThenUnions, _OrElse, _Filter, _MapErr, _Match, _TryCatch, _FromNullable, _FromPromise, _Pipe };

/* --------------------------------------- inférence du canal d'erreur (regression) */

// Une branche qui ne peut pas échouer doit fermer le canal d'erreur, pas le
// laisser à `unknown`. C'était le défaut trouvé en écrivant ces tests.
const infallible = andThen((n: number) => ok(n * 2))(r);
type _AndThenInfallible = Expect<Equal<typeof infallible, Result<number, "parse">>>;

const fullyRecovered = orElse((_e: "parse") => ok(0))(r);
type _OrElseInfallible = Expect<Equal<typeof fullyRecovered, Result<number, never>>>;

export type { _AndThenInfallible, _OrElseInfallible };
