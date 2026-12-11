export interface BackupFile {
  name: string
  sizeBytes: number
  createdAt: string
}

export interface BackupList {
  configured: boolean
  keep: number
  files: BackupFile[]
}
