import type { AIUsageTokens as Tokens } from '@/lib/types'

import { countLabel } from './aiUsage'

export function AIUsageTokens({ input_tokens, output_tokens, cache_hit_tokens, output_images }: Tokens) {
  const hasTokens = input_tokens !== null || output_tokens !== null || cache_hit_tokens !== null
  return (
    <div className="whitespace-nowrap tabular-nums">
      {(hasTokens || output_images === null) && <>
        <div>输入 {countLabel(input_tokens)} · 输出 {countLabel(output_tokens)}</div>
        <div className="text-xs text-muted">缓存命中 {countLabel(cache_hit_tokens)}</div>
      </>}
      {output_images !== null && <div className={hasTokens ? 'text-xs text-muted' : undefined}>生成图 {countLabel(output_images)} 张</div>}
    </div>
  )
}
