import { useQueryClient } from '@tanstack/react-query'
import { Check } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Mono } from '@/components/Mono'
import { Alert, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ApiError, errorMessage } from '@/lib/api'
import { qk, useSetupComplete } from '@/lib/queries'
import type { SetupStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

import { StepAdmin } from './StepAdmin'
import { StepCredentials } from './StepCredentials'
import { StepUnlock } from './StepUnlock'
import type { AdminValues, CredentialValues } from './schema'

const STEPS = ['解锁', '所有者账号', '服务商凭据'] as const

function StepBar({ current }: { current: number }) {
  return (
    <ol className="mb-5 flex items-center gap-2 text-[12px]">
      {STEPS.map((label, i) => {
        const done = i < current
        const active = i === current
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cn(
                'flex size-5 items-center justify-center rounded-full border text-[11px]',
                done && 'border-ok-bd bg-ok-bg text-ok',
                active && 'border-accent text-accent',
                !done && !active && 'border-border-strong text-faint',
              )}
            >
              {done ? <Check className="size-3" /> : i + 1}
            </span>
            <span className={cn(active ? 'text-fg' : 'text-faint')}>{label}</span>
            {i < STEPS.length - 1 ? <span className="w-4 border-t border-border" /> : null}
          </li>
        )
      })}
    </ol>
  )
}

/**
 * 离开向导去登录页。
 *
 * [重要] 不能用 `<Link to="/login">` 了事：setup 状态是 staleTime: Infinity 缓存的，
 * 而这一轮会话里那份缓存正是把人送进本向导的 `initialized:false`。初始化成功只改了
 * 服务端，缓存不动，`/login` 那道门（RequireAnonymous）会拿着旧值原样把人弹回
 * `/setup` —— 向导从第 1 步重新开始，看起来像"初始化没生效"。
 *
 * 所以先就地把缓存改写成已初始化再跳。用 setQueryData 而不是 invalidateQueries：
 * 后者的重取是异步的，跳过去的那一帧门读到的仍是旧值，照样弹回来。
 */
function useGoLogin() {
  const qc = useQueryClient()
  const navigate = useNavigate()
  return () => {
    qc.setQueryData<SetupStatus>(qk.setupStatus, { initialized: true })
    navigate('/login', { replace: true })
  }
}

/**
 * 完成页。
 *
 * [重要] 这一屏的正文不是客套话：初始化完成 **不等于** 服务可用。
 * component_access_token 依赖 ticket，而 ticket 只能等微信推送（最长 10 分钟）。
 * 不把这件事说清楚，使用者会以为凭据填错了（设计 §5.2）。
 */
function DoneScreen({ onGoLogin }: { onGoLogin: () => void }) {
  return (
    <div className="space-y-4">
      <Alert tone="ok">
        <AlertTitle>初始化完成</AlertTitle>
        所有者账号已就绪，服务商凭据已加密入库，回调管线已在本进程装配完毕。
      </Alert>

      <Alert tone="warn">
        <AlertTitle>但服务还不能用 —— 需要等第一条 ticket</AlertTitle>
        <p>
          <Mono>component_access_token</Mono> 依赖 <Mono>component_verify_ticket</Mono>，
          而后者只能等微信主动推送，<strong>最长约 10 分钟一次</strong>。
          在它到达之前，取令牌类接口会返回「ticket 未就绪」，这是正常的。
        </p>
        <p className="mt-1.5">
          进度在<strong>「平台 → 服务商状态」</strong>页常驻可见。若十几分钟仍未到，
          去微信开放平台后台核对授权事件接收 URL 是否指向本服务、是否公网可达。
        </p>
      </Alert>

      <Button className="w-full" onClick={onGoLogin}>
        去登录
      </Button>
    </div>
  )
}

export function SetupWizard() {
  const [step, setStep] = useState(0)
  const [admin, setAdmin] = useState<AdminValues | null>(null)
  const [done, setDone] = useState(false)
  const complete = useSetupComplete()
  const goLogin = useGoLogin()

  const submit = (cred: CredentialValues) => {
    if (!admin) {
      setStep(1)
      return
    }
    complete.mutate(
      {
        username: admin.username,
        password: admin.password,
        wechat_callback_origin: cred.wechat_callback_origin,
        component_appid: cred.component_appid,
        app_secret: cred.app_secret,
        token: cred.token,
        encoding_aes_key: cred.encoding_aes_key,
      },
      { onSuccess: () => setDone(true) },
    )
  }

  const err = complete.error
  const code = err instanceof ApiError ? err.code : 0

  // 401 = setup 会话过期（只有 15 分钟）；404 = 别的实例抢先初始化完了。
  // 两者都不是"改改表单再试一次"能解决的，所以给的是不同的出口。
  const failure = err ? (
    <Alert tone="bad">
      {code === 401 ? (
        <>
          <AlertTitle>初始化会话已过期</AlertTitle>
          解锁后的会话只有 15 分钟。
          <Button variant="link" size="sm" className="px-1" onClick={() => setStep(0)}>
            回到第 1 步重新解锁
          </Button>
          （填过的内容会保留）。
        </>
      ) : code === 404 ? (
        <>
          <AlertTitle>系统已经初始化过了</AlertTitle>
          多半是另一个实例刚刚完成了初始化 —— 数据库唯一键只允许一次。
          <Button variant="link" size="sm" className="px-1" onClick={goLogin}>
            去登录
          </Button>
        </>
      ) : (
        <>
          <AlertTitle>初始化失败</AlertTitle>
          {errorMessage(err)}
          {code >= 500 ? (
            <p className="mt-1.5">
              服务端已记录详细日志（含 <Mono>request_id</Mono>）。常见原因是
              EncodingAESKey 不合法，或 <Mono>CONFIG_ENCRYPTION_KEY</Mono> 未配置。
            </p>
          ) : null}
        </>
      )}
    </Alert>
  ) : null

  return (
    <div className="flex min-h-dvh items-center justify-center bg-bg px-4 py-10">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle>初始化 wx-component-pro</CardTitle>
          <p className="text-[13px] text-muted">
            首次启动向导。完成后 <Mono>/setup</Mono> 全部端点会返回 404。
          </p>
        </CardHeader>
        <CardContent>
          {done ? (
            <DoneScreen onGoLogin={goLogin} />
          ) : (
            <>
              <StepBar current={step} />
              {step === 0 ? <StepUnlock onUnlocked={() => setStep(1)} /> : null}
              {step === 1 ? (
                <StepAdmin
                  initial={admin}
                  onBack={() => setStep(0)}
                  onNext={(v) => {
                    setAdmin(v)
                    setStep(2)
                  }}
                />
              ) : null}
              {step === 2 ? (
                <StepCredentials
                  submitting={complete.isPending}
                  failure={failure}
                  onBack={() => setStep(1)}
                  onSubmit={submit}
                />
              ) : null}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
