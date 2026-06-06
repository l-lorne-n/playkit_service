# 2026-06-06 作品总览 Badge 布局改动说明

## 改动范围

本次只调整 dashboard 作品总览页中作品信息卡片的标题与 badge 布局。

涉及文件：

```text
apps/dashboard/app/(dashboard)/\_components/overview-page-client.tsx
```

涉及页面位置：

```text
作品总览页 -> 当前渠道下方的作品信息卡片
```

对应界面元素：

```text
作品名，例如 lorne\_test
计费模式 badge，例如 玩家付费 / 玩家付費
渠道类型 badge，例如 standalone
```

## 改动原因

原布局中，作品名在卡片左侧，计费模式和渠道类型两个 badge 被放在同一行的右侧区域。由于外层使用了左右分布的布局，宽屏下 badge 会被推到卡片最右边，和作品名之间距离过大。

这会造成两个问题：

1. 作品名与相关状态信息视觉关联不够强。
2. badge 看起来像独立的右侧信息，而不是作品标题的一部分。

因此本次调整目标是：将两个 badge 移动到作品名旁边，并保留适当间距，避免贴得过近。

## 具体改动

### 原结构

原先卡片头部大致是左右两栏：

```tsx
<div className="flex flex-wrap items-start justify-between gap-3">
  <div className="space-y-1">
    <CardTitle>{bundle.channelName}</CardTitle>
    <CardDescription>...</CardDescription>
  </div>

  <div className="flex flex-wrap items-center gap-2">
    <Badge>...</Badge>
    <Badge>...</Badge>
  </div>
</div>
```

其中 `justify-between` 会把标题区域和 badge 区域推向两端，导致 badge 离作品名太远。

### 新结构

调整后，作品名和 badge 被放进同一个可换行的横向容器：

```tsx
<div className="space-y-1">
  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5">
    <CardTitle className="min-w-0 max-w-full break-words text-lg font-semibold">
      {bundle.channelName}
    </CardTitle>

    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="outline" className="text-xs">
        {bundle.billingTo === "player" ? t("playerPays") : t("developerPays")}
      </Badge>
      {bundle.channelType ? (
        <Badge variant="secondary" className="text-xs">
          {bundle.channelType}
        </Badge>
      ) : null}
    </div>
  </div>

  <CardDescription className="text-xs">
    {t("createdAt")} · {formatDate(bundle.createdAt)}
  </CardDescription>
</div>
```

关键变化：

1. 移除了外层 `justify-between`。
2. 作品名和 badge 改为同一行的 `flex` 子元素。
3. 使用 `gap-x-3` 控制作品名与 badge 的横向距离。
4. 使用 `gap-2` 控制两个 badge 之间的距离。
5. 使用 `flex-wrap` 允许空间不足时自然换行。
6. 给标题增加 `min-w-0 max-w-full break-words`，避免超长作品名横向挤压或覆盖 badge。

## 改动结果

当前布局预期为：

```text
lorne\_test   \[玩家付费] \[standalone]
创建时间: ...
游戏 ID: ...
```

或者繁体界面：

```text
lorne\_test   \[玩家付費] \[standalone]
建立時間: ...
遊戲 ID: ...
```

badge 不再被推到卡片最右侧，而是靠近作品名展示。

## 长作品名情况下的表现

本次额外处理了长作品名边界：

1. 普通长名称：标题和 badge 会根据可用空间自动换行。
2. 超长连续字符串：标题允许断行，不会横向溢出覆盖 badge。
3. 小屏或窄容器：badge 会跟随布局换到下一行，仍保持 `gap-y-1.5` 的垂直间距。

预期不会出现作品名和两个 badge 重叠的情况。

## 改动效果预测

视觉上，作品名、计费方式、渠道类型会形成同一组信息，阅读顺序更自然。

在当前 `lorne\_test` 这类短名称场景下，两个 badge 会紧跟在作品名右侧，但通过间距保持独立感，不会显得拥挤。

在长作品名场景下，布局会优先保持内容不重叠；必要时标题或 badge 会换行，卡片高度可能略微增加，但信息仍保持可读。

