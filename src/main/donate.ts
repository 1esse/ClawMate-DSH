import { app } from 'electron'
import { join } from 'node:path'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

/** 打赏白名单金额（元）—— 与 ClawMate-Server services/order.ts DONATE_AMOUNTS 保持一致 */
export const DONATE_AMOUNTS = [1, 2, 5, 10] as const
export type DonateMethod = 'alipay' | 'wechat'

export interface DonateOrderResult {
  orderNo: string
  paymentUrl: string
  qrCode: string
  amount: number
}

/** 后端地址：开发 localhost:3002 / 生产 120.27.19.183:3002（与 ClawMate 同服务器） */
function serverUrl(): string {
  return app.isPackaged ? 'http://120.27.19.183:3002' : 'http://localhost:3002'
}

/** 匿名机器码：userData 下持久化随机 ID，用于关联打赏订单（不采集任何信息） */
function getMachineCode(): string {
  try {
    const file = join(app.getPath('userData'), 'donate-machine-id')
    if (existsSync(file)) {
      const cached = readFileSync(file, 'utf-8').trim()
      if (cached) return cached
    }
    const id = `dsh-${randomBytes(16).toString('hex')}`
    mkdirSync(app.getPath('userData'), { recursive: true })
    writeFileSync(file, id, 'utf-8')
    return id
  } catch {
    // 极端情况（磁盘只读等）退回内存随机
    return `dsh-${randomBytes(16).toString('hex')}`
  }
}

export async function createDonateOrder(
  amount: number,
  paymentMethod: DonateMethod
): Promise<{ ok: true; data: DonateOrderResult } | { ok: false; error: string }> {
  if (!DONATE_AMOUNTS.includes(amount as (typeof DONATE_AMOUNTS)[number])) {
    return { ok: false, error: `金额仅支持 ${DONATE_AMOUNTS.join('/')} 元` }
  }
  try {
    const res = await fetch(`${serverUrl()}/api/v1/license/donate/create-order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ machineCode: getMachineCode(), amount, paymentMethod }),
      signal: AbortSignal.timeout(15000)
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      return { ok: false, error: body.error || `HTTP ${res.status}` }
    }
    const data = (await res.json()) as DonateOrderResult
    if (!data.orderNo) return { ok: false, error: '下单失败：响应缺少订单号' }
    return { ok: true, data }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : '网络请求失败' }
  }
}

export async function checkDonateOrder(orderNo: string): Promise<{ paid: boolean; error?: string }> {
  try {
    const res = await fetch(`${serverUrl()}/api/v1/license/check-order?orderNo=${encodeURIComponent(orderNo)}`, {
      signal: AbortSignal.timeout(10000)
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      return { paid: false, error: body.error || `HTTP ${res.status}` }
    }
    const data = (await res.json()) as { paid: boolean }
    return { paid: Boolean(data.paid) }
  } catch (e) {
    return { paid: false, error: e instanceof Error ? e.message : '网络请求失败' }
  }
}
