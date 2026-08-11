import { err, ok, type Err, type Ok, type Result } from "./result.ts";

/**
 * Inférence depuis le type de retour concret, pas depuis Result<U, F>.
 *
 * Sans ça, `andThen(() => ok(1))` laisse le canal d'erreur à `unknown`: rien
 * dans `Ok<number>` ne contraint F. Ces deux alias lisent le type réellement
 * renvoyé, donc une branche qui ne peut pas échouer donne bien `never`.
 */
type OkOf<R> = R extends Ok<infer U> ? U : never;
type ErrOf<R> = R extends Err<infer F> ? F : never;

/**
 * Data-last by design: every combinator takes its arguments first and the
 * Result last, which is what makes `pipe` read top to bottom.
 */

export const map =
  <T, U>(fn: (value: T) => U) =>
  <E>(r: Result<T, E>): Result<U, E> =>
    r.ok ? ok(fn(r.value)) : r;

export const mapErr =
  <E, F>(fn: (error: E) => F) =>
  <T>(r: Result<T, E>): Result<T, F> =>
    r.ok ? r : err(fn(r.error));

/** The bind of the family: chains a step that can itself fail. */
export const andThen =
  <T, R extends Result<unknown, unknown>>(fn: (value: T) => R) =>
  <E>(r: Result<T, E>): Result<OkOf<R>, E | ErrOf<R>> =>
    (r.ok ? fn(r.value) : r) as Result<OkOf<R>, E | ErrOf<R>>;

/** Recovery: runs only on Err, and may itself fail. */
export const orElse =
  <E, R extends Result<unknown, unknown>>(fn: (error: E) => R) =>
  <T>(r: Result<T, E>): Result<T | OkOf<R>, ErrOf<R>> =>
    (r.ok ? r : fn(r.error)) as Result<T | OkOf<R>, ErrOf<R>>;

export const unwrapOr =
  <T>(fallback: T) =>
  <E>(r: Result<T, E>): T =>
    r.ok ? r.value : fallback;

export const unwrapOrElse =
  <T, E>(fn: (error: E) => T) =>
  (r: Result<T, E>): T =>
    r.ok ? r.value : fn(r.error);

/** Side effect on success, value untouched. For logging and metrics. */
export const tap =
  <T>(fn: (value: T) => void) =>
  <E>(r: Result<T, E>): Result<T, E> => {
    if (r.ok) fn(r.value);
    return r;
  };

export const tapErr =
  <E>(fn: (error: E) => void) =>
  <T>(r: Result<T, E>): Result<T, E> => {
    if (!r.ok) fn(r.error);
    return r;
  };

/** Demotes a value that fails a predicate into a typed Err. */
export const filter =
  <T, F>(predicate: (value: T) => boolean, onFalse: (value: T) => F) =>
  <E>(r: Result<T, E>): Result<T, E | F> =>
    r.ok && !predicate(r.value) ? err(onFalse(r.value)) : r;

/** First Err wins; otherwise every value, in order. */
export const all = <T, E>(results: readonly Result<T, E>[]): Result<T[], E> => {
  const values: T[] = [];
  for (const r of results) {
    if (!r.ok) return r;
    values.push(r.value);
  }
  return ok(values);
};

/** Every failure, not just the first — for form validation. */
export const partition = <T, E>(
  results: readonly Result<T, E>[],
): { values: T[]; errors: E[] } => {
  const values: T[] = [];
  const errors: E[] = [];
  for (const r of results) {
    if (r.ok) values.push(r.value);
    else errors.push(r.error);
  }
  return { values, errors };
};
