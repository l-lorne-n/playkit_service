"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui/select"
import { Button } from "@playkit/ui/button"
import { Badge } from "@playkit/ui/badge"
import { CopyButton } from "@/components/copy-button"
import { 
  Code2,
  Download,
  Key,
  Play,
  ChevronRight,
  FileText,
  Terminal,
  Globe,
  Gamepad2,
  Zap,
  Wrench
} from "lucide-react"
import { cn } from "@/lib/utils"

interface TechStack {
  id: string
  name: string
  icon: React.ReactNode
  language: string
  description: string
  installCommand: string
  setupCode: string
  exampleCode: string
  docsUrl: string
}

const techStacks: TechStack[] = [
  {
    id: "unity",
    name: "Unity",
    icon: <Gamepad2 className="h-4 w-4" />,
    language: "C#",
    description: "Unity 游戏引擎集成",
    installCommand: "# 在 Unity Package Manager 中安装\n# 或下载 UnityWebRequest 示例包",
    setupCode: `using UnityEngine;
using UnityEngine.Networking;
using System.Collections;

public class AIClient : MonoBehaviour 
{
    private const string PROXY_URL = "YOUR_PROXY_URL_HERE";
    private const string DEVELOPER_TOKEN = "YOUR_DEVELOPER_TOKEN_HERE";
}`,
    exampleCode: `IEnumerator SendChatRequest(string userMessage)
{
    var requestData = new {
        model = "YOUR_MODEL_NAME",
        messages = new[] {
            new { role = "user", content = userMessage }
        }
    };
    
    string jsonData = JsonUtility.ToJson(requestData);
    
    using (UnityWebRequest request = new UnityWebRequest(PROXY_URL + "/chat/completions", "POST"))
    {
        request.SetRequestHeader("Content-Type", "application/json");
        request.SetRequestHeader("Authorization", "Bearer " + DEVELOPER_TOKEN);
        request.uploadHandler = new UploadHandlerRaw(System.Text.Encoding.UTF8.GetBytes(jsonData));
        request.downloadHandler = new DownloadHandlerBuffer();
        
        yield return request.SendWebRequest();
        
        if (request.result == UnityWebRequest.Result.Success)
        {
            Debug.Log("AI Response: " + request.downloadHandler.text);
        }
    }
}`,
    docsUrl: "https://docs.unity3d.com/Manual/UnityWebRequest.html"
  },
  {
    id: "godot",
    name: "Godot",
    icon: <Zap className="h-4 w-4" />,
    language: "GDScript",
    description: "Godot 游戏引擎集成",
    installCommand: "# Godot 内置 HTTPRequest 节点\n# 无需额外安装",
    setupCode: `extends Node

const PROXY_URL = "YOUR_PROXY_URL_HERE"
const DEVELOPER_TOKEN = "YOUR_DEVELOPER_TOKEN_HERE"

@onready var http_request = HTTPRequest.new()

func _ready():
    add_child(http_request)
    http_request.request_completed.connect(_on_request_completed)`,
    exampleCode: `func send_chat_request(user_message: String):
    var headers = [
        "Content-Type: application/json",
        "Authorization: Bearer " + DEVELOPER_TOKEN
    ]
    
    var request_data = {
        "model": "YOUR_MODEL_NAME",
        "messages": [
            {"role": "user", "content": user_message}
        ]
    }
    
    var json_string = JSON.stringify(request_data)
    http_request.request(PROXY_URL + "/chat/completions", headers, HTTPClient.METHOD_POST, json_string)

func _on_request_completed(result: int, response_code: int, headers: PackedStringArray, body: PackedByteArray):
    if response_code == 200:
        var json = JSON.new()
        var parse_result = json.parse(body.get_string_from_utf8())
        if parse_result == OK:
            print("AI Response: ", json.data)`,
    docsUrl: "https://docs.godotengine.org/en/stable/classes/class_httprequest.html"
  },
  {
    id: "unreal",
    name: "Unreal Engine",
    icon: <Wrench className="h-4 w-4" />,
    language: "C++ / Blueprint",
    description: "即将推出 - Unreal Engine 集成",
    installCommand: "# 即将推出\n# 敬请期待 UE5 插件",
    setupCode: `// 即将推出
// Unreal Engine 5 插件开发中

#include "Http.h"
#include "HttpModule.h"

// 配置将在插件中提供`,
    exampleCode: `// 示例代码将在 UE5 插件发布时提供
// 支持 Blueprint 和 C++ 两种方式

// Blueprint 节点:
// - Send AI Chat Request
// - Get AI Response
// - Parse AI Message

// 敬请期待...`,
    docsUrl: "#"
  },
  {
    id: "javascript",
    name: "JavaScript",
    icon: <Globe className="h-4 w-4" />,
    language: "JavaScript/TypeScript",
    description: "Web 游戏和 H5 小游戏",
    installCommand: "npm install openai",
    setupCode: `import OpenAI from 'openai';

const client = new OpenAI({
  baseURL: 'YOUR_PROXY_URL_HERE',
  apiKey: 'YOUR_DEVELOPER_TOKEN_HERE',
  dangerouslyAllowBrowser: true  // 仅用于客户端
});

// 或使用原生 fetch
const PROXY_URL = 'YOUR_PROXY_URL_HERE';
const DEVELOPER_TOKEN = 'YOUR_DEVELOPER_TOKEN_HERE';`,
    exampleCode: `// 使用 OpenAI SDK
const response = await client.chat.completions.create({
  model: 'YOUR_MODEL_NAME',
  messages: [{ role: 'user', content: 'Hello!' }]
});

// 或使用原生 fetch
const response = await fetch(PROXY_URL + '/chat/completions', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer ' + DEVELOPER_TOKEN
  },
  body: JSON.stringify({
    model: 'YOUR_MODEL_NAME',
    messages: [{ role: 'user', content: 'Hello!' }]
  })
});

const data = await response.json();
console.log('AI Response:', data.choices[0].message.content);`,
    docsUrl: "https://platform.openai.com/docs/api-reference"
  }
]

