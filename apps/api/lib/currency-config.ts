/**
 * 多货币充值配置
 * 支持人民币（CNY）和美元（USD）两种货币
 */

export type Currency = 'cny' | 'usd'

export interface PackageConfig {
  id: string
  amount: number // 金额（人民币/美元）
  credits: number // 获得的Credits数量
  price: number // Stripe价格（分/美分）
  displayName: string // 显示名称
}

export interface CurrencyConfig {
  symbol: string
  name: string
  creditRate?: number // 仅CNY使用：10 RMB = 100 Credits
  packages: PackageConfig[]
}

/**
 * 多货币配置
 * CNY: 10 RMB = 100 Credits (1:10)
 * USD: 套餐独立定价，符合美国市场习惯
 */
export const CURRENCY_CONFIGS: Record<Currency, CurrencyConfig> = {
  cny: {
    symbol: '$',
    name: '人民币',
    creditRate: 10, // 10 RMB = 100 Credits
    packages: [
      {
        id: 'credits_10',
        amount: 10,
        credits: 100,
        price: 1000, // 10元 = 1000分
        displayName: '$10'
      },
      {
        id: 'credits_30',
        amount: 30,
        credits: 300,
        price: 3000,
        displayName: '$30'
      },
      {
        id: 'credits_60',
        amount: 60,
        credits: 600,
        price: 6000,
        displayName: '$60'
      },
      {
        id: 'credits_100',
        amount: 100,
        credits: 1000,
        price: 10000,
        displayName: '$100'
      },
      {
        id: 'credits_250',
        amount: 250,
        credits: 2500,
        price: 25000,
        displayName: '$250'
      },
      {
        id: 'credits_500',
        amount: 500,
        credits: 5000,
        price: 50000,
        displayName: '$500'
      },
    ]
  },
  usd: {
    symbol: '$',
    name: '美元',
    packages: [
      {
        id: 'credits_10',
        amount: 1.99,
        credits: 100,
        price: 199, // $1.99 = 199美分
        displayName: '$1.99'
      },
      {
        id: 'credits_30',
        amount: 4.99,
        credits: 300,
        price: 499,
        displayName: '$4.99'
      },
      {
        id: 'credits_60',
        amount: 9.99,
        credits: 600,
        price: 999,
        displayName: '$9.99'
      },
      {
        id: 'credits_100',
        amount: 19.99,
        credits: 1000,
        price: 1999,
        displayName: '$19.99'
      },
      {
        id: 'credits_250',
        amount: 49.99,
        credits: 2500,
        price: 4999,
        displayName: '$49.99'
      },
      {
        id: 'credits_500',
        amount: 99.99,
        credits: 5000,
        price: 9999,
        displayName: '$99.99'
      },
    ]
  }
}

/**
 * 获取指定货币的配置
 */
export function getCurrencyConfig(currency: Currency): CurrencyConfig {
  return CURRENCY_CONFIGS[currency]
}

/**
 * 获取指定货币的套餐配置
 */
export function getPackageConfig(packageId: string, currency: Currency): PackageConfig | undefined {
  const config = getCurrencyConfig(currency)
  return config.packages.find(pkg => pkg.id === packageId)
}

/**
 * 获取所有支持的货币
 */
export function getSupportedCurrencies(): Currency[] {
  return Object.keys(CURRENCY_CONFIGS) as Currency[]
}

/**
 * 根据金额和货币计算获得的Credits数量
 */
export function calculateCreditsFromAmount(amount: number, currency: Currency): number {
  const config = getCurrencyConfig(currency)

  if (currency === 'cny' && config.creditRate) {
    // CNY按汇率计算：10 RMB = 100 Credits
    return Math.round(amount * config.creditRate)
  }

  // USD需要根据套餐匹配或按比例计算
  // 这里使用第一个套餐的比例作为基准
  const basePackage = config.packages[0]
  const rate = basePackage.credits / basePackage.amount
  return Math.round(amount * rate)
}

/**
 * 创建自定义金额的套餐配置
 */
export function createCustomPackage(amount: number, currency: Currency): PackageConfig {
  const config = getCurrencyConfig(currency)
  const credits = calculateCreditsFromAmount(amount, currency)

  // 计算Stripe价格（转换为分/美分）
  const price = Math.round(amount * 100)

  return {
    id: 'custom',
    amount,
    credits,
    price,
    displayName: `${config.symbol}${amount.toFixed(2)}`
  }
}

/**
 * 验证金额是否在允许范围内
 */
export function validateAmount(amount: number, currency: Currency): { valid: boolean; message?: string } {
  const min = currency === 'cny' ? 10 : 1
  const max = currency === 'cny' ? 10000 : 1000

  if (amount < min) {
    return {
      valid: false,
      message: `最小金额为 ${getCurrencyConfig(currency).symbol}${min}`
    }
  }

  if (amount > max) {
    return {
      valid: false,
      message: `最大金额为 ${getCurrencyConfig(currency).symbol}${max}`
    }
  }

  return { valid: true }
}
