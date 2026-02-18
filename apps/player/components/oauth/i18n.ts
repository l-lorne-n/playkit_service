/**
 * Translations for external auth pages (device auth, OAuth consent)
 */

export type Locale = 'en' | 'zh-CN'

export const translations: Record<Locale, Record<string, string>> = {
  'en': {
    // Common
    'loading': 'Loading...',
    'close_window': 'Close Window',

    // Authorization error
    'auth_error_title': 'Authorization Error',

    // Login Form
    'login_phone_title': 'Phone Login',
    'login_email_title': 'Email Login',
    'login_uses_playkit': 'uses PlayKit to provide AI-native game features.',
    'login_phone_label': 'Phone Number',
    'login_email_label': 'Email',
    'login_phone_placeholder': 'Enter 11-digit phone number',
    'login_email_placeholder': 'Enter your email address',
    'login_continue': 'Continue',
    'login_or': 'or',
    'login_with_google': 'Sign in with Google',
    'login_with_email': 'Sign in with Email',
    'login_with_phone': 'Sign in with Phone',
    'login_google_error': 'Google login failed, please try again',

    // Verification
    'verify_title': 'Verify Your Identity',
    'verify_code_sent_to': 'Verification code sent to',
    'verify_code_label': 'Verification Code',
    'verify_back': 'Back',
    'verify_signin_button': 'Sign In and Authorize',
    'verify_signup_button': 'Create Account and Authorize',
    'verify_resend': 'Resend Code',
    'verify_resend_countdown': 'Resend Code',

    // SSO Callback
    'sso_completing_login': 'Completing login...',

    // Errors
    'error_phone_11_digits': 'Please enter an 11-digit phone number',
    'error_phone_start_with_1': 'Phone number must start with 1',
    'error_email_invalid': 'Please enter a valid email address',
    'error_code_6_digits': 'Please enter a 6-digit verification code',
    'error_login_failed': 'Login failed, please try again later',
    'error_auth_failed': 'Authentication failed',
    'error_login_incomplete': 'Login incomplete, please try again',
    'error_additional_info': 'Additional information required, please contact support',
    'error_code_incorrect': 'Incorrect verification code, please try again',
    'error_verification_failed': 'Verification failed',
    'error_resend_failed': 'Failed to resend verification code',

    // 403 Not Developer
    '403_config_error': '403 Configuration Error',
    '403_not_developer': 'You are not a developer.',
    '403_not_developer_desc': 'Only developers who own games can authorize global developer access.',
    '403_if_developer': 'If you are a game developer:',
    '403_create_game_first': 'Please create a game in the PlayKit dashboard first, then try authorizing again.',
    '403_go_to_dashboard': 'Go to PlayKit Dashboard →',

    // Consent Form
    'consent_title': 'Authorize Application Access',
    'consent_request_access': 'is requesting access to your account',
    'consent_about_to_play': 'Are you about to play:',
    'consent_approved_title': 'Authorization Successful',
    'consent_approved_desc': 'You can close this window and return to the application',
    'consent_approved_done': 'Authorization complete. The application will automatically receive access.',
    'consent_allow': 'Allow Access',
    'consent_deny': 'Deny',
    'consent_switch_account': 'Switch Account',
    'consent_not_you': 'Not you?',

    // Scopes
    'scope_player_play_title': 'Game Play Permission',
    'scope_player_play_desc': 'Consume your recharged wallet credits.',
    'scope_developer_full_title': 'Full Developer Permission',
    'scope_developer_full_desc': 'Full developer access including backend API calls, game configuration access and management features.',

    // Global developer warning
    'global_dev_warning_title': 'Global Developer Permission Warning',
    'global_dev_warning_line1': 'You are authorizing a software to access ALL your games',
    'global_dev_warning_line2': 'Unless you are developing with PlayKit SDK, you should DENY this request.',
    'global_dev_warning_line3': 'This will grant access to ALL your games. Only approve if you are actively developing with PlayKit SDK.',

    // Game-specific developer warning
    'game_dev_warning': '⚠️ This request requires developer permissions. Please confirm you are the owner of this game.',

    // Initial balance setting (developer only)
    'initial_balance_label': 'Token Balance (USD)',
    'initial_balance_desc': 'The spending quota for this developer token. API calls consume both the organization wallet and this quota. Default: $10',
    'initial_balance_placeholder': '10',

    // Welcome page (before login)
    'welcome_wallet_intro': 'PlayKit Wallet is your AI game wallet. Sign in to enjoy free AI gaming credits.',
    'welcome_login_button': 'Sign In',
  },
  'zh-CN': {
    // Common
    'loading': '加载中...',
    'close_window': '关闭窗口',

    // Authorization error
    'auth_error_title': '授权错误',

    // Login Form
    'login_phone_title': '手机登录',
    'login_email_title': '邮箱登录',
    'login_uses_playkit': '使用PlayKit来更好地提供AI原生游戏的各项功能。',
    'login_phone_label': '手机号码',
    'login_email_label': '电子邮箱',
    'login_phone_placeholder': '请输入11位手机号码',
    'login_email_placeholder': '请输入电子邮箱地址',
    'login_continue': '继续',
    'login_or': '或',
    'login_with_google': '使用 Google 账号登录',
    'login_with_email': '使用邮箱登录',
    'login_with_phone': '使用手机登录',
    'login_google_error': 'Google登录失败，请重试',

    // Verification
    'verify_title': '验证您的身份',
    'verify_code_sent_to': '验证码已发送至',
    'verify_code_label': '验证码',
    'verify_back': '返回',
    'verify_signin_button': '登录并授权',
    'verify_signup_button': '创建账户并授权',
    'verify_resend': '重新发送验证码',
    'verify_resend_countdown': '重新发送验证码',

    // SSO Callback
    'sso_completing_login': '正在完成登录...',

    // Errors
    'error_phone_11_digits': '请输入11位手机号码',
    'error_phone_start_with_1': '手机号码必须以1开头',
    'error_email_invalid': '请输入有效的电子邮箱地址',
    'error_code_6_digits': '请输入6位验证码',
    'error_login_failed': '登录过程中遇到问题，请稍后重试',
    'error_auth_failed': '身份验证失败',
    'error_login_incomplete': '登录未完成，请重试',
    'error_additional_info': '需要额外信息，请联系客服',
    'error_code_incorrect': '验证码错误，请重试',
    'error_verification_failed': '验证失败',
    'error_resend_failed': '重新发送验证码失败',

    // 403 Not Developer
    '403_config_error': '403 配置错误',
    '403_not_developer': '你不是开发者。',
    '403_not_developer_desc': '只有拥有游戏的开发者才能授权全局开发者访问权限。',
    '403_if_developer': '如果你是游戏开发者:',
    '403_create_game_first': '请先在 PlayKit 控制台创建一个游戏，然后再尝试授权。',
    '403_go_to_dashboard': '前往 PlayKit 控制台 →',

    // Consent Form
    'consent_title': '授权应用访问',
    'consent_request_access': '请求访问你的账户',
    'consent_about_to_play': '你是否在准备玩：',
    'consent_approved_title': '授权成功',
    'consent_approved_desc': '你可以关闭此窗口，返回应用继续操作',
    'consent_approved_done': '授权已完成，应用将自动获取访问权限',
    'consent_allow': '允许访问',
    'consent_deny': '拒绝',
    'consent_switch_account': '切换账号',
    'consent_not_you': '不是本人？',

    // Scopes
    'scope_player_play_title': '游戏游玩权限',
    'scope_player_play_desc': '消费你充值的钱包积分；',
    'scope_developer_full_title': '开发者完整权限',
    'scope_developer_full_desc': '完整的开发者权限，包括后端 API 调用、游戏配置访问和管理功能。',

    // Global developer warning
    'global_dev_warning_title': '全局开发者权限警告',
    'global_dev_warning_line1': '你正在授权一个软件访问你的全部游戏',
    'global_dev_warning_line2': '除非你正在使用 PlayKit SDK 进行开发，否则你应该拒绝此请求。',
    'global_dev_warning_line3': '此操作将授予对你所有游戏的完整访问权限。只有在你确实正在使用 PlayKit SDK 进行开发时才应该同意。',

    // Game-specific developer warning
    'game_dev_warning': '⚠️ 此请求需要开发者权限。请确认你是此游戏的所有者。',

    // Initial balance setting (developer only)
    'initial_balance_label': 'Token 可用额度 (USD)',
    'initial_balance_desc': '此开发者 Token 的消费配额。调用 API 时会同时扣减组织钱包和此配额。默认: $10',
    'initial_balance_placeholder': '10',

    // Welcome page (before login)
    'welcome_wallet_intro': 'PlayKit Wallet 是你的 AI 游戏钱包，登录来享受免费的 AI 游戏额度。',
    'welcome_login_button': '登录',
  },
}

/**
 * Get browser locale, falling back to zh-CN
 */
export function getBrowserLocale(): Locale {
  if (typeof window === 'undefined') return 'zh-CN'

  const browserLang = navigator.language || (navigator as any).userLanguage || 'zh-CN'

  // Check for Chinese locales
  if (browserLang.startsWith('zh')) {
    return 'zh-CN'
  }

  // Default to English for non-Chinese
  return 'en'
}

/**
 * Get translation for a key
 */
export function t(key: string, locale?: Locale): string {
  const lang = locale || getBrowserLocale()
  return translations[lang]?.[key] || translations['zh-CN'][key] || key
}

/**
 * Hook to use translations (for React components)
 */
export function useTranslations() {
  const locale = getBrowserLocale()

  return {
    locale,
    t: (key: string) => t(key, locale),
  }
}
