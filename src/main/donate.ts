import { app } from 'electron'

/** 打赏白名单金额（元）—— 与 ClawMate-Server services/order.ts DONATE_AMOUNTS 保持一致 */
export const DONATE_AMOUNTS = [1, 2, 5, 10] as const
export type DonateMethod = 'alipay' | 'wechat'

export interface DonateOrderResult {
  orderNo: string
  paymentUrl: string
  qrCode: string
  amount: number
}

/** 后端地址：开发 localhost:3000 / 生产 https://api.clawmate.site（nginx 443 反代，与 ClawMate-Server .env 一致）
 *  可用环境变量 DSH_DONATE_URL 覆盖（调试用） */
function serverUrl(): string {
  if (process.env.DSH_DONATE_URL) return process.env.DSH_DONATE_URL
  return app.isPackaged ? 'https://api.clawmate.site' : 'http://localhost:3000'
}

export async function createDonateOrder(
  amount: number,
  paymentMethod: DonateMethod
): Promise<{ ok: true; data: DonateOrderResult } | { ok: false; error: string }> {
  if (!DONATE_AMOUNTS.includes(amount as (typeof DONATE_AMOUNTS)[number])) {
    return { ok: false, error: `金额仅支持 ${DONATE_AMOUNTS.join('/')} 元` }
  }
  const url = `${serverUrl()}/api/v1/license/donate/create-order`
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // 打赏不涉及授权，无需机器码/设备标识：不采集、不上传任何设备信息
      body: JSON.stringify({ amount, paymentMethod }),
      signal: AbortSignal.timeout(15000)
    })
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string }
      const err = body.error || `HTTP ${res.status}`
      console.error(`[donate] create-order failed: ${url} → ${res.status} ${err}`)
      return { ok: false, error: err }
    }
    const data = (await res.json()) as DonateOrderResult
    if (!data.orderNo) {
      console.error(`[donate] create-order missing orderNo: ${url} →`, JSON.stringify(data).slice(0, 200))
      return { ok: false, error: '下单失败：响应缺少订单号' }
    }
    return { ok: true, data }
  } catch (e) {
    const msg = e instanceof Error ? e.message : '网络请求失败'
    console.error(`[donate] create-order fetch error: ${url} →`, msg, e instanceof Error ? (e as Error & { cause?: Error }).cause?.message ?? '' : '')
    return { ok: false, error: msg }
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
