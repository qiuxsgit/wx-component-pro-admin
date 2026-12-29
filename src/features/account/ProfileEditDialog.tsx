import { useRef, useState } from 'react'

import { Mono } from '@/components/Mono'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/api'
import { validSignature } from '@/lib/mpProfile'
import { useMPCheckName, useMPSaveProfile } from '@/lib/queries'
import type { MPProfile } from '@/lib/types'

import { AvatarCrop } from './AvatarCrop'
import { CertificateUpload } from './CertificateUpload'

export function ProfileEditDialog({ field, data, appid, official, onClose }: {
  field: '名称' | '头像' | '简介'; data: MPProfile; appid: string; official: boolean; onClose: (message: string) => void
}) {
  const original = data.signature_info?.signature ?? ''
  const [text, setText] = useState(field === '简介' ? original : '')
  const [file, setFile] = useState<File>()
  const [revision, setRevision] = useState(0)
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const [extra, setExtra] = useState<File[]>([])
  const [confirm, setConfirm] = useState(false)
  const check = useMPCheckName(appid)
  const submitting = useRef(false)
  const save = useMPSaveProfile(appid, official)
  const value = text.trim()
  const personal = data.principal_type === 0
  const proof = personal ? '身份证照片' : '营业执照'
  const busy = save.isPending || check.isPending
  const nameValid = !!value && value !== data.nickname && !value.includes('小程序')
  const valid = field === '头像' ? !!canvas : field === '名称' ? nameValid && !!file :
    validSignature(value) && value !== original.trim()

  function submit() {
    if (submitting.current || busy || !valid) return
    if (field === '名称' && !confirm) {
      setConfirm(true)
      return
    }
    submitting.current = true
    const options = {
      onSettled: () => { submitting.current = false },
      onSuccess: (result: { pending: boolean; wording?: string } | null) => {
        const message = result?.pending ? '名称已提交微信审核，审核通过前仍显示原名称。' : `${field}已提交。`
        onClose(message + (result?.wording || ''))
      },
    }
    if (field === '简介') save.mutate({ signature: value }, options)
    if (field === '头像' && canvas) save.mutate({ avatar: canvas }, options)
    if (field === '名称' && file) {
      const name = new FormData()
      name.append('nick_name', value)
      name.append(personal ? 'id_card' : 'license', file)
      for (const item of extra) name.append('extra', item)
      save.mutate({ name }, options)
    }
  }

  return <Dialog open onOpenChange={() => onClose('')}>
    <DialogContent className="max-w-xl" closeDisabled={busy}>
      <DialogHeader>
        <DialogTitle>{confirm ? '确认新名称' : `编辑${field}`}</DialogTitle>
        <DialogDescription>{data.nickname || '未命名'} <Mono>{appid}</Mono></DialogDescription>
      </DialogHeader>
      <DialogBody>
        <fieldset disabled={busy} className="space-y-3 text-[13px]">
          {field === '简介' && <>
            <textarea aria-label={official ? '公众号简介' : '小程序简介'} rows={5} value={text} onChange={event => setText(event.target.value)}
              className="w-full resize-y rounded-md border border-border-strong bg-bg p-3" />
            <p className="text-muted">4–120 个字符，至少包含 4 个汉字。当前 {[...value].length} 个字符。</p>
          </>}
          {field === '头像' && <>
            <CertificateUpload name="头像" file={file} onChange={next => {
              setFile(next)
              setRevision(revision + 1)
            }} />
            {file && <AvatarCrop key={revision} file={file} onChange={setCanvas} />}
            <p className="text-muted">JPG、PNG 或 GIF，最大 2 MB。保存时仅向微信提交裁剪后的静态方图。</p>
          </>}
          {field === '名称' && (confirm ? <>
            <p>当前名称 {data.nickname || '未设置'}</p>
            <p className="break-words">新名称 <strong>{value}</strong></p>
            <p className="break-words">{proof} {file?.name}，补充材料 {extra.length} 张</p>
            <Alert tone="warn">确认后将把证明材料提交给微信。名称可能直接生效，也可能进入审核。</Alert>
          </> : <>
            <div className="flex gap-2">
              <Input aria-label="新名称" placeholder="输入新名称" value={text} onChange={event => {
                setText(event.target.value)
                check.reset()
              }} />
              {data.can_check_name && <Button variant="outline" disabled={!nameValid || busy}
                onClick={() => check.mutate(value)}>检测名称</Button>}
            </div>
            <p className="text-muted">仅通过 API 注册的小程序可修改名称。{data.can_check_name && '名称检测为可选操作。'}</p>
            {value.includes('小程序') && <p className="text-bad">名称不能包含“小程序”。</p>}
            {check.isError && <Alert tone="bad">{errorMessage(check.error)}</Alert>}
            {check.data && <Alert tone={check.data.hit_condition ? 'warn' : 'idle'}>
              {check.data.wording || (check.data.hit_condition ? '可能需要补充证明。' : '未命中检测条件，以微信最终结果为准。')}
            </Alert>}
            <p>{proof}（必填）</p>
            <CertificateUpload name={proof} file={file} onChange={setFile} />
            <p>补充材料（选填，最多 5 张）</p>
            {Array.from({ length: Math.min(extra.length + 1, 5) }, (_, index) => {
              const name = `补充材料 ${index + 1}`
              return <CertificateUpload key={name} name={name} file={extra[index]} onChange={next => {
                const files = [...extra]
                if (next) files[index] = next
                else files.splice(index, 1)
                setExtra(files)
              }} />
            })}
            <p className="text-muted">JPG、PNG 或 GIF，每张最大 2 MB。确认提交时才上传材料。</p>
          </>)}
          {save.isError && <Alert tone="bad">{errorMessage(save.error)}</Alert>}
        </fieldset>
      </DialogBody>
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={() => {
          if (!confirm) return onClose('')
          save.reset()
          setConfirm(false)
        }}>{confirm ? '返回修改' : '取消'}</Button>
        <Button disabled={busy || !valid} onClick={submit}>
          {field === '名称' ? confirm ? '确认提交' : '下一步' : `保存${field}`}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}
