import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import { Providers } from '@/app/Providers'
import { AppRoutes } from '@/app/router'
import '@/styles/index.css'

const root = document.getElementById('root')
if (!root) throw new Error('#root 不存在，index.html 被改坏了')

createRoot(root).render(
  <StrictMode>
    <Providers>
      <AppRoutes />
    </Providers>
  </StrictMode>,
)
