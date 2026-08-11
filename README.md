# 🦀 ts-result

Rust-style `Result<T, E>` for TypeScript. Plain data, tree-shakable, and an exhaustive `match` the compiler checks for you.

```bash
npm install @hamilton/ts-result
```

```ts
import { pipe, map, andThen, match, tryCatch } from "@hamilton/ts-result";

const config = pipe(
  tryCatch(() => JSON.parse(raw), () => "invalid json" as const),
  andThen(validate),          // Result<Config, "invalid json" | ValidationError>
  map((c) => c.endpoint),
);

match(config, {
  ok: (endpoint) => connect(endpoint),
  err: (e) => report(e),      // e is "invalid json" | ValidationError, narrowed
});
```

---

## 🎯 Why this exists

This signature lies:

```ts
function parseConfig(raw: string): Config
```

It can throw, and nothing in the type says so. TypeScript checks everything else and is blind here — there is no equivalent of Java's checked exceptions. This one does not lie:

```ts
function parseConfig(raw: string): Result<Config, ParseError>
```

**The category is crowded, and that is worth saying up front.** [`neverthrow`](https://github.com/supermacro/neverthrow) is excellent and more popular; [`effect`](https://effect.website) is a whole platform. This library exists for two properties it can prove:

| | |
| --- | --- |
| **Plain data** | A `Result` is `{ ok: true, value }`. It survives `JSON.stringify`, so it crosses a Server Action or a `postMessage` unchanged. Class-based libraries lose their methods at that boundary. |
| **You pay for what you import** | Every helper is a standalone function, so a bundler drops the rest. Measured below. |

### When to reach for something else

| Use | Instead of this |
| --- | --- |
| Fluent chaining matters more than serialisation | `neverthrow` |
| You want dependency injection, fibers, retries, resource safety | `effect` |
| You need `Option`, `Maybe`, and a full FP toolkit | `true-myth`, `fp-ts` |

---

## 📏 Size — measured, not claimed

`npm run size` builds the package and bundles realistic import subsets with esbuild, minified:

| What you import | Minified | Gzipped | Brotli |
| --- | --: | --: | --: |
| `ok, err, match` | 124 B | **123 B** | 99 B |
| `+ map, andThen, pipe, unwrapOr` | 272 B | **189 B** | 159 B |
| `+ tryCatch, fromPromise` | 401 B | **237 B** | 203 B |
| the entire surface | 1 480 B | **689 B** | 662 B |

The script exits non-zero above a 1 024 B budget for the full surface, so the number cannot silently drift.

---

## 📖 API

### Constructing

| | |
| --- | --- |
| `ok(value)` | `Ok<T>` — `{ ok: true, value }` |
| `err(error)` | `Err<E>` — `{ ok: false, error }` |
| `isOk(r)` / `isErr(r)` | type guards |

### Consuming

`match` takes both branches, so a new case is never something you forget:

```ts
const label = match(result, {
  ok: (user) => `Hello ${user.name}`,
  err: (e) => `Failed: ${e.message}`,
});
```

| | |
| --- | --- |
| `match(r, { ok, err })` | exhaustive by construction, returns `A \| B` |
| `unwrapOr(fallback)` | value or fallback |
| `unwrapOrElse(fn)` | value, or computed from the error |
| `unwrap(r)` / `unwrapErr(r)` | throws — the loud escape hatch |

### Transforming

All combinators are **data-last**, which is what lets `pipe` read top to bottom.

| | |
| --- | --- |
| `map(fn)` | transform the value, leave the error channel alone |
| `mapErr(fn)` | transform the error |
| `andThen(fn)` | chain a step that can itself fail — **unions the error types** |
| `orElse(fn)` | recover from an error, possibly failing differently |
| `filter(predicate, onFalse)` | demote a value that fails a check into a typed error |
| `tap(fn)` / `tapErr(fn)` | observe without changing anything |
| `all(results)` | first error wins, otherwise every value |
| `partition(results)` | every value **and** every error — for form validation |

### Interop — the part that decides adoption

A codebase migrates one function at a time, or not at all:

```ts
const parse = fromThrowable(JSON.parse, () => "bad json" as const);
const user = await fromPromise(fetch(url).then((r) => r.json()), toHttpError);
const id = fromNullable(params.get("id"), () => "missing id" as const);
```

| | |
| --- | --- |
| `tryCatch(fn, onThrow)` | run a throwing function now |
| `fromThrowable(fn, onThrow)` | wrap it once, get a Result-returning version |
| `fromPromise(promise, onReject)` | `Promise<Result<T, E>>` |
| `fromNullable(value, onNullish)` | `null`/`undefined` becomes a typed error |
| `toPromise(r)` | back to throwing, at a framework boundary |

There is **no parallel async combinator family** on purpose. `await` already turns a `Promise<Result>` into a `Result`, and the sync combinators take over:

```ts
const response = await fromPromise(fetch(url), toHttpError);
const name = pipe(response, andThen(parseBody), map((b) => b.name), unwrapOr("anonymous"));
```

---

## 🔎 The types are the product

`npm run typecheck` fails the build if any type-level assertion in [`test/types.test-d.ts`](test/types.test-d.ts) stops holding. They matter more than the runtime tests — what the compiler knows *is* the library.

```ts
// andThen unions the error channels, so a chain accumulates every failure mode
const chained = andThen((n: number) => (n > 0 ? ok(n) : err("negative")))(r);
//    ^? Result<number, "parse" | "negative">

// a branch that cannot fail closes the channel rather than widening it to unknown
const infallible = andThen((n: number) => ok(n * 2))(r);
//    ^? Result<number, "parse">

// @ts-expect-error — a missing branch is a compile error
match(r, { ok: (v) => v });
```

That second assertion is a regression test: the first implementation inferred `Result<number, unknown>` there, because nothing in `Ok<number>` constrains the error type. `andThen` and `orElse` now infer from the concrete return type instead.

---

## 🏃 Running it

```bash
npm install
npm test          # 15 runtime tests, node:test, no test framework
npm run typecheck # type-level assertions
npm run size      # the size table above, fails over budget
npm run build     # dist/ — ESM, CJS, .d.ts
```

Tests run on `node --experimental-strip-types`, so there is no test runner, no transpiler and no config to install.

---

## ⚠️ Known limitations

- **No `Option<T>`.** TypeScript already narrows `T | undefined` correctly; a second wrapper would add surface without adding safety.
- **Data-last only.** `map(fn)(result)`, not `map(result, fn)`. A dual API doubles the overloads for the pipe-style ergonomics chosen here.
- **`pipe` stops at eight steps.** Past that, a named intermediate value reads better than a ninth overload.
- **No async combinators.** By design — see Interop above. Chains that interleave async steps need an `await` between them.

---

## 📄 License

MIT
