"use client"

import { useCallback, useEffect, useState } from "react"
import { useTranslations } from "next-intl"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Search, Trash2, RefreshCw, FileText, Image } from "lucide-react"
import { toast } from "sonner"

interface Document {
  id: string
  collection: string
  doc_key?: string
  user_id?: string
  document: unknown
  created_at: string
}

interface BlobItem {
  id: string
  blob_url: string
  path_name: string
  content_type?: string
  size_bytes?: number
}

export function StorageBrowserSection({ gameId }: { gameId: string }) {
  const t = useTranslations("dashboard.storageBrowser")
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">{t("title")}</h2>
      <Tabs defaultValue="documents">
        <TabsList>
          <TabsTrigger value="documents"><FileText className="h-3.5 w-3.5 mr-1" /> {t("documents")}</TabsTrigger>
          <TabsTrigger value="blobs"><Image className="h-3.5 w-3.5 mr-1" /> {t("blobs")}</TabsTrigger>
        </TabsList>
        <TabsContent value="documents">
          <DocumentBrowser gameId={gameId} />
        </TabsContent>
        <TabsContent value="blobs">
          <BlobBrowser gameId={gameId} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function DocumentBrowser({ gameId }: { gameId: string }) {
  const t = useTranslations("dashboard.storageBrowser")
  const [collection, setCollection] = useState('')
  const [documents, setDocuments] = useState<Document[]>([])
  const [loading, setLoading] = useState(false)
  const [count, setCount] = useState(0)

  const search = useCallback(async () => {
    if (!collection) return
    setLoading(true)
    try {
      const res = await fetch(`/mb-api/storage/${gameId}/documents?collection=${encodeURIComponent(collection)}`)
      if (res.ok) {
        const data = await res.json()
        setDocuments(data.documents ?? [])
        setCount(data.count ?? 0)
      }
    } finally {
      setLoading(false)
    }
  }, [gameId, collection])

  const handleDelete = async (docId: string) => {
    const res = await fetch(`/mb-api/storage/${gameId}/documents/${docId}`, { method: 'DELETE' })
    if (res.ok) {
      toast.success(t("documentDeleted"))
      search()
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          value={collection}
          onChange={(e) => setCollection(e.target.value)}
          placeholder={t("collectionPlaceholder")}
          className="max-w-xs"
        />
        <Button onClick={search} disabled={!collection || loading} size="sm">
          <Search className="h-3.5 w-3.5 mr-1" /> {t("search")}
        </Button>
      </div>

      {count > 0 && <p className="text-xs text-muted-foreground">{t("documentsFound", { count })}</p>}

      {documents.length > 0 && (
        <ScrollArea className="max-h-[500px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[200px]">{t("colId")}</TableHead>
                <TableHead>{t("colKey")}</TableHead>
                <TableHead>{t("colUser")}</TableHead>
                <TableHead>{t("colDocument")}</TableHead>
                <TableHead className="w-[60px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map(doc => (
                <TableRow key={doc.id}>
                  <TableCell className="font-mono text-xs">{doc.id.slice(0, 8)}...</TableCell>
                  <TableCell className="text-xs">{doc.doc_key ?? '-'}</TableCell>
                  <TableCell className="text-xs">{doc.user_id ?? '-'}</TableCell>
                  <TableCell className="text-xs max-w-[300px] truncate">
                    {JSON.stringify(doc.document).slice(0, 100)}
                  </TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleDelete(doc.id)}>
                      <Trash2 className="h-3 w-3 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollArea>
      )}
    </div>
  )
}

function BlobBrowser({ gameId }: { gameId: string }) {
  const t = useTranslations("dashboard.storageBrowser")
  const [blobs, setBlobs] = useState<BlobItem[]>([])
  const [loading, setLoading] = useState(false)
  const [prefix, setPrefix] = useState('')

  const fetchBlobs = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (prefix) params.set('prefix', prefix)
      const res = await fetch(`/mb-api/storage/${gameId}/blobs?${params.toString()}`)
      if (res.ok) {
        const data = await res.json()
        setBlobs(data.blobs ?? [])
      }
    } finally {
      setLoading(false)
    }
  }, [gameId, prefix])

  useEffect(() => { fetchBlobs() }, [fetchBlobs])

  const handleDelete = async (blobId: string) => {
    const res = await fetch(`/mb-api/storage/${gameId}/blobs/${blobId}`, { method: 'DELETE' })
    if (res.ok) {
      toast.success(t("blobDeleted"))
      fetchBlobs()
    }
  }

  const formatSize = (bytes?: number) => {
    if (!bytes) return '-'
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / 1048576).toFixed(1)} MB`
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          value={prefix}
          onChange={(e) => setPrefix(e.target.value)}
          placeholder={t("pathPrefixPlaceholder")}
          className="max-w-xs"
        />
        <Button onClick={fetchBlobs} disabled={loading} size="sm" variant="outline">
          <RefreshCw className="h-3.5 w-3.5 mr-1" /> {t("refresh")}
        </Button>
      </div>

      {blobs.length > 0 ? (
        <ScrollArea className="max-h-[500px]">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("colPath")}</TableHead>
                <TableHead>{t("colType")}</TableHead>
                <TableHead>{t("colSize")}</TableHead>
                <TableHead className="w-[60px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {blobs.map(blob => (
                <TableRow key={blob.id}>
                  <TableCell className="font-mono text-xs">{blob.path_name}</TableCell>
                  <TableCell className="text-xs">
                    <Badge variant="outline" className="text-[10px]">{blob.content_type ?? 'unknown'}</Badge>
                  </TableCell>
                  <TableCell className="text-xs">{formatSize(blob.size_bytes)}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleDelete(blob.id)}>
                      <Trash2 className="h-3 w-3 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollArea>
      ) : (
        <Card>
          <CardContent className="py-6 text-center text-muted-foreground text-sm">
            {loading ? t("loading") : t("noBlobs")}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
