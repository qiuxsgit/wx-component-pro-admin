import '@testing-library/jest-dom/vitest'
import { beforeEach, vi } from 'vitest'

// jsdom 没有 ResizeObserver，日期范围组件用它测量输入框。
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} })
})
