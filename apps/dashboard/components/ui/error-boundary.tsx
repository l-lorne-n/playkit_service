"use client"

import React from "react"
import { AlertTriangle, RefreshCw } from "lucide-react"
import { Button } from "@playkit/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"

interface ErrorBoundaryState {
  hasError: boolean
  error?: Error
  errorInfo?: React.ErrorInfo
}

interface ErrorBoundaryProps {
  children: React.ReactNode
  fallback?: React.ComponentType<{ error?: Error; retry: () => void }>
  onError?: (error: Error, errorInfo: React.ErrorInfo) => void
  name?: string
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    this.setState({ errorInfo })
    
    // Log error with component name for debugging
    console.error(`Error in ${this.props.name || 'Component'}:`, error)
    console.error('Error info:', errorInfo)
    
    // Call custom error handler if provided
    this.props.onError?.(error, errorInfo)
  }

  retry = () => {
    this.setState({ hasError: false, error: undefined, errorInfo: undefined })
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        const Fallback = this.props.fallback
        return <Fallback error={this.state.error} retry={this.retry} />
      }

      return (
        <Card className="max-w-lg mx-auto mt-8">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-red-600">
              <AlertTriangle className="w-5 h-5" />
              <span>组件错误</span>
            </CardTitle>
            <CardDescription>
              {this.props.name && `在 ${this.props.name} 组件中发生了错误`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-3 bg-red-50 border border-red-200 rounded-md">
              <p className="text-sm text-red-800 font-medium">错误信息:</p>
              <p className="text-sm text-red-700 mt-1">
                {this.state.error?.message || "未知错误"}
              </p>
            </div>
            
            {process.env.NODE_ENV === "development" && this.state.errorInfo && (
              <details className="p-3 bg-gray-50 border border-gray-200 rounded-md">
                <summary className="text-sm font-medium cursor-pointer">
                  技术详情 (仅开发环境显示)
                </summary>
                <pre className="text-xs mt-2 overflow-auto">
                  {this.state.error?.stack}
                </pre>
                <pre className="text-xs mt-2 overflow-auto">
                  {this.state.errorInfo.componentStack}
                </pre>
              </details>
            )}
            
            <Button onClick={this.retry} className="w-full">
              <RefreshCw className="w-4 h-4 mr-2" />
              重试
            </Button>
          </CardContent>
        </Card>
      )
    }

    return this.props.children
  }
}

export { ErrorBoundary }

// Higher-order component for easier usage
export function withErrorBoundary<P extends object>(
  Component: React.ComponentType<P>,
  name?: string
) {
  const WrappedComponent = (props: P) => (
    <ErrorBoundary name={name || Component.displayName || Component.name}>
      <Component {...props} />
    </ErrorBoundary>
  )
  
  WrappedComponent.displayName = `withErrorBoundary(${Component.displayName || Component.name})`
  
  return WrappedComponent
}