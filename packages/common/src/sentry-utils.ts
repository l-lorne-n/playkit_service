import * as Sentry from "@sentry/nextjs"
import { createSentryUtils } from "./sentry-common"

const utils = createSentryUtils(Sentry)

export const logger = utils.logger
export const captureError = utils.captureError
export const captureApiError = utils.captureApiError
export const captureAuthError = utils.captureAuthError
export const capturePaymentError = utils.capturePaymentError
export const withApiSpan = utils.withApiSpan
export const withUiSpan = utils.withUiSpan
export const withHttpSpan = utils.withHttpSpan
export const setUserContext = utils.setUserContext
export const clearUserContext = utils.clearUserContext
export const addBreadcrumb = utils.addBreadcrumb
