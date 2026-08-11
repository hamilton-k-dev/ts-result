import { err, ok, type Result } from "./result.ts";

/**
 * Bridges to code that throws.
 *
 * This is the part that decides whether anyone can adopt the library: a codebase
 * migrates one function at a time, or not at all.
 */

/** Runs a throwing function now and captures the failure. */
export const tryCatch = <T, E>(fn: () => T, onThrow: (cause: unknown) => E): Result<T, E> => {
  try {
    return ok(fn());
  } catch (cause) {
    return err(onThrow(cause));
  }
};

/** Wraps a throwing function once, giving a Result-returning version of it. */
export const fromThrowable =
  <Args extends readonly unknown[], T, E>(
    fn: (...args: Args) => T,
    onThrow: (cause: unknown) => E,
  ) =>
  (...args: Args): Result<T, E> =>
    tryCatch(() => fn(...args), onThrow);

/**
 * Awaits a promise into a Result.
 *
 * There is no parallel async combinator family on purpose: `await` already
 * turns a Promise<Result> into a Result, and the sync combinators take over
 * from there. One API, not two.
 */
export const fromPromise = async <T, E>(
  promise: Promise<T> | PromiseLike<T>,
  onReject: (cause: unknown) => E,
): Promise<Result<T, E>> => {
  try {
    return ok(await promise);
  } catch (cause) {
    return err(onReject(cause));
  }
};

/** Nullable values, for APIs that signal absence rather than throwing. */
export const fromNullable = <T, E>(
  value: T | null | undefined,
  onNullish: () => E,
): Result<NonNullable<T>, E> =>
  value == null ? err(onNullish()) : ok(value as NonNullable<T>);

/** Back to a promise, for the boundary where a framework expects throwing. */
export const toPromise = <T, E>(r: Result<T, E>): Promise<T> =>
  r.ok ? Promise.resolve(r.value) : Promise.reject(r.error);
