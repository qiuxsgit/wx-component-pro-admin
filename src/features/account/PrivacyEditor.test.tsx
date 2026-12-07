import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'

import { PrivacyEditor } from './PrivacyEditor'

afterEach(() => {
  vi.unstubAllGlobals()
})

it('分别查看现网版和开发版，并在开发版保存回读为空时提示重新查询', async () => {
  const settings = (description: string) => ({
    code_exist: Number(Boolean(description)),
    privacy_list: [],
    setting_list: description ? [{ privacy_key: 'Album', privacy_text: description, privacy_label: '相册' }] : [],
    update_time: description ? 1792644719 : 0,
    owner_setting: {
      contact_email: description ? 'privacy@example.com' : '',
      contact_phone: '', contact_qq: '', contact_weixin: '',
      ext_file_media_id: '', notice_method: description ? '站内通知' : '', store_expire_timestamp: '',
    },
  })
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const data = init?.method === 'POST' ? settings('') : settings(
      new URL(String(input), 'https://admin.example').searchParams.get('privacy_ver') === '1' ? '现网用途' : '开发用途',
    )
    return Response.json({ code: 200, data })
  }))
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const user = userEvent.setup()
  render(<QueryClientProvider client={client}><MemoryRouter>
    <PrivacyEditor appid="wxmini0001" />
  </MemoryRouter></QueryClientProvider>)

  expect(await screen.findByText('现网用途')).toBeVisible()
  expect(screen.queryByRole('button', { name: '编辑开发版指引' })).toBeNull()
  await user.click(screen.getByRole('tab', { name: '开发版' }))
  expect(await screen.findByText('开发用途')).toBeVisible()
  expect(screen.queryByText('现网用途')).toBeNull()
  await user.click(screen.getByRole('button', { name: '编辑开发版指引' }))
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: '保存隐私指引' }))
  expect(await screen.findByText('微信暂未返回本次提交的开发版指引')).toBeVisible()
  expect(screen.queryByText('开发版隐私指引已保存。')).toBeNull()
  await user.click(screen.getByRole('tab', { name: '现网版' }))
  expect(await screen.findByText('现网用途')).toBeVisible()
  expect(screen.queryByText('微信暂未返回本次提交的开发版指引')).toBeNull()
})
