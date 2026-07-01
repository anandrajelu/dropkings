// Stub for `next/cache` under the integration test runner (no Next runtime).
/* eslint-disable @typescript-eslint/no-unused-vars */
export function revalidateTag(_tag: string): void {}
export function revalidatePath(_path: string): void {}
export const unstable_cache = <T>(fn: T): T => fn;
