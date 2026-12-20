import { typescriptMetricsProvider } from './typescript'
import type { MetricsProvider } from './types'

const PROVIDERS: readonly MetricsProvider[] = [typescriptMetricsProvider]

/** Selects a provider by language id; unsupported languages have no metrics. */
export function getMetricsProvider(language: string): MetricsProvider | undefined {
  return PROVIDERS.find((provider) => provider.id === language)
}
