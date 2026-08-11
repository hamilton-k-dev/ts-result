/**
 * Result<T, E> — a value that is either a success or a typed failure.
 *
 * The representation is a plain discriminated union, deliberately:
 *   - it survives JSON.stringify, so it crosses a server/client boundary
 *   - every helper is a standalone function, so bundlers drop what you skip
 *   - there is no class, no prototype, nothing to lose across a structured clone
 */

export type Ok<T> = { readonly ok: true; readonly value: T };
export type Err<E> = { readonly ok: false; readonly error: E };
export type Result<T, E> = Ok<T> | Err<E>;

export const ok = <T>(value: T): Ok<T> => ({ ok: true, value });
export const err = <E>(error: E): Err<E> => ({ ok: false, error });

export const isOk = <T, E>(r: Result<T, E>): r is Ok<T> => r.ok;
export const isErr = <T, E>(r: Result<T, E>): r is Err<E> => !r.ok;

/**
 * Exhaustive by construction: both handlers are required, so adding a branch is
 * never something you can forget.
 *
 * Without this, people fall back to `if (r.ok)` and the whole style collapses
 * into the imperative code it was meant to replace.
 */
export const match = <T, E, A, B = A>(
  r: Result<T, E>,
  handlers: { ok: (value: T) => A; err: (error: E) => B },
): A | B => (r.ok ? handlers.ok(r.value) : handlers.err(r.error));

/** Throws on Err. The escape hatch — name it loudly, use it rarely. */
export const unwrap = <T, E>(r: Result<T, E>): T => {
  if (r.ok) return r.value;
  throw r.error instanceof Error ? r.error : new Error(String(r.error));
};

export const unwrapErr = <T, E>(r: Result<T, E>): E => {
  if (!r.ok) return r.error;
  throw new Error("called unwrapErr on an Ok");
};
