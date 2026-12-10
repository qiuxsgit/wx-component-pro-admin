import type { AIModel } from '@/lib/types'

export const priceFields = [
  { key: 'input_miss_cost', label: '未命中输入价' },
  { key: 'input_hit_cost', label: '命中输入价' },
  { key: 'output_cost', label: '输出价' },
] as const

export const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const
export function beijingDate(value: string | number) {
  return new Date(new Date(value).getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 19)
}

export function clockTime(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
}

export function modelIdentifier(model: AIModel, models: AIModel[]) {
  const duplicate = models.some((other) => other.id !== model.id && other.name === model.name && other.model === model.model)
  return duplicate ? model.model + ' · #' + model.id : model.model
}
