export { ok, err, isOk, isErr, match, unwrap, unwrapErr } from "./result.ts";
export type { Ok, Err, Result } from "./result.ts";

export {
  map,
  mapErr,
  andThen,
  orElse,
  unwrapOr,
  unwrapOrElse,
  tap,
  tapErr,
  filter,
  all,
  partition,
} from "./combinators.ts";

export { pipe } from "./pipe.ts";

export { tryCatch, fromThrowable, fromPromise, fromNullable, toPromise } from "./interop.ts";
