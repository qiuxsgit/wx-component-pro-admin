import type { AIModel, AIPriceMeter, AIPriceRates } from '@/lib/types'

export const priceFields = [
  { key: 'input_miss_cost', label: '未命中输入价' },
  { key: 'input_hit_cost', label: '命中输入价' },
  { key: 'output_cost', label: '输出价' },
] as const

const imageCountFields = [
  { key: 'first_image_cost', label: '首张参考图价', optional: true },
  { key: 'input_image_cost', label: '后续参考图价', optional: true },
  { key: 'output_image_cost', label: '输出图片价', optional: false },
] as const

const imageTokenFields = [
  { key: 'text_input_cost', label: '文字输入 Token 价', optional: false },
  { key: 'image_input_cost', label: '图片输入 Token 价', optional: true },
  { key: 'cached_text_input_cost', label: '缓存文字输入 Token 价', optional: true },
  { key: 'cached_image_input_cost', label: '缓存图片输入 Token 价', optional: true },
  { key: 'text_output_cost', label: '文字输出 Token 价', optional: true },
  { key: 'image_output_cost', label: '图片输出 Token 价', optional: false },
] as const

export const meters = [
  { value: 'text_token', label: '文本按 Token' },
  { value: 'image_count', label: '图片按张' },
  { value: 'image_token', label: '图片按 Token' },
] as const

export const services = [
  { value: '', label: '通用' }, { value: 'default', label: '常规' },
  { value: 'fast', label: '低延迟' }, { value: 'priority', label: '优先' }, { value: 'flex', label: '低优' },
] as const

export function fieldsForMeter(meter: AIPriceMeter = 'text_token') {
  if (meter === 'image_count') return imageCountFields
  if (meter === 'image_token') return imageTokenFields
  return priceFields.map(field => ({ ...field, optional: false }))
}

export function priceTrial(rates: AIPriceRates, meter: AIPriceMeter, dimensions: { input: number; output: number }, markup: string): string | null {
  const decimal = (raw: string | undefined) => {
    if (!raw || !/^\d+(\.\d{1,8})?$/.test(raw)) return null
    const [whole, fraction = ''] = raw.split('.')
    return BigInt(whole + fraction.padEnd(8, '0'))
  }
  const input = decimal(meter === 'image_token' ? rates.text_input_cost : rates.input_miss_cost)
  const output = decimal(meter === 'image_count' ? rates.output_image_cost : meter === 'image_token' ? rates.image_output_cost : rates.output_cost)
  const multiplier = decimal(markup)
  if (output === null || multiplier === null || meter !== 'image_count' && input === null ||
      !Number.isSafeInteger(dimensions.input) || dimensions.input < 0 || !Number.isSafeInteger(dimensions.output) || dimensions.output < 0) return null
  const numerator = meter === 'image_count' ? output * BigInt(dimensions.output) * 1_000_000n
    : (input ?? 0n) * BigInt(dimensions.input) + output * BigInt(dimensions.output)
  const units = (numerator * multiplier + 50_000_000_000_000n) / 100_000_000_000_000n
  const text = units.toString().padStart(9, '0')
  return `${text.slice(0, -8)}.${text.slice(-8)}`.replace(/\.?0+$/, '')
}


export const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'] as const
export function beijingDate(value: string | number) {
  return new Date(new Date(value).getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 19)
}

export function clockTime(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0')
}

export function modelIdentifier(model: AIModel) {
  return `${model.provider_name} · ${model.model}`
}
