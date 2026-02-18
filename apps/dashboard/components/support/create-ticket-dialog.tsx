"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@playkit/ui/dialog"
import { Button } from "@playkit/ui/button"
import { Input } from "@playkit/ui/input"
import { Label } from "@playkit/ui/label"
import { Textarea } from "@playkit/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@playkit/ui/select"
import { Badge } from "@playkit/ui/badge"
import { X } from "lucide-react"
import { useUser } from "@clerk/nextjs"
import { toast } from "sonner"
import { TicketCategory } from "@playkit/db/operations/support-system"
import { getLeafCategories, getCategoryFriendlyPath } from "@/lib/category-utils"
import { useTranslations } from "next-intl"

interface CreateTicketDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
  defaultCategory?: string
  defaultTitle?: string
  defaultDescription?: string
}

export function CreateTicketDialog({
  open,
  onOpenChange,
  onSuccess,
  defaultCategory,
  defaultTitle,
  defaultDescription
}: CreateTicketDialogProps) {
  const t = useTranslations("dashboard.support.dialog")
  const { user } = useUser()
  const [categories, setCategories] = useState<TicketCategory[]>([])
  const [loading, setLoading] = useState(false)
  const [formData, setFormData] = useState({
    title: "",
    description: "",
    categoryId: "",
    priority: "medium" as "low" | "medium" | "high" | "urgent",
    tags: [] as string[]
  })
  const [tagInput, setTagInput] = useState("")

  useEffect(() => {
    if (open) {
      loadCategories()
      setFormData({
        title: defaultTitle || "",
        description: defaultDescription || "",
        categoryId: defaultCategory || "",
        priority: "medium",
        tags: []
      })
    }
  }, [open, defaultTitle, defaultDescription, defaultCategory])

  const loadCategories = async () => {
    try {
      const response = await fetch('/api/support/categories')
      if (response.ok) {
        const data = await response.json()
        setCategories(data.categories || [])
      }
    } catch (error) {
      console.error("Failed to load categories:", error)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) {
      toast.error(t("loginRequired"))
      return
    }

    if (!formData.title.trim() || !formData.description.trim() || !formData.categoryId) {
      toast.error(t("formIncomplete"))
      return
    }

    setLoading(true)
    try {
      const response = await fetch('/api/support/tickets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: formData.title.trim(),
          description: formData.description.trim(),
          categoryId: formData.categoryId,
          priority: formData.priority,
          tags: formData.tags,
          submitterId: user.id,
          submitterEmail: user.emailAddresses[0]?.emailAddress || "",
          submitterName: user.fullName || user.firstName || ""
        })
      })

      if (response.ok) {
        const data = await response.json()
        toast.success(t("createSuccess", { ticketNumber: data.ticket.ticket_number }))
        onOpenChange(false)
        onSuccess()
        resetForm()
      } else {
        const error = await response.json()
        toast.error(error.error || t("createFailed"))
      }
    } catch (error) {
      console.error("Failed to create ticket:", error)
      toast.error(t("createFailed"))
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setFormData({
      title: "",
      description: "",
      categoryId: "",
      priority: "medium",
      tags: []
    })
    setTagInput("")
  }

  const addTag = () => {
    const tag = tagInput.trim()
    if (tag && !formData.tags.includes(tag)) {
      setFormData(prev => ({
        ...prev,
        tags: [...prev.tags, tag]
      }))
      setTagInput("")
    }
  }

  const removeTag = (tagToRemove: string) => {
    setFormData(prev => ({
      ...prev,
      tags: prev.tags.filter(tag => tag !== tagToRemove)
    }))
  }

  const handleTagInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      addTag()
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            {t("description")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <Label htmlFor="category">{t("category")} *</Label>
            <Select value={formData.categoryId} onValueChange={(value) =>
              setFormData(prev => ({ ...prev, categoryId: value }))
            }>
              <SelectTrigger>
                <SelectValue placeholder={t("categoryPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                {getLeafCategories(categories).map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    <span>{getCategoryFriendlyPath(category, categories)}</span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="priority">{t("priority")}</Label>
            <Select value={formData.priority} onValueChange={(value: any) =>
              setFormData(prev => ({ ...prev, priority: value }))
            }>
              <SelectTrigger>
                <SelectValue placeholder={t("priorityPlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">{t("priorityLow")}</SelectItem>
                <SelectItem value="medium">{t("priorityMedium")}</SelectItem>
                <SelectItem value="high">{t("priorityHigh")}</SelectItem>
                <SelectItem value="urgent">{t("priorityUrgent")}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label htmlFor="title">{t("titleLabel")} *</Label>
            <Input
              id="title"
              placeholder={t("titlePlaceholder")}
              value={formData.title}
              onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
              required
            />
          </div>

          <div>
            <Label htmlFor="description">{t("descriptionLabel")} *</Label>
            <Textarea
              id="description"
              placeholder={t("descriptionPlaceholder")}
              value={formData.description}
              onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
              className="min-h-[120px]"
              required
            />
          </div>

          <div>
            <Label htmlFor="tags">{t("tagsLabel")}</Label>
            <div className="space-y-2">
              <div className="flex space-x-2">
                <Input
                  id="tags"
                  placeholder={t("tagsPlaceholder")}
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={handleTagInputKeyDown}
                />
                <Button type="button" variant="outline" onClick={addTag}>
                  {t("addTag")}
                </Button>
              </div>
              {formData.tags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {formData.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="flex items-center space-x-1">
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        className="hover:text-red-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </Badge>
                  ))}
                </div>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? t("submitting") : t("submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
