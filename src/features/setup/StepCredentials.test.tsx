// @vitest-environment-options {"url":"https://admin.tenant.example.com/setup"}
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'

import { StepCredentials } from './StepCredentials'

it('按 admin 前缀推导微信回调域名，修改后展示和复制都使用新地址', async () => {
  const user = userEvent.setup()
  render(<StepCredentials submitting={false} failure={null} onSubmit={vi.fn()} onBack={vi.fn()} />)
  const field = screen.getByLabelText('微信回调根地址')
  expect(field).toHaveValue('https://wx.tenant.example.com')
  expect(screen.getByText('https://wx.tenant.example.com/wx/isv/callback')).toBeInTheDocument()
  await user.clear(field)
  await user.type(field, 'https://events.example.com/wrong')
  expect(screen.queryByRole('button', { name: '复制' })).not.toBeInTheDocument()
  await user.clear(field)
  await user.type(field, 'https://events.example.com/')
  const urls = [
    'https://events.example.com/wx/isv/callback',
    'https://events.example.com/wx/isv/app/$APPID$/callback',
  ]
  const buttons = screen.getAllByRole('button', { name: '复制' })
  for (const [index, url] of urls.entries()) {
    expect(screen.getByText(url)).toBeInTheDocument()
    await user.click(buttons[index])
    expect(await navigator.clipboard.readText()).toBe(url)
  }
})
