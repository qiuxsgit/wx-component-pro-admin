/** 表单级失败用行内提示：哪个字段、什么原因（设计 §12）。 */
export function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="mt-1 text-[12px] text-bad">{message}</p>
}
