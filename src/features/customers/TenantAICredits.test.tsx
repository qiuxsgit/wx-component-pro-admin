import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'

import { Providers } from '@/app/Providers'
import { TenantAICredits } from './TenantAICredits'

afterEach(() => vi.unstubAllGlobals())

async function openReview(meter: string) {
  const user = userEvent.setup()
  const save = vi.fn()
  const image = meter !== 'text_token'
  const operation = image ? 'generate_cover' : 'write'
  const stage = {
    operation, quote: { version_id: '17', meter }, needs_review: true,
    image_spec: image ? { width: 1024, height: 1024 } : undefined,
    usage: image ? null : { input_hit: 1, input_miss: 2, output: 3 },
  }
  const entry = {
    id: '9007199254740993', kind: 'run', state: 'pending', operation, created_at: 1800000000,
    held: '45', model_name: '指定模型', stages: [stage],
  }
  vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input).endsWith('/ai-credits/' + entry.id + '/reconcile') && init?.method === 'POST') {
      save(JSON.parse(String(init.body)))
      return Response.json({ code: 200, data: null })
    }
    return Response.json({ code: 200, data: {
      balance: { available: '9', frozen: '45', charged: '0' }, items: [entry], total: 1,
    } })
  })
  render(<Providers><TenantAICredits tenantId="27" /></Providers>)
  await user.click(await screen.findByRole('button', { name: '核对用量' }))
  const dialog = within(screen.getByRole('dialog'))
  await user.type(dialog.getByLabelText('核对凭证'), '账单 27')
  return { user, dialog, save }
}

it('缺少回执的按张生图仅结算一张', async () => {
  const { user, dialog, save } = await openReview('image_count')
  expect(dialog.getByText('输出图片 1 张')).toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: '确认结算' }))
  expect(save).toHaveBeenCalledWith({ reason: '账单 27', usage: [{ index: 0, image_usage: { output_images: 1 }, service_tier: '' }] })
})

it('按 Token 生图缺少回执时可录入用量，必须有图片输出', async () => {
  const { user, dialog, save } = await openReview('image_token')
  const confirm = dialog.getByRole('button', { name: '确认结算' })
  await user.click(confirm)
  expect(save).not.toHaveBeenCalled()
  await user.type(dialog.getByLabelText('文字输入 Token'), '32')
  await user.type(dialog.getByLabelText('图片输出 Token'), '86')
  await user.click(confirm)
  expect(save).toHaveBeenCalledWith({ reason: '账单 27', usage: [{ index: 0, service_tier: '', image_usage: {
    output_images: 1, text_input: 32, image_input: 0, cached_text_input: 0, cached_image_input: 0, text_output: 0, image_output: 86,
  } }] })
})

it('确认上游未收费后可释放冻结点数，无需提交用量', async () => {
  const { user, dialog, save } = await openReview('image_token')
  await user.click(dialog.getByLabelText('已确认上游未收费，释放冻结点数'))
  expect(dialog.queryByLabelText('图片输出 Token')).not.toBeInTheDocument()
  const release = dialog.getByRole('button', { name: '确认释放' })
  await user.clear(dialog.getByLabelText('核对凭证'))
  expect(release).toBeDisabled()
  await user.type(dialog.getByLabelText('核对凭证'), '已退款')
  await user.click(release)
  expect(save).toHaveBeenCalledWith({ reason: '已退款', release: true })
})

it('文本用量沿用原核对方式', async () => {
  const { user, dialog, save } = await openReview('text_token')
  expect(dialog.queryByRole('checkbox')).not.toBeInTheDocument()
  await user.click(dialog.getByRole('button', { name: '确认结算' }))
  expect(save).toHaveBeenCalledWith({ reason: '账单 27', usage: [{ index: 0, service_tier: '', usage: { input_hit: 1, input_miss: 2, output: 3 } }] })
})
