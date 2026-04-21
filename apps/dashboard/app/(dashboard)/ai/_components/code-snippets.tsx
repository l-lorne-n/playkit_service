"use client"

import * as React from "react"
import { toast } from "sonner"
import { Copy } from "lucide-react"
import { Button, Tabs, TabsContent, TabsList, TabsTrigger } from "@playkit/ui"
import { useTranslations } from "next-intl"

interface Props {
  modelName: string
  temperature: number
}

export function CodeSnippets({ modelName, temperature }: Props) {
  const t = useTranslations("dashboard.aiStudio.code")

  const js = `import { PlayKitSDK } from "@APlayKit/SDK";

const sdk = new PlayKitSDK({
  gameId: "<YOUR_GAME_ID>",
  developerToken: "<YOUR_DEV_TOKEN>",
});
await sdk.initialize();

const chat = sdk.createChatClient("${modelName}");

// Simple chat
const reply = await chat.chat("Hello!", "You are a helpful assistant.");
console.log(reply);

// Streaming
await chat.chatStream(
  "Tell me a story",
  (chunk) => process.stdout.write(chunk),
  (full) => console.log("\\nDone:", full.length, "chars"),
);`

  const unity = `// Add a PlayKit_Chat component to any GameObject in the Inspector,
// or create one via code:

using PlayKit_SDK;

// Get the component (added via Inspector or AddComponent)
var chat = GetComponent<PlayKit_Chat>();

// Configure
chat.chatModel = "${modelName}";
chat.temperature = ${temperature}f;
chat.systemPrompt = "You are a helpful assistant.";

// Subscribe to events
chat.OnResponseReceived.AddListener((response) => {
    Debug.Log("Response: " + response);
});
chat.OnStreamChunk.AddListener((chunk) => {
    Debug.Log("Chunk: " + chunk);
});
chat.OnError.AddListener((error) => {
    Debug.LogError("Error: " + error);
});

// Send a message (non-streaming)
chat.SendMessage("Hello!");

// Or stream
chat.SendMessageStream("Tell me a story");`

  const unreal = `// Add a UPlayKitChatClient component to your Actor in the editor,
// or create one in C++:

// In your Actor header:
UPROPERTY(VisibleAnywhere, Category = "PlayKit")
UPlayKitChatClient* ChatClient;

// In BeginPlay():
ChatClient = NewObject<UPlayKitChatClient>(this);
ChatClient->ModelName = TEXT("${modelName}");
ChatClient->Temperature = ${temperature}f;
ChatClient->SystemPrompt = TEXT("You are a helpful assistant.");
ChatClient->RegisterComponent();

// Bind events
ChatClient->OnChatResponse.AddDynamic(this, &AMyActor::HandleResponse);
ChatClient->OnStreamChunk.AddDynamic(this, &AMyActor::HandleChunk);
ChatClient->OnError.AddDynamic(this, &AMyActor::HandleError);

// Send (non-streaming)
ChatClient->GenerateText(TEXT("Hello!"));

// Or stream
ChatClient->GenerateTextStream(TEXT("Tell me a story"));`

  const copy = (text: string) => {
    navigator.clipboard.writeText(text).then(
      () => toast.success(t("copied")),
      () => toast.error(t("copyFailed")),
    )
  }

  return (
    <Tabs defaultValue="js" className="w-full">
      <TabsList className="h-7 w-full justify-start">
        <TabsTrigger value="js" className="h-6 px-2 text-[11px]">
          JavaScript
        </TabsTrigger>
        <TabsTrigger value="unity" className="h-6 px-2 text-[11px]">
          Unity
        </TabsTrigger>
        <TabsTrigger value="unreal" className="h-6 px-2 text-[11px]">
          Unreal
        </TabsTrigger>
      </TabsList>
      {[
        { key: "js", value: js },
        { key: "unity", value: unity },
        { key: "unreal", value: unreal },
      ].map(({ key, value }) => (
        <TabsContent key={key} value={key} className="mt-2">
          <div className="relative">
            <pre className="max-h-72 overflow-auto rounded-md border bg-muted/50 p-2 font-mono text-[10px] leading-relaxed tabular-nums">
              {value}
            </pre>
            <Button
              size="icon"
              variant="ghost"
              className="absolute right-1 top-1 h-6 w-6"
              onClick={() => copy(value)}
            >
              <Copy className="h-3 w-3" />
            </Button>
          </div>
        </TabsContent>
      ))}
    </Tabs>
  )
}
