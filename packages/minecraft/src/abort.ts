/** Wait for the timer or an optional wake-up, rejecting on cancellation. */
export function sleepFor(ms: number, signal: AbortSignal, waiting?: { wake?: () => void }): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      if (waiting) delete waiting.wake;
      if (signal.aborted) reject(signal.reason);
      else resolve();
    }
    const timer = setTimeout(finish, ms);
    if (waiting) waiting.wake = finish;
    signal.addEventListener("abort", finish, { once: true });
  });
}
