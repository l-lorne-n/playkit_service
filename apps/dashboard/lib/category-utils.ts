import { TicketCategory } from "@playkit/db"

// 分类层级相关的类型和工具函数
export interface CategoryNode {
  category: TicketCategory
  children: CategoryNode[]
  level: number
  isLeaf: boolean
}

// 解析分类名称，获取层级路径
export const parseCategoryPath = (categoryName: string): string[] => {
  return categoryName.split('--').filter(part => part.trim())
}

// 获取父级分类名称
export const getParentCategoryName = (categoryName: string): string | null => {
  const parts = parseCategoryPath(categoryName)
  if (parts.length <= 1) return null
  return parts.slice(0, -1).join('--')
}

// 获取分类显示名称（最后一级）
export const getCategoryDisplayName = (categoryName: string): string => {
  const parts = parseCategoryPath(categoryName)
  return parts[parts.length - 1] || categoryName
}

// 获取分类层级
export const getCategoryLevel = (categoryName: string): number => {
  return parseCategoryPath(categoryName).length - 1
}

// 构建分类树结构
export const buildCategoryTree = (categories: TicketCategory[]): CategoryNode[] => {
  const tree: CategoryNode[] = []
  const nodeMap = new Map<string, CategoryNode>()

  // 按层级排序
  const sortedCategories = [...categories].sort((a, b) => {
    const levelA = getCategoryLevel(a.name)
    const levelB = getCategoryLevel(b.name)
    if (levelA !== levelB) return levelA - levelB
    return a.name.localeCompare(b.name)
  })

  // 创建节点
  for (const category of sortedCategories) {
    const level = getCategoryLevel(category.name)
    const node: CategoryNode = {
      category,
      children: [],
      level,
      isLeaf: true // 初始都设为叶子节点，后面会更新
    }
    nodeMap.set(category.name, node)

    const parentName = getParentCategoryName(category.name)
    if (parentName && nodeMap.has(parentName)) {
      const parentNode = nodeMap.get(parentName)!
      parentNode.children.push(node)
      parentNode.isLeaf = false // 有子节点就不是叶子节点
    } else {
      tree.push(node)
    }
  }

  return tree
}

// 获取所有叶子节点分类
export const getLeafCategories = (categories: TicketCategory[]): TicketCategory[] => {
  const tree = buildCategoryTree(categories)
  const leaves: TicketCategory[] = []

  const traverse = (nodes: CategoryNode[]) => {
    for (const node of nodes) {
      if (node.isLeaf) {
        leaves.push(node.category)
      } else {
        traverse(node.children)
      }
    }
  }

  traverse(tree)
  return leaves
}

// 获取分类的完整路径显示名称
export const getCategoryFullDisplayName = (categoryName: string): string => {
  const parts = parseCategoryPath(categoryName)
  return parts.join(' > ')
}

// 获取分类的友好显示路径（优先使用description，fallback到name）
export const getCategoryFriendlyPath = (category: TicketCategory, allCategories: TicketCategory[]): string => {
  const parts = parseCategoryPath(category.name)
  const categoryMap = new Map<string, TicketCategory>()
  
  // 构建分类映射
  allCategories.forEach(cat => {
    categoryMap.set(cat.name, cat)
  })
  
  const friendlyParts: string[] = []
  
  // 从根级别到当前分类，逐级构建友好名称
  for (let i = 1; i <= parts.length; i++) {
    const partialName = parts.slice(0, i).join('--')
    const cat = categoryMap.get(partialName)
    if (cat) {
      friendlyParts.push(cat.description || getCategoryDisplayName(partialName))
    } else {
      friendlyParts.push(parts[i - 1])
    }
  }
  
  return friendlyParts.join(' > ')
}

// 获取分类的友好显示名称（仅针对当前分类，适用于只有单个分类信息的场景）
export const getCategoryFriendlyName = (categoryName: string, description?: string): string => {
  const parts = parseCategoryPath(categoryName)
  
  if (description) {
    // 如果有描述，显示层级路径 + 描述
    return `${parts.slice(0, -1).join(' > ')}${parts.length > 1 ? ' > ' : ''}${description}`
  } else {
    // 没有描述时，显示最后一级的友好名称
    return getCategoryDisplayName(categoryName)
  }
}