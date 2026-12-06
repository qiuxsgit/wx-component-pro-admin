import { useEffect, useState } from 'react'

export type Theme = 'light' | 'system' | 'dark'

const STORAGE_KEY = 'wxc-theme'

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'light' || saved === 'system') return saved
  } catch {
    /* 无法读取偏好时沿用默认深色 */
  }
  return 'dark'
}

/** 首帧由 index.html 定好，应用运行期间监听系统外观并保存选择。 */
export function useTheme() {
  const [theme, setTheme] = useState(readTheme)

  useEffect(() => {
    const { dataset } = document.documentElement
    if (theme !== 'system') {
      dataset.theme = theme
      return
    }

    const system = window.matchMedia('(prefers-color-scheme: dark)')
    const sync = () => {
      dataset.theme = system.matches ? 'dark' : 'light'
    }
    sync()
    system.addEventListener('change', sync)
    return () => system.removeEventListener('change', sync)
  }, [theme])

  function changeTheme(next: Theme) {
    setTheme(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      /* 隐私模式下写不进去，本次会话内仍然生效 */
    }
  }

  return [theme, changeTheme] as const
}
