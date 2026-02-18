import { type NextRequest } from "next/server"

export function getSDKInfo(request: NextRequest) {
  return {
    sdkType: request.headers.get("x-sdk-type") || "None",
    sdkVersion: request.headers.get("x-sdk-version") || "None",
  }
}
