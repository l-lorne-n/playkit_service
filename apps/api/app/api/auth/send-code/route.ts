import { type NextRequest, NextResponse } from "next/server";
import { createNativeVerificationSession, canSendVerificationCode, getRateLimitInfo } from "@/lib/auth/verification-session";
import { ipAddress, geolocation } from '@vercel/functions';
import { createApiError } from "@playkit/common/errors";
import { handleCorsOptions, createCorsResponse } from "@/lib/cors";
import { generateVerificationCode, hashVerificationCode, VERIFICATION_CODE_CONFIG } from "@/lib/auth/verification-code";
import { sendVerificationCodeSMS } from "@/lib/sms/send-verification-code";
import { sendVerificationCodeEmail } from "@/lib/email/send-verification-code";
import { captureAuthError } from "@playkit/common/sentry";

interface SendCodeRequest {
  identifier: string;
  type: 'phone' | 'email';
}

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function POST(request: NextRequest) {
  try {
    console.log(`[AUTH] Received request to send verification code`);
    const { identifier, type }: SendCodeRequest = await request.json();

    const region = geolocation(request);

    // --- 参数验证 ---
    if (!identifier || !type) {
      return createCorsResponse(
        createApiError("MISSING_PARAMETERS", "Identifier and type are required", 400),
        { status: 400 }
      );
    }

    if (type !== 'phone' && type !== 'email') {
      return createCorsResponse(
        createApiError("VALIDATION_ERROR", "Type must be 'phone' or 'email'", 400),
        { status: 400 }
      );
    }

    // --- 发送频率限制 ---
    if (!(await canSendVerificationCode(identifier))) {
      return createCorsResponse(
        createApiError("PROVIDER_RATE_LIMIT", "Verification code sent too frequently. Please wait 1 minute.", 429),
        { status: 429 }
      );
    }

    const rateLimitInfo = await getRateLimitInfo(identifier);
    if (rateLimitInfo.recentSessions >= 10) { // 每小时最多10次
      return createCorsResponse(
        createApiError("PROVIDER_RATE_LIMIT", "Too many verification attempts. Please try again later.", 429),
        { status: 429 }
      );
    }

    // --- 格式化标识符 ---
    let formattedIdentifier = identifier.trim();
    if (type === 'phone') {
      // 移除所有非数字字符
      formattedIdentifier = identifier.replace(/\D/g, '');
      if (formattedIdentifier.length < 10) {
        return createCorsResponse(
          createApiError("VALIDATION_ERROR", "Invalid phone number format", 400),
          { status: 400 }
        );
      }
      // 如果不是以+开头,默认添加+86(中国)
      if (!formattedIdentifier.startsWith('+')) {
        formattedIdentifier = `+86${formattedIdentifier}`;
      }
    } else if (type === 'email') {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formattedIdentifier)) {
        return createCorsResponse(
          createApiError("VALIDATION_ERROR", "Invalid email format", 400),
          { status: 400 }
        );
      }
    }

    console.log(`[AUTH] Initiating ${type} verification for: ${formattedIdentifier}`);

    // --- 生成验证码 ---
    const code = generateVerificationCode();
    console.log(`[AUTH] Generated ${VERIFICATION_CODE_CONFIG.CODE_LENGTH}-digit verification code`);

    // --- Hash 验证码 ---
    const codeHash = await hashVerificationCode(code);
    console.log(`[AUTH] Hashed verification code for secure storage`);

    // --- 创建验证会话 ---
    const session = await createNativeVerificationSession(
      formattedIdentifier,
      type,
      codeHash,
      ipAddress(request),
      request.headers.get('user-agent') ?? "Unknown"
    );

    console.log(`[AUTH] Session created - ID: ${session.id}`);

    // --- 发送验证码 ---
    let sendResult;
    if (type === 'phone') {
      console.log(`[AUTH] Sending SMS verification code to: ${formattedIdentifier}`);
      sendResult = await sendVerificationCodeSMS({
        phoneNumber: formattedIdentifier,
        code
      });
    } else {
      console.log(`[AUTH] Sending email verification code to: ${formattedIdentifier}`);
      sendResult = await sendVerificationCodeEmail({
        to: formattedIdentifier,
        code,
        expiryMinutes: VERIFICATION_CODE_CONFIG.EXPIRY_MINUTES
      });
    }

    // --- 检查发送结果 ---
    if (!sendResult.success) {
      console.error(`[AUTH] Failed to send verification code: ${sendResult.message}`);
      return createCorsResponse(
        createApiError("PROVIDER_ERROR", `Failed to send verification code: ${sendResult.message}`, 500),
        { status: 500 }
      );
    }

    console.log(`[AUTH] Verification code sent successfully via ${type}`);

    return createCorsResponse({
      success: true,
      sessionId: session.id,
      expiresIn: VERIFICATION_CODE_CONFIG.EXPIRY_MINUTES * 60, // seconds
    });

  } catch (error: any) {
    console.error('[AUTH] Send code error:', error);
    await captureAuthError(error, "send_verification_code")
    return createCorsResponse(
      createApiError("PROVIDER_ERROR", "An error occurred during the verification process.", 500),
      { status: 500 }
    );
  }
}
