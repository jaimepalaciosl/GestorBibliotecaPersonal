import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Explicit cleanup after each test (no Vitest globals are enabled, so
// React Testing Library does not register its own automatic cleanup).
afterEach(() => {
  cleanup()
})