interface QuickStartGuideProps {
  proxyUrl?: string
  gameId?: string
  className?: string
}

export function QuickStartGuide({ proxyUrl, gameId, className }: QuickStartGuideProps) {
  const [selectedTechStack, setSelectedTechStack] = useState<string>("nodejs")
  
  const currentStack = techStacks.find(stack => stack.id === selectedTechStack) || techStacks[0]
  
  const getCodeWithReplacements = (code: string) => {
    return code
      .replace('YOUR_PROXY_URL_HERE', proxyUrl || 'https://your-domain.com/proxy/{game_id}/v1')
      .replace('{game_id}', gameId || 'your_game_id')
      .replace('YOUR_DEVELOPER_TOKEN_HERE', 'your_developer_token')
      .replace('YOUR_MODEL_NAME', 'your_model_name')
  }

  const steps = [
    {
      number: 1,
      title: "安装 SDK",
      description: "安装所需的开发工具包",
      icon: <Download className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="flex items-center space-x-2 p-3 bg-gray-900 rounded-lg">
            <code className="flex-1 text-sm text-green-400 font-mono">
              {currentStack.installCommand}
            </code>
            <CopyButton text={currentStack.installCommand} />
          </div>
        </div>
      )
    },
    {
      number: 2,
      title: "设置认证",
      description: "配置 API 端点和开发者令牌",
      icon: <Key className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="p-3 bg-gray-50 rounded-lg border">
            <pre className="text-sm text-gray-800 whitespace-pre-wrap">
              <code>{getCodeWithReplacements(currentStack.setupCode)}</code>
            </pre>
            <div className="mt-2 flex justify-end">
              <CopyButton text={getCodeWithReplacements(currentStack.setupCode)} />
            </div>
          </div>
          <div className="text-xs text-amber-600 bg-amber-50 p-2 rounded border border-amber-200">
            💡 请在 "开发者Key" 标签页创建令牌，在 "AI端点" 标签页查看可用模型
          </div>
        </div>
      )
    },
    {
      number: 3,
      title: "发送请求",
      description: "开始使用 AI 能力进行创作",
      icon: <Play className="h-4 w-4" />,
      content: (
        <div className="space-y-3">
          <div className="p-3 bg-gray-50 rounded-lg border">
            <pre className="text-sm text-gray-800 whitespace-pre-wrap">
              <code>{getCodeWithReplacements(currentStack.exampleCode)}</code>
            </pre>
            <div className="mt-2 flex justify-end">
              <CopyButton text={getCodeWithReplacements(currentStack.exampleCode)} />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div className="text-xs text-blue-600 bg-blue-50 p-2 rounded border border-blue-200 flex-1 mr-2">
              ✨ 支持所有 OpenAI 兼容的参数和功能
            </div>
            <Button variant="outline" size="sm" asChild>
              <a href={currentStack.docsUrl} target="_blank" rel="noopener noreferrer">
                <FileText className="h-3 w-3 mr-1" />
                文档
              </a>
            </Button>
          </div>
        </div>
      )
    }
  ]

  return (
    <Card className={cn("shadow-sm border-gray-200", className)}>
      <CardHeader className="pb-4">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-3 lg:space-y-0">
          <div>
            <CardTitle className="text-base lg:text-lg font-semibold text-gray-900 flex items-center space-x-2">
              <Code2 className="h-5 w-5 text-blue-600" />
              <span>立刻开始创作</span>
            </CardTitle>
            <CardDescription className="text-sm lg:text-base text-gray-600">
              利用 AI 能力创作独特的游戏玩法
            </CardDescription>
          </div>
          <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-2 sm:space-y-0 sm:space-x-3">
            <span className="text-sm font-medium text-gray-700 whitespace-nowrap">选择技术栈:</span>
            <Select value={selectedTechStack} onValueChange={setSelectedTechStack}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {techStacks.map((stack) => (
                  <SelectItem key={stack.id} value={stack.id}>
                    <div className="flex items-center space-x-2">
                      {stack.icon}
                      <div className="flex flex-col">
                        <span className="font-medium">{stack.name}</span>
                        <span className="text-xs text-gray-500">{stack.language}</span>
                      </div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Selected Tech Stack Info */}
        <div className="flex items-center space-x-3 p-3 bg-blue-50 rounded-lg border border-blue-200">
          <div className="w-8 h-8 bg-blue-100 rounded-lg flex items-center justify-center">
            {currentStack.icon}
          </div>
          <div>
            <div className="font-medium text-blue-900">{currentStack.name}</div>
            <div className="text-sm text-blue-700">{currentStack.description}</div>
          </div>
        </div>

        {/* Steps */}
        <div className="space-y-6">
          {steps.map((step, index) => (
            <div key={step.number} className="flex space-x-4">
              <div className="flex flex-col items-center">
                <div className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center font-semibold text-sm">
                  {step.number}
                </div>
                {index < steps.length - 1 && (
                  <div className="w-px h-6 bg-gray-300 mt-2" />
                )}
              </div>
              <div className="flex-1 space-y-2">
                <div className="flex items-center space-x-2">
                  <div className="w-5 h-5 bg-gray-100 rounded flex items-center justify-center">
                    {step.icon}
                  </div>
                  <h3 className="font-semibold text-gray-900">{step.title}</h3>
                </div>
                <p className="text-sm text-gray-600">{step.description}</p>
                <div className="pt-1">
                  {step.content}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Next Steps */}
        <div className="border-t border-gray-200 pt-4">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between space-y-3 sm:space-y-0">
            <div className="text-sm text-gray-600">
              🚀 准备好开始创作了吗？查看 AI 端点获取可用模型
            </div>
            <div className="flex items-center space-x-2">
              <Badge variant="outline" className="text-xs">
                OpenAI 兼容
              </Badge>
              <ChevronRight className="h-4 w-4 text-gray-400" />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
}