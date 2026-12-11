/** Stand-in for vite-plugin-pwa's virtual module in tests. */
export function useRegisterSW() {
  const noop = () => undefined
  return {
    needRefresh: [false, noop] as const,
    offlineReady: [false, noop] as const,
    updateServiceWorker: async () => undefined,
  }
}
