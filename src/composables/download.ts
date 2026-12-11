import { api } from 'boot/axios'

/**
 * Descarga un archivo del panel. La sesion va en una cookie del back (otro origen), asi que un <a href> no la
 * enviaria: se pide con axios (withCredentials) y se guarda desde un blob. El nombre sale de Content-Disposition.
 */
export async function downloadFromApi(path: string, fallbackName: string): Promise<void> {
  const response = await api.get<Blob>(path, { responseType: 'blob' })
  const disposition = String(response.headers['content-disposition'] ?? '')
  const name = fileNameFrom(disposition) ?? fallbackName
  const url = URL.createObjectURL(response.data)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function fileNameFrom(disposition: string): string | null {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
  if (encoded?.[1]) return decodeURIComponent(encoded[1])
  const plain = /filename="?([^";]+)"?/i.exec(disposition)
  return plain?.[1] ?? null
}
