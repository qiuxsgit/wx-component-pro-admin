import dayjsConfig from '@rc-component/picker/generate/dayjs'
import { ConfigProvider, DatePicker, theme, type ThemeConfig } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import dayjs from 'dayjs'
import 'dayjs/locale/zh-cn'
import utc from 'dayjs/plugin/utc'
import { useEffect, useState, type ComponentProps, type ReactNode, type KeyboardEvent } from 'react'

import { DialogContent } from '@/components/ui/dialog'

dayjs.extend(utc)

// 以 UTC 模式承载北京时间的年月日和时分秒，避免浏览器按当地夏令时调整输入值。
// 定价提交时由表单追加 +08:00，MCP 到期时间仍用本地 DatePicker。
const BeijingPicker = DatePicker.generatePicker({
  ...dayjsConfig,
  getNow: () => dayjs.utc().add(8, 'hour'),
  locale: {
    ...dayjsConfig.locale,
    parse: (_, text, formats) => {
      const date = dayjs.utc(text, formats[0], true)
      return date.isValid() ? date : null
    },
  },
})

function pickerTheme(): ThemeConfig {
  // Ant Design 要用实际颜色计算选中态和悬停色。
  const root = document.documentElement
  const style = getComputedStyle(root)
  const color = (name: string) => style.getPropertyValue(name).trim()
  return {
    algorithm: root.dataset.theme === 'light' ? theme.defaultAlgorithm : theme.darkAlgorithm,
    token: {
      colorPrimary: color('--accent'), colorText: color('--text'), colorTextPlaceholder: color('--text-faint'),
      colorBgContainer: color('--bg'), colorBgElevated: color('--surface-raised'), colorBorder: color('--border-strong'),
      controlHeight: 36, fontFamily: 'var(--font-sans)',
    },
  }
}

function PickerTheme({ children }: { children: ReactNode }) {
  const [config, setConfig] = useState(pickerTheme)
  useEffect(() => {
    const observer = new MutationObserver(() => setConfig(pickerTheme()))
    observer.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [])
  // 弹层留在 Radix 的焦点范围内，避开滚动表单的裁剪。
  return <ConfigProvider locale={zhCN} theme={config}
    getPopupContainer={node => node?.closest<HTMLElement>('[role="dialog"]') ?? document.body}>
    {children}
  </ConfigProvider>
}

export function PickerDialogContent({ className, ...props }: ComponentProps<typeof DialogContent>) {
  return <PickerTheme>
    <DialogContent {...props} className={`overflow-visible ${className ?? ''}`} onEscapeKeyDown={event => {
      // Radix 在捕获阶段处理 Escape，先让选择器收起，保留未保存的表单。
      if (event.target instanceof Element && event.target.closest('[role="dialog"]')
        ?.querySelector('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')) event.preventDefault()
    }} />
  </PickerTheme>
}

function confirmField(event: KeyboardEvent) {
  if (event.key === 'Enter') event.preventDefault()
}

type Range = { start: string; end: string }

export function DateRangeField({ start, end, onChange }: Range & { onChange: (dates: Range) => void }) {
  return <PickerTheme>
    <BeijingPicker.RangePicker style={{ width: 276, height: 32 }} placeholder={['开始日期', '结束日期']}
      value={[dayjs.utc(start), dayjs.utc(end)]} allowClear={false} onKeyDown={confirmField}
      onChange={(_, [start, end]) => onChange({ start, end })} />
  </PickerTheme>
}

type FieldProps = { id: string; value: string; onChange: (value: string) => void; required?: boolean }

export function DateField({ id, value, onChange, required, precision, local }: FieldProps & {
  precision?: 'minute' | 'second'; local?: boolean
}) {
  const time = precision === 'second' ? 'HH:mm:ss' : 'HH:mm'
  const Picker = local ? DatePicker : BeijingPicker
  const date = local ? dayjs : dayjs.utc
  return <Picker id={id} style={{ width: '100%' }} required={required} allowClear={!required} onKeyDown={confirmField}
    showTime={precision ? { format: time } : false} format={precision ? 'YYYY-MM-DD ' + time : 'YYYY-MM-DD'}
    value={value ? date(value) : null} onChange={d => onChange(d?.format(precision ? 'YYYY-MM-DD[T]' + time : 'YYYY-MM-DD') ?? '')} />
}

export function TimeField({ id, value, onChange, required }: FieldProps) {
  return <BeijingPicker.TimePicker id={id} style={{ width: '100%' }} required={required} format="HH:mm" onKeyDown={confirmField}
    value={value ? dayjs.utc(value, 'HH:mm') : null} onChange={d => onChange(d?.format('HH:mm') ?? '')} />
}
