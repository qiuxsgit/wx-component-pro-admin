import type * as React from 'react'

import { cn } from '@/lib/utils'

/**
 * 二维码的白色衬底。
 *
 * [重要] 二维码必须套一块白色卡片再显示（设计 §7 的深色补偿）：深色底上直接贴
 * 二维码会让扫码识别率明显下降。padding 3px、圆角 4px 是设计给的值。
 * 这里的白色是**功能性**的，不是主题色，所以刻意写死而不走令牌 ——
 * 明色主题下它也必须是白的。
 *
 * 两处用它：体验版二维码（微信返回的图片）、移动端授权链接二维码（本地生成的 SVG）。
 */
export function QRFrame({ className, ...props }: React.ComponentProps<'div'>) {
  return <div className={cn('rounded-[4px] bg-white p-[3px]', className)} {...props} />
}
